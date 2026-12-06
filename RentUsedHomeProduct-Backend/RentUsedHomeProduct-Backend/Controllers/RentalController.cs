using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RentUsedHomeProduct_Backend.Data;

using RentUsedHomeProduct_Backend.DTOs;
using RentUsedHomeProduct_Backend.Models;
using RentUsedHomeProduct_Backend.Services;

namespace RentUsedHomeProduct_Backend.Controllers
{
    [Route("api/[controller]")]
    [Route("api/rentals")]
    [ApiController]
    public class RentalController : ControllerBase
    {
        private readonly AppDbContext _context;

        public RentalController(AppDbContext context)
        {
            _context = context;
        }

        // =====================
        // GET ALL RENTALS
        // GET: api/rentals
        // =====================
        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            var rentals = await _context.Rentals
                .Include(r => r.Product)
                .Include(r => r.Owner)
                .Include(r => r.Renter)
                .Select(r => new
                {
                    r.RentalId,
                    Product = new { 
                        r.Product.ProductId, 
                        r.Product.Title,
                        PrimaryImage = r.Product.ProductImages.Where(img => img.IsPrimary).Select(img => img.ImageUrl).FirstOrDefault() ?? r.Product.ProductImages.Select(img => img.ImageUrl).FirstOrDefault()
                    },
                    Owner = new { r.Owner.UserId, r.Owner.Username },
                    Renter = new { r.Renter.UserId, r.Renter.Username },
                    r.StartDate,
                    r.EndDate,
                    r.TotalAmount,
                    r.Status,
                    r.ProductRating,
                    r.OwnerRating,
                    r.RenterRating,
                    r.ProductReview,
                    r.RenterReview,
                    r.OwnerReview
                })
                .ToListAsync();

            return Ok(rentals);
        }

        // =====================
        // GET SINGLE RENTAL
        // GET: api/rentals/1
        // =====================
        [HttpGet("{id}")]
        public async Task<IActionResult> GetById(int id)
        {
            var rental = await _context.Rentals
                .Include(r => r.Product)
                    .ThenInclude(p => p.ProductImages)
                .Include(r => r.Owner)
                .Include(r => r.Renter)
                .Where(r => r.RentalId == id)
                .Select(r => new
                {
                    r.RentalId,
                    Product = new { 
                        r.Product.ProductId, 
                        r.Product.Title,
                        r.Product.PricePerDay,
                        r.Product.Location,
                        PrimaryImage = r.Product.ProductImages.Where(img => img.IsPrimary).Select(img => img.ImageUrl).FirstOrDefault() ?? r.Product.ProductImages.Select(img => img.ImageUrl).FirstOrDefault()
                    },
                    Owner = new { 
                        r.Owner.UserId, 
                        r.Owner.Username,
                        r.Owner.City,
                        PhoneNumber = r.Owner.PhoneNo,
                        r.Owner.Email,
                        AvgRating = r.Owner.AvgOwnerRating
                    },
                    Renter = new { 
                        r.Renter.UserId, 
                        r.Renter.Username,
                        r.Renter.City,
                        PhoneNumber = r.Renter.PhoneNo,
                        r.Renter.Email,
                        AvgRating = r.Renter.AvgRenterRating
                    },
                    r.StartDate,
                    r.EndDate,
                    r.TotalAmount,
                    r.Status,
                    r.RecurringId,
                    r.DeliveryOption,
                    r.DeliveryFee,
                    Delivery = r.Delivery != null ? new
                    {
                        r.Delivery.DeliveryId,
                        r.Delivery.Status,
                        r.Delivery.PickupAddress,
                        r.Delivery.PickupLatitude,
                        r.Delivery.PickupLongitude,
                        r.Delivery.DropoffAddress,
                        r.Delivery.DropoffLatitude,
                        r.Delivery.DropoffLongitude,
                        r.Delivery.DeliveryFee,
                        r.Delivery.ConditionPhotos,
                        r.Delivery.CourierLatitude,
                        r.Delivery.CourierLongitude,
                        Courier = r.Delivery.Courier != null ? new
                        {
                            r.Delivery.Courier.UserId,
                            r.Delivery.Courier.Username,
                            r.Delivery.Courier.PhoneNo,
                            r.Delivery.Courier.VehicleType,
                            r.Delivery.Courier.VehiclePlate
                        } : null
                    } : null,
                    r.ProductRating,
                    r.OwnerRating,
                    r.RenterRating,
                    r.ProductReview,
                    r.RenterReview,
                    r.OwnerReview
                })
                .FirstOrDefaultAsync();

            if (rental == null)
                return NotFound(new { message = "Rental not found!" });

            return Ok(rental);
        }

