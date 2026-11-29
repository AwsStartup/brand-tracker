using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class CorpusEmbedding
{
    public string ContentId { get; set; } = "";
    public string Space { get; set; } = "";
    public string DependencyHash { get; set; } = "";
    public byte[] Vectors { get; set; } = [];
    public DateTime IndexedUtc { get; set; }
}

public sealed record SemanticEncoding(string Model, float[][] Vectors);
public interface ICorpusEncoder
{
    Task<SemanticEncoding> EncodeAsync(string[] texts, bool query, CancellationToken ct);
}

public sealed class CorpusEncoder(HttpClient http, LocalSemanticOptions options) : ICorpusEncoder
{
    public async Task<SemanticEncoding> EncodeAsync(string[] texts, bool query, CancellationToken ct)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(options.TimeoutSeconds));
        using var request = new HttpRequestMessage(HttpMethod.Post, options.Endpoint.TrimEnd('/') + "/encode");
        request.Headers.Add("X-Semantic-Token", options.Token);
        // The private worker deliberately rejects chunked/unbounded request bodies.
        request.Content = new StringContent(JsonSerializer.Serialize(new { texts, query }), System.Text.Encoding.UTF8, "application/json");
        using var response = await http.SendAsync(request, deadline.Token);
        response.EnsureSuccessStatusCode();
        var result = await response.Content.ReadFromJsonAsync<SemanticEncoding>(cancellationToken: deadline.Token);
        if (result == null || result.Model != CorpusSemanticIndex.Model || result.Vectors == null || result.Vectors.Length != texts.Length ||
            result.Vectors.Any(v => v == null || v.Length != 384 || v.Any(x => !float.IsFinite(x)) || Math.Abs(v.Sum(x => (double)x*x) - 1) > .02))
            throw new AnalysisException("InvalidCorpusEncoding");
        return result;
    }
}

public sealed record CorpusIndexBatch(string? Cursor, int Scanned, int Updated);

// SQL holds versioned vectors; exact search streams all eligible indexed rows, never a recency window.
public sealed class CorpusSemanticIndex(ProblemDbContext db, ICorpusEncoder encoder)
{
    public const string Model = "intfloat/multilingual-e5-small/614241f622f53c4eeff9890bdc4f31cfecc418b3/mean-256-vi-social-v1";
    public const string Space = Model + "/chunks-700-context-v1";
    private static string Stamp(Content c, Content? post, Content? parent) => Intelligence.Hash(string.Join("/",
        new[] { c, post, parent }.Where(x => x != null).DistinctBy(x => x!.Id).Select(x => ContentRevisions.Evidence(x!))));

    private static string[] Chunks(Content c, Content? post, Content? parent)
    {
        var text = VietnameseText.Normalize((c.Title ?? "") + "\n" + (c.Body ?? "")).Text;
        var context = string.Join(" ", new[] { post, parent }.Where(x => x != null && x.Id != c.Id).DistinctBy(x => x!.Id)
            .Select(x => Clip(VietnameseText.Normalize(x!.Title + " " + x.Body).Text, 100)));
        var chunks = new List<string>();
        for (var start = 0; start < text.Length;)
        {
            var length = Math.Min(700, text.Length - start);
            if (start + length < text.Length && char.IsHighSurrogate(text[start + length - 1])) length--;
            chunks.Add("Ngữ cảnh: " + context + "\nNội dung: " + text.Substring(start, length));
            if (start + length == text.Length) break;
            start += length - 80;
            if (char.IsLowSurrogate(text[start])) start++;
        }
        return chunks.Count == 0 ? ["Nội dung trống"] : chunks.ToArray();
    }
    private static string Clip(string text, int n) => text.Length <= n ? text : text[..(char.IsHighSurrogate(text[n - 1]) ? n - 1 : n)];

    private IQueryable<Content> Scope(ResearchQuestion q, DateTime now)
    {
        var posts = ResearchRetrieval.Posts(db, q, now);
        return db.Contents.AsNoTracking().Where(c => c.Availability == "Available" && c.ExpiresUtc > now &&
            (c.Kind == "Post" || c.Kind == "Comment") && (c.Title != null || c.Body != null) &&
            posts.Any(p => p.Id == (c.Kind == "Post" ? c.Id : c.PostId) && p.Source == c.Source));
    }
    private async Task<Dictionary<string, Content>> Contexts(Content[] rows, CancellationToken ct)
    {
        var ids = rows.SelectMany(c => new[] { c.PostId, c.ParentId }).Where(x => x != null).Distinct().ToArray();
        var now = DateTime.UtcNow;
        return await db.Contents.AsNoTracking().Where(c => ids.Contains(c.Id) && c.Availability == "Available" && c.ExpiresUtc > now).ToDictionaryAsync(c => c.Id, ct);
    }
    private static Content? Related(Content c, string? id, IReadOnlyDictionary<string, Content> map) =>
        id != null && id != c.Id && map.TryGetValue(id, out var other) && other.Source == c.Source &&
        (other.Kind == "Post" ? other.Id == c.PostId : other.Kind == "Comment" && other.PostId == c.PostId) ? other : null;

