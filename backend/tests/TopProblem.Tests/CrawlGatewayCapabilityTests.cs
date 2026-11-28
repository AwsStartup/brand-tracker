using TopProblem.Api;
using TopProblem.Infrastructure;
using TopProblem.Core;

namespace TopProblem.Tests;

public class CrawlGatewayCapabilityTests
{
    private sealed class NoNetwork : ICrawlGatewayTransport
    {
        public Task<CrawlGatewayResponse> SendAsync(CrawlGatewayDefinition p, CrawlGatewayRequest r, CancellationToken ct) => throw new InvalidOperationException("capabilities must not crawl");
    }
    [Fact]
    public void MissingBrowserCanUseConfiguredBackupWhileSourceAndLiveSwitchesRemainAuthoritative()
    {
        var options = new CrawlGatewayOptions { Enabled = true, Providers = [new() { Id = "test", Arguments = ["bridge.py"], SearchSources = ["youtube", "reddit"] }] };
        var router = new CrawlGatewayRouter(options, new NoNetwork());
        var live = new LiveResearchOptions(); var sources = new ConversationSourceOptions(); var reddit = new RedditOptions();
        Assert.True(CrawlGatewayCapabilities.CanDiscover("youtube", live, sources, reddit, false, router));
        Assert.False(CrawlGatewayCapabilities.CanDiscover("facebook", live, sources, reddit, false, router));
        Assert.False(CrawlGatewayCapabilities.CanDiscover("reddit", live, sources, reddit, false, router));
        sources.YouTubeEnabled = false;
        Assert.False(CrawlGatewayCapabilities.CanDiscover("youtube", live, sources, reddit, false, router));
        sources.YouTubeEnabled = true; live.Enabled = false;
        Assert.False(CrawlGatewayCapabilities.CanDiscover("youtube", live, sources, reddit, false, router));
        live.Enabled = true; options.Enabled = false;
        Assert.False(CrawlGatewayCapabilities.CanDiscover("youtube", live, sources, reddit, false, router));
        Assert.True(CrawlGatewayCapabilities.CanDiscover("youtube", live, sources, reddit, true, router));
    }
}
