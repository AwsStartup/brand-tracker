using System.Text.Json;
using Hangfire;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Api;

public static class Endpoints
{
    public static void MapTopProblemEndpoints(this WebApplication app)
    {
        app.MapCrawlImportEndpoints();
        app.MapGet("/api/archive/discover", async ([AsParameters] ArchiveDiscoveryRequest request, ArcticShiftClient archive, CancellationToken ct) =>
            await archive.DiscoverAsync(request, ct));
        app.MapPost("/api/sources/{source}/threads/batch", async (string source, BatchCrawlRequest request, HttpContext context,
            CrawlBatch batches, ConversationSourceOptions options, RedditOptions reddit, IBackgroundJobClient jobs, CancellationToken ct) =>
        {
            EnsureSource(source, options, reddit);
            var key = context.Request.Headers["Idempotency-Key"].FirstOrDefault() ?? Guid.NewGuid().ToString("N");
            BatchCrawlResult result;
            try { result = await batches.SubmitAsync(request with { Source = source }, key, ct); }
            catch (Exception e) when (e is SqlException { Number: 1205 } || e is DbUpdateException { InnerException: SqlException { Number: 2601 or 2627 or 1205 } })
            { return Results.Conflict(new { error = "ConcurrentBatchSubmission", retry = true }); }
            if (!result.Replayed) foreach (var id in result.RunIds) jobs.Enqueue<CrawlJob>(j => j.RunAsync(id, CancellationToken.None));
            return Results.Accepted("/api/runs", result);
        });
        app.MapGet("/api/reddit/discover", async ([AsParameters] RedditListingRequest request, IRedditListingClient reddit, CancellationToken ct) =>
            await reddit.FetchListingAsync(request, ct));
        app.MapPost("/api/reddit/threads/batch", async (BatchCrawlRequest request, HttpContext context, CrawlBatch batches,
            RedditOptions options, IBackgroundJobClient jobs, CancellationToken ct) =>
        {
            if (!options.IsConfigured) throw new SourceException("RedditAccessNotConfigured");
            var key = context.Request.Headers["Idempotency-Key"].FirstOrDefault() ?? Guid.NewGuid().ToString("N");
            BatchCrawlResult result;
            try { result = await batches.SubmitAsync(request with { Source = "reddit" }, key, ct); }
            catch (Exception e) when (e is SqlException { Number: 1205 } || e is DbUpdateException { InnerException: SqlException { Number: 2601 or 2627 or 1205 } })
            { return Results.Conflict(new { error = "ConcurrentBatchSubmission", retry = true }); }
            if (!result.Replayed) foreach (var id in result.RunIds) jobs.Enqueue<CrawlJob>(j => j.RunAsync(id, CancellationToken.None));
            return Results.Accepted("/api/runs", result);
        });
        app.MapGet("/api/search", async ([AsParameters] SearchRequest request, Queries queries, CancellationToken ct) => await queries.SearchAsync(request, ct));
        app.MapGet("/api/threads/{id}", async (string id, Queries queries, CancellationToken ct) =>
            await queries.ThreadAsync(id, ct) is { } result ? Results.Ok(result) : Results.NotFound());
        app.MapGet("/api/threads/{id}/comments", async (string id, int? offset, int? pageSize, string? focus, ProblemDbContext db, CancellationToken ct) =>
            await new ConversationReader(db).ReadAsync(id, offset ?? 0, pageSize ?? 50, focus, ct) is { } result ? Results.Ok(result) : Results.NotFound());
        app.MapGet("/api/threads/{id}/statistics", async (string id, ProblemDbContext db, CancellationToken ct) =>
            await new ConversationStatistics(db).ReadAsync(id, ct) is { } result ? Results.Ok(result) : Results.NotFound());
        app.MapGet("/api/threads/{id}/export", async (string id, Queries queries, CancellationToken ct) =>
        {
            var thread = await queries.ThreadAsync(id, ct);
            return thread == null ? Results.NotFound() : Results.File(JsonSerializer.SerializeToUtf8Bytes(thread,
                new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true }), "application/json", $"thread-{id.Replace(':', '_')}.json");
        });
        app.MapGet("/api/threads/{id}/graph", async (string id, Queries queries, CancellationToken ct) =>
        {
            var thread = await queries.ThreadAsync(id, ct);
            if (thread == null) return Results.NotFound();
            var nodes = thread.Comments.Take(100).Select(c => new { c.Id, label = c.Body == null ? "Unavailable comment" : c.Body[..Math.Min(70, c.Body.Length)], kind = "Comment" }).ToList();
            nodes.Insert(0, new { Id = id, label = thread.Post.Title ?? "Unavailable post", kind = "Post" });
            var ids = nodes.Select(n => n.Id).ToHashSet();
            var edges = thread.Comments.Where(c => ids.Contains(c.Id) && c.ParentId != null && ids.Contains(c.ParentId))
                .Select(c => new { from = c.Id, to = c.ParentId, type = "REPLIES_TO" });
            return Results.Ok(new { nodes, edges, truncated = thread.Truncated || thread.Comments.Count > 100, graphType = "conversation-structure" });
        });
        app.MapGet("/api/runs", async (ProblemDbContext db, CancellationToken ct) => (await db.CrawlRuns.AsNoTracking()
            .OrderByDescending(r => r.CreatedUtc).ThenBy(r => r.Id).Take(100).ToArrayAsync(ct)).Select(CrawlRecovery.Status));
        app.MapGet("/api/runs/{id:guid}", async (Guid id, ProblemDbContext db, CancellationToken ct) =>
        {
            var run = await db.CrawlRuns.AsNoTracking().SingleOrDefaultAsync(r => r.Id == id, ct);
            return run == null ? Results.NotFound() : Results.Ok(CrawlRecovery.Status(run));
        });
        app.MapPost("/api/reddit/threads/crawl", async (CrawlRequest request, HttpContext context, ProblemDbContext db, RedditOptions options, IBackgroundJobClient jobs, CancellationToken ct) =>
        {
            if (!options.IsConfigured) throw new SourceException("RedditAccessNotConfigured");
            var postId = RedditUrl.ParsePostId(request.Url);
            ValidateBudgets(request.MaxComments, request.MaxRequests);
            if (request.Topic?.Length > 250) throw new ArgumentException("Topic is too long.");
            var key = context.Request.Headers["Idempotency-Key"].FirstOrDefault() ?? Guid.NewGuid().ToString("N");
            if (key.Length is < 1 or > 128) throw new ArgumentException("Invalid idempotency key.");
            var hash = RedditParser.Hash(postId, request.Topic, request.MaxComments.ToString(), request.MaxRequests.ToString());
            key = WorkspaceCrawlAccess.Key(db, key);
            await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
            await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={"crawl:" + key},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Crawl busy',1;", ct);
            await WorkspaceCrawlAccess.ValidateSubmissionAsync(db, ct);
            var existing = await db.CrawlRuns.SingleOrDefaultAsync(r => r.IdempotencyKey == key, ct);
            if (existing != null) return existing.RequestHash == hash ? Results.Accepted($"/api/runs/{existing.Id}", new { existing.Id }) : Results.Conflict(new { error = "IdempotencyConflict" });
            var run = new CrawlRun { IdempotencyKey = key, RequestHash = hash, PostExternalId = postId, Topic = request.Topic,
                MaxComments = request.MaxComments, MaxRequests = request.MaxRequests };
            db.CrawlRuns.Add(run); WorkspaceCrawlAccess.Pin(db, run);
            try { await db.SaveChangesAsync(ct); }
            catch (DbUpdateException e) when (e.InnerException is SqlException { Number: 2601 or 2627 })
            { return Results.Conflict(new { error = "ConcurrentIdempotencyRequest", retry = true }); }
            await tx.CommitAsync(ct);
            jobs.Enqueue<CrawlJob>(j => j.RunAsync(run.Id, CancellationToken.None));
            return Results.Accepted($"/api/runs/{run.Id}", new { run.Id });
        });
        app.MapPost("/api/runs/{id:guid}/cancel", async (Guid id, ProblemDbContext db, CancellationToken ct) =>
            await db.CrawlRuns.Where(r => r.Id == id && (r.State == "Queued" || r.State == "Running"))
                .ExecuteUpdateAsync(p => p.SetProperty(r => r.CancelRequested, true)
                    .SetProperty(r => r.State, r => r.State == "Running" && r.ExecutionLeaseUntilUtc > DateTime.UtcNow ? "Running" : "Cancelled")
                    .SetProperty(r => r.NextAttemptUtc, (DateTime?)null), ct) > 0 ? Results.Accepted() : Results.Conflict());
        app.MapPost("/api/runs/{id:guid}/resume", async (Guid id, ResumeRequest request, ProblemDbContext db, RedditOptions options, ConversationSourceOptions sources, IBackgroundJobClient jobs, CancellationToken ct) =>
        {
            var source = await db.CrawlRuns.Where(r => r.Id == id).Select(r => r.Source).SingleOrDefaultAsync(ct);
            if (source == null) return Results.NotFound();
            if (await db.CrawlRuns.AnyAsync(r => r.Id == id && r.IdempotencyKey.StartsWith("live:"), ct))
                return Results.Conflict(new { error = "LiveResearchRequiresNewRun" });
            EnsureSource(source, sources, options);
            ValidateBudgets(request.MaxComments, request.MaxRequests);
            var recovery = await CrawlRecoveryPolicies.ReadAsync(db, ct);
            var now = await CrawlRecoveryPolicies.NowAsync(db, ct);
            var count = await db.CrawlRuns.Where(r => r.Id == id && (r.State == "Partial" || r.State == "Cancelled" || r.State == "Failed") &&
                r.ObservedComments <= request.MaxComments && r.RequestCount < request.MaxRequests &&
                (r.ExecutionLeaseUntilUtc == null || r.ExecutionLeaseUntilUtc <= now))
                .ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Queued").SetProperty(r => r.CancelRequested, false)
                    .SetProperty(r => r.MaxComments, request.MaxComments).SetProperty(r => r.MaxRequests, request.MaxRequests)
                    .SetProperty(r => r.ErrorCode, (string?)null).SetProperty(r => r.UpdatedUtc, now)
                    .SetProperty(r => r.NextAttemptUtc, (DateTime?)null).SetProperty(r => r.RecoveryAttempts, 0)
                    .SetProperty(r => r.RecoveryPolicyRevision, recovery.Revision).SetProperty(r => r.RecoveryMaxAttempts, recovery.Policy.MaxAutomaticAttempts)
                    .SetProperty(r => r.RecoveryWindowMinutes, recovery.Policy.WindowMinutes)
                    .SetProperty(r => r.RecoveryReason, (string?)null).SetProperty(r => r.RecoveryDeadlineUtc, now.AddMinutes(recovery.Policy.WindowMinutes)), ct);
            if (count == 0) return Results.Conflict(new { error = "NotResumableOrBudgetNotIncreased" });
            jobs.Enqueue<CrawlJob>(j => j.RunAsync(id, CancellationToken.None));
            return Results.Accepted($"/api/runs/{id}", new { id });
        });
        app.MapPost("/api/imports/legacy/preview", (ImportRequest request, RedditOptions options) =>
        {
            var parsed = LegacyImporter.Parse(request.Ndjson, DateTime.UtcNow, options.RetentionHours);
            return new { count = parsed.Contents.Count, parsed.OrphanComments, parsed.Warnings };
        });
        app.MapPost("/api/imports/legacy", async (ImportRequest request, ProblemDbContext db, ContentStore store, RedditOptions options, CancellationToken ct) =>
        {
            if (!request.RightsConfirmed) throw new ArgumentException("Confirm that you may store and process this dataset.");
            var parsed = LegacyImporter.Parse(request.Ndjson, DateTime.UtcNow, options.RetentionHours);
            await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
            foreach (var content in parsed.Contents) await store.UpsertAsync(content, ct);
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return Results.Ok(new { imported = parsed.Contents.Count, parsed.OrphanComments, parsed.Warnings });
        });
        app.MapPost("/api/demo/seed", async (ProblemDbContext db, ContentStore store, CancellationToken ct) =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
            foreach (var content in DemoData.Create(DateTime.UtcNow)) await store.UpsertAsync(content, ct);
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return Results.Ok(new { postId = "fixture:t3_demo", synthetic = true });
        });
        app.MapDelete("/api/contents/{id}", async (string id, ContentStore store, CancellationToken ct) =>
            await store.SuppressAsync(id, ct) ? Results.NoContent() : Results.NotFound());
    }
    private static void EnsureSource(string source, ConversationSourceOptions sources, RedditOptions reddit)
    {
        if (source is not ("reddit" or "reddit-archive" or "youtube" or "hackernews" or "tiktok" or "threads" or "facebook")) throw new ArgumentException("Unknown source.");
        if (source == "reddit" ? !reddit.IsConfigured : !sources.IsEnabled(source)) throw new SourceException("SourceDisabled");
    }
    private static void ValidateBudgets(int comments, int requests)
    { if (comments is < 1 or > 5000 || requests is < 1 or > 500) throw new ArgumentException("Use 1–5000 comments and 1–500 requests."); }
}
public sealed record CrawlRequest(string Url, string? Topic = null, int MaxComments = 500, int MaxRequests = 40);
public sealed record ResumeRequest(int MaxComments = 1000, int MaxRequests = 80);
public sealed record ImportRequest(string Ndjson, bool RightsConfirmed = false);
