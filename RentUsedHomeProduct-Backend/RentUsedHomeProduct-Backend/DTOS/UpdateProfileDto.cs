namespace RentUsedHomeProduct_Backend.DTOs
{
    public class UpdateProfileDto
    {
        public string? Username { get; set; }
        public string? PhoneNo { get; set; }
        public string? City { get; set; }
        public string? CNIC { get; set; }
        public string? VehicleType { get; set; }
        public string? VehiclePlate { get; set; }
    }

    public class UploadAvatarBase64Dto
    {
        public string? ImageBase64 { get; set; }
    }
}
