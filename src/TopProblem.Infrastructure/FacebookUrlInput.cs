using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record FacebookUrlInput(string Id, string Url)
{
    public bool NeedsResolution => Id.StartsWith("url_", StringComparison.Ordinal);
    public string? InitialCursor => NeedsResolution ? JsonSerializer.Serialize(new FacebookResolutionCursor(1, Url)) : null;

    public static FacebookUrlInput Parse(string url)
    {
        if (url?.Length > 2048 || !Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme != "https" ||
            !uri.IsDefaultPort || uri.UserInfo.Length > 0 || uri.Host is not ("facebook.com" or "www.facebook.com" or "m.facebook.com"))
            throw new ArgumentException("Dùng URL bài Facebook HTTPS đầy đủ.");
        try {
            var id = SourceIds.Parse("facebook", url!);
            var group = Regex.Match(uri.AbsolutePath, @"^/groups/([A-Za-z0-9_.-]+)/(?:posts|permalink)/[1-9][0-9]{0,24}/?$");
            return new(id, group.Success ? $"https://www.facebook.com/groups/{group.Groups[1].Value}/permalink/{id}/" : "https://www.facebook.com/" + id);
        }
        catch (ArgumentException) { }
        var path = uri.AbsolutePath.TrimEnd('/');
        if (!Regex.IsMatch(path, @"^/(?:[A-Za-z0-9_.-]+/posts/|groups/[A-Za-z0-9_.-]+/(?:posts|permalink)/)?pfbid[A-Za-z0-9]{8,150}$") &&
            !Regex.IsMatch(path, @"^/share/p/[A-Za-z0-9]{5,100}$"))
            throw new ArgumentException("Dùng link bài có ID số, pfbid hoặc /share/p/. Chưa hỗ trợ link trang cá nhân, tìm kiếm và video chia sẻ.");
        var canonical = "https://www.facebook.com" + path;
        // Only an internal queue reference. Content IDs always use the resolved numeric ID.
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(canonical))).ToLowerInvariant();
        return new("url_" + hash[..28], canonical);
    }
}

public sealed record FacebookResolutionCursor(int FacebookUrlVersion, string Url);
