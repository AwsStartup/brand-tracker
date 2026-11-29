using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record ThreadRefreshRequest(string RequestKey, int MaxNewComments = 500, int MaxRequests = 40);
public sealed record ThreadRefreshResult(Guid Id, string PostId, int MaxComments, int MaxRequests, bool Replayed);

public sealed class ThreadRefresh(ProblemDbContext db, ConversationSourceOptions sources, RedditOptions reddit)
{
    public async Task<ThreadRefreshResult> SubmitAsync(string postId, ThreadRefreshRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.RequestKey) || request.RequestKey.Length > 128 ||
            request.MaxNewComments is < 1 or > 5000 || request.MaxRequests is < 1 or > 500)
            throw new ArgumentException("Use 1–5000 new comments, 1–500 requests and a request key up to 128 characters.");
        var key = "refresh:" + Intelligence.Hash(WorkspaceCrawlAccess.Key(db, request.RequestKey));
        var hash = Intelligence.Hash(JsonSerializer.Serialize(new { postId, request.MaxNewComments, request.MaxRequests }, Intelligence.Json));
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        // Shared with scheduled observations: a schedule cannot enqueue the same post between this check and insert.
        await db.Database.ExecuteSqlRawAsync("DECLARE @r int; EXEC @r=sp_getapplock @Resource='scheduled-observation-queue', @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Refresh queue busy',1;", ct);
        await WorkspaceCrawlAccess.ValidateSubmissionAsync(db, ct);
        var post = await db.Contents.AsNoTracking().SingleOrDefaultAsync(c => c.Id == postId && c.Kind == "Post", ct)
            ?? throw new SourceException("RefreshPostNotFound");
        if (post.Availability is "Suppressed" or "Deleted" or "Removed") throw new SourceException("RefreshPostUnavailable");
        if (post.Source == "reddit" ? !reddit.IsConfigured : !sources.IsEnabled(post.Source)) throw new SourceException("SourceDisabled");
        var prefix = post.Source + (post.Source is "youtube" or "tiktok" ? ":v_" : ":t3_");
        if (!post.Id.StartsWith(prefix, StringComparison.Ordinal) || post.Id.Length == prefix.Length) throw new SourceException("RefreshPostNotSupported");
        var externalId = post.Id[prefix.Length..];
        if (externalId.Length > 32 || externalId.Any(c => !(char.IsAsciiLetterOrDigit(c) || c is '_' or '-'))) throw new SourceException("RefreshPostNotSupported");
        var existing = await db.CrawlRuns.AsNoTracking().SingleOrDefaultAsync(r => r.IdempotencyKey == key, ct);
        if (existing != null)
        {
            if (existing.RequestHash != hash) throw new SourceException("IdempotencyConflict");
            await tx.CommitAsync(ct); return new(existing.Id, postId, existing.MaxComments, existing.MaxRequests, true);
        }
        if (await db.CrawlRuns.AnyAsync(r => r.Source == post.Source && r.PostExternalId == externalId && (r.State == "Queued" || r.State == "Running"), ct))
            throw new SourceException("ThreadCollectionActive");
        if (await db.CrawlRuns.CountAsync(r => r.State == "Queued" || r.State == "Running", ct) >= 50) throw new SourceException("RefreshQueueFull");
        var stored = await db.Contents.CountAsync(c => c.PostId == postId && c.Kind == "Comment", ct);
        if (stored >= 5000) throw new SourceException("RefreshCommentLimit");
        var lastUrl = await db.CrawlRuns.AsNoTracking().Where(r => r.Source == post.Source && r.PostExternalId == externalId && r.SourceUrl != null)
            .OrderByDescending(r => r.CreatedUtc).Select(r => r.SourceUrl).FirstOrDefaultAsync(ct);
        var run = new CrawlRun { IdempotencyKey = key, RequestHash = hash, Source = post.Source, PostExternalId = externalId,
            SourceUrl = lastUrl ?? post.Permalink, Topic = post.Topic, ObservedComments = stored,
            MaxComments = Math.Min(5000, stored + request.MaxNewComments), MaxRequests = request.MaxRequests };
        // A new run intentionally starts with InitialFetched=false, null cursor and empty frontier.
        // Existing contents stay in place and are upserted; absence from a refreshed page is not deletion.
        db.CrawlRuns.Add(run); WorkspaceCrawlAccess.Pin(db, run, postId); await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        return new(run.Id, postId, run.MaxComments, run.MaxRequests, false);
    }
}
