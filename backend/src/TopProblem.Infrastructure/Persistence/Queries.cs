using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class SearchOptions { public bool FullTextEnabled { get; set; } }
public sealed record SearchHit(string Id, string Kind, string Source, string? PostId, string? ParentId,
    string? Title, string? Snippet, string? Community, string? Permalink, int? SourceScore,
    DateTime? CreatedUtc, string? Topic, bool ContextAvailable, string[] Signals, YouTubeMetadata? YouTube = null, int? CommentCount = null, EngagementInfo? Engagement = null, DateTime? RetrievedUtc = null, PostIssueHint? IssueHint = null);
public sealed record SearchResult(string Engine, int Total, int Page, int PageSize, IReadOnlyList<SearchHit> Items);
public sealed record SearchRequest(string Q = "", string? Source = null, string? Community = null,
    string? Kind = null, string? Topic = null, DateTime? From = null, DateTime? To = null, int Page = 1, int PageSize = 20, bool GroupThreads = false, string Sort = "newest");
public sealed record PostOverview(string Id, string? Title, string? Body, string? Community,
    string? Topic, string? Permalink, int? SourceScore, int? ReportedComments, DateTime? CreatedUtc, string Availability,
    string Source = "reddit", DateTime? RetrievedUtc = null, DateTime? SourceObservedUtc = null, EngagementInfo? Engagement = null, string? Author = null);
public sealed record ThreadDetail(PostOverview Post, IReadOnlyList<CommentView> Comments, ThreadMetrics Metrics,
    bool Truncated, string Coverage, int PendingExpansions, string AnalysisMode = "rule-signals-only");

