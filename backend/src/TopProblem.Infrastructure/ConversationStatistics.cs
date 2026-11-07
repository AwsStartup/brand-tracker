using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

// Aggregate in SQL: expanding a library row never reads or returns comment bodies.
public sealed class ConversationStatistics(ProblemDbContext db)
{
    public async Task<object?> ReadAsync(string id, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var post = await db.Contents.AsNoTracking()
            .Where(c => c.Id == id && c.Kind == "Post" && c.Availability == "Available" && c.ExpiresUtc > now)
            .Select(c => new { c.Id, c.Source, c.ExternalId, c.Community, c.Topic, c.Permalink,
                SourceScore = c.Score, c.ReportedComments, c.CreatedUtc, c.RetrievedUtc, c.SourceObservedUtc, c.ExpiresUtc, c.RawJson, c.Score, c.Kind, c.Availability })
            .SingleOrDefaultAsync(ct);
        if (post == null) return null;
        var comments = db.Contents.AsNoTracking().Where(c => c.PostId == id && c.Kind == "Comment" &&
            c.Availability == "Available" && c.ExpiresUtc > now);
        var metrics = await comments.GroupBy(c => c.PostId).Select(g => new {
            Comments = g.Count(), RootComments = g.Count(c => c.ParentId == id),
            ReplyComments = g.Count(c => c.ParentId != null && c.ParentId != id),
            UnknownParentComments = g.Count(c => c.ParentId == null),
            KnownParticipants = g.Where(c => c.Author != null && c.Author != "").Select(c => c.Author).Distinct().Count(),
            UnknownAuthorComments = g.Count(c => c.Author == null || c.Author == ""),
            ScoredComments = g.Count(c => c.Score != null), TopCommentScore = g.Max(c => c.Score),
            AverageCommentScore = g.Average(c => (double?)c.Score),
            FirstCommentUtc = g.Min(c => c.CreatedUtc), LastCommentUtc = g.Max(c => c.CreatedUtc)
        }).SingleOrDefaultAsync(ct);
        var external = post.ExternalId.StartsWith("t3_") ? post.ExternalId[3..] :
            post.ExternalId.StartsWith("v_") ? post.ExternalId[2..] : post.ExternalId;
        var collection = await db.CrawlRuns.AsNoTracking().Where(r => r.Source == post.Source && r.PostExternalId == external)
            .OrderByDescending(r => r.CreatedUtc).Select(r => new {
                r.State, r.ObservedComments, r.RequestCount, r.MaxRequests, r.MaxComments, r.ErrorCode, r.UpdatedUtc
            }).FirstOrDefaultAsync(ct);
        return new { Post = new { post.Id,post.Source,post.ExternalId,post.Community,post.Topic,post.Permalink,post.SourceScore,post.ReportedComments,post.CreatedUtc,post.RetrievedUtc,post.SourceObservedUtc,post.ExpiresUtc,
            Engagement=Engagement.From(new Content{Source=post.Source,Kind=post.Kind,Score=post.Score,ReportedComments=post.ReportedComments,RawJson=post.RawJson,Availability=post.Availability,ExpiresUtc=post.ExpiresUtc,RetrievedUtc=post.RetrievedUtc,SourceObservedUtc=post.SourceObservedUtc}) }, Metrics = metrics ?? new {
            Comments = 0, RootComments = 0, ReplyComments = 0, UnknownParentComments = 0,
            KnownParticipants = 0, UnknownAuthorComments = 0, ScoredComments = 0,
            TopCommentScore = (int?)null, AverageCommentScore = (double?)null,
            FirstCommentUtc = (DateTime?)null, LastCommentUtc = (DateTime?)null
        }, Collection = collection };
    }
}
