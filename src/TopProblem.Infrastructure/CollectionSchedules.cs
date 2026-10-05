using System.Data;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record ScheduleRequest(string Name, string Source = "hackernews", string? Community = null, string Sort = "top",
    int IntervalMinutes = 360, int MaxPosts = 2, int MaxComments = 20, int MaxRequests = 30);
public interface ITrendingPosts { Task<string[]> ListAsync(CollectionSchedule schedule, CancellationToken ct); }
public sealed class TrendingPosts(HackerNewsClient hn, IRedditListingClient reddit) : ITrendingPosts
{
    public async Task<string[]> ListAsync(CollectionSchedule schedule, CancellationToken ct) => schedule.Source == "hackernews"
        ? await hn.ListAsync(schedule.Sort, ct)
        : (await reddit.FetchListingAsync(new(schedule.Community!, schedule.Sort, "day", 50), ct)).Posts.Select(p => p.Id).ToArray();
}

// No AI dependency: listing, deduplication, crawl queuing and audit history only.
public sealed class CollectionSchedules(ProblemDbContext db, ITrendingPosts trending, ConversationSourceOptions sources, RedditOptions reddit)
{
    public static void Validate(ScheduleRequest r)
    {
        if (string.IsNullOrWhiteSpace(r.Name) || r.Name.Trim().Length > 120 || r.IntervalMinutes is < 60 or > 10080 ||
            r.MaxPosts is < 1 or > 10 || r.MaxComments is < 1 or > 200 || r.MaxRequests is < 1 or > 100 ||
            (r.Source == "hackernews" ? r.Sort is not ("top" or "best" or "new") || !string.IsNullOrWhiteSpace(r.Community) :
             r.Source != "reddit" || r.Sort is not ("hot" or "top" or "new") || !Regex.IsMatch(r.Community ?? "", "^[A-Za-z0-9_]{2,32}$")))
            throw new ArgumentException("Invalid schedule: choose HN top/best/new or Reddit hot/top/new, interval 60–10080 minutes, 1–10 posts, 1–200 comments, 1–100 requests.");
    }
    public async Task<CollectionSchedule> CreateAsync(ScheduleRequest r, CancellationToken ct)
    {
        Validate(r); EnsureEnabled(r.Source);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        if (await db.CollectionSchedules.CountAsync(ct) >= 20) throw new ArgumentException("Maximum 20 schedules in this workspace.");
        var s = new CollectionSchedule { Name=r.Name.Trim(),Source=r.Source,Community=r.Community,Sort=r.Sort,
            IntervalMinutes=r.IntervalMinutes,MaxPosts=r.MaxPosts,MaxComments=r.MaxComments,MaxRequests=r.MaxRequests };
        db.CollectionSchedules.Add(s);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return s;
    }
    public async Task<bool> SetEnabledAsync(Guid id, bool enabled, CancellationToken ct)
    {
        var row=await db.CollectionSchedules.AsNoTracking().SingleOrDefaultAsync(s=>s.Id==id,ct);
        if(row==null)return false;
        if(enabled)EnsureEnabled(row.Source);
        return await db.CollectionSchedules.Where(s=>s.Id==id).ExecuteUpdateAsync(p=>p.SetProperty(s=>s.Enabled,enabled),ct)>0;
    }
    private void EnsureEnabled(string source)
    { if(source=="reddit" ? !reddit.IsConfigured : !sources.IsEnabled(source))throw new SourceException("SourceDisabled"); }

