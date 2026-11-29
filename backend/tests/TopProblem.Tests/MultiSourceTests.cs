using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class MultiSourceTests
{
    [Theory]
    [InlineData("https://youtu.be/jNQXAC9IVRw")]
    [InlineData("https://www.youtube.com/watch?v=jNQXAC9IVRw&t=10")]
    [InlineData("https://www.youtube.com/shorts/jNQXAC9IVRw")]
    public void YouTubeUrlCanonicalization(string url) => Assert.Equal("jNQXAC9IVRw", SourceIds.Parse("youtube", url));

    [Theory]
    [InlineData("https://youtube.com.evil.test/watch?v=jNQXAC9IVRw")]
    [InlineData("https://youtube.com@127.0.0.1/watch?v=jNQXAC9IVRw")]
    [InlineData("http://youtube.com/watch?v=jNQXAC9IVRw")]
    [InlineData("https://youtube.com:8443/watch?v=jNQXAC9IVRw")]
    [InlineData("https://youtube.com/watch?v=../bad")]
    public void YouTubeRejectsNoncanonicalTargets(string url) => Assert.Throws<ArgumentException>(() => SourceIds.Parse("youtube", url));

    [Fact]
    public async Task YouTubeKeepsVerifiedVideoAndUploadDateWithoutCommentMarkup()
    {
        const string page = """
            <script>var ytInitialPlayerResponse = {
              "videoDetails": {"videoId":"jNQXAC9IVRw","title":"A verified public video","shortDescription":"Original public description"},
              "microformat":{"playerMicroformatRenderer":{"uploadDate":"2026-02-12T10:40:00+07:00"}}
            };</script>
            """;
        var handler = new ScriptedHandler(RedditClientTests.Json(page));
        var source = new YouTubeClient(new(new(handler), new RecordingDelay(), 30), new());
        var result = await source.FetchAsync("jNQXAC9IVRw", null, new(1), default);
        var post = Assert.Single(result.Contents);
        Assert.Equal("Original public description", post.Body);
        Assert.Equal(new DateTime(2026, 2, 12, 3, 40, 0, DateTimeKind.Utc), post.CreatedUtc);
        Assert.Equal("YouTubeCommentsUnavailable", result.Warning);
    }

    [Fact]
    public async Task YouTubePublicMetadataNeedsAnExactVideoIdAndDoesNotPromotePreviewText()
    {
        const string id = "jNQXAC9IVRw";
        string Html(string video) => $"""<meta content="{video}" itemprop="videoId"><meta itemprop="name" content="Verified title"><meta itemprop="datePublished" content="2024-10-01"><meta property="og:description" content="Teaser">""";
        var handler = new ScriptedHandler(RedditClientTests.Json(Html(id)), RedditClientTests.Json(Html("abcdefghijk")));
        var source = new YouTubeClient(new(new(handler), new RecordingDelay(), 30), new());
        var page = await source.FetchAsync(id, null, new(1), default);
        var post = Assert.Single(page.Contents);
        Assert.Equal("PostMetadataOnly", page.Warning);
        Assert.Equal("Verified title", post.Title);
        Assert.Equal(new DateTime(2024, 10, 1, 0, 0, 0, DateTimeKind.Utc), post.CreatedUtc);
        Assert.Null(post.Body);
        Assert.Equal("YouTubeLayoutChanged", (await Assert.ThrowsAsync<SourceException>(() => source.FetchAsync(id, null, new(1), default))).Code);
    }

    [Fact]
    public async Task ArchiveUsesSeparateNamespaceAndPreservesParentsAndSourceTime()
    {
        var handler = new ScriptedHandler(RedditClientTests.Json("""{"data":[{"id":"post","title":"API software","selftext":"context","created_utc":1600000000,"retrieved_on":1600000010}]}"""),
            RedditClientTests.Json("""{"data":[{"kind":"t1","data":{"id":"a","link_id":"t3_post","parent_id":"t3_post","body":"question","replies":{"data":{"children":[{"kind":"t1","data":{"id":"b","link_id":"t3_post","parent_id":"t1_a","body":"reply"}}]}}}},{"kind":"more","data":{"children":["c"]}}]}"""),
            RedditClientTests.Json("""{"data":[{"id":"c","link_id":"t3_post","parent_id":"t1_b","body":"last"}]}"""));
        var client = new ArcticShiftClient(new(new(handler), new RecordingDelay(), 20), new()); var budget = new RequestBudget(3);
        var p = await client.FetchAsync("post", null, budget, default);
        Assert.Equal("reddit-archive:t3_post", p.Contents[0].Id); Assert.NotNull(p.Contents[0].SourceObservedUtc);
        var tree = await client.FetchAsync("post", p.NextCursor, budget, default);
        Assert.Equal("reddit-archive:t1_a", tree.Contents.Single(c => c.ExternalId == "t1_b").ParentId);
        var tail = await client.FetchAsync("post", tree.NextCursor, budget, default);
        Assert.Null(tail.NextCursor); Assert.Single(tail.Contents); Assert.Equal(3, budget.Used);
        Assert.All(handler.Authorization, Assert.Null);
    }

    [Fact]
    public async Task ArchiveDiscoveryCanSerializeAfterResponseDocumentIsDisposed()
    {
        var handler = new ScriptedHandler(RedditClientTests.Json("""{"data":[{"id":"abc","title":"Example","created_utc":1600000000}]}"""),
            RedditClientTests.Json("""{"data":[]}"""));
        var client = new ArcticShiftClient(new(new(handler), new RecordingDelay(), 20), new());
        var result = await client.DiscoverAsync(new("redditdev", Limit: 1), default);
        using var serialized = JsonDocument.Parse(JsonSerializer.Serialize(result));
        Assert.Equal("https://www.reddit.com/comments/abc/", serialized.RootElement.GetProperty("posts")[0].GetProperty("url").GetString());
        Assert.Equal("1600000000", serialized.RootElement.GetProperty("after").GetString());
        var empty = await client.DiscoverAsync(new("redditdev"), default);
        using var emptyJson = JsonDocument.Parse(JsonSerializer.Serialize(empty));
        Assert.Empty(emptyJson.RootElement.GetProperty("posts").EnumerateArray());
        Assert.Equal(JsonValueKind.Null, emptyJson.RootElement.GetProperty("after").ValueKind);
    }

    [Fact]
    public async Task ArchiveMissingIdsRemainResumable()
    {
        var handler = new ScriptedHandler(RedditClientTests.Json("""{"data":[]}"""));
        var client = new ArcticShiftClient(new(new(handler), new RecordingDelay(), 20), new());
        var cursor = JsonSerializer.Serialize(new ArchiveCursor("ids", ["a"]));
        var page = await client.FetchAsync("post", cursor, new(1), default);
        Assert.Equal("ArchiveItemsMissing", page.Warning); Assert.Equal(cursor, page.NextCursor);
    }

    [Fact]
    public async Task Source429RespectsRetryAndBudgetAnd403DoesNotRetry()
    {
        var throttle = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
        throttle.Headers.RetryAfter = new System.Net.Http.Headers.RetryConditionHeaderValue(TimeSpan.FromSeconds(8));
        var handler = new ScriptedHandler(throttle, RedditClientTests.Json("{}")); var delay = new RecordingDelay(); var budget = new RequestBudget(2);
        await new SourceHttp(new(handler), delay, 20).GetJsonAsync("https://example.test/", budget, default);
        Assert.Equal(2, budget.Used); Assert.Contains(delay.Delays, d => d.TotalSeconds > 7);
        var denied = new ScriptedHandler(new HttpResponseMessage(HttpStatusCode.Forbidden));
        var ex = await Assert.ThrowsAsync<SourceException>(() => new SourceHttp(new(denied), delay, 20).GetJsonAsync("https://example.test/", new(3), default));
        Assert.Equal("SourceAccessDenied", ex.Code); Assert.Single(denied.Urls);
    }

    [Fact]
    public void YouTubeParserPreservesExplicitReplyParentWithoutAssumingDottedId()
    {
        using var context = JsonDocument.Parse("{}");
        using var doc = JsonDocument.Parse("""
        {"onResponseReceivedEndpoints":[{"appendContinuationItemsAction":{"targetId":"comment-replies-item-parent","continuationItems":[
          {"commentViewModel":{"commentId":"reply","commentSurfaceKey":"s"}}
        ]}}],"frameworkUpdates":{"entityBatchUpdate":{"mutations":[{"payload":{"commentEntityPayload":{
          "properties":{"commentId":"reply","content":{"content":"Useful reply"},"publishedTime":"1 day ago"},
          "author":{"channelId":"UCexample"},"toolbar":{"likeCountNotliked":"12"}
        }}}]}}}
        """);
        var page = YouTubeClient.ParseContinuation(doc.RootElement, "jNQXAC9IVRw", new(context.RootElement, [new("token", "parent")]), 24);
        var c = Assert.Single(page.Contents);
        Assert.Equal("youtube:c_parent", c.ParentId); Assert.Equal(12, c.Score); Assert.Null(c.CreatedUtc);
        Assert.Null(page.Warning); Assert.Null(page.NextCursor);
    }

    [Fact]
    public void YouTubeChangedLayoutIsNotReportedComplete()
    {
        using var doc = JsonDocument.Parse("{}");
        Assert.Throws<SourceException>(() => YouTubeClient.ParseContinuation(doc.RootElement, "jNQXAC9IVRw", new(doc.RootElement, [new("t")]), 24));
    }

    [Fact]
    public void BootstrapReadsBalancedJsonDespiteBracesInStrings()
    {
        var json = YouTubeClient.ExtractJson("var ytInitialData = {\"text\":\"a } brace\"}; next();", @"var ytInitialData = ");
        Assert.Equal("a } brace", json.GetProperty("text").GetString());
    }

    [SqlFact]
    public async Task PartialPageResumeDoesNotLoseRepliesOrDuplicateRecords()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var run = new CrawlRun { Source = "youtube", PostExternalId = "jNQXAC9IVRw", IdempotencyKey = "source-resume", RequestHash = "test", MaxComments = 1, MaxRequests = 3 };
        db.CrawlRuns.Add(run); await db.SaveChangesAsync();
        var source = new TestSource();
        var collector = new SourceCollector(db, new(db), [source], NullLogger<SourceCollector>.Instance);
        await collector.CollectAsync(run.Id, default);
        Assert.Equal("Partial", run.State); Assert.Equal("CommentBudget", run.ErrorCode); Assert.Null(run.CursorJson);
        Assert.Equal(1, run.ObservedComments);
        run.State = "Queued"; run.MaxComments = 5; await db.SaveChangesAsync();
        await collector.CollectAsync(run.Id, default);
        Assert.Equal("Complete", run.State); Assert.Equal(3, await db.Contents.CountAsync());
        var thread = await new Queries(db, new()).ThreadAsync("youtube:v_jNQXAC9IVRw", default);
        Assert.Equal(2, thread!.Metrics.Comments); Assert.Equal(1, thread.Metrics.Replies); Assert.Equal("Complete", thread.Coverage);
        var search = await new Queries(db, new()).SearchAsync(new(Q: "answer", Source: "youtube", Community: "Example channel"), default);
        Assert.Single(search.Items); Assert.Equal("Software API", search.Items[0].Title);
        Assert.Equal("Công nghệ", thread.Post.Topic);
    }

    [SqlFact]
    public async Task SourceFailureKeepsCommittedCursorAndRecordsRequests()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var run = new CrawlRun { Source = "youtube", PostExternalId = "jNQXAC9IVRw", IdempotencyKey = "source-error", RequestHash = "test" };
        db.CrawlRuns.Add(run); await db.SaveChangesAsync();
        await new SourceCollector(db, new(db), [new TestSource(true)], NullLogger<SourceCollector>.Instance).CollectAsync(run.Id, default);
        Assert.Equal("Partial", run.State); Assert.Equal("SourceAccessDenied", run.ErrorCode); Assert.Equal("next", run.CursorJson);
        Assert.Equal(2, run.RequestCount); Assert.Equal(3, await db.Contents.CountAsync());
    }

    [SqlFact]
    public async Task YouTubeIdsRemainCaseSensitiveInSql()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        foreach (var external in new[] { "c_Abc", "c_abc" }) db.Contents.Add(new() { Id = "youtube:" + external, ExternalId = external, Source = "youtube" });
        await db.SaveChangesAsync();
        Assert.Equal(2, await db.Contents.CountAsync());
        Assert.Equal(1, await db.Contents.CountAsync(c => c.Id == "youtube:c_Abc"));
    }

    [SqlFact]
    public async Task ArchiveAndLiveTombstonesPreventCrossSourceResurrection()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db; var store = new ContentStore(db);
        Content Item(string source) => new() { Id = source + ":t1_test", ExternalId = "t1_test", Source = source, Body = "body", RetrievedUtc = DateTime.UtcNow, ExpiresUtc = DateTime.UtcNow.AddHours(1) };
        await store.UpsertAsync(Item("reddit"), default); await store.UpsertAsync(Item("reddit-archive"), default); await db.SaveChangesAsync();
        await store.SuppressAsync("reddit:t1_test", default); db.ChangeTracker.Clear();
        await store.UpsertAsync(Item("reddit-archive"), default); await db.SaveChangesAsync();
        Assert.All(await db.Contents.ToListAsync(), c => { Assert.Equal("Suppressed", c.Availability); Assert.Null(c.Body); });
        Assert.Empty(await db.MetricSnapshots.ToListAsync());
    }

    private sealed class TestSource(bool fail = false) : IConversationSource
    {
        public string Name => "youtube";
        public Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken token)
        {
            budget.Take(); if (cursor != null) throw new SourceException("SourceAccessDenied");
            var now = DateTime.UtcNow; var post = SourceIds.PostKey(Name, postId);
            Content C(string id, string kind, string? parent, string body) => new() { Source = Name, Id = "youtube:" + id, ExternalId = id,
                Kind = kind, PostId = post, ParentId = parent, Body = body, Title = kind == "Post" ? "Software API" : null,
                Community = kind == "Post" ? "Example channel" : null, RetrievedUtc = now, ExpiresUtc = now.AddHours(24) };
            return Task.FromResult(new SourcePage([C("v_" + postId, "Post", null, "context"), C("c_parent", "Comment", post, "question"),
                C("c_reply", "Comment", "youtube:c_parent", "answer")], fail ? "next" : null));
        }
    }
}
