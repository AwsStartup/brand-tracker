using Hangfire;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public static class IntelligenceEndpoints
{
    public static void MapIntelligenceEndpoints(this WebApplication app)
    {
        app.MapGet("/api/threads/{id}/comment-quality", async (string id, int? offset, ProblemDbContext db, ThreadIntelligence intelligence, CommentQualityPolicy quality, AnalysisPipelinePolicy pipeline, CorpusSentimentIndex? sentimentIndex, CancellationToken ct) =>
        {
            var start = offset ?? 0;
            if (start is < 0 or > 5000) return Results.BadRequest(new { error = "InvalidQualityPage" });
            var rows = await intelligence.RowsAsync(id, ct); var now = DateTime.UtcNow;
            var post = rows.SingleOrDefault(c => c.Id == id && c.Kind == "Post" && Intelligence.Available(c, now));
            if (post == null) return Results.NotFound();
            var liveComments = rows.Where(c => c.Kind == "Comment" && c.PostId == post.Id && c.Source == post.Source && Intelligence.Available(c, now)).ToArray();
            var skippedNoise = liveComments.Count(c => SignalFilter.Evaluate(c, pipeline).Decision == "SkipAnalysis");
            var contextOnly = liveComments.Count(c => SignalFilter.Evaluate(c, pipeline).Decision == "ContextOnly");
            var rawSentiments = pipeline.LocalSentimentEnabled && sentimentIndex?.Enabled == true ? await sentimentIndex.ReadOrClassifyAsync(liveComments, ct) : null;
            var localSentiments = PreAiFilterPipeline.ApplySentimentPolicy(rawSentiments, pipeline);
            var semDups = await PreAiFilterPipeline.SemanticDuplicateGroupsAsync(db, post, liveComments, ct, pipeline);
            var report = CommentQuality.Assess(post, rows, now, quality,
                localSentiments is { Count: > 0 } ? localSentiments : null,
                semDups.Count > 0 ? semDups : null,
                pipeline);
            var contents = rows.ToDictionary(c => c.Id);
            var items = report.Comments.OrderByDescending(c => c.Priority).ThenBy(c => c.ContentId, StringComparer.Ordinal).Skip(start).Take(50)
                .Select(c => new { assessment = c, preview = contents[c.ContentId].Body is { } text ? text[..Math.Min(text.Length, 240)] : "" });
            var funnel = new {
                observed = report.Observed,
                skippedNoise,
                contextOnly,
                eligibleKeep = Math.Max(0, report.Observed - skippedNoise - contextOnly),
                semanticDuplicates = semDups.Count,
                localSentimentScored = report.LocalSentimentCount,
                negative = report.Comments.Count(c => c.Sentiment is "Negative" or "NegativeCue"),
                positive = report.Comments.Count(c => c.Sentiment is "Positive" or "PositiveCue"),
                mixed = report.Comments.Count(c => c.Sentiment is "Mixed" or "MixedCue"),
                neutral = report.Comments.Count(c => c.Sentiment == "Neutral")
            };
            return Results.Ok(new { report.PostId, report.Version, report.PolicyHash, report.Status, report.Observed, report.Assessable,
                report.ContextMissing, report.RepeatedComments, report.ConcreteCandidates, report.LocalSentimentCount, funnel,
                snapshot = Intelligence.ThreadHash(rows, now), offset = start,
                nextOffset = start + 50 < report.Observed ? (int?)(start + 50) : null, items });
        });
        app.MapPost("/api/threads/{id}/analyses", async (string id, AnalyzeRequest request, HttpContext context,
            ThreadIntelligence intelligence, IBackgroundJobClient jobs, CancellationToken ct) =>
        {
            var key = context.Request.Headers["Idempotency-Key"].FirstOrDefault() ?? Guid.NewGuid().ToString("N");
            try
            {
                var run = await intelligence.SubmitAsync(id, request, key, ct);
                if (run.State == "Queued") jobs.Enqueue<AnalysisJob>(j => j.RunAsync(run.Id, CancellationToken.None));
                return Results.Accepted($"/api/analyses/{run.Id}", new { run.Id, run.State });
            }
            catch (Exception e) when (e is SqlException { Number: 1205 } || e is DbUpdateException { InnerException: SqlException { Number: 2601 or 2627 or 1205 } })
            { return Results.Conflict(new { error = "ConcurrentAnalysisSubmission", retry = true }); }
        });
        app.MapGet("/api/analyses/{id:guid}", async (Guid id, ProblemDbContext db, CancellationToken ct) =>
            await db.AnalysisRuns.AsNoTracking().SingleOrDefaultAsync(r => r.Id == id, ct) is { } run ? Results.Ok(run) : Results.NotFound());
        app.MapGet("/api/analyses/{id:guid}/units", async (Guid id, ProblemDbContext db, CancellationToken ct) =>
            await db.AnalysisUnits.AsNoTracking().Where(u => u.RunId == id).Select(u => new { u.AnchorId, u.State, u.ErrorCode, u.ContextIncomplete }).ToListAsync(ct));
        app.MapPost("/api/analyses/{id:guid}/cancel", async (Guid id, ProblemDbContext db, CancellationToken ct) =>
        {
            await db.AnalysisRuns.Where(r => r.Id == id && r.State == "Queued").ExecuteUpdateAsync(p =>
                p.SetProperty(r => r.State, "Cancelled").SetProperty(r => r.CancelRequested, true), ct);
            var updated = await db.AnalysisRuns.Where(r => r.Id == id && (r.State == "Running" || r.State == "Cancelled"))
                .ExecuteUpdateAsync(p => p.SetProperty(r => r.CancelRequested, true).SetProperty(r => r.UpdatedUtc, DateTime.UtcNow), ct);
            return updated > 0 ? Results.Accepted() : Results.Conflict();
        });
        app.MapGet("/api/threads/{id}/intelligence", async (string id, ThreadIntelligence intelligence, CancellationToken ct) =>
            await intelligence.ViewAsync(id, ct));
        app.MapPost("/api/discovery/search", async (DiscoveryRequest request, ProblemDiscovery discovery, BusinessOptions options,
            BusinessService business, HttpContext context, CancellationToken ct) =>
        {
            Guid? usage=null;
            if(options.Enabled&&!BusinessEndpoints.IsAdmin(context))usage=await business.ReserveSearch(BusinessEndpoints.UserId(context),ct);
            try {return await discovery.SearchAsync(request,ct);}
            catch {if(usage.HasValue)await business.RefundSearch(usage.Value);throw;}
        });
        app.MapGet("/api/threads/{id}/problem-graph", async (string id, ConversationGraph graph, CancellationToken ct) =>
            await graph.Read(id, ct));
        app.MapPost("/api/discovery/network", async (NetworkRequest request, DiscoveryNetwork graph, CancellationToken ct) =>
            await graph.Read(request, ct));
        app.MapGet("/api/database/capabilities", async (ProblemDbContext db, CancellationToken ct) =>
            await db.Database.SqlQuery<DatabaseCapabilities>($"SELECT CONVERT(nvarchar(100),SERVERPROPERTY('ProductVersion')) AS ProductVersion, CONVERT(int,FULLTEXTSERVICEPROPERTY('IsFullTextInstalled')) AS FullTextInstalled").SingleAsync(ct));
    }
}
public sealed class DatabaseCapabilities
{
    public string ProductVersion { get; set; } = "";
    public int? FullTextInstalled { get; set; }
}
