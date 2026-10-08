using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class IntelligenceLifecycle
{
    // Must participate in the caller's content mutation transaction. Coarse thread invalidation is deliberate for MVP.
    public static async Task InvalidateAsync(ProblemDbContext db, IQueryable<Content> targets, CancellationToken token)
    {
        await InvalidateResearchAsync(db, targets, token);
        var postIds = targets.Select(c => c.Kind == "Post" ? c.Id : c.PostId);
        var runs = db.AnalysisRuns.Where(r => postIds.Contains(r.PostId) && r.State != "Obsolete");
        await db.AnalysisUnits.Where(u => runs.Select(r => r.Id).Contains(u.RunId)).ExecuteDeleteAsync(token);
        await runs.ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Obsolete").SetProperty(r => r.ErrorCode, "ContentChanged")
            .SetProperty(r => r.LeaseUntilUtc, (DateTime?)null).SetProperty(r => r.UpdatedUtc, DateTime.UtcNow), token);
    }

    // Research prompts include quality/engagement observations; keep their freshness stricter than text extraction.
    public static async Task InvalidateResearchAsync(ProblemDbContext db, IQueryable<Content> targets, CancellationToken token)
    {
        var postIds = targets.Select(c => c.Kind == "Post" ? c.Id : c.PostId);
        // Research answers and in-flight synthesis must not survive changes to their source conversations.
        var research = db.ResearchAnswerRuns.Where(r => postIds.Any(id => id != null && EF.Functions.Collate(r.PostKeys, "Latin1_General_100_BIN2").Contains("|" + id + "|")));
        var interruptedUsage = research.Where(r => r.State == "Running").Select(r => r.UsageId);
        await db.BusinessUsage.Where(u => interruptedUsage.Contains(u.Id)).ExecuteUpdateAsync(p => p.SetProperty(u => u.Refunded, true), token);
        await research.ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Stale").SetProperty(r => r.AnswerJson, (string?)null)
                .SetProperty(r => r.DependenciesJson, "[]"), token);
    }
    public static async Task InvalidatePostAsync(ProblemDbContext db, string postId, CancellationToken token) =>
        await InvalidateAsync(db, db.Contents.Where(c => c.Id == postId), token);
}
