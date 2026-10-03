using Hangfire;
using Hangfire.SqlServer;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Infrastructure;

if (args.Contains("--healthcheck"))
{
    try { using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(3) }; Environment.Exit((await client.GetAsync("http://localhost:8080/health/ready")).IsSuccessStatusCode ? 0 : 1); }
    catch { Environment.Exit(1); }
    return;
}
var builder = WebApplication.CreateBuilder(args);
builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true).AddEnvironmentVariables();
builder.WebHost.ConfigureKestrel(k => k.Limits.MaxRequestBodySize = 6_000_000);
var cs = builder.Configuration.GetConnectionString("TopProblem");
if (string.IsNullOrWhiteSpace(cs))
{
    var settings = builder.Configuration.GetSection("Db");
    if (string.IsNullOrWhiteSpace(settings["Host"])) throw new InvalidOperationException("Configure ConnectionStrings__TopProblem or Db__Host/Database/Username/Password.");
    cs = new SqlConnectionStringBuilder { DataSource = settings["Host"], InitialCatalog = settings["Database"] ?? "TopProblem",
        UserID = settings["Username"], Password = settings["Password"], TrustServerCertificate = settings.GetValue<bool>("TrustServerCertificate") }.ConnectionString;
}
var redditOptions = builder.Configuration.GetSection("Reddit").Get<RedditOptions>() ?? new();
if (redditOptions.RetentionHours is < 1 or > 48) throw new InvalidOperationException("This MVP supports Reddit retention between 1 and 48 hours.");
if (redditOptions.Mode is not ("OAuth" or "PublicJson")) throw new InvalidOperationException("Reddit:Mode must be OAuth or PublicJson.");
var searchOptions = builder.Configuration.GetSection("Search").Get<SearchOptions>() ?? new();
var sourceOptions = builder.Configuration.GetSection("Sources").Get<ConversationSourceOptions>() ?? new();
if (sourceOptions.RetentionHours is < 1 or > 48 || sourceOptions.RequestsPerMinute is < 1 or > 30)
    throw new InvalidOperationException("Sources retention must be 1–48 hours; request rate 1–30 per minute.");
var apiKey = builder.Configuration["Security:ApiKey"];
if (!builder.Environment.IsDevelopment() && string.IsNullOrWhiteSpace(apiKey) && !args.Contains("--migrate"))
    throw new InvalidOperationException("Set Security__ApiKey outside local Development.");
builder.Services.AddSingleton(redditOptions);
builder.Services.AddSingleton(searchOptions);
builder.Services.AddSingleton(sourceOptions);
builder.Services.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(cs));
builder.Services.AddScoped<ContentStore>();
builder.Services.AddScoped<Queries>();
builder.Services.AddScoped<ThreadCollector>();
builder.Services.AddScoped<SourceCollector>();
builder.Services.AddScoped<CrawlBatch>();
builder.Services.AddSingleton<IRedditDelay, RedditDelay>();
SourceHttp CreateSourceHttp(IServiceProvider sp) => new(new HttpClient(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = true,
    AutomaticDecompression = System.Net.DecompressionMethods.All }) { Timeout = TimeSpan.FromSeconds(30), MaxResponseContentBufferSize = 8_000_000 },
    sp.GetRequiredService<IRedditDelay>(), sourceOptions.RequestsPerMinute);
builder.Services.AddSingleton<ArcticShiftClient>(sp => new(CreateSourceHttp(sp), sourceOptions));
builder.Services.AddSingleton<YouTubeClient>(sp => new(CreateSourceHttp(sp), sourceOptions));
builder.Services.AddSingleton<TopProblem.Core.IConversationSource>(sp => sp.GetRequiredService<ArcticShiftClient>());
builder.Services.AddSingleton<TopProblem.Core.IConversationSource>(sp => sp.GetRequiredService<YouTubeClient>());
builder.Services.AddSingleton<RedditClient>(sp => new RedditClient(new HttpClient(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false })
    { Timeout = TimeSpan.FromSeconds(30), MaxResponseContentBufferSize = 8_000_000 }, redditOptions, sp.GetRequiredService<IRedditDelay>(), sp.GetRequiredService<ILogger<RedditClient>>()));
