-- =========================================================================
-- CLEAN DATABASE RESET & FRESH PAKISTANI DEMO SEED
-- 3 Cities (Rawalpindi, Lahore, Islamabad) x 5 Pakistani Products = 15 Products
-- 3 Customer/Owner Accounts + 2 Delivery Rider Accounts (Password: 123456)
-- Keeps Categories & Category_Attributes intact!
-- =========================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;

-- 1. Wipe all transactional, product, and user tables in FK-safe order
DELETE FROM Delivery_Requests;
DELETE FROM Deliveries;
DELETE FROM Notifications;
DELETE FROM Wishlists;
DELETE FROM Rentals;
DELETE FROM Recurring_Booking_Items;
DELETE FROM Recurring_Bookings;
DELETE FROM Product_Attribute_Values;
DELETE FROM Product_Images;
DELETE FROM Products;
DELETE FROM Users;

-- 2. Reseed IDENTITY columns to 0 so new IDs start cleanly at 1
DBCC CHECKIDENT ('Delivery_Requests', RESEED, 0);
DBCC CHECKIDENT ('Deliveries', RESEED, 0);
DBCC CHECKIDENT ('Notifications', RESEED, 0);
DBCC CHECKIDENT ('Wishlists', RESEED, 0);
DBCC CHECKIDENT ('Rentals', RESEED, 0);
DBCC CHECKIDENT ('Recurring_Booking_Items', RESEED, 0);
DBCC CHECKIDENT ('Recurring_Bookings', RESEED, 0);
DBCC CHECKIDENT ('Product_Attribute_Values', RESEED, 0);
DBCC CHECKIDENT ('Product_Images', RESEED, 0);
DBCC CHECKIDENT ('Products', RESEED, 0);
DBCC CHECKIDENT ('Users', RESEED, 0);

-- 3. Insert 3 Customer/Owner Users (1 per City) + 2 Delivery Riders
-- Verified BCrypt hash for password: "123456"
DECLARE @PwdHash NVARCHAR(200) = N'$2a$11$M.sj.XFei3ome1z2NGj4Pule.Qvo7a.6cXy.zYLHQuCQoxf55Iqmi';

INSERT INTO Users (
    username, email, password, city, phone_no, cnic,
    role, vehicle_type, vehicle_plate, is_online,
    avg_owner_rating, avg_renter_rating,
    current_latitude, current_longitude, last_location_updated
)
VALUES
-- ID 1: Rawalpindi Customer / Owner
('Usman Zahoor', 'usman@easyrent.pk', @PwdHash, 'Rawalpindi', '0300-5123456', '37405-1122334-1',
 'Customer', NULL, NULL, 0, 4.8, 4.9, 33.5973, 73.0479, GETDATE()),

-- ID 2: Lahore Customer / Owner
('Hamza Tariq', 'hamza@easyrent.pk', @PwdHash, 'Lahore', '0321-4567890', '35202-2233445-3',
 'Customer', NULL, NULL, 0, 4.9, 4.8, 31.5204, 74.3587, GETDATE()),

-- ID 3: Islamabad Customer / Owner
('Ayesha Siddiqui', 'ayesha@easyrent.pk', @PwdHash, 'Islamabad', '0333-9876543', '61101-3344556-2',
 'Customer', NULL, NULL, 0, 5.0, 4.9, 33.6844, 73.0479, GETDATE()),

-- ID 4: Rider 1 (Rawalpindi / Islamabad Twin Cities)
('Bilal Ahmed', 'bilal.rider@easyrent.pk', @PwdHash, 'Rawalpindi', '0312-5551122', '37405-7788990-5',
 'Courier', 'Motorcycle', 'RWP-7788', 1, 4.9, 4.9, 33.6007, 73.0512, GETDATE()),

