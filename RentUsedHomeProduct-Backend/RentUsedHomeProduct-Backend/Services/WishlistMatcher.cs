using Microsoft.EntityFrameworkCore;
using RentUsedHomeProduct_Backend.Models;

namespace RentUsedHomeProduct_Backend.Services
{
    public static class WishlistMatcher
    {
        /// <summary>
        /// Checks whether a product matches a wishlist demand entry (by keyword, category, or legacy ProductId).
        /// Always excludes the product's own owner.
        /// </summary>
        public static bool IsProductMatch(Product product, Wishlist wishlist)
        {
            if (product == null || wishlist == null) return false;
            if (wishlist.UserId == product.UserId) return false; // Never alert owner about own listing

            // 1. Keyword match (e.g. "sofa" matches any product whose title, description, category, or subcategory contains "sofa")
            if (!string.IsNullOrWhiteSpace(wishlist.SearchKeyword))
            {
                var kw = wishlist.SearchKeyword.Trim().ToLowerInvariant();
                var title = (product.Title ?? "").ToLowerInvariant();
                var desc = (product.Description ?? "").ToLowerInvariant();
                var catName = (product.Category?.CategoryName ?? "").ToLowerInvariant();
                var subCatName = (product.SubCategory?.CategoryName ?? "").ToLowerInvariant();

                if (title.Contains(kw) || desc.Contains(kw) || catName.Contains(kw) || subCatName.Contains(kw))
                {
                    return true;
                }

                // Also match when all meaningful words in a multi-word keyword appear in combined text
                var words = kw.Split(' ', StringSplitOptions.RemoveEmptyEntries)
                              .Where(w => w.Length >= 3)
                              .ToArray();
                if (words.Length > 1)
                {
                    var combined = $"{title} {desc} {catName} {subCatName}";
                    if (words.All(w => combined.Contains(w)))
                    {
                        return true;
                    }
                }
            }

            // 2. Category / SubCategory match (when keyword was empty and user saved a category)
            if (string.IsNullOrWhiteSpace(wishlist.SearchKeyword) && wishlist.CategoryId.HasValue)
            {
                if (product.CategoryId == wishlist.CategoryId.Value || product.SubCategoryId == wishlist.CategoryId.Value)
                {
                    return true;
                }
            }

            // 3. Legacy exact ProductId match
            if (wishlist.ProductId.HasValue && wishlist.ProductId.Value == product.ProductId)
            {
                return true;
            }

            return false;
        }

        /// <summary>
        /// Checks if a product is available for a wishlist's desired date window (or generally Available if no dates set).
        /// </summary>
        public static async Task<bool> IsProductAvailableForWishlistAsync(AppDbContext context, Product product, Wishlist wishlist)
        {
            if (wishlist.DesiredStartDate.HasValue && wishlist.DesiredEndDate.HasValue)
            {
                var qStart = wishlist.DesiredStartDate.Value.Date;
                var qEnd = wishlist.DesiredEndDate.Value.Date;
                var includesToday = qStart <= DateTime.Today && qEnd >= DateTime.Today;

                if (includesToday && product.Status == "Rented")
                    return false;

                var hasOverlap = await context.Rentals.AnyAsync(r =>
                    r.ProductId == product.ProductId &&
                    r.Status != "Cancelled" &&
                    r.Status != "Completed" &&
                    r.StartDate.Date <= qEnd &&
                    r.EndDate.Date >= qStart);

                return !hasOverlap;
            }

            return product.Status == "Available";
        }

