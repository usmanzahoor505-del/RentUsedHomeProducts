# RentUsedHomeProducts — Offline Task & Viva Cheat Sheet (No Internet Needed)

> **Purpose:** Complete offline reference for next month's **no-internet practical task / exam / viva**. Contains all SQL Server queries, exact table/column names, C# Entity Framework Core / LINQ templates, React Native snippets, formulas, and viva Q&A.

---

## 1. Database Schema Quick Reference (SQL Server)

- **Server:** `DESKTOP-AJME6BG`
- **Database:** `RentUsedHomeProducts`

| Table Name | Primary Key | All Columns (Exact SQL Names) |
|---|---|---|
| **`Users`** | `user_id` | `user_id`, `username`, `email`, `Password`, `city`, `phone_no`, `cnic`, `avg_owner_rating`, `avg_renter_rating`, `role` (`Customer`/`Courier`), `vehicle_type`, `vehicle_plate`, `is_online`, `current_latitude`, `current_longitude`, `last_location_updated` |
| **`Products`** | `product_id` | `product_id`, `title`, `description`, `user_id` (FK->Users), `category_id` (FK->Categories), `sub_category_id` (FK->Categories), `condition`, `price_per_day`, `status` (`Available`/`Rented`), `location`, `latitude`, `longitude`, `radius_km`, `avg_rating` |
| **`Categories`** | `category_id` | `category_id`, `category_name`, `description`, `parent_id` (NULL for main category, else FK->Categories) |
| **`Category_Attributes`** | `attribute_id` | `attribute_id`, `name`, `type`, `attributes_list`, `category_id` (FK->Categories) |
| **`Product_Attribute_Values`** | `id` | `id`, `product_id` (FK->Products), `category_attribute_id` (FK->Category_Attributes), `attribute_name`, `value` |
| **`Product_Images`** | `image_id` | `image_id`, `product_id` (FK->Products), `image_url`, `is_primary` |
| **`Rentals`** | `rental_id` | `rental_id`, `product_id`, `owner_id`, `renter_id`, `start_date`, `end_date`, `product_review`, `renter_review`, `owner_review`, `product_rating`, `owner_rating`, `renter_rating`, `total_amount`, `status` (`Pending`/`Active`/`Awaiting_Return`/`Completed`/`Cancelled`), `delivery_option` (`SelfPickup`/`CourierDelivery`), `delivery_fee` |
| **`Wishlists`** | `wishlist_id` | `wishlist_id`, `user_id`, `product_id` *(NULLABLE)*, `search_keyword` *(e.g. `'sofa'`)*, `category_id`, `desired_start_date`, `desired_end_date`, `city`, `notify_on_available`, `created_at` *(Filtered UNIQUE on `(user_id, search_keyword)` & `(user_id, product_id)`)* |
| **`Notifications`** | `notification_id` | `notification_id`, `user_id`, `product_id`, `title`, `message`, `type` (`Availability`/`Cancellation`/`Delivery`/`System`), `is_read`, `created_at` |
| **`Deliveries`** | `delivery_id` | `delivery_id`, `rental_id` (1-to-1 FK->Rentals), `courier_id` (FK->Users), `status` (`Pending`/`Assigned`/`InTransit`/`Delivered`/`Cancelled`), `pickup_address`, `pickup_latitude`, `pickup_longitude`, `dropoff_address`, `dropoff_latitude`, `dropoff_longitude`, `distance_km`, `delivery_fee`, `pickup_otp`, `dropoff_otp`, `condition_photos`, `courier_latitude`, `courier_longitude`, `recipient_name`, `recipient_phone`, `booked_for_other`, `created_at`, `picked_up_at`, `delivered_at` |
| **`Delivery_Requests`** | `request_id` | `request_id`, `delivery_id` (FK->Deliveries CASCADE), `courier_id` (FK->Users), `status` (`Pending`/`Accepted`/`Declined`), `created_at`, `responded_at` *(UNIQUE on `(delivery_id, courier_id)` — other rows destroyed on First-Accept!)* |
| **`Recurring_Bookings`** | `recurring_id` | `recurring_id`, `renter_id` (FK->Users), `original_product_id` (FK->Products), `category_id`, `sub_category_id`, `day_of_week` (`0=Sun..5=Fri..6=Sat`), `frequency` (`Weekly`/`BiWeekly`/`Monthly`), `duration_days`, `delivery_option`, `delivery_address`, `delivery_fee`, `next_occurrence_date`, `total_occurrences`, `completed_occurrences`, `status` (`Active`/`Paused`/`Cancelled`/`Completed`), `auto_fallback_enabled`, `created_at` *(Plus `Rentals`: `recurring_id`, `is_fallback_match`, `fallback_reason`)* |

