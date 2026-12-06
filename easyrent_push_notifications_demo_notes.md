# EasyRent Push Notifications — Easy Demo & Viva Notes

> [!TIP]
> **1-Line Summary for Examiner:**
> *EasyRent uses **@notifee/react-native** with an **8-second smart polling engine** against our live cloud `.NET 8` API (`/api/notification/my/{userId}`) to show real Android heads-up push notifications for **all notification types**, plus a live unread **Notification Bell** on the Home screen.*

---

## 1. Where Push Notifications Are Implemented (Exact Files)

| File | Easy Explanation of What It Does |
| :--- | :--- |
| [pushNotifications.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/utils/pushNotifications.js) | **Notification Helper Engine:** Requests Android 13+ notification permission, creates the high-importance Android channel (`easyrent_alerts`), displays real Android system banners via `@notifee/react-native`, decides which screen to open when tapped, and shares live unread count. |
| [PushNotificationBridge.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Components/PushNotificationBridge.js) | **8-Second Watcher Component:** Runs globally while logged in, polls `${API_URL}/notification/my/{userId}` every **8 seconds** (plus immediately on login & app resume), detects brand-new unread notifications of **any type**, and triggers system push banners. |
| [Root.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Screens/Root.js) | **Mount Point:** Renders `<PushNotificationBridge />` inside `<UserProvider>` and the router so notifications & tap navigation work on **every screen**. |
| [index.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/index.js) | **Background Handler:** Registers `notifee.onBackgroundEvent(...)` so Android notification presses while backgrounded don't fail or warn. |
| [HomeScreen.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Screens/HomeScreen.js) | **Top-Right Notification Bell:** Shows the Bell icon in the top-right header with a red live unread badge count and opens [NotificationsScreen.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Screens/NotificationsScreen.js) on tap. |
| [AndroidManifest.xml](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/android/app/src/main/AndroidManifest.xml) | **Android OS Permissions:** Declares `POST_NOTIFICATIONS` (required for Android 13+) and `VIBRATE`. |
| [NotificationController.cs](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/Controllers/NotificationController.cs) | **Backend Endpoint (Unchanged):** Existing cloud API `GET /api/notification/my/{userId}` already stores & serves all notification types from SQL Server. |

---

## 2. How It Works Step-by-Step (In Simple Words)

```mermaid
flowchart LR
    A["Cloud Backend (.NET + SQL Server)<br/>Saves notification on booking/delivery/wishlist"] --> B["PushNotificationBridge<br/>Polls GET /api/notification/my/{userId}<br/>every 8 seconds + on resume"]
    B --> C{"New unseen unread<br/>notification ID?"}
    C -- Yes --> D["Notifee System Alert<br/>Channel: easyrent_alerts (HIGH)<br/>Sound + Vibration + Heads-up Banner"]
    C -- Yes --> E["Live Bell Badge Update<br/>Updates HomeScreen top-right red count"]
    D --> F["User Taps Notification<br/>Opens exact screen based on type"]
```

1. **Permission & Channel Setup:** When a user logs in, [PushNotificationBridge.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Components/PushNotificationBridge.js) asks Android for `POST_NOTIFICATIONS` permission and registers a high-priority Android channel named `easyrent_alerts` (`AndroidImportance.HIGH`, sound + vibration enabled).
2. **8-Second Polling + Resume Check:** Every `8000` ms (`8` seconds), plus immediately after login or when the user brings the app back from background (`AppState === "active"`), the app calls `GET /api/notification/my/{userId}`.
3. **No Old-Spam Protection (`seenIdsRef`):** On the very first poll after login, existing old notification IDs are saved in memory so the user is *not* spammed with 20 old banners (only unread alerts created within the last 2 minutes fire on startup). After that, every new unread `notificationId` triggers an Android heads-up push notification.
4. **Live Bell Badge:** On every 8-second poll, the unread count is also pushed to [HomeScreen.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Screens/HomeScreen.js) so the red badge on the top-right Bell icon updates automatically.
5. **Smart Tap Navigation:** Tapping any Android banner reads `route` attached to the notification and navigates directly to the right screen!

---

## 3. All Notification Types Supported

Because `PushNotificationBridge` accepts **every notification object** returned by `GET /api/notification/my/{userId}` without filtering out types, **100% of backend events** trigger real Android notifications:

| Backend `Type` | Example Event | Where Tapping Opens |
| :--- | :--- | :--- |
| `"DeliveryRequest"` | Nearby courier gets a new delivery job request | Courier Dashboard (`/courier-home`) |
| `"Delivery"` | Courier accepted, assigned, picked up, or declined delivery | My Rentals (`/my-rentals`) |
| `"Recurring"` | Weekly/monthly recurring rental auto-booked | Recurring Bookings (`/recurring-bookings`) |
| `"Cancellation"` | Rental or recurring booking cancelled | My Rentals (`/my-rentals`) |
| `"Availability"` | Wishlist / requested item became available again | Product Detail (`/product/{productId}`) |
| Any other / general type | Booking, return, or general alert | Product page (if `productId` present) or Notifications (`/notifications`) |

---

## 4. Likely Examiner / Demo Questions & Easy Answers

> [!NOTE]
> Use these short, confident answers during your demo:

1. **Q: Where did you implement push notifications?**
   - **A:** "On the frontend in React Native using `@notifee/react-native`. The notification logic is in `src/utils/pushNotifications.js`, the 8-second polling listener is `src/Components/PushNotificationBridge.js` mounted in `Root.js`, Android permissions are in `AndroidManifest.xml`, and the unread bell is in the top-right header of `HomeScreen.js`."

2. **Q: Did you need to change the backend or add Firebase (FCM)?**
   - **A:** "No backend changes were needed. Our `.NET 8` backend already saves every notification in SQL Server and exposes `GET /api/notification/my/{userId}`. For our FYP without Firebase billing/service-account setup, our mobile app polls that endpoint every 8 seconds and uses Notifee to render native Android heads-up notifications."

3. **Q: Why 8 seconds instead of 1 second or 1 minute?**
   - **A:** "8 seconds gives near real-time delivery during demos and normal usage while staying very lightweight on battery and cloud server requests — even if 50 users are online, each request is tiny."

4. **Q: What happens if a user already has 20 old unread notifications and logs in?**
   - **A:** "We track already-seen `notificationId`s per logged-in user in a `Set` (`seenIdsRef`). On login, old history is recorded silently (only unread alerts from the last 2 minutes show), and only brand-new notifications arriving after that pop up as Android banners."

5. **Q: What happens when the user taps the notification banner?**
   - **A:** "Notifee attaches the target route in notification `data`. For `DeliveryRequest` it opens `/courier-home`, for `Delivery` or `Cancellation` it opens `/my-rentals`, for `Recurring` it opens `/recurring-bookings`, and for `Availability` it opens `/product/{id}`."

6. **Q: What is the limitation of Option 1 vs Firebase FCM (Future Work)?**
   - **A:** "Option 1 delivers real native Android notifications whenever the app is open or recently active in memory; if the user force-closes the app completely, Android stops JS timers. In future production scale-up, the same Notifee display layer can be connected to Firebase Cloud Messaging (FCM) background payloads without changing the UI."
