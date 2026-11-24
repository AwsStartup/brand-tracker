using Microsoft.EntityFrameworkCore;
using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class GatewayReliabilityTests
{
    private sealed class Transport(string error) : ICrawlGatewayTransport
    {
        public List<string> Calls = [];
        public Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition provider, CrawlGatewayRequest request, CancellationToken ct)
        { Calls.Add(provider.Id); return Task.FromResult(new CrawlGatewayResponse(1,request.Source,request.Operation,ErrorCode:error)); }
    }

    [Theory]
    [InlineData("RATE_LIMITED", "SourceRateLimited")]
    [InlineData("NEED_LOGIN", "NativeSearchLoginRequired")]
    [InlineData("SourceAccessDenied", "SourceAccessDenied")]
    [InlineData("PLATFORM_BLOCKED", "NativeSearchChallenge")]
    public async Task TerminalErrorRemainsTerminalWhileCircuitIsCoolingDown(string error,string expected)
    {
        var options=new CrawlGatewayOptions { Enabled=true, Providers=[new() { Id="tool",Endpoint="http://127.0.0.1:8092",FetchSources=["reddit"] }] };
        var transport=new Transport(error);var router=new CrawlGatewayRouter(options,transport);
        for(var attempt=0;attempt<2;attempt++)
            Assert.Equal(expected,(await Assert.ThrowsAsync<SourceException>(()=>router.CallAsync(options.Providers[0],new("fetch","reddit","post"),new(10),default))).Code);
        Assert.Single(transport.Calls);
    }

    [SqlFact]
    public async Task ToolTransientFailuresUseDurableBoundedRecoveryWithoutChangingCheckpoint()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;
        foreach(var code in new[] { "GatewayUnavailable","GatewayTimeout","GatewayTransportFailure","GatewayCircuitOpen" })
        {
            var run=new CrawlRun { PostExternalId="post", IdempotencyKey=code,RequestHash="test",InitialFetched=true,
                PendingJson="[{\"Id\":\"pinned\",\"Kind\":\"gateway-page\"}]",MaxRequests=20 };
            db.CrawlRuns.Add(run);await db.SaveChangesAsync();
            await using(var lease=await CrawlExecutionLease.AcquireAsync(db,run.Id,default))
            {
                Assert.NotNull(lease);run.State="Partial";run.ErrorCode=code;
                Assert.True(await lease.DeferAsync(run,new SourceException(code)));
                await lease.FinishAsync(run,0);
            }
            var saved=await db.CrawlRuns.AsNoTracking().SingleAsync(x=>x.Id==run.Id);
            Assert.Equal("Queued",saved.State);Assert.NotNull(saved.NextAttemptUtc);
            Assert.Equal(run.PendingJson,saved.PendingJson);Assert.Equal(code,saved.RecoveryReason);
        }
    }

    [SqlFact]
    public async Task ToolRecoveryNeverRetriesAccessCursorOrBudgetFailures()
    {
        await using var fixture=await SqlTestDb.CreateAsync();var db=fixture.Db;
        var run=new CrawlRun { PostExternalId="post",IdempotencyKey="terminal-tools",RequestHash="test",MaxRequests=20 };
        db.CrawlRuns.Add(run);await db.SaveChangesAsync();
        await using var lease=await CrawlExecutionLease.AcquireAsync(db,run.Id,default);
        foreach(var code in new[] { "SourceAccessDenied","NativeSearchLoginRequired","NativeSearchChallenge","GatewayNotInstalled",
            "InvalidSourceCursor","GatewayRequestBudget","GatewayCursorCapacity","GatewayUnresolvedItems" })
            Assert.False(await lease!.DeferAsync(run,new SourceException(code)));
        run.MaxRequests=0;
        Assert.False(await lease!.DeferAsync(run,new SourceException("GatewayTimeout")));
        Assert.Equal("RequestBudget",run.ErrorCode);
        await lease.FinishAsync(run,0);
    }
}
