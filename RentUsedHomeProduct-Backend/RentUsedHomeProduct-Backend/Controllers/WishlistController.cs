using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RentUsedHomeProduct_Backend.DTOs;
using RentUsedHomeProduct_Backend.Models;
using RentUsedHomeProduct_Backend.Services;

namespace RentUsedHomeProduct_Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class WishlistController : ControllerBase
    {
        private readonly AppDbContext _context;

        public WishlistController(AppDbContext context)
        {
            _context = context;
        }

        // =====================
        // ADD KEYWORD / SEARCH WISHLIST ALERT (Not tied to a single ProductId)
        // POST: api/wishlist/add-keyword
        // =====================
        [HttpPost("add-keyword")]
        public async Task<IActionResult> AddKeyword([FromBody] AddKeywordWishlistDto dto)
        {
            var userExists = await _context.Users.AnyAsync(u => u.UserId == dto.UserId);
            if (!userExists)
                return NotFound(new { message = "User not found!" });

            var normalizedKeyword = (dto.SearchKeyword ?? "").Trim();
            if (string.IsNullOrWhiteSpace(normalizedKeyword) && !dto.CategoryId.HasValue)
                return BadRequest(new { message = "Please enter an item keyword (e.g. 'sofa') or select a category." });

            // Check if user already has this keyword saved (case-insensitive)
            Wishlist? existing = null;
            if (!string.IsNullOrWhiteSpace(normalizedKeyword))
            {
                existing = await _context.Wishlists.FirstOrDefaultAsync(w =>
                    w.UserId == dto.UserId &&
                    w.SearchKeyword != null &&
                    w.SearchKeyword.ToLower() == normalizedKeyword.ToLower());
            }
            else if (dto.CategoryId.HasValue)
            {
                existing = await _context.Wishlists.FirstOrDefaultAsync(w =>
                    w.UserId == dto.UserId &&
                    w.SearchKeyword == null &&
                    w.CategoryId == dto.CategoryId.Value);
            }

            if (existing != null)
            {
                existing.NotifyOnAvailable = dto.NotifyOnAvailable ?? true;
                if (dto.CategoryId.HasValue) existing.CategoryId = dto.CategoryId;
                if (dto.DesiredStartDate.HasValue) existing.DesiredStartDate = dto.DesiredStartDate.Value.Date;
                if (dto.DesiredEndDate.HasValue) existing.DesiredEndDate = dto.DesiredEndDate.Value.Date;
                if (!string.IsNullOrWhiteSpace(dto.City)) existing.City = dto.City;
                await _context.SaveChangesAsync();

                var existingMatches = await WishlistMatcher.FindMatchingAvailableProductsAsync(_context, existing, createMissingNotifications: true);
                return Ok(new
                {
                    inWishlist = true,
                    wishlistId = existing.WishlistId,
                    searchKeyword = existing.SearchKeyword,
                    matchCount = existingMatches.Count,
                    message = existingMatches.Count > 0
                        ? $"'{existing.SearchKeyword}' is already in your wishlist! {existingMatches.Count} matching item(s) available now."
                        : $"Wishlist alert updated for '{existing.SearchKeyword}'. You will be notified as soon as any matching item becomes available!"
                });
            }

            var wishlistItem = new Wishlist
            {
                UserId = dto.UserId,
                ProductId = null, // Deliberately NULL: matches ANY available product for this keyword!
                SearchKeyword = string.IsNullOrWhiteSpace(normalizedKeyword) ? null : normalizedKeyword,
                CategoryId = dto.CategoryId,
                DesiredStartDate = dto.DesiredStartDate?.Date,
                DesiredEndDate = dto.DesiredEndDate?.Date,
                City = dto.City,
                NotifyOnAvailable = dto.NotifyOnAvailable ?? true,
                CreatedAt = DateTime.Now
            };

            _context.Wishlists.Add(wishlistItem);
            await _context.SaveChangesAsync();

            // Check if any matching products are ALREADY available and create individual alerts for each
            var matches = await WishlistMatcher.FindMatchingAvailableProductsAsync(_context, wishlistItem, createMissingNotifications: true);

            return Ok(new
            {
                inWishlist = true,
                wishlistId = wishlistItem.WishlistId,
                searchKeyword = wishlistItem.SearchKeyword,
                matchCount = matches.Count,
                message = matches.Count > 0
                    ? $"Added '{normalizedKeyword}' to wishlist! {matches.Count} matching item(s) are already available — check your alerts!"
                    : $"Added '{normalizedKeyword}' to wishlist! You will receive an alert whenever any matching item becomes available."
            });
        }

        // =====================
        // TOGGLE WISHLIST ITEM (Supports Keyword-Based OR Product-Derived Keyword)
        // POST: api/wishlist/toggle
        // =====================
        [HttpPost("toggle")]
        public async Task<IActionResult> Toggle([FromBody] ToggleWishlistDto dto)
        {
            var userExists = await _context.Users.AnyAsync(u => u.UserId == dto.UserId);
            if (!userExists)
                return NotFound(new { message = "User not found!" });

            // Determine keyword: explicit SearchKeyword OR derived from Product's SubCategory/Category/Title
            var keyword = (dto.SearchKeyword ?? "").Trim();
            int? categoryId = dto.CategoryId;

            if (string.IsNullOrWhiteSpace(keyword) && dto.ProductId.HasValue)
            {
                var product = await _context.Products
                    .Include(p => p.Category)
                    .Include(p => p.SubCategory)
                    .FirstOrDefaultAsync(p => p.ProductId == dto.ProductId.Value);

                if (product == null)
                    return NotFound(new { message = "Product not found!" });

                // Use generic item type (SubCategory name if available, otherwise first keyword / title)
                // so ANY similar item (e.g. any Sofa) triggers alerts, not just that single product_id!
                keyword = !string.IsNullOrWhiteSpace(product.SubCategory?.CategoryName)
                    ? product.SubCategory.CategoryName.Trim()
                    : (product.Title ?? product.Category?.CategoryName ?? "Item").Trim();
                categoryId ??= product.SubCategoryId > 0 ? product.SubCategoryId : product.CategoryId;
            }

            if (string.IsNullOrWhiteSpace(keyword))
                return BadRequest(new { message = "SearchKeyword or ProductId is required." });

            var existing = await _context.Wishlists.FirstOrDefaultAsync(w =>
                w.UserId == dto.UserId &&
                ((w.SearchKeyword != null && w.SearchKeyword.ToLower() == keyword.ToLower()) ||
                 (dto.ProductId.HasValue && w.ProductId == dto.ProductId.Value)));

            if (existing != null)
            {
                _context.Wishlists.Remove(existing);
                await _context.SaveChangesAsync();
                return Ok(new { inWishlist = false, searchKeyword = keyword, message = $"Removed '{keyword}' from wishlist!" });
            }

            var wishlistItem = new Wishlist
            {
                UserId = dto.UserId,
                ProductId = null, // Matches ANY matching product, not locked to one product_id
                SearchKeyword = keyword,
                CategoryId = categoryId,
                DesiredStartDate = dto.DesiredStartDate?.Date,
                DesiredEndDate = dto.DesiredEndDate?.Date,
                City = dto.City,
                NotifyOnAvailable = dto.NotifyOnAvailable ?? true,
                CreatedAt = DateTime.Now
            };

            _context.Wishlists.Add(wishlistItem);
            await _context.SaveChangesAsync();

            var matches = await WishlistMatcher.FindMatchingAvailableProductsAsync(_context, wishlistItem, createMissingNotifications: true);

            return Ok(new
            {
                inWishlist = true,
                wishlistId = wishlistItem.WishlistId,
                searchKeyword = keyword,
                matchCount = matches.Count,
                message = matches.Count > 0
                    ? $"Added '{keyword}' to wishlist! {matches.Count} matching item(s) available now — notifications sent!"
                    : $"Added '{keyword}' to wishlist! You will be alerted whenever any matching '{keyword}' becomes available."
            });
        }

        // =====================
        // CHECK IF KEYWORD IS IN WISHLIST
        // GET: api/wishlist/check-keyword/1?keyword=sofa
        // =====================
        [HttpGet("check-keyword/{userId}")]
        public async Task<IActionResult> CheckKeyword(int userId, [FromQuery] string keyword)
        {
            if (string.IsNullOrWhiteSpace(keyword))
                return Ok(new { inWishlist = false });

            var kw = keyword.Trim().ToLower();
            var exists = await _context.Wishlists.AnyAsync(w =>
                w.UserId == userId &&
                w.SearchKeyword != null &&
                w.SearchKeyword.ToLower() == kw);

            return Ok(new { inWishlist = exists, keyword = keyword.Trim() });
        }

        // =====================
        // CHECK IF PRODUCT (OR ITS KEYWORD TYPE) IS IN WISHLIST
        // GET: api/wishlist/check/1/5
        // =====================
        [HttpGet("check/{userId}/{productId}")]
        public async Task<IActionResult> Check(int userId, int productId)
        {
            var product = await _context.Products
                .Include(p => p.Category)
                .Include(p => p.SubCategory)
                .FirstOrDefaultAsync(p => p.ProductId == productId);

            if (product == null)
                return Ok(new { inWishlist = false });

            var userWishlists = await _context.Wishlists
                .Where(w => w.UserId == userId)
                .ToListAsync();

            var matched = userWishlists.FirstOrDefault(w =>
                (w.ProductId.HasValue && w.ProductId.Value == productId) ||
                WishlistMatcher.IsProductMatch(product, w));

            return Ok(new
            {
                inWishlist = matched != null,
                matchedKeyword = matched?.SearchKeyword
            });
        }

        // =====================
        // CHECK & TRIGGER NOTIFICATIONS FOR ALL AVAILABLE MATCHES OF USER'S WISHLIST
        // POST: api/wishlist/check-matches/1
        // =====================
        [HttpPost("check-matches/{userId}")]
        public async Task<IActionResult> CheckMatches(int userId)
        {
            var wishlists = await _context.Wishlists
                .Where(w => w.UserId == userId && w.NotifyOnAvailable)
                .ToListAsync();

            int totalMatches = 0;
            foreach (var w in wishlists)
            {
                var matches = await WishlistMatcher.FindMatchingAvailableProductsAsync(_context, w, createMissingNotifications: true);
                totalMatches += matches.Count;
            }

            return Ok(new { message = "Checked all wishlist alerts.", totalMatches });
        }

        // =====================
        // GET USER'S WISHLIST (WITH ALL CURRENTLY AVAILABLE MATCHING PRODUCTS PER ENTRY!)
        // GET: api/wishlist/my/1
        // =====================
        [HttpGet("my/{userId}")]
        public async Task<IActionResult> GetMyWishlist(int userId)
        {
            var userExists = await _context.Users.AnyAsync(u => u.UserId == userId);
            if (!userExists)
                return NotFound(new { message = "User not found!" });

            var wishlists = await _context.Wishlists
                .Where(w => w.UserId == userId)
                .Include(w => w.Product)
                    .ThenInclude(p => p!.User)
                .Include(w => w.Product)
                    .ThenInclude(p => p!.ProductImages)
                .OrderByDescending(w => w.CreatedAt)
                .ToListAsync();

            var categoryLookup = await _context.Categories
                .ToDictionaryAsync(c => c.CategoryId, c => c.CategoryName);

            var result = new List<object>();

            foreach (var w in wishlists)
            {
                // Find ALL currently available products matching this wishlist entry & ensure alerts exist
                var matchingProducts = await WishlistMatcher.FindMatchingAvailableProductsAsync(_context, w, createMissingNotifications: true);

                var mappedMatches = matchingProducts.Select(p => new
                {
                    p.ProductId,
                    p.Title,
                    p.Description,
                    p.PricePerDay,
                    p.Condition,
                    p.Status,
                    p.Location,
                    p.AvgRating,
                    PrimaryImage = p.ProductImages?
                        .Where(img => img.IsPrimary)
                        .Select(img => img.ImageUrl)
                        .FirstOrDefault() ?? p.ProductImages?
                        .Select(img => img.ImageUrl)
                        .FirstOrDefault(),
                    Owner = p.User != null ? new
                    {
                        p.User.UserId,
                        p.User.Username,
                        p.User.City
                    } : null
                }).ToList();

                var legacyProduct = w.Product != null ? new
                {
                    w.Product.ProductId,
                    w.Product.Title,
                    w.Product.Description,
                    w.Product.PricePerDay,
                    w.Product.Condition,
                    w.Product.Status,
                    w.Product.Location,
                    w.Product.AvgRating,
                    PrimaryImage = w.Product.ProductImages?
                        .Where(img => img.IsPrimary)
                        .Select(img => img.ImageUrl)
                        .FirstOrDefault() ?? w.Product.ProductImages?
                        .Select(img => img.ImageUrl)
                        .FirstOrDefault(),
                    Owner = w.Product.User != null ? new
                    {
                        w.Product.User.UserId,
                        w.Product.User.Username,
                        w.Product.User.City
                    } : null
                } : null;

                result.Add(new
                {
                    w.WishlistId,
                    w.SearchKeyword,
                    w.CategoryId,
                    CategoryName = (w.CategoryId.HasValue && categoryLookup.ContainsKey(w.CategoryId.Value))
                        ? categoryLookup[w.CategoryId.Value]
                        : null,
                    w.DesiredStartDate,
                    w.DesiredEndDate,
                    w.City,
                    w.NotifyOnAvailable,
                    w.CreatedAt,
                    IsKeywordWishlist = !string.IsNullOrWhiteSpace(w.SearchKeyword) || !w.ProductId.HasValue,
                    MatchCount = mappedMatches.Count,
                    MatchingProducts = mappedMatches,
                    Product = legacyProduct
                });
            }

            return Ok(result);
        }

        // =====================
        // REMOVE FROM WISHLIST BY ID
        // DELETE: api/wishlist/1
        // =====================
        [HttpDelete("{id}")]
        public async Task<IActionResult> Remove(int id)
        {
            var item = await _context.Wishlists.FindAsync(id);
            if (item == null)
                return NotFound(new { message = "Wishlist item not found!" });

            _context.Wishlists.Remove(item);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Item removed from wishlist!" });
        }
    }
}
