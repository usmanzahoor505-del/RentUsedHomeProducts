SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
USE RentUsedHomeProducts;
GO

-- 1. Create Delivery_Requests table (supports targeted 1-to-many delivery requests & first-accept-wins destruction!)
IF OBJECT_ID('Delivery_Requests', 'U') IS NULL
BEGIN
    CREATE TABLE Delivery_Requests (
        request_id INT IDENTITY(1,1) PRIMARY KEY,
        delivery_id INT NOT NULL,
        courier_id INT NOT NULL,
        status NVARCHAR(30) NOT NULL DEFAULT 'Pending', -- Pending, Accepted, Declined
        created_at DATETIME NOT NULL DEFAULT GETDATE(),
        responded_at DATETIME NULL,

        CONSTRAINT FK_DeliveryReq_Delivery FOREIGN KEY (delivery_id) REFERENCES Deliveries(delivery_id) ON DELETE CASCADE,
        CONSTRAINT FK_DeliveryReq_Courier FOREIGN KEY (courier_id) REFERENCES Users(user_id),
        CONSTRAINT UQ_DeliveryReq_Delivery_Courier UNIQUE (delivery_id, courier_id)
    );
END
GO

-- 2. Ensure existing demo couriers in Rawalpindi have realistic GPS coordinates & consistent demo password (123456)
UPDATE Users
SET current_latitude = 33.5950,
    current_longitude = 73.0550,
    last_location_updated = GETDATE(),
    Password = '$2a$11$M.sj.XFei3ome1z2NGj4Pule.Qvo7a.6cXy.zYLHQuCQoxf55Iqmi'
WHERE user_id = 20 AND role = 'Courier';

UPDATE Users
SET current_latitude = 33.6350,
    current_longitude = 73.0710,
    last_location_updated = GETDATE(),
    Password = '$2a$11$M.sj.XFei3ome1z2NGj4Pule.Qvo7a.6cXy.zYLHQuCQoxf55Iqmi'
WHERE user_id = 24 AND role = 'Courier';
GO

-- Verify schema & couriers
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Delivery_Requests';
SELECT user_id, username, email, city, vehicle_type, vehicle_plate, is_online, current_latitude, current_longitude FROM Users WHERE role = 'Courier';
GO
