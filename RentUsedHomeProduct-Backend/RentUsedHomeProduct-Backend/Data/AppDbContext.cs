
using Microsoft.EntityFrameworkCore;
using RentUsedHomeProduct_Backend.Models;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<User> Users { get; set; }
    public DbSet<Product> Products { get; set; }
    public DbSet<Category> Categories { get; set; }
    public DbSet<Rental> Rentals { get; set; }
    public DbSet<CategoryAttribute> CategoryAttributes { get; set; }
    public DbSet<ProductAttributeValue> Product_Attribute_Values { get; set; }
    public DbSet<ProductImage> ProductImages { get; set; }
    public DbSet<Wishlist> Wishlists { get; set; }
    public DbSet<Notification> Notifications { get; set; }
    public DbSet<Delivery> Deliveries { get; set; }
    public DbSet<DeliveryRequest> DeliveryRequests { get; set; }
    public DbSet<RecurringBooking> RecurringBookings { get; set; }
    public DbSet<RecurringBookingItem> RecurringBookingItems { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Delivery <-> Rental (1-to-1)
        modelBuilder.Entity<Delivery>()
            .HasOne(d => d.Rental)
            .WithOne(r => r.Delivery)
            .HasForeignKey<Delivery>(d => d.RentalId)
            .OnDelete(DeleteBehavior.Cascade);

        // Delivery <-> Courier (User)
        modelBuilder.Entity<Delivery>()
            .HasOne(d => d.Courier)
            .WithMany()
            .HasForeignKey(d => d.CourierId)
            .OnDelete(DeleteBehavior.Restrict);

        // Product <-> Category (Main Category)
        modelBuilder.Entity<Product>()
            .HasOne(p => p.Category)
            .WithMany(c => c.Products)
            .HasForeignKey(p => p.CategoryId)
            .OnDelete(DeleteBehavior.Restrict);

        // Product <-> SubCategory
        modelBuilder.Entity<Product>()
            .HasOne(p => p.SubCategory)
            .WithMany()
            .HasForeignKey(p => p.SubCategoryId)
            .OnDelete(DeleteBehavior.Restrict);

        // Category hierarchy (Parent <-> Children)
        modelBuilder.Entity<Category>()
            .HasOne(c => c.ParentCategory)
            .WithMany(c => c.SubCategories)
            .HasForeignKey(c => c.ParentId)
            .OnDelete(DeleteBehavior.Restrict);

        // Wishlist (supports keyword/category alerts AND optional product alerts)
        modelBuilder.Entity<Wishlist>()
            .HasIndex(w => new { w.UserId, w.ProductId })
            .HasFilter("[product_id] IS NOT NULL")
            .IsUnique();

        modelBuilder.Entity<Wishlist>()
            .HasIndex(w => new { w.UserId, w.SearchKeyword })
            .HasFilter("[search_keyword] IS NOT NULL")
            .IsUnique();

        modelBuilder.Entity<Wishlist>()
            .HasOne(w => w.User)
            .WithMany()
            .HasForeignKey(w => w.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Wishlist>()
            .HasOne(w => w.Product)
            .WithMany()
            .HasForeignKey(w => w.ProductId)
            .IsRequired(false)
            .OnDelete(DeleteBehavior.Restrict);

        // Notification
        modelBuilder.Entity<Notification>()
            .HasOne(n => n.User)
            .WithMany()
            .HasForeignKey(n => n.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Notification>()
            .HasOne(n => n.Product)
            .WithMany()
            .HasForeignKey(n => n.ProductId)
            .OnDelete(DeleteBehavior.SetNull);

        // RecurringBooking
        modelBuilder.Entity<RecurringBooking>()
            .HasOne(rb => rb.Renter)
            .WithMany()
            .HasForeignKey(rb => rb.RenterId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<RecurringBooking>()
            .HasOne(rb => rb.OriginalProduct)
            .WithMany()
            .HasForeignKey(rb => rb.OriginalProductId)
            .OnDelete(DeleteBehavior.Restrict);

        // RecurringBookingItem (1 Recurring Schedule -> Many Function Items)
        modelBuilder.Entity<RecurringBookingItem>()
            .HasOne(rbi => rbi.RecurringBooking)
            .WithMany(rb => rb.Items)
            .HasForeignKey(rbi => rbi.RecurringId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<RecurringBookingItem>()
            .HasOne(rbi => rbi.Product)
            .WithMany()
            .HasForeignKey(rbi => rbi.ProductId)
            .OnDelete(DeleteBehavior.Restrict);

        // DeliveryRequest (1 Delivery -> Many targeted Couriers)
        modelBuilder.Entity<DeliveryRequest>()
            .HasIndex(dr => new { dr.DeliveryId, dr.CourierId })
            .IsUnique();

        modelBuilder.Entity<DeliveryRequest>()
            .HasOne(dr => dr.Delivery)
            .WithMany()
            .HasForeignKey(dr => dr.DeliveryId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<DeliveryRequest>()
            .HasOne(dr => dr.Courier)
            .WithMany()
            .HasForeignKey(dr => dr.CourierId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}