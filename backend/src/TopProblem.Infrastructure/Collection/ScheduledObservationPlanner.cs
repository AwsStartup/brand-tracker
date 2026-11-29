using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record ScheduledWork(Guid[] RunIds, string[] ExternalIds, int Refresh, int Continue, int Retry, int Blocked, int Monitored, bool BacklogFull);

public static class ScheduledObservationPlanner
{
    public const int MaxWatches = 200;
    public const int MaxContinuations = 10;
    public const int MaxRetries = 3;
    public const int MaxStoredComments = 5000;
    private static readonly HashSet<string> Retryable = new(StringComparer.Ordinal) {
        "SourceTransportFailure", "SourceRetryExhausted", "TransportFailure", "HttpRequestFailure"
    };

    // Called within the schedule's serializable queue transaction; no network or AI calls here.
    public static async Task<ScheduledWork> PlanAsync(ProblemDbContext db, CollectionSchedule schedule, string[] discovered, DateTime now, int slots, CancellationToken ct,
        IReadOnlyDictionary<string,string>? urls = null)
    {
        await db.Database.ExecuteSqlRawAsync("DECLARE @r int; EXEC @r=sp_getapplock @Resource='scheduled-observation-queue', @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000; IF @r<0 THROW 51001,'Schedule queue busy',1;", ct);
        var backlog = await db.CrawlRuns.CountAsync(r => r.State == "Queued" || r.State == "Running", ct);
        slots = Math.Min(slots, Math.Max(0, 50 - backlog));
        var watches = await db.Set<ScheduledPost>().Where(w => w.ScheduleId == schedule.Id).ToListAsync(ct);
        foreach (var id in discovered.Where(id => watches.All(w => w.ExternalId != id)).Take(Math.Max(0, MaxWatches - watches.Count)))
        {
            var watch = new ScheduledPost { ScheduleId = schedule.Id, ExternalId = id, NextDueUtc = now };
            watches.Add(watch); db.Set<ScheduledPost>().Add(watch);
        }
        var keys = watches.Select(w => w.ExternalId).ToArray();
        var runs = await db.CrawlRuns.AsNoTracking().Where(r => r.Source == schedule.Source && keys.Contains(r.PostExternalId))
            .OrderByDescending(r => r.CreatedUtc).ThenByDescending(r => r.Id).ToArrayAsync(ct);
        var runIds = runs.Select(r=>r.Id).ToArray();
        var sharedLimits = await db.Set<ScheduledPost>().AsNoTracking().Where(w=>w.LastRunId!=null && runIds.Contains(w.LastRunId.Value))
            .GroupBy(w=>w.LastRunId).Select(g=>new {Id=g.Key,Continued=g.Sum(w=>w.Continuations),Retried=g.Sum(w=>w.Retries)}).ToArrayAsync(ct);
        var sourceKeys = keys.Select(id => SourceIds.PostKey(schedule.Source, id)).ToArray();
        var posts = await db.Contents.AsNoTracking().Where(c => sourceKeys.Contains(c.Id)).ToDictionaryAsync(c => c.Id, ct);
        var ranks=discovered.Distinct(StringComparer.Ordinal).Select((id,rank)=>new{id,rank}).ToDictionary(x=>x.id,x=>x.rank,StringComparer.Ordinal);
        var selected = new List<Guid>(); var selectedPosts = new List<string>(); var refresh = 0; var continued = 0; var retried = 0;
        foreach (var watch in watches.OrderBy(w => w.NextDueUtc).ThenBy(w=>ranks.GetValueOrDefault(w.ExternalId,int.MaxValue)).ThenBy(w => w.ExternalId, StringComparer.Ordinal))
        {
            var history = runs.Where(r => r.PostExternalId == watch.ExternalId).ToArray();
            if (history.Any(r => r.State is "Queued" or "Running")) continue;
            var latest = history.FirstOrDefault(); var postKey = SourceIds.PostKey(schedule.Source, watch.ExternalId);
            var limits = sharedLimits.SingleOrDefault(x=>x.Id==latest?.Id);
            posts.TryGetValue(postKey, out var post);
            if (post?.Availability is "Suppressed" or "Deleted" or "Removed") { watch.StopReason = "SourceUnavailableOrSuppressed"; continue; }
            // A new manual run can resolve a blocked watch. Its terminal state is still checked below.
            if (latest != null && latest.Id != watch.LastRunId)
            { watch.LastRunId = latest.Id; watch.StopReason = null; watch.Continuations = 0; watch.Retries = 0; }
            if (watch.StopReason != null) continue;
            var action = "discover"; var due = watch.NextDueUtc;
            if (latest != null)
            {
                if (latest.CancelRequested || latest.State == "Cancelled") { watch.StopReason = "CancelledByUser"; continue; }
                if (latest.State == "Complete")
                {
                    action = "refresh"; due = latest.UpdatedUtc.AddMinutes(schedule.IntervalMinutes);
                }
                else if (latest.State == "Partial" && latest.ErrorCode is "CommentBudget" or "RequestBudget")
                {
                    action = "continue";
                    if (Math.Max(watch.Continuations,limits?.Continued??0) >= MaxContinuations || latest.RequestCount > 1000 - schedule.MaxRequests ||
                        latest.ErrorCode == "CommentBudget" && latest.MaxComments >= MaxStoredComments)
                    { watch.StopReason = "ContinuationLimit"; continue; }
                    if (latest.InitialFetched && (schedule.Source == "reddit" ? latest.PendingJson == "[]" && latest.UnavailableJson == "[]" : latest.PendingJson == "[]"))
                    { watch.StopReason = "MissingCheckpoint"; continue; }
                    due = latest.UpdatedUtc.AddMinutes(schedule.IntervalMinutes);
                }
                else if (latest.State is "Failed" or "Partial" && Retryable.Contains(latest.ErrorCode ?? ""))
                {
                    action = "retry";
                    var retries = Math.Max(watch.Retries,limits?.Retried??0);
                    if (retries >= MaxRetries || latest.RequestCount > 1000 - schedule.MaxRequests)
                    { watch.StopReason = "RetryLimit"; continue; }
                    due = latest.UpdatedUtc.AddMinutes(Math.Min(10080, schedule.IntervalMinutes * Math.Pow(2, retries)));
                }
                else { watch.StopReason = latest.ErrorCode ?? "ManualReviewRequired"; continue; }
            }
            else if (post != null) { action = "refresh"; due = post.RetrievedUtc.AddMinutes(schedule.IntervalMinutes); }
            watch.NextDueUtc = due;
            if (due > now || selected.Count >= slots) continue;
            CrawlRun run;
            if (action is "continue" or "retry")
            {
                // Resume the original receipt: preserve initial-fetch flag, cursor, pending frontier and request totals.
                run = await db.CrawlRuns.SingleAsync(r => r.Id == latest!.Id, ct);
                run.State = "Queued"; run.ErrorCode = null; run.UpdatedUtc = now;
                run.MaxRequests = run.RequestCount + schedule.MaxRequests;
                var stored = await db.Contents.CountAsync(c => c.PostId == postKey && c.Kind == "Comment", ct);
                run.MaxComments = Math.Min(MaxStoredComments, Math.Max(stored, run.ObservedComments) + schedule.MaxComments);
                if (action == "continue")
                {
                    watch.Continuations++; continued++;
                }
                else { watch.Retries++; retried++; }
            }
            else
            {
                var stored = await db.Contents.CountAsync(c => c.PostId == postKey && c.Kind == "Comment", ct);
                run = new CrawlRun { Source = schedule.Source, PostExternalId = watch.ExternalId,
                    MaxComments = Math.Min(MaxStoredComments, stored + schedule.MaxComments), MaxRequests = schedule.MaxRequests,
                    SourceUrl = urls?.GetValueOrDefault(watch.ExternalId) is {Length:>0} url ? url : latest?.SourceUrl ?? post?.Permalink,
                    Topic = latest?.Topic ?? schedule.Query,
                    IdempotencyKey = "auto:" + schedule.Id.ToString("N") + ":" + Guid.NewGuid().ToString("N"),
                    RequestHash = RedditParser.Hash(schedule.Source, watch.ExternalId, action, "scheduled-no-ai") };
                db.CrawlRuns.Add(run); watch.LastRunId = run.Id; watch.Continuations = 0; watch.Retries = 0;
                if (action == "refresh") refresh++;
            }
            watch.NextDueUtc = now.AddMinutes(schedule.IntervalMinutes);
            selected.Add(run.Id); selectedPosts.Add(watch.ExternalId);
        }
        return new(selected.ToArray(), selectedPosts.ToArray(), refresh, continued, retried, watches.Count(w => w.StopReason != null), watches.Count, backlog >= 50);
    }
}
