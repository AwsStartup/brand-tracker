using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class FacebookUrlResolver(SourceHttp http, ConversationSourceOptions options)
{
    public async Task<FacebookUrlInput> ResolveAsync(string reference, string? cursor, RequestBudget budget, CancellationToken ct)
    {
        if (!options.FacebookEnabled) throw new SourceException("SourceDisabled");
        FacebookResolutionCursor? state;
        try { state = JsonSerializer.Deserialize<FacebookResolutionCursor>(cursor ?? "null"); }
        catch (JsonException) { throw new SourceException("InvalidSourceCursor"); }
        if (state?.FacebookUrlVersion != 1 || state.Url == null) throw new SourceException("InvalidSourceCursor");
        FacebookUrlInput input;
        try { input = FacebookUrlInput.Parse(state.Url); }
        catch (ArgumentException) { throw new SourceException("InvalidSourceCursor"); }
        if (input.Id != reference) throw new SourceException("InvalidSourceCursor");
        var current = input;
        var visited = new HashSet<string>(StringComparer.Ordinal);
        for (var hop = 0; hop < 4; hop++)
        {
            ct.ThrowIfCancellationRequested();
            if (!current.NeedsResolution) return current;
            if (!visited.Add(current.Url)) throw new SourceException("FacebookRedirectLoop");
            var page = await http.GetRedirectPageAsync(current.Url, budget, ct);
            if (page.Location != null)
            {
                if (!Uri.TryCreate(new Uri(current.Url), page.Location, out var destination)) throw new SourceException("FacebookRedirectRejected");
                if (destination.Scheme != "https" || !destination.IsDefaultPort || destination.UserInfo.Length > 0 ||
                    destination.Host is not ("facebook.com" or "www.facebook.com" or "m.facebook.com"))
                    throw new SourceException("FacebookRedirectRejected");
                if (destination.AbsolutePath.StartsWith("/login", StringComparison.Ordinal) || destination.AbsolutePath.StartsWith("/checkpoint", StringComparison.Ordinal))
                    throw new SourceException("FacebookLoginRequired");
                try { current = FacebookUrlInput.Parse(destination.AbsoluteUri); }
                catch (ArgumentException) { throw new SourceException("FacebookUrlUnresolved"); }
                continue;
            }
            try { return current with { Id = ReadId(page.Html, current.Url) ?? throw new SourceException("FacebookUrlUnresolved") }; }
            catch (RegexMatchTimeoutException) { throw new SourceException("FacebookUrlUnresolved"); }
        }
        if (!current.NeedsResolution) return current;
        throw new SourceException("FacebookRedirectLimit");
    }

    public static string? ReadId(string html, string requestedUrl)
    {
        var matches = new HashSet<string>(StringComparer.Ordinal);
        // Canonical metadata is scoped to this page. Never accept the first arbitrary storyID,
        // which may belong to an ad, recommendation or quoted post.
        foreach (Match tag in Regex.Matches(html, @"<meta\b[^>]*>", RegexOptions.IgnoreCase, TimeSpan.FromSeconds(2)))
        {
            var attributes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (Match attribute in Regex.Matches(tag.Value, "([a-zA-Z_:][a-zA-Z0-9_:.-]*)\\s*=\\s*([\"'])(.*?)\\2", RegexOptions.Singleline, TimeSpan.FromSeconds(2)))
                attributes[attribute.Groups[1].Value] = WebUtility.HtmlDecode(attribute.Groups[3].Value);
            if (attributes.GetValueOrDefault("property") != "og:url" || !attributes.TryGetValue("content", out var url)) continue;
            try { matches.Add(SourceIds.Parse("facebook", url)); } catch (ArgumentException) { }
        }
        foreach (Match script in Regex.Matches(html, @"<script\b[^>]*>(?<json>[\s\S]*?)</script\s*>", RegexOptions.IgnoreCase, TimeSpan.FromSeconds(2)))
        {
            var raw = script.Groups["json"].Value.Trim();
            if (!raw.StartsWith('{')) continue;
            JsonDocument doc;
            try { doc = JsonDocument.Parse(raw); } catch (JsonException) { continue; }
            using (doc)
            {
                var stack = new Stack<JsonElement>(); stack.Push(doc.RootElement); var visited = 0;
                while (stack.TryPop(out var item) && visited++ < 100000)
                {
                    if (item.ValueKind == JsonValueKind.Object)
                    {
                        var url = Engagement.Text(Engagement.At(item, "url")) ?? Engagement.Text(Engagement.At(item, "permalink"));
                        if (SamePostUrl(url, requestedUrl))
                        {
                            var id = Engagement.Text(Engagement.At(item, "post_id"));
                            if (id != null && Regex.IsMatch(id, "^[1-9][0-9]{0,24}$")) matches.Add(id);
                            var relay = Engagement.Text(Engagement.At(item, "id"));
                            try
                            {
                                var parts = relay == null ? [] : Encoding.UTF8.GetString(Convert.FromBase64String(relay)).Split(':');
                                if (parts.Length == 4 && parts[0] == "S" && parts[1].StartsWith('_') && parts[2] == parts[3] && Regex.IsMatch(parts[2], "^[1-9][0-9]{0,24}$")) matches.Add(parts[2]);
                            }
                            catch (FormatException) { }
                        }
                        foreach (var property in item.EnumerateObject()) if (property.Value.ValueKind is JsonValueKind.Object or JsonValueKind.Array) stack.Push(property.Value);
                    }
                    else if (item.ValueKind == JsonValueKind.Array) foreach (var child in item.EnumerateArray()) stack.Push(child);
                }
            }
        }
        if (matches.Count > 1) throw new SourceException("FacebookUrlAmbiguous");
        return matches.SingleOrDefault();
    }

    private static bool SamePostUrl(string? candidate, string expected)
    {
        if (candidate == null) return false;
        try { return FacebookUrlInput.Parse(candidate).Url == expected; } catch (ArgumentException) { return false; }
    }
}
