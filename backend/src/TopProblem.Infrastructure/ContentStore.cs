using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class ContentStore(ProblemDbContext db,ContentStorageOptions? storage=null)
{
    // Caller controls the transaction for a page + its crawl checkpoint.
    public async Task UpsertAsync(Content incoming, CancellationToken token)
    {
        // Trusted ingestion maintains one canonical source record. Restore the request's
        // visibility even when a page write fails; this method never returns stored text.
        var required = db.RequireWorkspaceContent;
        try { db.RequireWorkspaceContent = false; await UpsertCanonicalAsync(incoming, token); }
        finally { db.RequireWorkspaceContent = required; }
    }

    private async Task UpsertCanonicalAsync(Content incoming, CancellationToken token)
    {
        var existing = db.Contents.Local.FirstOrDefault(x => x.Id == incoming.Id) ??
            await db.Contents.SingleOrDefaultAsync(x => x.Id == incoming.Id, token);
        if (existing?.Availability == "Suppressed") return;
        if (incoming.Source is "reddit" or "reddit-archive")
        {
            // A local Reddit tombstone applies to both live and archive copies.
            if (await db.Contents.AnyAsync(c => c.ExternalId == incoming.ExternalId &&
                (c.Source == "reddit" || c.Source == "reddit-archive") && c.Availability == "Suppressed", token)) return;
            if (incoming.Source == "reddit-archive" && await db.Contents.AnyAsync(c => c.ExternalId == incoming.ExternalId &&
                c.Source == "reddit" && (c.Availability == "Deleted" || c.Availability == "Removed"), token)) return;
        }
        ContentPreservation.Apply(existing,incoming);
        if(storage?.AutoExpireContent==false&&incoming.Availability=="Available"&&incoming.FilterDecision!="Purge")
            incoming.ExpiresUtc=ContentStoragePolicy.NoExpiry;
        if (existing != null) incoming.Version = existing.Version + (ContentRevisions.Payload(incoming) == ContentRevisions.Payload(existing) ? 0 : 1);
        var evidenceChanged = existing == null || ContentRevisions.Evidence(existing) != ContentRevisions.Evidence(incoming) ||
            Intelligence.Available(existing, DateTime.UtcNow) != Intelligence.Available(incoming, DateTime.UtcNow);
        if (evidenceChanged)
        {
            await ExtractionReuse.RemoveAsync(db, db.Contents.Where(c => c.Id == incoming.Id), token);
            await db.Set<ContentSentimentAssessment>().Where(a => a.ContentId == incoming.Id).ExecuteDeleteAsync(token);
            await IntelligenceLifecycle.InvalidatePostAsync(db, incoming.Kind == "Post" ? incoming.Id : incoming.PostId ?? incoming.Id, token);
            // Moving a comment also invalidates the conversation it left.
            if (existing?.PostId is {} previousPost && previousPost != incoming.PostId)
                await IntelligenceLifecycle.InvalidatePostAsync(db, previousPost, token);
        }
        else if (ContentRevisions.Observation(existing!) != ContentRevisions.Observation(incoming))
            await IntelligenceLifecycle.InvalidateResearchAsync(db,
                db.Contents.Where(c => c.Id == (incoming.Kind == "Post" ? incoming.Id : incoming.PostId)), token);
        if (existing == null) db.Contents.Add(incoming);
        else
        {
            if (incoming.Availability == "Available") incoming.Topic ??= existing.Topic;
            db.Entry(existing).CurrentValues.SetValues(incoming);
        }
        if (incoming.Availability == "Available")
            db.MetricSnapshots.Add(new() { ContentId = incoming.Id, ObservedUtc = incoming.RetrievedUtc,
                Score = incoming.Score, ReportedComments = incoming.ReportedComments,
                EngagementJson = Engagement.From(incoming) is {} observation ? System.Text.Json.JsonSerializer.Serialize(
                    observation with {AuthorName=null,ContentStatus=null},new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web)) : null });
        else
            await db.MetricSnapshots.Where(x => x.ContentId == incoming.Id).ExecuteDeleteAsync(token);
    }

    public async Task<int> PurgeExpiredAsync(CancellationToken token, int metricRetentionHours = 24)
    {
        var now = DateTime.UtcNow;
        await using var tx = await db.Database.BeginTransactionAsync(token);
        if(storage!=null)await ContentStoragePolicy.PreserveAvailableAsync(db,storage,token);
        var autoExpire=storage?.AutoExpireContent??true; // Direct legacy callers retain their explicit TTL contract.
        var expired = db.Contents.Where(c => autoExpire && c.ExpiresUtc <= now && c.Availability != "Expired" && c.Availability != "Suppressed");
        // Cache TTL is separate from history. Only interrupted workers are cleared by the clock.
        // Source suppression/expiry still removes copied evidence through IntelligenceLifecycle.
        var expiredAnswers = db.ResearchAnswerRuns.Where(r => r.ExpiresUtc <= now&&r.State=="Running");
        var interruptedUsage = expiredAnswers.Where(r => r.State == "Running").Select(r => r.UsageId);
        await db.BusinessUsage.Where(u => interruptedUsage.Contains(u.Id)).ExecuteUpdateAsync(p => p.SetProperty(u => u.Refunded, true), token);
        await expiredAnswers.ExecuteUpdateAsync(p => p.SetProperty(r => r.State, "Stale")
            .SetProperty(r => r.AnswerJson, (string?)null).SetProperty(r => r.DependenciesJson, "[]"), token);
        await ExtractionReuse.RemoveAsync(db, expired, token);
        await db.Set<ContentSentimentAssessment>().Where(a => expired.Select(c => c.Id).Contains(a.ContentId)).ExecuteDeleteAsync(token);
        await IntelligenceLifecycle.InvalidateAsync(db, expired, token);
        var hours=storage?.MetricRetentionHours??metricRetentionHours;
        var oldestMetric = hours==0?DateTime.MinValue:now.AddHours(-hours);
        await db.MetricSnapshots.Where(m => hours>0&&m.ObservedUtc <= oldestMetric || expired.Select(c => c.Id).Contains(m.ContentId)).ExecuteDeleteAsync(token);
        var count = await PurgeQuery(expired, "Expired", token);
        await tx.CommitAsync(token);
        return count;
    }

    public async Task<bool> SuppressAsync(string id, CancellationToken token)
    {
        await using var tx = await db.Database.BeginTransactionAsync(token);
        var content = await db.Contents.AsNoTracking().SingleOrDefaultAsync(c => c.Id == id, token);
        var targets = content?.Source is "reddit" or "reddit-archive" ? db.Contents.Where(c => c.ExternalId == content.ExternalId &&
            (c.Source == "reddit" || c.Source == "reddit-archive")) : db.Contents.Where(c => c.Id == id);
        await ExtractionReuse.RemoveAsync(db, targets, token);
        await db.Set<ContentSentimentAssessment>().Where(a => targets.Select(c => c.Id).Contains(a.ContentId)).ExecuteDeleteAsync(token);
        await IntelligenceLifecycle.InvalidateAsync(db, targets, token);
        await db.MetricSnapshots.Where(x => targets.Select(c => c.Id).Contains(x.ContentId)).ExecuteDeleteAsync(token);
        var count = await PurgeQuery(targets, "Suppressed", token);
        await tx.CommitAsync(token);
        return count > 0;
    }

    private static Task<int> PurgeQuery(IQueryable<Content> query, string state, CancellationToken token) =>
        query.ExecuteUpdateAsync(p => p.SetProperty(c => c.Title, (string?)null).SetProperty(c => c.Body, (string?)null)
            .SetProperty(c => c.RawJson, (string?)null).SetProperty(c => c.Author, (string?)null)
            .SetProperty(c => c.Permalink, (string?)null).SetProperty(c => c.Score, (int?)null)
            .SetProperty(c => c.ReportedComments, (int?)null).SetProperty(c => c.Topic, (string?)null)
            .SetProperty(c => c.ContentHash, "").SetProperty(c => c.SignalLabels, "[]")
            .SetProperty(c => c.FilterReasons, "[\"content-purged\"]").SetProperty(c => c.FilterDecision, "Purge")
            .SetProperty(c => c.Availability, state), token);
}