---

## 2. SQL Server Queries Cheat Sheet (Copy-Paste Ready for SSMS / `sqlcmd`)

### 2.1 Quick Inspection Queries
```sql
USE RentUsedHomeProducts;

-- View all users & roles
SELECT user_id, username, email, role, city, vehicle_type, vehicle_plate, is_online FROM Users;

-- View all products with Owner Name, Category Name, and Primary Image
SELECT p.product_id, p.title, p.price_per_day, p.status, p.location,
       p.latitude, p.longitude, p.avg_rating,
       u.username AS OwnerName, c.category_name,
       (SELECT TOP 1 image_url FROM Product_Images WHERE product_id = p.product_id ORDER BY is_primary DESC) AS PrimaryImage
FROM Products p
JOIN Users u ON p.user_id = u.user_id
JOIN Categories c ON p.category_id = c.category_id;

-- View all rentals with Product, Owner, Renter & Inclusive Day Count
SELECT r.rental_id, p.title, o.username AS Owner, ren.username AS Renter,
       CAST(r.start_date AS DATE) AS StartDate,
       CAST(r.end_date AS DATE) AS EndDate,
       DATEDIFF(DAY, r.start_date, r.end_date) + 1 AS TotalDays,
       r.total_amount, r.status, r.delivery_option
FROM Rentals r
JOIN Products p ON r.product_id = p.product_id
JOIN Users o ON r.owner_id = o.user_id
JOIN Users ren ON r.renter_id = ren.user_id
ORDER BY r.rental_id DESC;
```

### 2.2 Date Overlap & Advance Availability Check (SQL)
```sql
-- Check if Product 30 is already booked between '2026-10-16' and '2026-10-18'
DECLARE @ProductId INT = 30;
DECLARE @ReqStart DATE = '2026-10-16';
DECLARE @ReqEnd   DATE = '2026-10-18';

SELECT rental_id, start_date, end_date, status
FROM Rentals
WHERE product_id = @ProductId
  AND status NOT IN ('Cancelled', 'Completed')
  AND CAST(start_date AS DATE) <= @ReqEnd
  AND CAST(end_date AS DATE)   >= @ReqStart;
-- If 0 rows returned -> AVAILABLE for booking / advance booking!
-- If >= 1 row returned -> CONFLICT (Already booked)!
```

### 2.3 Find ALL Products Available for a Given Date Range
```sql
DECLARE @ReqStart DATE = '2026-10-19';
DECLARE @ReqEnd   DATE = '2026-10-21';

SELECT p.product_id, p.title, p.price_per_day, p.status AS CurrentStatus
FROM Products p
WHERE p.status IN ('Available', 'Rented')
  AND NOT EXISTS (
      SELECT 1 FROM Rentals r
      WHERE r.product_id = p.product_id
        AND r.status NOT IN ('Cancelled', 'Completed')
        AND CAST(r.start_date AS DATE) <= @ReqEnd
        AND CAST(r.end_date AS DATE)   >= @ReqStart
  );
```

### 2.4 Haversine Distance Search in Pure SQL (Find Products Within X km)
```sql
DECLARE @UserLat FLOAT = 33.5973; -- Rawalpindi Center
DECLARE @UserLng FLOAT = 73.0479;
DECLARE @MaxKm   FLOAT = 5.0;

SELECT * FROM (
    SELECT p.product_id, p.title, p.location, p.price_per_day,
           ROUND(
               6371 * ACOS(
                   COS(RADIANS(@UserLat)) * COS(RADIANS(p.latitude)) *
                   COS(RADIANS(p.longitude) - RADIANS(@UserLng)) +
                   SIN(RADIANS(@UserLat)) * SIN(RADIANS(p.latitude))
               ), 1
           ) AS DistanceKm
    FROM Products p
    WHERE p.latitude IS NOT NULL AND p.longitude IS NOT NULL
) AS Nearby
WHERE DistanceKm <= @MaxKm
ORDER BY DistanceKm ASC;
```

