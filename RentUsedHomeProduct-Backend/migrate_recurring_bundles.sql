-- =====================================================================
-- Migration: Multi-Item Recurring Function Bundles & Same-Owner Fallback
-- =====================================================================

-- 1. Add bundle_name & prefer_same_owner_bundle to Recurring_Bookings
IF COL_LENGTH('Recurring_Bookings', 'bundle_name') IS NULL
BEGIN
    ALTER TABLE Recurring_Bookings ADD bundle_name NVARCHAR(150) NULL;
END
GO

IF COL_LENGTH('Recurring_Bookings', 'prefer_same_owner_bundle') IS NULL
BEGIN
    ALTER TABLE Recurring_Bookings ADD prefer_same_owner_bundle BIT NOT NULL CONSTRAINT DF_Recurring_PreferSameOwner DEFAULT 1;
END
GO

-- 2. Add occurrence_number to Rentals so multi-item bundle bookings group cleanly per occurrence
IF COL_LENGTH('Rentals', 'occurrence_number') IS NULL
BEGIN
    ALTER TABLE Rentals ADD occurrence_number INT NULL;
END
GO

-- 3. Create Recurring_Booking_Items table (1 Recurring Schedule -> Many Function Products)
IF OBJECT_ID('Recurring_Booking_Items', 'U') IS NULL
BEGIN
    CREATE TABLE Recurring_Booking_Items (
        item_id INT IDENTITY(1,1) PRIMARY KEY,
        recurring_id INT NOT NULL,
        product_id INT NOT NULL,
        category_id INT NOT NULL,
        sub_category_id INT NULL,
        title_snapshot NVARCHAR(200) NULL,
        CONSTRAINT FK_RecurringItems_Schedule FOREIGN KEY (recurring_id)
            REFERENCES Recurring_Bookings(recurring_id) ON DELETE CASCADE,
        CONSTRAINT FK_RecurringItems_Product FOREIGN KEY (product_id)
            REFERENCES Products(product_id)
    );
END
GO

-- 4. Backfill existing recurring schedules that don't yet have Recurring_Booking_Items rows
INSERT INTO Recurring_Booking_Items (recurring_id, product_id, category_id, sub_category_id, title_snapshot)
SELECT rb.recurring_id, rb.original_product_id, rb.category_id, rb.sub_category_id, p.title
FROM Recurring_Bookings rb
JOIN Products p ON p.product_id = rb.original_product_id
WHERE NOT EXISTS (
    SELECT 1 FROM Recurring_Booking_Items rbi
    WHERE rbi.recurring_id = rb.recurring_id AND rbi.product_id = rb.original_product_id
);
GO
