using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace RentUsedHomeProduct_Backend.Models
{
    public class Rental
    {
        [Key]
        [Column("rental_id")]
        public int RentalId { get; set; }

        [Column("product_id")]
        public int ProductId { get; set; }

        [Column("owner_id")]
        public int OwnerId { get; set; }

        [Column("renter_id")]
        public int RenterId { get; set; }

        [Column("start_date")]
        public DateTime StartDate { get; set; }

        [Column("end_date")]
        public DateTime EndDate { get; set; }

        [Column("product_review")]
        public string? ProductReview { get; set; }

        [Column("renter_review")]
        public string? RenterReview { get; set; }

        [Column("owner_review")]
        public string? OwnerReview { get; set; }

        [Column("product_rating")]
        public double? ProductRating { get; set; }

        [Column("owner_rating")]
        public double? OwnerRating { get; set; }

        [Column("renter_rating")]
        public double? RenterRating { get; set; }

        [Column("total_amount")]
        public decimal TotalAmount { get; set; }

        [Column("status")]
        public string Status { get; set; } = "Pending";

        [Column("delivery_option")]
        public string DeliveryOption { get; set; } = "SelfPickup";

        [Column("delivery_fee")]
        public decimal DeliveryFee { get; set; } = 0;

        [Column("recurring_id")]
        public int? RecurringId { get; set; }

        [Column("is_fallback_match")]
        public bool IsFallbackMatch { get; set; } = false;

        [Column("fallback_reason")]
        public string? FallbackReason { get; set; }

        [Column("occurrence_number")]
        public int? OccurrenceNumber { get; set; }

        // Navigation Properties
        [ForeignKey("ProductId")]
        public Product? Product { get; set; }

        [ForeignKey("OwnerId")]
        public User? Owner { get; set; }

        [ForeignKey("RenterId")]
        public User? Renter { get; set; }

        public Delivery? Delivery { get; set; }
    }
}