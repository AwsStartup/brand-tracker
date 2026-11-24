using System.Net;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class AnonymousCrawlRegressionTests
{
    [Theory]
    [InlineData(HttpStatusCode.ServiceUnavailable, "SourceUnavailable")]
    [InlineData(HttpStatusCode.TooManyRequests, "SourceRateLimited")]
    public async Task SearchRetryExhaustionRemainsWithinBudgetAndUsesSourceError(HttpStatusCode status, string code)
    {
        HttpResponseMessage Response() { var r = new HttpResponseMessage(status); if (status == HttpStatusCode.TooManyRequests) r.Headers.RetryAfter = new(TimeSpan.FromSeconds(15)); return r; }
        var handler = new ScriptedHandler(Response(), Response(), Response());
        var error = await Assert.ThrowsAsync<SourceException>(() => RedditClientTests.PublicClient(handler, new()).SearchNativePostsAsync("AWS", 2, default));
        Assert.Equal(code, error.Code); Assert.Equal(3, handler.Urls.Count);
        if (status == HttpStatusCode.TooManyRequests) { Assert.True(error.RetryAfterUtc > DateTime.UtcNow); Assert.False(CrawlGatewayErrors.CanFallback(error.Code)); }
        else Assert.True(CrawlGatewayErrors.CanFallback(error.Code));
    }

    [SqlFact]
    public async Task IdenticalGatewayRefreshKeepsSavedAndInFlightAnswersFresh()
    {
        foreach (var state in new[] { "Complete", "Running" })
        {
        await using var fixture = await SqlTestDb.CreateAsync(); var db = fixture.Db;
        var provider = new CrawlGatewayDefinition { Id = "fixture", Arguments = ["fixture"], FetchSources = ["youtube"] };
        var transport = new SamePost(); var router = new CrawlGatewayRouter(new() { Enabled = true, Providers = [provider] }, transport);
        var request = new CrawlGatewayRequest("fetch", "youtube", "3XFODda6YXo");
        async Task<Content> Fetch() => Assert.Single((await router.CallAsync(provider, request, new(1), default)).Page!.Contents);
        var first = await Fetch(); var hash = ContentRevisions.Observation(first); var store = new ContentStore(db);
        await store.UpsertAsync(first, default); await db.SaveChangesAsync();
        var run = new ResearchAnswerRun { OwnerKey = "fixture", RequestKey = "same-refresh", State = state,
            PostKeys = "|" + first.Id + "|", AnswerJson = state == "Complete" ? "{}" : null, ExpiresUtc = DateTime.UtcNow.AddHours(1) };
        db.ResearchAnswerRuns.Add(run); await db.SaveChangesAsync();
        var second = await Fetch(); Assert.Equal(hash, ContentRevisions.Observation(second));
        await store.UpsertAsync(second, default); await db.SaveChangesAsync(); await db.Entry(run).ReloadAsync();
        Assert.Equal(state, run.State); if (state == "Complete") Assert.Equal("{}", run.AnswerJson);
        transport.Body = "Khách hàng mô tả một vấn đề khác.";
        await store.UpsertAsync(await Fetch(), default); await db.SaveChangesAsync(); await db.Entry(run).ReloadAsync();
        Assert.Equal("Stale", run.State); Assert.Null(run.AnswerJson);
        }
    }

    private sealed class SamePost : ICrawlGatewayTransport
    {
        public string Body = "Khách hàng phản hồi về AWS.";
        public Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition provider, CrawlGatewayRequest request, CancellationToken ct)
        {
            const string id = "youtube:v_3XFODda6YXo";
            return Task.FromResult(new CrawlGatewayResponse(1, "youtube", "fetch", Page: new([new() { Id = id, PostId = id,
                Source = "youtube", ExternalId = "v_3XFODda6YXo", Kind = "Post", Body = Body,
                Permalink = "https://www.youtube.com/watch?v=3XFODda6YXo", Score = 3, ReportedComments = 2 }], null), Complete: true));
        }
    }
}
