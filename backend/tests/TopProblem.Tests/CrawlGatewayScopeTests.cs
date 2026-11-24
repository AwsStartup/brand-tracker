using TopProblem.Core;
using TopProblem.Infrastructure;

namespace TopProblem.Tests;

public class CrawlGatewayScopeTests
{
    private sealed class Transport : ICrawlGatewayTransport
    {
        public Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition p, CrawlGatewayRequest r, CancellationToken ct) =>
            Task.FromResult(r.Sort == "relevance" ? new CrawlGatewayResponse(1, r.Source, r.Operation, Search: new([])) :
                new(1, r.Source, r.Operation, ErrorCode: "GatewayUnsupportedScope"));
    }
    [Fact]
    public async Task UnsupportedFiltersAndEmptyResultsDoNotTripInfrastructureCircuit()
    {
        var p = new CrawlGatewayDefinition { Id = "test", Arguments = ["bridge.py"], SearchSources = ["youtube"] };
        var router = new CrawlGatewayRouter(new() { Enabled = true, Providers = [p], FailureThreshold = 1 }, new Transport());
        await Assert.ThrowsAsync<SourceException>(() => router.CallAsync(p, new("search", "youtube", Sort: "new"), null, default));
        Assert.Equal(0, Assert.Single(router.Health()).Failures);
        var result = await router.CallAsync(p, new("search", "youtube"), null, default);
        Assert.Empty(result.Search!.Urls); Assert.Equal("Ready", Assert.Single(router.Health()).State);
    }
}
