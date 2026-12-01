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
            var schedule = await _context.RecurringBookings.FindAsync(id);
            if (schedule == null)
                return NotFound(new { message = "Recurring schedule not found!" });

            var normalized = (dto.Status ?? "").Trim();
            var allowed = new[] { "Active", "Paused", "Cancelled" };
            if (!allowed.Contains(normalized, StringComparer.OrdinalIgnoreCase))
                return BadRequest(new { message = "Status must be Active, Paused, or Cancelled." });

            schedule.Status = allowed.First(a => a.Equals(normalized, StringComparison.OrdinalIgnoreCase));
            await _context.SaveChangesAsync();

            return Ok(new { message = $"Recurring schedule updated to {schedule.Status}!", status = schedule.Status });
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
