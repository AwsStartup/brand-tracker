using System.Text.Json;
using System.Text.RegularExpressions;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record ImportPreview(IReadOnlyList<Content> Contents, int OrphanComments, IReadOnlyList<string> Warnings);

public static class LegacyImporter
{
    public static ImportPreview Parse(string ndjson, DateTime now, int retentionHours = 24)
    {
        if (ndjson == null) throw new ArgumentException("NDJSON is required.");
        if (ndjson.Length > 5_000_000) throw new ArgumentException("Import exceeds 5 MB.");
        var contents = new Dictionary<string, Content>();
        var lineNumber = 0;
        foreach (var line in ndjson.Split('\n'))
        {
            lineNumber++;
            if (string.IsNullOrWhiteSpace(line)) continue;
            if (contents.Count >= 5000) throw new ArgumentException("Import exceeds 5,000 objects.");
            JsonDocument json;
            try { json = JsonDocument.Parse(line); }
            catch (JsonException) { throw new ArgumentException($"Invalid NDJSON at line {lineNumber}."); }
            using (json)
            {
                var data = json.RootElement;
                if (data.ValueKind != JsonValueKind.Object) throw new ArgumentException($"Expected object at line {lineNumber}.");
                var post = data.TryGetProperty("title", out _);
                var id = RedditParser.Text(data, "id");
                if (id == null || !Regex.IsMatch(id, "^(?:t[13]_)?[a-z0-9]{1,32}$")) throw new ArgumentException($"Invalid ID at line {lineNumber}.");
                var bare = id.StartsWith("t1_") || id.StartsWith("t3_") ? id[3..] : id;
                var external = $"{(post ? "t3" : "t1")}_{bare}";
                var postId = post ? bare : RedditParser.Text(data, "link_id")?.Replace("t3_", "");
                if (postId != null && !Regex.IsMatch(postId, "^[a-z0-9]{1,32}$")) throw new ArgumentException($"Invalid thread ID at line {lineNumber}.");
                // Original crawler writes mixed rows with no relation. File order does not establish a parent.
                var c = RedditParser.Normalize(JsonSerializer.SerializeToElement(new
                {
                    id = bare, name = external, title = RedditParser.Text(data, "title"),
                    selftext = RedditParser.Text(data, "selftext"), body = RedditParser.Text(data, "body"),
                    parent_id = RedditParser.Text(data, "parent_id"), author = RedditParser.Text(data, "author"),
                    subreddit = RedditParser.Text(data, "subreddit"), score = RedditParser.Number(data, "score"),
                    created_utc = data.TryGetProperty("created_utc", out var ts) ? ts : default(JsonElement?)
                }), post ? "t3" : "t1", postId ?? "unknown", now, retentionHours);
                c.Source = "legacy";
                c.Id = $"legacy:{external}";
                c.PostId = postId == null ? null : $"legacy:t3_{postId}";
                c.ParentId = c.ParentId?.Replace("reddit:", "legacy:");
                if (postId == null) c.Permalink = null;
                // Identity isolated from live Reddit to avoid incomplete imports overwriting live records.
                c.ContentHash = RedditParser.Hash(c.Title, c.Body, c.ParentId, c.Author, c.Availability);
                contents[c.Id] = c;
            }
        }
        var orphans = contents.Values.Count(c => c.Kind == "Comment" && (c.PostId == null || c.ParentId == null));
        return new(contents.Values.ToArray(), orphans, orphans == 0 ? [] :
            [$"{orphans} comments lack thread/parent metadata; missing-thread comments stay outside thread metrics, while missing parents have unknown depth."]);
    }
}
