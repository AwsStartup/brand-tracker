using System.Text.RegularExpressions;

namespace TopProblem.Core;

public static class SourceIds
{
    public static string Parse(string source, string url) => source switch
    {
        "reddit" or "reddit-archive" => RedditUrl.ParsePostId(url),
        "youtube" => YouTubeId(url),
        "hackernews" => HackerNewsId(url),
        _ => throw new ArgumentException("Unknown source.")
    };
    public static string PostKey(string source, string id) => source == "youtube" ? $"youtube:v_{id}" : $"{source}:t3_{id}";
    private static string HackerNewsId(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme != "https" || !uri.IsDefaultPort || uri.UserInfo.Length > 0 ||
            uri.Host != "news.ycombinator.com" || uri.AbsolutePath != "/item") throw new ArgumentException("Use an HTTPS Hacker News item URL.");
        var ids = uri.Query.TrimStart('?').Split('&').Where(p => p.StartsWith("id=", StringComparison.Ordinal)).ToArray();
        if (ids.Length != 1 || !Regex.IsMatch(ids[0][3..], "^[1-9][0-9]{0,17}$")) throw new ArgumentException("Invalid Hacker News item URL.");
        return ids[0][3..];
    }
    private static string YouTubeId(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme != "https" || !uri.IsDefaultPort || uri.UserInfo.Length > 0)
            throw new ArgumentException("Use an HTTPS YouTube video URL.");
        var parts = uri.AbsolutePath.Split('/', StringSplitOptions.RemoveEmptyEntries);
        string? id = null;
        if (uri.Host == "youtu.be" && parts.Length == 1) id = parts[0];
        else if (uri.Host is "youtube.com" or "www.youtube.com" or "m.youtube.com")
        {
            if (uri.AbsolutePath == "/watch") id = uri.Query.TrimStart('?').Split('&').FirstOrDefault(x => x.StartsWith("v="))?[2..];
            else if (parts.Length == 2 && parts[0] is "shorts" or "live" or "embed") id = parts[1];
        }
        if (id == null || !Regex.IsMatch(id, "^[A-Za-z0-9_-]{11}$")) throw new ArgumentException("Invalid YouTube video URL.");
        return id;
    }
}

public sealed record SourcePage(IReadOnlyList<Content> Contents, string? NextCursor, string? Warning = null);
public interface IConversationSource
{
    string Name { get; }
    Task<SourcePage> FetchAsync(string postId, string? cursor, RequestBudget budget, CancellationToken token);
}
