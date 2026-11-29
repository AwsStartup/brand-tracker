using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Api;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class FacebookUrlTests
{
    private const string Group = "https://www.facebook.com/groups/608821322646056/permalink/3126358697558960/";
    private const string Id = "3126358697558960";
    private const string Share = "https://www.facebook.com/share/p/Abc123456/";
    private static SourceHttp Http(ScriptedHandler handler) => new(new(handler), new RecordingDelay(), 30);
    private static HttpResponseMessage Redirect(string url) => new(HttpStatusCode.Found) { Headers = { Location = new Uri(url, UriKind.RelativeOrAbsolute) } };
    private static FacebookUrlResolver Resolver(ScriptedHandler handler, bool enabled = true) => new(Http(handler), new() { FacebookEnabled = enabled });

    [Theory]
    [InlineData("https://www.facebook.com/groups/608821322646056/permalink/3126358697558960/?rdid=tracking#")]
    [InlineData("https://m.facebook.com/groups/608821322646056/posts/3126358697558960/")]
    public void GroupUrlsPreserveContextAndStripTracking(string url)
    {
        var input = FacebookUrlInput.Parse(url);
        Assert.Equal(Id, SourceIds.Parse("facebook", url));
        Assert.Equal(Id, input.Id); Assert.Equal(Group, input.Url);
        Assert.False(input.NeedsResolution); Assert.Null(input.InitialCursor);
    }

    [Theory]
    [InlineData("https://facebook.com/groups/123/")]
    [InlineData("https://facebook.com.evil.test/123")]
    [InlineData("http://facebook.com/123")]
    [InlineData("https://user@facebook.com/123")]
    [InlineData("https://facebook.com:8443/123")]
    [InlineData("https://facebook.com/search/posts/?q=123")]
    public void RejectsNonPostOrUnsafeUrls(string url) => Assert.Throws<ArgumentException>(() => FacebookUrlInput.Parse(url));

    [Fact]
    public void UnresolvedUrlsHaveStableBoundedReferences()
    {
        var input = FacebookUrlInput.Parse(Share);
        Assert.True(input.NeedsResolution); Assert.Equal(32, input.Id.Length); Assert.NotNull(input.InitialCursor);
        Assert.Equal(input.Id, FacebookUrlInput.Parse(Share.Replace("www.", "m.") + "?rdid=abc#fragment").Id);
        Assert.True(FacebookUrlInput.Parse("https://www.facebook.com/groups/public/posts/pfbid123456789ABC").NeedsResolution);
    }

    [Fact]
    public async Task RedirectToGroupKeepsOriginalGroupAndCountsRequests()
    {
        var h = new ScriptedHandler(Redirect(Group + "?rdid=abc")); var input = FacebookUrlInput.Parse(Share); var budget = new RequestBudget(1);
        var result = await Resolver(h).ResolveAsync(input.Id, input.InitialCursor, budget, default);
        Assert.Equal(Id, result.Id); Assert.Equal(Group, result.Url); Assert.Equal(1, budget.Used); Assert.Single(h.Urls);
    }

    [Theory]
    [InlineData("https://example.org/post", "FacebookRedirectRejected")]
    [InlineData("https://www.facebook.com/login/?next=abc", "FacebookLoginRequired")]
    [InlineData("https://www.facebook.com/share/p/Abc123456/", "FacebookRedirectLoop")]
    public async Task RedirectErrorsNeverFollowUnsafeOrRepeatedTargets(string target, string code)
    {
        var h = new ScriptedHandler(Redirect(target)); var input = FacebookUrlInput.Parse(Share);
        Assert.Equal(code, (await Assert.ThrowsAsync<SourceException>(() => Resolver(h).ResolveAsync(input.Id, input.InitialCursor, new(5), default))).Code);
        Assert.Single(h.Urls);
    }

    [Fact]
    public async Task DisabledInvalidCursorAndBudgetDoNotMakeRequests()
    {
        var h = new ScriptedHandler(); var input = FacebookUrlInput.Parse(Share);
        Assert.Equal("SourceDisabled", (await Assert.ThrowsAsync<SourceException>(() => Resolver(h, false).ResolveAsync(input.Id, input.InitialCursor, new(1), default))).Code);
        Assert.Equal("InvalidSourceCursor", (await Assert.ThrowsAsync<SourceException>(() => Resolver(h).ResolveAsync("url_other", input.InitialCursor, new(1), default))).Code);
        await Assert.ThrowsAsync<BudgetExceededException>(() => Resolver(h).ResolveAsync(input.Id, input.InitialCursor, new(0), default));
        using var cts = new CancellationTokenSource(); cts.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => Resolver(h).ResolveAsync(input.Id, input.InitialCursor, new(1), cts.Token));
        Assert.Empty(h.Urls);
    }

    [Fact]
    public void OnlyScopedMetadataOrMatchingStoryCanResolveId()
    {
        Assert.Equal(Id, FacebookUrlResolver.ReadId($"<meta content='{Group}?a=1&amp;b=2' property='og:url'>", Share));
        var url = FacebookUrlInput.Parse(Share).Url;
        Assert.Equal("123", FacebookUrlResolver.ReadId("<script>{\"url\":\"" + url + "\",\"post_id\":\"123\"}</script>", url));
        Assert.Null(FacebookUrlResolver.ReadId("<script>{\"storyID\":\"123\",\"url\":\"https://www.facebook.com/456\",\"post_id\":\"456\"}</script>", url));
        Assert.Equal("FacebookUrlAmbiguous", Assert.Throws<SourceException>(() => FacebookUrlResolver.ReadId($"<meta property='og:url' content='{Group}'><meta property='og:url' content='https://www.facebook.com/123'>", url)).Code);
    }

    [SqlFact]
    public async Task BatchDeduplicatesGroupAliasesAndRetainsGroupUrl()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var result = await new CrawlBatch(db).SubmitAsync(new(["https://www.facebook.com/" + Id, Group + "?rdid=abc", Group.Replace("/permalink/", "/posts/")], Source: "facebook"), "group-aliases", default);
        Assert.Equal(1, result.Submitted); Assert.Equal(2, result.DuplicatesRemoved);
        db.ChangeTracker.Clear(); var run = await db.CrawlRuns.SingleAsync(); Assert.Equal(Group, run.SourceUrl); Assert.Null(run.CursorJson);
    }

    [SqlFact]
    public async Task ResolutionCheckpointSurvivesBudgetAndRetryWithoutDuplicateJobs()
    {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var request = new BatchCrawlRequest([Share], MaxRequests: 1, Source: "facebook"); var batch = new CrawlBatch(db);
        var submitted = await batch.SubmitAsync(request, "resolve-resume", default);
        var h = new ScriptedHandler(Redirect(Group)); var source = new TestSource();
        await new SourceCollector(db, new(db), [source], NullLogger<SourceCollector>.Instance, Resolver(h)).CollectAsync(submitted.RunIds[0], default);
        db.ChangeTracker.Clear(); var run = await db.CrawlRuns.SingleAsync();
        Assert.Equal("Partial", run.State); Assert.Equal("RequestBudget", run.ErrorCode); Assert.False(run.InitialFetched);
        Assert.Equal(Id, run.PostExternalId); Assert.Equal(Group, run.SourceUrl); Assert.Null(run.CursorJson); Assert.Equal(1, run.RequestCount); Assert.Empty(await db.Contents.ToListAsync());
        var replay = await batch.SubmitAsync(request, "resolve-resume", default); Assert.True(replay.Replayed); Assert.Equal(submitted.RunIds[0], Assert.Single(replay.RunIds));
        run.State = "Queued"; run.MaxRequests = 2; await db.SaveChangesAsync();
        var details = new PostDetailsSource(source, Http(new()));
        await new SourceCollector(db, new(db), [details], NullLogger<SourceCollector>.Instance, Resolver(h)).CollectAsync(run.Id, default);
        Assert.Equal("Complete", run.State); Assert.Equal(2, run.RequestCount); Assert.Single(h.Urls);
        var post = await db.Contents.SingleAsync(); Assert.Equal("facebook:t3_" + Id, post.Id); Assert.Equal(Group, post.Permalink); Assert.Equal("608821322646056", post.Community);
    }

    [Fact]
    public async Task LaterCommentPagesKeepGroupLinksAndParentRelationship()
    {
        var comment = new Content { Kind = "Comment", ExternalId = "t1_42", ParentId = "facebook:t1_41" };
        var source = new PostDetailsSource(new TestSource(new([comment], null)), Http(new()));
        await source.FetchWithUrlAsync(Id, "next-page", Group, new(1), default);
        Assert.Equal(Group + "?comment_id=42", comment.Permalink); Assert.Equal("608821322646056", comment.Community); Assert.Equal("facebook:t1_41", comment.ParentId);
    }

    [SqlFact]
    public async Task ResolvedFacebookLinkIsAdmittedOnlyToItsOwningLiveRun()
    {
        await using var fixture = await SqlTestDb.CreateAsync();
        var db = fixture.Db;
        var user = new BusinessUser { Email = "facebook-live@example.test" };
        db.Add(user);
        WorkspaceProvisioning.AddDefault(db, user);
        var run = new LiveResearchRun { UserId = user.Id, OwnerKey = user.Id.ToString("N"), RequestKey = "fb-live", State = "Running" };
        var other = new LiveResearchRun { UserId = user.Id, OwnerKey = user.Id.ToString("N"), RequestKey = "fb-other", State = "Running" };
        var input = FacebookUrlInput.Parse(Share);
        Assert.Equal(input.Id, LiveResearchService.Validate(new("Phản hồi AWS", ["facebook"], "fb", SeedUrls: [Share], Focus: "AWS",
            CollectionMode: "urls")).SeedUrls!.Select(url => FacebookUrlInput.Parse(url).Id).Single());
        var crawl = new CrawlRun { Source = "facebook", SourceUrl = Share, PostExternalId = input.Id,
            CursorJson = input.InitialCursor, IdempotencyKey = $"live:{run.Id}:facebook:{input.Id}" };
        db.AddRange(run, other, crawl);
        await db.SaveChangesAsync();
        var handler = new ScriptedHandler(Redirect(Group));
        await new SourceCollector(db, new(db), [new TestSource()], NullLogger<SourceCollector>.Instance, Resolver(handler)).CollectAsync(crawl.Id, default);
        Assert.True(crawl.InitialFetched);
        Assert.Equal(Id, crawl.PostExternalId);
        Assert.False(await WorkspaceContentAdmissions.FromLiveCrawlAsync(db, other.Id, crawl.Id, default));
        Assert.True(await WorkspaceContentAdmissions.FromLiveCrawlAsync(db, run.Id, crawl.Id, default));
        Assert.Equal("facebook:t3_" + Id, Assert.Single(await db.WorkspaceContentGrants.ToArrayAsync()).ContentId);
    }

    private sealed class TestSource(SourcePage? page = null) : IConversationSource
    {
        public string Name => "facebook";
        public Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken token)
        {
            budget.Take();
            return Task.FromResult(page ?? new SourcePage([new Content { Source = "facebook", Kind = "Post", Id = "facebook:t3_" + postId, PostId = "facebook:t3_" + postId,
                ExternalId = "t3_" + postId, Body = "Original group post", ContentHash = "original", RetrievedUtc = DateTime.UtcNow, ExpiresUtc = DateTime.UtcNow.AddHours(1) }], null));
        }
    }
}
