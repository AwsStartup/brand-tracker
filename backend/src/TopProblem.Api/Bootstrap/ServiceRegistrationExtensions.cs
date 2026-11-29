using System.Net;
using System.Threading.RateLimiting;
using Hangfire;
using Hangfire.SqlServer;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

internal static class ServiceRegistrationExtensions
{
    public static BootstrapContext RegisterBrandTrackerServices(this WebApplicationBuilder builder, string[] args)
    {
        var cs = builder.Configuration.GetConnectionString("BrandTracker") ?? builder.Configuration.GetConnectionString("TopProblem");
        if (string.IsNullOrWhiteSpace(cs))
        {
            var settings = builder.Configuration.GetSection("Db");
            if (string.IsNullOrWhiteSpace(settings["Host"]))
                throw new InvalidOperationException("Configure ConnectionStrings__BrandTracker (legacy: ConnectionStrings__TopProblem) or Db__Host/Database/Username/Password.");
            cs = new SqlConnectionStringBuilder
            {
                DataSource = settings["Host"],
                InitialCatalog = settings["Database"] ?? "BrandTracker",
                UserID = settings["Username"],
                Password = settings["Password"],
                TrustServerCertificate = settings.GetValue<bool>("TrustServerCertificate"),
            }.ConnectionString;
        }

        var redditOptions = builder.Configuration.GetSection("Reddit").Get<RedditOptions>() ?? new();
        if (redditOptions.RetentionHours is < 1 or > 48)
            throw new InvalidOperationException("This MVP supports Reddit retention between 1 and 48 hours.");
        if (redditOptions.Mode is not ("OAuth" or "PublicJson"))
            throw new InvalidOperationException("Reddit:Mode must be OAuth or PublicJson.");

        var searchOptions = builder.Configuration.GetSection("Search").Get<SearchOptions>() ?? new();
        var intelligenceOptions = builder.Configuration.GetSection("Intelligence").Get<IntelligenceOptions>() ?? new();
        intelligenceOptions.Validate();

        var sourceOptions = builder.Configuration.GetSection("Sources").Get<ConversationSourceOptions>() ?? new();
        if (sourceOptions.RetentionHours is < 1 or > 48 || sourceOptions.RequestsPerMinute is < 1 or > 30)
            throw new InvalidOperationException("Sources retention must be 1–48 hours; request rate 1–30 per minute.");

        var apiKey = builder.Configuration["Security:ApiKey"];
        var businessOptions = builder.Configuration.GetSection("Business").Get<BusinessOptions>() ?? new();
        if (businessOptions.FreeSearchLimit is < 0 or > 1000)
            throw new InvalidOperationException("Business:FreeSearchLimit must be 0–1000.");

        var vnpayOptions = builder.Configuration.GetSection("VnPay").Get<VnPayOptions>() ?? new();
        if (!builder.Environment.IsDevelopment() && !businessOptions.Enabled && string.IsNullOrWhiteSpace(apiKey) && !args.Contains("--migrate"))
            throw new InvalidOperationException("Set Security__ApiKey outside local Development.");

        // Accounts, Auth, Billing & Commercial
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

        // Evidence, Governance & System Configuration
        builder.Services.AddScoped<LegacyContentReviewService>();
        builder.Services.AddScoped<EvidencePolicies>();
        builder.Services.AddScoped<SystemConfigService>();
        builder.Services.AddScoped<SiteSettingsService>();
        builder.Services.AddScoped<QualityPolicyPreview>();
        builder.Services.AddScoped<FeedbackReviewService>();

        // Email Notifications & AI Cost Ledger
        var emailOptions = builder.Configuration.GetSection("Email").Get<EmailOptions>() ?? new();
        builder.Services.AddScoped(sp => sp.GetRequiredService<IRuntimeEmailOptionsProvider>().Resolve());
        builder.Services.AddScoped<NotificationService>();
        builder.Services.AddScoped<NotificationPlanner>();
        builder.Services.AddScoped<EmailDispatcher>();
        builder.Services.AddSingleton<IEmailTransport>(sp => new DynamicEmailTransport(
            emailOptions,
            sp.GetService<IRuntimeEmailOptionsProvider>()));

        var researchCosts = builder.Configuration.GetSection("ResearchCosts").Get<ResearchCostOptions>() ?? new();
        researchCosts.Validate();
        builder.Services.AddSingleton(researchCosts);
        builder.Services.AddScoped<ResearchFeedbackService>();
        builder.Services.AddSingleton<TopProblem.Core.IProviderCallJournal, ProviderCallJournal>();
        builder.Services.AddScoped<IRecoverySnapshotReader, RecoverySnapshotReader>();
        builder.Services.AddScoped<ContentRecovery>();

        // Cookie Auth, CSRF, Forwarded Headers, Rate Limiting & DataProtection
        builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(o =>
        {
            o.Cookie.Name = "ProblemRadar.Session";
            o.Cookie.HttpOnly = true;
            o.Cookie.SameSite = SameSiteMode.Strict;
            o.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
            o.ExpireTimeSpan = TimeSpan.FromHours(8);
            o.SlidingExpiration = false;
            o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; };
            o.Events.OnRedirectToAccessDenied = c => { c.Response.StatusCode = 403; return Task.CompletedTask; };
        });
        builder.Services.AddAntiforgery(o =>
        {
            o.HeaderName = "X-CSRF-Token";
            o.Cookie.SameSite = SameSiteMode.Strict;
            o.Cookie.HttpOnly = true;
            o.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
        });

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

