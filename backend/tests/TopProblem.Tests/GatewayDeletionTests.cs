using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class GatewayDeletionTests
{
    private sealed class Transport(string? body=null) : ICrawlGatewayTransport
    {
        public Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition p,CrawlGatewayRequest r,CancellationToken ct) => Task.FromResult(new CrawlGatewayResponse(1,"reddit","fetch",Page:new([
            new Content { Id="reddit:t3_post",Source="reddit",ExternalId="t3_post",Kind="Post",PostId="reddit:t3_post",Permalink="https://www.reddit.com/comments/post/" },
            new Content { Id="reddit:t1_child",Source="reddit",ExternalId="t1_child",Kind="Comment",PostId="reddit:t3_post",ParentId="reddit:t3_post",Availability="Deleted",Body=body,RawJson="secret" }],null),Complete:true));
    }
    private static CrawlGatewayDefinition Provider()=>new() { Id="sdk",Endpoint="http://127.0.0.1:8092",FetchSources=["reddit"] };

    [Fact]
    public async Task TombstoneWithContentIsRejected()
    {
        var p=Provider();var router=new CrawlGatewayRouter(new() {Enabled=true,Providers=[p]},new Transport("secret"));
        Assert.Equal("GatewayInvalidPayload",(await Assert.ThrowsAsync<SourceException>(()=>router.CallAsync(p,new("fetch","reddit","post"),new(5),default))).Code);
    }

    [SqlFact]
    public async Task RedditTombstoneClearsStoredContentAndMetrics()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;var store=new ContentStore(db);
        await store.UpsertAsync(new Content { Id="reddit:t1_child",Source="reddit",ExternalId="t1_child",PostId="reddit:t3_post",ParentId="reddit:t3_post",
            Body="old text",Author="old author",Score=3,RawJson="old raw",ExpiresUtc=DateTime.UtcNow.AddHours(1),RetrievedUtc=DateTime.UtcNow },default);
        await db.SaveChangesAsync();Assert.NotEmpty(await db.MetricSnapshots.ToListAsync());
        var p=Provider();var router=new CrawlGatewayRouter(new() {Enabled=true,Providers=[p]},new Transport());
        var result=await router.CallAsync(p,new("fetch","reddit","post"),new(5),default);
        await store.UpsertAsync(result.Page!.Contents[1],default);await db.SaveChangesAsync();
        var saved=await db.Contents.SingleAsync();Assert.Equal("Deleted",saved.Availability);Assert.Null(saved.Body);Assert.Null(saved.Author);Assert.Null(saved.RawJson);
        Assert.Empty(await db.MetricSnapshots.ToListAsync());
    }
}