        // =====================
        // GET RENTALS BY USER (As Renter)
        // GET: api/rentals/byrenter/1
        // =====================
        [HttpGet("byrenter/{renterId}")]
        public async Task<IActionResult> GetByRenter(int renterId)
        {
            var userExists = await _context.Users.AnyAsync(u => u.UserId == renterId);
            if (!userExists)
                return NotFound(new { message = "User not found!" });

            var rentals = await _context.Rentals
                .Where(r => r.RenterId == renterId)
                .Include(r => r.Product)
                .Include(r => r.Owner)
                .Include(r => r.Delivery)
                .OrderByDescending(r => r.RentalId)
                .Select(r => new
                {
                    r.RentalId,
                    Product = new { 
                        r.Product.ProductId, 
                        r.Product.Title,
                        PrimaryImage = r.Product.ProductImages.Where(img => img.IsPrimary).Select(img => img.ImageUrl).FirstOrDefault() ?? r.Product.ProductImages.Select(img => img.ImageUrl).FirstOrDefault()
                    },
                    Owner = new { r.Owner.UserId, r.Owner.Username, AvgRating = r.Owner.AvgOwnerRating },
                    r.StartDate,
                    r.EndDate,
                    r.TotalAmount,
                    r.Status,
                    r.RecurringId,
                    r.DeliveryOption,
                    r.DeliveryFee,
                    DeliveryId = _context.Deliveries
                        .Where(d => d.RentalId == r.RentalId)
                        .OrderByDescending(d => d.DeliveryId)
                        .Select(d => (int?)d.DeliveryId)
                        .FirstOrDefault(),
                    DeliveryStatus = _context.Deliveries
                        .Where(d => d.RentalId == r.RentalId)
                        .OrderByDescending(d => d.DeliveryId)
                        .Select(d => d.Status)
                        .FirstOrDefault(),
                    r.ProductRating,
                    OwnerRating = r.OwnerRating ?? r.Owner.AvgOwnerRating,
                    r.ProductReview,
                    r.OwnerReview
                })
                .ToListAsync();

            return Ok(rentals);
        }

        // =====================
        // GET RENTALS BY USER (As Owner)
        // GET: api/rentals/byowner/1
        // =====================
        [HttpGet("byowner/{ownerId}")]
        public async Task<IActionResult> GetByOwner(int ownerId)
        {
            var userExists = await _context.Users.AnyAsync(u => u.UserId == ownerId);
            if (!userExists)
                return NotFound(new { message = "User not found!" });

            var rentals = await _context.Rentals
                .Where(r => r.OwnerId == ownerId)
                .Include(r => r.Product)
                .Include(r => r.Renter)
                .Select(r => new
                {
                    r.RentalId,
                    Product = new { 
                        r.Product.ProductId, 
                        r.Product.Title,
                        PrimaryImage = r.Product.ProductImages.Where(img => img.IsPrimary).Select(img => img.ImageUrl).FirstOrDefault() ?? r.Product.ProductImages.Select(img => img.ImageUrl).FirstOrDefault()
                    },
                    Renter = new { 
                        r.Renter.UserId, 
                        r.Renter.Username,
                        AvgRating = r.Renter.AvgRenterRating 
                    },
                    r.StartDate,
                    r.EndDate,
                    r.TotalAmount,
                    r.Status,
                    r.RenterRating,
                    r.RenterReview
                })
                .ToListAsync();

            return Ok(rentals);
        }

