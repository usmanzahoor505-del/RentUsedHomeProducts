import { AppState, PermissionsAndroid, Platform } from "react-native";
import notifee, { AndroidImportance, AndroidStyle, EventType } from "@notifee/react-native";

const EASYRENT_BANNER_ICON = require("../assets/easyrent_icon.png");

export const EASYRENT_CHANNEL_ID = "easyrent_alerts";
export const POLL_INTERVAL_MS = 8000;

let latestUnreadCount = null;
const unreadListeners = new Set();

export function getLatestUnreadCount() {
  return latestUnreadCount;
}

export function emitUnreadCount(count) {
  latestUnreadCount = count;
  unreadListeners.forEach((cb) => {
    try {
      cb(count);
    } catch (_err) {}
  });
}

export function subscribeUnreadCount(callback) {
  unreadListeners.add(callback);
  return () => unreadListeners.delete(callback);
}

const ROUTE_MAP = {
  deliveryrequest: "/courier-home",
  booking: "/my-adds",
  returnrequest: "/my-adds",
  bookingaccepted: "/my-rentals",
  returnaccepted: "/my-rentals",
  rental: "/my-rentals",
  delivery: "/my-rentals",
  recurring: "/recurring-bookings",
};

/**
 * Resolve navigation target for any notification payload across all EasyRent notification types.
 */
export function getRouteForNotification(item, userRole = "") {
  const type = String(item?.type || "").toLowerCase();
  const title = String(item?.title || "").toLowerCase();
  const productId = item?.productId || item?.product?.productId;

  if (String(userRole).toLowerCase() === "courier" || type === "deliveryrequest") {
    return "/courier-home";
  }
  if (type === "cancellation") {
    return title.includes("declined") ? "/my-rentals" : "/my-adds";
  }
  if (ROUTE_MAP[type]) {
    return ROUTE_MAP[type];
  }
  if ((type === "availability" || type === "wishlist" || type === "rating") && productId) {
    return `/product/${productId}`;
  }
  if (productId) {
    return `/product/${productId}`;
  }
  return "/notifications";
}

/**
 * Request runtime notification permission (Android 13+ POST_NOTIFICATIONS + Notifee).
 */
export async function requestNotificationPermission() {
  try {
    if (Platform.OS === "android" && Platform.Version >= 33) {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      );
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        return false;
      }
    }
    const settings = await notifee.requestPermission();
    return Boolean(settings?.authorizationStatus);
  } catch (err) {
    console.warn("Notification permission request failed:", err?.message || err);
    return false;
  }
}

/**
 * Ensure the high-importance Android notification channel exists for heads-up alerts.
 */
export async function ensureNotificationChannel() {
  if (Platform.OS !== "android") return EASYRENT_CHANNEL_ID;
  await notifee.createChannel({
    id: EASYRENT_CHANNEL_ID,
    name: "EasyRent Alerts",
    description: "Bookings, deliveries, returns, availability & rental updates",
    importance: AndroidImportance.HIGH,
    sound: "default",
    vibration: true,
    badge: true,
  });
  return EASYRENT_CHANNEL_ID;
}

/**
 * Display a real Android heads-up push notification for ANY notification type from backend.
 */
export async function displaySystemNotification(item) {
  if (!item || !item.notificationId) return;

  const channelId = await ensureNotificationChannel();
  const title = item.title || "EasyRent Update";
  const body = item.message || "You have a new notification in EasyRent.";
  const targetRoute = getRouteForNotification(item);

  await notifee.displayNotification({
    id: `easyrent_notif_${item.notificationId}`,
    title,
    body,
    data: {
      notificationId: String(item.notificationId),
      type: String(item.type || "General"),
      productId: item.product?.productId ? String(item.product.productId) : "",
      route: targetRoute,
    },
    android: {
      channelId,
      importance: AndroidImportance.HIGH,
      smallIcon: "ic_stat_easyrent",
      color: "#9333EA",
      largeIcon: EASYRENT_BANNER_ICON,
      circularLargeIcon: true,
      showTimestamp: true,
      pressAction: {
        id: "default",
      },
      style: {
        type: AndroidStyle.BIGTEXT,
        text: body,
      },
    },
  });
}

/**
 * Register a Notifee event handler inside React Navigation / React Router context so tapping
 * any system notification navigates directly to the relevant screen.
 */
export function subscribeToNotificationTaps(navigate) {
  notifee
    .getInitialNotification()
    .then((initial) => {
      const route = initial?.notification?.data?.route;
      if (route) {
        navigate(route);
      }
    })
    .catch(() => {});

  return notifee.onForegroundEvent(({ type, detail }) => {
    if (type === EventType.PRESS || type === EventType.ACTION_PRESS) {
      const route = detail?.notification?.data?.route || "/notifications";
      navigate(route);
    }
  });
}

/**
 * Subscribe to background -> active AppState transitions.
 */
export function subscribeAppStateForeground(onForeground) {
  let prevState = AppState.currentState;
  return AppState.addEventListener("change", (nextState) => {
    if (prevState.match(/inactive|background/) && nextState === "active") {
      onForeground();
    }
    prevState = nextState;
  });
}
