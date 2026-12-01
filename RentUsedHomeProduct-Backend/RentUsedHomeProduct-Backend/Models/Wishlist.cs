using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace RentUsedHomeProduct_Backend.Models
{
    [Table("Wishlists")]
    public class Wishlist
    {
        [Key]
        [Column("wishlist_id")]
        public int WishlistId { get; set; }

        [Column("user_id")]
        public int UserId { get; set; }

        // Nullable: Keyword/Category wishlists are NOT locked to one particular product
        [Column("product_id")]
        public int? ProductId { get; set; }

        [Column("search_keyword")]
        public string? SearchKeyword { get; set; }

        [Column("category_id")]
        public int? CategoryId { get; set; }

        [Column("desired_start_date")]
        public DateTime? DesiredStartDate { get; set; }

        [Column("desired_end_date")]
        public DateTime? DesiredEndDate { get; set; }

        [Column("city")]
        public string? City { get; set; }

        [Column("notify_on_available")]
        public bool NotifyOnAvailable { get; set; } = true;

        [Column("created_at")]
        public DateTime CreatedAt { get; set; } = DateTime.Now;

        // Navigations
        [ForeignKey("UserId")]
        public User? User { get; set; }

        [ForeignKey("ProductId")]
        public Product? Product { get; set; }
    }
}
