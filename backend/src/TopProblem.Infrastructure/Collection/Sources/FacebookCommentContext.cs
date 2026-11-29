using System.Text.Json;
using System.Text.Json.Nodes;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

// Parent-story paths are documented by upstream scraper/comments.py (_extract_post_info).
// Only accept the matching Story; comment text is never used as the original post.
public static class FacebookCommentContext
{
    public static bool EnrichPost(Content post, JsonElement comment, string postId)
    {
        foreach (var story in new[] {
            Engagement.At(comment, "parent_post_story"),
            Engagement.At(comment, "comet_comment_author_name_and_badges_renderer", "comment", "parent_post_story") })
        {
            var fields = FacebookPostData.Read(story, postId);
            if (fields == null) continue;
            post.Body = fields.Body;
            post.Title = fields.Body[..Math.Min(1000, fields.Body.Length)];
            if (fields.Author?.Length <= 128) post.Author = fields.Author;
            if (fields.Created is >= 0 and <= 253402300799) post.CreatedUtc = DateTimeOffset.FromUnixTimeSeconds(fields.Created.Value).UtcDateTime;
            Engagement.Capture(post, fields.Feedback, fields.AuthorName);
            var metadata = JsonNode.Parse(post.RawJson!)!.AsObject();
            metadata["originalPostContextAvailable"] = true;
            post.RawJson = metadata.ToJsonString();
            SetRankingMetrics(post);
            return true;
        }
        return false;
    }

    public static void SetRankingMetrics(Content content)
    {
        var metrics = Engagement.From(content)?.Metrics;
        var reactions = metrics?.GetValueOrDefault("reactions")?.Count;
        if (reactions is >= 0 and <= int.MaxValue) content.Score = (int)reactions;
        var comments = metrics?.GetValueOrDefault(content.Kind == "Post" ? "comments" : "replies")?.Count;
        if (comments is >= 0 and <= int.MaxValue) content.ReportedComments = (int)comments;
    }
}
