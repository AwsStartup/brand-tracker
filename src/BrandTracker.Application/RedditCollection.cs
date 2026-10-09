using System.Text.RegularExpressions;
using BrandTracker.Domain;

namespace BrandTracker.Application;

public sealed partial record RedditPostUrl(string PostId, string CanonicalUrl)
{
    [GeneratedRegex("^[a-z0-9]{1,32}$", RegexOptions.CultureInvariant)]
    private static partial Regex IdPattern();
    public static RedditPostUrl Parse(string input)
    {
        if (input.Length > 2048 || input.Contains('\\') || input.Contains('%')
            || !Uri.TryCreate(input.Trim(), UriKind.Absolute, out var uri) || uri.Scheme != "https"
            || !uri.IsDefaultPort || uri.UserInfo.Length != 0
            || uri.Host is not ("reddit.com" or "www.reddit.com" or "old.reddit.com" or "np.reddit.com" or "redd.it"))
            throw new ArgumentException("Dùng URL HTTPS của bài Reddit: reddit.com/r/.../comments/ID/... hoặc redd.it/ID.");
        var parts = uri.AbsolutePath.Split('/', StringSplitOptions.RemoveEmptyEntries);
        string? id = uri.Host == "redd.it" && parts.Length == 1 ? parts[0]
            : parts.Length >= 2 && parts[0] == "comments" ? parts[1]
            : parts.Length >= 4 && parts[0] == "r" && parts[2] == "comments" ? parts[3] : null;
        if (id is null || !IdPattern().IsMatch(id))
            throw new ArgumentException("URL phải chứa ID bài viết; link chia sẻ /s/ chưa được hỗ trợ. Mở bài và copy permalink.");
        // Never fetch the supplied host/path/query; construct every source request from this validated ID.
        return new(id, $"https://www.reddit.com/comments/{id}/");
    }
}

public sealed record ThreadLimits(int MaxDocuments = 1000, int MaxRequests = 30, int MaxDepth = 10)
{
    public void Validate()
    {
        if (MaxDocuments is < 1 or > 5000 || MaxRequests is < 1 or > 100 || MaxDepth is < 1 or > 10)
            throw new ArgumentException("Limits: 1–5000 documents, 1–100 requests, depth 1–10.");
    }
}

// Checkpoint is server-owned, persisted atomically with its documents. Never accept it from the browser.
public sealed record ThreadCheckpoint(int Version, bool Initialized, string[] Pending, string[] Expanded,
    Dictionary<string, int> Depths, int Requests, int? ReportedComments, string? IncompleteReason)
{
    public static ThreadCheckpoint Empty => new(1, false, [], [], [], 0, null, null);
}
public sealed record ThreadBatch(SourceDocument[] Documents, ThreadCheckpoint Checkpoint, bool Finished, string? StopReason);
public interface IRedditThreadSource
{
    Task<ThreadBatch> ReadAsync(string postId, ThreadLimits limits, ThreadCheckpoint checkpoint, CancellationToken cancellationToken);
}
public sealed record CollectionRunView(Guid Id, string Url, string PostId, string Status, string? StopReason,
    int Documents, int Posts, int Comments, int Replies, int Requests, DateTimeOffset CreatedAt, string Origin);
public sealed record CollectionRunData(CollectionRunView Run, SourceDocument[] Documents);
public interface IRedditCollectionStore
{
    Task<Guid> SubmitAsync(ProcessingScope scope, string url, ThreadLimits limits, CancellationToken cancellationToken);
    Task<CollectionRunView[]> ListAsync(Guid tenantId, Guid brandId, CancellationToken cancellationToken);
    Task<CollectionRunData?> ReadAsync(Guid tenantId, Guid brandId, Guid runId, CancellationToken cancellationToken);
}
