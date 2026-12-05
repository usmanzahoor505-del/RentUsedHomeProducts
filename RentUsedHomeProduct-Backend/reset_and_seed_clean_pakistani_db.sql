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
 'Courier', 'Pickup Van', 'LEB-4422', 1, 4.8, 4.8, 31.5110, 74.3440, GETDATE()),

-- ID 6: Second Rawalpindi Customer (Renter / Buyer in Rawalpindi)
('Suleman Khan', 'suleman@easyrent.pk', @PwdHash, 'Rawalpindi', '0315-7788990', '37405-4455667-9',
 'Customer', NULL, NULL, 0, 4.9, 5.0, 33.6261, 73.0714, GETDATE());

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

-- 6. Insert Historical Completed Rentals with Authentic Pakistani Product Reviews (Past Dates: Sep–Nov 2026)
INSERT INTO Rentals (
    product_id, owner_id, renter_id, start_date, end_date,
    product_rating, product_review, owner_rating, owner_review, renter_rating, renter_review,
    total_amount, status, delivery_option, delivery_fee
)
VALUES
-- Rawalpindi Product 1: Chinyoti Sheesham Wooden Sofa (3 reviews -> Avg 4.8)
(1, 1, 6, '2026-09-10', '2026-09-12', 5.0, 'MashAllah bilkul brand new condition mein sofa tha! Family nikkah function ke liye zabardast raha.', 5.0, 'Usman bhai bohot cooperative thay, time par handover diya.', 5.0, 'Suleman kept the sofa spotless.', 3850, 'Completed', 'CourierDelivery', 250),
(1, 1, 3, '2026-10-02', '2026-10-03', 4.5, 'Pure Chinyoti sheesham wood, very comfortable cushions for guests. Slight delay in pickup otherwise great.', 4.8, 'Very polite owner.', 5.0, 'Great renter.', 2400, 'Completed', 'SelfPickup', 0),
(1, 1, 2, '2026-11-05', '2026-11-06', 5.0, 'Ordered from Lahore for my family in Rawalpindi — clean, sturdy, and looks royal in the drawing room!', 5.0, 'Smooth remote handover.', 5.0, 'Respectful renter.', 2650, 'Completed', 'CourierDelivery', 250),

-- Rawalpindi Product 2: Kenwood Inverter Microwave Oven 30L (2 reviews -> Avg 4.8)
(2, 1, 6, '2026-09-18', '2026-09-19', 4.5, 'Works smoothly and heats evenly. Super clean inside, used it for our Friday dawat.', 5.0, 'Quick communication.', 5.0, 'Returned clean on time.', 900, 'Completed', 'SelfPickup', 0),
(2, 1, 3, '2026-10-14', '2026-10-15', 5.0, 'Spotless Kenwood oven! Grill mode worked great for tikka and snacks.', 5.0, 'Highly recommended owner.', 4.9, 'Careful handling.', 1150, 'Completed', 'CourierDelivery', 250),

-- Rawalpindi Product 3: Dawlance Double Door Refrigerator 400L (2 reviews -> Avg 4.6)
(3, 1, 6, '2026-09-25', '2026-09-27', 4.7, 'Cooling bohot fast thi, shaadi ke mehmaano ke drinks aur mithai easily fit ho gayi.', 4.8, 'Helpful during loading.', 5.0, 'Returned neatly.', 2800, 'Completed', 'CourierDelivery', 250),
(3, 1, 2, '2026-10-20', '2026-10-21', 4.5, 'Clean Dawlance fridge with zero smell. Very useful for 2-day home event.', 4.7, 'Good experience.', 4.9, 'On-time return.', 1700, 'Completed', 'SelfPickup', 0),

-- Rawalpindi Product 4: Total Tools Heavy Duty Hammer Drill Kit (2 reviews -> Avg 4.9)
(4, 1, 6, '2026-10-05', '2026-10-05', 5.0, 'Strong hammer drill! Mounted 3 ACs and curtain rods in one afternoon, all drill bits included.', 5.0, 'Complete kit with case.', 5.0, 'Returned with all bits.', 500, 'Completed', 'SelfPickup', 0),
(4, 1, 3, '2026-11-10', '2026-11-11', 4.8, 'Powerful motor and neat toolbox. Saved me from buying a new drill.', 5.0, 'Friendly owner.', 5.0, 'Great renter.', 1250, 'Completed', 'CourierDelivery', 250),

