SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
USE RentUsedHomeProducts;
GO

-- 1. Create Recurring_Bookings table
IF OBJECT_ID('Recurring_Bookings', 'U') IS NULL
BEGIN
    CREATE TABLE Recurring_Bookings (
        recurring_id INT IDENTITY(1,1) PRIMARY KEY,
        renter_id INT NOT NULL,
        original_product_id INT NOT NULL,
        category_id INT NOT NULL,
        sub_category_id INT NULL,
        day_of_week INT NOT NULL, -- 0=Sunday, 1=Monday, ..., 5=Friday, 6=Saturday
        frequency NVARCHAR(30) NOT NULL DEFAULT 'Weekly', -- Weekly, BiWeekly, Monthly
        duration_days INT NOT NULL DEFAULT 1,
        delivery_option NVARCHAR(30) NOT NULL DEFAULT 'SelfPickup',
        delivery_address NVARCHAR(300) NULL,
        delivery_fee DECIMAL(18,2) NOT NULL DEFAULT 0,
        next_occurrence_date DATETIME NOT NULL,
        total_occurrences INT NOT NULL DEFAULT 4,
        completed_occurrences INT NOT NULL DEFAULT 0,
        status NVARCHAR(30) NOT NULL DEFAULT 'Active', -- Active, Paused, Cancelled, Completed
        auto_fallback_enabled BIT NOT NULL DEFAULT 1,
        created_at DATETIME NOT NULL DEFAULT GETDATE(),

        CONSTRAINT FK_Recurring_Renter FOREIGN KEY (renter_id) REFERENCES Users(user_id),
        CONSTRAINT FK_Recurring_Product FOREIGN KEY (original_product_id) REFERENCES Products(product_id)
    );
END
GO

-- 2. Add recurring tracking columns to Rentals table
IF COL_LENGTH('Rentals', 'recurring_id') IS NULL
    ALTER TABLE Rentals ADD recurring_id INT NULL;

IF COL_LENGTH('Rentals', 'is_fallback_match') IS NULL
    ALTER TABLE Rentals ADD is_fallback_match BIT NOT NULL DEFAULT 0;

IF COL_LENGTH('Rentals', 'fallback_reason') IS NULL
    ALTER TABLE Rentals ADD fallback_reason NVARCHAR(350) NULL;
GO

-- Verify schemas
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Recurring_Bookings';
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Rentals' AND COLUMN_NAME IN ('recurring_id', 'is_fallback_match', 'fallback_reason');
GO
