using Hangfire;
using Hangfire.SqlServer;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using System.Net;
using TopProblem.Api;
using TopProblem.Infrastructure;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using System.Threading.RateLimiting;

if (args.Contains("--healthcheck"))
{
    try { using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(3) }; Environment.Exit((await client.GetAsync("http://localhost:8080/health/ready")).IsSuccessStatusCode ? 0 : 1); }
    catch { Environment.Exit(1); }
    return;
}
var builder = WebApplication.CreateBuilder(args);
if (builder.Configuration.GetValue("LocalSettings:Enabled", true))
    builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true);
builder.Configuration.AddEnvironmentVariables();
builder.WebHost.ConfigureKestrel(k => k.Limits.MaxRequestBodySize = 6_000_000);
var cs = builder.Configuration.GetConnectionString("BrandTracker") ?? builder.Configuration.GetConnectionString("TopProblem");
if (string.IsNullOrWhiteSpace(cs))
{
    var settings = builder.Configuration.GetSection("Db");
    if (string.IsNullOrWhiteSpace(settings["Host"])) throw new InvalidOperationException("Configure ConnectionStrings__BrandTracker (legacy: ConnectionStrings__TopProblem) or Db__Host/Database/Username/Password.");
    cs = new SqlConnectionStringBuilder { DataSource = settings["Host"], InitialCatalog = settings["Database"] ?? "BrandTracker",
        UserID = settings["Username"], Password = settings["Password"], TrustServerCertificate = settings.GetValue<bool>("TrustServerCertificate") }.ConnectionString;
}
var redditOptions = builder.Configuration.GetSection("Reddit").Get<RedditOptions>() ?? new();
if (redditOptions.RetentionHours is < 1 or > 48) throw new InvalidOperationException("This MVP supports Reddit retention between 1 and 48 hours.");
if (redditOptions.Mode is not ("OAuth" or "PublicJson")) throw new InvalidOperationException("Reddit:Mode must be OAuth or PublicJson.");
var searchOptions = builder.Configuration.GetSection("Search").Get<SearchOptions>() ?? new();
var intelligenceOptions = builder.Configuration.GetSection("Intelligence").Get<IntelligenceOptions>() ?? new();
intelligenceOptions.Validate();
var sourceOptions = builder.Configuration.GetSection("Sources").Get<ConversationSourceOptions>() ?? new();
if (sourceOptions.RetentionHours is < 1 or > 48 || sourceOptions.RequestsPerMinute is < 1 or > 30)
    throw new InvalidOperationException("Sources retention must be 1–48 hours; request rate 1–30 per minute.");
var apiKey = builder.Configuration["Security:ApiKey"];
var businessOptions=builder.Configuration.GetSection("Business").Get<BusinessOptions>()??new();
if(businessOptions.FreeSearchLimit is < 0 or > 1000)throw new InvalidOperationException("Business:FreeSearchLimit must be 0–1000.");
var vnpayOptions=builder.Configuration.GetSection("VnPay").Get<VnPayOptions>()??new();
if (!builder.Environment.IsDevelopment() && !businessOptions.Enabled && string.IsNullOrWhiteSpace(apiKey) && !args.Contains("--migrate"))
    throw new InvalidOperationException("Set Security__ApiKey outside local Development.");
