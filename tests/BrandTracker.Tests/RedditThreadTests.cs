using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using BrandTracker.Application;
using BrandTracker.Domain;
using BrandTracker.Infrastructure.Connectors;

namespace BrandTracker.Tests;

public sealed class RedditThreadTests
{
    [Theory]
    [InlineData("https://www.reddit.com/r/demo/comments/abc123/title/?utm_source=test")]
    [InlineData("https://old.reddit.com/comments/abc123/title/comment/")]
    [InlineData("https://redd.it/abc123")]
    public void CanonicalizesPostWithoutFetchingUserUrl(string url) => Assert.Equal("https://www.reddit.com/comments/abc123/", RedditPostUrl.Parse(url).CanonicalUrl);

    [Theory]
    [InlineData("http://www.reddit.com/comments/abc123")]
    [InlineData("https://reddit.com.evil.test/comments/abc123")]
    [InlineData("https://user@reddit.com/comments/abc123")]
    [InlineData("https://reddit.com:8443/comments/abc123")]
    [InlineData("https://127.0.0.1/comments/abc123")]
    [InlineData("https://reddit.com/r/demo/s/abc123")]
    [InlineData("https://reddit.com/comments/%61bc123")]
    public void RejectsSsrfAndUnsupportedShareUrls(string url) => Assert.Throws<ArgumentException>(() => RedditPostUrl.Parse(url));

    internal static string Thread() => File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "fixtures/reddit/thread.json"));
    internal static string More() => """
        {"json":{"errors":[],"data":{"things":[
        {"kind":"t1","data":{"id":"last1","link_id":"t3_abc123","parent_id":"t1_other1","body":"Synthetic nested reply.","score":-1}},
        {"kind":"t1","data":{"id":"other1","link_id":"t3_abc123","parent_id":"t3_abc123","body":"Synthetic next comment.","score":2}}
        ]}}}
        """;
    [Fact]
    public async Task ExpandsMoreChildrenOutOfOrderAndResumesSerializedCheckpoint()
    {
        using var handler = new StubHandler(i => i == 1 ? Thread() : More());
        using var client = new HttpClient(handler);
        var source = new RedditThreadSource(new(client));
        var first = await source.ReadAsync("abc123", new(), ThreadCheckpoint.Empty, default);
        Assert.False(first.Finished); Assert.Equal(3, first.Documents.Length); Assert.Equal(["other1"], first.Checkpoint.Pending);
        var restored = System.Text.Json.JsonSerializer.Deserialize<ThreadCheckpoint>(System.Text.Json.JsonSerializer.Serialize(first.Checkpoint))!;
        var second = await source.ReadAsync("abc123", new(), restored, default);
        Assert.True(second.Finished); Assert.Equal("Exhausted", second.StopReason);
        Assert.Equal(5, second.Checkpoint.Depths.Count);
        Assert.Equal(DocumentKind.Reply, second.Documents.Single(d => d.ExternalId == "t1_last1").Kind);
        Assert.Contains("link_id=t3_abc123&children=other1", handler.Uris[1]);
    }
    [Fact]
    public async Task CheckpointBudgetStopsWithoutAnotherHttpRequest()
    {
        using var handler = new StubHandler(_ => Thread()); using var client = new HttpClient(handler);
        var source = new RedditThreadSource(new(client));
        var result = await source.ReadAsync("abc123", new(MaxRequests: 1), ThreadCheckpoint.Empty, default);
        Assert.True(result.Finished); Assert.Equal("RequestLimit", result.StopReason);
        var again = await source.ReadAsync("abc123", new(MaxRequests: 1), result.Checkpoint, default);
        Assert.True(again.Finished); Assert.Equal(1, handler.Count);
    }
    [Theory]
    [InlineData(1, 10, "DocumentLimit")]
    [InlineData(1000, 1, "DepthLimit")]
    public async Task LimitsRemainPartial(int documents, int depth, string reason)
    {
        using var handler = new StubHandler(i => i == 1 ? Thread() : More()); using var client = new HttpClient(handler);
        var source = new RedditThreadSource(new(client));
        var result = await source.ReadAsync("abc123", new(documents, 30, depth), ThreadCheckpoint.Empty, default);
        if (!result.Finished) result = await source.ReadAsync("abc123", new(documents, 30, depth), result.Checkpoint, default);
        Assert.Equal(reason, result.StopReason); Assert.True(result.Checkpoint.Depths.Count <= documents);
    }
    [Fact]
    public async Task WrongRootOrMalformedMoreCannotAdvanceCheckpoint()
    {
        using var handler = new StubHandler(_ => Thread().Replace("t3_abc123", "t3_other")); using var client = new HttpClient(handler);
        var error = await Assert.ThrowsAsync<SourceException>(() => new RedditThreadSource(new(client)).ReadAsync("abc123", new(), ThreadCheckpoint.Empty, default));
        Assert.Equal("WrongThread", error.Code);
    }
    [Fact]
    public async Task RepeatedMissingChildTerminatesAsPartial()
    {
        using var handler = new StubHandler(i => i == 1 ? Thread() : """{"json":{"errors":[],"data":{"things":[{"kind":"more","data":{"children":["other1"]}}]}}}""");
        using var client = new HttpClient(handler); var source = new RedditThreadSource(new(client));
        var first = await source.ReadAsync("abc123", new(), ThreadCheckpoint.Empty, default);
        var next = await source.ReadAsync("abc123", new(), first.Checkpoint, default);
        Assert.True(next.Finished); Assert.Equal("RepeatedCursor", next.StopReason);
    }
    internal sealed class StubHandler(Func<int, string> body) : HttpMessageHandler
    {
        public int Count { get; private set; }
        public List<string> Uris { get; } = [];
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Assert.Equal(HttpMethod.Get, request.Method);
            Assert.Equal("www.reddit.com", request.RequestUri!.Host);
            Assert.EndsWith(".json", request.RequestUri.AbsolutePath);
            Assert.False(request.Headers.Contains("Authorization"));
            Assert.False(request.Headers.Contains("Cookie"));
            Assert.False(request.Headers.Contains("Proxy-Authorization"));
            Uris.Add(request.RequestUri!.AbsoluteUri); Count++;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(body(Count), Encoding.UTF8, "application/json") });
        }
    }
}
