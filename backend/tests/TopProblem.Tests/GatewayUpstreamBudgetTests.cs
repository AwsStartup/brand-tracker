using TopProblem.Core;
using TopProblem.Infrastructure;
namespace TopProblem.Tests;
public class GatewayUpstreamBudgetTests
{
    [Fact] public async Task WorkerReceivesOnlyRemainingBudgetAndSqlAuthorizerChargesEveryKnownAttempt()
    {
        var provider=new CrawlGatewayDefinition{Id="test",Arguments=["fixture"],FetchSources=["youtube"]};var transport=new Transport();
        var router=new CrawlGatewayRouter(new(){Enabled=true,Providers=[provider]},transport);var authorizations=0;
        var budget=new RequestBudget(4,_=>{authorizations++;return Task.CompletedTask;});await budget.TakeAsync(default);
        await router.CallAsync(provider,new("fetch","youtube","3XFODda6YXo"),budget,default);
        Assert.Equal(3,transport.Request!.MaxRequests);Assert.Equal(3,authorizations);Assert.Equal(3,budget.Used);Assert.Equal(1,budget.Remaining);
        Assert.Equal(2,Assert.Single(router.Health()).UpstreamRequests);
    }
    [Fact] public async Task ExhaustedBudgetNeverStartsWorkerAndOverReportedUsageCannotPersistPage()
    {
        var provider=new CrawlGatewayDefinition{Id="test",Arguments=["fixture"],FetchSources=["youtube"]};var transport=new Transport();
        var router=new CrawlGatewayRouter(new(){Enabled=true,Providers=[provider]},transport);
        await Assert.ThrowsAsync<BudgetExceededException>(()=>router.CallAsync(provider,new("fetch","youtube","3XFODda6YXo"),new(0),default));Assert.Null(transport.Request);
        var error=await Assert.ThrowsAsync<SourceException>(()=>router.CallAsync(provider,new("fetch","youtube","3XFODda6YXo"),new(1),default));Assert.Equal("GatewayInvalidPayload",error.Code);
    }
    [Fact] public void CommentProvidersPrecedeMetadataRegardlessOfRegistrationOrder()
    {
        var meta=new CrawlGatewayDefinition{Id="metadata",Arguments=["fixture"],FetchSources=["youtube"]};
        var comments=new CrawlGatewayDefinition{Id="comments",Arguments=["fixture"],FetchSources=["youtube"],FetchPriority=10};
        Assert.Equal(new[]{"comments","metadata"},new CrawlGatewayRouter(new(){Enabled=true,Providers=[meta,comments]},new Transport()).Providers("youtube","fetch").Select(p=>p.Id));
    }
    private sealed class Transport:ICrawlGatewayTransport
    {
        public CrawlGatewayRequest? Request;
        public Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition p,CrawlGatewayRequest r,CancellationToken ct)
        {Request=r;const string key="youtube:v_3XFODda6YXo";return Task.FromResult(new CrawlGatewayResponse(1,r.Source,r.Operation,
            Page:new([new(){Id=key,PostId=key,ExternalId="v_3XFODda6YXo",Source="youtube",Kind="Post",Permalink="https://youtube.com/watch?v=3XFODda6YXo"}],null),Complete:true,Usage:new(2,6,"upstream-http-attempt","metered")));}
    }
}