builder.Services.AddSingleton(businessOptions);
builder.Services.AddSingleton(vnpayOptions);
var oauthOptions = builder.Configuration.GetSection("OAuth").Get<OAuthOptions>() ?? new();
builder.Services.AddSingleton(oauthOptions);
builder.Services.AddSingleton<OAuthTransport>();
builder.Services.AddScoped<OAuthGatewayConfiguration>();
builder.Services.AddScoped<AnalysisPipelineConfigService>();
builder.Services.AddScoped<FeatureCatalogPolicies>();
builder.Services.AddScoped<FeatureCatalogService>();
builder.Services.AddScoped<QuickInsightService>();
builder.Services.AddSingleton<AppEventBus>();
builder.Services.AddScoped<BillingGatewayConfiguration>();
builder.Services.AddScoped<BusinessService>(sp =>
{
    var (b, v) = sp.GetRequiredService<BillingGatewayConfiguration>().Resolve();
    return new BusinessService(sp.GetRequiredService<ProblemDbContext>(), b, v, sp.GetRequiredService<AppEventBus>());
});
builder.Services.AddScoped<VnPayService>(sp =>
{
    var (_, v) = sp.GetRequiredService<BillingGatewayConfiguration>().Resolve();
    return new VnPayService(sp.GetRequiredService<ProblemDbContext>(), v, sp.GetRequiredService<AppEventBus>());
});
builder.Services.AddScoped<AccountService>();
builder.Services.AddScoped<WorkspaceService>();
builder.Services.AddScoped<LegacyContentReviewService>();
builder.Services.AddScoped<EvidencePolicies>();
builder.Services.AddScoped<SystemConfigService>();
builder.Services.AddScoped<SiteSettingsService>();
builder.Services.AddScoped<QualityPolicyPreview>();
builder.Services.AddScoped<FeedbackReviewService>();
var emailOptions=builder.Configuration.GetSection("Email").Get<EmailOptions>()??new();
builder.Services.AddSingleton(emailOptions);
builder.Services.AddScoped<NotificationService>();builder.Services.AddScoped<NotificationPlanner>();builder.Services.AddScoped<EmailDispatcher>();
builder.Services.AddSingleton<IEmailTransport,SmtpEmailTransport>();
var researchCosts=builder.Configuration.GetSection("ResearchCosts").Get<ResearchCostOptions>()??new();researchCosts.Validate();
builder.Services.AddSingleton(researchCosts);builder.Services.AddScoped<ResearchFeedbackService>();
builder.Services.AddSingleton<TopProblem.Core.IProviderCallJournal,ProviderCallJournal>();
builder.Services.AddScoped<IRecoverySnapshotReader,RecoverySnapshotReader>();
builder.Services.AddScoped<ContentRecovery>();
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(o=>
{
    o.Cookie.Name="ProblemRadar.Session";o.Cookie.HttpOnly=true;o.Cookie.SameSite=SameSiteMode.Strict;
    o.Cookie.SecurePolicy=builder.Environment.IsDevelopment()?CookieSecurePolicy.SameAsRequest:CookieSecurePolicy.Always;
    o.ExpireTimeSpan=TimeSpan.FromHours(8);o.SlidingExpiration=false;
    o.Events.OnRedirectToLogin=c=>{c.Response.StatusCode=401;return Task.CompletedTask;};
    o.Events.OnRedirectToAccessDenied=c=>{c.Response.StatusCode=403;return Task.CompletedTask;};
});
builder.Services.AddAntiforgery(o=>{o.HeaderName="X-CSRF-Token";o.Cookie.SameSite=SameSiteMode.Strict;o.Cookie.HttpOnly=true;
    o.Cookie.SecurePolicy=builder.Environment.IsDevelopment()?CookieSecurePolicy.SameAsRequest:CookieSecurePolicy.Always;});
