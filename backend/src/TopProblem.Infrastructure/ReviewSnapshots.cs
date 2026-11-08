using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class ReviewSnapshots
{
    public static async Task<string> AnnotationHash(ProblemDbContext db, Guid workspace, Guid brand, string post, CancellationToken ct)
    {
        var rows = await db.Set<FeedbackAnnotation>().AsNoTracking().Where(a => a.WorkspaceId == workspace && a.BrandId == brand && a.PostId == post)
            .OrderBy(a => a.ContentId).Select(a => new { a.ContentId, a.Revision, a.SourceRevision }).ToArrayAsync(ct);
        return Intelligence.Hash(JsonSerializer.Serialize(rows, Intelligence.Json));
    }

    // Every consumer must already be bound to the authenticated workspace, including workers.
    public static async Task<ReviewedEvidence> Load(ProblemDbContext db, Guid id, CancellationToken ct)
    {
        if (!db.RequireWorkspaceContent || db.ContentActorId == null || db.ContentWorkspaceId == null || !await WorkspaceContentAccess.CurrentAsync(db, ct)) throw new AnalysisException("ReviewAccessRevoked");
        var s = await db.Set<FeedbackReviewSnapshot>().AsNoTracking().SingleOrDefaultAsync(s => s.Id == id && s.UserId == db.ContentActorId && s.WorkspaceId == db.ContentWorkspaceId, ct)
            ?? throw new AnalysisException("ReviewSnapshotNotFound");
        var stamp = await db.BusinessUsers.Where(u => u.Id == s.UserId && !u.Disabled).Select(u => u.SecurityStamp).SingleOrDefaultAsync(ct);
        if (stamp == null || Intelligence.Hash(stamp) != s.ActorStampHash || db.AuthenticatedActorStampHash != null && db.AuthenticatedActorStampHash != s.ActorStampHash) throw new AnalysisException("ReviewAccessRevoked");
        if (s.ExpiresUtc <= DateTime.UtcNow) throw new AnalysisException("ReviewSnapshotExpired");
        if (!await db.Set<CrmBrand>().AnyAsync(b => b.Id == s.BrandId && b.UserId == s.UserId && b.WorkspaceId == s.WorkspaceId && b.Revision == s.BrandRevision, ct)) throw new AnalysisException("ReviewSnapshotStale");
        if (s.AnnotationHash != await AnnotationHash(db, s.WorkspaceId, s.BrandId, s.PostId, ct)) throw new AnalysisException("ReviewSnapshotStale");
        var items = JsonSerializer.Deserialize<ReviewSnapshotItem[]>(s.ItemsJson, Intelligence.Json)!; var ids = items.Select(i => i.ContentId).ToArray();
        var rows = await db.Contents.AsNoTracking().Where(c => ids.Contains(c.Id)).ToArrayAsync(ct); var map = rows.ToDictionary(c => c.Id, StringComparer.Ordinal);
        if (items.Any(i => !map.TryGetValue(i.ContentId, out var c) || !Intelligence.Available(c, DateTime.UtcNow) || ContentRevisions.Observation(c) != i.SourceRevision)) throw new AnalysisException("ReviewSnapshotStale");
        if (!map.TryGetValue(s.PostId, out var post) || post.Kind != "Post") throw new AnalysisException("ReviewSnapshotStale");
        return new(s, post, items.Where(i => !i.ContextOnly).Select(i => map[i.ContentId]).ToArray(), items.Where(i => i.ContextOnly && i.ContentId != post.Id).Select(i => map[i.ContentId]).ToArray());
    }
}