### 2.5 Ranking by Maximum Reviews & Average Rating
```sql
SELECT p.product_id, p.title, p.price_per_day,
       COUNT(CASE WHEN r.product_rating > 0 OR r.product_review IS NOT NULL THEN 1 END) AS ReviewCount,
       ROUND(AVG(CAST(r.product_rating AS FLOAT)), 1) AS AvgRating
FROM Products p
LEFT JOIN Rentals r ON p.product_id = r.product_id
GROUP BY p.product_id, p.title, p.price_per_day
ORDER BY ReviewCount DESC, AvgRating DESC;
```

### 2.6 Wishlist & Notification Queries
```sql
-- See everyone waiting on Product 30
SELECT w.wishlist_id, u.user_id, u.username, p.title, w.notify_on_available
FROM Wishlists w
JOIN Users u ON w.user_id = u.user_id
JOIN Products p ON w.product_id = p.product_id
WHERE w.product_id = 30 AND w.notify_on_available = 1;

-- Insert a notification manually for all users who wishlisted Product 30
INSERT INTO Notifications (user_id, product_id, title, message, type, is_read, created_at)
SELECT DISTINCT w.user_id, p.product_id,
       'Item Back For Rent!',
       'Good news! ''' + p.title + ''' is now available for rent.',
       'Availability', 0, GETDATE()
FROM Wishlists w
JOIN Products p ON w.product_id = p.product_id
WHERE w.product_id = 30 AND w.notify_on_available = 1;

-- Unread notification count per user
SELECT user_id, COUNT(*) AS UnreadCount
FROM Notifications
WHERE is_read = 0
GROUP BY user_id;

-- Mark all notifications read for user 21
UPDATE Notifications SET is_read = 1 WHERE user_id = 21;
```

### 2.7 Cancel a Booking Safely (Transaction)
```sql
DECLARE @RentalId INT = 1020;

BEGIN TRANSACTION;
    UPDATE Rentals SET status = 'Cancelled' WHERE rental_id = @RentalId;
    UPDATE Deliveries SET status = 'Cancelled' WHERE rental_id = @RentalId AND status <> 'Delivered';
    UPDATE Products SET status = 'Available'
    WHERE product_id = (SELECT product_id FROM Rentals WHERE rental_id = @RentalId);
COMMIT;
```

### 2.8 Reset Password to `123456` (Verified BCrypt Hash)
```sql
-- BCrypt hash for plaintext '123456':
UPDATE Users
SET Password = '$2a$11$M.sj.XFei3ome1z2NGj4Pule.Qvo7a.6cXy.zYLHQuCQoxf55Iqmi'
WHERE email IN ('usman@rentused.pk', 'suleman@rentused.pk', 'shehryar@rentused.pk');
```

### 2.9 Delivery & OTP Check Query
```sql
SELECT d.delivery_id, d.rental_id, d.status, d.pickup_otp, d.dropoff_otp,
       d.pickup_address, d.dropoff_address, d.delivery_fee,
       c.username AS CourierName, p.title AS ProductTitle
FROM Deliveries d
JOIN Rentals r ON d.rental_id = r.rental_id
JOIN Products p ON r.product_id = p.product_id
LEFT JOIN Users c ON d.courier_id = c.user_id
ORDER BY d.delivery_id DESC;
```

### 2.10 Common Exam Schema Modification (`ALTER TABLE` + Safe `DELETE`)
```sql
-- Add a new column to any table (e.g., deposit_amount on Products or cancel_reason on Rentals)
ALTER TABLE Rentals ADD cancel_reason NVARCHAR(255) NULL;
ALTER TABLE Products ADD security_deposit DECIMAL(18,2) NOT NULL DEFAULT 0;

-- Safe delete of a test product (delete child rows FIRST to avoid FK error!)
DECLARE @Pid INT = 999;
DELETE FROM Product_Attribute_Values WHERE product_id = @Pid;
DELETE FROM Product_Images WHERE product_id = @Pid;
DELETE FROM Wishlists WHERE product_id = @Pid;
UPDATE Notifications SET product_id = NULL WHERE product_id = @Pid;
DELETE FROM Deliveries WHERE rental_id IN (SELECT rental_id FROM Rentals WHERE product_id = @Pid);
DELETE FROM Rentals WHERE product_id = @Pid;
DELETE FROM Products WHERE product_id = @Pid;
```

