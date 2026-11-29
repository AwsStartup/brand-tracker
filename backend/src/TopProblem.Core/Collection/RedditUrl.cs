using System.Text.RegularExpressions;

namespace TopProblem.Core;

public static partial class RedditUrl
{
    public static string ParsePostId(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme != "https" || !uri.IsDefaultPort || uri.UserInfo.Length > 0)
            throw new ArgumentException("Use an HTTPS Reddit post URL.");
        var host = uri.Host.ToLowerInvariant();
        var path = uri.AbsolutePath;
        var match = host == "redd.it" ? ShortPath().Match(path) :
            host is "reddit.com" or "www.reddit.com" or "old.reddit.com" ? PostPath().Match(path) : Match.Empty;
        if (!match.Success) throw new ArgumentException("URL must identify a Reddit thread, not an arbitrary website.");
        return match.Groups[1].Value.ToLowerInvariant();
    }
    [GeneratedRegex(@"^/(?:r/[A-Za-z0-9_]+/)?comments/([a-zA-Z0-9]{1,32})(?:\.json)?(?:/|$)")] private static partial Regex PostPath();
    [GeneratedRegex(@"^/([a-zA-Z0-9]{1,32})/?$")] private static partial Regex ShortPath();
}
