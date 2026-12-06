# EasyRent Push & In-App Notifications — Complete Demo & Viva Notes

> [!TIP]
> **1-Line Summary for Examiner:**
> *Every major rental action in our `.NET 8` cloud API saves a notification to SQL Server (`Notifications` table), and our React Native app uses **`@notifee/react-native` + an 8-second polling engine** to deliver real Android heads-up push notifications for **all notification types**, plus a live red badge on the Home screen Notification Bell.*

---

## 1. Where Notifications Are Implemented (Exact Files)

### Frontend (Mobile App)
| File | Easy Explanation of What It Does |
| :--- | :--- |
| [pushNotifications.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/utils/pushNotifications.js) | **Notification Helper Engine:** Requests Android 13+ notification permission (`POST_NOTIFICATIONS`), creates the high-importance Android channel (`easyrent_alerts`), displays native Android system banners (`BIGTEXT`, sound + vibration), decides which screen opens when tapped, and shares live unread counts. |
| [PushNotificationBridge.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Components/PushNotificationBridge.js) | **8-Second Watcher Component:** Runs globally while logged in, polls `${API_URL}/notification/my/{userId}` every **8 seconds** (plus immediately on login & app resume), detects newly arrived unread notifications of **any type**, and shows native Android push banners (without repeating the same ID in one session). |
| [Root.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Screens/Root.js) | **Mount Point:** Renders `<PushNotificationBridge />` inside `<UserProvider>` and React Router so push notifications & tap navigation work on **every screen**. |
| [index.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/index.js) | **Background Handler:** Registers `notifee.onBackgroundEvent(...)` so Android notification presses while backgrounded work smoothly. |
| [HomeScreen.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Screens/HomeScreen.js) | **Top-Right Notification Bell:** Shows the Bell icon in the top-right header with a live red unread badge count and opens [NotificationsScreen.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Screens/NotificationsScreen.js) on tap. |
| [NotificationsScreen.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Screens/NotificationsScreen.js) | **In-App Notification Inbox:** Displays all notifications (`GET /api/notification/my/{userId}`), lets the user mark one/all as read, updates the Bell badge live, and routes to the right screen using `getRouteForNotification`. |
| [AndroidManifest.xml](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/android/app/src/main/AndroidManifest.xml) | **Android OS Permissions:** Declares `POST_NOTIFICATIONS` and `VIBRATE`. |

### Backend (.NET 8 Cloud API)
| File | Easy Explanation of What It Does |
| :--- | :--- |
| [NotificationController.cs](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/Controllers/NotificationController.cs) | **Notification API:** Provides `GET /api/notification/my/{userId}`, `GET /api/notification/unread-count/{userId}`, `PUT /api/notification/mark-read/{id}`, and `PUT /api/notification/mark-all-read/{userId}`. |
| [RentalController.cs](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/Controllers/RentalController.cs) | **Rental, Return & Rating Triggers:** Uses `AddNotification(...)` to notify Owner & Renter on Booking Request (`POST /api/rental`), Owner Approve/Decline (`PUT /api/rental/status/{id}`), Return Request (`PUT /api/rental/request-return/{id}`), Owner Confirm Return + Renter Rating (`PUT /api/rental/confirm-return/{id}`), and Customer Product/Owner Rating (`PUT /api/rental/rate-product/{id}`). |
| [DeliveriesController.cs](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/Controllers/DeliveriesController.cs) | **Courier Delivery Triggers:** Notifies nearby couriers (`DeliveryRequest`) and Renter/Owner when courier accepts, declines, picks up, or drops off (`Delivery`). |
| [RecurringBookingProcessor.cs](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/Services/RecurringBookingProcessor.cs) | **Recurring Triggers:** Notifies Renter & Owner on scheduled / smart auto-fallback recurring bookings (`Recurring`). |
| [WishlistMatcher.cs](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/Services/WishlistMatcher.cs) | **Wishlist Availability Triggers:** Notifies wishlist users when a product becomes available again (`Availability`). |

---

## 2. How It Works Step-by-Step (In Simple Words)

```mermaid
flowchart LR
    A["Action Happens<br/>(Booking / Accept / Return / Rating / Delivery)"] --> B["Cloud API (.NET 8 + SQL Server)<br/>Saves row in Notifications table"]
    B --> C["PushNotificationBridge (Frontend)<br/>Polls GET /api/notification/my/{userId}<br/>every 8 seconds + on login/resume"]
    C --> D{"New unseen unread<br/>notification?"}
    D -- Yes --> E["Android Heads-Up Push Banner<br/>via Notifee (easyrent_alerts HIGH)<br/>+ Live HomeScreen Bell Badge"]
    E --> F["Tap Banner or Inbox Row<br/>Opens exact target screen"]
```

