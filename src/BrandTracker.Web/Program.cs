using BrandTracker.Web.Components;
using BrandTracker.Infrastructure.Persistence;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddRazorComponents();
var database = builder.Configuration.GetConnectionString("BrandTracker");
if (database is not null)
{
    builder.Services.AddDbContext<BrandTrackerDbContext>(options => options.UseNpgsql(database));
    builder.Services.AddDataProtection().SetApplicationName("BrandTracker")
        .PersistKeysToDbContext<BrandTrackerDbContext>();
}
// Behind ALB, cookies must remain Secure although TLS terminates at the load balancer.
if (builder.Configuration.GetValue<bool>("Hosting:BehindHttpsProxy"))
    builder.Services.AddAntiforgery(options => options.Cookie.SecurePolicy = CookieSecurePolicy.Always);
builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 2 * 1024 * 1024);
var app = builder.Build();
app.UseStaticFiles();
app.UseAntiforgery();
app.MapGet("/api/v1/status", () => Results.Ok(new
{
    service = "BrandTracker",
    stage = "foundation",
    message = "Website synthetic preview; chưa nối luồng crawl, lưu dữ liệu và phân tích nghiệp vụ."
}));
app.MapGet("/health/live", () => Results.Ok(new { status = "alive" }));
// ALB probes this serving endpoint; domain readiness remains separately unavailable until MVP is wired.
app.MapGet("/health/serving", async (CancellationToken cancellationToken) =>
{
    if (database is not null)
    {
        try
        {
            await using var connection = new NpgsqlConnection(database);
            await connection.OpenAsync(cancellationToken);
            await using var check = new NpgsqlCommand("SELECT count(*) FROM \"DataProtectionKeys\"", connection) { CommandTimeout = 3 };
            await check.ExecuteScalarAsync(cancellationToken);
        }
        catch (Exception error) when (error is NpgsqlException or TimeoutException)
        {
            return Results.Json(new { status = "not_serving", reason = "Database or key store unavailable; apply migrations first." }, statusCode: 503);
        }
    }
    return Results.Ok(new { status = "serving", mode = "synthetic-preview" });
});
app.MapGet("/health/ready", () => Results.Json(
    new { status = "not_ready", reason = "MVP persistence and processing are not implemented." },
    statusCode: StatusCodes.Status503ServiceUnavailable));

app.MapRazorComponents<App>();
app.Run();
