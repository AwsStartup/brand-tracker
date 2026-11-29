using TopProblem.Infrastructure;

namespace TopProblem.Api;

public static class CrawlGatewayCapabilities
{
    // Configured is deliberately not a live-health claim. Reddit retains its existing access gate.
    public static bool CanDiscover(string source, LiveResearchOptions live, ConversationSourceOptions sources,
        RedditOptions reddit, bool browserReady, CrawlGatewayRouter gateways) => live.Enabled &&
        (source == "reddit" ? reddit.IsConfigured : sources.IsEnabled(source) && (browserReady || gateways.Providers(source, "search").Any()));
}
