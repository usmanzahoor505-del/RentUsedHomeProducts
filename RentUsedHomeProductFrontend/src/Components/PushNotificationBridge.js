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

const MAX_LOGIN_UNREAD_BANNERS = 3;

/**
 * Runs Option 1 foreground/resumed push notification polling (every 8 seconds)
 * for all EasyRent notification types and handles notification tap navigation.
 */
export default function PushNotificationBridge() {
  const { userId, isLoggedIn } = useUser();
  const navigate = useNavigate();
  const seenIdsRef = useRef(new Set());
  const notifiedSessionKeysRef = useRef(new Set());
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

    const notifyItemOnce = async (item) => {
      const sessionKey = `${userId}_${item.notificationId}`;
      if (notifiedSessionKeysRef.current.has(sessionKey)) return;
      notifiedSessionKeysRef.current.add(sessionKey);
      await displaySystemNotification(item);
    };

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

          // Surface up to the newest 3 unseen unread alerts immediately after login / account switch
          const unseenUnread = list
            .filter(
              (n) => !n.isRead && !notifiedSessionKeysRef.current.has(`${userId}_${n.notificationId}`)
            )
            .slice(0, MAX_LOGIN_UNREAD_BANNERS);

          for (const item of unseenUnread.reverse()) {
            await notifyItemOnce(item);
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
          await notifyItemOnce(item);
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