        // =====================
        // DATE FILTER - CHECK AVAILABILITY
        // GET: api/rentals/availability/1?startDate=2024-01-01&endDate=2024-01-10
        // =====================
        [HttpGet("availability/{productId}")]
        public async Task<IActionResult> CheckAvailability(int productId, DateTime startDate, DateTime endDate)
        {
            var productExists = await _context.Products.AnyAsync(p => p.ProductId == productId);
            if (!productExists)
                return NotFound(new { message = "Product not found!" });

            var reqStart = startDate.Date;
            var reqEnd = endDate.Date;

            if (reqStart > reqEnd)
                return BadRequest(new { message = "End date cannot be earlier than start date!" });

            // Check if any existing active rental overlaps with requested inclusive dates [reqStart, reqEnd]
            // An existing rental [r.StartDate, r.EndDate] overlaps if: r.StartDate <= reqEnd AND r.EndDate >= reqStart
            var overlappingRental = await _context.Rentals
                .Where(r => r.ProductId == productId &&
                            r.Status != "Cancelled" &&
                            r.Status != "Completed" &&
                            r.StartDate.Date <= reqEnd &&
                            r.EndDate.Date >= reqStart)
                .OrderBy(r => r.StartDate)
                .FirstOrDefaultAsync();

            if (overlappingRental != null)
            {
                return Ok(new { 
                    available = false, 
                    message = $"Product is already booked from {overlappingRental.StartDate:MMM dd} to {overlappingRental.EndDate:MMM dd}!",
                    bookedFrom = overlappingRental.StartDate.ToString("yyyy-MM-dd"),
                    bookedTo = overlappingRental.EndDate.ToString("yyyy-MM-dd")
                });
            }

            return Ok(new { 
                available = true, 
                message = "Product is available for selected dates (Advance Booking allowed)!" 
            });
        }

        // =====================
        // GET UPCOMING BOOKED RANGES FOR A PRODUCT
        // GET: api/rentals/booked-ranges/1
        // =====================
        [HttpGet("booked-ranges/{productId}")]
        public async Task<IActionResult> GetBookedRanges(int productId)
        {
            var ranges = await _context.Rentals
                .Where(r => r.ProductId == productId &&
                            r.Status != "Cancelled" &&
                            r.Status != "Completed" &&
                            r.EndDate.Date >= DateTime.Today)
                .OrderBy(r => r.StartDate)
                .Select(r => new
                {
                    r.RentalId,
                    StartDate = r.StartDate.ToString("yyyy-MM-dd"),
                    EndDate = r.EndDate.ToString("yyyy-MM-dd"),
                    r.Status
                })
                .ToListAsync();

            return Ok(ranges);
        }

