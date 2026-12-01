# RentUsedHomeProducts — Complete Demo Notes & Exact File/Line Reference

> **Purpose:** Complete guide for Tuesday's project demo showing **every new feature implemented**, **exact file paths**, **start-to-end line numbers**, and a **step-by-step live demo script**.

---

## 0. Pre-Demo Setup & Test Accounts (Run Before Demo)

### Quick Startup Commands
1. **Start Backend** (in `RentUsedHomeProduct-Backend\RentUsedHomeProduct-Backend`):
   ```powershell
   taskkill /F /IM RentUsedHomeProduct-Backend.exe 2>$null
   dotnet run --launch-profile http
   ```
   *(Runs on `http://0.0.0.0:5257` and `http://0.0.0.0:5255`)*
2. **Connect Android Phone via USB** (so phone reaches PC backend without firewall/Wi-Fi issues):
   ```powershell
   adb reverse tcp:5257 tcp:5257
   adb reverse tcp:8081 tcp:8081
   ```
3. **Database Info** (`appsettings.json` Lines 9–11):
   - **SQL Server:** `DESKTOP-AJME6BG`
   - **Database:** `RentUsedHomeProducts`

### Ready Demo Accounts (Password for ALL: `123456`)
| Role | Name | Email | Password | User ID | Extra Info |
|---|---|---|---|---|---|
| **Owner / Customer** | Usman Zahoor | `usman@rentused.pk` | `123456` | `21` | Owns 5 Rawalpindi products |
| **Renter / Customer** | Suleman Khan | `suleman@rentused.pk` | `123456` | `22` | Has completed ratings, rentals, wishlist |
| **Delivery Courier #1** | Shehryar Ali | `shehryar@rentused.pk` | `123456` | `23` | Motorcycle `RWP-7788` (Center Rawalpindi) |
| **Delivery Courier #2** | RiderAli | `riderali@test.com` | `123456` | `20` | Motorcycle `RIP-8899` (Saddar, Rawalpindi) |
| **Delivery Courier #3** | rider_usman_live | `rider_usman_live@rentused.pk` | `123456` | `24` | Motorcycle `RWP-1122` (Satellite Town, RWP) |

---

## 1. Feature 1: Booking Cancellation Flow (Renter Can Cancel Anytime Before Approval)

**What it does:** If a renter changes their mind after booking, they can cancel from **3 places** (Confirmation screen right after booking, My Rentals list, or Rental Detail screen). Cancelling immediately frees the booked dates, cancels any linked courier delivery, resets the product to `"Available"` (if no other rental is active today), notifies the owner, and notifies wishlist users waiting for that product.

### Backend (`RentUsedHomeProduct-Backend/RentUsedHomeProduct-Backend/`)
| File | Lines | What Was Added |
|---|---|---|
| `Controllers/RentalController.cs` | **L10–L11** | Dual routes `[Route("api/[controller]")]` and `[Route("api/rentals")]` so both `/api/rental/...` and `/api/rentals/...` work. |
| `Controllers/RentalController.cs` | **L424–L493** | **`CancelRental` (`PUT /api/rental/cancel/{id}`):** Validates rental exists & isn't already Cancelled/Completed (L427–L440) -> sets `rental.Status = "Cancelled"` (L442) -> cancels associated delivery if not delivered (L445–L449) -> checks if any other active rental exists today before restoring `product.Status = "Available"` (L452–L465) -> inserts `"Booking Cancelled"` notification for owner (L468–L479) -> triggers `NotifyWishlistUsersOfAvailability` (L483–L486). |
| `Controllers/RentalController.cs` | **L498–L590** | **`UpdateStatus` (`PUT /api/rental/status/{id}`):** Synchronized cancellation logic (cancels delivery L535–L543, smart `hasOtherActiveRental` check L553–L564, sends cancellation notification to owner L569–L583). |

