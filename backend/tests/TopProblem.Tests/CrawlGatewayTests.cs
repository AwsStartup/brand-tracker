using Microsoft.Extensions.DependencyInjection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class CrawlGatewayTests
{
    private const string Video = "jNQXAC9IVRw";
    private const string Url = "https://www.youtube.com/watch?v=" + Video;
    private sealed class Native : IConversationSource
    {
        public string Name => "youtube";
        public List<string?> Cursors { get; } = [];
        public string? Error { get; set; } = "YouTubeLayoutChanged";
        public async Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken ct)
        { Cursors.Add(cursor); await budget.TakeAsync(ct); if (Error != null) throw new SourceException(Error); return new([Post()], "native-next"); }
    }
    private sealed class Transport(Func<CrawlGatewayDefinition, CrawlGatewayRequest, CrawlGatewayResponse> response) : ICrawlGatewayTransport
    {
        public List<(string Provider, CrawlGatewayRequest Request)> Calls { get; } = [];
        public Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition provider, CrawlGatewayRequest request, CancellationToken ct)
        { ct.ThrowIfCancellationRequested(); Calls.Add((provider.Id, request)); return Task.FromResult(response(provider, request)); }
    }
    private sealed class Search(string? error) : ISocialSearch
    {
        public bool CanSearch(string source) => source == "youtube";
        public Task<SocialSearchResult> SearchAsync(string source, string question, int limit, CancellationToken ct, string sort = "relevance", string timeRange = "all") =>
            Task.FromResult(new SocialSearchResult([], error));
    }
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = DateTimeOffset.UtcNow;
        public override DateTimeOffset GetUtcNow() => Now;
    }
    private static Content Post() => new() { Id = "youtube:v_" + Video, Source = "youtube", ExternalId = "v_" + Video,
        PostId = "youtube:v_" + Video, Kind = "Post", Title = "Phản hồi thương hiệu", Body = "Người dùng chia sẻ trải nghiệm dịch vụ.", Permalink = Url };
    private static CrawlGatewayDefinition Provider(string id) => new() { Id = id, Arguments = ["bridge.py"], SearchSources = ["youtube"], FetchSources = ["youtube"] };
    private static CrawlGatewayOptions Options() => new() { Enabled = true, Providers = [Provider("primary"), Provider("backup")] };
    private static CrawlGatewayResponse Page(CrawlGatewayRequest r, string? cursor = null, bool complete = true) =>
        new(1, r.Source, r.Operation, Page: new([Post()], cursor), Complete: complete);

    [Fact]
    public async Task ConfiguredYoutubeDataApiFetchesBeforePublicWatchPageAndOwnsItsCursor()
    {
        var provider = Provider("youtube-data-api");
        provider.Endpoint = CrawlApiVault.ManagedScheme + provider.Id;
        var transport = new Transport((_, request) => Page(request, request.Cursor == null ? "api-next" : null));
        var native = new Native();
        var source = new GatewayConversationSource(native, new(new() { Enabled = true, Providers = [provider] }, transport), new());
        var page = await source.FetchAsync(Video, null, new(2), default);
        await source.FetchAsync(Video, page.NextCursor, new(2), default);
        Assert.Empty(native.Cursors);
        Assert.Equal(new string?[] { null, "api-next" }, transport.Calls.Select(c => c.Request.Cursor));
    }

    [Fact]
    public async Task OptionalYoutubeStatisticsOnlyEnrichFoundLinksAndRetainSearchMetadata()
    {
        var transport = new Transport((_, request) =>
        {
            Assert.Equal(new[] { Video }, request.StatisticsVideoIds);
            return new(1, "youtube", "search", Search: new([Url], Hits: [new(Url, 1, ReportedComments: 0, PublishedUtc: DateTime.UnixEpoch.AddDays(1)) { ViewCount = 8100 }]));
        });
        var provider = Provider("youtube-data-api");
        provider.Endpoint = CrawlApiVault.ManagedScheme + provider.Id;
        var search = new GatewaySocialSearch(new Search(null), new(new() { Enabled = true, Providers = [provider] }, transport));
        var sourceUrl = Url + "&feature=search";
        var result = await search.EnrichSearchMetadataAsync("youtube",
            new([sourceUrl], Hits: [new(sourceUrl, 1, "Título") { NativePosition = 3 }]), "comments", true, default);
        var hit = Assert.Single(result.Hits!);
        Assert.Equal(sourceUrl, hit.Url);
        Assert.Equal(3, hit.NativePosition);
        Assert.Equal(0, hit.ReportedComments);
        Assert.Equal(8100, hit.ViewCount);
        Assert.Equal(DateTime.UnixEpoch.AddDays(1), hit.PublishedUtc);
        Assert.Single(transport.Calls);
    }

    [Fact]
    public async Task NativeThenPrimaryThenBackupAccountsEveryAttemptAndSanitizesEvidence()
    {
        var native = new Native(); var options = Options();
        var transport = new Transport((p, r) => p.Id == "primary" ? new(1, r.Source, r.Operation, ErrorCode: "UPSTREAM_BROKEN") : Page(r));
        var router = new CrawlGatewayRouter(options, transport);
        var budget = new RequestBudget(3);
        var page = await new GatewayConversationSource(native, router, new()).FetchAsync(Video, null, budget, default);
        Assert.Equal(3, budget.Used); Assert.Equal(new[] { "primary", "backup" }, transport.Calls.Select(c => c.Provider));
        var post = Assert.Single(page.Contents);
        Assert.Contains("backup", post.RawJson); Assert.NotEmpty(post.ContentHash);
        Assert.True(post.ExpiresUtc > DateTime.UtcNow); Assert.Null(page.Warning);
    }

    [Theory]
    [InlineData("SourceRateLimited")]
    [InlineData("SourceAccessDenied")]
    [InlineData("SourceNotFound")]
    [InlineData("SourceCoolingDown")]
    [InlineData("SourceBusy")]
    [InlineData("WorkspaceUnavailable")]
    [InlineData("InvalidSourceCursor")]
    public async Task NativeTerminalErrorsNeverReachBackup(string error)
    {
        var transport = new Transport((_, r) => Page(r));
        var source = new GatewayConversationSource(new Native { Error = error }, new(Options(), transport), new());
        var thrown = await Assert.ThrowsAsync<SourceException>(() => source.FetchAsync(Video, null, new(10), default));
        Assert.Equal(error, thrown.Code); Assert.Empty(transport.Calls);
    }

    [Theory]
    [InlineData("RATE_LIMITED", "SourceRateLimited")]
    [InlineData("NEED_LOGIN", "NativeSearchLoginRequired")]
    [InlineData("PLATFORM_BLOCKED", "NativeSearchChallenge")]
    public async Task GatewayTerminalErrorsStopTheChain(string error, string code)
    {
        var transport = new Transport((_, r) => new(1, r.Source, r.Operation, ErrorCode: error));
        var source = new GatewayConversationSource(new Native(), new(Options(), transport), new());
        var thrown = await Assert.ThrowsAsync<SourceException>(() => source.FetchAsync(Video, null, new(10), default));
        Assert.Equal(code, thrown.Code); Assert.Single(transport.Calls);
    }

    [Fact]
    public async Task ProviderCursorRemainsPinnedAfterFailureAndAfterConfigurationChanges()
    {
        var options = Options(); var native = new Native();
        var transport = new Transport((_, r) => r.Cursor == null ? Page(r, "provider-token") : new(1, r.Source, r.Operation, ErrorCode: "UPSTREAM_BROKEN"));
        var source = new GatewayConversationSource(native, new(options, transport), new());
        var first = await source.FetchAsync(Video, null, new(10), default);
        Assert.StartsWith("bt-gateway-v1:", first.NextCursor);
        await Assert.ThrowsAsync<SourceException>(() => source.FetchAsync(Video, first.NextCursor, new(10), default));
        Assert.Single(native.Cursors); Assert.Equal("provider-token", transport.Calls.Last().Request.Cursor);
        Assert.All(transport.Calls, c => Assert.Equal("primary", c.Provider));
        options.Providers.RemoveAt(0);
        await Assert.ThrowsAsync<SourceException>(() => source.FetchAsync(Video, first.NextCursor, new(10), default));
        Assert.Equal(2, transport.Calls.Count); // No reinterpretation by backup.
    }

    [Fact]
    public async Task OverflowReplayPinsEvenTheInitialFallbackPage()
    {
        var native = new Native(); var transport = new Transport((_, r) => Page(r));
        var source = new GatewayConversationSource(native, new(Options(), transport), new());
        var page = await source.FetchAsync(Video, null, new(10), default);
        var replay = source.ReplayCursor(page, Video, null);
        native.Error = null; // Native has recovered, but this run must stay with its first provider.
        await source.FetchAsync(Video, replay, new(10), default);
        Assert.Single(native.Cursors); Assert.Equal(2, transport.Calls.Count); Assert.Null(transport.Calls.Last().Request.Cursor);
    }

    [Fact]
    public async Task LegacyCursorIsPassedOnlyToNativeAndNativeOverflowReplayUsesNull()
    {
        var native = new Native { Error = null }; var transport = new Transport((_, r) => Page(r));
        var source = new GatewayConversationSource(native, new(Options(), transport), new());
        await source.FetchAsync(Video, "legacy", new(10), default);
        var page = await source.FetchAsync(Video, null, new(10), default);
        await source.FetchAsync(Video, source.ReplayCursor(page, Video, null), new(10), default);
        Assert.Equal(new string?[] { "legacy", null, null }, native.Cursors); Assert.Empty(transport.Calls);
    }

    [Fact]
    public async Task BudgetAndCancellationPreventExtraNetworkAttempts()
    {
        var transport = new Transport((_, r) => Page(r));
        var source = new GatewayConversationSource(new Native(), new(Options(), transport), new());
        await Assert.ThrowsAsync<BudgetExceededException>(() => source.FetchAsync(Video, null, new(1), default));
        using var cancel = new CancellationTokenSource(); cancel.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => source.FetchAsync(Video, null, new(10), cancel.Token));
        Assert.Empty(transport.Calls);
    }

    [Fact]
    public async Task OpenCircuitIsSkippedAndOnlyOneProbeRunsAfterCooldown()
    {
        var options = Options(); options.FailureThreshold = 1; var clock = new Clock(); var fail = true;
        var transport = new Transport((p, r) => p.Id == "primary" && fail ? new(1, r.Source, r.Operation, ErrorCode: "UPSTREAM_BROKEN") : Page(r));
        var router = new CrawlGatewayRouter(options, transport, clock: clock);
        var source = new GatewayConversationSource(new Native(), router, new());
        await source.FetchAsync(Video, null, new(10), default);
        await source.FetchAsync(Video, null, new(10), default);
        Assert.Equal(new[] { "primary", "backup", "backup" }, transport.Calls.Select(c => c.Provider));
        Assert.Equal("CoolingDown", router.Health().Single(h => h.Provider == "primary").State);
        clock.Now = clock.Now.AddSeconds(121); fail = false;
        await source.FetchAsync(Video, null, new(10), default);
        Assert.Equal("primary", transport.Calls.Last().Provider);
        Assert.Equal("Ready", router.Health().Single(h => h.Provider == "primary").State);
    }

    [Fact]
    public async Task WrongThreadAndIncompletePayloadsCannotMasqueradeAsComplete()
    {
        var options = Options(); options.Providers.RemoveAt(1);
        var transport = new Transport((_, r) => Page(r, complete: false));
        var page = await new GatewayConversationSource(new Native(), new(options, transport), new()).FetchAsync(Video, null, new(10), default);
        Assert.Equal("GatewayCoverageUnverified", page.Warning);
        var bad = new Transport((_, r) => { var post = Post(); post.PostId = "youtube:v_other"; return new(1, r.Source, r.Operation, Page: new([post], null), Complete: true); });
        var thrown = await Assert.ThrowsAsync<SourceException>(() => new GatewayConversationSource(new Native(), new(options, bad), new()).FetchAsync(Video, null, new(10), default));
        Assert.Equal("GatewayInvalidPayload", thrown.Code);
    }

    [Fact]
    public async Task SearchFallbackLabelsDiscoveryAndDiscardsNativePositions()
    {
        var transport = new Transport((_, r) => new(1, r.Source, r.Operation,
            Search: new([Url], "GatewayDiscoveryOnly", [new(Url, 99, "Title") { NativePosition = 99, ObservationMethod = "dom" }])));
        var search = new GatewaySocialSearch(new Search("NativeBrowserNotInstalled"), new(Options(), transport));
        var result = await search.SearchAsync("youtube", "Thương hiệu", 10, default);
        Assert.Equal("gateway:primary", result.ContextMode); Assert.Equal("gateway-discovery", result.Ranking);
        Assert.Null(result.Hits![0].NativePosition); Assert.Equal(1, result.Hits[0].Rank);
        Assert.False(search.CanSearch("other"));
    }

    [Fact]
    public async Task SearchLoginWallDoesNotTriggerPublicSearchAndSourceDisabledStillWins()
    {
        var transport = new Transport((_, r) => Page(r));
        var router = new CrawlGatewayRouter(Options(), transport);
        var result = await new GatewaySocialSearch(new Search("NativeSearchLoginRequired"), router).SearchAsync("youtube", "Brand", 10, default);
        Assert.Equal("NativeSearchLoginRequired", result.Limitation);
        await Assert.ThrowsAsync<SourceException>(() => new GatewayConversationSource(new Native(), router,
            new() { YouTubeEnabled = false }).FetchAsync(Video, null, new(10), default));
        Assert.Empty(transport.Calls);
    }

    [Fact]
    public void ConfigurationRejectsDuplicateProvidersAndUnsafeTransport()
    {
        var options = Options(); options.Providers[1].Id = "primary";
        Assert.Throws<InvalidOperationException>(options.Validate);
        options = Options(); options.Providers[0].Endpoint = "http://remote.example/v1/execute";
        Assert.Throws<InvalidOperationException>(options.Validate);
        options.Providers[0].Endpoint = "https://user:secret@remote.example/v1/execute";
        Assert.Throws<InvalidOperationException>(options.Validate);
    }

    [Fact]
    public void DependencyInjectionDecoratesSourcesAndLeavesDisabledModuleUntouched()
    {
        foreach (var enabled in new[] { false, true })
        {
            var services = new ServiceCollection(); var source = new Native(); var search = new Search(null);
            services.AddSingleton<IConversationSource>(source); services.AddSingleton<ISocialSearch>(search); services.AddSingleton(new ConversationSourceOptions());
            var options = Options(); options.Enabled = enabled; services.AddCrawlGateways(options);
            services.AddSingleton<ICrawlGatewayTransport>(new Transport((_, r) => Page(r)));
            using var sp = services.BuildServiceProvider(new ServiceProviderOptions { ValidateOnBuild = true });
            Assert.Equal(enabled, sp.GetRequiredService<IConversationSource>() is GatewayConversationSource);
            Assert.Equal(enabled, sp.GetRequiredService<ISocialSearch>() is GatewaySocialSearch);
        }
        Assert.False(BusinessAccess.MemberRoute("GET", "/api/admin/collection/gateways"));
    }

    [SqlFact]
    public async Task SqlCollectorOverflowResumesSameProviderAndDeduplicatesStoredComments()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var native = new Native();
        var transport = new Transport((_, r) => {
            var post = Post();
            Content Comment(string id) => new() { Source = "youtube", ExternalId = "c_" + id, Id = "youtube:c_" + id,
                Kind = "Comment", PostId = post.Id, ParentId = post.Id, Body = "Phản hồi thật trong fixture tổng hợp." };
            return new(1, r.Source, r.Operation, Page: new([post, Comment("one"), Comment("two")], null), Complete: true);
        });
        var source = new GatewayConversationSource(native, new(Options(), transport), new());
        var run = new CrawlRun { Source = "youtube", PostExternalId = Video, MaxComments = 1, MaxRequests = 10,
            IdempotencyKey = "gateway-test-" + Guid.NewGuid(), RequestHash = "fixture" };
        db.CrawlRuns.Add(run); await db.SaveChangesAsync();
        var collector = new SourceCollector(db, new(db), [source], NullLogger<SourceCollector>.Instance);
        await collector.CollectAsync(run.Id, default);
        Assert.Equal("Partial", run.State); Assert.Equal("CommentBudget", run.ErrorCode);
        Assert.StartsWith("bt-gateway-v1:", run.CursorJson);
        Assert.Equal(2, await db.Contents.CountAsync());
        run.MaxComments = 3; run.State = "Queued"; await db.SaveChangesAsync();
        native.Error = null;
        await collector.CollectAsync(run.Id, default);
        Assert.Equal("Complete", run.State); Assert.Equal(3, run.RequestCount);
        Assert.Equal(3, await db.Contents.CountAsync()); Assert.Single(native.Cursors);
        Assert.All(transport.Calls, c => Assert.Equal("primary", c.Provider));
    }
}
