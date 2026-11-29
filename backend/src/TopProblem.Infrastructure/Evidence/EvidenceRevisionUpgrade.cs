using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class EvidenceRevisionUpgrade
{
    // Upgrade only verifiably current legacy receipts; never revive obsolete or edited evidence.
    public static async Task<int> RunAsync(ProblemDbContext db, int maxContextChars, CancellationToken ct)
    {
        var ids = await db.AnalysisRuns.AsNoTracking().Where(r => r.State != "Obsolete").Select(r => r.Id).ToArrayAsync(ct);
        var upgraded = 0;
        foreach (var id in ids)
        {
            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var run = await db.AnalysisRuns.SingleAsync(r => r.Id == id, ct);
            var rows = await db.Contents.AsNoTracking().Where(c => c.Id == run.PostId || c.PostId == run.PostId).ToArrayAsync(ct);
            var now = DateTime.UtcNow;
            if (run.State == "Obsolete" || run.ContextHash != Intelligence.ThreadHash(rows, now, legacyRevision: true)) continue;
            var post = rows.SingleOrDefault(c => c.Id == run.PostId && c.Kind == "Post");
            if (post == null || !Intelligence.Available(post, now)) continue;
            var map = rows.ToDictionary(c => c.Id, StringComparer.Ordinal);
            var units = await db.AnalysisUnits.Where(u => u.RunId == id).ToArrayAsync(ct);
            if (units.Any(u => !map.TryGetValue(u.AnchorId, out var anchor) ||
                u.ContextHash != Intelligence.Context(anchor, post, map, now, maxContextChars, legacyRevision: true).Hash)) continue;
            foreach (var unit in units)
            {
                var context = Intelligence.Context(map[unit.AnchorId], post, map, now, maxContextChars);
                unit.ContextHash = context.Hash;
                unit.DependenciesJson = JsonSerializer.Serialize(context.Dependencies, Intelligence.Json);
            }
            run.ContextHash = Intelligence.ThreadHash(rows, now);
            await db.SaveChangesAsync(ct); await tx.CommitAsync(ct); upgraded++;
        }
        return upgraded;
    }
}