        // =====================
        // CREATE RENTAL (BOOKING)
        // POST: api/rentals
        // =====================
        [HttpPost]
        public async Task<IActionResult> Create(RentalDto dto)
        {
            var reqStart = dto.StartDate.Date;
            var reqEnd = dto.EndDate.Date;

            // Validate dates: StartDate can equal EndDate (1-day rental)
            if (reqStart > reqEnd)
                return BadRequest(new { message = "End date cannot be earlier than start date!" });

            if (reqStart < DateTime.Today)
                return BadRequest(new { message = "Start date cannot be in the past!" });

            // Product exist karta hai?
            var product = await _context.Products.FindAsync(dto.ProductId);
            if (product == null)
                return NotFound(new { message = "Product not found!" });

            // Owner aur Renter exist karte hain?
            var ownerExists = await _context.Users.AnyAsync(u => u.UserId == dto.OwnerId);
            if (!ownerExists)
                return NotFound(new { message = "Owner not found!" });

            var renterExists = await _context.Users.AnyAsync(u => u.UserId == dto.RenterId);
            if (!renterExists)
                return NotFound(new { message = "Renter not found!" });

            // Owner aur Renter same toh nahi?
            if (dto.OwnerId == dto.RenterId)
                return BadRequest(new { message = "Owner and renter cannot be the same person!" });

            // Date availability check: Overlaps if r.StartDate <= reqEnd AND r.EndDate >= reqStart
            var overlappingRental = await _context.Rentals
                .Where(r => r.ProductId == dto.ProductId &&
                            r.Status != "Cancelled" &&
                            r.Status != "Completed" &&
                            r.StartDate.Date <= reqEnd &&
                            r.EndDate.Date >= reqStart)
                .FirstOrDefaultAsync();

            if (overlappingRental != null)
                return BadRequest(new { 
                    message = $"Product is not available for selected dates! Already booked from {overlappingRental.StartDate:MMM dd} to {overlappingRental.EndDate:MMM dd}." 
                });

            // Calculate inclusive days: (e.g. 16 to 18 = (18 - 16) + 1 = 3 days; 15 to 15 = (15 - 15) + 1 = 1 day)
            var totalDays = (reqEnd - reqStart).Days + 1;
            if (totalDays <= 0) totalDays = 1;

            var isDelivery = dto.DeliveryOption == "CourierDelivery";
            var deliveryFee = isDelivery ? (dto.DeliveryFee ?? 250m) : 0m;

            var owner = await _context.Users.FindAsync(dto.OwnerId);
            var renter = await _context.Users.FindAsync(dto.RenterId);

            var rental = new Rental
            {
                ProductId = dto.ProductId,
                OwnerId = dto.OwnerId,
                RenterId = dto.RenterId,
                StartDate = reqStart,
                EndDate = reqEnd,
                DeliveryOption = isDelivery ? "CourierDelivery" : "SelfPickup",
                DeliveryFee = deliveryFee,
                TotalAmount = (product.PricePerDay * totalDays) + deliveryFee,
                Status = "Pending"
            };

            _context.Rentals.Add(rental);
            await _context.SaveChangesAsync();

            AddNotification(
                dto.OwnerId,
                product.ProductId,
                "New Booking Request!",
                $"{renter?.Username ?? "A renter"} requested to rent '{product.Title}' ({reqStart:MMM dd} – {reqEnd:MMM dd}, Rs. {rental.TotalAmount:0}). Open My Ads → Requests to accept.",
                "Booking"
            );

            AddNotification(
                dto.RenterId,
                product.ProductId,
                "Booking Request Sent!",
                $"Your rental request for '{product.Title}' ({reqStart:MMM dd} – {reqEnd:MMM dd}, Rs. {rental.TotalAmount:0}) has been sent to {owner?.Username ?? "the owner"}.",
                "Rental"
            );

            await _context.SaveChangesAsync();

            int? createdDeliveryId = null;
            int requestedCouriersCount = 0;

            if (isDelivery)
            {

                var pickupLat = dto.PickupLat ?? product.Latitude ?? owner?.CurrentLatitude;
                var pickupLng = dto.PickupLng ?? product.Longitude ?? owner?.CurrentLongitude;
                var dropoffLat = dto.DeliveryLat ?? renter?.CurrentLatitude;
                var dropoffLng = dto.DeliveryLng ?? renter?.CurrentLongitude;

                double? tripDistanceKm = null;
                if (pickupLat.HasValue && pickupLng.HasValue && dropoffLat.HasValue && dropoffLng.HasValue)
                {
                    const double R = 6371;
                    var dLat = (dropoffLat.Value - pickupLat.Value) * Math.PI / 180.0;
                    var dLon = (dropoffLng.Value - pickupLng.Value) * Math.PI / 180.0;
                    var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                            Math.Cos(pickupLat.Value * Math.PI / 180.0) * Math.Cos(dropoffLat.Value * Math.PI / 180.0) *
                            Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
                    var c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
                    tripDistanceKm = Math.Round(R * c, 1);
                }

                var delivery = new Delivery
                {
                    RentalId = rental.RentalId,
                    Status = "Pending",
                    PickupAddress = !string.IsNullOrWhiteSpace(dto.PickupAddress)
                        ? dto.PickupAddress
                        : (!string.IsNullOrWhiteSpace(product.Location) ? product.Location : $"{owner?.City}, Pakistan"),
                    PickupLatitude = pickupLat,
                    PickupLongitude = pickupLng,
                    DropoffAddress = !string.IsNullOrWhiteSpace(dto.DeliveryAddress) ? dto.DeliveryAddress : $"{renter?.City}, Pakistan",
                    DropoffLatitude = dropoffLat,
                    DropoffLongitude = dropoffLng,
                    DistanceKm = tripDistanceKm,
                    DeliveryFee = deliveryFee,
                    RecipientName = dto.BookedForOther && !string.IsNullOrWhiteSpace(dto.RecipientName)
                        ? dto.RecipientName.Trim()
                        : renter?.Username,
                    RecipientPhone = dto.BookedForOther && !string.IsNullOrWhiteSpace(dto.RecipientPhone)
                        ? dto.RecipientPhone.Trim()
                        : renter?.PhoneNo,
                    BookedForOther = dto.BookedForOther,
                    CreatedAt = DateTime.UtcNow
                };

                _context.Deliveries.Add(delivery);
                await _context.SaveChangesAsync();
                createdDeliveryId = delivery.DeliveryId;

                // Targeted delivery service requests (1 or more couriers chosen by renter, OR product-city couriers)
                List<int> targetCourierIds = new List<int>();
                if (dto.RequestedCourierIds != null && dto.RequestedCourierIds.Any())
                {
                    targetCourierIds = await _context.Users
                        .Where(u => u.Role == "Courier" && dto.RequestedCourierIds.Contains(u.UserId) && u.UserId != dto.RenterId)
                        .Select(u => u.UserId)
                        .Distinct()
                        .ToListAsync();
                }

                if (!targetCourierIds.Any())
                {
                    var productCity = (owner?.City ?? "").Trim().ToLower();
                    var fallbackQuery = _context.Users.Where(u => u.Role == "Courier" && u.UserId != dto.RenterId);
                    if (!string.IsNullOrWhiteSpace(productCity))
                    {
                        fallbackQuery = fallbackQuery.Where(u => u.City != null && u.City.Trim().ToLower() == productCity);
                    }
                    targetCourierIds = await fallbackQuery
                        .Select(u => u.UserId)
                        .ToListAsync();
                }

                foreach (var cid in targetCourierIds)
                {
                    _context.DeliveryRequests.Add(new DeliveryRequest
                    {
                        DeliveryId = delivery.DeliveryId,
                        CourierId = cid,
                        Status = "Pending",
                        CreatedAt = DateTime.Now
                    });

                    var recipientNote = delivery.BookedForOther && !string.IsNullOrWhiteSpace(delivery.RecipientName)
                        ? $" Deliver to: {delivery.RecipientName} ({delivery.RecipientPhone})."
                        : "";

                    AddNotification(
                        cid,
                        product.ProductId,
                        "New Delivery Request!",
                        $"{renter?.Username ?? "A renter"} requested you to deliver '{product.Title}' (Rs. {deliveryFee:0}). Pickup: {delivery.PickupAddress} → Dropoff: {delivery.DropoffAddress}.{recipientNote}",
                        "DeliveryRequest"
                    );
                }

                requestedCouriersCount = targetCourierIds.Count;
                await _context.SaveChangesAsync();
            }

            return Ok(new { 
                message = "Rental booked successfully!", 
                rentalId = rental.RentalId,
                deliveryId = createdDeliveryId,
                deliveryOption = rental.DeliveryOption,
                deliveryFee = rental.DeliveryFee,
                requestedCouriersCount
            });
        }