var proxyEnabled = builder.Configuration.GetValue("ForwardedHeaders:Enabled", false);
if (proxyEnabled)
{
    builder.Services.Configure<ForwardedHeadersOptions>(o =>
    {
        o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        o.ForwardLimit = Math.Clamp(builder.Configuration.GetValue("ForwardedHeaders:ForwardLimit", 2), 1, 5);
        o.KnownIPNetworks.Clear();
        o.KnownProxies.Clear();
        foreach (var cidr in (builder.Configuration["ForwardedHeaders:KnownNetworks"] ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            o.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(cidr));
        foreach (var ip in (builder.Configuration["ForwardedHeaders:KnownProxies"] ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            o.KnownProxies.Add(IPAddress.Parse(ip));
    });
}
builder.Services.AddRateLimiter(o=>{o.RejectionStatusCode=429;o.AddPolicy("accounts",c=>RateLimitPartition.GetFixedWindowLimiter(
    c.Connection.RemoteIpAddress?.ToString()??"unknown",_=>new FixedWindowRateLimiterOptions{PermitLimit=10,Window=TimeSpan.FromMinutes(1),QueueLimit=0}));});
// Persist outside wwwroot; the host account must be the only writer to this directory.
var keyDirectory=builder.Configuration["Business:DataProtectionPath"];
if(!string.IsNullOrWhiteSpace(keyDirectory))builder.Services.AddDataProtection().SetApplicationName("ProblemRadar").PersistKeysToFileSystem(new DirectoryInfo(keyDirectory));
builder.Services.AddSingleton(redditOptions);
builder.Services.AddSingleton(searchOptions);
builder.Services.AddRuntimeIntelligence(intelligenceOptions);
builder.Services.AddScoped<ThreadIntelligence>();
builder.Services.AddScoped<ConversationGraph>();
builder.Services.AddScoped<DiscoveryNetwork>();
builder.Services.AddScoped<IVectorStore, SqlExactVectorStore>();
builder.Services.AddScoped<ProblemDiscovery>();
builder.Services.AddScoped<ResearchAudiences>();
builder.Services.AddScoped<ResearchAnswers>();
builder.Services.AddScoped<ResearchRetrieval>();
var localSemanticOptions = builder.Configuration.GetSection("LocalSemantic").Get<LocalSemanticOptions>() ?? new();
localSemanticOptions.Validate();
builder.Services.AddSingleton(localSemanticOptions);
builder.Services.AddSingleton(_ => new SemanticHealth(new HttpClient(new SocketsHttpHandler {
    AllowAutoRedirect = false, UseCookies = false, UseProxy = false }) { Timeout = Timeout.InfiniteTimeSpan }, localSemanticOptions, TimeProvider.System));
builder.Services.AddSingleton<ILocalSemanticRanker>(_ => new LocalSemanticClient(new HttpClient(new SocketsHttpHandler {
    AllowAutoRedirect = false, UseCookies = false, UseProxy = false }) { Timeout = Timeout.InfiniteTimeSpan }, localSemanticOptions));
builder.Services.AddScoped<LocalSemanticRetrieval>();
builder.Services.AddSingleton<ICorpusEncoder>(_ => new CorpusEncoder(new HttpClient(new SocketsHttpHandler {
    AllowAutoRedirect = false, UseCookies = false, UseProxy = false }) { Timeout = Timeout.InfiniteTimeSpan }, localSemanticOptions));
builder.Services.AddScoped<CorpusSemanticIndex>();
var localSentimentOptions = builder.Configuration.GetSection("LocalSentiment").Get<LocalSentimentOptions>() ?? new();
localSentimentOptions.Validate();
builder.Services.AddSingleton(localSentimentOptions);
builder.Services.AddSingleton(_ => new SentimentHealth(new HttpClient(new SocketsHttpHandler {
    AllowAutoRedirect = false, UseCookies = false, UseProxy = false }) { Timeout = Timeout.InfiniteTimeSpan }, localSentimentOptions, TimeProvider.System));
builder.Services.AddSingleton<ILocalSentimentClassifier>(_ => new LocalSentimentClient(new HttpClient(new SocketsHttpHandler {
    AllowAutoRedirect = false, UseCookies = false, UseProxy = false }) { Timeout = Timeout.InfiniteTimeSpan }, localSentimentOptions));
builder.Services.AddScoped<CorpusSentimentIndex>();
if (!args.Contains("--migrate") && !args.Contains("--bootstrap-admin") && builder.Configuration.GetValue("Jobs:Enabled", true))
{
    builder.Services.AddHostedService<CorpusIndexWorker>();
    builder.Services.AddHostedService<SentimentIndexWorker>();
}
builder.Services.AddScoped<ResearchAnswerService>();
builder.Services.AddScoped<ResearchHistory>();
builder.Services.AddScoped<ResearchTraceExport>();
builder.Services.AddScoped<ResearchTopicService>();
builder.Services.AddScoped<CrmService>();
builder.Services.AddScoped<CrmIntakeService>();
builder.Services.AddScoped<BrandIdentityService>();
builder.Services.AddScoped<TopicSynthesisService>();
builder.Services.AddScoped<TopicEvaluationExport>();
builder.Services.AddScoped<TopicWatchService>();
builder.Services.AddScoped<TopicFollowService>();
var liveOptions=builder.Configuration.GetSection("LiveResearch").Get<LiveResearchOptions>()??new();
if(liveOptions.MaxParallelSources is <1 or >3)throw new InvalidOperationException("LiveResearch:MaxParallelSources must be 1–3.");
liveOptions.BrowserScript=Path.GetFullPath(liveOptions.BrowserScript,builder.Environment.ContentRootPath);
if(liveOptions.SessionDirectory!=null)liveOptions.SessionDirectory=Path.GetFullPath(liveOptions.SessionDirectory,builder.Environment.ContentRootPath);
builder.Services.AddSingleton(liveOptions);
builder.Services.AddSingleton<TopProblem.Core.ISocialSearch,SocialSearch>();
builder.Services.AddScoped<LiveResearchService>();
builder.Services.AddScoped<ITrendingPosts, TrendingPosts>();
builder.Services.AddScoped<CollectionSchedules>();
builder.Services.AddSingleton(sourceOptions);
builder.Services.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(cs));
builder.Services.AddSingleton<TopProblem.Core.ISourceGovernor>(_ => new SourceGovernor(() =>
    new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(cs).Options)));
builder.Services.AddScoped<ContentStore>();
var contentStorageOptions=builder.Configuration.GetSection("ContentStorage").Get<ContentStorageOptions>()??new();
if(contentStorageOptions.MetricRetentionHours is <0 or >87600)throw new InvalidOperationException("ContentStorage:MetricRetentionHours must be 0 (unlimited) or 1–87600.");
builder.Services.AddSingleton(contentStorageOptions);
var artifactStorageOptions=builder.Configuration.GetSection("ArtifactStorage").Get<ArtifactStorageOptions>()??new();
artifactStorageOptions.Validate();
builder.Services.AddSingleton(artifactStorageOptions);
builder.Services.AddSingleton(_ => new ArtifactStorageHttpClient());
builder.Services.AddScoped<IArtifactStore>(sp => artifactStorageOptions.IsS3
    ? new S3CompatibleArtifactStore(sp.GetRequiredService<ProblemDbContext>(), sp.GetRequiredService<ArtifactStorageHttpClient>().Client, artifactStorageOptions)
    : new LocalArtifactStore(sp.GetRequiredService<ProblemDbContext>(), artifactStorageOptions, builder.Environment.ContentRootPath));
builder.Services.AddScoped<Queries>();
builder.Services.AddScoped<ThreadCollector>();
builder.Services.AddScoped<SourceCollector>();
builder.Services.AddScoped<CrawlBatch>();
builder.Services.AddSingleton<IRedditDelay, RedditDelay>();
var facebookSession=new NativeSourceSession("facebook",liveOptions.SessionPath("facebook"));
var threadsSession=new NativeSourceSession("threads",liveOptions.SessionPath("threads"));
var tiktokSession=new NativeSourceSession("tiktok",liveOptions.SessionPath("tiktok"));
var facebookContext=new FacebookSessionContext(facebookSession);
SourceHttp CreateSourceHttp(IServiceProvider sp,string source,NativeSourceSession? session=null)
{
    var handler=new SocketsHttpHandler { AllowAutoRedirect=false,UseCookies=true,
        CookieContainer=session?.Cookies??new System.Net.CookieContainer(),AutomaticDecompression=System.Net.DecompressionMethods.All };
    HttpMessageHandler transport=session==null?handler:new NativeSessionHandler(session,handler);
    return new(new HttpClient(transport){Timeout=TimeSpan.FromSeconds(30),MaxResponseContentBufferSize=8_000_000},
        sp.GetRequiredService<IRedditDelay>(),sourceOptions.RequestsPerMinute,sp.GetRequiredService<TopProblem.Core.ISourceGovernor>(),source);
}
builder.Services.AddSingleton<ArcticShiftClient>(sp => new(CreateSourceHttp(sp,"reddit-archive"), sourceOptions));
builder.Services.AddSingleton<HackerNewsClient>(sp => new(CreateSourceHttp(sp,"hackernews"), sourceOptions));
builder.Services.AddSingleton<TopProblem.Core.IConversationSource>(sp => sp.GetRequiredService<HackerNewsClient>());
builder.Services.AddSingleton<ThreadsClient>(sp =>new(CreateSourceHttp(sp,"threads",threadsSession),threadsSession.Cookies,sourceOptions,threadsSession));
builder.Services.AddSingleton<TopProblem.Core.IConversationSource>(sp => sp.GetRequiredService<ThreadsClient>());
builder.Services.AddSingleton<FacebookClient>(sp => new(CreateSourceHttp(sp,"facebook",facebookSession), sourceOptions,facebookContext));
builder.Services.AddSingleton<FacebookUrlResolver>(sp => new(CreateSourceHttp(sp,"facebook",facebookSession), sourceOptions));
builder.Services.AddSingleton<TopProblem.Core.IConversationSource>(sp => new PostDetailsSource(sp.GetRequiredService<FacebookClient>(), CreateSourceHttp(sp,"facebook",facebookSession)));
builder.Services.AddSingleton<TikTokClient>(sp => new(CreateSourceHttp(sp,"tiktok",tiktokSession), sourceOptions));
builder.Services.AddSingleton<TopProblem.Core.IConversationSource>(sp => new PostDetailsSource(sp.GetRequiredService<TikTokClient>(), CreateSourceHttp(sp,"tiktok",tiktokSession)));
builder.Services.AddSingleton<YouTubeClient>(sp => new(CreateSourceHttp(sp,"youtube"), sourceOptions));
builder.Services.AddSingleton<TopProblem.Core.IConversationSource>(sp => sp.GetRequiredService<ArcticShiftClient>());
builder.Services.AddSingleton<TopProblem.Core.IConversationSource>(sp => sp.GetRequiredService<YouTubeClient>());
builder.Services.AddSingleton<RedditClient>(sp => new RedditClient(new HttpClient(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false })
    { Timeout = TimeSpan.FromSeconds(30), MaxResponseContentBufferSize = 8_000_000 }, redditOptions, sp.GetRequiredService<IRedditDelay>(), sp.GetRequiredService<ILogger<RedditClient>>()));