public sealed class Queries(ProblemDbContext db, SearchOptions options)
{
    public async Task<SearchResult> SearchAsync(SearchRequest request, CancellationToken token)
    {
        if (request.Q == null || request.Q.Length > 200 || request.Page < 1 || request.Page > 500 || request.PageSize is < 1 or > 100)
            throw new ArgumentException("Query/page limits exceeded.");
        if (request.Sort is not ("newest" or "collected")) throw new ArgumentException("Sort must be newest or collected.");
        var now = DateTime.UtcNow;
        IQueryable<Content> query = db.Contents.AsNoTracking();
        var terms = request.Q.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Take(8).ToArray();
        if (options.FullTextEnabled) terms = terms.Select(t => System.Text.RegularExpressions.Regex.Replace(t, @"[^\p{L}\p{N}_-]", "")).Where(t => t.Length > 0).ToArray();
        if (options.FullTextEnabled && !string.IsNullOrWhiteSpace(request.Q) && terms.Length == 0)
            throw new ArgumentException("Search requires at least one word or number.");
        if (request.From.HasValue && request.To.HasValue && request.From >= request.To)
            throw new ArgumentException("From must be earlier than To (exclusive).");
        if (terms.Length > 0 && options.FullTextEnabled)
        {
            var expression = string.Join(" AND ", terms.Select(t => "\"" + t.Replace("\"", "") + "\""));
            query = db.Contents.FromSqlInterpolated($"SELECT * FROM Contents WHERE CONTAINS((Title, Body), {expression})").AsNoTracking();
        }
        else foreach (var term in terms)
        {
            var searchTerm = term;
            query = query.Where(c => (c.Body != null && c.Body.Contains(searchTerm)) || (c.Title != null && c.Title.Contains(searchTerm)));
        }
        query = query.Where(c => c.Availability == "Available" && c.ExpiresUtc > now);
        if (!string.IsNullOrWhiteSpace(request.Source)) query = query.Where(c => c.Source == request.Source);
        if (!string.IsNullOrWhiteSpace(request.Kind)) query = query.Where(c => c.Kind == request.Kind);
        if (!string.IsNullOrWhiteSpace(request.Community)) query = query.Where(c => c.Community == request.Community ||
            db.Contents.Any(p => p.Id == c.PostId && p.Community == request.Community && p.Availability == "Available" && p.ExpiresUtc > now));
        if (!string.IsNullOrWhiteSpace(request.Topic)) query = query.Where(c => c.Topic == request.Topic ||
            db.Contents.Any(p => p.Id == c.PostId && p.Topic == request.Topic && p.Availability == "Available" && p.ExpiresUtc > now));
        if (request.From.HasValue) query = query.Where(c => c.CreatedUtc >= request.From.Value);
        if (request.To.HasValue) query = query.Where(c => c.CreatedUtc < request.To.Value);
        if (request.GroupThreads)
        {
            var matchedPosts = query.Select(c => c.Kind == "Post" ? c.Id : c.PostId);
            query = db.Contents.AsNoTracking().Where(c => c.Kind == "Post" && c.Availability == "Available" &&
                c.ExpiresUtc > now && matchedPosts.Contains(c.Id));
        }
        var count = await query.CountAsync(token);
        // Some platforms omit the publication date. A recent capture must not sink to
        // an arbitrary ID order, and sorting must happen before paging the full result.
        var ordered = request.Sort == "collected" ? query.OrderByDescending(c => c.RetrievedUtc)
            : query.OrderByDescending(c => c.CreatedUtc ?? c.RetrievedUtc);
        var rows = await ordered.ThenByDescending(c => c.RetrievedUtc).ThenBy(c => c.Id)
            .Skip((request.Page - 1) * request.PageSize).Take(request.PageSize).ToListAsync(token);
        var postIds = rows.Select(c => c.Kind == "Post" ? c.Id : c.PostId).Where(id => id != null).Distinct().ToArray();
        var posts = await db.Contents.AsNoTracking().Where(p => postIds.Contains(p.Id) && p.Kind == "Post" &&
            p.Availability == "Available" && p.ExpiresUtc > now).ToDictionaryAsync(p => p.Id, token);
        var counts = request.GroupThreads ? await db.Contents.AsNoTracking()
            .Where(c => c.Kind == "Comment" && postIds.Contains(c.PostId) && c.Availability == "Available" && c.ExpiresUtc > now)
            .GroupBy(c => c.PostId!).Select(g => new { Id = g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Id, x => x.Count, token)
            : new Dictionary<string, int>();
        var pageCommentsByPost = request.GroupThreads && postIds.Length > 0
            ? (await db.Contents.AsNoTracking()
                .Where(c => c.Kind == "Comment" && postIds.Contains(c.PostId) && c.Availability == "Available" && c.ExpiresUtc > now)
                .OrderByDescending(c => c.Score)
                .ThenBy(c => c.Id)
                .Take(1200)
                .ToListAsync(token))
                .GroupBy(c => c.PostId!, StringComparer.Ordinal)
                .ToDictionary(g => g.Key, g => (IReadOnlyCollection<Content>)g.Take(80).ToArray(), StringComparer.Ordinal)
            : new Dictionary<string, IReadOnlyCollection<Content>>(StringComparer.Ordinal);
        return new(options.FullTextEnabled ? "sql-full-text" : "sql-substring", count, request.Page, request.PageSize,
            rows.Select(c =>
            {
                posts.TryGetValue(c.Kind == "Post" ? c.Id : c.PostId ?? "", out var p);
                var issueHint = request.GroupThreads && c.Kind == "Post"
                    ? PostIssueDiagnostics.BuildPostHint(c, pageCommentsByPost.GetValueOrDefault(c.Id) ?? [])
                    : null;
                return new SearchHit(c.Id, c.Kind, c.Source, c.Kind == "Post" ? c.Id : c.PostId, c.ParentId, c.Title ?? p?.Title,
                    Snippet(c.Body ?? c.Title ?? "", terms.FirstOrDefault()), c.Community ?? p?.Community,
                    c.Permalink, c.Score, c.CreatedUtc, c.Topic ?? p?.Topic, p != null,
                    JsonSerializer.Deserialize<string[]>(c.SignalLabels) ?? [], YouTubeMetadata.From(c), request.GroupThreads ? counts.GetValueOrDefault(c.Id) : null, Engagement.From(c), c.RetrievedUtc, issueHint);
            }).ToArray());
    }
    public async Task<ThreadDetail?> ThreadAsync(string id, CancellationToken token)
    {
        var rows = await db.Contents.AsNoTracking().Where(c => c.Id == id || c.PostId == id)
            .OrderBy(c => c.Kind == "Post" ? 0 : 1).ThenBy(c => c.Id).Take(5001).ToListAsync(token);
        var post = rows.FirstOrDefault(c => c.Id == id && c.Kind == "Post");
        if (post == null) return null;
        var truncated = await db.Contents.CountAsync(c => c.Id == id || c.PostId == id, token) > rows.Count;
        foreach (var c in rows.Where(c => c.ExpiresUtc <= DateTime.UtcNow || c.Availability != "Available"))
        { c.Title = null; c.Body = null; c.Author = null; c.Permalink = null; c.Score = null; c.ReportedComments = null; c.Topic = null; c.RawJson = null; c.SignalLabels = "[]"; c.FilterDecision = "Purge"; }
        var comments = Conversation.Build(rows, id);
        var external = post.Source is "youtube" or "tiktok" ? post.ExternalId[2..] : post.ExternalId.Length >= 3 ? post.ExternalId[3..] : post.ExternalId;
        var run = post.Source is "reddit" or "reddit-archive" or "youtube" or "hackernews" or "tiktok" or "threads" or "facebook" ? await db.CrawlRuns.AsNoTracking().Where(r => r.PostExternalId == external && r.Source == post.Source)
            .OrderByDescending(r => r.CreatedUtc).FirstOrDefaultAsync(token) : null;
        return new(new(post.Id, post.Title, post.Body, post.Community, post.Topic, post.Permalink, post.Score,
            post.ReportedComments, post.CreatedUtc, post.ExpiresUtc <= DateTime.UtcNow ? "Expired" : post.Availability, post.Source, post.RetrievedUtc, post.SourceObservedUtc, Engagement.From(post), post.Author),
            comments, Conversation.Metrics(comments), truncated, run?.State ?? (post.Source == "fixture" ? "Synthetic" : "Unknown"),
            run == null ? 0 : (JsonSerializer.Deserialize<PendingItem[]>(run.PendingJson)?.Length ?? 0));
    }
    private static string Snippet(string text, string? term)
    {
        var match = term == null ? 0 : text.IndexOf(term, StringComparison.OrdinalIgnoreCase);
        var start = Math.Max(0, match - 70);
        return (start > 0 ? "…" : "") + text.Substring(start, Math.Min(320, text.Length - start)) + (text.Length - start > 320 ? "…" : "");
    }
}
