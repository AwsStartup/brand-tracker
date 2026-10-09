using BrandTracker.Web.Components;
using BrandTracker.Infrastructure.Persistence;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using BrandTracker.Web;
using BrandTracker.Application;
using Microsoft.AspNetCore.HttpOverrides;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddRazorComponents();
var access = new OperatorAccess(builder.Configuration);
OperatorAccess.Register(builder, access);
var database = builder.Configuration.GetConnectionString("BrandTracker");
if (access.Enabled && string.IsNullOrWhiteSpace(database)) throw new InvalidOperationException("Reddit collection requires ConnectionStrings__BrandTracker.");
if (access.Enabled)
{
    builder.Services.AddSingleton(NpgsqlDataSource.Create(database!));
    builder.Services.AddSingleton<IRedditCollectionStore, RedditCollectionStore>();
}
if (database is not null)
{
    builder.Services.AddDbContext<BrandTrackerDbContext>(options => options.UseNpgsql(database));
    builder.Services.AddDataProtection().SetApplicationName("BrandTracker")
        .PersistKeysToDbContext<BrandTrackerDbContext>();
}
// Behind ALB, cookies must remain Secure although TLS terminates at the load balancer.
if (builder.Configuration.GetValue<bool>("Hosting:BehindHttpsProxy"))
{
    var cidr = builder.Configuration["Hosting:TrustedProxyCidr"]
        ?? throw new InvalidOperationException("BehindHttpsProxy requires Hosting__TrustedProxyCidr for the ALB subnet/VPC network.");
    var network = System.Net.IPNetwork.Parse(cidr);
    builder.Services.Configure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedProto;
        options.KnownIPNetworks.Clear(); options.KnownProxies.Clear();
        options.KnownIPNetworks.Add(network);
        options.ForwardLimit = 1;
    });
    builder.Services.AddAntiforgery(options => options.Cookie.SecurePolicy = CookieSecurePolicy.Always);
}
builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 2 * 1024 * 1024);
var app = builder.Build();
app.UseForwardedHeaders();
app.UseStaticFiles();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.UseAntiforgery();
app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/reddit") || context.Request.Path.StartsWithSegments("/operator") || context.Request.Path.StartsWithSegments("/api/reddit"))
    {
        context.Response.Headers.CacheControl = "no-store";
        context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    }
    try { await next(context); }
    catch (Microsoft.AspNetCore.Antiforgery.AntiforgeryValidationException) { context.Response.StatusCode = 400; }
});
OperatorAccess.Map(app, access);
app.MapGet("/api/v1/status", () => Results.Ok(new
{
    service = "BrandTracker",
    stage = "foundation",
    message = "Dashboard synthetic; thu thập URL Reddit và PostgreSQL qua operator khi được bật. Chưa có classifier.",
    redditCollectionEnabled = access.Enabled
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
            var sql = access.Enabled ? "SELECT EXISTS(SELECT 1 FROM \"DataProtectionKeys\"), EXISTS(SELECT 1 FROM reddit_runs), EXISTS(SELECT 1 FROM reddit_documents)"
                : "SELECT EXISTS(SELECT 1 FROM \"DataProtectionKeys\")";
            await using var check = new NpgsqlCommand(sql, connection) { CommandTimeout = 3 };
            await check.ExecuteScalarAsync(cancellationToken);
        }
        catch (Exception error) when (error is NpgsqlException or TimeoutException)
        {
            return Results.Json(new { status = "not_serving", reason = "Database or key store unavailable; apply migrations first." }, statusCode: 503);
        }
    }
    return Results.Ok(new { status = "serving", mode = access.Enabled ? "operator-reddit-collection" : "synthetic-preview" });
});
app.MapGet("/health/ready", () => Results.Json(
    new { status = "not_ready", reason = "Classifier, product tenancy and full analytics pipeline are not implemented." },
    statusCode: StatusCodes.Status503ServiceUnavailable));

app.MapRazorComponents<App>();
app.Run();