1. **Backend Saves Notification:** Whenever a renter books an item, owner accepts/declines, renter requests return, owner confirms return & rates renter, renter submits product/owner rating, or a courier handles delivery, the `.NET 8` backend inserts a `Notification` row into SQL Server (`IsRead = false`, `CreatedAt = DateTime.UtcNow`).
2. **8-Second Polling + Login/Resume Sync:** While logged in, [PushNotificationBridge.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Components/PushNotificationBridge.js) calls `GET /api/notification/my/{userId}` every `8000` ms (`8` seconds), plus immediately when logging in / switching accounts or returning from background.
3. **Smart Duplicate Prevention:** `seenIdsRef` tracks every notification ID already checked for the current user, and `notifiedSessionKeysRef` remembers `${userId}_${notificationId}` during the session. On login, up to the newest 3 unseen unread alerts appear immediately without timestamp timezone errors (important because SmarterASP cloud servers run in a US timezone while users are in PKT!).
4. **Live Bell Badge Sync:** Both the 8-second poll and `Mark Read` / `Mark All Read` in [NotificationsScreen.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Screens/NotificationsScreen.js) broadcast via `emitUnreadCount(...)` so the red number on the [HomeScreen.js](file:///C:/Users/ABUZAR/Desktop/RentUsedProducts/RentUsedHomeProductFrontend/src/Screens/HomeScreen.js) top-right Bell stays accurate in real time.

---

## 3. Complete Table of Notification Events & Tap Destinations

| Event (Who Triggers It) | Who Receives It | Backend `Type` | Tap Opens |
| :--- | :--- | :--- | :--- |
| Renter books product (`POST /api/rental`) | **Owner** ("New Booking Request!") & **Renter** ("Booking Request Sent!") | `"Booking"` / `"Rental"` | Owner → `/my-adds` · Renter → `/my-rentals` |
| Owner accepts booking (`PUT /api/rental/status/{id}` → `"Active"`) | **Renter** ("Rental Request Accepted!") | `"BookingAccepted"` | `/my-rentals` |
| Owner declines / Renter cancels booking | **Renter** / **Owner** ("Booking Request Declined" / "Booking Cancelled") | `"Cancellation"` | Renter → `/my-rentals` · Owner → `/my-adds` |
| Renter requests return (`PUT /api/rental/request-return/{id}`) | **Owner** ("Return Request Received!") | `"ReturnRequest"` | `/my-adds` (Returns tab) |
| Owner accepts return + rates renter (`PUT /api/rental/confirm-return/{id}`) | **Renter** ("Return Request Accepted!" + rating stars) | `"ReturnAccepted"` | `/my-rentals` |
| Renter rates product & owner (`PUT /api/rental/rate-product/{id}`) | **Owner** ("New Rating & Review Received!") | `"Rating"` | `/product/{productId}` |
| Courier request sent | **Nearby Couriers** ("New Delivery Request!") | `"DeliveryRequest"` | `/courier-home` |
| Courier accepts / picks up / drops off / declines | **Renter** & **Owner** | `"Delivery"` | `/my-rentals` |
| Recurring schedule runs or auto-fallbacks | **Renter** & **Owner** | `"Recurring"` | `/recurring-bookings` |
| Rented product becomes available again | **Wishlist Users** | `"Availability"` | `/product/{productId}` |

---

## 4. Likely Examiner / Demo Questions & Easy Answers

> [!NOTE]
> Use these short, confident answers during your demo:

1. **Q: Where did you implement push notifications?**
   - **A:** "On the backend in `RentalController.cs`, `DeliveriesController.cs`, `RecurringBookingProcessor.cs`, and `WishlistMatcher.cs` which persist notifications via `NotificationController.cs`. On the frontend in React Native using `@notifee/react-native`: helper logic in `src/utils/pushNotifications.js`, 8-second watcher `PushNotificationBridge.js` in `Root.js`, and the live top-right Bell badge in `HomeScreen.js`."

2. **Q: Which events send notifications now?**
   - **A:** "All core rental lifecycle events: new booking request, owner accept/decline booking, courier delivery requests & status updates, renter return request, owner confirm return & renter rating, customer product/owner rating & review, recurring bookings, cancellations, and wishlist availability."

3. **Q: Why 8 seconds instead of Firebase FCM?**
   - **A:** "Our `.NET 8` API on SmarterASP already stores every notification in SQL Server. Polling `/api/notification/my/{userId}` every 8 seconds with Notifee delivers real native Android heads-up banners without needing external Firebase billing/server credentials, and the UI layer can seamlessly attach FCM payloads later in production."

4. **Q: What happens if you test Renter and Owner on one phone (switching accounts)?**
   - **A:** "When you log out of Renter and log in as Owner, `PushNotificationBridge` resets for the new `userId` and immediately surfaces up to the newest 3 unseen unread alerts without relying on server-vs-phone clock comparison — so the Owner immediately receives the push banner and Bell badge."