---

## 3. ASP.NET Core (C# + EF Core LINQ) Cheat Sheet

### 3.1 How to Add a New Endpoint to Any Controller
```csharp
// GET with query params: GET /api/products/search?minPrice=100&maxPrice=1000&city=Rawalpindi
[HttpGet("search")]
public async Task<IActionResult> Search(
    [FromQuery] decimal? minPrice,
    [FromQuery] decimal? maxPrice,
    [FromQuery] string? city)
{
    var query = _context.Products
        .Include(p => p.User)
        .Include(p => p.Category)
        .Include(p => p.ProductImages)
        .AsQueryable();

    if (minPrice.HasValue) query = query.Where(p => p.PricePerDay >= minPrice.Value);
    if (maxPrice.HasValue) query = query.Where(p => p.PricePerDay <= maxPrice.Value);
    if (!string.IsNullOrWhiteSpace(city))
        query = query.Where(p => p.Location.Contains(city) || p.User.City.Contains(city));

    var result = await query
        .OrderBy(p => p.PricePerDay)
        .Select(p => new {
            p.ProductId, p.Title, p.PricePerDay, p.Status, p.Location,
            PrimaryImage = p.ProductImages.OrderByDescending(i => i.IsPrimary).Select(i => i.ImageUrl).FirstOrDefault()
        })
        .ToListAsync();

    return Ok(result);
}

// POST with DTO: POST /api/controller/action
[HttpPost("my-action")]
public async Task<IActionResult> MyAction([FromBody] MyDto dto)
{
    var entity = new MyModel { Field = dto.Field, CreatedAt = DateTime.Now };
    _context.MyModels.Add(entity);
    await _context.SaveChangesAsync();
    return Ok(new { message = "Saved!", id = entity.Id });
}

// PUT update by ID: PUT /api/controller/update/5
[HttpPut("update/{id}")]
public async Task<IActionResult> UpdateItem(int id, [FromBody] MyDto dto)
{
    var item = await _context.Products.FindAsync(id);
    if (item == null) return NotFound(new { message = "Not found!" });

    item.PricePerDay = dto.PricePerDay;
    await _context.SaveChangesAsync();
    return Ok(new { message = "Updated successfully!" });
}

// DELETE by ID: DELETE /api/controller/5
[HttpDelete("{id}")]
public async Task<IActionResult> DeleteItem(int id)
{
    var item = await _context.Wishlists.FindAsync(id);
    if (item == null) return NotFound(new { message = "Not found!" });

    _context.Wishlists.Remove(item);
    await _context.SaveChangesAsync();
    return Ok(new { message = "Deleted!" });
}
```

### 3.2 Essential C# LINQ Patterns Used in This Project
| Goal | EF Core LINQ Code |
|---|---|
| **Find by Primary Key** | `await _context.Products.FindAsync(id)` |
| **Find 1 row with JOINs** | `await _context.Rentals.Include(r => r.Product).Include(r => r.Renter).FirstOrDefaultAsync(r => r.RentalId == id)` |
| **Check if exists (bool)** | `await _context.Users.AnyAsync(u => u.Email == dto.Email)` |
| **Count matching rows** | `await _context.Notifications.CountAsync(n => n.UserId == userId && !n.IsRead)` |
| **Average calculation** | `await _context.Rentals.Where(r => r.ProductId == id && r.ProductRating > 0).AverageAsync(r => r.ProductRating)` |
| **Group & Count** | `.GroupBy(r => r.ProductId).Select(g => new { ProductId = g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.ProductId, x => x.Count)` |
| **Multi-level Sort** | `.OrderByDescending(p => p.ReviewCount).ThenBy(p => p.DistanceKm ?? 999999)` |
| **Inclusive Days** | `var totalDays = (reqEnd.Date - reqStart.Date).Days + 1;` |
| **Date Overlap Check** | `.AnyAsync(r => r.ProductId == pid && r.Status != "Cancelled" && r.Status != "Completed" && r.StartDate.Date <= reqEnd && r.EndDate.Date >= reqStart)` |
| **BCrypt Hash / Verify** | `BCrypt.Net.BCrypt.HashPassword(plain)` / `BCrypt.Net.BCrypt.Verify(plain, hash)` |