        var securityPolicyStore = new RuntimeSecurityPolicyStore(builder.Configuration);
        builder.Services.AddSingleton(securityPolicyStore);
        builder.Services.AddScoped<ArchitectureOpsService>();
        builder.Services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = 429;
            o.AddPolicy("accounts", c => RateLimitPartition.GetFixedWindowLimiter(
                c.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = securityPolicyStore.Current.AuthPermitPerMinute, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
            o.AddPolicy("admin-probe", c => RateLimitPartition.GetFixedWindowLimiter(
                c.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = securityPolicyStore.Current.AdminProbePermitPerMinute, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
        });

        var keyDirectory = builder.Configuration["Business:DataProtectionPath"];
        if (!string.IsNullOrWhiteSpace(keyDirectory))
            builder.Services.AddDataProtection().SetApplicationName("ProblemRadar").PersistKeysToFileSystem(new DirectoryInfo(keyDirectory));

        // Intelligence, Graph, Semantic & Sentiment Sidecars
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
        builder.Services.AddSingleton(_ => new SemanticHealth(new HttpClient(new SocketsHttpHandler
        { AllowAutoRedirect = false, UseCookies = false, UseProxy = false }) { Timeout = Timeout.InfiniteTimeSpan }, localSemanticOptions, TimeProvider.System));
        builder.Services.AddSingleton<ILocalSemanticRanker>(_ => new LocalSemanticClient(new HttpClient(new SocketsHttpHandler
        { AllowAutoRedirect = false, UseCookies = false, UseProxy = false }) { Timeout = Timeout.InfiniteTimeSpan }, localSemanticOptions));
        builder.Services.AddScoped<LocalSemanticRetrieval>();
        builder.Services.AddSingleton<ICorpusEncoder>(_ => new CorpusEncoder(new HttpClient(new SocketsHttpHandler
        { AllowAutoRedirect = false, UseCookies = false, UseProxy = false }) { Timeout = Timeout.InfiniteTimeSpan }, localSemanticOptions));
        builder.Services.AddScoped<CorpusSemanticIndex>();

        var localSentimentOptions = builder.Configuration.GetSection("LocalSentiment").Get<LocalSentimentOptions>() ?? new();
        localSentimentOptions.Validate();
        builder.Services.AddSingleton(localSentimentOptions);
        builder.Services.AddSingleton(_ => new SentimentHealth(new HttpClient(new SocketsHttpHandler
        { AllowAutoRedirect = false, UseCookies = false, UseProxy = false }) { Timeout = Timeout.InfiniteTimeSpan }, localSentimentOptions, TimeProvider.System));
        builder.Services.AddSingleton<ILocalSentimentClassifier>(_ => new LocalSentimentClient(new HttpClient(new SocketsHttpHandler
        { AllowAutoRedirect = false, UseCookies = false, UseProxy = false }) { Timeout = Timeout.InfiniteTimeSpan }, localSentimentOptions));
        builder.Services.AddScoped<CorpusSentimentIndex>();

        if (!args.Contains("--migrate") && !args.Contains("--bootstrap-admin") && builder.Configuration.GetValue("Jobs:Enabled", true))
        {
            builder.Services.AddHostedService<CorpusIndexWorker>();
            builder.Services.AddHostedService<SentimentIndexWorker>();
        }

        // Research, CRM & Brand Identity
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
        builder.Services.AddScoped<TopicFollowScheduler>();

        // Persistence, Storage, Collection & Source Transports
        var liveOptions = builder.Configuration.GetSection("LiveResearch").Get<LiveResearchOptions>() ?? new();
        if (liveOptions.MaxParallelSources is < 1 or > 3)
            throw new InvalidOperationException("LiveResearch:MaxParallelSources must be 1–3.");
        liveOptions.BrowserScript = Path.GetFullPath(liveOptions.BrowserScript, builder.Environment.ContentRootPath);
        if (liveOptions.SessionDirectory != null)
            liveOptions.SessionDirectory = Path.GetFullPath(liveOptions.SessionDirectory, builder.Environment.ContentRootPath);
        builder.Services.AddSingleton(liveOptions);
        builder.Services.AddSingleton<TopProblem.Core.ISocialSearch, SocialSearch>();
        builder.Services.AddScoped<LiveResearchService>();
        builder.Services.AddScoped<ITrendingPosts, TrendingPosts>();
        builder.Services.AddScoped<CollectionSchedules>();
        builder.Services.AddSingleton(sourceOptions);
        builder.Services.AddDbContext<ProblemDbContext>(o => o.UseSqlServer(cs));
        builder.Services.AddSingleton<TopProblem.Core.ISourceGovernor>(_ => new SourceGovernor(() =>
            new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(cs).Options)));
        builder.Services.AddScoped<ContentStore>();

        var contentStorageOptions = builder.Configuration.GetSection("ContentStorage").Get<ContentStorageOptions>() ?? new();
        if (contentStorageOptions.MetricRetentionHours is < 0 or > 87600)
            throw new InvalidOperationException("ContentStorage:MetricRetentionHours must be 0 (unlimited) or 1–87600.");
        builder.Services.AddSingleton(contentStorageOptions);

        var artifactStorageOptions = builder.Configuration.GetSection("ArtifactStorage").Get<ArtifactStorageOptions>() ?? new();
        artifactStorageOptions.Validate();
        builder.Services.AddSingleton(artifactStorageOptions);
        builder.Services.AddSingleton(_ => new ArtifactStorageHttpClient());
        builder.Services.AddScoped<IArtifactStore>(sp => new RuntimeArtifactStore(
            sp.GetRequiredService<ProblemDbContext>(),
            sp.GetRequiredService<ArtifactStorageHttpClient>().Client,
            artifactStorageOptions,
            builder.Environment.ContentRootPath,
            sp.GetService<IRuntimeArtifactOptionsProvider>()));

        builder.Services.AddScoped<Queries>();
        builder.Services.AddScoped<ThreadCollector>();
        builder.Services.AddScoped<SourceCollector>();
        builder.Services.AddScoped<CrawlBatch>();
        builder.Services.AddSingleton<IRedditDelay, RedditDelay>();

        var facebookSession = new NativeSourceSession("facebook", liveOptions.SessionPath("facebook"));
        var threadsSession = new NativeSourceSession("threads", liveOptions.SessionPath("threads"));
        var tiktokSession = new NativeSourceSession("tiktok", liveOptions.SessionPath("tiktok"));
        var facebookContext = new FacebookSessionContext(facebookSession);

        SourceHttp CreateSourceHttp(IServiceProvider sp, string source, NativeSourceSession? session = null)
        {
            var handler = new SocketsHttpHandler
            {
                AllowAutoRedirect = false,
                UseCookies = true,
                CookieContainer = session?.Cookies ?? new CookieContainer(),
                AutomaticDecompression = DecompressionMethods.All,
            };
            HttpMessageHandler transport = session == null ? handler : new NativeSessionHandler(session, handler);
            return new(new HttpClient(transport) { Timeout = TimeSpan.FromSeconds(30), MaxResponseContentBufferSize = 8_000_000 },
                sp.GetRequiredService<IRedditDelay>(), sourceOptions.RequestsPerMinute, sp.GetRequiredService<TopProblem.Core.ISourceGovernor>(), source);
        }

        builder.Services.AddSingleton<ArcticShiftClient>(sp => new(CreateSourceHttp(sp, "reddit-archive"), sourceOptions));
        builder.Services.AddSingleton<HackerNewsClient>(sp => new(CreateSourceHttp(sp, "hackernews"), sourceOptions));
        builder.Services.AddSingleton<TopProblem.Core.IConversationSource>(sp => sp.GetRequiredService<HackerNewsClient>());
        builder.Services.AddSingleton<ThreadsClient>(sp => new(CreateSourceHttp(sp, "threads", threadsSession), threadsSession.Cookies, sourceOptions, threadsSession));
        builder.Services.AddSingleton<TopProblem.Core.IConversationSource>(sp => sp.GetRequiredService<ThreadsClient>());
        builder.Services.AddSingleton<FacebookClient>(sp => new(CreateSourceHttp(sp, "facebook", facebookSession), sourceOptions, facebookContext));
        builder.Services.AddSingleton<FacebookUrlResolver>(sp => new(CreateSourceHttp(sp, "facebook", facebookSession), sourceOptions));
        builder.Services.AddSingleton<TopProblem.Core.IConversationSource>(sp => new PostDetailsSource(sp.GetRequiredService<FacebookClient>(), CreateSourceHttp(sp, "facebook", facebookSession), sourceOptions.RetentionHours));
        builder.Services.AddSingleton<TikTokClient>(sp => new(CreateSourceHttp(sp, "tiktok", tiktokSession), sourceOptions));
        builder.Services.AddSingleton<TopProblem.Core.IConversationSource>(sp => new PostDetailsSource(sp.GetRequiredService<TikTokClient>(), CreateSourceHttp(sp, "tiktok", tiktokSession), sourceOptions.RetentionHours));
        builder.Services.AddSingleton<YouTubeClient>(sp => new(CreateSourceHttp(sp, "youtube"), sourceOptions));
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

        // Unified AWS & System Service Control Plane
        builder.Services.AddSingleton(sp => new AwsServiceHubRuntime(
            () => new ProblemDbContext(new DbContextOptionsBuilder<ProblemDbContext>().UseSqlServer(cs).Options),
            sp.GetRequiredService<TopProblem.Core.ISecretCipher>(),
            artifactStorageOptions,
            emailOptions,
            sourceOptions,
            redditOptions,
            searchOptions,
            contentStorageOptions,
            localSentimentOptions,
            localSemanticOptions,
            sp.GetRequiredService<SharedQueryEmbeddingCache>(),
            securityPolicyStore));
        builder.Services.AddSingleton<IRuntimeArtifactOptionsProvider>(sp => sp.GetRequiredService<AwsServiceHubRuntime>());
        builder.Services.AddSingleton<IRuntimeEmailOptionsProvider>(sp => sp.GetRequiredService<AwsServiceHubRuntime>());
        builder.Services.AddSingleton<IDynamicCrawlClusterProvider>(sp => sp.GetRequiredService<AwsServiceHubRuntime>());
        builder.Services.AddSingleton<IAiBudgetGuardrail>(sp => sp.GetRequiredService<AwsServiceHubRuntime>());
        builder.Services.AddScoped<AwsServiceHubService>();

        // Hangfire Background Queue
        builder.Services.AddSingleton<HangfireLogConnection>();
        var pollSeconds = Math.Clamp(builder.Configuration.GetValue("Jobs:QueuePollIntervalSeconds", 5), 1, 60);
        builder.Services.AddHangfire((sp, config) =>
        {
            _ = sp.GetRequiredService<HangfireLogConnection>();
            config.UseLogProvider(HangfireLogRouter.Shared)
                .UseSimpleAssemblyNameTypeSerializer()
                .UseRecommendedSerializerSettings()
                .UseSqlServerStorage(cs, new SqlServerStorageOptions { PrepareSchemaIfNecessary = true, QueuePollInterval = TimeSpan.FromSeconds(pollSeconds) });
        });
        if (!args.Contains("--migrate") && !args.Contains("--bootstrap-admin") && builder.Configuration.GetValue("Jobs:Enabled", true))
        {
            var workers = Math.Clamp(builder.Configuration.GetValue("Jobs:WorkerCount", 2), 1, 16);
            builder.Services.AddHangfireServer(o => { o.WorkerCount = workers; o.Queues = ["notifications", "default", "scheduler"]; });
        }

        builder.Services.AddProblemDetails();

        return new BootstrapContext(
            cs,
            apiKey,
            proxyEnabled,
            redditOptions,
            searchOptions,
            intelligenceOptions,
            sourceOptions,
            businessOptions,
            contentStorageOptions,
            securityPolicyStore);
    }
}
