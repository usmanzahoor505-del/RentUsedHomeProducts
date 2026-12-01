SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
USE RentUsedHomeProducts;
GO

-- 1. Drop old unique constraint/index on (user_id, product_id) so product_id can be NULL for keyword wishlists
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UQ_Wishlist_User_Product' AND object_id = OBJECT_ID('Wishlists'))
BEGIN
    ALTER TABLE Wishlists DROP CONSTRAINT UQ_Wishlist_User_Product;
END
GO
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Wishlists_UserId_ProductId' AND object_id = OBJECT_ID('Wishlists'))
BEGIN
    DROP INDEX IX_Wishlists_UserId_ProductId ON Wishlists;
END
GO

-- 2. Make product_id NULLABLE (so wishlist can be keyword/category-based, NOT locked to 1 product)
ALTER TABLE Wishlists ALTER COLUMN product_id INT NULL;
GO

-- 3. Add keyword, category, desired date range, and city columns if they don't exist
IF COL_LENGTH('Wishlists', 'search_keyword') IS NULL
    ALTER TABLE Wishlists ADD search_keyword NVARCHAR(200) NULL;

IF COL_LENGTH('Wishlists', 'category_id') IS NULL
    ALTER TABLE Wishlists ADD category_id INT NULL;

IF COL_LENGTH('Wishlists', 'desired_start_date') IS NULL
    ALTER TABLE Wishlists ADD desired_start_date DATETIME NULL;

IF COL_LENGTH('Wishlists', 'desired_end_date') IS NULL
    ALTER TABLE Wishlists ADD desired_end_date DATETIME NULL;

IF COL_LENGTH('Wishlists', 'city') IS NULL
    ALTER TABLE Wishlists ADD city NVARCHAR(100) NULL;
GO

-- 4. Create filtered unique indexes (prevent duplicate keyword per user, and prevent duplicate product_id per user)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UQ_Wishlist_User_Keyword' AND object_id = OBJECT_ID('Wishlists'))
BEGIN
    CREATE UNIQUE INDEX UQ_Wishlist_User_Keyword
    ON Wishlists (user_id, search_keyword)
    WHERE search_keyword IS NOT NULL;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UQ_Wishlist_User_Product_Filtered' AND object_id = OBJECT_ID('Wishlists'))
BEGIN
    CREATE UNIQUE INDEX UQ_Wishlist_User_Product_Filtered
    ON Wishlists (user_id, product_id)
    WHERE product_id IS NOT NULL;
END
GO

-- Verify final schema
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Wishlists';
GO
