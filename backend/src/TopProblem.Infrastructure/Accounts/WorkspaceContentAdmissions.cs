using System.Data;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class WorkspaceContentAdmissions
{
    // Only the trusted collector calls this. Derive the content ID from its persisted crawl,
    // and verify the account-owned live run; callers cannot grant an arbitrary stored ID.
    public static async Task<bool> FromLiveCrawlAsync(ProblemDbContext db, Guid liveId, Guid crawlId, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var run = await db.LiveResearchRuns.AsNoTracking().SingleAsync(r => r.Id == liveId, ct);
        if (run.UserId is not { } user) return true; // Local/system collection has no customer grant.
        var workspace = await WorkspaceContentAccess.DefaultAsync(db, user, ct);
        if (workspace == null || run.OwnerKey != user.ToString("N") || run.CancelRequested || run.State != "Running") return false;
        var resource = "workspace-content:" + workspace.Value.ToString("N");
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Content access busy',1;", ct);
        var crawl = await db.CrawlRuns.AsNoTracking().SingleAsync(r => r.Id == crawlId, ct);
        var receiptPrefix = $"live:{liveId}:{crawl.Source}:";
        // The Facebook collector resolves the original URL receipt to a numeric post ID.
        var resolvedFacebook = crawl.Source == "facebook" && crawl.IdempotencyKey.StartsWith(receiptPrefix, StringComparison.Ordinal) &&
            System.Text.RegularExpressions.Regex.IsMatch(crawl.IdempotencyKey[receiptPrefix.Length..], @"^url_[0-9a-f]{28}$");
        if (!crawl.InitialFetched || (crawl.IdempotencyKey != receiptPrefix + crawl.PostExternalId && !resolvedFacebook)) return false;
        var key = SourceIds.PostKey(crawl.Source, crawl.PostExternalId);
        var post = await db.Contents.IgnoreQueryFilters().AsNoTracking().SingleOrDefaultAsync(c => c.Id == key && c.Kind == "Post" && c.Source == crawl.Source, ct);
        if (post == null || !Intelligence.Available(post, DateTime.UtcNow)) return false;
        // A long-running collector may still track the pre-revocation entity.
        // Always use the database state when deciding whether to admit another result.
        var grant = await db.WorkspaceContentGrants.AsNoTracking().SingleOrDefaultAsync(g => g.WorkspaceId == workspace && g.ContentId == key, ct);
        if (grant?.Status == "Revoked") return false;
        if (!await db.WorkspaceCollectionItems.AnyAsync(i => i.WorkspaceId == workspace && i.RunId == liveId && i.ContentId == key, ct))
            db.WorkspaceCollectionItems.Add(new() { WorkspaceId = workspace.Value, RunId = liveId, LiveRunId = liveId, ContentId = key, UserId = user,
                OwnerKey = run.OwnerKey, CrawlRunId = crawlId, ObservationHash = ContentRevisions.Observation(post) });
        if (grant == null)
        {
            db.WorkspaceContentGrants.Add(new() { WorkspaceId = workspace.Value, ContentId = key, Source = post.Source, AdmissionRunId = liveId });
            db.BusinessAudit.Add(new() { ActorId = user, Action = "WorkspaceContentAdmitted", Target = workspace.ToString()!, Note = "content=" + Intelligence.Hash(key) });
        }
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
        return grant == null || grant.Status == "Active";
    }
}
