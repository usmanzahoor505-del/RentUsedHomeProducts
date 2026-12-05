using Microsoft.EntityFrameworkCore;
using RentUsedHomeProduct_Backend.Models;

namespace RentUsedHomeProduct_Backend.Services
{
    public class RecurringBookedItemSummary
    {
        public int RentalId { get; set; }
        public int OriginalProductId { get; set; }
        public string OriginalProductTitle { get; set; } = string.Empty;
        public int BookedProductId { get; set; }
        public string BookedProductTitle { get; set; } = string.Empty;
        public int OwnerId { get; set; }
        public string OwnerName { get; set; } = string.Empty;
        public double Rating { get; set; }
        public int Reviews { get; set; }
        public bool UsedFallback { get; set; }
        public string? FallbackReason { get; set; }
    }

    public class RecurringOccurrenceResult
    {
        public bool Booked { get; set; }
        public bool UsedFallback { get; set; }
        public bool IsBundle { get; set; }
        public bool SwitchedWholeBundleToSameOwner { get; set; }
        public int BookedItemsCount { get; set; }
        public int TotalRequestedItemsCount { get; set; }
        public int? RentalId { get; set; }
        public int? BookedProductId { get; set; }
        public string? BookedProductTitle { get; set; }
        public string? BookedOwnerName { get; set; }
        public double? BookedProductRating { get; set; }
        public int BookedProductReviews { get; set; }
        public DateTime StartDate { get; set; }
        public DateTime EndDate { get; set; }
        public string Message { get; set; } = string.Empty;
        public List<RecurringBookedItemSummary> BookedItems { get; set; } = new();
    }

    public static class RecurringBookingProcessor
    {
        public static readonly string[] DayNames =
            { "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday" };

        public static string GetDayName(int dayOfWeek) =>
            (dayOfWeek >= 0 && dayOfWeek <= 6) ? DayNames[dayOfWeek] : "Friday";

        public static string NormalizeFrequency(string? frequency)
        {
            return (frequency ?? "Weekly").Trim().ToLowerInvariant() switch
            {
                "sameday" or "same_day" or "same day" => "SameDay",
                "daily" or "date" or "date/daily" or "date / daily" => "Daily",
                "biweekly" or "bi-weekly" => "BiWeekly",
                "monthly" => "Monthly",
                _ => "Weekly"
            };
        }

        public static string FormatFrequencyLabel(string? frequency, int dayOfWeek, DateTime nextOccurrence)
        {
            var freq = NormalizeFrequency(frequency);
            var timeText = nextOccurrence.ToString("HH:mm");
            return freq switch
            {
                "SameDay" => $"Same Day • Today at {timeText}",
                "Daily" => $"Date / Daily • {timeText}",
                "Monthly" => $"Monthly • Day {nextOccurrence.Day} at {timeText}",
                "BiWeekly" => $"Bi-Weekly • Every {GetDayName(dayOfWeek)} at {timeText}",
                _ => $"Weekly • Every {GetDayName(dayOfWeek)} at {timeText}"
            };
        }

        /// <summary>
        /// Calculates the next date >= fromDate matching targetDayOfWeek (0=Sun..6=Sat), preserving time-of-day.
        /// </summary>
        public static DateTime CalculateNextDateForDayOfWeek(DateTime fromDate, int targetDayOfWeek)
        {
            var timeOfDay = fromDate.TimeOfDay;
            var baseDate = fromDate.Date;
            int currentDow = (int)baseDate.DayOfWeek;
            int daysToAdd = ((targetDayOfWeek - currentDow) + 7) % 7;
            return baseDate.AddDays(daysToAdd).Add(timeOfDay);
        }