-- ID 5: Rider 2 (Lahore)
('Zain Abbas', 'zain.rider@easyrent.pk', @PwdHash, 'Lahore', '0345-6663344', '35202-8899001-7',
 'Courier', 'Pickup Van', 'LEB-4422', 1, 4.8, 4.8, 31.5110, 74.3440, GETDATE());

-- 4. Insert 15 Authentic Pakistani Products (5 per City: Rawalpindi, Lahore, Islamabad)
INSERT INTO Products (
    user_id, category_id, sub_category_id, title, description,
    condition, price_per_day, status, location, avg_rating,
    latitude, longitude, radius_km
)
VALUES
-- ==================== CITY 1: RAWALPINDI (Owner 1: Usman Zahoor) ====================
(1, 92, 102,
 'Chinyoti Sheesham Wooden Sofa (5-Seater)',
 'Hand-carved pure Chinyoti Sheesham wood 5-seater sofa set with clean washable cushions. Ideal for mehman gatherings, nikkah, and home events in Rawalpindi.',
 9, 1200.00, 'Available', 'Saddar, Rawalpindi', 4.8, 33.5973, 73.0479, 15.0),

(1, 94, 112,
 'Kenwood Inverter Microwave Oven 30L',
 'Clean home-used Kenwood 30L inverter microwave & grill oven. Heats food evenly, great for family dinners and Friday dawat functions.',
 9, 450.00, 'Available', 'Bahria Town Phase 4, Rawalpindi', 4.7, 33.5222, 73.1120, 15.0),

(1, 94, 112,
 'Dawlance Double Door Refrigerator 400L',
 'Dawlance frost-free double door inverter fridge with fast cooling. Perfect for weddings, summer functions, and temporary family stays.',
 9, 850.00, 'Available', 'Chaklala Scheme 3, Rawalpindi', 4.6, 33.5830, 73.0890, 15.0),

(1, 93, 106,
 'Total Tools Heavy Duty Hammer Drill Kit',
 'Complete Total Tools electric rotary hammer drill with masonry bits, screwdriver set, and hard carrying case for home renovation work.',
 10, 500.00, 'Available', 'Satellite Town, Rawalpindi', 4.9, 33.6350, 73.0680, 15.0),

(1, 95, 119,
 'GFC Deluxe Copper Pedestal Fan (24-Inch)',
 'Original GFC energy-saver pure copper winding heavy-duty pedestal fan with strong air throw for outdoor tents, terraces, and lawn events.',
 9, 300.00, 'Available', 'Commercial Market, Rawalpindi', 4.8, 33.6410, 73.0740, 15.0),

-- ==================== CITY 2: LAHORE (Owner 2: Hamza Tariq) ====================
(2, 92, 102,
 'Royal Velvet L-Shape Corner Sofa Set',
 'Luxury royal velvet L-shape sofa with plush cushions and wooden legs. Maintained spotless for drawing room events and family functions in Lahore.',
 10, 1500.00, 'Available', 'DHA Phase 5, Lahore', 4.9, 31.4697, 74.4071, 15.0),

(2, 94, 112,
 'Haier Digital Air Fryer & Oven 12L',
 'Spacious Haier 12-liter digital air fryer toaster oven with preset cooking modes. Great for oil-free BBQ, snacks, and hi-tea hosting.',
 9, 550.00, 'Available', 'Gulberg III, Lahore', 4.8, 31.5105, 74.3487, 15.0),

(2, 91, 96,
 'HP EliteBook Core i7 Business Laptop',
 'HP EliteBook 16GB RAM, 512GB NVMe SSD, crisp Full HD screen with original charger. Ideal for presentations, university projects, and freelance work.',
 9, 1100.00, 'Available', 'Johar Town, Lahore', 4.7, 31.4691, 74.2728, 15.0),

(2, 93, 106,
 'Bosch Professional Cordless Drill & Tool Box',
 'Original Bosch 18V cordless impact drill with dual lithium batteries, fast charger, and 40-piece bit set for quick home & wood projects.',
 10, 600.00, 'Available', 'Model Town, Lahore', 4.9, 31.4839, 74.3257, 15.0),

