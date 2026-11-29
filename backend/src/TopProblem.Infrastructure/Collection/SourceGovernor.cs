using System.Data;
using System.Diagnostics;
using System.Text.Json;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class SourceGovernorRules
{
    public static readonly string[] Sources = ["facebook", "threads", "tiktok", "youtube", "hackernews", "reddit-archive"];
    public static readonly string[] Outcomes = ["Success", "NoResults", "RateLimited", "AccessDenied", "Challenge", "LoginRequired", "SessionInvalid", "Timeout", "Unavailable"];

    public static SourceGateSnapshot Snapshot(SourceGateState row, DateTime now)
    {
        var state = "Ready"; DateTime? until = null; string? reason = null;
        if (row.PauseUntilUtc > now) { state = "CoolingDown"; until = row.PauseUntilUtc; reason = row.PauseReason; }
        else if (row.LeaseUntilUtc > now) { state = "Busy"; until = row.LeaseUntilUtc; reason = "SourceBusy"; }
        else if (row.NextAllowedUtc > now) { state = "CoolingDown"; until = row.NextAllowedUtc; reason = "SourcePacing"; }
        else if (row.LastObservedUtc == null) state = "Unobserved";
        return new(row.Source, state, until, reason, row.LastObservedUtc, row.LastOutcome, row.ObservedOperations,
            row.RateLimitedOperations, row.DeniedOperations, row.ChallengeOperations);
    }

    public static DateTime? PauseUntil(string outcome, DateTime now, DateTime? retryAfter, SourceGovernorPolicy policy)
    {
        var seconds = outcome switch { "RateLimited" => policy.RateLimitCooldownSeconds,
            "AccessDenied" => policy.AccessDeniedCooldownSeconds, "Challenge" => policy.ChallengeCooldownSeconds,
            "LoginRequired" or "SessionInvalid" => policy.AccessDeniedCooldownSeconds, _ => 0 };
        if (seconds == 0) return outcome == "Unavailable" && retryAfter > now ? retryAfter : null;
        var until = now.AddSeconds(seconds);
        // Preserve a longer server Retry-After rather than shortening it to our default.
        return retryAfter > until ? retryAfter : until;
    }
}

// A SQL application lock protects each source row. An expiring token fences stale completions.
// Browser searches hold one permit for <=50s; HTTP requests have a 30s transport timeout.
public sealed class SourceGovernor(Func<ProblemDbContext> createDb) : ISourceGovernor
{
    public static async Task<SourceGovernorPolicy> PolicyAsync(ProblemDbContext db, CancellationToken ct)
    {
        var json = await (from p in db.Set<SystemConfigPointer>().AsNoTracking()
                          join r in db.Set<SystemConfigRevision>().AsNoTracking() on new { p.Kind, p.Revision } equals new { r.Kind, r.Revision }
                          where p.Kind == "collection" select r.ValuesJson).SingleOrDefaultAsync(ct);
        return json == null ? new() : JsonSerializer.Deserialize<SourceGovernorPolicy>(json, Intelligence.Json)!;
    }

    private static async Task<DateTime> NowAsync(ProblemDbContext db, CancellationToken ct) => DateTime.SpecifyKind(
        await db.Database.SqlQueryRaw<DateTime>("SELECT SYSUTCDATETIME() AS Value").SingleAsync(ct), DateTimeKind.Utc);

    private static Task LockAsync(ProblemDbContext db, string source, CancellationToken ct)
    {
        var resource = "collection-source:" + source;
        return db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @r int; EXEC @r=sp_getapplock @Resource={resource},@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=2000; IF @r<0 THROW 51002,'Source gate busy',1;", ct);
    }

