using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RentUsedHomeProduct_Backend.DTOs;
using RentUsedHomeProduct_Backend.Models;
using RentUsedHomeProduct_Backend.Services;

namespace RentUsedHomeProduct_Backend.Controllers
{
    [Route("api/[controller]")]
    [Route("api/recurring")]
    [ApiController]
    public class RecurringBookingController : ControllerBase
    {
        private readonly AppDbContext _context;

        public RecurringBookingController(AppDbContext context)
        {
            _context = context;
        }

        // =====================
        // CREATE RECURRING SCHEDULE (e.g. Every Friday) + AUTO-BOOK FIRST OCCURRENCE
        // POST: api/recurring
        // =====================
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateRecurringBookingDto dto)
        {
            var renter = await _context.Users.FindAsync(dto.RenterId);
            if (renter == null)
                return NotFound(new { message = "Renter not found!" });

            var product = await _context.Products.FindAsync(dto.ProductId);
            if (product == null)
                return NotFound(new { message = "Product not found!" });

            if (product.UserId == dto.RenterId)
                return BadRequest(new { message = "You cannot create a recurring booking for your own product!" });

            if (dto.DayOfWeek < 0 || dto.DayOfWeek > 6)
                return BadRequest(new { message = "DayOfWeek must be between 0 (Sunday) and 6 (Saturday)." });

            var durationDays = Math.Max(1, dto.DurationDays);
            var totalOccurrences = Math.Clamp(dto.TotalOccurrences, 1, 52);

            // Determine first occurrence date matching requested DayOfWeek (e.g. next Friday)
            var baseDate = (dto.FirstOccurrenceDate.HasValue && dto.FirstOccurrenceDate.Value.Date >= DateTime.Today)
                ? dto.FirstOccurrenceDate.Value.Date
                : DateTime.Today;
            var firstOccurrence = RecurringBookingProcessor.CalculateNextDateForDayOfWeek(baseDate, dto.DayOfWeek);

            var isDelivery = dto.DeliveryOption == "CourierDelivery";
            var deliveryFee = isDelivery ? (dto.DeliveryFee ?? 250m) : 0m;

            var schedule = new RecurringBooking
            {
                RenterId = dto.RenterId,
                OriginalProductId = product.ProductId,
                CategoryId = product.CategoryId,
                SubCategoryId = product.SubCategoryId > 0 ? product.SubCategoryId : null,
                DayOfWeek = dto.DayOfWeek,
                Frequency = string.IsNullOrWhiteSpace(dto.Frequency) ? "Weekly" : dto.Frequency,
                DurationDays = durationDays,
                DeliveryOption = isDelivery ? "CourierDelivery" : "SelfPickup",
                DeliveryAddress = isDelivery ? dto.DeliveryAddress : null,
                DeliveryFee = deliveryFee,
                NextOccurrenceDate = firstOccurrence,
                TotalOccurrences = totalOccurrences,
                CompletedOccurrences = 0,
                Status = "Active",
                AutoFallbackEnabled = dto.AutoFallbackEnabled,
                CreatedAt = DateTime.Now
            };

            _context.RecurringBookings.Add(schedule);
            await _context.SaveChangesAsync();

            RecurringOccurrenceResult? firstResult = null;
            if (dto.ProcessFirstImmediately)
            {
                firstResult = await RecurringBookingProcessor.ProcessOccurrenceAsync(_context, schedule);
            }

            return Ok(new
            {
                message = firstResult != null
                    ? firstResult.Message
                    : $"Recurring schedule created for every {RecurringBookingProcessor.GetDayName(schedule.DayOfWeek)}!",
                recurringId = schedule.RecurringId,
                dayName = RecurringBookingProcessor.GetDayName(schedule.DayOfWeek),
                nextOccurrenceDate = schedule.NextOccurrenceDate.ToString("yyyy-MM-dd"),
                firstOccurrence = firstResult
            });
        }

