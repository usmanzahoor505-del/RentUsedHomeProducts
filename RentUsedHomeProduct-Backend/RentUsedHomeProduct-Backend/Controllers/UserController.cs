using Microsoft.AspNetCore.Mvc;

using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;

using RentUsedHomeProduct_Backend.Models;

using  RentUsedHomeProduct_Backend.Data;
using RentUsedHomeProduct_Backend.DTOs;


namespace RentUsedHomeProduct_Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class UsersController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IConfiguration _configuration;
        private readonly IWebHostEnvironment _env;

        public UsersController(AppDbContext context, IConfiguration configuration, IWebHostEnvironment env)
        {
            _context = context;
            _configuration = configuration;
            _env = env;
        }

        // =====================
        // REGISTER
        // POST: api/users/register
        // =====================
        [HttpPost("register")]
        public async Task<IActionResult> Register(RegisterDto dto)
        {
            try
            {
                // Check karo email already exist toh nahi karti
                if (await _context.Users.AnyAsync(u => u.Email == dto.Email))
                    return BadRequest(new { message = "Email already exists!" });

                // Check karo CNIC already exist toh nahi karti
                if (!string.IsNullOrEmpty(dto.CNIC) && await _context.Users.AnyAsync(u => u.CNIC == dto.CNIC))
                    return BadRequest(new { message = "CNIC already exists!" });

                // Password hash karo (BCrypt)
                string hashedPassword = BCrypt.Net.BCrypt.HashPassword(dto.Password);

                var user = new User
                {
                    Username = dto.Username,
                    Email = dto.Email,
                    Password = hashedPassword,
                    City = dto.City,
                    PhoneNo = dto.PhoneNo,
                    CNIC = dto.CNIC,
                    Role = string.IsNullOrWhiteSpace(dto.Role) ? "Customer" : dto.Role,
                    VehicleType = dto.VehicleType,
                    VehiclePlate = dto.VehiclePlate,
                    IsOnline = (dto.Role == "Courier"),
                    AvgOwnerRating = 0,
                    AvgRenterRating = 0
                };

                _context.Users.Add(user);
                await _context.SaveChangesAsync();

                string token = GenerateJwtToken(user);

                return Ok(new { 
                    message = "User registered successfully!", 
                    token = token,
                    userId = user.UserId,
                    username = user.Username,
                    email = user.Email,
                    city = user.City,
                    phone = user.PhoneNo,
                    cnic = user.CNIC,
                    role = user.Role,
                    vehicleType = user.VehicleType,
                    vehiclePlate = user.VehiclePlate,
                    isOnline = user.IsOnline,
                    profileImageUrl = user.ProfileImageUrl
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Registration Error", detail = ex.Message, inner = ex.InnerException?.Message });
            }
        }

        // =====================
        // LOGIN
        // POST: api/users/login
        // =====================
        [HttpPost("login")]
        public async Task<IActionResult> Login(LoginDtos dto)
        {
            try
            {
                Console.WriteLine($"Login attempt for: {dto.Email}");

                // User dhundo (Email ya Username dono se, case-insensitive aur Trimmed)
                string searchEmail = dto.Email?.Trim().ToLower() ?? "";
                var user = await _context.Users.FirstOrDefaultAsync(u => 
                    u.Email.ToLower() == searchEmail || 
                    u.Username.ToLower() == searchEmail);

                if (user == null)
                {
                    Console.WriteLine($"User not found: {searchEmail}");
                    return Unauthorized(new { 
                        message = "Invalid email or password!",
                        debugInfo = $"Tried to find user with Email or Username: {searchEmail}" 
                    });
                }

                // Password verify karo
                bool isPasswordValid = BCrypt.Net.BCrypt.Verify(dto.Password, user.Password);
                if (!isPasswordValid)
                {
                    Console.WriteLine($"Password verification failed for: {searchEmail}");
                    return Unauthorized(new { 
                        message = "Invalid email or password!",
                        debugInfo = "User found but password verification failed."
                    });
                }

                // JWT Token banao
                Console.WriteLine("Generating JWT Token...");
                string token = GenerateJwtToken(user);
                Console.WriteLine("Login successful! (V2)");

                return Ok(new
                {
                    message = "Login successful! (V2)",
                    token = token,
                    userId = user.UserId,
                    username = user.Username,
                    email = user.Email,
                    city = user.City,
                    phone = user.PhoneNo,
                    cnic = user.CNIC,
                    role = user.Role ?? "Customer",
                    vehicleType = user.VehicleType,
                    vehiclePlate = user.VehiclePlate,
                    isOnline = user.IsOnline,
                    profileImageUrl = user.ProfileImageUrl
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"LOGIN CRASH: {ex.Message}");
                return StatusCode(500, new { 
                    message = "Login Exception (V2)", 
                    error = ex.Message, 
                    stackTrace = ex.StackTrace, 
                    inner = ex.InnerException?.Message 
                });
            }
        }

        // =====================
        // GET USER PROFILE & REVIEWS
        // GET: api/users/profile/1
        // =====================
        [HttpGet("profile/{id}")]
        public async Task<IActionResult> GetProfile(int id)
        {
            var user = await _context.Users
                .Where(u => u.UserId == id)
                .Select(u => new
                {
                    u.UserId,
                    u.Username,
                    u.Email,
                    u.City,
                    u.PhoneNo,
                    u.CNIC,
                    u.Role,
                    u.VehicleType,
                    u.VehiclePlate,
                    u.ProfileImageUrl,
                    u.AvgOwnerRating,
                    u.AvgRenterRating,
                    // Reviews as Owner (feedback for their products)
                    ReviewsAsOwner = _context.Rentals
                        .Where(r => r.OwnerId == id && r.Status == "Completed" && r.ProductRating > 0)
                        .Select(r => new {
                            r.RentalId,
                            r.ProductRating,
                            r.ProductReview,
                            RenterName = r.Renter.Username,
                            Date = r.EndDate
                        }).ToList(),
                    // Reviews as Renter (feedback for them as a customer)
                    ReviewsAsRenter = _context.Rentals
                        .Where(r => r.RenterId == id && r.Status == "Completed" && r.RenterRating > 0)
                        .Select(r => new {
                            r.RentalId,
                            r.RenterRating,
                            r.RenterReview,
                            OwnerName = r.Owner.Username,
                            Date = r.EndDate
                        }).ToList()
                })
                .FirstOrDefaultAsync();

            if (user == null)
                return NotFound("User not found!");

            return Ok(user);
        }

        // =====================
        // UPDATE COURIER STATUS (Online/Offline)
        // PUT: api/users/{id}/courier-status
        // =====================
        [HttpPut("{id}/courier-status")]
        public async Task<IActionResult> UpdateCourierStatus(int id, [FromBody] CourierStatusDto dto)
        {
            var user = await _context.Users.FindAsync(id);
            if (user == null) return NotFound(new { message = "User not found!" });

            user.IsOnline = dto.IsOnline;
            if (dto.Latitude.HasValue && dto.Longitude.HasValue)
            {
                user.CurrentLatitude = dto.Latitude.Value;
                user.CurrentLongitude = dto.Longitude.Value;
                user.LastLocationUpdated = DateTime.UtcNow;
            }
            await _context.SaveChangesAsync();
            return Ok(new { message = "Courier status updated", isOnline = user.IsOnline });
        }

        // =====================
        // UPDATE COURIER GPS LOCATION
        // PUT: api/users/{id}/location
        // =====================
        [HttpPut("{id}/location")]
        public async Task<IActionResult> UpdateCourierLocation(int id, [FromBody] UpdateCourierLocationDto dto)
        {
            var user = await _context.Users.FindAsync(id);
            if (user == null) return NotFound(new { message = "User not found!" });

            user.CurrentLatitude = dto.Latitude;
            user.CurrentLongitude = dto.Longitude;
            user.LastLocationUpdated = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return Ok(new { message = "Courier location updated successfully" });
        }

        // =====================
        // UPDATE COURIER PROFILE & VEHICLE INFO
        // PUT: api/users/{id}/courier-info
        // =====================
        [HttpPut("{id}/courier-info")]
        public async Task<IActionResult> UpdateCourierInfo(int id, [FromBody] UpdateCourierInfoDto dto)
        {
            var user = await _context.Users.FindAsync(id);
            if (user == null) return NotFound(new { message = "User not found!" });

            if (!string.IsNullOrWhiteSpace(dto.Username)) user.Username = dto.Username.Trim();
            if (!string.IsNullOrWhiteSpace(dto.PhoneNo)) user.PhoneNo = dto.PhoneNo.Trim();
            if (!string.IsNullOrWhiteSpace(dto.City)) user.City = dto.City.Trim();
            if (!string.IsNullOrWhiteSpace(dto.CNIC)) user.CNIC = dto.CNIC.Trim();
            if (!string.IsNullOrWhiteSpace(dto.VehicleType)) user.VehicleType = dto.VehicleType.Trim();
            if (!string.IsNullOrWhiteSpace(dto.VehiclePlate)) user.VehiclePlate = dto.VehiclePlate.Trim().ToUpper();

            user.Role = "Courier";
            user.IsOnline = true;

            if (dto.Latitude.HasValue && dto.Longitude.HasValue)
            {
                user.CurrentLatitude = dto.Latitude.Value;
                user.CurrentLongitude = dto.Longitude.Value;
                user.LastLocationUpdated = DateTime.UtcNow;
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Courier profile and vehicle info updated successfully!",
                userId = user.UserId,
                username = user.Username,
                email = user.Email,
                city = user.City,
                phone = user.PhoneNo,
                cnic = user.CNIC,
                role = user.Role,
                vehicleType = user.VehicleType,
                vehiclePlate = user.VehiclePlate,
                isOnline = user.IsOnline,
                currentLatitude = user.CurrentLatitude,
                currentLongitude = user.CurrentLongitude,
                profileImageUrl = user.ProfileImageUrl
            });
        }

        // =====================
        // UPDATE USER PROFILE
        // PUT: api/users/profile/1
        // =====================
        [HttpPut("profile/{id}")]
        public async Task<IActionResult> UpdateProfile(int id, [FromBody] UpdateProfileDto dto)
        {
            var user = await _context.Users.FindAsync(id);
            if (user == null)
                return NotFound(new { message = "User not found!" });

            if (!string.IsNullOrWhiteSpace(dto.Username))
                user.Username = dto.Username.Trim();
            if (!string.IsNullOrWhiteSpace(dto.PhoneNo))
                user.PhoneNo = dto.PhoneNo.Trim();
            if (!string.IsNullOrWhiteSpace(dto.City))
                user.City = dto.City.Trim();
            if (dto.CNIC != null)
                user.CNIC = string.IsNullOrWhiteSpace(dto.CNIC) ? null : dto.CNIC.Trim();

            if (string.Equals(user.Role, "Courier", StringComparison.OrdinalIgnoreCase))
            {
                if (!string.IsNullOrWhiteSpace(dto.VehicleType))
                    user.VehicleType = dto.VehicleType.Trim();
                if (dto.VehiclePlate != null)
                    user.VehiclePlate = dto.VehiclePlate.Trim().ToUpper();
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Profile updated successfully!",
                userId = user.UserId,
                username = user.Username,
                email = user.Email,
                city = user.City,
                phoneNo = user.PhoneNo,
                cnic = user.CNIC,
                role = user.Role,
                vehicleType = user.VehicleType,
                vehiclePlate = user.VehiclePlate,
                profileImageUrl = user.ProfileImageUrl
            });
        }

        // =====================
        // UPLOAD PROFILE PICTURE (BASE64)
        // POST: api/users/upload-avatar-base64/1
        // =====================
        [HttpPost("upload-avatar-base64/{id}")]
        [DisableRequestSizeLimit]
        public async Task<IActionResult> UploadAvatarBase64(int id, [FromBody] UploadAvatarBase64Dto dto)
        {
            var user = await _context.Users.FindAsync(id);
            if (user == null)
                return NotFound(new { message = "User not found!" });

            if (string.IsNullOrWhiteSpace(dto?.ImageBase64))
                return BadRequest(new { message = "No image data provided!" });

            string extension = ".jpg";
            string base64Data = dto.ImageBase64.Trim();

            if (base64Data.Contains(","))
            {
                var parts = base64Data.Split(',', 2);
                var header = parts[0].ToLower();
                base64Data = parts[1];

                if (header.Contains("image/png")) extension = ".png";
                else if (header.Contains("image/webp")) extension = ".webp";
            }

            byte[] imageBytes;
            try
            {
                imageBytes = Convert.FromBase64String(base64Data);
            }
            catch
            {
                return BadRequest(new { message = "Invalid base64 image format!" });
            }

            if (imageBytes.Length == 0)
                return BadRequest(new { message = "Image file is empty!" });

            return await SaveUserAvatarAsync(user, imageBytes, extension);
        }

        // =====================
        // UPLOAD PROFILE PICTURE (MULTIPART FORM)
        // POST: api/users/upload-avatar/1
        // =====================
        [HttpPost("upload-avatar/{id}")]
        [DisableRequestSizeLimit]
        public async Task<IActionResult> UploadAvatarForm(int id, IFormFile? avatar = null)
        {
            var user = await _context.Users.FindAsync(id);
            if (user == null)
                return NotFound(new { message = "User not found!" });

            var file = avatar ?? Request.Form.Files.FirstOrDefault();
            if (file == null || file.Length == 0)
                return BadRequest(new { message = "No avatar image uploaded!" });

            var extension = Path.GetExtension(file.FileName)?.ToLower();
            if (extension != ".jpg" && extension != ".jpeg" && extension != ".png" && extension != ".webp")
            {
                extension = ".jpg";
            }

            using var ms = new MemoryStream();
            await file.CopyToAsync(ms);
            return await SaveUserAvatarAsync(user, ms.ToArray(), extension);
        }

        private async Task<IActionResult> SaveUserAvatarAsync(User user, byte[] imageBytes, string extension)
        {
            var webRoot = !string.IsNullOrEmpty(_env.WebRootPath)
                ? _env.WebRootPath
                : Path.Combine(_env.ContentRootPath, "wwwroot");

            var avatarFolder = Path.Combine(webRoot, "uploads", "avatars");
            if (!Directory.Exists(avatarFolder))
            {
                Directory.CreateDirectory(avatarFolder);
            }

            // Delete old uploaded avatar file if present
            if (!string.IsNullOrWhiteSpace(user.ProfileImageUrl) &&
                user.ProfileImageUrl.StartsWith("/uploads/avatars/", StringComparison.OrdinalIgnoreCase))
            {
                var oldPath = Path.Combine(webRoot, user.ProfileImageUrl.TrimStart('/'));
                if (System.IO.File.Exists(oldPath))
                {
                    try { System.IO.File.Delete(oldPath); } catch { }
                }
            }

            var fileName = $"user_{user.UserId}_{Guid.NewGuid():N}{extension}";
            var filePath = Path.Combine(avatarFolder, fileName);
            await System.IO.File.WriteAllBytesAsync(filePath, imageBytes);

            user.ProfileImageUrl = $"/uploads/avatars/{fileName}";
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Profile picture updated successfully!",
                profileImageUrl = user.ProfileImageUrl
            });
        }

        // =====================
        // JWT Token Generate
        // =====================
        private string GenerateJwtToken(User user)
        {
            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, user.UserId.ToString()),
                new Claim(ClaimTypes.Name, user.Username),
                new Claim(ClaimTypes.Email, user.Email)
            };

            var key = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(_configuration["JwtSettings:Key"]));

            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var token = new JwtSecurityToken(
                issuer: _configuration["JwtSettings:Issuer"],
                audience: _configuration["JwtSettings:Audience"],
                claims: claims,
                expires: DateTime.Now.AddDays(
                    double.Parse(_configuration["JwtSettings:ExpiryDays"])),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }
    }
}


namespace RentUsedHomeProduct_Backend.Data
{
    public class ApplicationDbContext : DbContext
    {
        public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
            : base(options)
        {
        }

        // Add DbSet<T> properties here, e.g.
        // public DbSet<User> Users { get; set; }
    }
}