    public async Task<SourcePermit> AcquireAsync(string source, CancellationToken ct)
    {
        if (!SourceGovernorRules.Sources.Contains(source, StringComparer.Ordinal)) throw new ArgumentException("Unknown governed source.");
        var elapsed = Stopwatch.StartNew();
        try
        {
            while (true)
            {
                ct.ThrowIfCancellationRequested();
                await using var db = createDb();
                await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
                await LockAsync(db, source, ct);
                var now = await NowAsync(db, ct);
                var row = await db.Set<SourceGateState>().SingleOrDefaultAsync(x => x.Source == source, ct);
                row ??= new() { Source = source };
                var snapshot = SourceGovernorRules.Snapshot(row, now);
                if (snapshot.State is "Ready" or "Unobserved")
                {
                    var policy = await PolicyAsync(db, ct);
                    row.LeaseToken = Guid.NewGuid(); row.LeaseUntilUtc = now.AddSeconds(90);
                    if (db.Entry(row).State == EntityState.Detached) db.Add(row);
                    await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
                    return new Permit(this, source, row.LeaseToken.Value, policy);
                }
                await tx.CommitAsync(ct);
                var wait = snapshot.NotBeforeUtc!.Value - now;
                if (snapshot.State == "Busy" || wait > TimeSpan.FromSeconds(30) - elapsed.Elapsed)
                    throw new SourceException(snapshot.State == "Busy" ? "SourceBusy" : "SourceCoolingDown") { RetryAfterUtc = snapshot.NotBeforeUtc };
                await Task.Delay(wait > TimeSpan.Zero ? wait : TimeSpan.FromMilliseconds(20), ct);
            }
        }
        catch (SqlException) { throw new SourceException("SourceGovernorUnavailable"); }
    }

    public async Task<SourceGateSnapshot[]> ReadAsync(CancellationToken ct)
    {
        await using var db = createDb(); var now = await NowAsync(db, ct);
        var rows = await db.Set<SourceGateState>().AsNoTracking().ToDictionaryAsync(x => x.Source, ct);
        return SourceGovernorRules.Sources.Select(source => SourceGovernorRules.Snapshot(rows.GetValueOrDefault(source) ?? new() { Source = source }, now)).ToArray();
    }

    private async Task CompleteAsync(string source, Guid token, SourceGovernorPolicy policy, string? outcome, DateTime? retryAfter)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5)); var ct = timeout.Token;
        await using var db = createDb(); await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        await LockAsync(db, source, ct);
        var row = await db.Set<SourceGateState>().SingleAsync(x => x.Source == source, ct);
        // Another worker may own a new lease after a crashed/stalled caller expired.
        if (row.LeaseToken != token) { await tx.CommitAsync(ct); return; }
        var now = await NowAsync(db, ct);
        row.LeaseToken = null; row.LeaseUntilUtc = null;
        if (outcome != null)
        {
            row.NextAllowedUtc = now.AddSeconds(60d / policy.RequestsPerMinute);
            var pause = SourceGovernorRules.PauseUntil(outcome, now, retryAfter, policy);
            if (pause > row.PauseUntilUtc || pause.HasValue && row.PauseUntilUtc == null) { row.PauseUntilUtc = pause; row.PauseReason = outcome; }
            row.LastObservedUtc = now; row.LastOutcome = outcome; row.ObservedOperations++;
            if (outcome == "RateLimited") row.RateLimitedOperations++;
            if (outcome == "AccessDenied") row.DeniedOperations++;
            if (outcome == "Challenge") row.ChallengeOperations++;
        }
        await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
    }

    private sealed class Permit(SourceGovernor owner, string source, Guid token, SourceGovernorPolicy policy) : SourcePermit
    {
        private string? outcome; private DateTime? retryAfter; private int disposed;
        public override void Observe(string value, DateTime? until = null)
        {
            if (!SourceGovernorRules.Outcomes.Contains(value, StringComparer.Ordinal)) throw new ArgumentException("Unknown source outcome.");
            outcome = value; retryAfter = until;
        }
        public override async ValueTask DisposeAsync()
        {
            if (Interlocked.Exchange(ref disposed, 1) == 0) await owner.CompleteAsync(source, token, policy, outcome, retryAfter);
        }
    }
}