### 3.3 C# Haversine Formula (Exact Code)
```csharp
private static double CalculateHaversineDistance(double lat1, double lon1, double lat2, double lon2)
{
    const double R = 6371; // Earth radius in km
    var dLat = (lat2 - lat1) * Math.PI / 180.0;
    var dLon = (lon2 - lon1) * Math.PI / 180.0;
    var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
            Math.Cos(lat1 * Math.PI / 180.0) * Math.Cos(lat2 * Math.PI / 180.0) *
            Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
    var c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
    return Math.Round(R * c, 1);
}
```

### 3.4 Checklist: If Examiner Asks "Add a New Field (e.g., Security Deposit / Reason)"
1. **SQL Server:** `ALTER TABLE Products ADD security_deposit DECIMAL(18,2) DEFAULT 0;`
2. **Model** (`Models/Product.cs`):
   ```csharp
   [Column("security_deposit")]
   public decimal SecurityDeposit { get; set; } = 0;
   ```
3. **DTO** (`DTOS/ProductDto.cs`): Add `public decimal? SecurityDeposit { get; set; }`
4. **Controller** (`Controllers/ProductController.cs`): Assign in `Create`/`Update` and include in `Select(p => new { ..., p.SecurityDeposit })`.
5. **Frontend**: Add `useState("")` + `<TextInput>` in `AddProductScreen.js`, include in `payload`, display `{product.securityDeposit}` in `ProductDetailScreen.js`.
6. **Rebuild:** Stop running backend -> `dotnet build` -> `dotnet run --launch-profile http`.

---

## 4. React Native (Frontend) Offline Cheat Sheet

### 4.1 API Calls & Confirmation Popup Template
```javascript
import axios from "axios";
import { Alert } from "react-native";
import { API_URL } from "../utils/api";

// GET
const res = await axios.get(`${API_URL}/products?lat=${lat}&lng=${lng}&radiusKm=${r}`);
setData(res.data);

// POST
const res = await axios.post(`${API_URL}/wishlist/toggle`, { userId, productId, notifyOnAvailable: true });

// PUT with confirmation dialog
const handleAction = (id) => {
  Alert.alert("Confirm Action", "Are you sure?", [
    { text: "Cancel", style: "cancel" },
    {
      text: "Yes",
      style: "destructive",
      onPress: async () => {
        try {
          const res = await axios.put(`${API_URL}/rental/cancel/${id}`);
          Alert.alert("Success", res.data?.message || "Done!");
          fetchData(); // refresh screen
        } catch (err) {
          Alert.alert("Error", err.response?.data?.message || "Something went wrong");
        }
      },
    },
  ]);
};

// DELETE
await axios.delete(`${API_URL}/wishlist/${wishlistId}`);
```

### 4.2 Hooks, Routing & Global Contexts
```javascript
import { useNavigate, useParams } from "react-router";
import { useUser } from "../context/UserContext";
import { useDateFilter } from "../context/DateFilterContext";
import { format } from "date-fns";

const navigate = useNavigate();
const { id } = useParams();                              // URL param e.g. /product/:id
const { userId, userName, userCity, userRole, isLoggedIn } = useUser();
const { startDate, numberOfDays, getEndDate, hasDatesSelected } = useDateFilter();

// Navigate
navigate("/product/" + item.productId);
navigate(-1); // Go back

// Inclusive End Date in JS (e.g. 16 Oct + 3 days - 1 = 18 Oct)
const endDate = new Date(startDate);
endDate.setDate(endDate.getDate() + numberOfDays - 1);
const formatted = format(endDate, "yyyy-MM-dd");
```

