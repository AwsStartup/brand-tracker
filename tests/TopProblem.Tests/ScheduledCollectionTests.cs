using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ScheduledCollectionTests
{
    [Fact]
    public void ScheduleValidationBoundsWorkAndRejectsUnsupportedTrendSources()
    {
        var valid=new ScheduleRequest("HN");CollectionSchedules.Validate(valid);
        CollectionSchedules.Validate(new("Reddit","reddit","startups","hot"));
        foreach(var bad in new[]{valid with {Name=""},valid with {Source="youtube"},valid with {Sort="hot"},valid with {Community="x"},
            valid with {IntervalMinutes=1},valid with {MaxPosts=11},valid with {MaxComments=201},valid with {MaxRequests=101},
            valid with {Source="reddit",Community="../x",Sort="top"}}) Assert.Throws<ArgumentException>(()=>CollectionSchedules.Validate(bad));
    }

    [SqlFact]
    public async Task SchedulePersistsChecksDeduplicatesAndNeverCreatesAiWork()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;
        var source=new FakeTrending {Ids=["101","102","103","101"]};var service=new CollectionSchedules(db,source,new(),new());
        var schedule=await service.CreateAsync(new("HN",MaxPosts:2),default);
        db.CrawlRuns.Add(new(){Source="hackernews",PostExternalId="101",State="Complete",IdempotencyKey="manual:101",RequestHash="test"});await db.SaveChangesAsync();
        var jobs=await service.CheckAsync(schedule.Id,default);Assert.Equal(2,jobs.Count);Assert.Equal(1,source.Calls);
        var check=await db.CollectionChecks.AsNoTracking().SingleAsync();Assert.Equal("Complete",check.State);
        Assert.Equal(3,check.Found);Assert.Equal(1,check.SkippedExisting);Assert.Equal(2,check.Queued);
        Assert.Equal(new[]{"102","103"},JsonSerializer.Deserialize<string[]>(check.SelectedIdsJson));
        Assert.Equal(0,await db.AnalysisRuns.CountAsync());Assert.Equal(0,await db.MentionEmbeddings.CountAsync());
        Assert.All(await db.CrawlRuns.Where(r=>r.State=="Queued").ToArrayAsync(),r=>{Assert.Equal(20,r.MaxComments);Assert.Equal(30,r.MaxRequests);});
        Assert.Empty(await service.CheckAsync(schedule.Id,default));Assert.Equal(1,source.Calls);
        await db.CollectionSchedules.Where(s=>s.Id==schedule.Id).ExecuteUpdateAsync(p=>p.SetProperty(s=>s.NextRunUtc,DateTime.UtcNow.AddMinutes(-1)));
        Assert.Empty(await service.CheckAsync(schedule.Id,default));Assert.Equal(2,source.Calls);Assert.Equal(3,await db.CrawlRuns.CountAsync());
        Assert.Equal(0,await db.AnalysisRuns.CountAsync());
    }

    [SqlFact]
    public async Task PauseDuringListingStopsQueuingAndReenableRespectsInterval()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var source=new FakeTrending {Ids=["101"]};
        var service=new CollectionSchedules(db,source,new(),new());var schedule=await service.CreateAsync(new("HN"),default);
        source.Callback=async()=>{await service.SetEnabledAsync(schedule.Id,false,default);};
        Assert.Empty(await service.CheckAsync(schedule.Id,default));Assert.Empty(await db.CrawlRuns.ToArrayAsync());
        Assert.Equal("Paused",(await db.CollectionChecks.AsNoTracking().SingleAsync()).State);
        Assert.True(await service.SetEnabledAsync(schedule.Id,true,default));
        Assert.Empty(await service.CheckAsync(schedule.Id,default));Assert.Equal(1,source.Calls);
    }

    [SqlFact]
    public async Task SourceFailureIsRecordedAndDoesNotRetryEveryMinute()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var source=new FakeTrending {Fail=true};
        var service=new CollectionSchedules(db,source,new(),new());var schedule=await service.CreateAsync(new("HN"),default);
        Assert.Empty(await service.CheckAsync(schedule.Id,default));Assert.Empty(await service.CheckAsync(schedule.Id,default));
        var check=await db.CollectionChecks.AsNoTracking().SingleAsync();Assert.Equal("Failed",check.State);Assert.Equal("SourceAccessDenied",check.ErrorCode);
        var stored=await db.CollectionSchedules.AsNoTracking().SingleAsync();Assert.Null(stored.LeaseUntilUtc);Assert.True(stored.NextRunUtc>DateTime.UtcNow.AddHours(5));
        Assert.Equal(1,source.Calls);Assert.Empty(await db.AnalysisRuns.ToArrayAsync());
    }

    [SqlFact]
    public async Task ActiveLeaseAndBacklogPreventMoreNetworkAndQueueWork()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var source=new FakeTrending {Ids=["999"]};
        var service=new CollectionSchedules(db,source,new(),new());var schedule=await service.CreateAsync(new("HN"),default);
        await db.CollectionSchedules.Where(s=>s.Id==schedule.Id).ExecuteUpdateAsync(p=>p.SetProperty(s=>s.LeaseUntilUtc,DateTime.UtcNow.AddMinutes(10)));
        Assert.Empty(await service.CheckAsync(schedule.Id,default));Assert.Equal(0,source.Calls);
        await db.CollectionSchedules.Where(s=>s.Id==schedule.Id).ExecuteUpdateAsync(p=>p.SetProperty(s=>s.LeaseUntilUtc,(DateTime?)null));
        db.CrawlRuns.AddRange(Enumerable.Range(0,50).Select(i=>new CrawlRun{Source="hackernews",PostExternalId=(100+i).ToString(),IdempotencyKey="test:"+i,RequestHash="test"}));await db.SaveChangesAsync();
        Assert.Empty(await service.CheckAsync(schedule.Id,default));Assert.Equal(0,source.Calls);
        Assert.Equal("BacklogFull",(await db.CollectionChecks.AsNoTracking().SingleAsync()).State);Assert.Equal(50,await db.CrawlRuns.CountAsync());
    }

    [Fact]
    public async Task HnListingsUseOfficialFixedEndpointAndNoOAuth()
    {
        var handler=new ScriptedHandler(RedditClientTests.Json("[101,102,103]"));
        var hn=new HackerNewsClient(new(new(handler),new RecordingDelay(),20),new());
        Assert.Equal(new[]{"101","102","103"},await hn.ListAsync("best",default));
        Assert.Equal("https://hacker-news.firebaseio.com/v0/beststories.json",Assert.Single(handler.Urls).ToString());Assert.All(handler.Authorization,Assert.Null);
        await Assert.ThrowsAsync<ArgumentException>(()=>hn.ListAsync("../x",default));
    }
    private sealed class FakeTrending : ITrendingPosts
    {
        public string[] Ids=[];public int Calls;public bool Fail;public Func<Task>? Callback;
        public async Task<string[]> ListAsync(CollectionSchedule s,CancellationToken ct)
        {Calls++;if(Callback!=null)await Callback();if(Fail)throw new SourceException("SourceAccessDenied");return Ids;}
    }
}
