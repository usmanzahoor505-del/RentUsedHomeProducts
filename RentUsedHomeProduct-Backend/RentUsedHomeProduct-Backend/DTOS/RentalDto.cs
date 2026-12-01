namespace RentUsedHomeProduct_Backend.DTOs
{
    public class RentalDto
    {

        public int ProductId { get; set; }
        public int OwnerId { get; set; }
        public int RenterId { get; set; }
        public DateTime StartDate { get; set; }
        public DateTime EndDate { get; set; }
        public string? DeliveryOption { get; set; } = "SelfPickup";
        public string? DeliveryAddress { get; set; }
        public double? DeliveryLat { get; set; }
        public double? DeliveryLng { get; set; }
        public decimal? DeliveryFee { get; set; }
        public List<int>? RequestedCourierIds { get; set; }
        // Ride-booking style remote booking (e.g. user in Lahore booking for family in Rawalpindi)
        public string? PickupAddress { get; set; }
        public double? PickupLat { get; set; }
        public double? PickupLng { get; set; }
        public string? RecipientName { get; set; }
        public string? RecipientPhone { get; set; }
        public bool BookedForOther { get; set; } = false;
    }
}
