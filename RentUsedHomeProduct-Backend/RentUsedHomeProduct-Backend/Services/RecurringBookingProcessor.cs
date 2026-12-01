using Microsoft.EntityFrameworkCore;
using RentUsedHomeProduct_Backend.Models;

namespace RentUsedHomeProduct_Backend.Services
{
    public class RecurringOccurrenceResult
    {
        public bool Booked { get; set; }
        public bool UsedFallback { get; set; }
        public int? RentalId { get; set; }
        public int? BookedProductId { get; set; }
        public string? BookedProductTitle { get; set; }
        public string? BookedOwnerName { get; set; }
        public double? BookedProductRating { get; set; }
        public int BookedProductReviews { get; set; }
        public DateTime StartDate { get; set; }
        public DateTime EndDate { get; set; }
        public string Message { get; set; } = string.Empty;
    }

    public static class RecurringBookingProcessor
    {
        public static readonly string[] DayNames =
            { "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday" };

        public static string GetDayName(int dayOfWeek) =>
            (dayOfWeek >= 0 && dayOfWeek <= 6) ? DayNames[dayOfWeek] : "Friday";

        /// <summary>
        /// Calculates the next date >= fromDate matching targetDayOfWeek (0=Sun..6=Sat).
        /// </summary>
        public static DateTime CalculateNextDateForDayOfWeek(DateTime fromDate, int targetDayOfWeek)
        {
            var baseDate = fromDate.Date;
            int currentDow = (int)baseDate.DayOfWeek;
            int daysToAdd = ((targetDayOfWeek - currentDow) + 7) % 7;
            return baseDate.AddDays(daysToAdd);
        }

        /// <summary>
        /// Advances an occurrence date according to Weekly / BiWeekly / Monthly frequency.
        /// </summary>
        public static DateTime AdvanceOccurrenceDate(DateTime current, string frequency)
        {
            return (frequency ?? "Weekly").Trim().ToLowerInvariant() switch
            {
                "biweekly" => current.Date.AddDays(14),
                "monthly" => current.Date.AddMonths(1),
                _ => current.Date.AddDays(7),
            };
        }

        /// <summary>
        /// Checks whether a product is available for [reqStart, reqEnd] inclusive.
        /// </summary>
        public static async Task<bool> IsProductFreeForDatesAsync(
            AppDbContext context,
            Product product,
            DateTime reqStart,
            DateTime reqEnd)
        {
            var includesToday = reqStart <= DateTime.Today && reqEnd >= DateTime.Today;
            if (includesToday && product.Status == "Rented")
                return false;

            var hasOverlap = await context.Rentals.AnyAsync(r =>
                r.ProductId == product.ProductId &&
                r.Status != "Cancelled" &&
                r.Status != "Completed" &&
                r.StartDate.Date <= reqEnd &&
                r.EndDate.Date >= reqStart);

            return !hasOverlap;
        }