builder.Services.AddSingleton<TopProblem.Core.IRedditClient>(sp => sp.GetRequiredService<RedditClient>());
builder.Services.AddSingleton<IRedditListingClient>(sp => sp.GetRequiredService<RedditClient>());
builder.Services.AddHangfire(config => config.UseSimpleAssemblyNameTypeSerializer().UseRecommendedSerializerSettings()
    .UseSqlServerStorage(cs, new SqlServerStorageOptions { PrepareSchemaIfNecessary = true, QueuePollInterval = TimeSpan.FromSeconds(2) }));
if (!args.Contains("--migrate")) builder.Services.AddHangfireServer(o => o.WorkerCount = 1);
builder.Services.AddProblemDetails();
var app = builder.Build();
if (builder.Configuration.GetValue<bool>("Database:AutoMigrate") || args.Contains("--migrate"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<ProblemDbContext>();
    await db.Database.MigrateAsync();
    if (searchOptions.FullTextEnabled)
        await db.Database.ExecuteSqlRawAsync("""
            IF FULLTEXTSERVICEPROPERTY('IsFullTextInstalled') <> 1 OR FULLTEXTSERVICEPROPERTY('IsFullTextInstalled') IS NULL
                THROW 51000, 'Full-Text Search is not installed; disable Search:FullTextEnabled or install it.', 1;
            IF NOT EXISTS (SELECT 1 FROM sys.fulltext_catalogs WHERE name = 'TopProblemSearch') CREATE FULLTEXT CATALOG TopProblemSearch;
            IF NOT EXISTS (SELECT 1 FROM sys.fulltext_indexes WHERE object_id = OBJECT_ID('Contents'))
                CREATE FULLTEXT INDEX ON Contents(Title LANGUAGE 1033, Body LANGUAGE 1033) KEY INDEX PK_Contents ON TopProblemSearch WITH CHANGE_TRACKING AUTO;
            """);
}
if (args.Contains("--migrate")) return;
app.UseExceptionHandler(handler => handler.Run(async context =>
{
    var ex = context.Features.Get<IExceptionHandlerFeature>()?.Error;
    var status = ex is ArgumentException or System.Text.Json.JsonException or BadHttpRequestException ? 400 : ex is TopProblem.Core.SourceException ? 409 : 500;
    await Results.Problem(statusCode: status, title: status == 500 ? "Unexpected server error" : ex?.Message).ExecuteAsync(context);
}));
app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/api") && !string.IsNullOrEmpty(apiKey) && context.Request.Headers["X-Api-Key"] != apiKey)
    { context.Response.StatusCode = 401; return; }
    await next();
});
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapGet("/health/live", () => Results.Ok(new { status = "live" }));
app.MapGet("/health/ready", async (ProblemDbContext db, CancellationToken ct) =>
{
    try { await db.Contents.AsNoTracking().Take(1).Select(c => c.Id).ToListAsync(ct); return Results.Ok(new { status = "ready" }); }
    catch { return Results.StatusCode(503); }
});
app.MapGet("/api/status", () => new { redditEnabled = redditOptions.IsConfigured,
    redditMode = redditOptions.Mode, redditRequestsPerMinute = redditOptions.EffectiveRequestsPerMinute,
    searchEngine = searchOptions.FullTextEnabled ? "sql-full-text" : "sql-substring", analysisMode = "rule-signals-only",
    externalAiEnabled = false, retentionHours = redditOptions.RetentionHours,
    topicMode = TopProblem.Core.TopicClassifier.Version,
    sources = new[] { new { id = "reddit-archive", enabled = sourceOptions.ArcticShiftEnabled, label = "Reddit · Arctic Shift archive" },
        new { id = "youtube", enabled = sourceOptions.YouTubeEnabled, label = "YouTube · Public comments" },
        new { id = "reddit", enabled = redditOptions.IsConfigured, label = "Reddit · " + redditOptions.Mode } } });
app.MapTopProblemEndpoints();
app.Lifetime.ApplicationStarted.Register(() =>
{
    using var scope = app.Services.CreateScope();
    scope.ServiceProvider.GetRequiredService<IRecurringJobManager>().AddOrUpdate<MaintenanceJob>("content-lifecycle",
        j => j.RunAsync(CancellationToken.None), Cron.Minutely());
});
app.Run();
public partial class Program;