### Frontend (`RentUsedHomeProductFrontend/`)
| File | Lines | What Was Added |
|---|---|---|
| `src/Screens/BookingConfirmationScreen.js` | **L1–L47** | Imported `Alert` & `XCircle`, added `isCancelling` state, extended auto-redirect timer from 10s to 60s so user has time to review or cancel. |
| `src/Screens/BookingConfirmationScreen.js` | **L62–L98** | **`handleCancelBooking`:** Shows confirmation `Alert.alert`, calls `PUT ${API_URL}/rental/cancel/${id}`, shows success popup and navigates to `/home`. |
| `src/Screens/BookingConfirmationScreen.js` | **L188–L201** | Red **"Cancel Booking Request"** button in `btnGroup` with loading spinner. |
| `src/Screens/BookingConfirmationScreen.js` | **L401–L420** | Red outline styling (`cancelBtn`, `cancelBtnInner`, `cancelBtnText`). |
| `src/Screens/MyRentalsScreen.js` | **L79–L96** | Added red badge styling for `"cancelled"` status in `getStatusColor`. |
| `src/Screens/MyRentalsScreen.js` | **L98–L126** | **`handleCancelBooking(rentalId, productName)`:** Confirmation popup -> calls `PUT ${API_URL}/rental/cancel/${rentalId}` -> refreshes list (`fetchRentals()`). |
| `src/Screens/MyRentalsScreen.js` | **L185–L206** | Pending rental cards show **"Pending Approval"** + **"Cancel Booking"** button (with `e.stopPropagation()` so tapping cancel doesn't open detail page); cancelled cards show red **"Booking Cancelled"** banner. |
| `src/Screens/MyRentalsScreen.js` | **L499–L548** | Styles for `pendingActionRow`, `cancelBookingBtn`, `cancelledAction`. |
| `src/Screens/RentalDetailScreen.js` | **L70–L101** | **`handleCancelBooking`:** Confirmation dialog -> calls `PUT ${API_URL}/rental/cancel/${rental.id}` -> refreshes details (`fetchRental()`). |
| `src/Screens/RentalDetailScreen.js` | **L126–L143** | Added `"pending"` (orange) and `"cancelled"` (red) colors in `getStatusStyle`. |
| `src/Screens/RentalDetailScreen.js` | **L245–L267** | Pending notice banner (explaining user can cancel anytime) + Cancelled red alert banner. |
| `src/Screens/RentalDetailScreen.js` | **L323–L341** | Fixed bottom footer **"Cancel Booking Request"** button when `rental.status === "pending"`. |
| `src/Screens/RentalDetailScreen.js` | **L644–L662** | Footer cancel button styles (`cancelFooterBtn`, `cancelFooterBtnInner`, `cancelFooterBtnText`). |

---

## 2. Feature 2: Advance Booking, Inclusive Day Count & Date Overlap Logic

**What it does:**
- **Inclusive Day Count:** Renting **16 Oct to 18 Oct** counts **3 days** (`16, 17, 18` -> `(end - start) + 1`). Renting **15 Oct to 15 Oct** counts **1 day** (single-day rental allowed!).
- **Overlap Collision Check:** An existing booking `[r.StartDate, r.EndDate]` conflicts with requested `[reqStart, reqEnd]` if and only if:
  `r.StartDate.Date <= reqEnd && r.EndDate.Date >= reqStart`
- **Advance Booking:** Even if a product is currently `"Rented"` today (e.g., 16–18 Oct), another user can select **19 Oct onwards** and advance-book it!

### Backend
| File | Lines | What Was Added |
|---|---|---|
| `Controllers/RentalController.cs` | **L226–L264** | **`CheckAvailability` (`GET /api/rental/availability/{productId}?startDate=...&endDate=...`):** Allows `reqStart == reqEnd` (1-day rental, L236), checks inclusive overlap `r.StartDate.Date <= reqEnd && r.EndDate.Date >= reqStart` ignoring `Cancelled` & `Completed` (L241–L248), returns exact `bookedFrom` & `bookedTo` if blocked (L250–L258) or `available: true` for advance booking (L260–L263). |
| `Controllers/RentalController.cs` | **L270–L289** | **`GetBookedRanges` (`GET /api/rentals/booked-ranges/{productId}`):** Returns all active/pending future booked date ranges for a product. |
| `Controllers/RentalController.cs` | **L295–L361** | **`Create` (`POST /api/rental`):** Allows 1-day rental (`reqStart > reqEnd`, L302), prevents past dates (L305), runs inclusive overlap check (L327–L338), computes inclusive `totalDays = (reqEnd - reqStart).Days + 1` (L341), calculates `TotalAmount = (PricePerDay * totalDays) + deliveryFee` (L356). |
| `Controllers/ProductController.cs` | **L26–L125** | **`GetAll` (`GET /api/products?startDate=...&endDate=...`):** Queries `bookedProductIds` overlapping requested date window (L41–L58), checks `includesToday` for currently unreturned `"Rented"` products, and **filters out all booked/rented products** (`!bookedProductIds.Contains(p.ProductId) && !(includesToday && p.Status == "Rented")`, L106–L113) so rented products are never returned for conflicting dates! |
| `Controllers/ProductController.cs` | **L126–L214** | Dynamically calculates `IsBookedForDates`, `CurrentStatus` (actual DB status today), and effective `Status` (`"Available"` or `"Rented"`), ranking by `ReviewCount` descending then `DistanceKm` ascending. |
| `Controllers/ProductController.cs` | **L271–L301** | **`GetById` (`GET /api/products/{id}`):** Includes `UpcomingBookings` array so frontend knows future reservations. |

### Frontend
| File | Lines | What Was Added |
|---|---|---|
| `src/context/DateFilterContext.js` | **L1–L46** | Global date state (`startDate`, `numberOfDays`, `hasDatesSelected`). `getEndDate()` (L16–L21) uses `endDate.setDate(endDate.getDate() + numberOfDays - 1)` for inclusive days (e.g., 16 Oct + 3 days - 1 = 18 Oct). |
| `src/Screens/HomeScreen.js` | **L104–L144** | Only fetches products when `hasDatesSelected` is true; clears `cityProducts` before date selection while locking live GPS in background. |
| `src/Screens/HomeScreen.js` | **L155–L208** | Passes `startDate` & `endDate` query params into `GET /api/products` when date filter is active. |
| `src/Screens/HomeScreen.js` | **L211–L249** | `handleApplyFilters` computes inclusive `end = startDate + days - 1`; `handleResetFilters` clears dates & hides products; `getFilteredProducts` returns `[]` before dates are selected and **strictly hides** any product where `p.isBookedForDates || p.status !== "Available"`. |
| `src/Screens/HomeScreen.js` | **L493–L546** | **Date-Filter Gate UI:** Before dates are selected (`!hasDatesSelected`), shows `"Select Rental Dates"` card with `"Set Dates & Filters"` button (no products shown). After applying dates, shows green Date Summary banner (with quick `Change` & `X` clear buttons) and ONLY available products! |
| `src/Screens/ProductDetailScreen.js` | **L97–L127** | `checkAvailability()` calls `/api/rental/availability/{id}` whenever dates change. |
| `src/Screens/ProductDetailScreen.js` | **L149–L166** | `handleBooking()`: Blocks only if `hasDatesSelected && !isAvailableForDates`; allows advance booking otherwise. |
| `src/Screens/ProductDetailScreen.js` | **L221–L260** | Status banners: Green `"✓ Available for Advance Booking"`, Red `"✗ Already booked for selected dates"`, or Amber `"Currently Rented Out (select future dates)"`. |
| `src/Screens/ProductDetailScreen.js` | **L425–L454** | Dynamic Footer CTA: Shows **"Notify Me When Available"** (Wishlist) if dates conflict, **"Advance Book Now"** if rented today but free on selected dates, or **"Book Now"**. |
| `src/Screens/BookingScreen.js` | **L66–L89** | `checkDateAvailability(sDate, nDays)`: Real-time live availability check every time start date or day count changes. |
| `src/Screens/BookingScreen.js` | **L126–L131** | `getCalculatedEndDate()`: Inclusive end date (`startDate + numberOfDays - 1`). |
| `src/Screens/BookingScreen.js` | **L380–L400** | Submit button automatically disables & turns **Red ("Dates Unavailable - Change Dates")** on conflict, or **Purple ("Send Booking Request")** when free. |

---

## 3. Feature 3: Interactive Map, Live User GPS, Radius Filter & Haversine Distance

**What it does:** Owners pinpoint exact pickup locations + pickup radius (`2–15 km`) on an interactive Leaflet/OpenStreetMap map. Customers automatically get live GPS coordinates (multi-tier fallback: Android GPS -> Network/Wi-Fi -> `ip-api.com` -> `ipwho.is` -> City coords), see exact km distance on every product card via **Haversine Formula**, filter by radius (`2, 3, 4, 5, 10 km`), and view nearby products as pins on the map. Products are ranked by **Maximum Reviews Descending, then Nearest Distance Ascending**.

### Backend
| File | Lines | What Was Added |
|---|---|---|
| `Models/Product.cs` | **L39–L46** | Added `Latitude`, `Longitude`, and `RadiusKm` columns to `Products`. |
| `Controllers/ProductController.cs` | **L27–L32** & **L104–L159** | `GetAll` accepts `lat`, `lng`, `radiusKm`. Computes `DistanceKm` using `CalculateHaversineDistance`, filters `DistanceKm <= radiusKm` (L146–L150), and sorts `.OrderByDescending(p => p.ReviewCount).ThenBy(p => p.DistanceKm ?? 999999)` (L153–L156). |
| `Controllers/ProductController.cs` | **L783–L795** | **`CalculateHaversineDistance(lat1, lon1, lat2, lon2)`:** C# spherical Earth distance formula ($R = 6371\text{ km}$), rounded to 1 decimal. |

### Frontend
| File | Lines | What Was Added |
|---|---|---|
| `src/utils/locationUtils.js` | **L3–L70** | `PAKISTANI_CITIES_COORDS` dictionary (11 cities) + `getCityCoords()`. |
| `src/utils/locationUtils.js` | **L72–L92** | `requestLocationPermission()`: Requests both `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` for Android 12+ compatibility. |
| `src/utils/locationUtils.js` | **L95–L148** | `fetchUserCurrentLocation()`: Multi-tier resolver (Permission -> `http://ip-api.com/json` with 3.5s timeout -> `https://ipwho.is/` fallback -> city coordinates fallback). |
| `src/utils/locationUtils.js` | **L151–L164** | `calculateDistanceKm(lat1, lon1, lat2, lon2)`: JavaScript Haversine formula returning km rounded to 1 decimal. |
| `src/Components/LocationMapPicker.js` | **L27–L43** | `QUICK_AREAS` Pakistani presets + `RADIUS_OPTIONS = [2, 3, 4, 5, 10, 15]`. |
| `src/Components/LocationMapPicker.js` | **L91–L130** | `performGpsLocate()`: Native location fetch + sends `SET_CENTER` and `LOCATE_NOW` messages into WebView. |
| `src/Components/LocationMapPicker.js` | **L133–L339** | Embedded **Leaflet.js** HTML/JS map: Draggable pin marker (L185–L188), purple radius circle `#9333EA` (L191–L197), nearby product circle markers with popups in filter mode (L226–L244), 3-tier HTML5 geolocation `locateUser()` (L247–L316), bidirectional RN<->WebView messaging (L318–L335). |
| `src/Components/LocationMapPicker.js` | **L342–L400** | `fetchAddress()` (nearest preset + OpenStreetMap Nominatim reverse geocoding) & `handleWebViewMessage()`. |
| `src/Components/LocationMapPicker.js` | **L404–L475** | Preset selector, radius selector (`SET_RADIUS`), address search via Nominatim, and confirm callback. |
| `src/Screens/HomeScreen.js` | **L104–L139** | `initializeUserLocation()`: Auto-fetches user GPS on mount and refreshes product distances. |
| `src/Screens/HomeScreen.js` | **L150–L203** | `fetchProducts()`: Sends `lat`, `lng`, `radiusKm` to backend + client-side `calculateDistanceKm` fallback (L173–L182). |
| `src/Screens/HomeScreen.js` | **L261–L271** | Client-side sorting: Maximum `reviewCount` descending, then nearest `distanceKm` ascending. |
| `src/Screens/HomeScreen.js` | **L436–L462** | Nearby Radius chips (`All`, `2 km`, `3 km`, `4 km`, `5 km`, `10 km`) with auto-GPS lock. |
| `src/Screens/HomeScreen.js` | **L745–L765** | `<LocationMapPicker mode="filter" nearbyProducts={...} />` modal integration. |
| `src/Screens/AddProductScreen.js` | **L883–L905** | `<LocationMapPicker mode="select" />` for owners to pinpoint listing location & radius when adding a product. |

---

## 4. Feature 4: Keyword / Search-Demand Wishlist & Multi-Match Notifications

**What it does:** Instead of locking a wishlist entry to one particular `product_id`, users wishlist a **search keyword / item type** (e.g., `"sofa"`, `"laptop"`, `"drill"`) — either right from `HomeScreen` when their search finds no available items, or via the Quick-Add bar on `WishlistScreen`, or from `ProductDetailScreen`. Whenever **ANY matching product** is newly listed (`POST /api/products`), updated to Available, returned (`ConfirmReturn`), or freed by cancellation (`CancelRental`), every waiting user automatically gets an individual notification for that product. **If 2 available sofas match, the user receives 2 separate alerts (one for each sofa) AND sees both sofas inside `WishlistScreen` ready to rent!**

### Backend
| File | Lines | What Was Added |
|---|---|---|
| `migrate_wishlist_keyword.sql` | **L1–L56** | SQL Server migration making `product_id` nullable and adding `search_keyword`, `category_id`, `desired_start_date`, `desired_end_date`, `city`, plus filtered unique indexes. |
| `Models/Wishlist.cs` | **L6–L47** | Updated `Wishlists` model with nullable `ProductId`, `SearchKeyword`, `CategoryId`, `DesiredStartDate`, `DesiredEndDate`, `City`. |
| `Services/WishlistMatcher.cs` | **L1–L240** | Core matching & alert engine: `IsProductMatch` (L12–L57: matches Title/Description/Category/SubCategory & excludes owner), `IsProductAvailableForWishlistAsync` (L62–L84: date-aware overlap check), `NotifyMatchingWishlistsForProductAsync` (L91–L160: sends distinct alert per matching product), `FindMatchingAvailableProductsAsync` (L166–L238: returns ALL currently available matches e.g. 2 sofas -> 2 alerts). |
| `Controllers/WishlistController.cs` | **L22–L104** | **`AddKeyword` (`POST /api/wishlist/add-keyword`):** Saves keyword/category demand wishlist (`ProductId = null`) and triggers alerts for any matching available products. |
| `Controllers/WishlistController.cs` | **L109–L177** | **`Toggle` (`POST /api/wishlist/toggle`):** Saves generic keyword/SubCategory alert (`ProductId = null`) instead of locking to 1 product. |
| `Controllers/WishlistController.cs` | **L182–L250** | `CheckKeyword`, `Check`, and `CheckMatches` endpoints. |
| `Controllers/WishlistController.cs` | **L256–L345** | **`GetMyWishlist` (`GET /api/wishlist/my/{userId}`):** Returns each keyword wishlist item along with **`MatchCount`** and **`MatchingProducts`** (all currently available sofas/items) while syncing individual alerts. |
| `Controllers/ProductController.cs` | **L489–L493** & **L722–L725** | Triggers `WishlistMatcher.NotifyMatchingWishlistsForProductAsync` automatically whenever a new product is listed or updated to Available. |
| `Controllers/RentalController.cs` | **L720–L723** | `NotifyWishlistUsersOfAvailability` delegates to `WishlistMatcher.NotifyMatchingWishlistsForProductAsync` on Cancel & Return. |
| `Controllers/NotificationController.cs` | **L22–L132** | Full notification CRUD: `GetMyNotifications`, `GetUnreadCount`, `MarkAsRead`, `MarkAllAsRead`, `Delete`. |

### Frontend
| File | Lines | What Was Added |
|---|---|---|
| `src/Screens/HomeScreen.js` | **L105–L147** & **L652–L695** | `handleAddSearchToWishlist` + **"Add '{keyword}' to Wishlist"** card inside empty search results when a searched item (e.g. `"sofa"`) is not available for the selected dates. |
| `src/Screens/WishlistScreen.js` | **L1–L455** | Quick-Add Keyword Alert bar at top + Keyword cards showing `"Looking for: 'sofa'"`, green **`"2 Available Matches Found!"`** badge, and tappable mini-cards for **every** matching available product! |
| `src/Screens/ProductDetailScreen.js` | **L65–L97** | `handleToggleWishlist()` sends date range & registers generic item-type wishlist alert. |
| `src/Screens/NotificationsScreen.js` | **L21–L175** | Displays individual alerts for every available matching product (tap marks read & opens that exact product). |

---

## 5. Feature 5: Courier Role, Vehicle Setup, Live GPS Radar & Dual-OTP Delivery

**What it does:** Unified Sign-Up lets users register as **Customer** or **Courier**. New couriers go straight to `CourierInfoScreen` to enter vehicle type, plate number, and lock device GPS. On `CourierHomeScreen`, riders toggle Online/Offline, see pending delivery jobs plotted on a Leaflet radar map sorted by proximity, accept a job, take condition photos, verify **4-digit Pickup OTP** from Owner, stream live GPS while in transit, and verify **4-digit Dropoff OTP** from Renter. Owners & Renters track the rider live on `DeliveryTrackingScreen`.

### Backend
| File | Lines | What Was Added |
|---|---|---|
| `Models/User.cs` | **L39–L58** | Added `Role`, `VehicleType`, `VehiclePlate`, `IsOnline`, `CurrentLatitude`, `CurrentLongitude`, `LastLocationUpdated`. |
| `Models/Delivery.cs` | **L6–L77** | `Deliveries` table model (1-to-1 with `Rentals`) storing pickup/dropoff addresses & coords, `PickupOtp`, `DropoffOtp`, `ConditionPhotos`, `CourierLatitude/Longitude`, status lifecycle. |
| `Controllers/UserController.cs` | **L34–L91** | `Register` returns JWT token + full profile including `role`, `vehicleType`, `vehiclePlate`. |
| `Controllers/UserController.cs` | **L213–L280** | Courier endpoints: `PUT /api/users/{id}/courier-status` (Online/Offline L213–L231), `PUT /api/users/{id}/location` (GPS update L234–L249), `PUT /api/users/{id}/courier-info` (Profile + Vehicle + GPS L252–L280). |
| `migrate_delivery_requests.sql` | **L1–L45** | Created `Delivery_Requests` table (`request_id`, `delivery_id`, `courier_id`, `status`, `created_at`, `responded_at`) & synced GPS coordinates for all 3 Rawalpindi demo couriers. |
| `Models/DeliveryRequest.cs` | **L6–L35** | `Delivery_Requests` entity model supporting 1-to-many targeted courier requests. |
| `Controllers/RentalController.cs` | **L364–L452** | When booking uses `"CourierDelivery"`, creates `Delivery` with 4-digit OTPs AND dispatches `Delivery_Requests` + `"New Delivery Request!"` notifications to every selected nearby courier (`RequestedCourierIds`). |
| `Controllers/DeliveriesController.cs` | **L20–L190** | `GET /api/deliveries/couriers/nearby` (all nearby delivery services sorted by live GPS Haversine distance), `GET /api/deliveries/requests/{courierId}`, and targeted `GET /api/deliveries/available?courierId=...`. |
| `Controllers/DeliveriesController.cs` | **L460–L750** | `POST /api/deliveries/{id}/send-requests` (send to 1+ additional couriers), `POST /api/deliveries/{id}/decline` (keeps request alive for other couriers), and **First-Accept-Wins `POST /api/deliveries/{id}/accept`** (assigns winner, **destroys requests & unread alerts for all other delivery services**, and notifies Renter + Owner!). |
| `Controllers/DeliveriesController.cs` | **L402–L452** | `POST /api/deliveries/{id}/pickup`: Validates `PickupOtp`, saves condition photos, sets status `InTransit`, marks Rental `Active`. |
| `Controllers/DeliveriesController.cs` | **L454–L505** | `POST /api/deliveries/{id}/dropoff`: Validates `DropoffOtp`, marks delivery `Delivered` with timestamp. |
| `Controllers/DeliveriesController.cs` | **L507–L545** | `POST /api/deliveries/{id}/location`: Updates live `CourierLatitude` & `CourierLongitude`. |

### Frontend
| File | Lines | What Was Added |
|---|---|---|
| `src/Screens/LoginScreen.js` | **L83–L155** | Unified Customer/Courier sign-up & login; routes new Couriers to `/courier-info` and existing Couriers to `/courier-home`. |
| `src/Screens/CourierInfoScreen.js` | **L1–L818** | Dedicated courier onboarding: personal info, vehicle type selector (Motorcycle/Car/Rickshaw/Pickup), plate input, and live device GPS calibration. |
| `migrate_remote_dropoff.sql` | **L1–L20** | Added `recipient_name`, `recipient_phone`, and `booked_for_other` columns to `Deliveries` (for renting remotely anywhere — e.g., user in Lahore booking for family in Rawalpindi!). |
| `src/Screens/BookingScreen.js` | **L52–L105**, **L482–L580**, **L825–L848** | **Ride-Booking Style Pickup → Dropoff Anywhere:** Pin Dropoff on Map (`LocationMapPicker`), real Haversine Trip Distance (`km`), **"Booking for Family / Someone Else?"** toggle with Recipient Name & Phone, and fetches nearby delivery services near the **Product Pickup/Dropoff city** (e.g., Rawalpindi riders even when user is in Lahore!). |
| `src/Screens/CourierHomeScreen.js` | **L116–L125**, **L347–L395**, **L569–L582** | Added **Notifications Bell Icon with Live Red Unread Badge** on Delivery Role screen (`GET /notification/unread-count/{userId}`) + shows Family/Recipient name & phone on received request cards! |
| `src/Screens/CourierDeliveryScreen.js` | **L444–L465** | Shows Family/Recipient name, phone & 1-tap Call button on Step 2 Dropoff card when booked remotely for family. |
| `src/Screens/NotificationsScreen.js` | **L76–L86**, **L114–L122** | Couriers tapping `"DeliveryRequest"` notifications route directly to `/courier-home` with dedicated Truck icon. |
| `src/Screens/DeliveryTrackingScreen.js` | **L34–L300** | Live tracking map (10s polling) showing Pickup pin, Dropoff pin, and live Rider pin + displays relevant OTP. |

---

## 6. Feature 6: Authentication (BCrypt + JWT), Ratings & Resilient Offline Networking

| File | Lines | What Was Added |
|---|---|---|
| `Controllers/UserController.cs` | **L34–L164** | BCrypt password hashing on Register (`BCrypt.Net.BCrypt.HashPassword`), BCrypt verification on Login (`BCrypt.Net.BCrypt.Verify`), and 7-day JWT generation. |
| `Controllers/RentalController.cs` | **L599–L697** | `RateProduct` (renter rates product & owner, recalculates `Product.AvgRating` & `User.AvgOwnerRating`) and `ConfirmReturn` (owner confirms return, rates renter, recalculates `User.AvgRenterRating`, sets Product `Available`, triggers wishlist notifications). |
| `src/utils/api.js` | **L1–L73** | Global Axios configuration: `localhost:5257` primary (USB ADB reverse), 5-second timeout (`timeout = 5000`), automatic fallback interceptor switching between USB `localhost:5257` and Wi-Fi IP so loading never hangs. |
| `src/Components/StarRating.js` | **Full File** | Fractional star rating component (e.g., `4.8 ⭐ (2)`). |

---

## 7. Feature 7: Recurring Bookings (e.g., Every Friday) & Smart Auto-Fallback to Best-Rated Similar Item

**What it does:** Users who have a recurring event (e.g., **Every Friday**, Weekly / Bi-Weekly / Monthly) can toggle **"Make it Recurring"** right on `BookingScreen`. A background scheduler (`RecurringBookingBackgroundService`) automatically sends booking requests 2 days before each upcoming Friday — and users can also trigger the next Friday immediately on `RecurringBookingsScreen` for live demos! If the original product is unavailable on an upcoming Friday, the **Smart Auto-Fallback Engine** automatically finds an available **similar item** (same subcategory/category) from **another owner** ranked by **Best Rating & Most Reviews**, sends the booking request to that owner, and notifies both Renter and Owner!

### Backend
| File | Lines | What Was Added |
|---|---|---|
| `migrate_recurring_bookings.sql` | **L1–L47** | SQL Server migration creating `Recurring_Bookings` table and adding `recurring_id`, `is_fallback_match`, `fallback_reason` to `Rentals`. |
| `Models/RecurringBooking.cs` | **L6–L66** | `Recurring_Bookings` entity model (`DayOfWeek`, `Frequency`, `DurationDays`, `NextOccurrenceDate`, `TotalOccurrences`, `CompletedOccurrences`, `AutoFallbackEnabled`, `Status`). |
| `Models/Rental.cs` | **L57–L64** | Added `RecurringId`, `IsFallbackMatch`, `FallbackReason` columns. |
| `Services/RecurringBookingProcessor.cs` | **L1–L299** | Core engine: `CalculateNextDateForDayOfWeek` (L33–L39), `AdvanceOccurrenceDate` (L44–L52), `ProcessOccurrenceAsync` (L81–L297) — checks original availability first (L121), then runs **Smart Auto-Fallback** ranking similar available products by `SameSubCat -> AvgRating DESC -> ReviewCount DESC` (L133–L185), creates `Pending` rental + delivery, and notifies both Owner & Renter (L248–L271). |
| `Services/RecurringBookingBackgroundService.cs` | **L1–L50** | Background `HostedService` registered in `Program.cs` (**L53**) that automatically checks due recurring schedules (`NextOccurrenceDate <= Today + 2 days`) every 5 minutes. |
| `Controllers/RecurringBookingController.cs` | **L1–L420** | REST API: `POST /api/recurring` (Create & process 1st Friday), `GET /api/recurring/my/{userId}` (List schedules + occurrences), `POST /api/recurring/trigger-next/{id}` (Book next Friday), `POST /api/recurring/skip-next/{id}` (Skip single cancelled Friday), `PUT /api/recurring/cancel/{id}` (Stop recurring + auto-cancel upcoming pending bookings + notify owners & wishlists), `PUT /api/recurring/stop-all/{userId}` (Stop ALL from Settings), `PUT /api/recurring/status/{id}`, `DELETE /api/recurring/{id}`. |

### Frontend
| File | Lines | What Was Added |
|---|---|---|
| `src/Screens/BookingScreen.js` | **L52–L70**, **L156–L196**, **L402–L504** | Interactive **"Make it Recurring"** switch card with Day-of-Week chips (`Sun–Sat`, default `Fri`), Frequency (`Weekly`/`Bi-Weekly`/`Monthly`), Occurrences (`2x–8x`), and **"Smart Auto-Fallback"** switch. |
| `src/Screens/RecurringBookingsScreen.js` | **L1–L445** | Dedicated Recurring Schedules screen (linked from `ProfileScreen.js` L70 & `/recurring-bookings`) showing schedules, **`Original Item`** vs **`✨ Smart Fallback`** occurrences, and **`Book Next Friday`**, **`Skip Next`**, **`Pause/Resume`**, and **`Stop & Cancel`** buttons. |
| `src/Screens/SettingsScreen.js` | **L1–L455** | Dedicated **Settings** screen (linked from `ProfileScreen.js` L75 & `/settings` in `routes.js` L112) with **"Recurring Bookings Control"** center: **`Skip Friday`**, **`Pause/Resume`**, **`Stop`** (auto-cancels upcoming pending Friday bookings), and **`Stop ALL Recurring Processes`** button! |

---

## 8. Tuesday Demo Live Walkthrough Script (Step-by-Step, ~10 Mins)

Follow this exact order during your demo so every feature shines without hiccups:

1. **Login as Renter (`suleman@rentused.pk` / `123456`)**
   - Point out JWT + BCrypt authentication and automatic live GPS detection on HomeScreen.
2. **Show Map, Live GPS & Radius Search (HomeScreen)**
   - Point out distance badges (`📍 X.X km away`) and sorting (most reviews first, then nearest).
   - Tap `5 km` or `10 km` radius chips -> show filtered results.
   - Open the **Map icon** (`LocationMapPicker`) -> show draggable pin, purple coverage circle, product markers with popups, and search bar.
3. **Show Wishlist & Product Reviews**
   - Tap a product (e.g., *Chinyoti Sofa* or *Microwave Oven*) -> show fractional star ratings (`4.8 ⭐`) & customer reviews.
   - Tap the **Heart icon** -> show `"Added to Wishlist"` toast -> open Wishlist screen to show it saved.
4. **Show Advance Booking & Inclusive Day Count (16–18 Oct = 3 Days)**
   - On HomeScreen, open Date Filter -> select a 1-day range (show `1 Day`) and then a 3-day range (e.g., 16 to 18 -> show `3 Days`).
   - Open a product -> tap **Book Now** -> select **Courier Delivery** or **Self-Pickup** -> submit booking.
   - **Demonstrate Date Overlap Protection:** Go back and try selecting those exact same dates -> show red **"✗ Already booked for selected dates"** banner & disabled red button. Then pick the **next day** -> show green **"✓ Available for Advance Booking"**!
5. **Show Booking Cancellation (New Feature!)**
   - On `BookingConfirmationScreen` (or open **My Rentals** / **Rental Detail**), tap **"Cancel Booking Request"** -> confirm alert -> show status turns red **CANCELLED**.
   - Re-check those exact dates -> immediately available again!
6. **Switch to Owner (`usman@rentused.pk` / `123456`)**
   - Tap the **Notification Bell** -> show the live **"Booking Cancelled"** notification received automatically!
   - Open **My Ads** -> show Owner dashboard (Listings, Incoming Requests, Active, Returns, History) + Add Product screen with **LocationMapPicker** pin & radius selector.
7. **Switch to Courier (`shehryar@rentused.pk` / `123456`)**
   - Show Courier Dashboard with Online toggle, Leaflet job radar map, Vehicle Info screen (`Motorcycle - RWP-7788`), Accept Job, and Dual-OTP handover screen!


---

## 9. Multi-Item Recurring Function Bundles — Whole-Bundle Switch to Same Owner (New!)

When a user books multiple items together for a recurring function (e.g., **Sofa + Microwave + Chairs** every Friday) from an Owner, if **even 1 item is missing/unavailable** on an upcoming Friday, the system automatically searches for **another SINGLE owner (same user)** who has **ALL** similar required items available (ranked by best average rating & review count) and switches the **ENTIRE function bundle** to that same owner!

- **SQL Migration**: `RentUsedHomeProduct-Backend/migrate_recurring_bundles.sql`
  - Created `Recurring_Booking_Items` (`item_id`, `recurring_id`, `product_id`, `category_id`, `sub_category_id`, `title_snapshot`).
  - Added `bundle_name` & `prefer_same_owner_bundle` to `Recurring_Bookings`, and `occurrence_number` to `Rentals`.
- **Backend**:
  - `Models/RecurringBookingItem.cs`, `Models/RecurringBooking.cs` (L61-L78), `Models/Rental.cs` (L66-L67), `Data/AppDbContext.cs` (L21, L111-L122).
  - `Services/RecurringBookingProcessor.cs` (L130-L435): `FindBestCompleteOwnerAssignment` finds a 1-to-1 distinct matching across all items for each candidate owner; picks the highest-rated single owner who has ALL items available; falls back gracefully per-item only if no single owner has every item.
  - `Controllers/RecurringBookingController.cs`: Added `GET /api/recurring/owner-products/{ownerId}?excludeProductId=...` (L21-L51), upgraded `POST /api/recurring` (`ProductIds`, `BundleName`, `PreferSameOwnerBundle`) and `GET /api/recurring/my/{userId}` (`bundleItems`, `isBundle`, `itemCount`).
- **Frontend**:
  - `BookingScreen.js`: Toggle **Make it Recurring** -> shows owner's other items to bundle (`Function Bundle`) + **All Items from Same Owner** switch.
  - `RecurringBookingsScreen.js` & `SettingsScreen.js`: Displays `📦 N-Item Function Bundle` pill, bundled items list, and `✨ Whole Bundle → Same Owner` badge on switched occurrences.