### 4.3 JS Haversine Formula (Exact Code)
```javascript
export const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  if (!lat1 || !lon1 || !lat2 || !lon2) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180.0;
  const dLon = ((lon2 - lon1) * Math.PI) / 180.0;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180.0) *
      Math.cos((lat2 * Math.PI) / 180.0) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
};
```

### 4.4 Adding a New Screen in 3 Steps
1. Create `src/Screens/MyNewScreen.js` (default export React component).
2. Open `RentUsedHomeProductFrontend/routes.js` -> import `MyNewScreen` -> add `<Route path="/my-new" element={<MyNewScreen />} />`.
3. Navigate to it via `navigate("/my-new")` from any button.

### 4.5 Common UI Filter / Sort Patterns (Very Common in Practical Tasks!)
```javascript
// Filter by search text
const filtered = list.filter(p =>
  p.title?.toLowerCase().includes(query.toLowerCase()) ||
  p.location?.toLowerCase().includes(query.toLowerCase())
);

// Filter by Price Range
const inBudget = list.filter(p => p.pricePerDay >= minPrice && p.pricePerDay <= maxPrice);

// Sort Low-to-High Price
list.sort((a, b) => a.pricePerDay - b.pricePerDay);

// Sort High-to-Low Rating
list.sort((a, b) => (b.avgRating || 0) - (a.avgRating || 0));

// Sort Nearest Distance First
list.sort((a, b) => (a.distanceKm ?? 999999) - (b.distanceKm ?? 999999));
```

---

## 5. Offline Build, ADB & Troubleshooting Commands

### Fix Backend File Lock (`MSB3021` / `MSB3027` error)
```powershell
taskkill /F /IM RentUsedHomeProduct-Backend.exe
cd C:\Users\ABUZAR\Desktop\RentUsedProducts\RentUsedHomeProduct-Backend\RentUsedHomeProduct-Backend
dotnet build
dotnet run --launch-profile http
```

### Test Backend API Locally in PowerShell (No Postman/Internet Needed!)
```powershell
# GET test
Invoke-RestMethod -Uri "http://localhost:5257/api/products" -Method Get

# POST test (Login)
$body = @{ email = "usman@rentused.pk"; password = "123456" } | ConvertTo-Json
Invoke-RestMethod -Uri "http://localhost:5257/api/users/login" -Method Post -Body $body -ContentType "application/json"

# PUT test (Cancel Rental)
Invoke-RestMethod -Uri "http://localhost:5257/api/rental/cancel/1020" -Method Put
```

### Fix "Could Not Reach Server" on Physical Android Phone
```powershell
adb devices
adb reverse tcp:5257 tcp:5257
adb reverse tcp:8081 tcp:8081
```
*(Run this every time the USB cable is unplugged & replugged!)*

