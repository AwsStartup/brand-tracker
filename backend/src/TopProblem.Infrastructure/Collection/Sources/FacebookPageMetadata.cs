using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class FacebookPageMetadata
{
    // Public previews often contain only a truncated description. Keep a verified title,
    // never promote og:description into the original post body or invent engagement counts.
    public static bool ApplyTitle(Content post, string postId, string html)
    {
        var ids = new HashSet<string>(StringComparer.Ordinal);
        string? title = null;
        DateTime? published = null;
        foreach (Match tag in Regex.Matches(html, @"<meta\b[^>]*>", RegexOptions.IgnoreCase, TimeSpan.FromSeconds(2)))
        {
            var attrs = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (Match attr in Regex.Matches(tag.Value, "([a-zA-Z_:][a-zA-Z0-9_:.-]*)\\s*=\\s*([\"'])(.*?)\\2", RegexOptions.Singleline, TimeSpan.FromSeconds(2)))
                attrs[attr.Groups[1].Value] = WebUtility.HtmlDecode(attr.Groups[3].Value);
            if (!attrs.TryGetValue("content", out var value)) continue;
            if (attrs.GetValueOrDefault("property") == "og:title") title = value.Trim();
            if (attrs.GetValueOrDefault("property") == "article:published_time" &&
                DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var timestamp))
                published = CollectionPublicationWindow.ValidDate(timestamp.UtcDateTime, DateTime.UtcNow);
            if (attrs.GetValueOrDefault("property") == "og:url")
                try { ids.Add(SourceIds.Parse("facebook", value)); } catch (ArgumentException) { }
        }
        if (ids.Count != 1 || !ids.Contains(postId) || string.IsNullOrWhiteSpace(title)) return false;
        if (title.EndsWith(" | Facebook", StringComparison.Ordinal)) title = title[..^11];
        if (title is "" or "Facebook") return false;
        if (string.IsNullOrWhiteSpace(post.Body)) post.Title = title[..Math.Min(1000, title.Length)];
        post.CreatedUtc ??= published;
        post.ContentHash = RedditParser.Hash(post.Title, post.Body, post.ParentId, post.Author, post.Availability);
        SignalFilter.Apply(post);
        return true;
    }
}
