using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class WorkspaceCrawlAccess
{
    // Preserve system/API-key receipts; authenticated keys are private to the submitting workspace.
    public static string Key(ProblemDbContext db, string key) => !db.RequireWorkspaceContent ? key :
        "owned:" + Intelligence.Hash(db.ContentWorkspaceId + ":" + db.ContentActorId + ":" + key);

    public static async Task ValidateSubmissionAsync(ProblemDbContext db, CancellationToken ct)
    {
        if (db.RequireWorkspaceContent && (db.ContentActorId is not { } user || db.ContentWorkspaceId is not { } workspace ||
            await WorkspaceContentAccess.DefaultAsync(db, user, ct) != workspace)) throw new SourceException("WorkspaceUnavailable");
    }

    // The caller has validated scope inside the same transaction that inserts the crawl.
    public static void Pin(ProblemDbContext db, CrawlRun run, string? requiredContentId = null)
    {
        if (!db.RequireWorkspaceContent) return;
        db.Set<WorkspaceCrawlScope>().Add(new() { CrawlRunId = run.Id, WorkspaceId = db.ContentWorkspaceId!.Value,
            UserId = db.ContentActorId!.Value, RequiredContentId = requiredContentId });
    }

    public static async Task<bool> CanCollectAsync(ProblemDbContext db, CrawlRun run, CancellationToken ct)
    {
        var scope = await db.Set<WorkspaceCrawlScope>().AsNoTracking().SingleOrDefaultAsync(s => s.CrawlRunId == run.Id, ct);
        if (scope == null) return true; // Existing system and live jobs keep their own access contracts.
        if (await WorkspaceContentAccess.DefaultAsync(db, scope.UserId, ct) != scope.WorkspaceId) return false;
        var root = SourceIds.PostKey(run.Source, run.PostExternalId);
        var grant = await db.WorkspaceContentGrants.AsNoTracking().SingleOrDefaultAsync(g => g.WorkspaceId == scope.WorkspaceId && g.ContentId == root, ct);
        if (grant?.Status == "Revoked") return false;
        return scope.RequiredContentId == null || scope.RequiredContentId == root && grant?.Status == "Active";
    }

    // Called inside the collector's page transaction after its contents and checkpoint are saved.
    // A lost acknowledgement cannot commit content without its workspace admission.
    public static async Task AdmitPageAsync(ProblemDbContext db, CrawlRun run, CancellationToken ct)
    {
        var scope = await db.Set<WorkspaceCrawlScope>().AsNoTracking().SingleOrDefaultAsync(s => s.CrawlRunId == run.Id, ct);
        if (scope == null) return;
        if (db.Database.CurrentTransaction == null) throw new InvalidOperationException("Admission requires the crawl page transaction.");
        var resource = "workspace-content:" + scope.WorkspaceId.ToString("N");
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @r<0 THROW 51001,'Content access busy',1;", ct);
        if (!await CanCollectAsync(db, run, ct)) throw new SourceException("WorkspaceUnavailable");
        var root = SourceIds.PostKey(run.Source, run.PostExternalId);
        var post = await db.Contents.IgnoreQueryFilters().AsNoTracking().SingleOrDefaultAsync(c => c.Id == root && c.Kind == "Post" && c.Source == run.Source, ct);
        if (!run.InitialFetched || post == null || !Intelligence.Available(post, DateTime.UtcNow)) throw new SourceException("CollectedPostUnavailable");
        if (!await db.WorkspaceCollectionItems.AnyAsync(i => i.WorkspaceId == scope.WorkspaceId && i.RunId == run.Id && i.ContentId == root, ct))
            db.WorkspaceCollectionItems.Add(new() { WorkspaceId = scope.WorkspaceId, RunId = run.Id, OwnedCrawlId = run.Id, CrawlRunId = run.Id,
                ContentId = root, UserId = scope.UserId, OwnerKey = scope.UserId.ToString("N"), Basis = "OwnedCrawl", ObservationHash = ContentRevisions.Observation(post) });
        if (!await db.WorkspaceContentGrants.AnyAsync(g => g.WorkspaceId == scope.WorkspaceId && g.ContentId == root, ct))
        {
            db.WorkspaceContentGrants.Add(new() { WorkspaceId = scope.WorkspaceId, ContentId = root, Source = post.Source, AdmissionRunId = run.Id });
            db.BusinessAudit.Add(new() { ActorId = scope.UserId, Action = "WorkspaceContentAdmitted", Target = scope.WorkspaceId.ToString(), Note = "content=" + Intelligence.Hash(root) });
        }
        await db.SaveChangesAsync(ct);
    }
}
