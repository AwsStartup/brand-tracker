using TopProblem.Infrastructure;

namespace TopProblem.Api;

internal sealed record BootstrapContext(
    string ConnectionString,
    string? ApiKey,
    bool ProxyEnabled,
    RedditOptions RedditOptions,
    SearchOptions SearchOptions,
    IntelligenceOptions IntelligenceOptions,
    ConversationSourceOptions SourceOptions,
    BusinessOptions BusinessOptions,
    ContentStorageOptions ContentStorageOptions,
    RuntimeSecurityPolicyStore SecurityPolicyStore);

internal sealed class ArtifactStorageHttpClient : IDisposable
{
    public HttpClient Client { get; } = new(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false })
    { Timeout = TimeSpan.FromSeconds(60) };

    public void Dispose() => Client.Dispose();
}