        /// <summary>
        /// Processes the next scheduled occurrence of a recurring booking:
        /// 1. Checks if original product is available for [occStart, occEnd].
        /// 2. If available -> auto-creates a Pending Rental request to the original owner.
        /// 3. If NOT available & AutoFallbackEnabled -> searches similar items from OTHER owners,
        ///    ranks by Best Rating & Most Reviews, auto-books the top-rated similar item, and notifies both renter & owner!
        /// </summary>
        public static async Task<RecurringOccurrenceResult> ProcessOccurrenceAsync(
            AppDbContext context,
            RecurringBooking schedule)
        {
            var occStart = schedule.NextOccurrenceDate.Date;
            var duration = Math.Max(1, schedule.DurationDays);
            var occEnd = occStart.AddDays(duration - 1); // Inclusive day count!

            var originalProduct = await context.Products
                .Include(p => p.User)
                .Include(p => p.Category)
                .Include(p => p.SubCategory)
                .FirstOrDefaultAsync(p => p.ProductId == schedule.OriginalProductId);

            var renter = await context.Users.FindAsync(schedule.RenterId);
            var renterName = renter?.Username ?? "Renter";

            if (originalProduct == null)
            {
                return new RecurringOccurrenceResult
                {
                    Booked = false,
                    StartDate = occStart,
                    EndDate = occEnd,
                    Message = "Original product no longer exists."
                };
            }

            // Pre-fetch review counts for ranking & display
            var reviewCounts = await context.Rentals
                .Where(r => r.ProductRating > 0 || !string.IsNullOrEmpty(r.ProductReview))
                .GroupBy(r => r.ProductId)
                .Select(g => new { ProductId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(g => g.ProductId, g => g.Count);

            Product? selectedProduct = null;
            bool usedFallback = false;
            string? fallbackReason = null;
            int selectedReviews = 0;

            // STEP 1: Check Original Product Availability
            var isOriginalFree = await IsProductFreeForDatesAsync(context, originalProduct, occStart, occEnd);

            if (isOriginalFree)
            {
                selectedProduct = originalProduct;
                selectedReviews = reviewCounts.ContainsKey(originalProduct.ProductId)
                    ? reviewCounts[originalProduct.ProductId]
                    : 0;
            }
            else if (schedule.AutoFallbackEnabled)
            {
                // STEP 2: SMART AUTO-FALLBACK — Find best-rated, most-reviewed SIMILAR item from ANOTHER owner!
                var candidates = await context.Products
                    .Where(p =>
                        p.ProductId != originalProduct.ProductId &&
                        p.UserId != schedule.RenterId &&
                        (p.Status == "Available" || p.Status == "Rented") &&
                        (p.CategoryId == originalProduct.CategoryId ||
                         (originalProduct.SubCategoryId > 0 && p.SubCategoryId == originalProduct.SubCategoryId)))
                    .Include(p => p.User)
                    .Include(p => p.Category)
                    .Include(p => p.SubCategory)
                    .ToListAsync();

                var origWords = (originalProduct.Title ?? "")
                    .ToLowerInvariant()
                    .Split(new[] { ' ', '-', '(', ')', ',', '/' }, StringSplitOptions.RemoveEmptyEntries)
                    .Where(w => w.Length >= 3)
                    .ToHashSet();

                var scoredCandidates = new List<(Product Product, bool SameSubCat, bool KeywordOverlap, bool DifferentOwner, double Rating, int Reviews)>();

                foreach (var c in candidates)
                {
                    var isFree = await IsProductFreeForDatesAsync(context, c, occStart, occEnd);
                    if (!isFree) continue;

                    var sameSubCat = originalProduct.SubCategoryId > 0 && c.SubCategoryId == originalProduct.SubCategoryId;
                    var cText = $"{c.Title} {c.Description} {c.SubCategory?.CategoryName}".ToLowerInvariant();
                    var keywordOverlap = origWords.Any(w => cText.Contains(w));
                    var differentOwner = c.UserId != originalProduct.UserId;
                    var rating = c.AvgRating ?? 0.0;
                    var revCount = reviewCounts.ContainsKey(c.ProductId) ? reviewCounts[c.ProductId] : 0;

                    scoredCandidates.Add((c, sameSubCat, keywordOverlap, differentOwner, rating, revCount));
                }

                // Priority Ranking:
                // 1. Same SubCategory (e.g. Sofa -> Sofa) or Keyword Match
                // 2. Highest AvgRating (good rating)
                // 3. Highest ReviewCount (good reviews)
                // 4. Prefer another owner when ratings tie
                var bestMatch = scoredCandidates
                    .OrderByDescending(x => x.SameSubCat || x.KeywordOverlap)
                    .ThenByDescending(x => x.SameSubCat)
                    .ThenByDescending(x => x.Rating)
                    .ThenByDescending(x => x.Reviews)
                    .ThenByDescending(x => x.DifferentOwner)
                    .FirstOrDefault();

                if (bestMatch.Product != null)
                {
                    selectedProduct = bestMatch.Product;
                    selectedReviews = bestMatch.Reviews;
                    usedFallback = true;
                    var ratingStr = (selectedProduct.AvgRating ?? 0).ToString("0.0");
                    var ownerStr = selectedProduct.User?.Username ?? "Owner";
                    fallbackReason = $"Original '{originalProduct.Title}' was unavailable for {occStart:MMM dd}–{occEnd:MMM dd}. Auto-requested top-rated similar '{selectedProduct.Title}' (★ {ratingStr}, {selectedReviews} reviews) from {ownerStr}.";
                }
            }

            // Advance schedule pointers regardless of whether this occurrence booked or was unavailable
            schedule.CompletedOccurrences += 1;
            schedule.NextOccurrenceDate = AdvanceOccurrenceDate(occStart, schedule.Frequency);
            if (schedule.CompletedOccurrences >= schedule.TotalOccurrences)
            {
                schedule.Status = "Completed";
            }

            // STEP 3: If no product (original or fallback) was available
            if (selectedProduct == null)
            {
                context.Notifications.Add(new Notification
                {
                    UserId = schedule.RenterId,
                    ProductId = originalProduct.ProductId,
                    Title = "Recurring Slot Unavailable",
                    Message = $"Your recurring booking for '{originalProduct.Title}' on {occStart:MMM dd}–{occEnd:MMM dd} could not be booked because neither the original item nor a similar item was available.",
                    Type = "Recurring",
                    IsRead = false,
                    CreatedAt = DateTime.Now
                });

                await context.SaveChangesAsync();

                return new RecurringOccurrenceResult
                {
                    Booked = false,
                    UsedFallback = false,
                    StartDate = occStart,
                    EndDate = occEnd,
                    Message = $"No available item found for {occStart:MMM dd}–{occEnd:MMM dd}."
                };
            }

            // STEP 4: Create the Auto-Booked Rental Request (Status = "Pending" sent to Owner!)
            var isDelivery = schedule.DeliveryOption == "CourierDelivery";
            var deliveryFee = isDelivery ? (schedule.DeliveryFee > 0 ? schedule.DeliveryFee : 250m) : 0m;

            var rental = new Rental
            {
                ProductId = selectedProduct.ProductId,
                OwnerId = selectedProduct.UserId,
                RenterId = schedule.RenterId,
                StartDate = occStart,
                EndDate = occEnd,
                DeliveryOption = isDelivery ? "CourierDelivery" : "SelfPickup",
                DeliveryFee = deliveryFee,
                TotalAmount = (selectedProduct.PricePerDay * duration) + deliveryFee,
                Status = "Pending",
                RecurringId = schedule.RecurringId,
                IsFallbackMatch = usedFallback,
                FallbackReason = fallbackReason
            };

            context.Rentals.Add(rental);
            await context.SaveChangesAsync();

            // Create Delivery record if CourierDelivery
            if (isDelivery)
            {
                var rand = new Random();
                context.Deliveries.Add(new Delivery
                {
                    RentalId = rental.RentalId,
                    Status = "Pending",
                    PickupAddress = !string.IsNullOrWhiteSpace(selectedProduct.Location)
                        ? selectedProduct.Location
                        : $"{selectedProduct.User?.City}, Pakistan",
                    PickupLatitude = selectedProduct.Latitude ?? selectedProduct.User?.CurrentLatitude,
                    PickupLongitude = selectedProduct.Longitude ?? selectedProduct.User?.CurrentLongitude,
                    DropoffAddress = !string.IsNullOrWhiteSpace(schedule.DeliveryAddress)
                        ? schedule.DeliveryAddress
                        : $"{renter?.City}, Pakistan",
                    DropoffLatitude = renter?.CurrentLatitude,
                    DropoffLongitude = renter?.CurrentLongitude,
                    DeliveryFee = deliveryFee,
                    PickupOtp = rand.Next(1000, 9999).ToString(),
                    DropoffOtp = rand.Next(1000, 9999).ToString(),
                    CreatedAt = DateTime.UtcNow
                });
            }

            // Notify Owner about incoming Auto-Recurring Booking Request
            context.Notifications.Add(new Notification
            {
                UserId = selectedProduct.UserId,
                ProductId = selectedProduct.ProductId,
                Title = usedFallback ? "Smart Recurring Request Received!" : "Recurring Booking Request!",
                Message = $"{renterName} automatically requested your '{selectedProduct.Title}' for {occStart:MMM dd}–{occEnd:MMM dd} ({duration} {(duration == 1 ? "day" : "days")}). Open My Ads to approve!",
                Type = "Recurring",
                IsRead = false,
                CreatedAt = DateTime.Now
            });

            // Notify Renter with clear outcome (Original vs Smart Fallback)
            var ratingDisplay = (selectedProduct.AvgRating ?? 0).ToString("0.0");
            context.Notifications.Add(new Notification
            {
                UserId = schedule.RenterId,
                ProductId = selectedProduct.ProductId,
                Title = usedFallback ? "Smart Fallback Recurring Booked!" : "Recurring Booking Requested!",
                Message = usedFallback
                    ? $"'{originalProduct.Title}' wasn't available for {occStart:MMM dd}. We auto-requested top-rated similar '{selectedProduct.Title}' (★ {ratingDisplay}, {selectedReviews} reviews) from {selectedProduct.User?.Username ?? "Owner"}!"
                    : $"Your recurring request for '{selectedProduct.Title}' ({occStart:MMM dd}–{occEnd:MMM dd}) has been automatically sent to {selectedProduct.User?.Username ?? "Owner"}.",
                Type = "Recurring",
                IsRead = false,
                CreatedAt = DateTime.Now
            });

            await context.SaveChangesAsync();

            return new RecurringOccurrenceResult
            {
                Booked = true,
                UsedFallback = usedFallback,
                RentalId = rental.RentalId,
                BookedProductId = selectedProduct.ProductId,
                BookedProductTitle = selectedProduct.Title,
                BookedOwnerName = selectedProduct.User?.Username ?? "Owner",
                BookedProductRating = selectedProduct.AvgRating ?? 0,
                BookedProductReviews = selectedReviews,
                StartDate = occStart,
                EndDate = occEnd,
                Message = usedFallback
                    ? fallbackReason!
                    : $"Recurring booking request sent for '{selectedProduct.Title}' ({occStart:MMM dd}–{occEnd:MMM dd})!"
            };
        }
    }
}
