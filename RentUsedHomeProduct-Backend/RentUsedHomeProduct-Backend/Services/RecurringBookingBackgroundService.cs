using Microsoft.EntityFrameworkCore;

namespace RentUsedHomeProduct_Backend.Services
{
    /// <summary>
    /// Background scheduler that automatically checks active recurring schedules
    /// (e.g., every Friday) and dispatches booking requests 2 days in advance —
    /// falling back to a top-rated similar item from another owner if unavailable!
    /// </summary>
    public class RecurringBookingBackgroundService : BackgroundService
    {
        private readonly IServiceScopeFactory _scopeFactory;

        public RecurringBookingBackgroundService(IServiceScopeFactory scopeFactory)
        {
            _scopeFactory = scopeFactory;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            // Brief startup delay so HTTP pipeline initializes cleanly first
            await Task.Delay(TimeSpan.FromSeconds(15), stoppingToken);

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    using var scope = _scopeFactory.CreateScope();
                    var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();

                    // Auto-book any active recurring occurrence due within the next 2 days
                    var horizon = DateTime.Today.AddDays(2);
                    var dueSchedules = await context.RecurringBookings
                        .Where(rb =>
                            rb.Status == "Active" &&
                            rb.CompletedOccurrences < rb.TotalOccurrences &&
                            rb.NextOccurrenceDate.Date <= horizon)
                        .ToListAsync(stoppingToken);

                    foreach (var schedule in dueSchedules)
                    {
                        var result = await RecurringBookingProcessor.ProcessOccurrenceAsync(context, schedule);
                        Console.WriteLine($"[RecurringScheduler] Schedule #{schedule.RecurringId}: {result.Message}");
                    }
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[RecurringScheduler] Error: {ex.Message}");
                }

                await Task.Delay(TimeSpan.FromMinutes(5), stoppingToken);
            }
        }
    }
}
