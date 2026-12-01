namespace RentUsedHomeProduct_Backend.DTOs
{
    public class ToggleWishlistDto
    {
        public int UserId { get; set; }
        public int? ProductId { get; set; }
        public string? SearchKeyword { get; set; }
        public int? CategoryId { get; set; }
        public DateTime? DesiredStartDate { get; set; }
        public DateTime? DesiredEndDate { get; set; }
        public string? City { get; set; }
        public bool? NotifyOnAvailable { get; set; } = true;
    }

    public class AddKeywordWishlistDto
    {
        public int UserId { get; set; }
        public string SearchKeyword { get; set; } = string.Empty;
        public int? CategoryId { get; set; }
        public DateTime? DesiredStartDate { get; set; }
        public DateTime? DesiredEndDate { get; set; }
        public string? City { get; set; }
        public bool? NotifyOnAvailable { get; set; } = true;
    }
}
