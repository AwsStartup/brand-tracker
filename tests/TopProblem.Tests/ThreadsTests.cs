using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ThreadsTests
{
    private const string Code = "AAABk"; // 100, deterministic synthetic data, never used by the live scraper.
    private const string Key = "threads:t3_" + Code;
    private const string Bootstrap = "<script>[\"LSD\",[],{\"token\":\"test-anonymous-lsd\"}]</script>";
    private static string Post(string code, string text, int? replies = 0, int? likes = 0, bool hiddenLikes = false) => JsonSerializer.Serialize(new
    {
        pk = ThreadsClient.MediaId(code), code, caption = new { text }, user = new { username = "test_user" },
        like_count = likes, like_and_view_counts_disabled = hiddenLikes, taken_at = 1700000000,
        text_post_app_info = new { direct_reply_count = replies }
    });
    private static string Page(string[][] groups, bool more = false, string? cursor = null) => JsonSerializer.Serialize(new
    {
        data = new { data = new { edges = groups.Select(group => new { node = new { thread_items = group.Select(p => new { post = JsonSerializer.Deserialize<JsonElement>(p) }) } }),
            page_info = new { has_next_page = more, end_cursor = cursor } } }
    });
    private static ThreadsClient Client(ScriptedHandler handler, bool enabled = true)
    {
        var cookies = new CookieContainer(); cookies.Add(new Uri("https://www.threads.com"), new Cookie("csrftoken", "test-anonymous-csrf"));
        return new(new(new(handler), new RecordingDelay(), 20), cookies, new() { ThreadsEnabled = enabled });
    }
    private static string Root(int replies = 0) => Post(Code, "Gốc @fpt #phí https://example.test 🙂\nCần hỗ trợ!", replies);
    private static string Comment(int replies = 0) => Post("AAABl", "Đắt quá 😭 @fpt", replies, null);
    private static string Nested() => Post("AAABm", "Tôi cũng gặp vấn đề này", 0, 20, true);

    [Theory]
    [InlineData("https://www.threads.com/@zuck/post/CuVYy5Fvrrd", true)]
    [InlineData("https://threads.net/@zuck/post/CuVYy5Fvrrd/?x=1", true)]
    [InlineData("https://www.threads.net/t/CuVYy5Fvrrd", true)]
    [InlineData("https://threads.com.evil.test/@zuck/post/CuVYy5Fvrrd", false)]
    [InlineData("https://user@threads.com/@zuck/post/CuVYy5Fvrrd", false)]
    [InlineData("http://threads.com/@zuck/post/CuVYy5Fvrrd", false)]
    [InlineData("https://threads.com:444/@zuck/post/CuVYy5Fvrrd", false)]
    [InlineData("https://threads.com/@zuck", false)]
    [InlineData("https://threads.com/search?q=code", false)]
    [InlineData("https://threads.com/@zuck/post/CuVYy5Fvrrd/extra", false)]
    public void FullUrlsOnlyAndNumericIdsNeverUseFloatingPoint(string url, bool valid)
    {
        if (valid) Assert.Equal("CuVYy5Fvrrd", SourceIds.Parse("threads", url));
        else Assert.Throws<ArgumentException>(() => SourceIds.Parse("threads", url));
        Assert.Equal("3140525365550562013", ThreadsClient.MediaId("CuVYy5Fvrrd"));
        Assert.Equal("3899665685685622194", ThreadsClient.MediaId("DYeZUeiElWy"));
        Assert.Equal(Key, SourceIds.PostKey("threads", Code));
    }

    [Fact]
    public async Task PreservesTextAndFetchesBranchToEstablishRealParentInsteadOfGuessingFromPreviewOrder()
    {
        var handler = new ScriptedHandler(RedditClientTests.Json(Bootstrap),
            RedditClientTests.Json(Page([[Root(1)], [Comment(1), Nested()]])),
            RedditClientTests.Json(Page([[Root(1), Comment(1)], [Nested()]])));
        var client = Client(handler); var budget = new RequestBudget(3);
        var first = await client.FetchAsync(Code, null, budget, default);
        Assert.Equal(2, first.Contents.Count); // The ambiguous nested preview waits for direct evidence of its parent.
        Assert.Equal("Post", first.Contents[0].Kind);
        Assert.Equal("Gốc @fpt #phí https://example.test 🙂\nCần hỗ trợ!", first.Contents[0].Body);
        Assert.Equal("Đắt quá 😭 @fpt", first.Contents[1].Body); Assert.Null(first.Contents[1].Score);
        Assert.Equal(Key, first.Contents[1].ParentId); Assert.NotNull(first.NextCursor);
        Assert.DoesNotContain("test-anonymous", first.NextCursor!);
        var second = await client.FetchAsync(Code, first.NextCursor, budget, default);
        var reply = Assert.Single(second.Contents);
        Assert.Equal("threads:t1_102", reply.Id); Assert.Equal("threads:t1_101", reply.ParentId);
        Assert.Null(reply.Score); Assert.Null(second.NextCursor); Assert.Null(second.Warning); Assert.Equal(3, budget.Used);
        Assert.All(handler.Urls, u => Assert.Equal("www.threads.com", u.Host));
        Assert.All(handler.Authorization, Assert.Null);
    }

    [Fact]
    public async Task MissingCursorKeepsUsefulDataAndReturnsExplicitResumablePartial()
    {
        var client = Client(new(RedditClientTests.Json(Bootstrap), RedditClientTests.Json(Page([[Root(200)], [Comment()]], true))));
        var page = await client.FetchAsync(Code, null, new(2), default);
        Assert.Equal(2, page.Contents.Count); Assert.Equal("ThreadsPaginationUnavailable", page.Warning);
        var cursor = JsonSerializer.Deserialize<ThreadsCursor>(page.NextCursor!)!;
        Assert.Equal("100", Assert.Single(cursor.Pending).MediaId); Assert.Empty(cursor.Unresolved);
    }

    [Fact]
    public async Task GenuineCursorIsSentButRepeatedContentCannotProduceAnInfiniteLoop()
    {
        var payload = Page([[Root(200)], [Comment()]], true, "next-page");
        var client = Client(new(RedditClientTests.Json(Bootstrap), RedditClientTests.Json(payload), RedditClientTests.Json(payload)));
        var first = await client.FetchAsync(Code, null, new(2), default);
        Assert.Null(first.Warning);
        Assert.Equal("next-page", JsonSerializer.Deserialize<ThreadsCursor>(first.NextCursor!)!.Pending[0].After);
        Assert.Equal("ThreadsCursorStalled", (await Assert.ThrowsAsync<SourceException>(() => client.FetchAsync(Code, first.NextCursor, new(1), default))).Code);
    }

    [Theory]
    [InlineData("{}", "ThreadsLayoutChanged")]
    [InlineData("{\"errors\":[{\"message\":\"rate limited\"}],\"data\":{}}", "ThreadsQueryFailed")]
    [InlineData("{\"data\":{\"data\":{\"edges\":[]}}}", "ThreadsPostUnavailable")]
    [InlineData("<html>login</html>", "ThreadsCommentsUnavailable")]
    public async Task UnknownOrBlockedResponsesAreNotSuccessfulEmptyThreads(string response, string code)
    {
        var client = Client(new(RedditClientTests.Json(Bootstrap), RedditClientTests.Json(response)));
        Assert.Equal(code, (await Assert.ThrowsAsync<SourceException>(() => client.FetchAsync(Code, null, new(2), default))).Code);
    }

    [Fact]
    public async Task SessionFailuresAndDisabledSourcesAreExplicitAndNeverRequestUserProvidedHosts()
    {
        var handler = new ScriptedHandler();
        Assert.Equal("SourceDisabled", (await Assert.ThrowsAsync<SourceException>(() => Client(handler, false).FetchAsync(Code, null, new(2), default))).Code);
        Assert.Empty(handler.Urls);
        handler = new(RedditClientTests.Json("<html>challenge</html>"));
        Assert.Equal("ThreadsSessionUnavailable", (await Assert.ThrowsAsync<SourceException>(() => Client(handler).FetchAsync(Code, null, new(2), default))).Code);
        Assert.Single(handler.Urls);
        handler = new(RedditClientTests.Json(Bootstrap), new HttpResponseMessage(HttpStatusCode.Forbidden));
        Assert.Equal("SourceAccessDenied", (await Assert.ThrowsAsync<SourceException>(() => Client(handler).FetchAsync(Code, null, new(5), default))).Code);
        Assert.Equal(2, handler.Urls.Count);
    }

    [Fact]
    public async Task ForeignCursorIsRejectedBeforeNetworkAndWrongPostDoesNotBecomeRoot()
    {
        var handler = new ScriptedHandler(); var client = Client(handler);
        var state = new ThreadsCursor(1, "AAABl", [new("101")], [], [], []);
        Assert.Equal("InvalidSourceCursor", (await Assert.ThrowsAsync<SourceException>(() => client.FetchAsync(Code, JsonSerializer.Serialize(state), new(2), default))).Code);
        Assert.Empty(handler.Urls);
        client = Client(new(RedditClientTests.Json(Bootstrap), RedditClientTests.Json(Page([[Comment()]]))));
        Assert.Equal("ThreadsPostUnavailable", (await Assert.ThrowsAsync<SourceException>(() => client.FetchAsync(Code, null, new(2), default))).Code);
    }

    [SqlFact]
    public async Task RequestBudgetResumePreservesTreeAndMakesThreadsAvailableToPublicResearch()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var client = Client(new(RedditClientTests.Json(Bootstrap), RedditClientTests.Json(Page([[Root(1)], [Comment(1), Nested()]])),
            RedditClientTests.Json(Page([[Root(1), Comment(1)], [Nested()]]))));
        var run = new CrawlRun { Source = "threads", PostExternalId = Code, IdempotencyKey = "threads-resume", RequestHash = "test", MaxComments = 10, MaxRequests = 2 };
        db.CrawlRuns.Add(run); await db.SaveChangesAsync();
        var collector = new SourceCollector(db, new(db), [client], NullLogger<SourceCollector>.Instance);
        await collector.CollectAsync(run.Id, default);
        Assert.Equal("Partial", run.State); Assert.Equal("RequestBudget", run.ErrorCode); Assert.Equal(1, run.ObservedComments);
        run.State = "Queued"; run.MaxRequests = 3; await db.SaveChangesAsync(); await collector.CollectAsync(run.Id, default);
        Assert.Equal("Complete", run.State); Assert.Equal(2, run.ObservedComments);
        db.PublicCatalogOnly = true;
        Assert.Equal(3, await db.Contents.CountAsync());
        Assert.Equal(Key, Assert.Single(await ResearchRetrieval.Posts(db, new("phí dịch vụ", Source: "threads"), DateTime.UtcNow).ToListAsync()).Id);
        Assert.Equal("threads", ResearchPlanning.Plan(new("phí dịch vụ", Source: "threads")).Scope.Source);
        var thread = await new Queries(db, new()).ThreadAsync(Key, default);
        Assert.Equal("Complete", thread!.Coverage);
        Assert.Contains(thread.Comments, c => c.Id == "threads:t1_102" && c.ParentId == "threads:t1_101");
        var graph = ConversationGraph.Build(await db.Contents.SingleAsync(c => c.Id == Key), await db.Contents.ToListAsync(), [], "raw");
        Assert.Contains(graph.Nodes, n => n.Id == "threads:t1_101" && n.ScoreMeaning == "Lượt thích");
    }
}
