using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace RentUsedHomeProduct_Backend.Models
{
    [Table("Recurring_Booking_Items")]
    public class RecurringBookingItem
    {
        [Key]
        [Column("item_id")]
        public int ItemId { get; set; }

        [Column("recurring_id")]
        public int RecurringId { get; set; }

        [Column("product_id")]
        public int ProductId { get; set; }

        [Column("category_id")]
        public int CategoryId { get; set; }

        [Column("sub_category_id")]
        public int? SubCategoryId { get; set; }

        [Column("title_snapshot")]
        public string? TitleSnapshot { get; set; }

        [ForeignKey("RecurringId")]
        public RecurringBooking? RecurringBooking { get; set; }

        [ForeignKey("ProductId")]
        public Product? Product { get; set; }
    }
}