    public async Task<IReadOnlyList<Guid>> CheckAsync(Guid id, CancellationToken ct)
    {
        var now=DateTime.UtcNow;var lease=now.AddMinutes(15);
        var claimed=await db.CollectionSchedules.Where(s=>s.Id==id && s.Enabled && s.NextRunUtc<=now && (s.LeaseUntilUtc==null || s.LeaseUntilUtc<now))
            .ExecuteUpdateAsync(p=>p.SetProperty(s=>s.LeaseUntilUtc,lease).SetProperty(s=>s.NextRunUtc,s=>now.AddMinutes(s.IntervalMinutes)),ct);
        if(claimed==0)return [];
        var schedule=await db.CollectionSchedules.AsNoTracking().SingleAsync(s=>s.Id==id,ct);
        await db.CollectionChecks.Where(c=>c.ScheduleId==id && c.State=="Checking").ExecuteUpdateAsync(p=>p.SetProperty(c=>c.State,"Interrupted")
            .SetProperty(c=>c.FinishedUtc,now),ct);
        var check=new CollectionCheck{ScheduleId=id};db.CollectionChecks.Add(check);await db.SaveChangesAsync(ct);
        try
        {
            EnsureEnabled(schedule.Source);
            if(await db.CrawlRuns.CountAsync(r=>r.State=="Queued" || r.State=="Running",ct)>=50)
            {check.State="BacklogFull";return [];}
            var ids=(await trending.ListAsync(schedule,ct)).Distinct(StringComparer.Ordinal).Take(50).ToArray();
            if(ids.Any(post=>!Regex.IsMatch(post,schedule.Source=="hackernews"?"^[1-9][0-9]{0,17}$":"^[a-z0-9]{1,32}$")))throw new SourceException("UnexpectedSourceId");
            check.Found=ids.Length;
            await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
            // Read under the same transaction as queuing so a completed pause cannot enqueue more work.
            if(!await db.CollectionSchedules.AnyAsync(s=>s.Id==id && s.Enabled,ct)){check.State="Paused";await tx.CommitAsync(ct);return [];}
            var existing=await db.CrawlRuns.Where(r=>r.Source==schedule.Source && ids.Contains(r.PostExternalId)).Select(r=>r.PostExternalId).Distinct().ToArrayAsync(ct);
            var postKeys=ids.Select(post=>SourceIds.PostKey(schedule.Source,post)).ToArray();
            var stored=await db.Contents.Where(c=>postKeys.Contains(c.Id)).Select(c=>c.Id).ToArrayAsync(ct);
            var fresh=ids.Where(post=>!existing.Contains(post) && !stored.Contains(SourceIds.PostKey(schedule.Source,post))).ToArray();
            check.SkippedExisting=ids.Length-fresh.Length;
            var backlog=await db.CrawlRuns.CountAsync(r=>r.State=="Queued" || r.State=="Running",ct);
            var selected=fresh.Take(Math.Min(schedule.MaxPosts,Math.Max(0,50-backlog))).ToArray();
            var runs=selected.Select(post=>new CrawlRun{Source=schedule.Source,PostExternalId=post,MaxComments=schedule.MaxComments,MaxRequests=schedule.MaxRequests,
                IdempotencyKey=$"auto:{schedule.Source}:{post}",RequestHash=RedditParser.Hash(schedule.Source,post,"scheduled-no-ai")}).ToArray();
            db.CrawlRuns.AddRange(runs);check.Queued=runs.Length;check.SelectedIdsJson=JsonSerializer.Serialize(selected);
            check.State=backlog>=50?"BacklogFull":"Complete";check.FinishedUtc=DateTime.UtcNow;
            await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return runs.Select(r=>r.Id).ToArray();
        }
        catch(OperationCanceledException) when(ct.IsCancellationRequested){check.State="Interrupted";throw;}
        catch(Exception e) when(e is SourceException or HttpRequestException or JsonException or TaskCanceledException)
        {check.State="Failed";check.ErrorCode=e is SourceException source?source.Code:"SourceTransportFailure";return [];}
        catch {check.State="Failed";check.ErrorCode="ScheduleFailure";throw;}
        finally
        {
            // Persist only this audit row; do not accidentally save tracked crawl rows after a rollback.
            await db.CollectionChecks.Where(c=>c.Id==check.Id).ExecuteUpdateAsync(p=>p.SetProperty(c=>c.State,check.State).SetProperty(c=>c.ErrorCode,check.ErrorCode)
                .SetProperty(c=>c.Found,check.Found).SetProperty(c=>c.FinishedUtc,DateTime.UtcNow),CancellationToken.None);
            await db.CollectionSchedules.Where(s=>s.Id==id && s.LeaseUntilUtc==lease).ExecuteUpdateAsync(p=>p.SetProperty(s=>s.LeaseUntilUtc,(DateTime?)null),CancellationToken.None);
        }
    }
}
