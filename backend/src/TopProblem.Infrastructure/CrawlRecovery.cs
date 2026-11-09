using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class CrawlRecovery
{
    public static async Task<Guid[]> DueAsync(ProblemDbContext db, CancellationToken ct)
    {
        var now = DateTime.SpecifyKind(await db.Database.SqlQueryRaw<DateTime>("SELECT SYSUTCDATETIME() AS Value").SingleAsync(ct), DateTimeKind.Utc);
        var policy = await CrawlRecoveryPolicies.ReadAsync(db, ct);
        // Lease-unaware legacy workers cannot be safely replayed automatically after a deployment.
        await db.CrawlRuns.Where(r => !r.IdempotencyKey.StartsWith("live:") && r.State == "Running" && r.ExecutionToken == null && r.UpdatedUtc < now.AddMinutes(-10))
            .ExecuteUpdateAsync(p => p.SetProperty(r => r.State, r => r.InitialFetched ? "Partial" : "Failed")
                .SetProperty(r => r.ErrorCode, "CrawlInterrupted").SetProperty(r => r.UpdatedUtc, now), ct);
        return await db.CrawlRuns.AsNoTracking().Where(r => !r.IdempotencyKey.StartsWith("live:") &&
            (r.State == "Queued" && (r.NextAttemptUtc != null && r.NextAttemptUtc <= now || r.NextAttemptUtc == null && r.UpdatedUtc < now.AddMinutes(-2)) ||
             r.State == "Running" && r.ExecutionToken != null && r.ExecutionLeaseUntilUtc <= now))
            .OrderBy(r => r.NextAttemptUtc ?? r.UpdatedUtc).Take(policy.Policy.MaintenanceBatchSize).Select(r => r.Id).ToArrayAsync(ct);
    }

    public static object Status(CrawlRun run)
    {
        int? Count(string json) { try { using var doc = JsonDocument.Parse(json); return doc.RootElement.ValueKind == JsonValueKind.Array ? doc.RootElement.GetArrayLength() : null; } catch (JsonException) { return null; } }
        string? post = null; try { post = SourceIds.PostKey(run.Source, run.PostExternalId); } catch (ArgumentException) { }
        return new { run.Id, run.Source, State = run.State == "Queued" && run.NextAttemptUtc != null ? "Deferred" : run.State,
            run.PostExternalId, PostId = post, run.InitialFetched, run.ObservedComments, run.RequestCount, run.MaxRequests, run.MaxComments,
            run.ErrorCode, run.CancelRequested, run.CreatedUtc, run.UpdatedUtc, run.NextAttemptUtc, run.RecoveryAttempts, run.RecoveryDeadlineUtc, run.RecoveryReason,
            MaxRecoveryAttempts = run.RecoveryMaxAttempts ?? CrawlExecutionLease.MaxRecoveryAttempts,
            run.RecoveryPolicyRevision, run.RecoveryWindowMinutes, IsLive = run.IdempotencyKey.StartsWith("live:", StringComparison.Ordinal),
            Pending = Count(run.PendingJson), Unresolved = Count(run.UnavailableJson) };
    }
}
