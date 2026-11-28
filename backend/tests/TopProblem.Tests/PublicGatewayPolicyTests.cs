using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Tests;
public class PublicGatewayPolicyTests
{
    [Fact] public async Task ExplicitPublicDiscoverySkipsNativeAndContinuesAfterEmptyIndex()
    {
        var transport=new Transport();var router=new CrawlGatewayRouter(new(){Enabled=true,Providers=[Provider("empty"),Provider("index")]},transport);
        var result=await new GatewaySocialSearch(new NeverNative(),router).SearchPublicAsync("youtube","AWS",2,default);
        Assert.Single(result.Urls);Assert.Equal("public-web:index",result.ContextMode);Assert.Equal(new[]{"empty","index"},transport.Calls);
        Assert.All(router.Health(),h=>Assert.Equal("public-web",h.Source));
    }
    [Fact] public async Task PublicIndexRateLimitCannotBecomeAnotherProviderOrPlatformAttempt()
    {
        var transport=new Transport{RateLimit=true};var router=new CrawlGatewayRouter(new(){Enabled=true,Providers=[Provider("index"),Provider("backup")]},transport);
        var search=new GatewaySocialSearch(new NeverNative(),router);
        Assert.Equal("SourceRateLimited",(await search.SearchPublicAsync("youtube","AWS",2,default)).Limitation);
        Assert.Equal("SourceRateLimited",(await search.SearchPublicAsync("tiktok","AWS",2,default)).Limitation);
        Assert.Single(transport.Calls);Assert.Single(router.Health());
    }
    private static CrawlGatewayDefinition Provider(string id)=>new(){Id=id,Arguments=["fixture"],SearchSources=["youtube","tiktok"],PublicDiscovery=true};
    private sealed class NeverNative:ISocialSearch
    {
        public bool CanSearch(string source)=>true;
        public Task<SocialSearchResult> SearchAsync(string source,string q,int l,CancellationToken ct,string sort="relevance",string timeRange="all")=>throw new InvalidOperationException("Must not search platform");
    }
    private sealed class Transport:ICrawlGatewayTransport
    {
        public bool RateLimit;public List<string> Calls=[];
        public Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition p,CrawlGatewayRequest r,CancellationToken ct)
        {Calls.Add(p.Id);return Task.FromResult(RateLimit?new CrawlGatewayResponse(1,r.Source,r.Operation,ErrorCode:"RATE_LIMITED",Usage:new(1,6,"upstream-http-attempt","metered")):
            new(1,r.Source,r.Operation,Search:new(p.Id=="empty"?[]:["https://youtube.com/watch?v=3XFODda6YXo"]),Usage:new(1,6,"upstream-http-attempt","metered")));}
    }
}
