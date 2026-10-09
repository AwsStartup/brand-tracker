using System.Text.Json;
using System.Text.RegularExpressions;
using BrandTracker.Application;
using BrandTracker.Domain;

namespace BrandTracker.Infrastructure.Connectors;

public static partial class RedditJsonParser
{
    [GeneratedRegex("^[a-z0-9]{1,32}$", RegexOptions.CultureInvariant)]
    private static partial Regex IdPattern();
    [GeneratedRegex("^[A-Za-z0-9_]{2,32}$", RegexOptions.CultureInvariant)]
    private static partial Regex SubredditPattern();

    public static string BareId(string id, string prefix)
    {
        var bare = id.StartsWith(prefix, StringComparison.Ordinal) ? id[prefix.Length..] : id;
        if (!IdPattern().IsMatch(bare)) throw new ArgumentException("Invalid Reddit ID.");
        return bare;
    }

    public static void ValidateSubreddit(string? subreddit)
    {
        if (subreddit is not null && !SubredditPattern().IsMatch(subreddit)) throw new ArgumentException("Invalid subreddit.");
    }

    public static string? Text(JsonElement item, string field) => item.TryGetProperty(field, out var value)
        && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
    public static int? Count(JsonElement item, string field) => item.TryGetProperty(field, out var value)
        && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number) ? number : null;

    public static SourceDocument Document(JsonElement item, string kind, string connector, DataOrigin origin, DateTimeOffset observed)
    {
        try
        {
            var post = kind == "t3";
            var id = (post ? "t3_" : "t1_") + BareId(Text(item, "id") ?? throw new SourceException("ParserChanged"), post ? "t3_" : "t1_");
            var root = post ? id : "t3_" + BareId(Text(item, "link_id") ?? throw new SourceException("ParserChanged"), "t3_");
            var parent = post ? null : Text(item, "parent_id") ?? throw new SourceException("ParserChanged");
            if (parent is not null)
            {
                if (!parent.StartsWith("t1_", StringComparison.Ordinal) && !parent.StartsWith("t3_", StringComparison.Ordinal))
                    throw new SourceException("ParserChanged");
                BareId(parent, parent[..3]);
            }
            var body = Text(item, post ? "selftext" : "body");
            var deleted = body is "[deleted]" or "[removed]";
            var text = deleted ? null : post ? string.Join("\n", new[] { Text(item, "title"), body }.Where(t => !string.IsNullOrWhiteSpace(t))) : body;
            DateTimeOffset? published = null;
            if (item.TryGetProperty("created_utc", out var timestamp) && timestamp.ValueKind == JsonValueKind.Number)
                published = DateTimeOffset.FromUnixTimeSeconds((long)timestamp.GetDouble());
            var score = Count(item, "score");
            var permalink = Text(item, "permalink");
            string? url = null;
            if (permalink is not null)
            {
                if (permalink.StartsWith('/') && !permalink.StartsWith("//", StringComparison.Ordinal)) permalink = "https://www.reddit.com" + permalink;
                if (Uri.TryCreate(permalink, UriKind.Absolute, out var uri) && uri.Scheme == "https"
                    && uri.Host is "www.reddit.com" or "reddit.com" && uri.UserInfo.Length == 0) url = uri.AbsoluteUri;
            }
            return new("reddit", id, post ? DocumentKind.Post : parent!.StartsWith("t3_", StringComparison.Ordinal) ? DocumentKind.Comment : DocumentKind.Reply,
                root, parent, text, published, score, score.HasValue ? MetricAvailability.Observed : MetricAvailability.NotProvided,
                Count(item, "num_comments"), !post, deleted, 1, new(connector, origin, observed, url));
        }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException or FormatException or OverflowException)
        {
            throw new SourceException("ParserChanged");
        }
    }

    public static SourceDocument[] ResolveContext(IEnumerable<SourceDocument> documents)
    {
        var distinct = documents.DistinctBy(d => d.ExternalId).ToArray();
        var ids = distinct.Select(d => d.ExternalId).ToHashSet();
        return distinct.Select(d => d with { ContextMissing = d.ParentExternalId is { } parent && !ids.Contains(parent) }).ToArray();
    }

    public static JsonElement Children(JsonElement listing)
    {
        if (listing.ValueKind != JsonValueKind.Object || !listing.TryGetProperty("data", out var data)
            || !data.TryGetProperty("children", out var children) || children.ValueKind != JsonValueKind.Array)
            throw new SourceException("ParserChanged");
        return children;
    }
}
