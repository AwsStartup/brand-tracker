using System.Net;
using Microsoft.Extensions.Logging.Abstractions;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class RedditClientTests
{
    [Fact]
    public async Task PublicJsonNeedsNoCredentialsAndNeverSendsAuthorization()
    {
        var handler = new ScriptedHandler(Json(FakeReddit.Initial), Json(FakeReddit.More));
        var delay = new RecordingDelay(); var budget = new RequestBudget(2); var client = PublicClient(handler, delay);
        await client.FetchThreadAsync("post", budget, default);
        await client.FetchMoreAsync("post", [new("c")], budget, default);
        Assert.Equal(2, budget.Used);
        Assert.Equal("/comments/post.json", handler.Urls[0].AbsolutePath);
        Assert.Equal("/api/morechildren.json", handler.Urls[1].AbsolutePath);
        Assert.All(handler.Urls, u => Assert.Equal("www.reddit.com", u.Host));
        Assert.All(handler.Authorization, Assert.Null);
        Assert.Contains(delay.Delays, d => d.TotalSeconds > 5);
    }
    [Fact]
    public async Task PublicSubtreeUsesCanonicalCommentPath()
    {
        var handler = new ScriptedHandler(Json(FakeReddit.Initial));
        await PublicClient(handler, new()).FetchMoreAsync("post", [new("a", "subtree")], new(1), default);
        Assert.Equal("/comments/post.json", handler.Urls[0].AbsolutePath);
        Assert.Contains("comment=a", handler.Urls[0].Query);
    }
    [Theory]
    [InlineData(HttpStatusCode.Forbidden)]
    [InlineData(HttpStatusCode.Unauthorized)]
    public async Task PublicDenialStopsWithoutOAuthOrHostFallback(HttpStatusCode status)
    {
        var handler = new ScriptedHandler(new HttpResponseMessage(status));
        var ex = await Assert.ThrowsAsync<SourceException>(() => PublicClient(handler, new()).FetchThreadAsync("post", new(5), default));
        Assert.Equal("PublicJsonAccessDenied", ex.Code); Assert.Single(handler.Urls);
    }
    [Theory]
    [InlineData("<html>Blocked</html>", "UnexpectedSourcePayload")]
    [InlineData("{\"error\":403}", "PublicJsonAccessDenied")]
    public async Task PublicNonDataResponseIsNotReportedAsSuccessfulEmptyThread(string response, string code)
    {
        var handler = new ScriptedHandler(Json(response));
        var ex = await Assert.ThrowsAsync<SourceException>(() => PublicClient(handler, new()).FetchThreadAsync("post", new(2), default));
        Assert.Equal(code, ex.Code); Assert.Single(handler.Urls);
    }
    [Fact]
    public async Task PublicListingUsesCursorAndSharesLimiterWithComments()
    {
        const string listing = """{"kind":"Listing","data":{"after":"t3_next","children":[{"kind":"t3","data":{"id":"post","title":"A link post","subreddit":"test","num_comments":3,"url":"https://untrusted.test"}}]}}""";
        var handler = new ScriptedHandler(Json(listing), Json(FakeReddit.Initial));
        var delay = new RecordingDelay(); var client = PublicClient(handler, delay);
        var page = await client.FetchListingAsync(new("test", "top", "week", 25, "t3_previous"), default);
        Assert.Equal("t3_next", page.After); Assert.Equal("https://www.reddit.com/comments/post/", page.Posts.Single().Url);
        Assert.Equal("/r/test/top.json", handler.Urls[0].AbsolutePath); Assert.Contains("after=t3_previous", handler.Urls[0].Query);
        await client.FetchThreadAsync("post", new(1), default);
        Assert.Contains(delay.Delays, d => d.TotalSeconds > 5);
    }
    [Fact]
    public async Task ListingRejectsInjectedPathWithoutNetworkCall()
    {
        var handler = new ScriptedHandler();
        await Assert.ThrowsAsync<ArgumentException>(() => PublicClient(handler, new()).FetchListingAsync(new("../api/me"), default));
        Assert.Empty(handler.Urls);
    }
    [Fact]
    public async Task PublicRateLimitHonorsRetryAfter()
    {
        var response = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
        response.Headers.RetryAfter = new System.Net.Http.Headers.RetryConditionHeaderValue(TimeSpan.FromSeconds(15));
        var handler = new ScriptedHandler(response, Json(FakeReddit.Initial)); var delay = new RecordingDelay();
        await PublicClient(handler, delay).FetchThreadAsync("post", new(2), default);
        Assert.Equal(2, handler.Urls.Count); Assert.Contains(delay.Delays, d => d.TotalSeconds > 14);
    }
    internal static RedditClient PublicClient(ScriptedHandler handler, RecordingDelay delay) => new(new(handler),
        new() { Enabled = true, Mode = "PublicJson", UserAgent = "TopProblem-tests", RequestsPerMinute = 100 }, delay, NullLogger<RedditClient>.Instance);
    [Fact]
    public async Task RetryAfterIsHonoredAndEveryDataRequestConsumesBudget()
    {
        var throttle = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
        throttle.Headers.RetryAfter = new System.Net.Http.Headers.RetryConditionHeaderValue(TimeSpan.FromSeconds(7));
        var handler = new ScriptedHandler(Token(), throttle, Json(FakeReddit.Initial));
        var delay = new RecordingDelay(); var budget = new RequestBudget(3);
        var page = await Client(handler,delay).FetchThreadAsync("post",budget,default);
        Assert.Equal(2,budget.Used); Assert.Equal(3,page.Contents.Count);
        Assert.Contains(delay.Delays,d=>d.TotalSeconds>6);
        Assert.All(handler.Urls, u=>Assert.Contains(u.Host,new[]{"www.reddit.com","oauth.reddit.com"}));
    }
    [Fact]
    public async Task UnauthorizedRefreshesTokenOnce()
    {
        var handler = new ScriptedHandler(Token(), new(HttpStatusCode.Unauthorized), Token(), Json(FakeReddit.Initial));
        var budget=new RequestBudget(3);
        await Client(handler,new RecordingDelay()).FetchThreadAsync("post",budget,default);
        Assert.Equal(4,handler.Urls.Count); Assert.Equal(2,budget.Used);
    }
    [Fact]
    public async Task ForbiddenDoesNotRetry()
    {
        var handler=new ScriptedHandler(Token(),new(HttpStatusCode.Forbidden));
        var ex=await Assert.ThrowsAsync<SourceException>(()=>Client(handler,new RecordingDelay()).FetchThreadAsync("post",new(3),default));
        Assert.Equal("ThreadInaccessible",ex.Code); Assert.Equal(2,handler.Urls.Count);
    }
    [Fact]
    public async Task BudgetStopsRetryBeforeAnotherRequest()
    {
        var handler=new ScriptedHandler(Token(),new(HttpStatusCode.InternalServerError));
        await Assert.ThrowsAsync<BudgetExceededException>(()=>Client(handler,new RecordingDelay()).FetchThreadAsync("post",new(1),default));
        Assert.Equal(2,handler.Urls.Count);
    }
    [Fact]
    public async Task CancellationDoesNotSendRequest()
    {
        var handler=new ScriptedHandler(); var cts=new CancellationTokenSource(); cts.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(()=>Client(handler,new RecordingDelay()).FetchThreadAsync("post",new(1),cts.Token));
        Assert.Empty(handler.Urls);
    }
    [Fact]
    public async Task DisabledAccessDoesNotSendRequest()
    {
        var handler=new ScriptedHandler();
        var client=new RedditClient(new(handler),new(),new RecordingDelay(),NullLogger<RedditClient>.Instance);
        await Assert.ThrowsAsync<SourceException>(()=>client.FetchThreadAsync("post",new(1),default)); Assert.Empty(handler.Urls);
    }
    internal static RedditClient Client(ScriptedHandler handler,RecordingDelay delay)=>new(new(handler),new(){Enabled=true,AccessApproved=true,ClientId="test",ClientSecret="test",UserAgent="TopProblem-tests"},delay,NullLogger<RedditClient>.Instance);
    internal static HttpResponseMessage Token()=>Json("{\"access_token\":\"test-token\",\"expires_in\":3600}");
    internal static HttpResponseMessage Json(string value)=>new(HttpStatusCode.OK){Content=new StringContent(value)};
}
internal sealed class RecordingDelay : IRedditDelay
{
    public List<TimeSpan> Delays {get;}=[];
    public Task WaitAsync(TimeSpan delay,CancellationToken token){token.ThrowIfCancellationRequested();Delays.Add(delay);return Task.CompletedTask;}
}
internal sealed class ScriptedHandler(params HttpResponseMessage[] responses):HttpMessageHandler
{
    private readonly Queue<HttpResponseMessage> queue=new(responses);
    public List<Uri> Urls {get;}=[];
    public List<string?> Authorization {get;}=[];
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken token)
    {token.ThrowIfCancellationRequested();Urls.Add(request.RequestUri!);Authorization.Add(request.Headers.Authorization?.ToString());return Task.FromResult(queue.Dequeue());}
}
