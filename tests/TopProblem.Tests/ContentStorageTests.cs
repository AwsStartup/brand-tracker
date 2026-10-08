using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ContentStorageTests
{
    [SqlFact] public async Task UnlimitedStorageKeepsCrawledTextAndOldMetricsThroughMaintenance()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var policy=new ContentStorageOptions();var store=new ContentStore(db,policy);
        foreach(var content in DemoData.Create(DateTime.UtcNow)) {content.ExpiresUtc=DateTime.UtcNow.AddHours(24);await store.UpsertAsync(content,default);}
        await db.SaveChangesAsync();
        Assert.All(await db.Contents.ToArrayAsync(),c=>Assert.Equal(ContentStoragePolicy.NoExpiry,c.ExpiresUtc));
        var old=DateTime.UtcNow.AddYears(-2);await db.MetricSnapshots.ExecuteUpdateAsync(p=>p.SetProperty(m=>m.ObservedUtc,old));
        var before=await db.MetricSnapshots.CountAsync();await store.PurgeExpiredAsync(default);db.ChangeTracker.Clear();
        Assert.Equal(before,await db.MetricSnapshots.CountAsync());Assert.All(await db.Contents.ToArrayAsync(),c=>Assert.Equal("Available",c.Availability));
        var post=await db.Contents.SingleAsync(c=>c.Kind=="Post");
        var history=await new EngagementHistory(db).Read(post.Id,null,0,0,default);Assert.NotEmpty(history!.Items);
        Assert.Single((await new Queries(db,new()).SearchAsync(new(Kind:"Post"),default)).Items);
    }

    [SqlFact] public async Task SwitchingPolicyProtectsUnpurgedRowsButNeverResurrectsTombstones()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;
        foreach(var content in DemoData.Create(DateTime.UtcNow)) {content.ExpiresUtc=DateTime.UtcNow.AddHours(-1);db.Contents.Add(content);}
        var erased=new Content{Id="reddit:t3_erased",ExternalId="t3_erased",Kind="Post",Source="reddit",Availability="Expired",FilterDecision="Purge",ExpiresUtc=DateTime.UtcNow.AddDays(-1)};
        var suppressed=new Content{Id="reddit:t3_suppressed",ExternalId="t3_suppressed",Kind="Post",Source="reddit",Availability="Suppressed",FilterDecision="Purge",ExpiresUtc=DateTime.UtcNow.AddDays(-1)};
        db.Contents.AddRange(erased,suppressed);await db.SaveChangesAsync();
        var policy=new ContentStorageOptions();await new ContentStore(db,policy).PurgeExpiredAsync(default);db.ChangeTracker.Clear();
        Assert.All(await db.Contents.Where(c=>c.Source=="fixture").ToArrayAsync(),c=>{Assert.Equal("Available",c.Availability);Assert.Equal(ContentStoragePolicy.NoExpiry,c.ExpiresUtc);});
        Assert.Equal("Expired",(await db.Contents.SingleAsync(c=>c.Id==erased.Id)).Availability);
        Assert.Equal("Suppressed",(await db.Contents.SingleAsync(c=>c.Id==suppressed.Id)).Availability);
        Assert.Equal(0,await ContentStoragePolicy.PreserveAvailableAsync(db,policy,default));
        Assert.True(await new ContentStore(db,policy).SuppressAsync("fixture:t1_a",default));db.ChangeTracker.Clear();
        Assert.Null((await db.Contents.SingleAsync(c=>c.Id=="fixture:t1_a")).Body);
    }
}
