SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
USE RentUsedHomeProducts;
GO

-- Add Remote / Family Recipient columns to Deliveries (for renting anywhere e.g. from Lahore for family in Rawalpindi)
IF COL_LENGTH('Deliveries', 'recipient_name') IS NULL
    ALTER TABLE Deliveries ADD recipient_name NVARCHAR(150) NULL;

IF COL_LENGTH('Deliveries', 'recipient_phone') IS NULL
    ALTER TABLE Deliveries ADD recipient_phone NVARCHAR(50) NULL;

IF COL_LENGTH('Deliveries', 'booked_for_other') IS NULL
    ALTER TABLE Deliveries ADD booked_for_other BIT NOT NULL DEFAULT 0;
GO

SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'Deliveries'
  AND COLUMN_NAME IN ('recipient_name', 'recipient_phone', 'booked_for_other', 'distance_km');
GO