        /// <summary>
        /// Triggered whenever a product is newly created, returned, or freed by booking cancellation.
        /// Sends a notification to EVERY user whose wishlist matches this product (by keyword, category, or productId).
        /// If 2 different matching products become available, each creates its own distinct alert for that user!
        /// </summary>
        public static async Task<int> NotifyMatchingWishlistsForProductAsync(AppDbContext context, int productId)
        {
            int alertsSent = 0;
            try
            {
                var product = await context.Products
                    .Include(p => p.Category)
                    .Include(p => p.SubCategory)
                    .FirstOrDefaultAsync(p => p.ProductId == productId);

                if (product == null) return 0;

                var activeWishlists = await context.Wishlists
                    .Where(w => w.NotifyOnAvailable && w.UserId != product.UserId)
                    .ToListAsync();

                if (!activeWishlists.Any()) return 0;

                // Track users we've already alerted for THIS specific product in this pass
                var notifiedUserIds = new HashSet<int>();

                foreach (var w in activeWishlists)
                {
                    if (notifiedUserIds.Contains(w.UserId)) continue;
                    if (!IsProductMatch(product, w)) continue;

                    var isAvailable = await IsProductAvailableForWishlistAsync(context, product, w);
                    if (!isAvailable) continue;

                    // Prevent duplicate unread notification for the exact same (UserId, ProductId)
                    var alreadyHasUnread = await context.Notifications.AnyAsync(n =>
                        n.UserId == w.UserId &&
                        n.ProductId == product.ProductId &&
                        n.Type == "Availability" &&
                        !n.IsRead);

                    if (alreadyHasUnread)
                    {
                        notifiedUserIds.Add(w.UserId);
                        continue;
                    }

                    var label = !string.IsNullOrWhiteSpace(w.SearchKeyword)
                        ? $"matching your wishlist '{w.SearchKeyword}'"
                        : "from your wishlist";

                    var dateSuffix = (w.DesiredStartDate.HasValue && w.DesiredEndDate.HasValue)
                        ? $" for {w.DesiredStartDate.Value:MMM dd} - {w.DesiredEndDate.Value:MMM dd}"
                        : "";

                    context.Notifications.Add(new Notification
                    {
                        UserId = w.UserId,
                        ProductId = product.ProductId,
                        Title = "Wishlist Item Available!",
                        Message = $"Good news! '{product.Title}' ({label}) is now available for rent{dateSuffix}. Tap to view & book!",
                        Type = "Availability",
                        IsRead = false,
                        CreatedAt = DateTime.Now
                    });

                    notifiedUserIds.Add(w.UserId);
                    alertsSent++;
                }

                if (alertsSent > 0)
                {
                    await context.SaveChangesAsync();
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Error notifying matching wishlists for product {productId}: {ex.Message}");
            }

            return alertsSent;
        }

        /// <summary>
        /// Finds ALL currently available products matching a specific wishlist item,
        /// and optionally creates an individual alert for each available product (e.g. if 2 sofas are available -> 2 alerts).
        /// </summary>
        public static async Task<List<Product>> FindMatchingAvailableProductsAsync(
            AppDbContext context,
            Wishlist wishlist,
            bool createMissingNotifications = false)
        {
            var candidates = await context.Products
                .Where(p => (p.Status == "Available" || p.Status == "Rented") && p.UserId != wishlist.UserId)
                .Include(p => p.User)
                .Include(p => p.Category)
                .Include(p => p.SubCategory)
                .Include(p => p.ProductImages)
                .ToListAsync();

            var matches = new List<Product>();

            foreach (var p in candidates)
            {
                if (!IsProductMatch(p, wishlist)) continue;

                // Optional city filter (if user saved a specific city other than "All")
                if (!string.IsNullOrWhiteSpace(wishlist.City) &&
                    !wishlist.City.Equals("All", StringComparison.OrdinalIgnoreCase) &&
                    !wishlist.City.Equals("All Cities", StringComparison.OrdinalIgnoreCase))
                {
                    var cityLower = wishlist.City.Trim().ToLowerInvariant();
                    var prodLoc = (p.Location ?? "").ToLowerInvariant();
                    var ownerCity = (p.User?.City ?? "").ToLowerInvariant();
                    if (!prodLoc.Contains(cityLower) && !ownerCity.Contains(cityLower))
                        continue;
                }

                var isAvailable = await IsProductAvailableForWishlistAsync(context, p, wishlist);
                if (!isAvailable) continue;

                matches.Add(p);

                if (createMissingNotifications && wishlist.NotifyOnAvailable)
                {
                    var alreadyHasUnread = await context.Notifications.AnyAsync(n =>
                        n.UserId == wishlist.UserId &&
                        n.ProductId == p.ProductId &&
                        n.Type == "Availability" &&
                        !n.IsRead);

                    if (!alreadyHasUnread)
                    {
                        var label = !string.IsNullOrWhiteSpace(wishlist.SearchKeyword)
                            ? $"matching your wishlist '{wishlist.SearchKeyword}'"
                            : "from your wishlist";

                        var dateSuffix = (wishlist.DesiredStartDate.HasValue && wishlist.DesiredEndDate.HasValue)
                            ? $" for {wishlist.DesiredStartDate.Value:MMM dd} - {wishlist.DesiredEndDate.Value:MMM dd}"
                            : "";

                        context.Notifications.Add(new Notification
                        {
                            UserId = wishlist.UserId,
                            ProductId = p.ProductId,
                            Title = "Wishlist Item Available!",
                            Message = $"Good news! '{p.Title}' ({label}) is now available for rent{dateSuffix}. Tap to view & book!",
                            Type = "Availability",
                            IsRead = false,
                            CreatedAt = DateTime.Now
                        });
                    }
                }
            }

            if (createMissingNotifications && context.ChangeTracker.HasChanges())
            {
                await context.SaveChangesAsync();
            }

            return matches;
        }
    }
}