    public async Task<CorpusIndexBatch> SyncBatchAsync(string? cursor, int size, CancellationToken ct)
    {
        if (size is < 1 or > 128) throw new ArgumentOutOfRangeException(nameof(size));
        var now = DateTime.UtcNow;
        await db.Set<CorpusEmbedding>().Where(e => !db.Contents.Any(c => c.Id == e.ContentId && c.Availability == "Available" && c.ExpiresUtc > now))
            .ExecuteDeleteAsync(ct);
        var scope = Scope(new("index"), now);
        if (cursor != null) scope = scope.Where(c => string.Compare(c.Id, cursor) > 0);
        var rows = await scope.OrderBy(c => c.Id).Take(size).ToArrayAsync(ct);
        var contexts = await Contexts(rows, ct); var ids = rows.Select(c => c.Id).ToArray();
        var existing = await db.Set<CorpusEmbedding>().Where(e => e.Space == Space && ids.Contains(e.ContentId)).ToDictionaryAsync(e => e.ContentId, ct);
        var updated = 0;
        foreach (var row in rows)
        {
            var post = Related(row, row.PostId, contexts); var parent = Related(row, row.ParentId, contexts);
            var stamp = Stamp(row, post, parent);
            if (existing.TryGetValue(row.Id, out var entry) && entry.DependencyHash == stamp) continue;
            var vectors = new List<float[]>();
            foreach (var batch in Chunks(row, post, parent).Chunk(16))
                vectors.AddRange((await encoder.EncodeAsync(batch, false, ct)).Vectors);
            // Save the old stamp if a concurrent edit happened: retrieval rejects it and the next sweep repairs it.
            if (entry == null) { entry = new() { ContentId = row.Id, Space = Space }; db.Set<CorpusEmbedding>().Add(entry); }
            entry.DependencyHash = stamp; entry.Vectors = JsonSerializer.SerializeToUtf8Bytes(vectors); entry.IndexedUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(ct); updated++;
        }
        return new(rows.Length < size ? null : rows[^1].Id, rows.Length, updated);
    }

    public async Task<LocalSemanticCandidates> RetrieveAsync(ResearchQuestion q, CancellationToken ct)
    {
        var now = DateTime.UtcNow; var scope = Scope(q, now); var available = await scope.CountAsync(ct);
        if (available == 0) return new([], 0, 0, null, true);
        SemanticEncoding query;
        try { query = await encoder.EncodeAsync([VietnameseText.Normalize(q.Q + "\n" + q.Focus).Text], true, ct); }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return new([], 0, available, "LocalSemanticTimeout", true); }
        catch (Exception e) when (e is HttpRequestException or JsonException or AnalysisException)
        { return new([], 0, available, "LocalSemanticUnavailable", true); }
        var matches = new List<(Content Row, double Score, string Stamp)>(); var indexed = 0; string? cursor = null;
        while (true)
        {
            var page = scope;
            if (cursor != null) page = page.Where(c => string.Compare(c.Id, cursor) > 0);
            var rows = await page.OrderBy(c => c.Id).Take(128).ToArrayAsync(ct);
            if (rows.Length == 0) break;
            var contexts = await Contexts(rows, ct); var ids = rows.Select(c => c.Id).ToArray();
            var entries = await db.Set<CorpusEmbedding>().AsNoTracking().Where(e => e.Space == Space && ids.Contains(e.ContentId)).ToDictionaryAsync(e => e.ContentId, ct);
            foreach (var row in rows)
            {
                var stamp = Stamp(row, Related(row, row.PostId, contexts), Related(row, row.ParentId, contexts));
                if (!entries.TryGetValue(row.Id, out var entry) || entry.DependencyHash != stamp) continue;
                float[][]? vectors;
                try { vectors = JsonSerializer.Deserialize<float[][]>(entry.Vectors); } catch (JsonException) { continue; }
                if (vectors == null || vectors.Length == 0 || vectors.Any(v => v == null || v.Length != query.Vectors[0].Length || v.Any(x => !float.IsFinite(x)))) continue;
                indexed++;
                var score = vectors.Max(v => v.Select((x, i) => (double)x * query.Vectors[0][i]).Sum());
                if (score > 0) matches.Add((row, score, stamp));
            }
            matches = matches.OrderByDescending(x => x.Score).ThenBy(x => x.Row.Id, StringComparer.Ordinal).Take(120).ToList();
            cursor = rows[^1].Id;
        }
        // Re-check scope AND context after the complete scan; a concurrent edit cannot reuse an old vector.
        var selectedIds = matches.Select(x => x.Row.Id).ToArray();
        var fresh = await Scope(q, DateTime.UtcNow).Where(c => selectedIds.Contains(c.Id)).ToDictionaryAsync(c => c.Id, ct);
        var freshContexts = await Contexts(fresh.Values.ToArray(), ct);
        var seeds = matches.Where(x => fresh.TryGetValue(x.Row.Id, out var row) &&
            x.Stamp == Stamp(row, Related(row, row.PostId, freshContexts), Related(row, row.ParentId, freshContexts)))
            .Select(x => fresh[x.Row.Id]).ToArray();
        return new(seeds, indexed, available, indexed < available ? "CorpusIndexPending" : null, true);
    }
}
