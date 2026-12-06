import { useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { useUser } from "../context/UserContext";
import { API_URL } from "../utils/api";
import {
  POLL_INTERVAL_MS,
  displaySystemNotification,
  emitUnreadCount,
  ensureNotificationChannel,
  requestNotificationPermission,
  subscribeAppStateForeground,
  subscribeToNotificationTaps,
} from "../utils/pushNotifications";

const INITIAL_RECENT_WINDOW_MS = 2 * 60 * 1000;

/**
 * Runs Option 1 foreground/resumed push notification polling (every 8 seconds)
 * for all EasyRent notification types and handles notification tap navigation.
 */
export default function PushNotificationBridge() {
  const { userId, isLoggedIn } = useUser();
  const navigate = useNavigate();
  const seenIdsRef = useRef(new Set());
  const baselineUserRef = useRef(null);
  const inFlightRef = useRef(false);

  // Register notification tap handler inside router context
  useEffect(() => {
    const unsubscribe = subscribeToNotificationTaps(navigate);
    return unsubscribe;
  }, [navigate]);

  // Ask permission + create high-importance channel when user is logged in
  useEffect(() => {
    if (!isLoggedIn || !userId) return;
    requestNotificationPermission().then((granted) => {
      if (granted) {
        ensureNotificationChannel().catch(() => {});
      }
    });
  }, [isLoggedIn, userId]);

  // Poll /api/notification/my/{userId} every 8 seconds + immediately on login & AppState resume
  useEffect(() => {
    if (!isLoggedIn || !userId) {
      seenIdsRef.current = new Set();
      baselineUserRef.current = null;
      emitUnreadCount(0);
      return;
    }

    let cancelled = false;

    const checkNotifications = async () => {
      if (cancelled || inFlightRef.current) return;
      inFlightRef.current = true;

      try {
        const res = await fetch(`${API_URL}/notification/my/${userId}`);
        if (!res.ok) return;

        const list = await res.json();
        if (!Array.isArray(list) || cancelled) return;

        const unreadTotal = list.filter((n) => !n.isRead).length;
        emitUnreadCount(unreadTotal);

        const isFirstRunForUser = baselineUserRef.current !== userId;
        if (isFirstRunForUser) {
          baselineUserRef.current = userId;
          seenIdsRef.current = new Set(list.map((n) => n.notificationId));

          // Surface only brand-new unread notifications created in the last 2 minutes on startup/login
          const nowMs = Date.now();
          const freshUnread = list.filter((n) => {
            if (n.isRead || !n.createdAt) return false;
            const createdMs = new Date(n.createdAt).getTime();
            return !Number.isNaN(createdMs) && nowMs - createdMs <= INITIAL_RECENT_WINDOW_MS;
          });

          for (const item of freshUnread.reverse()) {
            await displaySystemNotification(item);
          }
          return;
        }

        // On every 8-second poll / foreground resume: notify for EVERY newly arrived unread item (all types)
        const newlyArrived = [];
        for (const item of list) {
          if (!seenIdsRef.current.has(item.notificationId)) {
            seenIdsRef.current.add(item.notificationId);
            if (!item.isRead) {
              newlyArrived.push(item);
            }
          }
        }

        for (const item of newlyArrived.reverse()) {
          await displaySystemNotification(item);
        }
      } catch (_err) {
        // Silent network retry on next 8s tick
      } finally {
        inFlightRef.current = false;
      }
    };

    checkNotifications();
    const intervalId = setInterval(checkNotifications, POLL_INTERVAL_MS);
    const appStateSub = subscribeAppStateForeground(checkNotifications);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      appStateSub.remove();
    };
  }, [isLoggedIn, userId]);

  return null;
}