-- Rawalpindi Product 5: GFC Deluxe Copper Pedestal Fan (2 reviews -> Avg 4.8)
(5, 1, 6, '2026-09-14', '2026-09-15', 4.8, 'Original copper GFC fan, zabardast hawa throw hai terrace BBQ event ke liye perfect!', 5.0, 'Easy pickup from Commercial Market.', 5.0, 'Good renter.', 600, 'Completed', 'SelfPickup', 0),
(5, 1, 3, '2026-10-22', '2026-10-22', 4.8, 'Quiet motor and strong airflow even in outdoor lawn tent.', 4.9, 'Prompt response.', 5.0, 'Returned cleanly.', 300, 'Completed', 'SelfPickup', 0),

-- Lahore Product 6: Royal Velvet L-Shape Corner Sofa Set (3 reviews -> Avg 4.9)
(6, 2, 1, '2026-09-12', '2026-09-14', 5.0, 'DHA mein family event ke liye rent kiya tha — plush velvet aur bilkul fresh look!', 5.0, 'Hamza bhai bohot professional hain.', 5.0, 'Usman took great care.', 4750, 'Completed', 'CourierDelivery', 250),
(6, 2, 3, '2026-10-08', '2026-10-09', 4.8, 'Very comfortable L-shape seating for 7-8 people, looks luxury in photos.', 4.9, 'Smooth delivery coordination.', 5.0, 'Clean return.', 3250, 'Completed', 'CourierDelivery', 250),
(6, 2, 6, '2026-11-12', '2026-11-13', 5.0, 'Best sofa on Easy Rent Lahore! Zero stains and super soft cushions.', 5.0, '10/10 owner.', 5.0, 'Awesome renter.', 3000, 'Completed', 'SelfPickup', 0),

-- Lahore Product 7: Haier Digital Air Fryer & Oven 12L (2 reviews -> Avg 4.8)
(7, 2, 1, '2026-09-20', '2026-09-21', 4.8, 'Large 12L capacity made hi-tea snacks in minutes without extra oil. Very hygienic!', 4.9, 'Delivered with all trays.', 5.0, 'Returned washed and clean.', 1350, 'Completed', 'CourierDelivery', 250),
(7, 2, 6, '2026-10-26', '2026-10-27', 4.8, 'Digital presets are easy to use and crispy results every time.', 5.0, 'Fast response.', 5.0, 'Punctual return.', 1100, 'Completed', 'SelfPickup', 0),

-- Lahore Product 8: HP EliteBook Core i7 Business Laptop (2 reviews -> Avg 4.7)
(8, 2, 3, '2026-09-28', '2026-09-30', 4.8, 'Fast Core i7 SSD laptop, battery lasted my entire seminar presentation in Lahore.', 4.9, 'Clean setup with charger.', 5.0, 'Handled with care.', 3300, 'Completed', 'SelfPickup', 0),
(8, 2, 6, '2026-11-01', '2026-11-02', 4.6, 'Smooth performance for design & coding work, keyboard feels great.', 4.8, 'Reliable owner.', 5.0, 'Returned safely.', 2450, 'Completed', 'CourierDelivery', 250),

-- Lahore Product 9: Bosch Professional Cordless Drill & Tool Box (2 reviews -> Avg 4.9)
(9, 2, 1, '2026-10-11', '2026-10-12', 5.0, 'Genuine Bosch cordless drill with 2 charged batteries — super convenient without wires!', 5.0, 'All 40 bits neatly packed.', 5.0, 'Complete return.', 1200, 'Completed', 'SelfPickup', 0),
(9, 2, 6, '2026-11-15', '2026-11-15', 4.8, 'Great torque for wood & wall shelves, compact sturdy case.', 4.9, 'Very helpful.', 5.0, 'Good renter.', 600, 'Completed', 'SelfPickup', 0),

-- Lahore Product 10: Sheesham 6-Seater Wooden Dining Table Set (2 reviews -> Avg 4.8)
(10, 2, 1, '2026-10-17', '2026-10-18', 4.9, 'Solid Sheesham polish bilkul naya lag raha tha, mehmano ne bohot tareef ki!', 5.0, 'Well-maintained furniture.', 5.0, 'Zero scratches on return.', 3050, 'Completed', 'CourierDelivery', 250),
(10, 2, 3, '2026-11-08', '2026-11-09', 4.7, 'Sturdy chairs and spacious tabletop for family dinner.', 4.8, 'On-time handover.', 5.0, 'Very careful renter.', 2800, 'Completed', 'SelfPickup', 0),