builder.Services.AddSingleton<TopProblem.Core.IRedditClient>(sp => sp.GetRequiredService<RedditClient>());
builder.Services.AddSingleton<IRedditListingClient>(sp => sp.GetRequiredService<RedditClient>());
builder.Services.AddManagedCrawlPlatform(
    builder.Configuration.GetSection("CrawlGateways").Get<CrawlGatewayOptions>() ?? new(),
    cs,
    builder.Configuration.GetValue("ManagedCrawl:Enabled", true));
builder.Services.AddSingleton<HangfireLogConnection>();
var pollSeconds = Math.Clamp(builder.Configuration.GetValue("Jobs:QueuePollIntervalSeconds", 5), 1, 60);
builder.Services.AddHangfire((sp, config) =>
{
    _ = sp.GetRequiredService<HangfireLogConnection>();
    config.UseLogProvider(HangfireLogRouter.Shared).UseSimpleAssemblyNameTypeSerializer().UseRecommendedSerializerSettings()
        .UseSqlServerStorage(cs, new SqlServerStorageOptions { PrepareSchemaIfNecessary = true, QueuePollInterval = TimeSpan.FromSeconds(pollSeconds) });
});
if (!args.Contains("--migrate") && !args.Contains("--bootstrap-admin") && builder.Configuration.GetValue("Jobs:Enabled",true))
{
    var workers = Math.Clamp(builder.Configuration.GetValue("Jobs:WorkerCount", 2), 1, 16);
    builder.Services.AddHangfireServer(o => { o.WorkerCount = workers; o.Queues = ["notifications", "default", "scheduler"]; });
}
builder.Services.AddProblemDetails();
var app = builder.Build();
// Source checkout serves the separate frontend directly; published builds use bundled wwwroot.
var frontendRoot = Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "../../../frontend/public"));
if (Directory.Exists(frontendRoot))
{
    app.Environment.WebRootPath = frontendRoot;
    app.Environment.WebRootFileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(frontendRoot);
}
if (builder.Configuration.GetValue<bool>("Database:AutoMigrate") || args.Contains("--migrate") || args.Contains("--bootstrap-admin"))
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
                CREATE FULLTEXT INDEX ON Contents(Title LANGUAGE 1033, Body LANGUAGE 1033) KEY INDEX PK_Contents ON TopProblemSearch WITH CHANGE_TRACKING AUTO, STOPLIST = OFF;
            """);
}
if (args.Contains("--migrate")) return;
if(args.Contains("--bootstrap-admin"))
{
    using var scope=app.Services.CreateScope();var db=scope.ServiceProvider.GetRequiredService<ProblemDbContext>();
    if(await db.BusinessUsers.AnyAsync(x=>x.Role=="Admin"))throw new InvalidOperationException("Admin already exists; bootstrap refused.");
    var password=Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(24));
    var account=await scope.ServiceProvider.GetRequiredService<AccountService>().Register(new("admin@brandtracker.local","Quản trị BrandTracker",password),default,"Admin");
    var output=Path.GetFullPath(builder.Configuration["Business:BootstrapFile"] ?? Path.Combine(app.Environment.ContentRootPath,"../../../artifacts/admin-bootstrap.txt"));Directory.CreateDirectory(Path.GetDirectoryName(output)!);
    await File.WriteAllTextAsync(output,$"Local administrator\nEmail: {account.Email}\nPassword: {password}\nChange your password in /#account after first login. Do not commit or share this file.\n");
    Console.WriteLine($"Admin created. Credentials saved to {output}");return;
}
// Apply storage policy before accepting reads or starting background cleanup.
using(var storageScope=app.Services.CreateScope())
{
    var startupDb = storageScope.ServiceProvider.GetRequiredService<ProblemDbContext>();
    await ContentStoragePolicy.PreserveAvailableAsync(startupDb,contentStorageOptions,CancellationToken.None);
    await EvidenceRevisionUpgrade.RunAsync(startupDb, intelligenceOptions.MaxContextChars, CancellationToken.None);
    try
    {
        if (!await startupDb.CrawlApiProviders.AnyAsync(x => x.ProviderId == "hn-algolia"))
        {
            startupDb.CrawlApiProviders.Add(new TopProblem.Core.CrawlApiProviderRow
            {
                ProviderId = "hn-algolia",
                Enabled = true,
                DailyQuotaLimit = 5000,
                MonthlyQuotaLimit = 100000,
                WarningPercent = 80,
                CutoffPercent = 95
            });
            await startupDb.SaveChangesAsync();
            storageScope.ServiceProvider.GetService<CrawlApiVault>()?.InvalidateCache();
        }
        await storageScope.ServiceProvider.GetRequiredService<EncryptedSessionVault>().SyncAllToRuntimeAsync(CancellationToken.None);
    }
    catch { /* Table may not exist if AutoMigrate=false on legacy un-migrated test DB */ }
}
if (proxyEnabled) app.UseForwardedHeaders();
app.UseExceptionHandler(handler => handler.Run(async context =>
{
    var ex = context.Features.Get<IExceptionHandlerFeature>()?.Error;
    var status = ex is BusinessException businessError ? businessError.Status : ex is ArgumentException or System.Text.Json.JsonException or BadHttpRequestException ? 400 :
        ex is TopProblem.Core.AnalysisException { Message: "AudienceNotFound" } ? 404 :
        ex is TopProblem.Core.AnalysisException { Message: "AnalysisUnavailable" or "EmbeddingUnavailable" } ? 503 :
        ex is TopProblem.Core.SourceException or TopProblem.Core.AnalysisException ? 409 : 500;
    await Results.Problem(statusCode: status, title: status == 500 ? "Unexpected server error" : ex?.Message).ExecuteAsync(context);
}));
app.UseAuthentication();
app.UseRateLimiter();
app.Use(async(context,next)=>await BusinessAccess.Invoke(context,_=>next(),businessOptions,
    context.RequestServices.GetRequiredService<ProblemDbContext>(),context.RequestServices.GetRequiredService<Microsoft.AspNetCore.Antiforgery.IAntiforgery>()));
app.Use(async (context, next) =>
{
    if (!businessOptions.Enabled && context.Request.Path.StartsWithSegments("/api") && !string.IsNullOrEmpty(apiKey) && context.Request.Headers["X-Api-Key"] != apiKey)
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
app.MapGet("/api/status", async (SemanticHealth semantic, SentimentHealth sentimentHealth, IntelligenceOptions effectiveIntelligence, CancellationToken ct) => new { redditEnabled = redditOptions.IsConfigured,
    localSemantic = await semantic.ReadAsync(ct),
    localSentiment = await sentimentHealth.ReadAsync(ct),
    redditMode = redditOptions.Mode, redditRequestsPerMinute = redditOptions.EffectiveRequestsPerMinute,
    searchEngine = searchOptions.FullTextEnabled ? "sql-full-text" : "sql-substring", analysisMode = effectiveIntelligence.Ready ? "structured-evidence-extraction" : "rule-signals-only",
    externalAiEnabled = effectiveIntelligence.Ready, retentionHours = contentStorageOptions.AutoExpireContent?(int?)redditOptions.RetentionHours:null,
    contentStorage = new { autoExpireContent=contentStorageOptions.AutoExpireContent,metricRetentionHours=contentStorageOptions.MetricRetentionHours,
        redditRetentionHours=contentStorageOptions.AutoExpireContent?(int?)redditOptions.RetentionHours:null,
        otherSourcesRetentionHours=contentStorageOptions.AutoExpireContent?(int?)sourceOptions.RetentionHours:null },
    intelligence = new { configured = effectiveIntelligence.Ready, provider = effectiveIntelligence.Extraction.Provider,
        model = effectiveIntelligence.Extraction.Model, embeddingConfigured = effectiveIntelligence.VectorReady,
        triageProvider = effectiveIntelligence.Jev.Enabled ? "TypeSafe" : effectiveIntelligence.Extraction.Provider,
        triageModel = effectiveIntelligence.Jev.Enabled ? effectiveIntelligence.Jev.Model : effectiveIntelligence.Extraction.Model,
        vectorStore = "sql-exact-float32", fullTextIsRequiredForVectors = false },
    topicMode = TopProblem.Core.TopicClassifier.Version,
    sources = new[] { new { id = "reddit-archive", enabled = sourceOptions.ArcticShiftEnabled, label = "Reddit · Arctic Shift archive" },
        new { id = "hackernews", enabled = sourceOptions.HackerNewsEnabled, label = "Hacker News · Official API" },
        new { id = "youtube", enabled = sourceOptions.YouTubeEnabled, label = "YouTube · Public comments" },
        new { id = "tiktok", enabled = sourceOptions.TikTokEnabled, label = "TikTok · Public comments (best effort)" },
        new { id = "facebook", enabled = sourceOptions.FacebookEnabled, label = "Facebook · Public comments (best effort)" },
        new { id = "threads", enabled = sourceOptions.ThreadsEnabled, label = "Threads · Public replies (best effort)" },
        new { id = "reddit", enabled = redditOptions.IsConfigured, label = "Reddit · " + redditOptions.Mode } } });
app.MapTopProblemEndpoints();
app.MapCrawlGatewayEndpoints();
app.MapCrawlVaultEndpoints();
app.MapIntelligenceEndpoints();
app.MapResearchEndpoints();
app.MapResearchAnswerEndpoints();
app.MapQuickInsightEndpoints();
app.MapLiveResearchEndpoints();
app.MapEngagementEndpoints();
app.MapCollectionEndpoints();
app.MapBusinessEndpoints();
app.MapOAuthEndpoints();
app.MapWorkspaceEndpoints();
app.MapWorkspaceContentEndpoints();
app.MapSystemConfigEndpoints();
app.MapAnalysisPipelineEndpoints();
app.MapFeatureCatalogEndpoints();
app.MapSiteSettingsEndpoints();
app.MapPost("/api/admin/quality-policy/preview", (HttpContext c, QualityPreviewInput input, QualityPolicyPreview service, CancellationToken ct) =>
    service.Read(BusinessEndpoints.UserId(c), input, ct));
app.MapIntelligenceConfiguration();
app.MapFeedbackReviewEndpoints();
app.MapCommercialEndpoints();
app.MapNotificationEndpoints();
app.MapResearchMeasurementEndpoints();
app.MapProviderCallEndpoints();
app.MapStudioAnalytics();
app.MapAdminTemplateEndpoints();
app.MapDataRecoveryEndpoints();
app.MapResearchTopicEndpoints();
app.MapCrmEndpoints();
app.MapDashboardEndpoints();
app.MapRealtimeEvents();
ResearchTraceExport.Map(app);
app.Map("/api/{**unmatched}", () => Results.Problem(statusCode: 404, title: "API endpoint not found."));
app.Map("/health/{**unmatched}", () => Results.StatusCode(404));
app.MapFallbackToFile("index.html");
app.Lifetime.ApplicationStarted.Register(() =>
{
    if(!builder.Configuration.GetValue("Jobs:Enabled",true))return;
    using var scope = app.Services.CreateScope();
    var recurring = scope.ServiceProvider.GetRequiredService<IRecurringJobManager>();
    recurring.AddOrUpdate<MaintenanceJob>("content-lifecycle",
        j => j.RunAsync(CancellationToken.None), builder.Configuration["Jobs:MaintenanceCron"] ?? "*/2 * * * *");
    recurring.AddOrUpdate<ScheduledCollectionJob>("scheduled-collection-no-ai", "scheduler",
        j => j.RunAsync(CancellationToken.None), builder.Configuration["Jobs:ScheduledCollectionCron"] ?? "*/5 * * * *");
    recurring.AddOrUpdate<EmailNotificationJob>("email-notifications", "notifications",
        j => j.RunAsync(CancellationToken.None), builder.Configuration["Jobs:EmailCron"] ?? "*/2 * * * *");
    recurring.AddOrUpdate<TopicFollowJob>("topic-follow", "scheduler",
        j => j.RunAsync(CancellationToken.None), builder.Configuration["Jobs:TopicFollowCron"] ?? "*/5 * * * *");
});
app.Run();
public partial class Program;
internal sealed class ArtifactStorageHttpClient : IDisposable
{
    public HttpClient Client { get; } = new(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false })
    { Timeout = TimeSpan.FromSeconds(60) };
    public void Dispose() => Client.Dispose();
}