        /// <summary>
        /// Advances an occurrence date according to SameDay / Daily / Weekly / BiWeekly / Monthly frequency, preserving TimeOfDay.
        /// </summary>
        public static DateTime AdvanceOccurrenceDate(DateTime current, string frequency)
        {
            var timeOfDay = current.TimeOfDay;
            return NormalizeFrequency(frequency) switch
            {
                "SameDay" => current.Date.AddDays(1).Add(timeOfDay),
                "Daily" => current.Date.AddDays(1).Add(timeOfDay),
                "BiWeekly" => current.Date.AddDays(14).Add(timeOfDay),
                "Monthly" => current.Date.AddMonths(1).Add(timeOfDay),
                _ => current.Date.AddDays(7).Add(timeOfDay),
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

        private static HashSet<string> ExtractKeywords(string? text)
        {
            return (text ?? "")
                .ToLowerInvariant()
                .Split(new[] { ' ', '-', '(', ')', ',', '/', '&' }, StringSplitOptions.RemoveEmptyEntries)
                .Where(w => w.Length >= 3)
                .ToHashSet();
        }

        private static (bool Compatible, bool SameSubCat, bool KeywordOverlap, double MatchScore) EvaluateMatch(
            Product required,
            Product candidate,
            Dictionary<int, int> reviewCounts)
        {
            var sameSubCat = required.SubCategoryId > 0 && candidate.SubCategoryId == required.SubCategoryId;
            var sameCat = candidate.CategoryId == required.CategoryId;
            var reqWords = ExtractKeywords(required.Title);
            var candText = $"{candidate.Title} {candidate.Description} {candidate.SubCategory?.CategoryName}".ToLowerInvariant();
            var keywordOverlap = reqWords.Any(w => candText.Contains(w));

            var compatible = sameSubCat || keywordOverlap || sameCat;
            if (!compatible)
                return (false, false, false, 0);

            var rating = candidate.AvgRating ?? 0.0;
            var reviews = reviewCounts.ContainsKey(candidate.ProductId) ? reviewCounts[candidate.ProductId] : 0;

            double score = 0;
            if (sameSubCat) score += 100;
            if (keywordOverlap) score += 45;
            if (sameCat) score += 20;
            score += rating * 6.0 + Math.Min(reviews, 50) * 0.25;

            return (true, sameSubCat, keywordOverlap, score);
        }

        /// <summary>
        /// Finds the optimal 1-to-1 assignment of a single candidate owner's free products to ALL required bundle items.
        /// Returns null if this owner cannot satisfy every item in the bundle with distinct available items.
        /// </summary>
        private static (List<(Product Required, Product Candidate, bool ExactMatch)> Assignment, int ExactMatches, double TotalScore)?
            FindBestCompleteOwnerAssignment(
                List<Product> requiredProducts,
                List<Product> ownerFreeProducts,
                Dictionary<int, int> reviewCounts)
        {
            int n = requiredProducts.Count;
            if (ownerFreeProducts.Count < n)
                return null;

            // Precompute compatible candidate list per required item
            var optionsPerReq = new List<List<(Product Candidate, bool ExactMatch, double Score)>>();
            for (int i = 0; i < n; i++)
            {
                var req = requiredProducts[i];
                var opts = new List<(Product Candidate, bool ExactMatch, double Score)>();
                foreach (var cand in ownerFreeProducts)
                {
                    var eval = EvaluateMatch(req, cand, reviewCounts);
                    if (eval.Compatible)
                    {
                        opts.Add((cand, eval.SameSubCat || eval.KeywordOverlap, eval.MatchScore));
                    }
                }
                if (opts.Count == 0)
                    return null; // Owner is missing at least one category/item type

                opts.Sort((a, b) => b.Score.CompareTo(a.Score));
                optionsPerReq.Add(opts);
            }

            // Order indices by fewest options first to prune backtracking fast
            var order = Enumerable.Range(0, n)
                .OrderBy(i => optionsPerReq[i].Count)
                .ToList();

            var usedIds = new HashSet<int>();
            var current = new (Product Required, Product Candidate, bool ExactMatch)[n];
            (Product Required, Product Candidate, bool ExactMatch)[]? bestAssignment = null;
            int bestExact = -1;
            double bestScore = -1;

            void Backtrack(int depth, int curExact, double curScore)
            {
                if (depth == n)
                {
                    if (curExact > bestExact || (curExact == bestExact && curScore > bestScore))
                    {
                        bestExact = curExact;
                        bestScore = curScore;
                        bestAssignment = ( (Product, Product, bool)[] )current.Clone();
                    }
                    return;
                }

                int reqIdx = order[depth];
                foreach (var opt in optionsPerReq[reqIdx])
                {
                    if (!usedIds.Add(opt.Candidate.ProductId))
                        continue;

                    current[reqIdx] = (requiredProducts[reqIdx], opt.Candidate, opt.ExactMatch);
                    Backtrack(depth + 1, curExact + (opt.ExactMatch ? 1 : 0), curScore + opt.Score);
                    usedIds.Remove(opt.Candidate.ProductId);
                }
            }

            Backtrack(0, 0, 0);

            if (bestAssignment == null)
                return null;

            return (bestAssignment.ToList(), bestExact, bestScore);
        }

        /// <summary>
        /// Processes the next scheduled occurrence of a recurring booking (single-item OR multi-item function bundle):
        /// 1. Checks if ALL original required items are available for [occStart, occEnd].
        /// 2. If ALL available -> auto-creates Pending Rental request(s) to the original owner(s).
        /// 3. If ANY item is missing & AutoFallbackEnabled:
        ///    a) For multi-item bundles with PreferSameOwnerBundle=true: searches for ANOTHER SINGLE OWNER
        ///       who has ALL required similar items available, ranked by Best Rating & Most Reviews,
        ///       and switches the ENTIRE function bundle to that SAME owner!
        ///    b) Otherwise (single item, or no single owner has all items): falls back per missing item
        ///       to top-rated similar available item(s) from another owner.
        /// </summary>
        public static async Task<RecurringOccurrenceResult> ProcessOccurrenceAsync(
            AppDbContext context,
            RecurringBooking schedule)
        {
            var occDateTime = schedule.NextOccurrenceDate;
            var occStart = occDateTime.Date;
            var occTimeStr = occDateTime.ToString("HH:mm");
            var occDateStr = occStart.ToString("yyyy-MM-dd");
            var duration = Math.Max(1, schedule.DurationDays);
            var occEnd = occStart.AddDays(duration - 1); // Inclusive day count!

            var renter = await context.Users.FindAsync(schedule.RenterId);
            var renterName = renter?.Username ?? "Renter";

            // Load bundled items (or fall back to single OriginalProductId for legacy schedules)
            var bundleRows = await context.RecurringBookingItems
                .Where(i => i.RecurringId == schedule.RecurringId)
                .Include(i => i.Product)
                    .ThenInclude(p => p!.User)
                .Include(i => i.Product)
                    .ThenInclude(p => p!.Category)
                .Include(i => i.Product)
                    .ThenInclude(p => p!.SubCategory)
                .OrderBy(i => i.ItemId)
                .ToListAsync();

            var requiredProducts = bundleRows
                .Where(b => b.Product != null)
                .Select(b => b.Product!)
                .ToList();

            if (requiredProducts.Count == 0)
            {
                var origSingle = await context.Products
                    .Include(p => p.User)
                    .Include(p => p.Category)
                    .Include(p => p.SubCategory)
                    .FirstOrDefaultAsync(p => p.ProductId == schedule.OriginalProductId);

                if (origSingle != null)
                    requiredProducts.Add(origSingle);
            }

            if (requiredProducts.Count == 0)
            {
                return new RecurringOccurrenceResult
                {
                    Booked = false,
                    StartDate = occStart,
                    EndDate = occEnd,
                    Message = "Original product(s) no longer exist."
                };
            }

            bool isBundle = requiredProducts.Count > 1;
            var bundleLabel = !string.IsNullOrWhiteSpace(schedule.BundleName)
                ? schedule.BundleName!
                : (isBundle ? $"{GetDayName(schedule.DayOfWeek)} Function Bundle ({requiredProducts.Count} items)" : requiredProducts[0].Title);

            // Pre-fetch review counts for ranking & display
            var reviewCounts = await context.Rentals
                .Where(r => r.ProductRating > 0 || !string.IsNullOrEmpty(r.ProductReview))
                .GroupBy(r => r.ProductId)
                .Select(g => new { ProductId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(g => g.ProductId, g => g.Count);

            // STEP 1: Check availability of every original required product
            var availabilityMap = new Dictionary<int, bool>();
            foreach (var prod in requiredProducts)
            {
                availabilityMap[prod.ProductId] = await IsProductFreeForDatesAsync(context, prod, occStart, occEnd);
            }

            var missingOriginals = requiredProducts.Where(p => !availabilityMap[p.ProductId]).ToList();
            var allOriginalFree = missingOriginals.Count == 0;

            var chosenPairs = new List<(Product Required, Product Selected, bool UsedFallback, string? FallbackReason)>();
            bool switchedWholeBundleToSameOwner = false;
            string? wholeBundleSummaryMessage = null;

            if (allOriginalFree)
            {
                foreach (var prod in requiredProducts)
                {
                    chosenPairs.Add((prod, prod, false, null));
                }
            }
            else if (schedule.AutoFallbackEnabled)
            {
                var missingTitles = string.Join(", ", missingOriginals.Select(m => $"'{m.Title}'"));
                var originalOwnerIds = requiredProducts.Select(p => p.UserId).Distinct().ToHashSet();

                // STEP 2A: MULTI-ITEM FUNCTION BUNDLE -> SWITCH ENTIRE BUNDLE TO ANOTHER SINGLE OWNER WHO HAS ALL ITEMS!
                if (isBundle && schedule.PreferSameOwnerBundle)
                {
                    var neededCategoryIds = requiredProducts.Select(p => p.CategoryId).Distinct().ToHashSet();
                    var neededSubCatIds = requiredProducts.Where(p => p.SubCategoryId > 0).Select(p => p.SubCategoryId).Distinct().ToHashSet();

                    var otherOwnerCandidates = await context.Products
                        .Where(p =>
                            p.UserId != schedule.RenterId &&
                            !originalOwnerIds.Contains(p.UserId) &&
                            (p.Status == "Available" || p.Status == "Rented") &&
                            (neededCategoryIds.Contains(p.CategoryId) || neededSubCatIds.Contains(p.SubCategoryId)))
                        .Include(p => p.User)
                        .Include(p => p.Category)
                        .Include(p => p.SubCategory)
                        .ToListAsync();

                    // Group by candidate owner and keep only free products for [occStart, occEnd]
                    var freeByOwner = new Dictionary<int, List<Product>>();
                    foreach (var cand in otherOwnerCandidates)
                    {
                        if (!await IsProductFreeForDatesAsync(context, cand, occStart, occEnd))
                            continue;

                        if (!freeByOwner.ContainsKey(cand.UserId))
                            freeByOwner[cand.UserId] = new List<Product>();
                        freeByOwner[cand.UserId].Add(cand);
                    }

                    // Evaluate every alternate owner who can fulfill ALL items in the function bundle
                    var fullBundleOwners = new List<(
                        int OwnerId,
                        string OwnerName,
                        List<(Product Required, Product Candidate, bool ExactMatch)> Assignment,
                        int ExactMatches,
                        double AvgRating,
                        int TotalReviews,
                        double TotalScore)>();

                    foreach (var kvp in freeByOwner)
                    {
                        if (kvp.Value.Count < requiredProducts.Count)
                            continue;

                        var matchResult = FindBestCompleteOwnerAssignment(requiredProducts, kvp.Value, reviewCounts);
                        if (matchResult == null)
                            continue;

                        var matchedProducts = matchResult.Value.Assignment.Select(a => a.Candidate).ToList();
                        var avgRating = matchedProducts.Average(p => p.AvgRating ?? 0.0);
                        var totalRevs = matchedProducts.Sum(p => reviewCounts.ContainsKey(p.ProductId) ? reviewCounts[p.ProductId] : 0);
                        var ownerName = matchedProducts[0].User?.Username ?? "Owner";

                        fullBundleOwners.Add((
                            kvp.Key,
                            ownerName,
                            matchResult.Value.Assignment,
                            matchResult.Value.ExactMatches,
                            avgRating,
                            totalRevs,
                            matchResult.Value.TotalScore));
                    }

                    // Pick the single alternate owner with the best exact match, highest average rating, & most reviews!
                    var bestOwnerBundle = fullBundleOwners
                        .OrderByDescending(o => o.ExactMatches)
                        .ThenByDescending(o => o.AvgRating)
                        .ThenByDescending(o => o.TotalReviews)
                        .ThenByDescending(o => o.TotalScore)
                        .FirstOrDefault();

                    if (bestOwnerBundle.Assignment != null && bestOwnerBundle.Assignment.Count == requiredProducts.Count)
                    {
                        switchedWholeBundleToSameOwner = true;
                        var avgRatingStr = bestOwnerBundle.AvgRating.ToString("0.0");
                        var itemNamesJoined = string.Join(", ", bestOwnerBundle.Assignment.Select(a => a.Candidate.Title));
                        wholeBundleSummaryMessage =
                            $"Item(s) {missingTitles} unavailable from original owner for {occStart:MMM dd}–{occEnd:MMM dd}. " +
                            $"Switched ENTIRE {requiredProducts.Count}-item function bundle to same owner {bestOwnerBundle.OwnerName} " +
                            $"(★ {avgRatingStr}, {bestOwnerBundle.TotalReviews} reviews) who has ALL items available: {itemNamesJoined}.";

                        foreach (var pair in bestOwnerBundle.Assignment)
                        {
                            chosenPairs.Add((pair.Required, pair.Candidate, true, wholeBundleSummaryMessage));
                        }
                    }
                }

                // STEP 2B: SINGLE ITEM OR GRACEFUL PER-ITEM FALLBACK (when no single owner had all items)
                if (chosenPairs.Count == 0)
                {
                    var pickedProductIds = new HashSet<int>();

                    // First lock in any original items that ARE free
                    foreach (var prod in requiredProducts)
                    {
                        if (availabilityMap[prod.ProductId])
                        {
                            pickedProductIds.Add(prod.ProductId);
                            chosenPairs.Add((prod, prod, false, null));
                        }
                    }

                    // Replace each missing item with the best-rated, most-reviewed similar item from another owner
                    foreach (var missing in missingOriginals)
                    {
                        var candidates = await context.Products
                            .Where(p =>
                                p.ProductId != missing.ProductId &&
                                p.UserId != schedule.RenterId &&
                                !pickedProductIds.Contains(p.ProductId) &&
                                (p.Status == "Available" || p.Status == "Rented") &&
                                (p.CategoryId == missing.CategoryId ||
                                 (missing.SubCategoryId > 0 && p.SubCategoryId == missing.SubCategoryId)))
                            .Include(p => p.User)
                            .Include(p => p.Category)
                            .Include(p => p.SubCategory)
                            .ToListAsync();

                        var scored = new List<(Product Product, bool SameSubCat, bool KeywordOverlap, bool DifferentOwner, double Rating, int Reviews)>();
                        foreach (var c in candidates)
                        {
                            if (!await IsProductFreeForDatesAsync(context, c, occStart, occEnd))
                                continue;

                            var eval = EvaluateMatch(missing, c, reviewCounts);
                            if (!eval.Compatible)
                                continue;

                            var differentOwner = c.UserId != missing.UserId;
                            var rating = c.AvgRating ?? 0.0;
                            var revCount = reviewCounts.ContainsKey(c.ProductId) ? reviewCounts[c.ProductId] : 0;
                            scored.Add((c, eval.SameSubCat, eval.KeywordOverlap, differentOwner, rating, revCount));
                        }

                        var bestMatch = scored
                            .OrderByDescending(x => x.SameSubCat || x.KeywordOverlap)
                            .ThenByDescending(x => x.SameSubCat)
                            .ThenByDescending(x => x.Rating)
                            .ThenByDescending(x => x.Reviews)
                            .ThenByDescending(x => x.DifferentOwner)
                            .FirstOrDefault();

                        if (bestMatch.Product != null)
                        {
                            pickedProductIds.Add(bestMatch.Product.ProductId);
                            var ratingStr = (bestMatch.Product.AvgRating ?? 0).ToString("0.0");
                            var ownerStr = bestMatch.Product.User?.Username ?? "Owner";
                            var prefix = isBundle && schedule.PreferSameOwnerBundle
                                ? $"No single owner had all {requiredProducts.Count} items; "
                                : "";
                            var reason =
                                $"{prefix}Original '{missing.Title}' was unavailable for {occStart:MMM dd}–{occEnd:MMM dd}. " +
                                $"Auto-requested top-rated similar '{bestMatch.Product.Title}' (★ {ratingStr}, {bestMatch.Reviews} reviews) from {ownerStr}.";
                            chosenPairs.Add((missing, bestMatch.Product, true, reason));
                        }
                    }
                }
            }
            else
            {
                // AutoFallback disabled -> only book original items if ALL are available (none if missing in single-item)
                foreach (var prod in requiredProducts.Where(p => availabilityMap[p.ProductId]))
                {
                    chosenPairs.Add((prod, prod, false, null));
                }
            }

            // STEP 3: If nothing could be booked (keep CompletedOccurrences unchanged so unavailable slots are not counted as booked)
            if (chosenPairs.Count == 0)
            {
                var notAvailMsg = schedule.AutoFallbackEnabled
                    ? $"'{bundleLabel}' is not available for {occDateStr} ({occTimeStr}), and no similar product is available either."
                    : $"'{bundleLabel}' is not available for {occDateStr} ({occTimeStr}), and Smart Auto-Fallback is disabled.";

                context.Notifications.Add(new Notification
                {
                    UserId = schedule.RenterId,
                    ProductId = requiredProducts[0].ProductId,
                    Title = "Recurring Slot Unavailable",
                    Message = notAvailMsg,
                    Type = "Recurring",
                    IsRead = false,
                    CreatedAt = DateTime.Now
                });

                await context.SaveChangesAsync();

                return new RecurringOccurrenceResult
                {
                    Booked = false,
                    UsedFallback = false,
                    IsBundle = isBundle,
                    SwitchedWholeBundleToSameOwner = false,
                    BookedItemsCount = 0,
                    TotalRequestedItemsCount = requiredProducts.Count,
                    StartDate = occDateTime,
                    EndDate = occEnd,
                    Message = notAvailMsg
                };
            }

            // Advance schedule pointers only when at least one item was booked
            schedule.CompletedOccurrences += 1;
            int currentOccNum = schedule.CompletedOccurrences;
            schedule.NextOccurrenceDate = AdvanceOccurrenceDate(occDateTime, schedule.Frequency);
            if (schedule.CompletedOccurrences >= schedule.TotalOccurrences)
            {
                schedule.Status = "Completed";
            }

            // STEP 4: Create Pending Rental requests for all chosen items!
            var isDelivery = schedule.DeliveryOption == "CourierDelivery";
            var baseDeliveryFee = isDelivery ? (schedule.DeliveryFee > 0 ? schedule.DeliveryFee : 250m) : 0m;
            var chargedDeliveryOwners = new HashSet<int>();
            var bookedSummaries = new List<RecurringBookedItemSummary>();

            foreach (var pair in chosenPairs)
            {
                var sel = pair.Selected;
                // Charge courier delivery fee once per distinct owner (so a same-owner bundle isn't double-charged!)
                var itemDeliveryFee = (isDelivery && chargedDeliveryOwners.Add(sel.UserId)) ? baseDeliveryFee : 0m;

                var rental = new Rental
                {
                    ProductId = sel.ProductId,
                    OwnerId = sel.UserId,
                    RenterId = schedule.RenterId,
                    StartDate = occStart,
                    EndDate = occEnd,
                    DeliveryOption = isDelivery ? "CourierDelivery" : "SelfPickup",
                    DeliveryFee = itemDeliveryFee,
                    TotalAmount = (sel.PricePerDay * duration) + itemDeliveryFee,
                    Status = "Pending",
                    RecurringId = schedule.RecurringId,
                    IsFallbackMatch = pair.UsedFallback,
                    FallbackReason = pair.FallbackReason,
                    OccurrenceNumber = currentOccNum
                };

                context.Rentals.Add(rental);
                await context.SaveChangesAsync();

                if (isDelivery && itemDeliveryFee > 0)
                {
                    context.Deliveries.Add(new Delivery
                    {
                        RentalId = rental.RentalId,
                        Status = "Pending",
                        PickupAddress = !string.IsNullOrWhiteSpace(sel.Location)
                            ? sel.Location
                            : $"{sel.User?.City}, Pakistan",
                        PickupLatitude = sel.Latitude ?? sel.User?.CurrentLatitude,
                        PickupLongitude = sel.Longitude ?? sel.User?.CurrentLongitude,
                        DropoffAddress = !string.IsNullOrWhiteSpace(schedule.DeliveryAddress)
                            ? schedule.DeliveryAddress
                            : $"{renter?.City}, Pakistan",
                        DropoffLatitude = renter?.CurrentLatitude,
                        DropoffLongitude = renter?.CurrentLongitude,
                        DeliveryFee = itemDeliveryFee,
                        CreatedAt = DateTime.UtcNow
                    });
                }

                var revCount = reviewCounts.ContainsKey(sel.ProductId) ? reviewCounts[sel.ProductId] : 0;
                bookedSummaries.Add(new RecurringBookedItemSummary
                {
                    RentalId = rental.RentalId,
                    OriginalProductId = pair.Required.ProductId,
                    OriginalProductTitle = pair.Required.Title,
                    BookedProductId = sel.ProductId,
                    BookedProductTitle = sel.Title,
                    OwnerId = sel.UserId,
                    OwnerName = sel.User?.Username ?? "Owner",
                    Rating = sel.AvgRating ?? 0,
                    Reviews = revCount,
                    UsedFallback = pair.UsedFallback,
                    FallbackReason = pair.FallbackReason
                });
            }

            // Notify each Owner (1 grouped notification per owner when multiple bundle items go to the same owner!)
            foreach (var ownerGroup in bookedSummaries.GroupBy(b => b.OwnerId))
            {
                var itemsList = ownerGroup.ToList();
                var itemTitles = string.Join(", ", itemsList.Select(i => $"'{i.BookedProductTitle}'"));
                var anyFallback = itemsList.Any(i => i.UsedFallback);

                string ownerTitle;
                string ownerMsg;
                if (switchedWholeBundleToSameOwner && itemsList.Count > 1)
                {
                    ownerTitle = "Smart Function Bundle Request Received!";
                    ownerMsg = $"{renterName}'s recurring function ({occStart:MMM dd}–{occEnd:MMM dd}) was switched to you because you have ALL {itemsList.Count} items available: {itemTitles}. Open My Ads to approve!";
                }
                else if (itemsList.Count > 1)
                {
                    ownerTitle = "Recurring Function Bundle Request!";
                    ownerMsg = $"{renterName} automatically requested your {itemsList.Count} function items ({itemTitles}) for {occStart:MMM dd}–{occEnd:MMM dd}. Open My Ads to approve!";
                }
                else
                {
                    var single = itemsList[0];
                    ownerTitle = anyFallback ? "Smart Recurring Request Received!" : "Recurring Booking Request!";
                    ownerMsg = $"{renterName} automatically requested your '{single.BookedProductTitle}' for {occStart:MMM dd}–{occEnd:MMM dd} ({duration} {(duration == 1 ? "day" : "days")}). Open My Ads to approve!";
                }

                context.Notifications.Add(new Notification
                {
                    UserId = ownerGroup.Key,
                    ProductId = itemsList[0].BookedProductId,
                    Title = ownerTitle,
                    Message = ownerMsg,
                    Type = "Recurring",
                    IsRead = false,
                    CreatedAt = DateTime.Now
                });
            }

            // Notify Renter with a clear summary
            var anyUsedFallback = bookedSummaries.Any(b => b.UsedFallback);
            string renterNotifTitle;
            string renterNotifMessage;
            string resultMessage;

            if (switchedWholeBundleToSameOwner)
            {
                var newOwner = bookedSummaries[0].OwnerName;
                renterNotifTitle = $"Whole Function Bundle Switched to {newOwner}!";
                renterNotifMessage = wholeBundleSummaryMessage!;
                resultMessage = wholeBundleSummaryMessage!;
            }
            else if (isBundle && !anyUsedFallback)
            {
                var origOwner = bookedSummaries[0].OwnerName;
                var allTitles = string.Join(", ", bookedSummaries.Select(b => b.BookedProductTitle));
                renterNotifTitle = "Recurring Function Bundle Requested!";
                renterNotifMessage = $"All {bookedSummaries.Count} items ({allTitles}) for {occStart:MMM dd}–{occEnd:MMM dd} were automatically requested from {origOwner}.";
                resultMessage = renterNotifMessage;
            }
            else if (isBundle && anyUsedFallback)
            {
                var fbItems = string.Join(", ", bookedSummaries.Select(b => $"{b.BookedProductTitle} ({b.OwnerName})"));
                renterNotifTitle = "Recurring Bundle Booked (Partial Fallback)";
                renterNotifMessage = $"Booked {bookedSummaries.Count}/{requiredProducts.Count} items for {occStart:MMM dd}: {fbItems}.";
                resultMessage = renterNotifMessage;
            }
            else
            {
                var primary = bookedSummaries[0];
                var ratingDisplay = primary.Rating.ToString("0.0");
                renterNotifTitle = primary.UsedFallback ? "Smart Fallback Recurring Booked!" : "Recurring Booking Requested!";
                renterNotifMessage = primary.UsedFallback
                    ? $"'{primary.OriginalProductTitle}' wasn't available for {occStart:MMM dd}. We auto-requested top-rated similar '{primary.BookedProductTitle}' (★ {ratingDisplay}, {primary.Reviews} reviews) from {primary.OwnerName}!"
                    : $"Your recurring request for '{primary.BookedProductTitle}' ({occStart:MMM dd}–{occEnd:MMM dd}) has been automatically sent to {primary.OwnerName}.";
                resultMessage = primary.UsedFallback ? (primary.FallbackReason ?? renterNotifMessage) : renterNotifMessage;
            }

            context.Notifications.Add(new Notification
            {
                UserId = schedule.RenterId,
                ProductId = bookedSummaries[0].BookedProductId,
                Title = renterNotifTitle,
                Message = renterNotifMessage,
                Type = "Recurring",
                IsRead = false,
                CreatedAt = DateTime.Now
            });

            await context.SaveChangesAsync();

            var firstBooked = bookedSummaries[0];
            return new RecurringOccurrenceResult
            {
                Booked = true,
                UsedFallback = anyUsedFallback,
                IsBundle = isBundle,
                SwitchedWholeBundleToSameOwner = switchedWholeBundleToSameOwner,
                BookedItemsCount = bookedSummaries.Count,
                TotalRequestedItemsCount = requiredProducts.Count,
                RentalId = firstBooked.RentalId,
                BookedProductId = firstBooked.BookedProductId,
                BookedProductTitle = isBundle
                    ? string.Join(" + ", bookedSummaries.Select(b => b.BookedProductTitle))
                    : firstBooked.BookedProductTitle,
                BookedOwnerName = firstBooked.OwnerName,
                BookedProductRating = bookedSummaries.Average(b => b.Rating),
                BookedProductReviews = bookedSummaries.Sum(b => b.Reviews),
                StartDate = occStart,
                EndDate = occEnd,
                Message = resultMessage,
                BookedItems = bookedSummaries
            };
        }
    }
}