        // =====================
        // GET ALL RECURRING SCHEDULES FOR A RENTER (WITH GENERATED OCCURRENCE RENTALS)
        // GET: api/recurring/my/22
        // =====================
        [HttpGet("my/{userId}")]
        public async Task<IActionResult> GetMyRecurringBookings(int userId)
        {
            var schedules = await _context.RecurringBookings
                .Where(rb => rb.RenterId == userId)
                .Include(rb => rb.OriginalProduct)
                    .ThenInclude(p => p!.User)
                .Include(rb => rb.OriginalProduct)
                    .ThenInclude(p => p!.ProductImages)
                .OrderByDescending(rb => rb.CreatedAt)
                .ToListAsync();

            var scheduleIds = schedules.Select(s => s.RecurringId).ToList();

            var generatedRentals = await _context.Rentals
                .Where(r => r.RecurringId.HasValue && scheduleIds.Contains(r.RecurringId.Value))
                .Include(r => r.Product)
                    .ThenInclude(p => p!.ProductImages)
                .Include(r => r.Owner)
                .OrderByDescending(r => r.StartDate)
                .ToListAsync();

            var result = schedules.Select(s => new
            {
                s.RecurringId,
                s.DayOfWeek,
                DayName = RecurringBookingProcessor.GetDayName(s.DayOfWeek),
                s.Frequency,
                s.DurationDays,
                s.DeliveryOption,
                s.DeliveryFee,
                NextOccurrenceDate = s.NextOccurrenceDate.ToString("yyyy-MM-dd"),
                s.TotalOccurrences,
                s.CompletedOccurrences,
                s.Status,
                s.AutoFallbackEnabled,
                s.CreatedAt,
                OriginalProduct = s.OriginalProduct != null ? new
                {
                    s.OriginalProduct.ProductId,
                    s.OriginalProduct.Title,
                    s.OriginalProduct.PricePerDay,
                    s.OriginalProduct.AvgRating,
                    OwnerName = s.OriginalProduct.User?.Username ?? "Owner",
                    PrimaryImage = s.OriginalProduct.ProductImages?
                        .Where(img => img.IsPrimary).Select(img => img.ImageUrl).FirstOrDefault()
                        ?? s.OriginalProduct.ProductImages?.Select(img => img.ImageUrl).FirstOrDefault()
                } : null,
                Occurrences = generatedRentals
                    .Where(r => r.RecurringId == s.RecurringId)
                    .Select(r => new
                    {
                        r.RentalId,
                        ProductId = r.ProductId,
                        ProductTitle = r.Product?.Title ?? "Product",
                        ProductRating = r.Product?.AvgRating ?? 0,
                        PrimaryImage = r.Product?.ProductImages?
                            .Where(img => img.IsPrimary).Select(img => img.ImageUrl).FirstOrDefault()
                            ?? r.Product?.ProductImages?.Select(img => img.ImageUrl).FirstOrDefault(),
                        OwnerName = r.Owner?.Username ?? "Owner",
                        StartDate = r.StartDate.ToString("yyyy-MM-dd"),
                        EndDate = r.EndDate.ToString("yyyy-MM-dd"),
                        r.TotalAmount,
                        r.Status,
                        r.IsFallbackMatch,
                        r.FallbackReason
                    })
                    .ToList()
            }).ToList();

            return Ok(result);
        }

        // =====================
        // TRIGGER NEXT OCCURRENCE IMMEDIATELY (Advance Book Next Friday / Live Demo)
        // POST: api/recurring/trigger-next/1
        // =====================
        [HttpPost("trigger-next/{id}")]
        public async Task<IActionResult> TriggerNextOccurrence(int id)
        {
            var schedule = await _context.RecurringBookings.FindAsync(id);
            if (schedule == null)
                return NotFound(new { message = "Recurring schedule not found!" });

            if (schedule.Status == "Cancelled")
                return BadRequest(new { message = "Cancelled schedule cannot process new occurrences." });

            if (schedule.CompletedOccurrences >= schedule.TotalOccurrences || schedule.Status == "Completed")
                return BadRequest(new { message = "All scheduled occurrences have already been processed!" });

            var result = await RecurringBookingProcessor.ProcessOccurrenceAsync(_context, schedule);

            return Ok(new
            {
                recurringId = schedule.RecurringId,
                status = schedule.Status,
                completedOccurrences = schedule.CompletedOccurrences,
                totalOccurrences = schedule.TotalOccurrences,
                nextOccurrenceDate = schedule.NextOccurrenceDate.ToString("yyyy-MM-dd"),
                occurrence = result
            });
        }

