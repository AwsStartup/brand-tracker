using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class TikTokTests
{
    private const string Video = "7171782248281165058";
    private const string PostKey = "tiktok:v_" + Video;
    private const string Root = """{"cid":"101","aweme_id":"7171782248281165058","text":"A real problem","create_time":1700000000,"digg_count":0,"reply_comment_total":2,"reply_id":"0","reply_to_reply_id":"0","user":{"uid":"9007199254740993","nickname":"Display"},"share_info":{"title":"Video topic","desc":"Comment text, not video description"}}""";
    private const string Reply = """{"cid":"102","aweme_id":"7171782248281165058","text":"Reply","reply_id":"101","reply_to_reply_id":"0"} """;
    private const string Nested = """{"cid":"103","aweme_id":"7171782248281165058","text":"Nested reply","digg_count":12,"reply_id":"101","reply_to_reply_id":"102"} """;
    private const string OtherRoot = """{"cid":"104","aweme_id":"7171782248281165058","text":"Another root","reply_comment_total":0} """;
    private static string Page(string comments, int cursor = 0, int more = 0, int total = 4) =>
        $$"""{"status_code":0,"comments":[{{comments}}],"cursor":{{cursor}},"has_more":{{more}},"total":{{total}}}""";
    private static TikTokClient Client(ScriptedHandler handler) => new(new(new(handler), new RecordingDelay(), 20), new());

    [Theory]
    [InlineData("https://www.tiktok.com/@demo/video/7171782248281165058?lang=vi", true)]
    [InlineData("https://m.tiktok.com/v/7171782248281165058.html", true)]
    [InlineData("https://tiktok.com/@demo/video/7171782248281165058/", true)]
    [InlineData("https://vm.tiktok.com/short/", false)]
    [InlineData("http://www.tiktok.com/@demo/video/7171782248281165058", false)]
    [InlineData("https://www.tiktok.com.evil.test/@demo/video/7171782248281165058", false)]
    [InlineData("https://evil@www.tiktok.com/@demo/video/7171782248281165058", false)]
    [InlineData("https://www.tiktok.com:444/@demo/video/7171782248281165058", false)]
    [InlineData("https://www.tiktok.com/@demo/video/0", false)]
    [InlineData("https://www.tiktok.com/@demo/video/7171782248281165058/extra", false)]
    public void CanonicalUrlsRejectShortLinksAndOffsiteTargets(string url, bool valid)
    {
        if (valid) Assert.Equal(Video, SourceIds.Parse("tiktok", url));
        else Assert.Throws<ArgumentException>(() => SourceIds.Parse("tiktok", url));
        Assert.Equal(PostKey, SourceIds.PostKey("tiktok", Video));
        Assert.Equal("youtube:v_id", SourceIds.PostKey("youtube", "id"));
        Assert.Equal("reddit:t3_id", SourceIds.PostKey("reddit", "id"));
    }

    [Fact]
    public async Task PaginationAlternatesRootsAndReplyBranchesAndPreservesNestedParents()
    {
        var handler = new ScriptedHandler(RedditClientTests.Json(Page(Root, 20, 1)),
            RedditClientTests.Json(Page(Reply, 20, 1, 2)), RedditClientTests.Json(Page(OtherRoot)), RedditClientTests.Json(Page(Nested)));
        var client = Client(handler); var budget = new RequestBudget(4);
        var first = await client.FetchAsync(Video, null, budget, default);
        var post = first.Contents[0]; Assert.Equal("Video topic", post.Title); Assert.Null(post.Body); Assert.Null(post.CreatedUtc);
        Assert.Equal(4, post.ReportedComments); Assert.Equal(PostKey, post.Id);
        var root = first.Contents[1]; Assert.Equal(0, root.Score); Assert.Equal("9007199254740993", root.Author);
        Assert.Equal(PostKey, root.ParentId); Assert.NotNull(root.CreatedUtc); Assert.DoesNotContain("avatar", root.RawJson!);
        var second = await client.FetchAsync(Video, first.NextCursor, budget, default);
        Assert.Equal("tiktok:c_101", Assert.Single(second.Contents).ParentId); Assert.Null(second.Contents[0].Score); Assert.Null(second.Contents[0].CreatedUtc);
        var third = await client.FetchAsync(Video, second.NextCursor, budget, default);
        Assert.Equal("tiktok:c_104", Assert.Single(third.Contents).Id);
        var fourth = await client.FetchAsync(Video, third.NextCursor, budget, default);
        Assert.Equal("tiktok:c_102", Assert.Single(fourth.Contents).ParentId); Assert.Null(fourth.NextCursor); Assert.Null(fourth.Warning);
        Assert.Equal(4, budget.Used);
        Assert.Contains("list/reply/?item_id=", handler.Urls[1].ToString()); Assert.Contains("cursor=20", handler.Urls[2].Query);
        Assert.Contains("cursor=20", handler.Urls[3].Query); Assert.All(handler.Urls, u => Assert.Equal("www.tiktok.com", u.Host));
        Assert.All(handler.Authorization, Assert.Null);
    }

    [Theory]
    [InlineData("", "TikTokCommentsUnavailable")]
    [InlineData("<html>challenge</html>", "TikTokCommentsUnavailable")]
    [InlineData("{\"status_code\":10204}", "TikTokCommentsUnavailable")]
    [InlineData("{\"comments\":[]}", "TikTokLayoutChanged")]
    [InlineData("{\"status_code\":0,\"comments\":[],\"has_more\":1,\"cursor\":0}", "TikTokCursorStalled")]
    [InlineData("{\"status_code\":0,\"comments\":null,\"has_more\":0,\"total\":8}", "TikTokCommentsUnavailable")]
    [InlineData("{\"status_code\":0,\"comments\":[],\"has_more\":0}", "TikTokCommentsUnavailable")]
    public async Task BlockedOrChangedResponsesNeverBecomeEmptySuccessOrDemoData(string payload, string code)
    {
        var ex = await Assert.ThrowsAsync<SourceException>(() => Client(new(RedditClientTests.Json(payload))).FetchAsync(Video, null, new(1), default));
        Assert.Equal(code, ex.Code);
    }

    [Fact]
    public async Task ExplicitZeroCommentsIsValidButMissingReplyCountIsPartial()
    {
        var empty = await Client(new(RedditClientTests.Json(Page("", total: 0)))).FetchAsync(Video, null, new(1), default);
        Assert.Single(empty.Contents); Assert.Equal("Post", empty.Contents[0].Kind); Assert.Null(empty.NextCursor);
        var uncertain = await Client(new(RedditClientTests.Json(Page(OtherRoot.Replace(",\"reply_comment_total\":0", ""))))).FetchAsync(Video, null, new(1), default);
        Assert.Equal("TikTokRepliesUnverified", uncertain.Warning);
    }

    [Fact]
    public async Task RejectsCrossVideoCrossBranchAndForeignCursors()
    {
        var client = Client(new(RedditClientTests.Json(Page(Root.Replace(Video, "999")))));
        Assert.Equal("CrossThreadPayload", (await Assert.ThrowsAsync<SourceException>(() => client.FetchAsync(Video, null, new(1), default))).Code);
        var state = new TikTokCursor(1, Video, 20, true, true, [new("999", 0)], ["999"]);
        client = Client(new(RedditClientTests.Json(Page(Reply))));
        Assert.Equal("CrossThreadPayload", (await Assert.ThrowsAsync<SourceException>(() => client.FetchAsync(Video, JsonSerializer.Serialize(state), new(1), default))).Code);
        var handler = new ScriptedHandler(); client = Client(handler);
        Assert.Equal("InvalidSourceCursor", (await Assert.ThrowsAsync<SourceException>(() => client.FetchAsync(Video, JsonSerializer.Serialize(state with { VideoId = "888" }), new(1), default))).Code);
        Assert.Empty(handler.Urls);
    }

    [Fact]
    public async Task DisabledAndForbiddenSourcesDoNotRetryOrUseSamples()
    {
        var handler = new ScriptedHandler();
        var disabled = new TikTokClient(new(new(handler), new RecordingDelay(), 20), new() { TikTokEnabled = false });
        Assert.Equal("SourceDisabled", (await Assert.ThrowsAsync<SourceException>(() => disabled.FetchAsync(Video, null, new(2), default))).Code);
        Assert.Empty(handler.Urls);
        handler = new(new HttpResponseMessage(HttpStatusCode.Forbidden));
        Assert.Equal("SourceAccessDenied", (await Assert.ThrowsAsync<SourceException>(() => Client(handler).FetchAsync(Video, null, new(2), default))).Code);
        Assert.Single(handler.Urls);
    }

    [SqlFact]
    public async Task CollectorResumesMidPageWithoutLosingRepliesAndPublicResearchCanReadTikTok()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var handler = new ScriptedHandler(RedditClientTests.Json(Page(Root)), RedditClientTests.Json(Page(Reply + "," + Nested)),
            RedditClientTests.Json(Page(Reply + "," + Nested)));
        var client = Client(handler);
        var run = new CrawlRun { Source = "tiktok", PostExternalId = Video, IdempotencyKey = "tiktok-resume", RequestHash = "test", MaxComments = 2, MaxRequests = 2 };
        db.CrawlRuns.Add(run); await db.SaveChangesAsync();
        var collector = new SourceCollector(db, new(db), [client], NullLogger<SourceCollector>.Instance);
        await collector.CollectAsync(run.Id, default);
        Assert.Equal("Partial", run.State); Assert.Equal("CommentBudget", run.ErrorCode); Assert.Equal(2, run.ObservedComments);
        Assert.NotNull(run.CursorJson);
        run.State = "Queued"; run.MaxComments = 10; run.MaxRequests = 3; await db.SaveChangesAsync();
        await collector.CollectAsync(run.Id, default);
        Assert.Equal("Complete", run.State); Assert.Equal(3, run.ObservedComments); Assert.Equal(3, run.RequestCount);
        Assert.Equal(4, await db.Contents.CountAsync());
        db.PublicCatalogOnly = true;
        Assert.Equal(4, await db.Contents.CountAsync());
        var thread = await new Queries(db, new()).ThreadAsync(PostKey, default);
        Assert.Equal("Complete", thread!.Coverage);
        Assert.Contains(thread.Comments, c => c.Id == "tiktok:c_103" && c.ParentId == "tiktok:c_102");
        var found = await new Queries(db, new()).SearchAsync(new(Source: "tiktok", GroupThreads: true), default);
        Assert.Equal(PostKey, Assert.Single(found.Items).Id);
        var graph = ConversationGraph.Build(await db.Contents.SingleAsync(c => c.Id == PostKey), await db.Contents.ToListAsync(), [], "raw");
        Assert.Contains(graph.Nodes, n => n.Id == "tiktok:c_103" && n.ScoreMeaning == "Lượt thích");
    }
}