        // =====================
        // REQUEST RETURN (By Renter)
        // PUT: api/rental/request-return/1
        // =====================
        [HttpPut("request-return/{id}")]
        public async Task<IActionResult> RequestReturn(int id)
        {
            var rental = await _context.Rentals
                .Include(r => r.Delivery)
                .Include(r => r.Product)
                .Include(r => r.Renter)
                .FirstOrDefaultAsync(r => r.RentalId == id);
            if (rental == null)
                return NotFound(new { message = "Rental not found!" });

            if (rental.Status != "Active" && rental.Status != "Rented" && rental.Status != "Awaiting_Return")
                return BadRequest(new { message = "Only active rentals can be returned!" });

            // Enforce rule: CourierDelivery rentals cannot be returned until the delivery rider marks them Delivered!
            if (string.Equals(rental.DeliveryOption, "CourierDelivery", StringComparison.OrdinalIgnoreCase) &&
                (rental.Delivery == null || !string.Equals(rental.Delivery.Status, "Delivered", StringComparison.OrdinalIgnoreCase)))
            {
                return BadRequest(new { message = "Product cannot be returned until the delivery rider marks it as Delivered!" });
            }

            rental.Status = "Awaiting_Return";

            var renterName = rental.Renter?.Username ?? "Renter";
            var productTitle = rental.Product?.Title ?? "your item";
            AddNotification(
                rental.OwnerId,
                rental.ProductId,
                "Return Request Received!",
                $"{renterName} requested to return '{productTitle}'. Open My Ads → Returns to accept & rate the renter.",
                "ReturnRequest"
            );

            await _context.SaveChangesAsync();

            return Ok(new { message = "Return request sent to owner for confirmation!", status = "Awaiting_Return" });
        }

