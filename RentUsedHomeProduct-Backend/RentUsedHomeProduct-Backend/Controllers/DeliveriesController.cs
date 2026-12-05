using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RentUsedHomeProduct_Backend.Data;
using RentUsedHomeProduct_Backend.DTOs;
using RentUsedHomeProduct_Backend.Models;

namespace RentUsedHomeProduct_Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class DeliveriesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public DeliveriesController(AppDbContext context)
        {
            _context = context;
        }

        // =====================
        // GET ALL NEARBY DELIVERY SERVICE USERS (COURIERS) SORTED BY GPS DISTANCE
        // GET: api/deliveries/couriers/nearby?lat=33.5973&lng=73.0479&userLat=33.5973&userLng=73.0479&city=Rawalpindi
        // =====================
        [HttpGet("couriers/nearby")]
        public async Task<IActionResult> GetNearbyCouriers(
            [FromQuery] double? lat,
            [FromQuery] double? lng,
            [FromQuery] double? userLat,
            [FromQuery] double? userLng,
            [FromQuery] string? city)
        {
            var couriers = await _context.Users
                .Where(u => u.Role == "Courier")
                .ToListAsync();

            var activeCourierIds = (await _context.Deliveries
                .Where(d => d.CourierId.HasValue && d.Status != "Delivered" && d.Status != "Cancelled")
                .Select(d => d.CourierId!.Value)
                .Distinct()
                .ToListAsync()).ToHashSet();

            var completedCounts = await _context.Deliveries
                .Where(d => d.CourierId.HasValue && d.Status == "Delivered")
                .GroupBy(d => d.CourierId!.Value)
                .Select(g => new { CourierId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.CourierId, x => x.Count);

            var result = couriers.Select(c =>
            {
                var fallbackCoords = GetCityFallbackCoords(c.City);
                double? cLat = c.CurrentLatitude ?? fallbackCoords?.Lat;
                double? cLng = c.CurrentLongitude ?? fallbackCoords?.Lng;

                double? distKm = null;
                if (lat.HasValue && lng.HasValue && cLat.HasValue && cLng.HasValue)
                {
                    distKm = Math.Round(CalculateDistance(lat.Value, lng.Value, cLat.Value, cLng.Value), 1);
                }

                double? distFromUserKm = null;
                if (userLat.HasValue && userLng.HasValue && cLat.HasValue && cLng.HasValue)
                {
                    distFromUserKm = Math.Round(CalculateDistance(userLat.Value, userLng.Value, cLat.Value, cLng.Value), 1);
                }
                else
                {
                    distFromUserKm = distKm;
                }

                return new
                {
                    c.UserId,
                    c.Username,
                    c.PhoneNo,
                    c.City,
                    VehicleType = c.VehicleType ?? "Motorcycle",
                    VehiclePlate = c.VehiclePlate ?? "N/A",
                    c.IsOnline,
                    IsBusy = activeCourierIds.Contains(c.UserId),
                    CompletedDeliveries = completedCounts.ContainsKey(c.UserId) ? completedCounts[c.UserId] : 0,
                    Rating = c.AvgOwnerRating ?? 4.8,
                    Latitude = cLat,
                    Longitude = cLng,
                    DistanceKm = distKm,
                    DistanceFromUserKm = distFromUserKm
                };
            })
            .OrderByDescending(c => c.IsOnline)
            .ThenBy(c => c.IsBusy)
            .ThenBy(c => c.DistanceKm ?? c.DistanceFromUserKm ?? 999999)
            .ToList();

            return Ok(result);
        }

        private static (double Lat, double Lng)? GetCityFallbackCoords(string? city)
        {
            return (city ?? "").Trim().ToLowerInvariant() switch
            {
                "rawalpindi" => (33.5973, 73.0479),
                "islamabad" => (33.6844, 73.0479),
                "lahore" => (31.5204, 74.3587),
                "karachi" => (24.8607, 67.0011),
                "peshawar" => (34.0151, 71.5249),
                "faisalabad" => (31.4504, 73.1350),
                "multan" => (30.1575, 71.5249),
                "quetta" => (30.1798, 66.9750),
                "sialkot" => (32.4945, 74.5229),
                "gujranwala" => (32.1877, 74.1945),
                "hyderabad" => (25.3960, 68.3578),
                _ => (33.5973, 73.0479)
            };
        }

        // =====================
        // GET RECEIVED DELIVERY REQUESTS FOR A SPECIFIC COURIER
        // GET: api/deliveries/requests/{courierId}?lat=33.5973&lng=73.0479
        // =====================
        [HttpGet("requests/{courierId}")]
        public async Task<IActionResult> GetCourierRequests(int courierId, [FromQuery] double? lat, [FromQuery] double? lng)
        {
            var pendingRequests = await _context.DeliveryRequests
                .Include(dr => dr.Delivery)
                    .ThenInclude(d => d!.Rental)
                        .ThenInclude(r => r!.Product)
                            .ThenInclude(p => p!.ProductImages)
                .Include(dr => dr.Delivery)
                    .ThenInclude(d => d!.Rental)
                        .ThenInclude(r => r!.Owner)
                .Include(dr => dr.Delivery)
                    .ThenInclude(d => d!.Rental)
                        .ThenInclude(r => r!.Renter)
                .Where(dr =>
                    dr.CourierId == courierId &&
                    dr.Status == "Pending" &&
                    dr.Delivery != null &&
                    dr.Delivery.Status == "Pending" &&
                    dr.Delivery.CourierId == null)
                .ToListAsync();

            var result = pendingRequests.Select(dr =>
            {
                var d = dr.Delivery!;
                double dist = 0;
                if (lat.HasValue && lng.HasValue && d.PickupLatitude.HasValue && d.PickupLongitude.HasValue)
                {
                    dist = CalculateDistance(lat.Value, lng.Value, d.PickupLatitude.Value, d.PickupLongitude.Value);
                }

                var primaryImg = d.Rental?.Product?.ProductImages?.FirstOrDefault(i => i.IsPrimary)?.ImageUrl
                    ?? d.Rental?.Product?.ProductImages?.FirstOrDefault()?.ImageUrl;

                return new
                {
                    dr.RequestId,
                    RequestStatus = dr.Status,
                    d.DeliveryId,
                    d.RentalId,
                    d.Status,
                    d.PickupAddress,
                    d.PickupLatitude,
                    d.PickupLongitude,
                    d.DropoffAddress,
                    d.DropoffLatitude,
                    d.DropoffLongitude,
                    d.DeliveryFee,
                    d.RecipientName,
                    d.RecipientPhone,
                    d.BookedForOther,
                    RentalStartDate = d.Rental != null ? d.Rental.StartDate.ToString("yyyy-MM-dd") : null,
                    RentalEndDate = d.Rental != null ? d.Rental.EndDate.ToString("yyyy-MM-dd") : null,
                    IsScheduledFuture = d.Rental != null && DateTime.Today < d.Rental.StartDate.Date,
                    DistanceToPickupKm = Math.Round(dist, 1),
                    TripDistanceKm = d.DistanceKm.HasValue ? Math.Round(d.DistanceKm.Value, 1) : 3.5,
                    Product = new
                    {
                        d.Rental?.Product?.ProductId,
                        d.Rental?.Product?.Title,
                        d.Rental?.Product?.PricePerDay,
                        PrimaryImage = primaryImg
                    },
                    Owner = new
                    {
                        d.Rental?.Owner?.UserId,
                        d.Rental?.Owner?.Username,
                        d.Rental?.Owner?.PhoneNo,
                        d.Rental?.Owner?.City
                    },
                    Renter = new
                    {
                        d.Rental?.Renter?.UserId,
                        d.Rental?.Renter?.Username,
                        d.Rental?.Renter?.PhoneNo,
                        d.Rental?.Renter?.City
                    },
                    d.CreatedAt
                };
            })
            .OrderBy(x => x.DistanceToPickupKm)
            .ToList();

            return Ok(result);
        }

        // =====================
        // GET AVAILABLE DELIVERIES (Respects Targeted Requests if courierId is supplied!)
        // GET: api/deliveries/available?courierId=23&lat=33.5973&lng=73.0479&city=Rawalpindi
        // =====================
        [HttpGet("available")]
        public async Task<IActionResult> GetAvailable(
            [FromQuery] int? courierId,
            [FromQuery] double? lat,
            [FromQuery] double? lng,
            [FromQuery] string? city)
        {
            var query = _context.Deliveries
                .Include(d => d.Rental)
                    .ThenInclude(r => r.Product)
                        .ThenInclude(p => p.ProductImages)
                .Include(d => d.Rental)
                    .ThenInclude(r => r.Owner)
                .Include(d => d.Rental)
                    .ThenInclude(r => r.Renter)
                .Where(d => d.Status == "Pending" && d.CourierId == null);

            var list = await query.ToListAsync();

            // If courierId is provided, show ONLY:
            // 1) Deliveries where a Pending DeliveryRequest was sent specifically to this courier, OR
            // 2) Legacy open broadcast deliveries that have zero DeliveryRequests rows at all
            if (courierId.HasValue)
            {
                var deliveryIds = list.Select(d => d.DeliveryId).ToList();
                var allReqs = await _context.DeliveryRequests
                    .Where(dr => deliveryIds.Contains(dr.DeliveryId))
                    .ToListAsync();

                var deliveriesWithTargets = allReqs.Select(dr => dr.DeliveryId).ToHashSet();
                var myPendingDeliveries = allReqs
                    .Where(dr => dr.CourierId == courierId.Value && dr.Status == "Pending")
                    .Select(dr => dr.DeliveryId)
                    .ToHashSet();

                list = list.Where(d =>
                    myPendingDeliveries.Contains(d.DeliveryId) ||
                    !deliveriesWithTargets.Contains(d.DeliveryId)).ToList();
            }

            var result = list.Select(d =>
            {
                double dist = 0;
                if (lat.HasValue && lng.HasValue && d.PickupLatitude.HasValue && d.PickupLongitude.HasValue)
                {
                    dist = CalculateDistance(lat.Value, lng.Value, d.PickupLatitude.Value, d.PickupLongitude.Value);
                }

                var primaryImg = d.Rental?.Product?.ProductImages?.FirstOrDefault(i => i.IsPrimary)?.ImageUrl 
                    ?? d.Rental?.Product?.ProductImages?.FirstOrDefault()?.ImageUrl;

                return new
                {
                    d.DeliveryId,
                    d.RentalId,
                    d.Status,
                    d.PickupAddress,
                    d.PickupLatitude,
                    d.PickupLongitude,
                    d.DropoffAddress,
                    d.DropoffLatitude,
                    d.DropoffLongitude,
                    d.DeliveryFee,
                    d.RecipientName,
                    d.RecipientPhone,
                    d.BookedForOther,
                    RentalStartDate = d.Rental != null ? d.Rental.StartDate.ToString("yyyy-MM-dd") : null,
                    RentalEndDate = d.Rental != null ? d.Rental.EndDate.ToString("yyyy-MM-dd") : null,
                    IsScheduledFuture = d.Rental != null && DateTime.Today < d.Rental.StartDate.Date,
                    DistanceToPickupKm = Math.Round(dist, 1),
                    TripDistanceKm = d.DistanceKm.HasValue ? Math.Round(d.DistanceKm.Value, 1) : 3.5,
                    Product = new
                    {
                        d.Rental?.Product?.ProductId,
                        d.Rental?.Product?.Title,
                        d.Rental?.Product?.PricePerDay,
                        PrimaryImage = primaryImg
                    },
                    Owner = new
                    {
                        d.Rental?.Owner?.UserId,
                        d.Rental?.Owner?.Username,
                        d.Rental?.Owner?.PhoneNo,
                        d.Rental?.Owner?.City
                    },
                    Renter = new
                    {
                        d.Rental?.Renter?.UserId,
                        d.Rental?.Renter?.Username,
                        d.Rental?.Renter?.PhoneNo,
                        d.Rental?.Renter?.City
                    },
                    d.CreatedAt
                };
            })
            .OrderBy(d => d.DistanceToPickupKm)
            .ToList();

            return Ok(result);
        }

        // =====================
        // GET ACTIVE DELIVERY FOR COURIER
        // GET: api/deliveries/active/{courierId}
        // =====================
        [HttpGet("active/{courierId}")]
        public async Task<IActionResult> GetActiveByCourier(int courierId)
        {
            var activeStatuses = new[] { "Assigned", "HeadingToPickup", "PickedUp", "InTransit" };

            var delivery = await _context.Deliveries
                .Include(d => d.Rental)
                    .ThenInclude(r => r.Product)
                        .ThenInclude(p => p.ProductImages)
                .Include(d => d.Rental)
                    .ThenInclude(r => r.Owner)
                .Include(d => d.Rental)
                    .ThenInclude(r => r.Renter)
                .Include(d => d.Courier)
                .Where(d => d.CourierId == courierId && activeStatuses.Contains(d.Status))
                .OrderByDescending(d => d.DeliveryId)
                .FirstOrDefaultAsync();

            if (delivery == null)
                return Ok(new { hasActive = false });

            var primaryImg = delivery.Rental?.Product?.ProductImages?.FirstOrDefault(i => i.IsPrimary)?.ImageUrl 
                ?? delivery.Rental?.Product?.ProductImages?.FirstOrDefault()?.ImageUrl;

            return Ok(new
            {
                hasActive = true,
                delivery = new
                {
                    delivery.DeliveryId,
                    delivery.RentalId,
                    delivery.Status,
                    delivery.PickupAddress,
                    delivery.PickupLatitude,
                    delivery.PickupLongitude,
                    delivery.DropoffAddress,
                    delivery.DropoffLatitude,
                    delivery.DropoffLongitude,
                    delivery.DeliveryFee,
                    delivery.DistanceKm,
                    delivery.RecipientName,
                    delivery.RecipientPhone,
                    delivery.BookedForOther,
                    RentalStartDate = delivery.Rental != null ? delivery.Rental.StartDate.ToString("yyyy-MM-dd") : null,
                    RentalEndDate = delivery.Rental != null ? delivery.Rental.EndDate.ToString("yyyy-MM-dd") : null,
                    IsScheduledFuture = delivery.Rental != null && DateTime.Today < delivery.Rental.StartDate.Date,
                    delivery.ConditionPhotos,
                    delivery.CourierLatitude,
                    delivery.CourierLongitude,
                    Product = new
                    {
                        delivery.Rental?.Product?.ProductId,
                        delivery.Rental?.Product?.Title,
                        delivery.Rental?.Product?.PricePerDay,
                        PrimaryImage = primaryImg
                    },
                    Owner = new
                    {
                        delivery.Rental?.Owner?.UserId,
                        delivery.Rental?.Owner?.Username,
                        delivery.Rental?.Owner?.PhoneNo,
                        delivery.Rental?.Owner?.City
                    },
                    Renter = new
                    {
                        delivery.Rental?.Renter?.UserId,
                        delivery.Rental?.Renter?.Username,
                        delivery.Rental?.Renter?.PhoneNo,
                        delivery.Rental?.Renter?.City
                    },
                    Courier = new
                    {
                        delivery.Courier?.UserId,
                        delivery.Courier?.Username,
                        delivery.Courier?.PhoneNo,
                        delivery.Courier?.VehicleType,
                        delivery.Courier?.VehiclePlate
                    }
                }
            });
        }

        // =====================
        // GET DELIVERY BY ID
        // GET: api/deliveries/{id}
        // =====================
        [HttpGet("{id}")]
        public async Task<IActionResult> GetById(int id)
        {
            var delivery = await _context.Deliveries
                .Include(d => d.Rental)
                    .ThenInclude(r => r.Product)
                        .ThenInclude(p => p.ProductImages)
                .Include(d => d.Rental)
                    .ThenInclude(r => r.Owner)
                .Include(d => d.Rental)
                    .ThenInclude(r => r.Renter)
                .Include(d => d.Courier)
                .FirstOrDefaultAsync(d => d.DeliveryId == id);

            if (delivery == null)
                return NotFound(new { message = "Delivery not found!" });

            var primaryImg = delivery.Rental?.Product?.ProductImages?.FirstOrDefault(i => i.IsPrimary)?.ImageUrl 
                ?? delivery.Rental?.Product?.ProductImages?.FirstOrDefault()?.ImageUrl;

            return Ok(new
            {
                delivery.DeliveryId,
                delivery.RentalId,
                delivery.Status,
                delivery.PickupAddress,
                delivery.PickupLatitude,
                delivery.PickupLongitude,
                delivery.DropoffAddress,
                delivery.DropoffLatitude,
                delivery.DropoffLongitude,
                delivery.DeliveryFee,
                delivery.DistanceKm,
                delivery.RecipientName,
                delivery.RecipientPhone,
                delivery.BookedForOther,
                RentalStartDate = delivery.Rental != null ? delivery.Rental.StartDate.ToString("yyyy-MM-dd") : null,
                RentalEndDate = delivery.Rental != null ? delivery.Rental.EndDate.ToString("yyyy-MM-dd") : null,
                IsScheduledFuture = delivery.Rental != null && DateTime.Today < delivery.Rental.StartDate.Date,
                delivery.ConditionPhotos,
                delivery.CourierLatitude,
                delivery.CourierLongitude,
                delivery.CreatedAt,
                delivery.PickedUpAt,
                delivery.DeliveredAt,
                Product = new
                {
                    delivery.Rental?.Product?.ProductId,
                    delivery.Rental?.Product?.Title,
                    delivery.Rental?.Product?.PricePerDay,
                    PrimaryImage = primaryImg
                },
                Owner = new
                {
                    delivery.Rental?.Owner?.UserId,
                    delivery.Rental?.Owner?.Username,
                    delivery.Rental?.Owner?.PhoneNo,
                    delivery.Rental?.Owner?.City
                },
                Renter = new
                {
                    delivery.Rental?.Renter?.UserId,
                    delivery.Rental?.Renter?.Username,
                    delivery.Rental?.Renter?.PhoneNo,
                    delivery.Rental?.Renter?.City
                },
                Courier = delivery.Courier != null ? new
                {
                    delivery.Courier.UserId,
                    delivery.Courier.Username,
                    delivery.Courier.PhoneNo,
                    delivery.Courier.VehicleType,
                    delivery.Courier.VehiclePlate,
                    delivery.Courier.AvgOwnerRating
                } : null
            });
        }

        // =====================
        // GET DELIVERY BY RENTAL ID (For Renter & Owner tracking)
        // GET: api/deliveries/by-rental/{rentalId}
        // =====================
        [HttpGet("by-rental/{rentalId}")]
        public async Task<IActionResult> GetByRental(int rentalId)
        {
            var delivery = await _context.Deliveries
                .Include(d => d.Rental)
                    .ThenInclude(r => r.Product)
                        .ThenInclude(p => p.ProductImages)
                .Include(d => d.Rental)
                    .ThenInclude(r => r.Owner)
                .Include(d => d.Rental)
                    .ThenInclude(r => r.Renter)
                .Include(d => d.Courier)
                .FirstOrDefaultAsync(d => d.RentalId == rentalId);

            if (delivery == null)
                return NotFound(new { message = "No delivery scheduled for this rental" });

            var primaryImg = delivery.Rental?.Product?.ProductImages?.FirstOrDefault(i => i.IsPrimary)?.ImageUrl 
                ?? delivery.Rental?.Product?.ProductImages?.FirstOrDefault()?.ImageUrl;

            var sentRequests = await _context.DeliveryRequests
                .Include(dr => dr.Courier)
                .Where(dr => dr.DeliveryId == delivery.DeliveryId)
                .OrderByDescending(dr => dr.CreatedAt)
                .Select(dr => new
                {
                    dr.RequestId,
                    dr.CourierId,
                    CourierName = dr.Courier != null ? dr.Courier.Username : "Courier",
                    VehicleType = dr.Courier != null ? (dr.Courier.VehicleType ?? "Motorcycle") : "Motorcycle",
                    VehiclePlate = dr.Courier != null ? (dr.Courier.VehiclePlate ?? "N/A") : "N/A",
                    dr.Status,
                    dr.CreatedAt,
                    dr.RespondedAt
                })
                .ToListAsync();

            return Ok(new
            {
                delivery.DeliveryId,
                delivery.RentalId,
                delivery.Status,
                delivery.PickupAddress,
                delivery.PickupLatitude,
                delivery.PickupLongitude,
                delivery.DropoffAddress,
                delivery.DropoffLatitude,
                delivery.DropoffLongitude,
                delivery.DeliveryFee,
                delivery.DistanceKm,
                delivery.RecipientName,
                delivery.RecipientPhone,
                delivery.BookedForOther,
                RentalStartDate = delivery.Rental != null ? delivery.Rental.StartDate.ToString("yyyy-MM-dd") : null,
                RentalEndDate = delivery.Rental != null ? delivery.Rental.EndDate.ToString("yyyy-MM-dd") : null,
                IsScheduledFuture = delivery.Rental != null && DateTime.Today < delivery.Rental.StartDate.Date,
                delivery.ConditionPhotos,
                delivery.CourierLatitude,
                delivery.CourierLongitude,
                delivery.CreatedAt,
                delivery.PickedUpAt,
                delivery.DeliveredAt,
                SentRequests = sentRequests,
                Product = new
                {
                    delivery.Rental?.Product?.ProductId,
                    delivery.Rental?.Product?.Title,
                    delivery.Rental?.Product?.PricePerDay,
                    PrimaryImage = primaryImg
                },
                Owner = new
                {
                    delivery.Rental?.Owner?.UserId,
                    delivery.Rental?.Owner?.Username,
                    delivery.Rental?.Owner?.PhoneNo,
                    delivery.Rental?.Owner?.City
                },
                Renter = new
                {
                    delivery.Rental?.Renter?.UserId,
                    delivery.Rental?.Renter?.Username,
                    delivery.Rental?.Renter?.PhoneNo,
                    delivery.Rental?.Renter?.City
                },
                Courier = delivery.Courier != null ? new
                {
                    delivery.Courier.UserId,
                    delivery.Courier.Username,
                    delivery.Courier.PhoneNo,
                    delivery.Courier.VehicleType,
                    delivery.Courier.VehiclePlate,
                    delivery.Courier.AvgOwnerRating
                } : null
            });
        }

        // =====================
        // SEND DELIVERY REQUEST TO 1 OR MORE ADDITIONAL COURIERS (While Pending)
        // POST: api/deliveries/{id}/send-requests
        // =====================
        [HttpPost("{id}/send-requests")]
        public async Task<IActionResult> SendDeliveryRequests(int id, [FromBody] SendDeliveryRequestsDto dto)
        {
            var delivery = await _context.Deliveries
                .Include(d => d.Rental)
                    .ThenInclude(r => r!.Product)
                .Include(d => d.Rental)
                    .ThenInclude(r => r!.Renter)
                .FirstOrDefaultAsync(d => d.DeliveryId == id);

            if (delivery == null)
                return NotFound(new { message = "Delivery not found!" });

            if (delivery.Status != "Pending" || delivery.CourierId != null)
                return BadRequest(new { message = "Delivery has already been accepted or closed." });

            if (dto.CourierIds == null || !dto.CourierIds.Any())
                return BadRequest(new { message = "Please select at least one delivery service." });

            var validCouriers = await _context.Users
                .Where(u => u.Role == "Courier" && dto.CourierIds.Contains(u.UserId))
                .Select(u => u.UserId)
                .Distinct()
                .ToListAsync();

            var existingReqs = await _context.DeliveryRequests
                .Where(dr => dr.DeliveryId == id)
                .ToListAsync();

            int newlySent = 0;
            var prodTitle = delivery.Rental?.Product?.Title ?? "Rental Item";
            var renterName = delivery.Rental?.Renter?.Username ?? "A renter";

            foreach (var cid in validCouriers)
            {
                var existing = existingReqs.FirstOrDefault(r => r.CourierId == cid);
                if (existing != null)
                {
                    if (existing.Status == "Pending") continue; // Already requested!
                    existing.Status = "Pending";
                    existing.RespondedAt = null;
                    existing.CreatedAt = DateTime.Now;
                }
                else
                {
                    _context.DeliveryRequests.Add(new DeliveryRequest
                    {
                        DeliveryId = id,
                        CourierId = cid,
                        Status = "Pending",
                        CreatedAt = DateTime.Now
                    });
                }

                _context.Notifications.Add(new Notification
                {
                    UserId = cid,
                    ProductId = delivery.Rental?.ProductId,
                    Title = "New Delivery Request!",
                    Message = $"{renterName} requested you to deliver '{prodTitle}' (Rs. {delivery.DeliveryFee:0}). Pickup: {delivery.PickupAddress} → Dropoff: {delivery.DropoffAddress}.",
                    Type = "DeliveryRequest",
                    IsRead = false,
                    CreatedAt = DateTime.Now
                });
                newlySent++;
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = newlySent > 0
                    ? $"Delivery request sent to {newlySent} delivery partner(s)!"
                    : "Selected delivery partner(s) already have a pending request.",
                newlySent
            });
        }

        // =====================
        // DECLINE DELIVERY REQUEST (By Courier — remains Pending for other couriers!)
        // POST: api/deliveries/{id}/decline
        // =====================
        [HttpPost("{id}/decline")]
        public async Task<IActionResult> DeclineDelivery(int id, [FromBody] DeclineDeliveryDto dto)
        {
            var delivery = await _context.Deliveries
                .Include(d => d.Rental)
                    .ThenInclude(r => r!.Product)
                .FirstOrDefaultAsync(d => d.DeliveryId == id);

            if (delivery == null)
                return NotFound(new { message = "Delivery not found!" });

            var req = await _context.DeliveryRequests
                .FirstOrDefaultAsync(dr => dr.DeliveryId == id && dr.CourierId == dto.CourierId);

            if (req != null)
            {
                req.Status = "Declined";
                req.RespondedAt = DateTime.Now;
            }
            else
            {
                _context.DeliveryRequests.Add(new DeliveryRequest
                {
                    DeliveryId = id,
                    CourierId = dto.CourierId,
                    Status = "Declined",
                    CreatedAt = DateTime.Now,
                    RespondedAt = DateTime.Now
                });
            }

            await _context.SaveChangesAsync();

            // Check if ANY other delivery partner still has a Pending request
            var remainingPending = await _context.DeliveryRequests
                .CountAsync(dr => dr.DeliveryId == id && dr.Status == "Pending");

            if (remainingPending == 0 && delivery.Status == "Pending" && delivery.Rental != null)
            {
                _context.Notifications.Add(new Notification
                {
                    UserId = delivery.Rental.RenterId,
                    ProductId = delivery.Rental.ProductId,
                    Title = "Delivery Request Declined",
                    Message = $"Your delivery request for '{delivery.Rental.Product?.Title ?? "item"}' was declined. Open Tracking to send a request to other nearby delivery partners!",
                    Type = "Delivery",
                    IsRead = false,
                    CreatedAt = DateTime.Now
                });
                await _context.SaveChangesAsync();
            }

            return Ok(new
            {
                message = "Delivery request declined.",
                remainingPendingCouriers = remainingPending
            });
        }

        // =====================
        // ACCEPT DELIVERY (First-Accept-Wins -> DESTROYS request for ALL OTHER delivery services!)
        // POST: api/deliveries/{id}/accept
        // =====================
        [HttpPost("{id}/accept")]
        public async Task<IActionResult> AcceptDelivery(int id, [FromBody] AcceptDeliveryDto dto)
        {
            var delivery = await _context.Deliveries
                .Include(d => d.Rental)
                    .ThenInclude(r => r!.Product)
                .FirstOrDefaultAsync(d => d.DeliveryId == id);

            if (delivery == null)
                return NotFound(new { message = "Delivery not found!" });

            if (delivery.Status != "Pending" || delivery.CourierId != null)
                return BadRequest(new { message = "This delivery has already been accepted by another courier." });

            var courier = await _context.Users.FindAsync(dto.CourierId);
            if (courier == null)
                return NotFound(new { message = "Courier user not found!" });

            delivery.CourierId = dto.CourierId;
            delivery.Status = "Assigned";

            // If OTPs not already generated, generate now
            if (string.IsNullOrEmpty(delivery.PickupOtp))
            {
                var rand = new Random();
                delivery.PickupOtp = rand.Next(1000, 9999).ToString();
            }
            if (string.IsNullOrEmpty(delivery.DropoffOtp))
            {
                var rand = new Random();
                delivery.DropoffOtp = rand.Next(1000, 9999).ToString();
            }

            // Set initial courier GPS location
            if (courier.CurrentLatitude.HasValue && courier.CurrentLongitude.HasValue)
            {
                delivery.CourierLatitude = courier.CurrentLatitude;
                delivery.CourierLongitude = courier.CurrentLongitude;
            }

            // 1. Mark accepting courier's request as Accepted
            var allDeliveryRequests = await _context.DeliveryRequests
                .Where(dr => dr.DeliveryId == id)
                .ToListAsync();

            var myReq = allDeliveryRequests.FirstOrDefault(dr => dr.CourierId == dto.CourierId);
            if (myReq != null)
            {
                myReq.Status = "Accepted";
                myReq.RespondedAt = DateTime.Now;
            }
            else
            {
                _context.DeliveryRequests.Add(new DeliveryRequest
                {
                    DeliveryId = id,
                    CourierId = dto.CourierId,
                    Status = "Accepted",
                    CreatedAt = DateTime.Now,
                    RespondedAt = DateTime.Now
                });
            }

            // 2. DESTROY requests for ALL OTHER delivery services so they can never accept it!
            var otherRequests = allDeliveryRequests.Where(dr => dr.CourierId != dto.CourierId).ToList();
            var otherCourierIds = otherRequests.Select(dr => dr.CourierId).ToList();
            int destroyedRequestsCount = otherRequests.Count;
            if (otherRequests.Any())
            {
                _context.DeliveryRequests.RemoveRange(otherRequests);
            }

            // Also remove unread DeliveryRequest notifications from the other couriers
            if (otherCourierIds.Any() && delivery.Rental != null)
            {
                var staleNotifs = await _context.Notifications
                    .Where(n =>
                        otherCourierIds.Contains(n.UserId) &&
                        n.ProductId == delivery.Rental.ProductId &&
                        n.Type == "DeliveryRequest" &&
                        !n.IsRead)
                    .ToListAsync();
                if (staleNotifs.Any())
                    _context.Notifications.RemoveRange(staleNotifs);
            }

            var prodTitle = delivery.Rental?.Product?.Title ?? "your rental item";
            var vehicleInfo = !string.IsNullOrWhiteSpace(courier.VehicleType)
                ? $"{courier.VehicleType} ({courier.VehiclePlate ?? "N/A"})"
                : "Delivery Partner";

            var isScheduledFuture = delivery.Rental != null && DateTime.Today < delivery.Rental.StartDate.Date;
            var scheduledSuffix = isScheduledFuture
                ? $" Scheduled for {delivery.Rental!.StartDate:MMM dd, yyyy} (pickup/delivery confirmation unlocks on that date)."
                : "";

            // 3. Create notification for Renter (rented user!)
            _context.Notifications.Add(new Notification
            {
                UserId = delivery.Rental!.RenterId,
                ProductId = delivery.Rental.ProductId,
                Title = "Delivery Partner Accepted!",
                Message = $"{courier.Username} ({vehicleInfo}) accepted your delivery request for '{prodTitle}'.{scheduledSuffix}",
                Type = "Delivery",
                IsRead = false,
                CreatedAt = DateTime.Now
            });

            // 4. Create notification for Owner
            _context.Notifications.Add(new Notification
            {
                UserId = delivery.Rental.OwnerId,
                ProductId = delivery.Rental.ProductId,
                Title = "Courier Assigned!",
                Message = $"Courier {courier.Username} ({vehicleInfo}) has accepted pickup for '{prodTitle}'.{scheduledSuffix}",
                Type = "Delivery",
                IsRead = false,
                CreatedAt = DateTime.Now
            });

            await _context.SaveChangesAsync();
            return Ok(new
            {
                message = isScheduledFuture
                    ? $"Accepted! Scheduled advance delivery for {delivery.Rental!.StartDate:MMM dd, yyyy} — pickup & delivery confirmation unlocks on that date."
                    : "Delivery accepted successfully! Request removed from all other delivery partners.",
                status = "Assigned",
                isScheduledFuture,
                rentalStartDate = delivery.Rental?.StartDate.ToString("yyyy-MM-dd"),
                destroyedOtherRequests = destroyedRequestsCount
            });
        }

        // =====================
        // CONFIRM PICKUP (By Courier — No OTP Required; Enforces Advance Booking StartDate!)
        // POST: api/deliveries/{id}/pickup
        // =====================
        [HttpPost("{id}/pickup")]
        public async Task<IActionResult> ConfirmPickup(int id, [FromBody] PickupDeliveryDto? dto = null)
        {
            var delivery = await _context.Deliveries
                .Include(d => d.Rental)
                .Include(d => d.Courier)
                .FirstOrDefaultAsync(d => d.DeliveryId == id);

            if (delivery == null)
                return NotFound(new { message = "Delivery not found!" });

            if (delivery.Status != "Assigned" && delivery.Status != "HeadingToPickup")
                return BadRequest(new { message = "Delivery is not ready for pickup!" });

            // Advance Booking Date Gate: Rider can accept early, but CANNOT confirm pickup before the rental's scheduled StartDate!
            if (delivery.Rental != null && DateTime.Today < delivery.Rental.StartDate.Date)
            {
                return BadRequest(new
                {
                    message = $"Scheduled advance delivery is for {delivery.Rental.StartDate:MMM dd, yyyy}. You have accepted the request, but pickup can only be confirmed on {delivery.Rental.StartDate:MMM dd, yyyy}!"
                });
            }

            delivery.Status = "InTransit";
            delivery.PickedUpAt = DateTime.UtcNow;
            if (!string.IsNullOrEmpty(dto?.ConditionPhotos))
            {
                delivery.ConditionPhotos = dto.ConditionPhotos;
            }

            // Notify Renter
            if (delivery.Rental != null)
            {
                _context.Notifications.Add(new Notification
                {
                    UserId = delivery.Rental.RenterId,
                    ProductId = delivery.Rental.ProductId,
                    Title = "Item Picked Up!",
                    Message = $"Courier {delivery.Courier?.Username} has picked up your item and is on the way to you.",
                    Type = "Delivery",
                    CreatedAt = DateTime.UtcNow
                });
            }

            await _context.SaveChangesAsync();
            return Ok(new { message = "Pickup confirmed! Item is now in transit.", status = "InTransit" });
        }

        // =====================
        // CONFIRM DROPOFF (By Courier — No OTP Required; Enforces Advance Booking StartDate & Unlocks Return!)
        // POST: api/deliveries/{id}/dropoff
        // =====================
        [HttpPost("{id}/dropoff")]
        public async Task<IActionResult> ConfirmDropoff(int id, [FromBody] DropoffDeliveryDto? dto = null)
        {
            var delivery = await _context.Deliveries
                .Include(d => d.Rental)
                .Include(d => d.Courier)
                .FirstOrDefaultAsync(d => d.DeliveryId == id);

            if (delivery == null)
                return NotFound(new { message = "Delivery not found!" });

            if (delivery.Status != "InTransit" && delivery.Status != "PickedUp")
                return BadRequest(new { message = "Delivery is not in transit!" });

            // Advance Booking Date Gate: Cannot confirm delivery before the rental's scheduled StartDate!
            if (delivery.Rental != null && DateTime.Today < delivery.Rental.StartDate.Date)
            {
                return BadRequest(new
                {
                    message = $"Scheduled advance delivery is for {delivery.Rental.StartDate:MMM dd, yyyy}. Delivery can only be confirmed on {delivery.Rental.StartDate:MMM dd, yyyy}!"
                });
            }

            delivery.Status = "Delivered";
            delivery.DeliveredAt = DateTime.UtcNow;

            // Mark rental Active once rider confirms Delivered (now Renter's Return button unlocks!)
            if (delivery.Rental != null && delivery.Rental.Status != "Completed" && delivery.Rental.Status != "Cancelled")
            {
                delivery.Rental.Status = "Active";
            }

            // Notify Owner
            if (delivery.Rental != null)
            {
                _context.Notifications.Add(new Notification
                {
                    UserId = delivery.Rental.OwnerId,
                    ProductId = delivery.Rental.ProductId,
                    Title = "Item Delivered!",
                    Message = $"Your item has been safely delivered to the renter by {delivery.Courier?.Username}.",
                    Type = "Delivery",
                    CreatedAt = DateTime.UtcNow
                });

                // Notify Renter
                _context.Notifications.Add(new Notification
                {
                    UserId = delivery.Rental.RenterId,
                    ProductId = delivery.Rental.ProductId,
                    Title = "Rental Delivered!",
                    Message = "Your rental has been successfully delivered. Enjoy your product!",
                    Type = "Delivery",
                    CreatedAt = DateTime.UtcNow
                });
            }

            await _context.SaveChangesAsync();
            return Ok(new { message = "Delivery confirmed! Item successfully handed over to renter.", status = "Delivered" });
        }

        // =====================
        // STREAM COURIER GPS LOCATION
        // POST: api/deliveries/{id}/location
        // =====================
        [HttpPost("{id}/location")]
        public async Task<IActionResult> UpdateLocation(int id, [FromBody] UpdateCourierLocationDto dto)
        {
            var delivery = await _context.Deliveries.FindAsync(id);
            if (delivery == null)
                return NotFound(new { message = "Delivery not found!" });

            delivery.CourierLatitude = dto.Latitude;
            delivery.CourierLongitude = dto.Longitude;

            if (delivery.CourierId.HasValue)
            {
                var courier = await _context.Users.FindAsync(delivery.CourierId.Value);
                if (courier != null)
                {
                    courier.CurrentLatitude = dto.Latitude;
                    courier.CurrentLongitude = dto.Longitude;
                    courier.LastLocationUpdated = DateTime.UtcNow;
                }
            }

            await _context.SaveChangesAsync();
            return Ok(new { message = "GPS coordinates updated" });
        }

        // =====================
        // HAVERSINE DISTANCE HELPER
        // =====================
        private static double CalculateDistance(double lat1, double lon1, double lat2, double lon2)
        {
            const double R = 6371; // Earth radius in km
            var dLat = (lat2 - lat1) * Math.PI / 180.0;
            var dLon = (lon2 - lon1) * Math.PI / 180.0;
            var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                    Math.Cos(lat1 * Math.PI / 180.0) * Math.Cos(lat2 * Math.PI / 180.0) *
                    Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
            var c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
            return R * c;
        }
    }
}
