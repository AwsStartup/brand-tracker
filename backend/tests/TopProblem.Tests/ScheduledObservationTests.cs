using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ScheduledObservationTests
{
    private sealed class Listing : ITrendingPosts
    {
        public string[] Ids = ["101"]; public bool Fail;
        public Task<string[]> ListAsync(CollectionSchedule schedule, CancellationToken ct) =>
            Fail ? Task.FromException<string[]>(new SourceException("SourceAccessDenied")) : Task.FromResult(Ids);
    }
    private static Task Due(ProblemDbContext db, Guid id) => db.CollectionSchedules.Where(s=>s.Id==id)
        .ExecuteUpdateAsync(p=>p.SetProperty(s=>s.NextRunUtc,DateTime.UtcNow.AddMinutes(-1)));
    private static Task EndRun(ProblemDbContext db, Guid id, string state, string? error=null) => db.CrawlRuns.Where(r=>r.Id==id)
        .ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,state).SetProperty(r=>r.ErrorCode,error).SetProperty(r=>r.UpdatedUtc,DateTime.UtcNow.AddDays(-3)));

    [SqlFact] public async Task CompletedPostIsRefreshedAfterLeavingTrendListAndRespectsInterval()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var listing=new Listing();var service=new CollectionSchedules(db,listing,new(),new());
        var s=await service.CreateAsync(new("watch",IntervalMinutes:60),default);
        var first=Assert.Single(await service.CheckAsync(s.Id,default));
        await EndRun(db,first,"Complete");await Due(db,s.Id);db.ChangeTracker.Clear();listing.Ids=[];
        var next=Assert.Single(await service.CheckAsync(s.Id,default));Assert.NotEqual(first,next);
        var run=await db.CrawlRuns.AsNoTracking().SingleAsync(r=>r.Id==next);
        Assert.False(run.InitialFetched);Assert.Null(run.CursorJson);Assert.Equal(0,run.RequestCount);
        var audit=await db.CollectionChecks.AsNoTracking().OrderByDescending(c=>c.StartedUtc).FirstAsync();
        Assert.Equal(1,audit.RefreshQueued);Assert.Equal(0,audit.Found);Assert.Equal(1,audit.Monitored);
        await db.CrawlRuns.Where(r=>r.Id==next).ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Complete").SetProperty(r=>r.UpdatedUtc,DateTime.UtcNow));
        await Due(db,s.Id);db.ChangeTracker.Clear();Assert.Empty(await service.CheckAsync(s.Id,default));
        Assert.Empty(await db.AnalysisRuns.ToArrayAsync());Assert.Empty(await db.ResearchAnswerRuns.ToArrayAsync());
    }

    [SqlFact] public async Task PartialRunResumesSameReceiptWithCheckpointAndAdditionalBoundedBudget()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var listing=new Listing();var service=new CollectionSchedules(db,listing,new(),new());
        var s=await service.CreateAsync(new("watch",IntervalMinutes:60,MaxComments:20,MaxRequests:5),default);
        var id=Assert.Single(await service.CheckAsync(s.Id,default));
        await db.CrawlRuns.Where(r=>r.Id==id).ExecuteUpdateAsync(p=>p.SetProperty(r=>r.InitialFetched,true)
            .SetProperty(r=>r.CursorJson,"checkpoint").SetProperty(r=>r.PendingJson,"[{}]").SetProperty(r=>r.RequestCount,5).SetProperty(r=>r.ObservedComments,20));
        await EndRun(db,id,"Partial","CommentBudget");await Due(db,s.Id);db.ChangeTracker.Clear();listing.Ids=[];
        Assert.Equal(id,Assert.Single(await service.CheckAsync(s.Id,default)));
        var run=await db.CrawlRuns.AsNoTracking().SingleAsync();Assert.True(run.InitialFetched);Assert.Equal("checkpoint",run.CursorJson);
        Assert.Equal(40,run.MaxComments);Assert.Equal(10,run.MaxRequests);Assert.Equal(5,run.RequestCount);
        Assert.Equal(1,(await db.Set<ScheduledPost>().AsNoTracking().SingleAsync()).Continuations);
        await EndRun(db,id,"Partial","CommentBudget");
        await db.Set<ScheduledPost>().ExecuteUpdateAsync(p=>p.SetProperty(w=>w.Continuations,10));
        await Due(db,s.Id);db.ChangeTracker.Clear();Assert.Empty(await service.CheckAsync(s.Id,default));
        Assert.Equal("ContinuationLimit",(await db.Set<ScheduledPost>().AsNoTracking().SingleAsync()).StopReason);
    }

    [SqlFact] public async Task TransientFailuresBackOffAndStopAfterThreeRetries()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var service=new CollectionSchedules(db,new Listing(),new(),new());
        var s=await service.CreateAsync(new("retry",IntervalMinutes:60),default);var id=Assert.Single(await service.CheckAsync(s.Id,default));
        await db.CrawlRuns.Where(r=>r.Id==id).ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Failed").SetProperty(r=>r.ErrorCode,"SourceTransportFailure").SetProperty(r=>r.UpdatedUtc,DateTime.UtcNow));
        await Due(db,s.Id);db.ChangeTracker.Clear();Assert.Empty(await service.CheckAsync(s.Id,default));
        for(var attempt=1;attempt<=3;attempt++)
        {
            await EndRun(db,id,"Failed","SourceTransportFailure");await Due(db,s.Id);db.ChangeTracker.Clear();
            Assert.Equal(id,Assert.Single(await service.CheckAsync(s.Id,default)));
            Assert.Equal(attempt,(await db.Set<ScheduledPost>().AsNoTracking().SingleAsync()).Retries);
        }
        await EndRun(db,id,"Failed","SourceTransportFailure");await Due(db,s.Id);db.ChangeTracker.Clear();
        Assert.Empty(await service.CheckAsync(s.Id,default));Assert.Equal("RetryLimit",(await db.Set<ScheduledPost>().AsNoTracking().SingleAsync()).StopReason);
        Assert.Single(await db.CrawlRuns.ToArrayAsync());
    }

    [SqlFact] public async Task AccessDenialAndCancellationStayBlockedAndManualSuccessCanRecover()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var service=new CollectionSchedules(db,new Listing(),new(),new());
        var s=await service.CreateAsync(new("blocked",IntervalMinutes:60),default);var id=Assert.Single(await service.CheckAsync(s.Id,default));
        await EndRun(db,id,"Failed","PublicJsonAccessDenied");await Due(db,s.Id);db.ChangeTracker.Clear();
        Assert.Empty(await service.CheckAsync(s.Id,default));Assert.Equal("PublicJsonAccessDenied",(await db.Set<ScheduledPost>().AsNoTracking().SingleAsync()).StopReason);
        db.CrawlRuns.Add(new(){Source="hackernews",PostExternalId="101",State="Complete",IdempotencyKey="manual-recovery",CreatedUtc=DateTime.UtcNow,UpdatedUtc=DateTime.UtcNow.AddDays(-1)});
        await db.SaveChangesAsync();await Due(db,s.Id);db.ChangeTracker.Clear();
        var recovered=Assert.Single(await service.CheckAsync(s.Id,default));
        await EndRun(db,recovered,"Cancelled");await Due(db,s.Id);db.ChangeTracker.Clear();
        Assert.Empty(await service.CheckAsync(s.Id,default));Assert.Equal("CancelledByUser",(await db.Set<ScheduledPost>().AsNoTracking().SingleAsync()).StopReason);
    }

    [SqlFact] public async Task ListingFailureDoesNotStopKnownPostRefreshAndOverlappingSchedulesCannotDuplicateActiveRun()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var listing=new Listing();var service=new CollectionSchedules(db,listing,new(),new());
        var s=await service.CreateAsync(new("a",IntervalMinutes:60),default);var id=Assert.Single(await service.CheckAsync(s.Id,default));
        var other=await service.CreateAsync(new("b",IntervalMinutes:60),default);
        Assert.Empty(await service.CheckAsync(other.Id,default));
        await EndRun(db,id,"Complete");await Due(db,s.Id);db.ChangeTracker.Clear();listing.Fail=true;
        Assert.Single(await service.CheckAsync(s.Id,default));
        var audit=await db.CollectionChecks.AsNoTracking().OrderByDescending(c=>c.StartedUtc).FirstAsync();
        Assert.Equal("Partial",audit.State);Assert.Equal("SourceAccessDenied",audit.ErrorCode);Assert.Equal(1,audit.RefreshQueued);
        await Due(db,other.Id);db.ChangeTracker.Clear();Assert.Empty(await service.CheckAsync(other.Id,default));
        Assert.Single(await db.CrawlRuns.Where(r=>r.State=="Queued").ToArrayAsync());
    }

    private sealed class Feed : IConversationSource
    {
        public string Name=>"hackernews";public int Generation;public List<string?> Cursors=[];
        public Task<SourcePage> FetchAsync(string postId,string? cursor,RequestBudget budget,CancellationToken ct)
        {
            budget.Take();Cursors.Add(cursor);var now=DateTime.UtcNow;var postKey=SourceIds.PostKey(Name,postId);
            Content Row(string id,string? parent=null)=>new(){Id=id==postId?postKey:"hackernews:"+id,ExternalId=id,Source=Name,Kind=id==postId?"Post":"Comment",PostId=postKey,
                ParentId=parent,Body="Nội dung "+id,Score=Generation,RetrievedUtc=now,ExpiresUtc=now.AddDays(1)};
            return Task.FromResult(Generation==0?new SourcePage([Row(postId),Row("201",postKey)],null):
                new SourcePage([Row(postId),Row("201",postKey),Row("202","hackernews:201")],null));
        }
    }
    [SqlFact] public async Task ScheduledRefreshActuallyStoresNewReplyAndUpdatesMetricsWithoutDuplicatingContent()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;var service=new CollectionSchedules(db,new Listing(),new(),new());
        var s=await service.CreateAsync(new("refresh",IntervalMinutes:60,MaxComments:1),default);
        var feed=new Feed();var collector=new SourceCollector(db,new ContentStore(db,new()),[feed],NullLogger<SourceCollector>.Instance);
        var first=Assert.Single(await service.CheckAsync(s.Id,default));await collector.CollectAsync(first,default);
        await EndRun(db,first,"Complete");await Due(db,s.Id);db.ChangeTracker.Clear();feed.Generation=1;
        var next=Assert.Single(await service.CheckAsync(s.Id,default));await collector.CollectAsync(next,default);db.ChangeTracker.Clear();
        Assert.Equal(3,await db.Contents.CountAsync());Assert.Equal("hackernews:201",(await db.Contents.SingleAsync(c=>c.Id=="hackernews:202")).ParentId);
        Assert.Equal(1,(await db.Contents.SingleAsync(c=>c.Id=="hackernews:201")).Score);
        Assert.Equal("Complete",(await db.CrawlRuns.SingleAsync(r=>r.Id==next)).State);
        Assert.All(feed.Cursors,Assert.Null);Assert.Equal(5,await db.MetricSnapshots.CountAsync());
        Assert.Empty(await db.AnalysisRuns.ToArrayAsync());
    }
}