        // =====================
        // CANCEL RENTAL (By Renter or Owner)
        // PUT: api/rentals/cancel/1
        // =====================
        [HttpPut("cancel/{id}")]
        public async Task<IActionResult> CancelRental(int id, [FromBody] System.Text.Json.JsonElement? body = null)
        {
            var rental = await _context.Rentals
                .Include(r => r.Product)
                .Include(r => r.Renter)
                .Include(r => r.Owner)
                .FirstOrDefaultAsync(r => r.RentalId == id);

            if (rental == null)
                return NotFound(new { message = "Rental not found!" });

            if (rental.Status == "Cancelled")
                return BadRequest(new { message = "This booking is already cancelled!" });

            if (rental.Status == "Completed")
                return BadRequest(new { message = "Completed rentals cannot be cancelled!" });

            rental.Status = "Cancelled";

            // Cancel any associated delivery and destroy pending delivery requests
            var delivery = await _context.Deliveries.FirstOrDefaultAsync(d => d.RentalId == id);
            if (delivery != null && delivery.Status != "Delivered")
            {
                delivery.Status = "Cancelled";
                var pendingReqs = await _context.DeliveryRequests
                    .Where(dr => dr.DeliveryId == delivery.DeliveryId && dr.Status == "Pending")
                    .ToListAsync();
                if (pendingReqs.Any())
                    _context.DeliveryRequests.RemoveRange(pendingReqs);
            }

            // Sync Product Status: only set to Available if there are no other active rentals on this product today
            var hasOtherActiveRental = await _context.Rentals
                .AnyAsync(r => r.ProductId == rental.ProductId &&
                               r.RentalId != id &&
                               r.Status == "Active" &&
                               r.StartDate.Date <= DateTime.Today &&
                               r.EndDate.Date >= DateTime.Today);

            var product = rental.Product ?? await _context.Products.FindAsync(rental.ProductId);
            bool becameAvailable = false;
            if (product != null && !hasOtherActiveRental)
            {
                product.Status = "Available";
                becameAvailable = true;
            }

            // Send notification to Owner
            var renterName = rental.Renter?.Username ?? "Renter";
            var productTitle = product?.Title ?? "Product";
            AddNotification(
                rental.OwnerId,
                rental.ProductId,
                "Booking Cancelled",
                $"{renterName} has cancelled their booking for '{productTitle}'. The dates are now available for others.",
                "Cancellation"
            );

            await _context.SaveChangesAsync();

            if (becameAvailable && product != null)
            {
                await NotifyWishlistUsersOfAvailability(product.ProductId, product.Title);
            }

            return Ok(new { 
                message = "Booking cancelled successfully! Your reservation has been released.", 
                status = "Cancelled" 
            });
        }

        // =====================
        // UPDATE RENTAL STATUS
        // PUT: api/rentals/status/1
        // =====================
        [HttpPut("status/{id}")]
        public async Task<IActionResult> UpdateStatus(int id, [FromBody] System.Text.Json.JsonElement body)
        {
            var rental = await _context.Rentals
                .Include(r => r.Product)
                .Include(r => r.Renter)
                .Include(r => r.Owner)
                .FirstOrDefaultAsync(r => r.RentalId == id);

            if (rental == null)
                return NotFound(new { message = "Rental not found!" });

            string? statusStr = null;
            if (body.ValueKind == System.Text.Json.JsonValueKind.String)
            {
                statusStr = body.GetString();
            }
            else if (body.ValueKind == System.Text.Json.JsonValueKind.Object && body.TryGetProperty("status", out var prop))
            {
                statusStr = prop.GetString();
            }

            if (string.IsNullOrWhiteSpace(statusStr))
                return BadRequest(new { message = "Status cannot be empty!" });

            // Normalize status case-insensitively
            string normalizedStatus;
            if (string.Equals(statusStr, "Pending", StringComparison.OrdinalIgnoreCase)) normalizedStatus = "Pending";
            else if (string.Equals(statusStr, "Active", StringComparison.OrdinalIgnoreCase)) normalizedStatus = "Active";
            else if (string.Equals(statusStr, "Awaiting_Return", StringComparison.OrdinalIgnoreCase) || string.Equals(statusStr, "AwaitingReturn", StringComparison.OrdinalIgnoreCase) || string.Equals(statusStr, "ReturnRequested", StringComparison.OrdinalIgnoreCase)) normalizedStatus = "Awaiting_Return";
            else if (string.Equals(statusStr, "Completed", StringComparison.OrdinalIgnoreCase)) normalizedStatus = "Completed";
            else if (string.Equals(statusStr, "Cancelled", StringComparison.OrdinalIgnoreCase)) normalizedStatus = "Cancelled";
            else
                return BadRequest(new { message = $"Invalid status '{statusStr}'! Valid: Pending, Active, Awaiting_Return, Completed, Cancelled" });

            var previousStatus = rental.Status;
            rental.Status = normalizedStatus;

            // If cancelled, also cancel associated delivery
            if (normalizedStatus == "Cancelled")
            {
                var delivery = await _context.Deliveries.FirstOrDefaultAsync(d => d.RentalId == id);
                if (delivery != null && delivery.Status != "Delivered")
                {
                    delivery.Status = "Cancelled";
                }
            }

            // Sync with Product Status
            var product = rental.Product ?? await _context.Products.FindAsync(rental.ProductId);
            bool becameAvailable = false;
            if (product != null)
            {
                if (normalizedStatus == "Active") product.Status = "Rented";
                else if (normalizedStatus == "Cancelled" || normalizedStatus == "Completed")
                {
                    var hasOtherActiveRental = await _context.Rentals
                        .AnyAsync(r => r.ProductId == rental.ProductId &&
                                       r.RentalId != id &&
                                       r.Status == "Active" &&
                                       r.StartDate.Date <= DateTime.Today &&
                                       r.EndDate.Date >= DateTime.Today);

                    if (!hasOtherActiveRental)
                    {
                        product.Status = "Available";
                        becameAvailable = true;
                    }
                }
            }

            var ownerName = rental.Owner?.Username ?? "Owner";
            var renterName = rental.Renter?.Username ?? "Renter";
            var productTitle = product?.Title ?? "Product";

            if (normalizedStatus != previousStatus)
            {
                if (normalizedStatus == "Active")
                {
                    AddNotification(
                        rental.RenterId,
                        rental.ProductId,
                        "Rental Request Accepted!",
                        $"{ownerName} accepted your rental request for '{productTitle}' ({rental.StartDate:MMM dd} – {rental.EndDate:MMM dd}).",
                        "BookingAccepted"
                    );
                }
                else if (normalizedStatus == "Awaiting_Return")
                {
                    AddNotification(
                        rental.OwnerId,
                        rental.ProductId,
                        "Return Request Received!",
                        $"{renterName} requested to return '{productTitle}'. Open My Ads → Returns to accept & rate the renter.",
                        "ReturnRequest"
                    );
                }
                else if (normalizedStatus == "Completed")
                {
                    AddNotification(
                        rental.RenterId,
                        rental.ProductId,
                        "Rental Completed!",
                        $"Your rental for '{productTitle}' has been completed by {ownerName}. You can now leave a rating & review!",
                        "ReturnAccepted"
                    );
                }
                else if (normalizedStatus == "Cancelled")
                {
                    AddNotification(
                        rental.OwnerId,
                        rental.ProductId,
                        "Booking Cancelled",
                        $"Booking for '{productTitle}' was cancelled. The dates are now available for others.",
                        "Cancellation"
                    );

                    if (previousStatus == "Pending")
                    {
                        AddNotification(
                            rental.RenterId,
                            rental.ProductId,
                            "Booking Request Declined",
                            $"{ownerName} declined or cancelled the booking request for '{productTitle}'.",
                            "Cancellation"
                        );
                    }
                }
            }

            await _context.SaveChangesAsync();

            if (becameAvailable && product != null)
            {
                await NotifyWishlistUsersOfAvailability(product.ProductId, product.Title);
            }

            return Ok(new { message = $"Rental status updated to {normalizedStatus}!", status = normalizedStatus });
        }

