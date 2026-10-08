using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record ThreadComment(CommentView Comment, int DisplayDepth, string? ParentAuthor);
public sealed record ThreadPage(PostOverview Post, IReadOnlyList<ThreadComment> Comments, ThreadMetrics Metrics,
    int Offset, int? NextOffset, int TotalComments, bool Truncated);

public sealed class ConversationReader(ProblemDbContext db)
{
    public async Task<ThreadPage?> ReadAsync(string id, int offset, int pageSize, string? focus, CancellationToken ct)
    {
        if (offset is < 0 or > 5000 || pageSize is < 1 or > 50 || focus?.Length > 180)
            throw new ArgumentException("Use a page of 1–50 comments and a valid offset.");
        var now = DateTime.UtcNow;
        var post = await db.Contents.AsNoTracking().SingleOrDefaultAsync(c => c.Id == id && c.Kind == "Post", ct);
        if (post == null) return null;
        var query = db.Contents.AsNoTracking().Where(c => c.PostId == id && c.Kind == "Comment");
        var total = await query.CountAsync(ct);
        // Read only topology and ranking metadata for ordering; fetch bodies for this page only.
        var metadata = await query.OrderBy(c => c.Id).Take(5000).Select(c => new Content {
            Id=c.Id, PostId=c.PostId, ParentId=c.ParentId, Kind=c.Kind, CreatedUtc=c.CreatedUtc,
            Author=c.Availability=="Available" && c.ExpiresUtc>now ? c.Author : null,
            Score=c.Availability=="Available" && c.ExpiresUtc>now ? c.Score : null
        }).ToListAsync(ct);
        var comments = Conversation.Build(metadata, id);
        var ordered = Order(comments, id);
        if (focus != null)
        {
            var index = ordered.FindIndex(c => c.Comment.Id == focus);
            if (index >= 0) offset = index / pageSize * pageSize;
        }
        var selected = ordered.Skip(offset).Take(pageSize).ToArray();
        var ids = selected.Select(c => c.Comment.Id).ToArray();
        var rows = await query.Where(c => ids.Contains(c.Id)).ToDictionaryAsync(c => c.Id, ct);
        var items = selected.Select(item => {
            if (!rows.TryGetValue(item.Comment.Id, out var row)) return item;
            var available = row.Availability == "Available" && row.ExpiresUtc > now;
            return item with { Comment = item.Comment with {
                Body=available ? row.Body : null, Author=available ? row.Author : null, Score=available ? row.Score : null,
                Permalink=available ? row.Permalink : null, FilterDecision=available ? row.FilterDecision : "Purge",
                Signals=available ? JsonSerializer.Deserialize<string[]>(row.SignalLabels) ?? [] : [],
                Engagement=available ? Engagement.From(row) : null, YouTube=available ? YouTubeMetadata.From(row) : null, RetrievedUtc=row.RetrievedUtc, SourceObservedUtc=row.SourceObservedUtc
            }};
        }).ToArray();
        var postAvailable=post.Availability=="Available" && post.ExpiresUtc>now;
        return new(new(post.Id, postAvailable ? post.Title : null, postAvailable ? post.Body : null, post.Community,
            postAvailable ? post.Topic : null, postAvailable ? post.Permalink : null, postAvailable ? post.Score : null,
            postAvailable ? post.ReportedComments : null, post.CreatedUtc, post.ExpiresUtc<=now ? "Expired" : post.Availability,
            post.Source,post.RetrievedUtc,post.SourceObservedUtc,postAvailable ? Engagement.From(post) : null,postAvailable ? post.Author : null), items, Conversation.Metrics(comments), offset,
            offset+items.Length<ordered.Count ? offset+items.Length : null, total, total>metadata.Count);
    }

    public static List<ThreadComment> Order(IReadOnlyList<CommentView> comments, string postId)
    {
        var map=comments.ToDictionary(c=>c.Id);
        var ranked=comments.OrderByDescending(c=>c.Score.HasValue).ThenByDescending(c=>c.Score)
            .ThenBy(c=>c.CreatedUtc).ThenBy(c=>c.Id,StringComparer.Ordinal).ToArray();
        var children=ranked.Where(c=>c.ParentId!=null && c.ParentId!=c.Id && map.ContainsKey(c.ParentId))
            .GroupBy(c=>c.ParentId!).ToDictionary(g=>g.Key,g=>g.ToArray());
        var result=new List<ThreadComment>();var seen=new HashSet<string>();
        void Walk(CommentView root)
        {
            var stack=new Stack<(CommentView Comment,int Depth)>();stack.Push((root,0));
            while(stack.TryPop(out var current))
            {
                if(!seen.Add(current.Comment.Id))continue;
                var parent=current.Comment.ParentId is {} parentId ? map.GetValueOrDefault(parentId) : null;
                result.Add(new(current.Comment,current.Depth,parent?.Author));
                if(children.TryGetValue(current.Comment.Id,out var replies))
                    for(var i=replies.Length-1;i>=0;i--)stack.Push((replies[i],current.Depth+1));
            }
        }
        foreach(var c in ranked.Where(c=>c.ParentId==postId || c.ParentId==null || !map.ContainsKey(c.ParentId)))Walk(c);
        foreach(var c in ranked)Walk(c); // Cycles and orphaned branches remain readable, without recursion.
        return result;
    }
}
