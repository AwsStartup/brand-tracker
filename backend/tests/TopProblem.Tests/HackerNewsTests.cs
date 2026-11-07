using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class HackerNewsTests
{
    [Theory]
    [InlineData("https://news.ycombinator.com/item?id=8863",true)]
    [InlineData("https://news.ycombinator.com/item?id=8863&p=2",true)]
    [InlineData("https://news.ycombinator.com.evil.test/item?id=8863",false)]
    [InlineData("http://news.ycombinator.com/item?id=8863",false)]
    [InlineData("https://news.ycombinator.com:8443/item?id=8863",false)]
    [InlineData("https://user@news.ycombinator.com/item?id=8863",false)]
    [InlineData("https://news.ycombinator.com/item?id=../x",false)]
    [InlineData("https://news.ycombinator.com/item?id=8863&id=99",false)]
    public void OnlyCanonicalHackerNewsTargetsAreAccepted(string url,bool valid)
    {
        if(valid) Assert.Equal("8863",SourceIds.Parse("hackernews",url));
        else Assert.Throws<ArgumentException>(()=>SourceIds.Parse("hackernews",url));
    }
    private static readonly string Post="""{"id":100,"type":"story","title":"Ask HN: Tools &amp; needs","text":"A <i>question</i><p>Next","by":"author","time":1700000000,"score":12,"descendants":3,"kids":[101,102]}""";
    private static readonly string Comment="""{"id":101,"type":"comment","parent":100,"text":"I waste time copying code.<p>It costs hours.","by":"dev","time":1700000001,"kids":[103]}""";
    private static readonly string Deleted="""{"id":102,"deleted":true}""";
    private static readonly string Reply="""{"id":103,"type":"comment","parent":101,"text":"Same here &lt;3","time":1700000002,"kids":[101]}""";
    private static HackerNewsClient Client(ScriptedHandler handler) => new(new(new(handler),new RecordingDelay(),20),new());

    [Fact]
    public async Task OfficialApiPreservesRepliesDeletionTimesAndUnknownVotesWithoutOAuth()
    {
        var handler=new ScriptedHandler(RedditClientTests.Json(Post),RedditClientTests.Json(Comment),RedditClientTests.Json(Deleted),RedditClientTests.Json(Reply));
        var client=Client(handler); var budget=new RequestBudget(4);
        var post=await client.FetchAsync("100",null,budget,default); Assert.Equal("Ask HN: Tools & needs",post.Contents[0].Title);
        Assert.Equal("A question\nNext",post.Contents[0].Body); Assert.Equal(3,post.Contents[0].ReportedComments);
        var comment=await client.FetchAsync("100",post.NextCursor,budget,default); Assert.Equal("hackernews:t3_100",comment.Contents[0].ParentId);
        var deleted=await client.FetchAsync("100",comment.NextCursor,budget,default); Assert.Equal("Deleted",deleted.Contents[0].Availability);
        Assert.Null(deleted.Contents[0].Body); Assert.Null(deleted.Contents[0].Author);
        var reply=await client.FetchAsync("100",deleted.NextCursor,budget,default); Assert.Null(reply.NextCursor); // Cycle ignored.
        var c=Assert.Single(reply.Contents); Assert.Equal("hackernews:t1_101",c.ParentId); Assert.Equal("Same here <3",c.Body);
        Assert.NotNull(c.CreatedUtc); Assert.Null(c.Score); Assert.Equal(4,budget.Used);
        Assert.All(handler.Authorization,Assert.Null); Assert.All(handler.Urls,u=>Assert.StartsWith("https://hacker-news.firebaseio.com/v0/item/",u.ToString()));
    }

    [Theory]
    [InlineData("{\"id\":101,\"type\":\"comment\",\"parent\":999}","CrossThreadPayload")]
    [InlineData("{\"id\":101,\"deleted\":true,\"parent\":999}","CrossThreadPayload")]
    [InlineData("{\"id\":999,\"type\":\"comment\",\"parent\":100}","UnexpectedSourceId")]
    [InlineData("null","UnexpectedSourcePayload")]
    public async Task MissingOrCrossThreadItemsNeverReportComplete(string payload,string expected)
    {
        var client=Client(new ScriptedHandler(RedditClientTests.Json(payload)));
        var cursor=JsonSerializer.Serialize(new HnCursor([new(101,100)],[100]));
        var ex=await Assert.ThrowsAsync<SourceException>(()=>client.FetchAsync("100",cursor,new(1),default)); Assert.Equal(expected,ex.Code);
    }

    [SqlFact]
    public async Task RequestBudgetResumeKeepsReplyTreeAndThreadCoverage()
    {
        await using var fixture=await SqlTestDb.CreateAsync(); var db=fixture.Db;
        var client=Client(new ScriptedHandler(RedditClientTests.Json(Post),RedditClientTests.Json(Comment),RedditClientTests.Json(Deleted),RedditClientTests.Json(Reply)));
        var run=new CrawlRun{Source="hackernews",PostExternalId="100",IdempotencyKey="hn-resume",RequestHash="test",MaxComments=10,MaxRequests=2};
        db.CrawlRuns.Add(run); await db.SaveChangesAsync();
        var collector=new SourceCollector(db,new(db),[client],NullLogger<SourceCollector>.Instance);
        await collector.CollectAsync(run.Id,default); Assert.Equal("Partial",run.State); Assert.Equal("RequestBudget",run.ErrorCode); Assert.Equal(2,run.RequestCount);
        var pending=JsonSerializer.Deserialize<HnCursor>(run.CursorJson!)!; Assert.Equal(102,pending.Pending[0].Id);
        run.State="Queued"; run.MaxRequests=4; await db.SaveChangesAsync(); await collector.CollectAsync(run.Id,default);
        Assert.Equal("Complete",run.State); Assert.Equal(4,run.RequestCount); Assert.Equal(4,await db.Contents.CountAsync());
        var thread=await new Queries(db,new()).ThreadAsync("hackernews:t3_100",default);
        Assert.Equal("Complete",thread!.Coverage); Assert.Contains(thread.Comments,c=>c.Id=="hackernews:t1_103" && c.ParentId=="hackernews:t1_101");
        Assert.DoesNotContain(thread.Comments,c=>c.Id=="hackernews:t1_102" && c.Body!=null);
    }
}