        // =====================
        // RATE PRODUCT + OWNER (By Renter)
        // PUT: api/rentals/rate-product/1
        // =====================
        [HttpPut("rate-product/{id}")]
        public async Task<IActionResult> RateProduct(int id, RateProductDto dto)
        {
            var rental = await _context.Rentals.FindAsync(id);
            if (rental == null)
                return NotFound(new { message = "Rental not found!" });

            if (rental.Status != "Completed" && rental.Status != "Return_Approved")
                return BadRequest(new { message = "You can only rate after rental return is completed or approved!" });

            if (dto.ProductRating < 1 || dto.ProductRating > 5)
                return BadRequest(new { message = "Product rating must be between 1 and 5!" });

            if (dto.OwnerRating < 1 || dto.OwnerRating > 5)
                return BadRequest(new { message = "Owner rating must be between 1 and 5!" });

            // Step 1: Ratings save karo
            rental.ProductRating = dto.ProductRating;
            rental.ProductReview = dto.ProductReview;
            rental.OwnerRating = dto.OwnerRating;
            rental.OwnerReview = dto.OwnerReview;
            await _context.SaveChangesAsync();

            // Step 2: Owner ki average rating update karo
            var avgOwnerRating = await _context.Rentals
                .Where(r => r.OwnerId == rental.OwnerId && r.OwnerRating > 0)
                .AverageAsync(r => r.OwnerRating);
            var owner = await _context.Users.FindAsync(rental.OwnerId);
            if (owner != null)
            {
                owner.AvgOwnerRating = Math.Round((double)avgOwnerRating, 1);
            }

            // Step 3: Product ki average rating update karo
            var avgProductRating = await _context.Rentals
                .Where(r => r.ProductId == rental.ProductId && r.ProductRating > 0)
                .AverageAsync(r => r.ProductRating);
            var product = await _context.Products.FindAsync(rental.ProductId);
            if (product != null)
            {
                product.AvgRating = Math.Round((double)avgProductRating, 1);
            }

            // Step 4: Notify Owner of new rating & review
            var renter = await _context.Users.FindAsync(rental.RenterId);
            var reviewNote = !string.IsNullOrWhiteSpace(dto.ProductReview)
                ? $" \"{dto.ProductReview.Trim()}\""
                : "";
            AddNotification(
                rental.OwnerId,
                rental.ProductId,
                "New Rating & Review Received!",
                $"{renter?.Username ?? "A renter"} rated '{product?.Title ?? "your product"}' {dto.ProductRating}/5 ★ and rated you {dto.OwnerRating}/5 ★.{reviewNote}",
                "Rating"
            );

            // Step 5: Sab ek saath save karo
            await _context.SaveChangesAsync();

            return Ok(new { message = "Product and owner rated successfully!" });
        }