### Rebuild React Native Offline Bundle & Install APK (Works Offline!)
```powershell
cd C:\Users\ABUZAR\Desktop\RentUsedProducts\RentUsedHomeProductFrontend

# Step 1: Bundle JS offline
npx react-native bundle --platform android --dev false --entry-file index.js --bundle-output android/app/src/main/assets/index.android.bundle --assets-dest android/app/src/main/res

# Step 2: Assemble Debug APK (offline Gradle cache)
cd android
.\gradlew.bat assembleDebug -x lint --offline

# Step 3: Install on connected phone
adb install -r app\build\outputs\apk\debug\app-debug.apk
```
*(Note: If `--offline` fails because a Gradle task wasn't cached, run `.\gradlew.bat assembleDebug -x lint` without `--offline`, or use Metro live reload `npx react-native start` + `adb reverse tcp:8081 tcp:8081` during development!)*

---

## 6. Top 12 Examiner / Viva Questions & Crisp Answers

1. **Q: How does your advance booking work when a product is already rented?**
   - **A:** Instead of blocking a product globally by `Status == "Rented"`, we check date-range collisions in `Rentals`: `r.StartDate <= reqEnd && r.EndDate >= reqStart` (ignoring `Cancelled` & `Completed`). So if 16–18 Oct is booked, 19 Oct onwards is open for advance booking.
2. **Q: Why does 16 Oct to 18 Oct count as 3 days instead of 2?**
   - **A:** Standard subtraction `18 - 16 = 2` misses the inclusive start day. We use `(endDate - startDate).Days + 1` in C# and `startDate + numberOfDays - 1` in JS, so `16–18` = **3 days** and `15–15` = **1 day**.
3. **Q: What happens internally when a user cancels a booking?**
   - **A:** `PUT /api/rental/cancel/{id}` sets `Rental.Status = "Cancelled"`, cancels any undelivered `Delivery`, checks if another rental is active today before restoring `Product.Status = "Available"`, inserts a `"Booking Cancelled"` notification for the owner, and triggers `NotifyWishlistUsersOfAvailability` for waiting wishlist users.
4. **Q: How do you calculate distance between the user and products?**
   - **A:** Using the **Haversine Formula** on both backend (`ProductController.cs`) and frontend (`locationUtils.js`), which calculates great-circle spherical distance on Earth using radius $R = 6371\text{ km}$ and radians.
5. **Q: Why did you use `http://ip-api.com/json` in `locationUtils.js`?**
   - **A:** Indoor Android devices or emulators often time out on satellite GPS. We implemented a multi-tier fallback: Android location permission -> WebView HTML5 GPS -> IP Geolocation (`ip-api.com` / `ipwho.is`) -> Registered Pakistani city coordinates, so location search never crashes or hangs.
6. **Q: How does the interactive map work without paid Google Maps API keys?**
   - **A:** We embed **Leaflet.js + OpenStreetMap** tiles inside a React Native `<WebView>` (`LocationMapPicker.js`), communicating coordinates, radius circles, and markers back and forth using `window.ReactNativeWebView.postMessage` and `onMessage`.
7. **Q: How are products ranked on the Home screen?**
   - **A:** Two-level sorting: first by **maximum review count descending** (most trusted/reviewed items first), and as a tie-breaker by **nearest distance ascending** (closest items first).
8. **Q: How does Wishlist Back-in-Stock notification work?**
   - **A:** Users toggle wishlist (`POST /api/wishlist/toggle`, unique index on `(UserId, ProductId)`). Whenever a rental is returned (`ConfirmReturn`) or cancelled (`CancelRental`/`UpdateStatus`), `NotifyWishlistUsersOfAvailability` finds all users with `NotifyOnAvailable = true` and inserts unread rows in `Notifications`.
9. **Q: How do you prevent a user from renting their own product?**
   - **A:** Both layers enforce it: `HomeScreen.js` filters out products where `ownerId === userId`, `ProductDetailScreen.js` disables booking for owners, and `RentalController.Create` rejects `dto.OwnerId == dto.RenterId` with `400 Bad Request`.
10. **Q: How does Courier handover verification prevent fraud?**
    - **A:** When a `CourierDelivery` booking is created, the backend generates two random 4-digit OTPs: `PickupOtp` (shown only to Owner) and `DropoffOtp` (shown only to Renter). The courier must enter `PickupOtp` + upload condition photos to pick up, and `DropoffOtp` to complete delivery.
11. **Q: How are passwords secured in the database?**
    - **A:** Using **BCrypt** (`BCrypt.Net`, one-way salted cryptographic hash) combined with **JWT (JSON Web Tokens)** signed with HMAC-SHA256 for 7-day authenticated sessions.
12. **Q: Why does your app still connect reliably even when phone and PC are on different Wi-Fi networks?**
    - **A:** `src/utils/api.js` uses `localhost:5257` over `adb reverse tcp:5257 tcp:5257` (USB tunnel) with a 5-second timeout and an automatic Axios fallback interceptor to the PC's Wi-Fi IP.

13. **Q: In a recurring multi-item function (e.g., Friday event needing Sofa + Microwave), what if 1 item is unavailable from the original owner?**
    - **A:** `RecurringBookingProcessor.ProcessOccurrenceAsync` loads all items from `Recurring_Booking_Items`. If `PreferSameOwnerBundle = true` and even 1 item is missing, `FindBestCompleteOwnerAssignment` searches other owners who have **ALL** similar items available on that date (1-to-1 distinct product match), ranks candidate owners by exact category/subcategory match + highest average rating + most reviews, and switches the **entire bundle** to that **single alternate owner** (charging delivery fee once per owner) while notifying both renter and fallback owner. If no single owner has all items, it gracefully falls back per missing item.
