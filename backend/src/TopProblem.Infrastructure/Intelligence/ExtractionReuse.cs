using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public static class ExtractionReuse
{
    public sealed record Payload(ExtractionDocument Document, byte[][] Vectors, int[] Dimensions);
    private static string Profile(AnalysisRun run) => Intelligence.Hash(JsonSerializer.Serialize(new {
        cache = "validated-extraction-v1", run.Provider, run.Model, run.PipelineVersion, run.EmbeddingSpace
    }, Intelligence.Json));
    private static string Key(ProblemDbContext db, AnalysisRun run, ConversationContext context) => Intelligence.Hash(
        (db.RequireWorkspaceContent ? "workspace-content-v1:" + db.ContentWorkspaceId + ":" : "") + Profile(run) + "/" + context.Hash);

    public static async Task<Payload?> ReadAsync(ProblemDbContext db, AnalysisRun run, ConversationContext context, CancellationToken ct)
    {
        if (context.Incomplete) return null;
        var key = Key(db, run, context);
        var entry = await db.Set<ExtractionCache>().AsNoTracking().SingleOrDefaultAsync(c => c.Id == key, ct);
        if (entry == null || entry.AnchorId != context.AnchorId || entry.PostId != run.PostId ||
            entry.ContextHash != context.Hash || entry.ProfileHash != Profile(run)) return null;
        // Re-read every dependency: a stale map captured at job start is insufficient for cache reuse.
        var ids = context.Dependencies.Select(d => d.Id).ToArray();
        var rows = await db.Contents.AsNoTracking().Where(c => ids.Contains(c.Id)).ToDictionaryAsync(c => c.Id, ct);
        if (!ValidScope(rows, run.PostId) || context.Dependencies.Any(d => !rows.TryGetValue(d.Id, out var c) || !Intelligence.Available(c, DateTime.UtcNow) ||
            ContentRevisions.Evidence(c) != d.Hash)) return null;
        try
        {
            var payload = JsonSerializer.Deserialize<Payload>(entry.PayloadJson, Intelligence.Json);
            if (payload?.Document?.Problems == null || payload.Vectors == null || payload.Dimensions == null || payload.Document.Problems.Length > 20) return null;
            foreach (var draft in payload.Document.Problems) Intelligence.Validate(draft, context);
            var expected = run.EmbeddingSpace.Length == 0 ? 0 : payload.Document.Problems.Length;
            if (payload.Vectors.Length != expected || payload.Dimensions.Length != expected) return null;
            for (var i = 0; i < expected; i++)
            {
                if (payload.Dimensions[i] is < 1 or > 100000 || payload.Vectors[i] == null || payload.Vectors[i].Length != payload.Dimensions[i] * sizeof(float)) return null;
                var values = new float[payload.Dimensions[i]]; Buffer.BlockCopy(payload.Vectors[i], 0, values, 0, payload.Vectors[i].Length);
                if (values.Any(v => !float.IsFinite(v)) || Math.Abs(values.Sum(v => (double)v * v) - 1) > .01) return null;
            }
            return payload;
        }
        catch (Exception e) when (e is JsonException or AnalysisException or NullReferenceException) { return null; }
    }

    // Called inside the same serializable transaction as publishing validated mentions.
    public static async Task WriteAsync(ProblemDbContext db, AnalysisRun run, ConversationContext context,
        ExtractionDocument document, IReadOnlyList<MentionEmbedding> vectors, CancellationToken ct)
    {
        if (context.Incomplete) return;
        var ids = context.Dependencies.Select(d => d.Id).ToArray();
        var rows = await db.Contents.AsNoTracking().Where(c => ids.Contains(c.Id)).ToDictionaryAsync(c => c.Id, ct);
        if (!ValidScope(rows, run.PostId) || context.Dependencies.Any(d => !rows.TryGetValue(d.Id, out var c) ||
            !Intelligence.Available(c, DateTime.UtcNow) || ContentRevisions.Evidence(c) != d.Hash)) return;
        var key = Key(db, run, context);
        // Replace an unreadable entry after a successful fresh extraction, rather than missing forever.
        await db.Set<ExtractionCache>().Where(c => c.Id == key).ExecuteDeleteAsync(ct);
        db.Set<ExtractionCache>().Add(new() { Id = key, AnchorId = context.AnchorId, PostId = run.PostId,
            ContextHash = context.Hash, ProfileHash = Profile(run),
            PayloadJson = JsonSerializer.Serialize(new Payload(document, vectors.Select(v => v.Vector).ToArray(), vectors.Select(v => v.Dimensions).ToArray()), Intelligence.Json) });
        foreach (var id in context.Dependencies.Select(d => d.Id).Distinct())
            db.Set<ExtractionCacheDependency>().Add(new() { CacheId = key, ContentId = id });
    }

    private static bool ValidScope(IReadOnlyDictionary<string, Content> rows, string postId) =>
        rows.TryGetValue(postId, out var post) && post.Kind == "Post" && rows.Values.All(c =>
            c.Source == post.Source && (c.Id == postId || c.Kind == "Comment" && c.PostId == postId));

    public static Task<int> RemoveAsync(ProblemDbContext db, IQueryable<Content> targets, CancellationToken ct)
    {
        var ids = targets.Select(c => c.Id);
        var keys = db.Set<ExtractionCacheDependency>().Where(d => ids.Contains(d.ContentId)).Select(d => d.CacheId);
        return db.Set<ExtractionCache>().Where(c => keys.Contains(c.Id)).ExecuteDeleteAsync(ct);
    }
}