        // =====================
        // CONFIRM RETURN (By Owner)
        // PUT: api/rental/confirm-return/1
        // =====================
        [HttpPut("confirm-return/{id}")]
        public async Task<IActionResult> ConfirmReturn(int id, ConfirmReturnDto dto)
        {
            var rental = await _context.Rentals.FindAsync(id);
            if (rental == null)
                return NotFound(new { message = "Rental not found!" });

            if (rental.Status != "Active" && rental.Status != "ReturnRequested" && rental.Status != "Awaiting_Return")
                return BadRequest(new { message = "Only active or return-requested rentals can be confirmed!" });

            // Save Owner's rating for the renter/experience
            rental.RenterRating = dto.RenterRating;
            rental.RenterReview = dto.RenterReview;
            rental.Status = "Completed";

            // Mark product as available again
            var product = await _context.Products.FindAsync(rental.ProductId);
            if (product != null)
            {
                product.Status = "Available";
            }

            var owner = await _context.Users.FindAsync(rental.OwnerId);
            var ratingNote = dto.RenterRating > 0
                ? $" You were rated {dto.RenterRating}/5 ★" + (!string.IsNullOrWhiteSpace(dto.RenterReview) ? $" (\"{dto.RenterReview.Trim()}\")" : "") + "."
                : "";
            AddNotification(
                rental.RenterId,
                rental.ProductId,
                "Return Request Accepted!",
                $"{owner?.Username ?? "Owner"} accepted your return for '{product?.Title ?? "the product"}' and completed your rental.{ratingNote} Tap to rate the product!",
                "ReturnAccepted"
            );

            await _context.SaveChangesAsync();

            // Trigger notification for users who have this product in their wishlist
            if (product != null)
            {
                await NotifyWishlistUsersOfAvailability(product.ProductId, product.Title);
            }

            // Recalculate Renter's average rating in Users table
            if (dto.RenterRating > 0)
            {
                var avgRenterRating = await _context.Rentals
                    .Where(r => r.RenterId == rental.RenterId && r.RenterRating > 0)
                    .AverageAsync(r => r.RenterRating);
                var renter = await _context.Users.FindAsync(rental.RenterId);
                if (renter != null)
                {
                    renter.AvgRenterRating = Math.Round((double)avgRenterRating, 1);
                }
                await _context.SaveChangesAsync();
            }

            return Ok(new { message = "Return confirmed, product is now Available!" });
        }

        // =====================
        // DELETE RENTAL
        // DELETE: api/rentals/1
        // =====================
        [HttpDelete("{id}")]
        public async Task<IActionResult> Delete(int id)
        {
            var rental = await _context.Rentals.FindAsync(id);
            if (rental == null)
                return NotFound(new { message = "Rental not found!" });

            _context.Rentals.Remove(rental);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Rental deleted successfully!" });
        }

        // =====================
        // HELPER: Persist a notification row in UTC
        // =====================
        private void AddNotification(int userId, int? productId, string title, string message, string type)
        {
            _context.Notifications.Add(new Notification
            {
                UserId = userId,
                ProductId = productId,
                Title = title,
                Message = message,
                Type = type,
                IsRead = false,
                CreatedAt = DateTime.UtcNow
            });
        }

        // =====================
        // HELPER: Notify users whose keyword/category/product wishlist matches this newly available product
        // =====================
        private async Task NotifyWishlistUsersOfAvailability(int productId, string? productTitle)
        {
            await WishlistMatcher.NotifyMatchingWishlistsForProductAsync(_context, productId);
        }
    }
}