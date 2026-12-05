namespace RentUsedHomeProduct_Backend.DTOs
{
    public class CreateRecurringBookingDto
    {
        public int RenterId { get; set; }
        public int ProductId { get; set; }
        // Optional multi-item function bundle: list of product IDs needed together for the recurring event/function
        public List<int>? ProductIds { get; set; }
        public string? BundleName { get; set; }
        // When true: if even 1 item is unavailable from the original owner, switch ALL function items to another SINGLE owner who has all items available!
        public bool PreferSameOwnerBundle { get; set; } = true;
        // 0 = Sunday, 1 = Monday, ..., 5 = Friday, 6 = Saturday
        public int DayOfWeek { get; set; } = 5;
        public string Frequency { get; set; } = "Weekly"; // SameDay, Daily, Weekly, BiWeekly, Monthly
        public int DurationDays { get; set; } = 1;
        public int TotalOccurrences { get; set; } = 4;
        public DateTime? FirstOccurrenceDate { get; set; }
        public string DeliveryOption { get; set; } = "SelfPickup";
        public string? DeliveryAddress { get; set; }
        public decimal? DeliveryFee { get; set; }
        public bool AutoFallbackEnabled { get; set; } = true;
        public bool ProcessFirstImmediately { get; set; } = true;
    }

    public class UpdateRecurringStatusDto
    {
        public string Status { get; set; } = "Active"; // Active, Paused, Cancelled
        public bool? CancelUpcomingPending { get; set; } = true;
    }

    public class UpdateRecurringFrequencyDto
    {
        public string Frequency { get; set; } = "Weekly"; // SameDay, Daily, Weekly, Monthly
        public int? DayOfWeek { get; set; }
        public DateTime? NextOccurrenceDate { get; set; }
    }

    public class CancelRecurringDto
    {
        public bool CancelUpcomingPending { get; set; } = true;
        public string? Reason { get; set; }
    }
}
