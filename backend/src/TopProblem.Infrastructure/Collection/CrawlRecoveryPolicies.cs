using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class CrawlRecoveryPolicies
{
    public static async Task<CrawlRecoveryPolicySnapshot> ReadAsync(ProblemDbContext db, CancellationToken ct)
    {
        var row = await (from p in db.Set<SystemConfigPointer>().AsNoTracking()
                         join r in db.Set<SystemConfigRevision>().AsNoTracking() on new { p.Kind, p.Revision } equals new { r.Kind, r.Revision }
                         where p.Kind == "recovery" select new { r.Revision, r.ValuesJson }).SingleOrDefaultAsync(ct);
        return row == null ? new(0, new()) : new(row.Revision, JsonSerializer.Deserialize<CrawlRecoveryPolicy>(row.ValuesJson, Intelligence.Json)!);
    }

    public static async Task<DateTime> NowAsync(ProblemDbContext db, CancellationToken ct) => DateTime.SpecifyKind(
        await db.Database.SqlQueryRaw<DateTime>("SELECT SYSUTCDATETIME() AS Value").SingleAsync(ct), DateTimeKind.Utc);

    // Called under the execution lock. Never reinterpret a cycle that has already started.
    public static async Task PinAsync(ProblemDbContext db, CrawlRun run, DateTime now, CancellationToken ct)
    {
        if (run.RecoveryPolicyRevision.HasValue && run.RecoveryMaxAttempts.HasValue && run.RecoveryWindowMinutes.HasValue) return;
        var legacy = run.IdempotencyKey.StartsWith("live:", StringComparison.Ordinal) || run.RecoveryDeadlineUtc != null || run.ExecutionToken != null || run.RecoveryAttempts > 0 || run.NextAttemptUtc != null
            || run.State == "Running" || run.InitialFetched || run.RequestCount > 0;
        var snapshot = legacy ? new CrawlRecoveryPolicySnapshot(0, new()) : await ReadAsync(db, ct);
        run.RecoveryPolicyRevision = snapshot.Revision;
        run.RecoveryMaxAttempts = snapshot.Policy.MaxAutomaticAttempts;
        run.RecoveryWindowMinutes = snapshot.Policy.WindowMinutes;
        run.RecoveryDeadlineUtc ??= now.AddMinutes(snapshot.Policy.WindowMinutes);
    }

    public static async Task<RecoveryOperationsSnapshot> OperationsAsync(ProblemDbContext db, CancellationToken ct)
    {
        var now = await NowAsync(db, ct); var policy = await ReadAsync(db, ct);
        // Aggregate in SQL; no content, queries, IDs, tokens or cursor data leave this query.
        var rows = await db.CrawlRuns.AsNoTracking().Where(r => !r.IdempotencyKey.StartsWith("live:"))
            .Select(r => new { r.Source, Category = r.State == "Queued"
                ? r.NextAttemptUtc == null ? "queued" : r.NextAttemptUtc > now ? "deferred" : "due"
                : r.State == "Running" ? r.ExecutionToken == null || r.ExecutionLeaseUntilUtc == null ? "unconfirmed"
                    : r.ExecutionLeaseUntilUtc > now ? "running" : "expiredLease"
                : r.State == "Partial" ? "partial" : r.State == "Failed" ? "failed" : r.State == "Complete" ? "complete"
                : r.State == "Cancelled" ? "cancelled" : "other" })
            .GroupBy(r => new { r.Source, r.Category }).Select(g => new { g.Key.Source, g.Key.Category, Count = g.LongCount() }).ToArrayAsync(ct);
        RecoveryCounts Counts(IEnumerable<(string Category, long Count)> values)
        {
            var counts = values.GroupBy(x => x.Category).ToDictionary(g => g.Key, g => g.Sum(x => x.Count));
            long Get(string key) => counts.GetValueOrDefault(key);
            return new(counts.Values.Sum(), Get("queued"), Get("running"), Get("deferred"), Get("due"), Get("expiredLease"),
                Get("unconfirmed"), Get("partial"), Get("failed"), Get("complete"), Get("cancelled"), Get("other"));
        }
        return new(now, policy.Revision, policy.Policy, Counts(rows.Select(x => (x.Category, x.Count))),
            rows.GroupBy(x => x.Source).OrderBy(g => g.Key, StringComparer.Ordinal)
                .Select(g => new RecoverySourceCounts(g.Key, Counts(g.Select(x => (x.Category, x.Count))))).ToArray());
    }
}