        // =====================
        // PAUSE / RESUME / CANCEL RECURRING SCHEDULE
        // PUT: api/recurring/status/1
        // =====================
        [HttpPut("status/{id}")]
        public async Task<IActionResult> UpdateStatus(int id, [FromBody] UpdateRecurringStatusDto dto)
        {
            var schedule = await _context.RecurringBookings
                .Include(rb => rb.Renter)
                .FirstOrDefaultAsync(rb => rb.RecurringId == id);
            if (schedule == null)
                return NotFound(new { message = "Recurring schedule not found!" });

            var normalized = (dto.Status ?? "").Trim();
            var allowed = new[] { "Active", "Paused", "Cancelled" };
            if (!allowed.Contains(normalized, StringComparer.OrdinalIgnoreCase))
                return BadRequest(new { message = "Status must be Active, Paused, or Cancelled." });

            var targetStatus = allowed.First(a => a.Equals(normalized, StringComparison.OrdinalIgnoreCase));

            if (targetStatus == "Cancelled")
            {
                var cancelledRentalsCount = await CancelScheduleAndUpcomingPendingAsync(
                    schedule,
                    dto.CancelUpcomingPending ?? true,
                    null);

                return Ok(new
                {
                    message = $"Recurring schedule stopped! {cancelledRentalsCount} upcoming pending booking(s) also cancelled & dates released.",
                    status = "Cancelled",
                    cancelledRentalsCount
                });
            }

            schedule.Status = targetStatus;
            await _context.SaveChangesAsync();

            return Ok(new { message = $"Recurring schedule updated to {schedule.Status}!", status = schedule.Status });
        }

        // =====================
        // CANCEL / STOP RECURRING PROCESS (e.g., Friday function cancelled!)
        // PUT: api/recurring/cancel/1
        // =====================
        [HttpPut("cancel/{id}")]
        public async Task<IActionResult> CancelRecurring(int id, [FromBody] CancelRecurringDto? dto = null)
        {
            var schedule = await _context.RecurringBookings
                .Include(rb => rb.Renter)
                .FirstOrDefaultAsync(rb => rb.RecurringId == id);

            if (schedule == null)
                return NotFound(new { message = "Recurring schedule not found!" });

            if (schedule.Status == "Cancelled")
                return BadRequest(new { message = "This recurring schedule is already stopped/cancelled!" });

            bool cancelPending = dto?.CancelUpcomingPending ?? true;
            var cancelledRentalsCount = await CancelScheduleAndUpcomingPendingAsync(schedule, cancelPending, dto?.Reason);

            return Ok(new
            {
                message = cancelledRentalsCount > 0
                    ? $"Recurring schedule stopped! {cancelledRentalsCount} upcoming pending booking(s) cancelled and dates released."
                    : "Recurring schedule stopped! No future automatic bookings will be sent.",
                status = "Cancelled",
                cancelledRentalsCount
            });
        }

