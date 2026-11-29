using System.Data;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record ScheduleRequest(string Name, string Source = "hackernews", string? Community = null, string Sort = "top",
    int IntervalMinutes = 360, int MaxPosts = 2, int MaxComments = 20, int MaxRequests = 30,
    string Mode = "listing", string? Query = null, string TimeRange = "all");
public interface ITrendingPosts { Task<string[]> ListAsync(CollectionSchedule schedule, CancellationToken ct); }
public sealed class TrendingPosts(HackerNewsClient hn, IRedditListingClient reddit) : ITrendingPosts
{
    public async Task<string[]> ListAsync(CollectionSchedule schedule, CancellationToken ct) => schedule.Source == "hackernews"
        ? await hn.ListAsync(schedule.Sort, ct)
        : (await reddit.FetchListingAsync(new(schedule.Community!, schedule.Sort, "day", 50), ct)).Posts.Select(p => p.Id).ToArray();
}

// No AI dependency: listing, deduplication, crawl queuing and audit history only.
public sealed class CollectionSchedules(ProblemDbContext db, ITrendingPosts trending, ConversationSourceOptions sources, RedditOptions reddit,
    ISocialSearch? search = null)
{
    public static void Validate(ScheduleRequest r)
    {
        if (string.IsNullOrWhiteSpace(r.Name) || r.Name.Trim().Length > 120 || r.IntervalMinutes is < 60 or > 10080 ||
            r.MaxPosts is < 1 or > 10 || r.MaxComments is < 1 or > 200 || r.MaxRequests is < 1 or > 100 ||
            (r.Mode == "topic" ? string.IsNullOrWhiteSpace(r.Query) || r.Query.Trim().Length > 250 ||
                !NativeSearchSpec.Supports(r.Source,r.Sort) || !NativeSearchSpec.SupportsTime(r.Source,r.TimeRange) || !string.IsNullOrWhiteSpace(r.Community) :
             r.Mode != "listing" || !string.IsNullOrWhiteSpace(r.Query) || r.TimeRange != "all" ||
             (r.Source == "hackernews" ? r.Sort is not ("top" or "best" or "new") || !string.IsNullOrWhiteSpace(r.Community) :
              r.Source != "reddit" || r.Sort is not ("hot" or "top" or "new") || !Regex.IsMatch(r.Community ?? "", "^[A-Za-z0-9_]{2,32}$"))))
            throw new ArgumentException("Lịch không hợp lệ: chọn danh sách HN/Reddit hoặc chủ đề và bộ lọc tìm kiếm của nền tảng; chu kỳ 60–10080 phút, 1–10 bài, 1–200 comment, 1–100 lượt tải.");
    }
    public async Task<CollectionSchedule> CreateAsync(ScheduleRequest r, CancellationToken ct)
    {
        Validate(r); EnsureEnabled(r.Source,r.Mode);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        if (await db.CollectionSchedules.CountAsync(ct) >= 20) throw new ArgumentException("Maximum 20 schedules in this workspace.");
        var s = new CollectionSchedule { Name=r.Name.Trim(),Source=r.Source,Community=r.Community,Sort=r.Sort,
            IntervalMinutes=r.IntervalMinutes,MaxPosts=r.MaxPosts,MaxComments=r.MaxComments,MaxRequests=r.MaxRequests,
            Mode=r.Mode,Query=r.Query?.Trim(),TimeRange=r.TimeRange };
        db.CollectionSchedules.Add(s);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return s;
    }
    public async Task<bool> SetEnabledAsync(Guid id, bool enabled, CancellationToken ct)
    {
        var row=await db.CollectionSchedules.AsNoTracking().SingleOrDefaultAsync(s=>s.Id==id,ct);
        if(row==null)return false;
        if(enabled)EnsureEnabled(row.Source,row.Mode);
        return await db.CollectionSchedules.Where(s=>s.Id==id).ExecuteUpdateAsync(p=>p.SetProperty(s=>s.Enabled,enabled),ct)>0;
    }
    public async Task<bool> DeleteAsync(Guid id, CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var row=await db.CollectionSchedules.SingleOrDefaultAsync(s=>s.Id==id,ct);
        if(row==null)return false;
        if(row.LeaseUntilUtc>DateTime.UtcNow)throw new SourceException("ScheduleBusy");
        db.CollectionSchedules.Remove(row);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return true;
    }
    private void EnsureEnabled(string source,string mode)
    {
        if(source=="reddit" ? mode=="listing" && !reddit.IsConfigured : !sources.IsEnabled(source))throw new SourceException("SourceDisabled");
        if(mode=="topic" && search?.CanSearch(source)!=true)throw new SourceException("NativeSearchDisabled");
    }

    // Scope is immutable: changing the topic/source needs a new schedule so old watches never leak into another topic.
    public async Task<bool> UpdateAsync(Guid id,ScheduleRequest r,CancellationToken ct)
    {
        Validate(r);
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var s=await db.CollectionSchedules.AsNoTracking().SingleOrDefaultAsync(s=>s.Id==id,ct);
        if(s==null)return false;
        if(s.LeaseUntilUtc>DateTime.UtcNow)throw new SourceException("ScheduleBusy");
        if(s.Source!=r.Source || s.Mode!=r.Mode || s.Query!=r.Query?.Trim() || s.Community!=r.Community)
            throw new ArgumentException("Tạo lịch mới để thay đổi nguồn, chủ đề hoặc subreddit; lịch cũ giữ riêng lịch sử và bài theo dõi.");
        if(s.Enabled)EnsureEnabled(s.Source,s.Mode);
        await db.CollectionSchedules.Where(s=>s.Id==id).ExecuteUpdateAsync(p=>p.SetProperty(s=>s.Name,r.Name.Trim())
            .SetProperty(s=>s.Sort,r.Sort).SetProperty(s=>s.TimeRange,r.TimeRange).SetProperty(s=>s.IntervalMinutes,r.IntervalMinutes)
            .SetProperty(s=>s.MaxPosts,r.MaxPosts).SetProperty(s=>s.MaxComments,r.MaxComments).SetProperty(s=>s.MaxRequests,r.MaxRequests)
            .SetProperty(s=>s.NextRunUtc,DateTime.UtcNow.AddMinutes(r.IntervalMinutes)),ct);
        await tx.CommitAsync(ct);return true;
    }

    public async Task<string> RequestNowAsync(Guid id,CancellationToken ct)
    {
        var now=DateTime.UtcNow;
        // One pending request and at least a minute between checks, even if users repeatedly click Run now.
        var changed=await db.CollectionSchedules.Where(s=>s.Id==id && s.Enabled && s.NextRunUtc>now &&
            (s.LeaseUntilUtc==null || s.LeaseUntilUtc<now) &&
            !db.CollectionChecks.Any(c=>c.ScheduleId==id && c.StartedUtc>now.AddMinutes(-1)))
            .ExecuteUpdateAsync(p=>p.SetProperty(s=>s.NextRunUtc,now),ct);
        if(changed>0)return "Queued";
        var row=await db.CollectionSchedules.AsNoTracking().SingleOrDefaultAsync(s=>s.Id==id,ct);
        return row==null?"NotFound":!row.Enabled?"Paused":"ScheduleBusy";
    }

    private async Task<Dictionary<string,string>> DiscoverAsync(CollectionSchedule schedule,CancellationToken ct)
    {
        using var deadline=CancellationTokenSource.CreateLinkedTokenSource(ct);deadline.CancelAfter(TimeSpan.FromMinutes(2));
        try
        {
            if(schedule.Mode!="topic")return (await trending.ListAsync(schedule,deadline.Token))
                .Distinct(StringComparer.Ordinal).Take(50).ToDictionary(id=>id,_=>"",StringComparer.Ordinal);
            var result=await search!.SearchAsync(schedule.Source,schedule.Query!,20,deadline.Token,schedule.Sort,schedule.TimeRange);
            if(result.Limitation!=null)throw new SourceException(result.Limitation);
            var found=new Dictionary<string,string>(StringComparer.Ordinal);
            foreach(var url in result.Urls.Take(20))
                try {found.TryAdd(SourceIds.Parse(schedule.Source,url),url);}catch(ArgumentException){}
            if(found.Count==0 && result.Urls.Length>0)throw new SourceException("NoSupportedPostUrls");
            return found;
        }
        catch(OperationCanceledException) when(!ct.IsCancellationRequested){throw new SourceException("ScheduleSearchTimeout");}
    }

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
            EnsureEnabled(schedule.Source,schedule.Mode);
            if(await db.CrawlRuns.CountAsync(r=>r.State=="Queued" || r.State=="Running",ct)>=50)
            {check.State="BacklogFull";return [];}
            Dictionary<string,string> discovered;
            try { discovered=await DiscoverAsync(schedule,ct); }
            catch(Exception e) when(!ct.IsCancellationRequested && e is SourceException or HttpRequestException or JsonException or TaskCanceledException)
            {
                // Listing failure must not stop an already-known post's independent refresh checkpoint.
                if(!await db.Set<ScheduledPost>().AnyAsync(w=>w.ScheduleId==id,ct))throw;
                discovered=new(StringComparer.Ordinal);check.ErrorCode=e is SourceException source?source.Code:"SourceTransportFailure";
            }
            var ids=discovered.Keys.ToArray();
            if(schedule.Mode=="listing" && ids.Any(post=>!Regex.IsMatch(post,schedule.Source=="hackernews"?"^[1-9][0-9]{0,17}$":"^[a-z0-9]{1,32}$")))throw new SourceException("UnexpectedSourceId");
            check.Found=ids.Length;
            await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
            // Read under the same transaction as queuing so a completed pause cannot enqueue more work.
            if(!await db.CollectionSchedules.AnyAsync(s=>s.Id==id && s.Enabled,ct)){check.State="Paused";await tx.CommitAsync(ct);return [];}
            var work = await ScheduledObservationPlanner.PlanAsync(db, schedule, ids, now, schedule.MaxPosts, ct,discovered);
            check.SkippedExisting=ids.Count(post=>!work.ExternalIds.Contains(post));
            check.Queued=work.RunIds.Length;check.SelectedIdsJson=JsonSerializer.Serialize(work.ExternalIds);
            check.RefreshQueued=work.Refresh;check.Continued=work.Continue;check.Retried=work.Retry;check.Blocked=work.Blocked;check.Monitored=work.Monitored;
            check.State=work.BacklogFull?"BacklogFull":check.ErrorCode!=null?"Partial":"Complete";check.FinishedUtc=DateTime.UtcNow;
            await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return work.RunIds;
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
