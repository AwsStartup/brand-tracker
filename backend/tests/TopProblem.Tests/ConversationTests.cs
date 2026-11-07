using System.Text.Json;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ConversationTests
{
    [Theory]
    [InlineData("https://www.reddit.com/r/test/comments/abc123/title/", "abc123")]
    [InlineData("https://redd.it/abc123", "abc123")]
    [InlineData("https://www.reddit.com/comments/abc123.json?limit=50", "abc123")]
    public void PostUrlIsParsedWithoutFetchingArbitraryUrl(string url, string expected) => Assert.Equal(expected, RedditUrl.ParsePostId(url));
    [Theory]
    [InlineData("https://reddit.com.evil.test/comments/abc/")]
    [InlineData("http://127.0.0.1/comments/abc/")]
    [InlineData("https://user:password@reddit.com/comments/abc/")]
    [InlineData("https://reddit.com:9000/comments/abc/")]
    public void UnsafeUrlsRejected(string url) => Assert.Throws<ArgumentException>(() => RedditUrl.ParsePostId(url));
    [Fact]
    public void ShortConfirmationsRemainInAnalysisWithContextRequired()
    {
        var filter = SignalFilter.Evaluate(new Content { Body = "Me too" });
        Assert.Equal("Keep", filter.Decision);
        Assert.Contains("CONTEXT_REQUIRED", filter.Signals);
        Assert.Contains("short-keep-with-parent", filter.Reasons);
    }
    [Fact]
    public void RemovedContentCannotBecomeSignal() => Assert.Equal("Purge", SignalFilter.Evaluate(new Content { Availability = "Removed", Body = "I wait 30 minutes" }).Decision);
    [Fact]
    public void TreeCountsDistinctAccountsAndPreservesMissingParent()
    {
        var comments = Conversation.Build(DemoData.Create(DateTime.UtcNow), "fixture:t3_demo");
        var metrics = Conversation.Metrics(comments);
        Assert.Equal(6, metrics.Comments); Assert.Equal(4, metrics.KnownParticipants);
        Assert.Equal(1, metrics.UnknownAuthorComments); Assert.Equal(3, metrics.Replies);
        Assert.Equal(3, metrics.MaxDepth); Assert.Equal(1, metrics.UnresolvedParents);
        Assert.Null(comments.Single(c => c.Id == "fixture:t1_f").Depth);
    }
    [Fact]
    public void CycleHasUnknownDepthRatherThanRecursingForever()
    {
        Content[] contents = [new() { Id="a", PostId="p", ParentId="b" }, new() { Id="b", PostId="p", ParentId="a" }];
        Assert.All(Conversation.Build(contents,"p"), c => Assert.Null(c.Depth));
    }
    [Fact]
    public void LegacyRowsDoNotInventParentFromFileOrder()
    {
        var parsed = LegacyImporter.Parse("{\"id\":\"abc\",\"title\":\"A post\",\"selftext\":\"Topic\"}\n{\"id\":\"abc\",\"body\":\"Me too\",\"author\":\"None\"}", DateTime.UtcNow);
        Assert.Equal(2,parsed.Contents.Count); Assert.Equal(1,parsed.OrphanComments);
        var comment=parsed.Contents.Single(c=>c.Kind=="Comment");
        Assert.Null(comment.PostId); Assert.Null(comment.ParentId); Assert.Null(comment.Author); Assert.Null(comment.Permalink);
    }
    [Fact]
    public void LegacyInvalidLineRejectsWholeBatch() => Assert.Throws<ArgumentException>(() => LegacyImporter.Parse("{\"id\":\"abc\",\"body\":\"text\"}\nnot json",DateTime.UtcNow));
    [Fact]
    public void ParserPreservesNestedRepliesAndExpansionFrontier()
    {
        using var json=JsonDocument.Parse(FakeReddit.Initial);
        var page=RedditParser.Parse(json.RootElement,"post",DateTime.UtcNow,24);
        Assert.Equal(3,page.Contents.Count);
        Assert.Equal("reddit:t1_a",page.Contents.Single(c=>c.ExternalId=="t1_b").ParentId);
        Assert.Contains(new PendingItem("c"),page.Pending);
        Assert.All(page.Contents, c => Assert.DoesNotContain("\"replies\"", c.RawJson ?? ""));
    }
    [Theory]
    [InlineData("[removed]","Removed")]
    [InlineData("[deleted]","Deleted")]
    public void ParserPurgesUnavailableTextAndRaw(string body,string expected)
    {
        var d=JsonSerializer.SerializeToElement(new {id="a",body,author="[deleted]",parent_id="t3_post"});
        var c=RedditParser.Normalize(d,"t1","post",DateTime.UtcNow,24);
        Assert.Equal(expected,c.Availability); Assert.Null(c.Body); Assert.Null(c.RawJson); Assert.Null(c.Author);
    }
}

internal static class FakeReddit
{
    public const string Initial = """
    [{"kind":"Listing","data":{"children":[{"kind":"t3","data":{"id":"post","name":"t3_post","title":"Charging queues","selftext":"How does this work?","subreddit":"test","num_comments":3}}]}},
    {"kind":"Listing","data":{"children":[{"kind":"t1","data":{"id":"a","name":"t1_a","body":"I wait 30 minutes","author":"alice","parent_id":"t3_post","link_id":"t3_post","created_utc":1700000000,"replies":{"kind":"Listing","data":{"children":[{"kind":"t1","data":{"id":"b","name":"t1_b","body":"Me too","author":"bob","parent_id":"t1_a","link_id":"t3_post","created_utc":1700000010}}]}}}},{"kind":"more","data":{"children":["c"],"parent_id":"t3_post"}}]}}]
    """;
    public const string More = """
    {"json":{"errors":[],"data":{"things":[{"kind":"t1","data":{"id":"c","name":"t1_c","body":"I tried a different station","author":"alice","parent_id":"t1_b","link_id":"t3_post","created_utc":1700000020}}]}}}
    """;
}
