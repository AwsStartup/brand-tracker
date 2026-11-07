using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;
public class FacebookTests
{
    private static string Enc(string s)=>Convert.ToBase64String(Encoding.UTF8.GetBytes(s));
    private static object Comment(string id,string post="123",string? parent=null,int replies=0,string reactions="4")=>new {
        legacy_fbid=id,body=new{text="Tôi gặp lỗi thanh toán."},created_time=1732064536,
        author=new{name="Reader"},comment_direct_parent=parent==null?null:new{id=Enc("comment:"+post+"_"+parent)},
        feedback=new{id=Enc("feedback:"+post+"_"+id),reactors=new{count_reduced=reactions},
            replies_fields=new{total_count=replies},expansion_info=new{expansion_token=replies>0?"expansion":null}}
    };
    private static string Page(object[] comments,bool more=false,string? after="last-page-still-has-cursor",string? parent=null,string post="123"){
        var connection=new{edges=comments.Select(c=>new{node=c}),page_info=new{has_next_page=more,end_cursor=after}};
        object node=parent==null?new{id=Enc("feedback:"+post),comment_rendering_instance_for_feed_location=new{comments=connection}}:
            new{id=Enc("feedback:"+post+"_"+parent),replies_connection=connection};
        return JsonSerializer.Serialize(new{data=new{node}});
    }
    private static FacebookClient Client(ScriptedHandler h,bool enabled=true)=>new(new(new(h),new RecordingDelay(),30),new(){FacebookEnabled=enabled});
    [Theory]
    [InlineData("https://www.facebook.com/page/posts/123/","123")]
    [InlineData("https://facebook.com/page/posts/title/123/","123")]
    [InlineData("https://www.facebook.com/groups/test/posts/123/","123")]
    [InlineData("https://m.facebook.com/story.php?story_fbid=123&id=45","123")]
    [InlineData("https://www.facebook.com/123","123")]
    public void AcceptsNumericPublicPostUrls(string url,string expected)=>Assert.Equal(expected,SourceIds.Parse("facebook",url));
    [Theory]
    [InlineData("https://facebook.com.evil.test/123")]
    [InlineData("http://facebook.com/123")]
    [InlineData("https://user@facebook.com/123")]
    [InlineData("https://facebook.com:8443/123")]
    [InlineData("https://facebook.com/search/posts/?q=123")]
    [InlineData("https://facebook.com/page/posts/pfbid123")]
    [InlineData("https://facebook.com/story.php?story_fbid=123&story_fbid=456")]
    public void RejectsUnsupportedOrUnsafeUrls(string url)=>Assert.Throws<ArgumentException>(()=>SourceIds.Parse("facebook",url));
    [Fact] public async Task FinalRootCursorDoesNotCauseAnotherPageAndNestedRepliesPreserveParent(){
        var handler=new ScriptedHandler(RedditClientTests.Json("for (;;);"+Page([Comment("11",replies:1)])),
            RedditClientTests.Json(Page([Comment("12",parent:"11",reactions:"1.2K")],parent:"11")));
        var client=Client(handler);var budget=new RequestBudget(2);var first=await client.FetchAsync("123",null,budget,default);
        Assert.Equal(2,first.Contents.Count);Assert.NotNull(first.NextCursor);Assert.Null(first.Warning);
        var state=JsonSerializer.Deserialize<FacebookCursor>(first.NextCursor!);Assert.Equal("11",Assert.Single(state!.Pending).CommentId);
        var second=await client.FetchAsync("123",first.NextCursor,budget,default);var reply=Assert.Single(second.Contents);
        Assert.Equal("facebook:t1_11",reply.ParentId);Assert.Null(reply.Score);Assert.NotEmpty(reply.ContentHash);
        Assert.Null(second.NextCursor);Assert.Equal("FacebookPublicCoverageLimited",second.Warning);Assert.Equal(2,budget.Used);
        Assert.Null(first.Contents[0].Body);Assert.Contains("chưa có nội dung gốc",first.Contents[0].Title);
    }
    [Fact] public async Task ReplyMoreFlagIsPartialNotFalseCompletion(){
        var handler=new ScriptedHandler(RedditClientTests.Json(Page([Comment("11",replies:20)])),RedditClientTests.Json(Page([Comment("12",parent:"11")],true,"reply-next","11")));
        var client=Client(handler);var first=await client.FetchAsync("123",null,new(2),default);
        var second=await client.FetchAsync("123",first.NextCursor,new(2),default);Assert.Equal("FacebookRepliesUnverified",second.Warning);
    }
    [Fact] public async Task RepeatedPagesAndCrossPostCommentsAreRejected(){
        var client=Client(new(RedditClientTests.Json(Page([Comment("11")],true,"next")),RedditClientTests.Json(Page([Comment("11")],true,"next2"))));
        var first=await client.FetchAsync("123",null,new(3),default);
        Assert.Equal("FacebookCursorStalled",(await Assert.ThrowsAsync<SourceException>(()=>client.FetchAsync("123",first.NextCursor,new(3),default))).Code);
        client=Client(new(RedditClientTests.Json(Page([Comment("11",post:"456")]))));
        Assert.Equal("CrossThreadPayload",(await Assert.ThrowsAsync<SourceException>(()=>client.FetchAsync("123",null,new(3),default))).Code);
    }
    [Fact] public async Task ErrorsAndBudgetsDoNotBecomeEmptySuccess(){
        var h=new ScriptedHandler(RedditClientTests.Json("{\"data\":null,\"errors\":[{\"message\":\"blocked\"}]}"));
        Assert.Equal("FacebookQueryFailed",(await Assert.ThrowsAsync<SourceException>(()=>Client(h).FetchAsync("123",null,new(1),default))).Code);
        h=new ScriptedHandler();await Assert.ThrowsAsync<BudgetExceededException>(()=>Client(h).FetchAsync("123",null,new(0),default));Assert.Empty(h.Urls);
        Assert.Equal("SourceDisabled",(await Assert.ThrowsAsync<SourceException>(()=>Client(h,false).FetchAsync("123",null,new(1),default))).Code);
        Assert.Equal("InvalidSourceCursor",(await Assert.ThrowsAsync<SourceException>(()=>Client(h).FetchAsync("123","{}",new(1),default))).Code);
    }
    [SqlFact] public async Task CollectionSavesBudgetCheckpointAndResumesWithoutDuplicates(){
        await using var f=await SqlTestDb.CreateAsync();var db=f.Db;
        var page=Page([Comment("11"),Comment("12")]);var h=new ScriptedHandler(RedditClientTests.Json(page),RedditClientTests.Json(page));
        var run=new CrawlRun{Source="facebook",PostExternalId="123",MaxComments=1,MaxRequests=3,IdempotencyKey="facebook",RequestHash="hash"};db.CrawlRuns.Add(run);await db.SaveChangesAsync();
        var collector=new SourceCollector(db,new(db),[Client(h)],NullLogger<SourceCollector>.Instance);
        await collector.CollectAsync(run.Id,default);Assert.Equal("Partial",run.State);Assert.Equal("CommentBudget",run.ErrorCode);Assert.Null(run.CursorJson);
        run.MaxComments=10;run.State="Queued";await db.SaveChangesAsync();await collector.CollectAsync(run.Id,default);
        Assert.Equal(2,await db.Contents.CountAsync(c=>c.Kind=="Comment"));Assert.Equal("FacebookPublicCoverageLimited",run.ErrorCode);
        Assert.All(await db.Contents.ToArrayAsync(),c=>Assert.NotEmpty(c.ContentHash));
    }
}
