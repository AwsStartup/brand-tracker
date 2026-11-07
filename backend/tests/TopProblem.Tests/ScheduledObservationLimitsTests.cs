using Microsoft.EntityFrameworkCore;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ScheduledObservationLimitsTests
{
    private sealed class Listing(params string[] ids) : ITrendingPosts
    { public Task<string[]> ListAsync(CollectionSchedule schedule,CancellationToken ct)=>Task.FromResult(ids); }

    [SqlFact] public async Task RetryOnlyAddsConfiguredWorkAndSharesRetryLimitAcrossSchedules()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;
        var service=new CollectionSchedules(db,new Listing("101"),new(),new());
        var first=await service.CreateAsync(new("a",IntervalMinutes:60,MaxComments:20,MaxRequests:30),default);
        var id=Assert.Single(await service.CheckAsync(first.Id,default));
        await db.CrawlRuns.Where(r=>r.Id==id).ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Failed").SetProperty(r=>r.ErrorCode,"SourceTransportFailure")
            .SetProperty(r=>r.RequestCount,2).SetProperty(r=>r.ObservedComments,3).SetProperty(r=>r.UpdatedUtc,DateTime.UtcNow.AddDays(-3)));
        await db.CollectionSchedules.Where(s=>s.Id==first.Id).ExecuteUpdateAsync(p=>p.SetProperty(s=>s.NextRunUtc,DateTime.UtcNow.AddMinutes(-1)));
        db.ChangeTracker.Clear();Assert.Equal(id,Assert.Single(await service.CheckAsync(first.Id,default)));
        var run=await db.CrawlRuns.AsNoTracking().SingleAsync();Assert.Equal(32,run.MaxRequests);Assert.Equal(23,run.MaxComments);
        await db.Set<ScheduledPost>().Where(w=>w.ScheduleId==first.Id).ExecuteUpdateAsync(p=>p.SetProperty(w=>w.Retries,3));
        await db.CrawlRuns.Where(r=>r.Id==id).ExecuteUpdateAsync(p=>p.SetProperty(r=>r.State,"Failed").SetProperty(r=>r.ErrorCode,"SourceTransportFailure").SetProperty(r=>r.UpdatedUtc,DateTime.UtcNow.AddDays(-3)));
        db.ChangeTracker.Clear();var second=await service.CreateAsync(new("b",IntervalMinutes:60),default);
        Assert.Empty(await service.CheckAsync(second.Id,default));
        Assert.Equal("RetryLimit",(await db.Set<ScheduledPost>().AsNoTracking().SingleAsync(w=>w.ScheduleId==second.Id)).StopReason);
    }

    [SqlFact] public async Task WatchCapAndSuppressionDoNotEraseOrRecrawlSourceData()
    {
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;
        var service=new CollectionSchedules(db,new Listing("99999"),new(),new());var s=await service.CreateAsync(new("bounded"),default);
        db.Set<ScheduledPost>().AddRange(Enumerable.Range(0,200).Select(i=>new ScheduledPost {ScheduleId=s.Id,ExternalId=(1000+i).ToString(),StopReason="ManualReviewRequired"}));
        await db.SaveChangesAsync();Assert.Empty(await service.CheckAsync(s.Id,default));Assert.Equal(200,await db.Set<ScheduledPost>().CountAsync());
        var otherService=new CollectionSchedules(db,new Listing("101"),new(),new());var other=await otherService.CreateAsync(new("suppressed"),default);
        db.Contents.Add(new(){Id=SourceIds.PostKey("hackernews","101"),ExternalId="101",Source="hackernews",Kind="Post",Availability="Suppressed",ExpiresUtc=DateTime.MaxValue});
        await db.SaveChangesAsync();Assert.Empty(await otherService.CheckAsync(other.Id,default));
        Assert.Empty(await db.CrawlRuns.ToArrayAsync());Assert.Equal("Suppressed",(await db.Contents.SingleAsync()).Availability);
    }

    [Fact] public void ObservationDetailsRemainAdministratorOnly()
    {
        Assert.False(BusinessAccess.MemberRoute("GET","/api/collection/schedules/"+Guid.NewGuid()+"/posts"));
        Assert.False(BusinessAccess.MemberRoute("POST","/api/collection/schedules/"+Guid.NewGuid()+"/enabled"));
    }
}