-- Islamabad Product 11: Modern Turkish Tufted Sofa Set (3 reviews -> Avg 5.0)
(11, 3, 6, '2026-09-15', '2026-09-17', 5.0, 'F-7 se rent kiya dholki ke liye — bilkul showroom condition Turkish sofa!', 5.0, 'Ayesha jee bohot decent aur punctual hain.', 5.0, 'Suleman returned it spotless.', 5050, 'Completed', 'CourierDelivery', 250),
(11, 3, 1, '2026-10-19', '2026-10-20', 5.0, 'Cream tufted design looks stunning in living room events. Worth every rupee!', 5.0, 'Super clean & well-kept.', 5.0, 'Polite renter.', 3450, 'Completed', 'CourierDelivery', 250),
(11, 3, 2, '2026-11-18', '2026-11-19', 5.0, '5-star quality and comfort! Guests loved the seating.', 5.0, 'Best owner in Islamabad.', 5.0, 'Great experience.', 3200, 'Completed', 'SelfPickup', 0),

-- Islamabad Product 12: PEL Hot & Cold Glass-Door Water Dispenser (2 reviews -> Avg 4.9)
(12, 3, 6, '2026-09-22', '2026-09-23', 4.9, 'Thanda aur garam paani dono perfect kaam karte hain, bilkul sanitized tha.', 5.0, 'Easy pickup in F-10.', 5.0, 'Returned clean.', 800, 'Completed', 'SelfPickup', 0),
(12, 3, 1, '2026-10-29', '2026-10-30', 4.9, 'Glass door looks classy at tea counter, bottom mini-fridge was a nice bonus.', 5.0, 'Quick handover.', 5.0, 'Very responsible.', 1050, 'Completed', 'CourierDelivery', 250),

-- Islamabad Product 13: Canon EOS 200D DSLR Camera (2 reviews -> Avg 4.9)
(13, 3, 6, '2026-10-01', '2026-10-03', 5.0, 'Murree aur Nathia Gali trip ke liye liya tha — crystal clear shots aur spare battery bohot kaam aayi!', 5.0, 'Lens spotless, bag included.', 5.0, 'Returned camera safely.', 5400, 'Completed', 'SelfPickup', 0),
(13, 3, 2, '2026-11-03', '2026-11-04', 4.8, 'Sharp 18-55mm lens and lightweight body for outdoor wedding shoot.', 4.9, 'Smooth coordination.', 5.0, 'Great care taken.', 3850, 'Completed', 'CourierDelivery', 250),

-- Islamabad Product 14: Master MoltyFoam Sheesham King Size Bed (2 reviews -> Avg 4.7)
(14, 3, 1, '2026-10-12', '2026-10-14', 4.8, 'Strong wooden frame and very comfortable MoltyFoam mattress for visiting relatives.', 4.9, 'Clean mattress cover provided.', 5.0, 'No damage at all.', 4150, 'Completed', 'CourierDelivery', 250),
(14, 3, 6, '2026-11-20', '2026-11-21', 4.6, 'Solid Sheesham bed, easy assembly and spotless mattress.', 4.8, 'Polite and helpful.', 5.0, 'Timely return.', 2600, 'Completed', 'SelfPickup', 0),

-- Islamabad Product 15: Pakistani Mehman Bone China 42-Piece Dinner Set (2 reviews -> Avg 4.8)
(15, 3, 6, '2026-10-24', '2026-10-25', 4.9, 'Mehmano ki dawat ke liye zabardast white & gold dinner set! Safely packed in cushioned box.', 5.0, 'Every piece counted and spotless.', 5.0, 'Returned all 42 pieces washed safely.', 1250, 'Completed', 'CourierDelivery', 250),
(15, 3, 1, '2026-11-22', '2026-11-22', 4.7, 'Classy bone china finish, elevated our entire dining table presentation.', 4.9, 'Lovely owner.', 5.0, 'Careful handling.', 500, 'Completed', 'SelfPickup', 0);

-- 7. Recalculate exact AvgRating on every Product directly from seeded reviews
UPDATE p
SET p.avg_rating = ROUND(r.AvgScore, 1)
FROM Products p
JOIN (
    SELECT product_id, AVG(product_rating) AS AvgScore
    FROM Rentals
    WHERE product_rating IS NOT NULL AND product_rating > 0
    GROUP BY product_id
) r ON r.product_id = p.product_id;

PRINT 'Clean Pakistani DB Reset & Seed (4 Users, 2 Riders, 15 Products, 33 Reviews) Completed Successfully!';
GO
