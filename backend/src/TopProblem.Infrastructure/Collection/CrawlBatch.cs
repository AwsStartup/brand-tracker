using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record BatchCrawlRequest(string[] Urls, string? Topic = null, int MaxComments = 500, int MaxRequests = 40, string Source = "reddit");
public sealed record BatchCrawlResult(IReadOnlyList<Guid> RunIds, int Submitted, int DuplicatesRemoved, bool Replayed);

public sealed class CrawlBatch(ProblemDbContext db)
{
    public static string[] Validate(BatchCrawlRequest request)
    {
        if (request.Urls == null || request.Urls.Length is < 1 or > 50)
            throw new ArgumentException("Submit 1–50 URLs per batch.");
        if (request.MaxComments is < 1 or > 5000 || request.MaxRequests is < 1 or > 500 || request.Topic?.Length > 250)
            throw new ArgumentException("Invalid topic or per-thread budget.");
        return request.Urls.Select(url => request.Source == "facebook" ? FacebookUrlInput.Parse(url).Id : SourceIds.Parse(request.Source, url)).Distinct().Order(StringComparer.Ordinal).ToArray();
    }

    // Validate everything first, then commit all runs together. Maintenance recovers enqueue interruptions.
    public async Task<BatchCrawlResult> SubmitAsync(BatchCrawlRequest request, string idempotencyKey, CancellationToken token)
    {
        var ids = Validate(request);
        var facebookInputs = request.Source == "facebook" ? request.Urls.Select(FacebookUrlInput.Parse)
            .GroupBy(x => x.Id).ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.Url.Contains("/groups/", StringComparison.Ordinal)).First()) : null;
        if (string.IsNullOrWhiteSpace(idempotencyKey) || idempotencyKey.Length > 128)
            throw new ArgumentException("Invalid idempotency key.");
        var prefix = "batch:" + RedditParser.Hash(WorkspaceCrawlAccess.Key(db, idempotencyKey)) + ":";
        var hash = RedditParser.Hash(request.Source, string.Join(',', ids), request.Topic, request.MaxComments.ToString(), request.MaxRequests.ToString());
        await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, token);
        await WorkspaceCrawlAccess.ValidateSubmissionAsync(db, token);
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={prefix},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Batch busy',1;", token);
        var existing = await db.CrawlRuns.Where(r => r.IdempotencyKey.StartsWith(prefix)).OrderBy(r => r.PostExternalId).ToListAsync(token);
        if (existing.Count > 0)
        {
            if (existing.Count != ids.Length || existing.Any(r => r.RequestHash != hash)) throw new SourceException("IdempotencyConflict");
            await tx.CommitAsync(token);
            return new(existing.Select(r => r.Id).ToArray(), existing.Count, request.Urls.Length - ids.Length, true);
        }
        var runs = ids.Select(id => new CrawlRun { IdempotencyKey = prefix + id, RequestHash = hash,
            Source = request.Source, PostExternalId = id, CursorJson = facebookInputs?.GetValueOrDefault(id)?.InitialCursor,
            SourceUrl = facebookInputs?.GetValueOrDefault(id)?.Url,
            Topic = request.Topic, MaxComments = request.MaxComments, MaxRequests = request.MaxRequests }).ToArray();
        db.CrawlRuns.AddRange(runs);
        foreach (var run in runs) WorkspaceCrawlAccess.Pin(db, run);
        await db.SaveChangesAsync(token);
        await tx.CommitAsync(token);
        return new(runs.Select(r => r.Id).ToArray(), runs.Length, request.Urls.Length - ids.Length, false);
    }
}
