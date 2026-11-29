using Microsoft.EntityFrameworkCore;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

internal static class EndpointMappingExtensions
{
    public static void MapBrandTrackerEndpoints(this WebApplication app, BootstrapContext ctx)
    {
        app.MapGet("/health/live", () => Results.Ok(new { status = "live" }));
        app.MapGet("/health/ready", async (ProblemDbContext db, CancellationToken ct) =>
        {
            try
            {
                await db.Contents.AsNoTracking().Take(1).Select(c => c.Id).ToListAsync(ct);
                return Results.Ok(new { status = "ready" });
            }
            catch
            {
                return Results.StatusCode(503);
            }
        });

        app.MapGet("/api/status", async (SemanticHealth semantic, SentimentHealth sentimentHealth, IntelligenceOptions effectiveIntelligence, CancellationToken ct) => new
        {
            redditEnabled = ctx.RedditOptions.IsConfigured,
            localSemantic = await semantic.ReadAsync(ct),
            localSentiment = await sentimentHealth.ReadAsync(ct),
            redditMode = ctx.RedditOptions.Mode,
            redditRequestsPerMinute = ctx.RedditOptions.EffectiveRequestsPerMinute,
            searchEngine = ctx.SearchOptions.FullTextEnabled ? "sql-full-text" : "sql-substring",
            analysisMode = effectiveIntelligence.Ready ? "structured-evidence-extraction" : "rule-signals-only",
            externalAiEnabled = effectiveIntelligence.Ready,
            retentionHours = ctx.ContentStorageOptions.AutoExpireContent ? (int?)ctx.RedditOptions.RetentionHours : null,
            contentStorage = new
            {
                autoExpireContent = ctx.ContentStorageOptions.AutoExpireContent,
                metricRetentionHours = ctx.ContentStorageOptions.MetricRetentionHours,
                redditRetentionHours = ctx.ContentStorageOptions.AutoExpireContent ? (int?)ctx.RedditOptions.RetentionHours : null,
                otherSourcesRetentionHours = ctx.ContentStorageOptions.AutoExpireContent ? (int?)ctx.SourceOptions.RetentionHours : null,
            },
            intelligence = new
            {
                configured = effectiveIntelligence.Ready,
                provider = effectiveIntelligence.Extraction.Provider,
                model = effectiveIntelligence.Extraction.Model,
                embeddingConfigured = effectiveIntelligence.VectorReady,
                triageProvider = effectiveIntelligence.Jev.Enabled ? "TypeSafe" : effectiveIntelligence.Extraction.Provider,
                triageModel = effectiveIntelligence.Jev.Enabled ? effectiveIntelligence.Jev.Model : effectiveIntelligence.Extraction.Model,
                vectorStore = "sql-exact-float32",
                fullTextIsRequiredForVectors = false,
            },
            topicMode = TopProblem.Core.TopicClassifier.Version,
            sources = new[]
            {
                new { id = "reddit-archive", enabled = ctx.SourceOptions.ArcticShiftEnabled, label = "Reddit · Arctic Shift archive" },
                new { id = "hackernews", enabled = ctx.SourceOptions.HackerNewsEnabled, label = "Hacker News · Official API" },
                new { id = "youtube", enabled = ctx.SourceOptions.YouTubeEnabled, label = "YouTube · Public comments" },
                new { id = "tiktok", enabled = ctx.SourceOptions.TikTokEnabled, label = "TikTok · Public comments (best effort)" },
                new { id = "facebook", enabled = ctx.SourceOptions.FacebookEnabled, label = "Facebook · Public comments (best effort)" },
                new { id = "threads", enabled = ctx.SourceOptions.ThreadsEnabled, label = "Threads · Public replies (best effort)" },
                new { id = "reddit", enabled = ctx.RedditOptions.IsConfigured, label = "Reddit · " + ctx.RedditOptions.Mode },
            },
        });

        // Domain Endpoint Groups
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
        app.MapArchitectureOpsEndpoints();
        app.MapAwsServiceHubEndpoints();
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

        // API & Health 404 boundaries
        app.Map("/api/{**unmatched}", () => Results.Problem(statusCode: 404, title: "API endpoint not found."));
        app.Map("/health/{**unmatched}", () => Results.StatusCode(404));

        // Dual-SPA Entrypoint Routing:
        // 1. Standalone Admin Portal (/admin, /admin/*) -> frontend/public/admin/index.html (zero Web User DOM/CSS/JS)
        // 2. Web Product (/, /dashboard, /brands, /crm, /explore, /collect, ...) -> frontend/public/index.html
        app.MapFallbackToFile("/admin", "admin/index.html");
        app.MapFallbackToFile("/admin/{**subpath:nonfile}", "admin/index.html");
        app.MapFallbackToFile("index.html");
    }
}