(2, 92, 103,
 'Sheesham 6-Seater Wooden Dining Table Set',
 'Solid polished Pakistani Sheesham wood 6-seater dining table with 6 cushioned chairs. Perfect for family dawats, Eid lunches, and guests.',
 9, 1400.00, 'Available', 'Bahria Town, Lahore', 4.8, 31.3679, 74.1810, 15.0),

-- ==================== CITY 3: ISLAMABAD (Owner 3: Ayesha Siddiqui) ====================
(3, 92, 102,
 'Modern Turkish Tufted Sofa Set (3+2 Seater)',
 'Elegant cream Turkish tufted 3+2 seater sofa set with gold-accented legs. Premium condition for dholki, engagement, and VIP home guests.',
 10, 1600.00, 'Available', 'Sector F-7/2, Islamabad', 5.0, 33.7215, 73.0561, 15.0),

(3, 94, 112,
 'PEL Hot & Cold Glass-Door Water Dispenser',
 'PEL sleek black glass-door floor-standing hot, normal, and cold water dispenser with bottom mini refrigerator cabinet. Clean and sanitized.',
 9, 400.00, 'Available', 'Sector F-10 Markaz, Islamabad', 4.9, 33.6942, 73.0118, 15.0),

(3, 91, 98,
 'Canon EOS 200D DSLR Camera (18-55mm Lens)',
 'Canon EOS 200D DSLR with 18-55mm STM lens, 64GB SD card, spare battery, and padded bag. Great for northern areas trips, weddings, and shoots.',
 10, 1800.00, 'Available', 'Blue Area, Islamabad', 4.9, 33.7077, 73.0563, 15.0),

(3, 92, 101,
 'Master MoltyFoam Sheesham King Size Bed',
 'Sturdy Pakistani Sheesham wood king-size bed frame paired with a clean Master MoltyFoam orthopedic mattress for visiting family & guests.',
 9, 1300.00, 'Available', 'Sector G-11/3, Islamabad', 4.7, 33.6695, 72.9990, 15.0),

(3, 94, 113,
 'Pakistani Mehman Bone China 42-Piece Dinner Set',
 'Classic white & gold-rimmed 42-piece bone china dinnerware set (dinner plates, quarter plates, bowls, serving dishes) for dawats & home functions.',
 10, 500.00, 'Available', 'Sector E-11/4, Islamabad', 4.8, 33.7005, 72.9760, 15.0);

-- 5. Insert Primary Product Images for all 15 Products
INSERT INTO Product_Images (product_id, image_url, is_primary)
VALUES
-- Rawalpindi (1-5)
(1,  '/uploads/products/wooden_sofa.jpg', 1),
(2,  '/uploads/products/microwave_oven.jpg', 1),
(3,  '/uploads/products/refrigerator.jpg', 1),
(4,  '/uploads/products/hammer_drill.jpg', 1),
(5,  '/uploads/products/pedestal_fan.jpg', 1),
-- Lahore (6-10)
(6,  '/uploads/products/lahore_velvet_sofa.jpg', 1),
(7,  '/uploads/products/lahore_air_fryer.jpg', 1),
(8,  '/uploads/products/96dbc2c9-2006-4eba-8e2f-308d4035a08d.jpeg', 1),
(9,  '/uploads/products/lahore_cordless_drill.jpg', 1),
(10, '/uploads/products/lahore_dining_table.jpg', 1),
-- Islamabad (11-15)
(11, '/uploads/products/isb_turkish_sofa.jpg', 1),
(12, '/uploads/products/isb_water_dispenser.jpg', 1),
(13, '/uploads/products/isb_dslr_camera.jpg', 1),
(14, '/uploads/products/isb_wooden_bed.jpg', 1),
(15, '/uploads/products/isb_dinner_set.jpg', 1);

PRINT 'Clean Pakistani DB Reset & Seed Completed Successfully!';
GO
