using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class ResearchCrawlToolTests
{
    private sealed class Native(string error = "UnexpectedSourcePayload") : IRedditClient
    {
        public int InitialCalls;
        public int MoreCalls;
        public async Task<RedditPage> FetchThreadAsync(string id, RequestBudget budget, CancellationToken ct)
        { InitialCalls++; await budget.TakeAsync(ct); throw new SourceException(error); }
        public Task<RedditPage> FetchMoreAsync(string id, IReadOnlyList<PendingItem> items, RequestBudget budget, CancellationToken ct)
        { MoreCalls++; return Task.FromResult(new RedditPage([], [])); }
    }
    private sealed class Transport(Func<CrawlGatewayRequest, CrawlGatewayResponse> value) : ICrawlGatewayTransport
    {
        public List<(string Provider, CrawlGatewayRequest Request)> Calls = [];
        public Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition provider, CrawlGatewayRequest request, CancellationToken ct)
        { ct.ThrowIfCancellationRequested(); Calls.Add((provider.Id, request)); return Task.FromResult(value(request)); }
    }
    private static RedditOptions Access() => new() { Enabled = true, Mode = "OAuth", AccessApproved = true, ClientId = "test", ClientSecret = "test", UserAgent = "test" };
    private static CrawlGatewayOptions Options() => new() { Enabled = true, Providers = [
        new() { Id = "sdk", Endpoint = "http://127.0.0.1:8092/fetch", FetchSources = ["reddit"] },
        new() { Id = "backup", Endpoint = "http://127.0.0.1:8093/fetch", FetchSources = ["reddit"] }] };
    private static Content Post() => new() { Id="reddit:t3_post", ExternalId="t3_post", Source="reddit", Kind="Post", PostId="reddit:t3_post", Permalink="https://www.reddit.com/comments/post/", Title="Brand feedback" };
    private static Content Comment(string id) => new() { Id="reddit:t1_"+id, ExternalId="t1_"+id, Source="reddit", Kind="Comment", PostId="reddit:t3_post", ParentId="reddit:t3_post", Body="Feedback "+id };
    private static CrawlGatewayResponse Page(CrawlGatewayRequest r, string? next = null, string? warning = null) => new(1, "reddit", "fetch", Page: new([Post(), Comment("a"), Comment("b")], next, warning), Complete: next == null && warning == null);

    [Fact]
    public async Task RedditContinuationAndLegacyMoreUseTheirOriginalProviders()
    {
        var native = new Native(); var transport = new Transport(r => Page(r, r.Cursor == null ? "second" : null));
        var client = new GatewayRedditClient(native, new(Options(), transport), Access());
        var first = await client.FetchThreadAsync("post", new(20), default);
        await client.FetchMoreAsync("post", first.Pending, new(20), default);
        await client.FetchMoreAsync("post", [new("old")], new(20), default);
        Assert.Equal(1, native.InitialCalls); Assert.Equal(1, native.MoreCalls);
        Assert.Equal(new string?[] { null, "second" }, transport.Calls.Select(c => c.Request.Cursor));
        Assert.All(transport.Calls, c => Assert.Equal("sdk", c.Provider));
    }

    [Theory]
    [InlineData("SourceRateLimited")]
    [InlineData("SourceAccessDenied")]
    [InlineData("PublicJsonAccessDenied")]
    [InlineData("OAuthFailed")]
    [InlineData("ThreadInaccessible")]
    [InlineData("RedditAccessNotConfigured")]
    public async Task RedditAccessAndRateErrorsNeverSelectAnotherTool(string error)
    {
        var transport = new Transport(r => Page(r));
        var client = new GatewayRedditClient(new Native(error), new(Options(), transport), Access());
        Assert.Equal(error, (await Assert.ThrowsAsync<SourceException>(() => client.FetchThreadAsync("post", new(20), default))).Code);
        Assert.Empty(transport.Calls);
    }

    [Theory]
    [InlineData("REQUEST_BUDGET", "GatewayRequestBudget")]
    [InlineData("CURSOR_INVALID", "InvalidSourceCursor")]
    [InlineData("CURSOR_CAPACITY", "GatewayCursorCapacity")]
    [InlineData("SourceDisabled", "SourceDisabled")]
    [InlineData("GatewayUnresolvedItems", "GatewayUnresolvedItems")]
    public async Task ToolTerminalErrorsAreNotConvertedIntoRetriableOutages(string error, string expected)
    {
        var transport = new Transport(r => new(1, "reddit", "fetch", ErrorCode:error));
        var client = new GatewayRedditClient(new Native(), new(Options(), transport), Access());
        Assert.Equal(expected, (await Assert.ThrowsAsync<SourceException>(() => client.FetchThreadAsync("post", new(20), default))).Code);
        Assert.Single(transport.Calls);
    }

    [Fact]
    public async Task InvalidPinnedRedditCursorCannotChangePostOrSelectBackup()
    {
        var transport = new Transport(r => Page(r));
        var client = new GatewayRedditClient(new Native(), new(Options(), transport), Access());
        var first = await client.FetchThreadAsync("post", new(20), default);
        Assert.Equal("InvalidSourceCursor", (await Assert.ThrowsAsync<SourceException>(() => client.FetchMoreAsync("other", [first.Replay!], new(20), default))).Code);
        Assert.Single(transport.Calls);
    }

    [Fact]
    public async Task PinnedFailureLeavesBackupUntouchedAndCancellationPropagates()
    {
        var fail = false;
        var transport = new Transport(r => fail ? new(1,"reddit","fetch",ErrorCode:"UPSTREAM_BROKEN") : Page(r,"second"));
        var client = new GatewayRedditClient(new Native(), new(Options(), transport), Access());
        var first = await client.FetchThreadAsync("post", new(20), default); fail = true;
        await Assert.ThrowsAsync<SourceException>(() => client.FetchMoreAsync("post", first.Pending, new(20), default));
        Assert.All(transport.Calls, c => Assert.Equal("sdk", c.Provider));
        using var cancelled = new CancellationTokenSource(); cancelled.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => client.FetchMoreAsync("post", first.Pending, new(20), cancelled.Token));
    }

    [SqlFact]
    public async Task RedditToolBudgetOverflowReplaysPinnedPageAndCommitsWithoutDuplicates()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var native = new Native(); var transport = new Transport(r => r.Cursor == null ? Page(r,"second") : new(1,"reddit","fetch",Page:new([Comment("c")],null),Complete:true));
        var client = new GatewayRedditClient(native, new(Options(), transport), Access());
        var run = new CrawlRun { PostExternalId="post", IdempotencyKey="tool-overflow", RequestHash="test", MaxComments=1, MaxRequests=20 };
        db.CrawlRuns.Add(run); await db.SaveChangesAsync();
        var collector = new ThreadCollector(db, new ContentStore(db), client, NullLogger<ThreadCollector>.Instance);
        await collector.CollectAsync(run.Id, default);
        Assert.Equal("Partial",run.State); Assert.Equal("CommentBudget",run.ErrorCode);
        var pending = JsonSerializer.Deserialize<List<PendingItem>>(run.PendingJson)!;
        Assert.Equal(GatewayRedditClient.PendingKind, Assert.Single(pending).Kind);
        run.State="Queued"; run.MaxComments=20; await db.SaveChangesAsync();
        await collector.CollectAsync(run.Id,default);
        Assert.Equal("Complete",run.State); Assert.Equal(3,run.ObservedComments);
        Assert.Equal(4,await db.Contents.CountAsync()); Assert.Equal(1,native.InitialCalls);
        Assert.Equal(new string?[] { null,null,"second" },transport.Calls.Select(c=>c.Request.Cursor));
    }

    [SqlFact]
    public async Task UnverifiedToolPageIsPartialAndResumesThroughSameProvider()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var warning = true; var native = new Native();
        var transport = new Transport(r => Page(r, warning: warning ? "GatewayCoverageUnverified" : null));
        var client = new GatewayRedditClient(native,new(Options(),transport),Access());
        var run = new CrawlRun { PostExternalId="post", IdempotencyKey="tool-warning", RequestHash="test", MaxRequests=20 };
        db.CrawlRuns.Add(run); await db.SaveChangesAsync();
        var collector = new ThreadCollector(db,new ContentStore(db),client,NullLogger<ThreadCollector>.Instance);
        await collector.CollectAsync(run.Id,default);
        Assert.Equal("Partial",run.State); Assert.Contains("gateway-page",run.PendingJson);
        warning=false; run.State="Queued"; await db.SaveChangesAsync();
        await collector.CollectAsync(run.Id,default);
        Assert.Equal("Complete",run.State); Assert.Equal(3,await db.Contents.CountAsync()); Assert.Equal(1,native.InitialCalls);
    }
}
