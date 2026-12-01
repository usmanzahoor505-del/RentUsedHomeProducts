using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace RentUsedHomeProduct_Backend.Models
{
    [Table("Delivery_Requests")]
    public class DeliveryRequest
    {
        [Key]
        [Column("request_id")]
        public int RequestId { get; set; }

        [Column("delivery_id")]
        public int DeliveryId { get; set; }

        [Column("courier_id")]
        public int CourierId { get; set; }

        // "Pending", "Accepted", "Declined"
        [Column("status")]
        public string Status { get; set; } = "Pending";

        [Column("created_at")]
        public DateTime CreatedAt { get; set; } = DateTime.Now;

        [Column("responded_at")]
        public DateTime? RespondedAt { get; set; }

        // Navigations
        [ForeignKey("DeliveryId")]
        public Delivery? Delivery { get; set; }

        [ForeignKey("CourierId")]
        public User? Courier { get; set; }
    }
}
