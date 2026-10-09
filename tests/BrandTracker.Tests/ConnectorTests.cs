using System.Net;
using System.Text;
using BrandTracker.Application;
using BrandTracker.Domain;
using BrandTracker.Infrastructure.Connectors;

namespace BrandTracker.Tests;

public sealed class ConnectorTests
{
    private static readonly QueryWindow Window = new("Acme & Demo", "synthetic_demo", DateTimeOffset.Parse("2026-10-01T00:00:00Z"), DateTimeOffset.Parse("2026-10-09T00:00:00Z"));
    private static string Read(string name) => File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "fixtures/reddit", name));
    private static HttpResponseMessage Json(string body) => new(HttpStatusCode.OK) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    [Fact]
    public async Task PublicSearchEncodesQueryAndPreservesCursorAndMetricSemantics()
    {
        using var handler = new FakeHandler(_ => Json(Read("search.json")));
        using var client = new HttpClient(handler);
        var page = await new RedditPublicConnector(new(client)).SearchAsync(new(Window), default);
        Assert.Contains("Acme%20%26%20Demo", handler.Uris.Single().AbsoluteUri);
        Assert.Equal("t3_next123", page.NextCursor);
        Assert.False(page.Coverage.PaginationComplete);
        Assert.Equal(-2, page.Documents.Single().Score);
        Assert.Equal(DataOrigin.Live, page.Documents.Single().Provenance.Origin);
    }

    [Fact]
    public async Task PublicThreadKeepsParentReplyAndDisclosesMore()
    {
        using var handler = new FakeHandler(_ => Json(Read("thread.json")));
        using var client = new HttpClient(handler);
        var page = await new RedditPublicConnector(new(client)).GetThreadAsync(new("abc123"), default);
        Assert.Equal(3, page.Documents.Length);
        Assert.Equal("t1_comment1", page.Documents[2].ParentExternalId);
        Assert.Null(page.Documents[2].Score);
        Assert.All(page.Documents, d => Assert.False(d.ContextMissing));
        Assert.Equal(StopReason.MoreChildren, page.Coverage.StopReason);
    }

    [Theory]
    [InlineData(1, 5, "PageLimit")]
    [InlineData(100, 0, "MoreChildren")]
    public async Task PublicThreadDoesNotClaimCompleteWhenBudgetOrDepthTruncates(int count, int depth, string expected)
    {
        using var handler = new FakeHandler(_ => Json(Read("thread.json")));
        using var client = new HttpClient(handler);
        var page = await new RedditPublicConnector(new(client)).GetThreadAsync(new("abc123", count, depth), default);
        Assert.True(page.Documents.Length <= count);
        Assert.False(page.Coverage.PaginationComplete);
        Assert.Contains(page.Coverage.StopReason.ToString(), new[] { expected, "MoreChildren" });
    }

    [Fact]
    public async Task ArchiveIsLabeledAndRequiresNarrowSearch()
    {
        using var handler = new FakeHandler(_ => Json(Read("archive-posts.json")));
        using var client = new HttpClient(handler);
        var connector = new ArcticShiftConnector(new(client));
        await Assert.ThrowsAsync<ArgumentException>(() => connector.SearchAsync(new(Window with { Subreddit = null }), default));
        await Assert.ThrowsAsync<ArgumentException>(() => connector.SearchAsync(new(Window, Cursor: "unsafe-timestamp"), default));
        var page = await connector.SearchAsync(new(Window, 1), default);
        Assert.Equal(DataOrigin.Archive, page.Documents.Single().Provenance.Origin);
        Assert.False(page.Coverage.PaginationComplete);
        Assert.Null(page.NextCursor);
    }

    [Fact]
    public async Task ArchiveFlatRepliesKeepMissingRootContext()
    {
        using var handler = new FakeHandler(_ => Json(Read("archive-comments.json")));
        using var client = new HttpClient(handler);
        var page = await new ArcticShiftConnector(new(client)).GetThreadAsync(new("abc123", 50), default);
        Assert.True(page.Documents[0].ContextMissing);
        Assert.False(page.Documents[1].ContextMissing);
        Assert.Equal(DocumentKind.Reply, page.Documents[1].Kind);
    }

    [Theory]
    [InlineData(HttpStatusCode.Forbidden, "AccessDenied")]
    [InlineData(HttpStatusCode.Unauthorized, "AccessDenied")]
    [InlineData(HttpStatusCode.Redirect, "RedirectBlocked")]
    [InlineData(HttpStatusCode.NotFound, "NotFound")]
    public async Task DoesNotRetryAccessRestrictions(HttpStatusCode status, string code)
    {
        using var handler = new FakeHandler(_ => new(status));
        using var client = new HttpClient(handler);
        var error = await Assert.ThrowsAsync<SourceException>(() => new SourceHttp(client).GetAsync(new("https://www.reddit.com/search.json"), default));
        Assert.Equal(code, error.Code);
        Assert.Single(handler.Uris);
    }

    [Fact]
    public async Task RateLimitReturnsRetryAfterWithoutHammeringSource()
    {
        using var handler = new FakeHandler(_ => { var response = new HttpResponseMessage(HttpStatusCode.TooManyRequests); response.Headers.RetryAfter = new(TimeSpan.FromSeconds(90)); return response; });
        using var client = new HttpClient(handler);
        var error = await Assert.ThrowsAsync<SourceException>(() => new SourceHttp(client).GetAsync(new("https://www.reddit.com/search.json"), default));
        Assert.Equal(TimeSpan.FromSeconds(90), error.RetryAfter);
        Assert.Single(handler.Uris);
    }

    [Fact]
    public async Task RetriesTransientFailuresOnlyThreeTimes()
    {
        using var handler = new FakeHandler(_ => new(HttpStatusCode.ServiceUnavailable));
        using var client = new HttpClient(handler);
        await Assert.ThrowsAsync<SourceException>(() => new SourceHttp(client).GetAsync(new("https://www.reddit.com/search.json"), default));
        Assert.Equal(3, handler.Uris.Count);
    }

    [Fact]
    public async Task RejectsHtmlMalformedJsonAndOversizedPayload()
    {
        foreach (var body in new[] { "<html>challenge</html>", new string('x', IngestionContract.MaxBytes + 1) })
        {
            using var handler = new FakeHandler(_ => Json(body));
            using var client = new HttpClient(handler);
            await Assert.ThrowsAsync<SourceException>(() => new SourceHttp(client).GetAsync(new("https://www.reddit.com/search.json"), default));
        }
    }

    [Fact]
    public async Task RejectsExternalHostBeforeSendingRequest()
    {
        using var handler = new FakeHandler(_ => Json("{}"));
        using var client = new HttpClient(handler);
        await Assert.ThrowsAsync<ArgumentException>(() => new SourceHttp(client).GetAsync(new("https://localhost/secrets"), default));
        Assert.Empty(handler.Uris);
    }

    [Theory]
    [InlineData("Authorization", "Bearer synthetic-test-value")]
    [InlineData("Cookie", "session=synthetic-test-value")]
    [InlineData("Proxy-Authorization", "Basic synthetic-test-value")]
    public async Task AnonymousSourceRejectsAuthenticationHeadersBeforeNetwork(string header, string value)
    {
        using var handler = new FakeHandler(_ => Json("{}"));
        using var client = new HttpClient(handler);
        client.DefaultRequestHeaders.TryAddWithoutValidation(header, value);
        var error = await Assert.ThrowsAsync<SourceException>(() => new SourceHttp(client)
            .GetAsync(new("https://www.reddit.com/comments/abc123.json"), default));
        Assert.Equal("SourceAuthenticationNotAllowed", error.Code);
        Assert.Empty(handler.Uris);
    }

    [Theory]
    [InlineData(HttpStatusCode.Unauthorized)]
    [InlineData(HttpStatusCode.Forbidden)]
    public async Task AnonymousThreadDenialStopsWithoutRetryOrArchiveFallback(HttpStatusCode status)
    {
        using var handler = new FakeHandler(_ => new(status));
        using var client = new HttpClient(handler);
        var error = await Assert.ThrowsAsync<SourceException>(() => new RedditThreadSource(new(client))
            .ReadAsync("abc123", new(), ThreadCheckpoint.Empty, default));
        Assert.Equal("AccessDenied", error.Code);
        Assert.Equal("www.reddit.com", Assert.Single(handler.Uris).Host);
    }

    [Fact]
    public async Task CallerCancellationDoesNotRetry()
    {
        using var handler = new FakeHandler(_ => throw new OperationCanceledException());
        using var client = new HttpClient(handler);
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => new SourceHttp(client).GetAsync(new("https://www.reddit.com/search.json"), cancellation.Token));
        Assert.True(handler.Uris.Count <= 1);
    }

    [Fact]
    public async Task CollectionPreservesPostAndStopsAfterRateLimitedComments()
    {
        using var handler = new FakeHandler(uri => uri.AbsolutePath.Contains("search", StringComparison.Ordinal)
            ? Json(Read("search.json")) : new(HttpStatusCode.TooManyRequests));
        using var client = new HttpClient(handler);
        var envelope = await new CollectionService().CollectAsync(new RedditPublicConnector(new(client)),
            new("Acme Demo", EntityKind.Company, []), Window, new(), default);
        Assert.Single(envelope.Documents);
        Assert.Equal(StopReason.SourceFailure, envelope.Coverage.StopReason);
        Assert.Equal(2, handler.Uris.Count);
        Assert.Contains(envelope.Coverage.Warnings, w => w.Contains("RateLimited", StringComparison.Ordinal));
    }

    private sealed class FakeHandler(Func<Uri, HttpResponseMessage> response) : HttpMessageHandler
    {
        public List<Uri> Uris { get; } = [];
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            cancellationToken.ThrowIfCancellationRequested();
            Uris.Add(request.RequestUri!);
            return Task.FromResult(response(request.RequestUri!));
        }
    }
}