        // =====================
        // SKIP NEXT OCCURRENCE (e.g., Only THIS coming Friday's event is cancelled, keep future Fridays!)
        // POST: api/recurring/skip-next/1
        // =====================
        [HttpPost("skip-next/{id}")]
        public async Task<IActionResult> SkipNextOccurrence(int id)
        {
            var schedule = await _context.RecurringBookings.FindAsync(id);
            if (schedule == null)
                return NotFound(new { message = "Recurring schedule not found!" });

            if (schedule.Status == "Cancelled" || schedule.Status == "Completed")
                return BadRequest(new { message = $"Cannot skip an occurrence on a {schedule.Status} schedule." });

            var skippedDate = schedule.NextOccurrenceDate.Date;
            schedule.NextOccurrenceDate = RecurringBookingProcessor.AdvanceOccurrenceDate(skippedDate, schedule.Frequency);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = $"Skipped {RecurringBookingProcessor.GetDayName(schedule.DayOfWeek)} ({skippedDate:MMM dd, yyyy}). Next automatic booking will be on {schedule.NextOccurrenceDate:MMM dd, yyyy}.",
                skippedDate = skippedDate.ToString("yyyy-MM-dd"),
                nextOccurrenceDate = schedule.NextOccurrenceDate.ToString("yyyy-MM-dd")
            });
        }

        // =====================
        // STOP ALL ACTIVE / PAUSED RECURRING SCHEDULES FROM SETTINGS
        // PUT: api/recurring/stop-all/22
        // =====================
        [HttpPut("stop-all/{userId}")]
        public async Task<IActionResult> StopAllForUser(int userId)
        {
            var activeSchedules = await _context.RecurringBookings
                .Include(rb => rb.Renter)
                .Where(rb => rb.RenterId == userId && (rb.Status == "Active" || rb.Status == "Paused"))
                .ToListAsync();

            if (!activeSchedules.Any())
                return Ok(new { message = "No active recurring schedules to stop.", stoppedSchedules = 0, cancelledRentals = 0 });

            int totalCancelledRentals = 0;
            foreach (var schedule in activeSchedules)
            {
                totalCancelledRentals += await CancelScheduleAndUpcomingPendingAsync(
                    schedule,
                    cancelUpcomingPending: true,
                    reason: "User stopped all recurring bookings from Settings");
            }

            return Ok(new
            {
                message = $"Stopped {activeSchedules.Count} recurring schedule(s) and cancelled {totalCancelledRentals} upcoming pending booking(s).",
                stoppedSchedules = activeSchedules.Count,
                cancelledRentals = totalCancelledRentals
            });
        }

        // =====================
        // HELPER: Stop schedule + cancel upcoming Pending auto-booked rentals + notify owners & wishlists
        // =====================
        private async Task<int> CancelScheduleAndUpcomingPendingAsync(
            RecurringBooking schedule,
            bool cancelUpcomingPending,
            string? reason)
        {
            schedule.Status = "Cancelled";
            int cancelledCount = 0;
            var freedProductIds = new HashSet<int>();

            if (cancelUpcomingPending)
            {
                var upcomingPending = await _context.Rentals
                    .Include(r => r.Product)
                    .Where(r =>
                        r.RecurringId == schedule.RecurringId &&
                        r.Status == "Pending" &&
                        r.StartDate.Date >= DateTime.Today)
                    .ToListAsync();

                var renterName = schedule.Renter?.Username ?? "Renter";

                foreach (var rental in upcomingPending)
                {
                    rental.Status = "Cancelled";
                    cancelledCount++;

                    // Cancel linked undelivered courier delivery if any
                    var delivery = await _context.Deliveries.FirstOrDefaultAsync(d => d.RentalId == rental.RentalId);
                    if (delivery != null && delivery.Status != "Delivered")
                    {
                        delivery.Status = "Cancelled";
                    }

                    // Restore product status to Available if no other active rental today
                    var hasOtherActive = await _context.Rentals.AnyAsync(r =>
                        r.ProductId == rental.ProductId &&
                        r.RentalId != rental.RentalId &&
                        r.Status == "Active" &&
                        r.StartDate.Date <= DateTime.Today &&
                        r.EndDate.Date >= DateTime.Today);

                    if (rental.Product != null && !hasOtherActive)
                    {
                        rental.Product.Status = "Available";
                        freedProductIds.Add(rental.Product.ProductId);
                    }

                    // Notify Owner that the recurring booking for this date was cancelled
                    var prodTitle = rental.Product?.Title ?? "Product";
                    var reasonSuffix = !string.IsNullOrWhiteSpace(reason) ? $" ({reason})" : "";
                    _context.Notifications.Add(new Notification
                    {
                        UserId = rental.OwnerId,
                        ProductId = rental.ProductId,
                        Title = "Recurring Booking Cancelled",
                        Message = $"{renterName} stopped their recurring schedule and cancelled the booking for '{prodTitle}' on {rental.StartDate:MMM dd}{reasonSuffix}. Dates are now free!",
                        Type = "Cancellation",
                        IsRead = false,
                        CreatedAt = DateTime.Now
                    });
                }
            }

            await _context.SaveChangesAsync();

            // Notify any keyword wishlist users waiting for those freed products
            foreach (var pid in freedProductIds)
            {
                await WishlistMatcher.NotifyMatchingWishlistsForProductAsync(_context, pid);
            }

            return cancelledCount;
        }

        // =====================
        // DELETE RECURRING SCHEDULE
        // DELETE: api/recurring/1
        // =====================
        [HttpDelete("{id}")]
        public async Task<IActionResult> Delete(int id)
        {
            var schedule = await _context.RecurringBookings.FindAsync(id);
            if (schedule == null)
                return NotFound(new { message = "Recurring schedule not found!" });

            _context.RecurringBookings.Remove(schedule);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Recurring schedule deleted successfully!" });
        }
    }
}
