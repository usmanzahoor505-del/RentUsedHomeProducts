using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace RentUsedHomeProduct_Backend.Models
{
    [Table("Recurring_Bookings")]
    public class RecurringBooking
    {
        [Key]
        [Column("recurring_id")]
        public int RecurringId { get; set; }

        [Column("renter_id")]
        public int RenterId { get; set; }

        [Column("original_product_id")]
        public int OriginalProductId { get; set; }

        [Column("category_id")]
        public int CategoryId { get; set; }

        [Column("sub_category_id")]
        public int? SubCategoryId { get; set; }

        // 0 = Sunday, 1 = Monday, ..., 5 = Friday, 6 = Saturday
        [Column("day_of_week")]
        public int DayOfWeek { get; set; } = 5;

        // "Weekly", "BiWeekly", "Monthly"
        [Column("frequency")]
        public string Frequency { get; set; } = "Weekly";

        [Column("duration_days")]
        public int DurationDays { get; set; } = 1;

        [Column("delivery_option")]
        public string DeliveryOption { get; set; } = "SelfPickup";

        [Column("delivery_address")]
        public string? DeliveryAddress { get; set; }

        [Column("delivery_fee")]
        public decimal DeliveryFee { get; set; } = 0;

        [Column("next_occurrence_date")]
        public DateTime NextOccurrenceDate { get; set; }

        [Column("total_occurrences")]
        public int TotalOccurrences { get; set; } = 4;

        [Column("completed_occurrences")]
        public int CompletedOccurrences { get; set; } = 0;

        // "Active", "Paused", "Cancelled", "Completed"
        [Column("status")]
        public string Status { get; set; } = "Active";

        [Column("auto_fallback_enabled")]
        public bool AutoFallbackEnabled { get; set; } = true;

        [Column("bundle_name")]
        public string? BundleName { get; set; }

        // If true & multiple items are bundled for a function: when even 1 item is unavailable from the original owner,
        // automatically switch ALL items for that function to another SINGLE owner who has all similar items available!
        [Column("prefer_same_owner_bundle")]
        public bool PreferSameOwnerBundle { get; set; } = true;

        [Column("created_at")]
        public DateTime CreatedAt { get; set; } = DateTime.Now;

        // Navigations
        [ForeignKey("RenterId")]
        public User? Renter { get; set; }

        [ForeignKey("OriginalProductId")]
        public Product? OriginalProduct { get; set; }

        public List<RecurringBookingItem> Items { get; set; } = new();
    }
}
