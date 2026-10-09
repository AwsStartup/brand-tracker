using BrandTracker.Domain;

namespace BrandTracker.Application;

public sealed record ConnectorCapabilities(string Id, DataOrigin Origin, bool CanSearchPosts,
    bool CanReadComments, bool CanReadReplies, bool CanExpandMore, bool NativeTimeWindow,
    string SearchScope, string Readiness);
public sealed record SearchRequest(QueryWindow Query, int Limit = 25, string? Cursor = null);
public sealed record ThreadRequest(string PostId, int MaxDocuments = 100, int MaxDepth = 5);
public sealed record ConnectorPage(SourceDocument[] Documents, string? NextCursor, CollectionCoverage Coverage);

public interface ISocialConnector
{
    ConnectorCapabilities Capabilities { get; }
    Task<ConnectorPage> SearchAsync(SearchRequest request, CancellationToken cancellationToken);
    Task<ConnectorPage> GetThreadAsync(ThreadRequest request, CancellationToken cancellationToken);
}

public interface ISentimentClassifier
{
    Task<ClassificationResult> ClassifyAsync(ClassificationInput input, CancellationToken cancellationToken);
}

public sealed class SourceException(string code, TimeSpan? retryAfter = null) : Exception(code)
{
    public string Code { get; } = code;
    public TimeSpan? RetryAfter { get; } = retryAfter;
}
