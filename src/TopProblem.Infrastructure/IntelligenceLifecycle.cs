using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class IntelligenceLifecycle
{
    // Must participate in the caller's content mutation transaction. Coarse thread invalidation is deliberate for MVP.
    public static async Task InvalidateAsync(ProblemDbContext db, IQueryable<Content> targets, CancellationToken token)
    {
        var postIds = targets.Select(c => c.Kind == "Post" ? c.Id : c.PostId);
        var runs = db.AnalysisRuns.Where(r => postIds.Contains(r.PostId) && r.State != "Obsolete");
        await db.AnalysisUnits.Where(u => runs.Select(r => r.Id).Contains(u.RunId)).ExecuteDeleteAsync(token);
        await runs.ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Obsolete").SetProperty(r => r.ErrorCode, "ContentChanged")
            .SetProperty(r => r.LeaseUntilUtc, (DateTime?)null).SetProperty(r => r.UpdatedUtc, DateTime.UtcNow), token);
    }
    public static async Task InvalidatePostAsync(ProblemDbContext db, string postId, CancellationToken token) =>
        await InvalidateAsync(db, db.Contents.Where(c => c.Id == postId), token);
}
