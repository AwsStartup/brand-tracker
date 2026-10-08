using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed class LocalSemanticOptions
{
    public bool Enabled { get; set; }
    public bool PersistentIndex { get; set; } = true;
    public string Endpoint { get; set; } = "http://127.0.0.1:5191";
    public string Token { get; set; } = "";
    public int MaxDocuments { get; set; } = 256;
    public int TimeoutSeconds { get; set; } = 45;
    public void Validate()
    {
        if (MaxDocuments is < 24 or > 2000 || TimeoutSeconds is < 1 or > 90 ||
            !Uri.TryCreate(Endpoint, UriKind.Absolute, out var uri) || uri.Scheme != "http" ||
            uri.Host is not ("127.0.0.1" or "[::1]") || uri.AbsolutePath != "/" || uri.Query != "" || uri.UserInfo != "" || uri.Fragment != "" ||
            (Enabled && Token.Length < 32)) throw new InvalidOperationException("Invalid loopback semantic service configuration.");
    }
}
public sealed record LocalSemanticDocument(string Id, string Text, long Expires);
public sealed record LocalSemanticHit(string Id, double Score);
public sealed record LocalSemanticResult(string Model, LocalSemanticHit[] Hits, int Encoded, int CacheHits);
public interface ILocalSemanticRanker
{
    Task<LocalSemanticResult> RankAsync(string query, LocalSemanticDocument[] documents, CancellationToken ct);
}
public sealed class LocalSemanticClient(HttpClient http, LocalSemanticOptions options) : ILocalSemanticRanker
{
    public async Task<LocalSemanticResult> RankAsync(string query, LocalSemanticDocument[] documents, CancellationToken ct)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(options.TimeoutSeconds));
        using var request = new HttpRequestMessage(HttpMethod.Post, options.Endpoint.TrimEnd('/') + "/rank");
        request.Headers.Add("X-Semantic-Token", options.Token);
        request.Content = new StringContent(System.Text.Json.JsonSerializer.Serialize(new { query, documents, limit = 120 }, new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web) {
            Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping }), System.Text.Encoding.UTF8, "application/json");
        using var response = await http.SendAsync(request, timeout.Token);
        response.EnsureSuccessStatusCode();
        if (response.Content.Headers.ContentLength > 100000) throw new AnalysisException("LocalSemanticInvalidResponse");
        var result = await response.Content.ReadFromJsonAsync<LocalSemanticResult>(cancellationToken: timeout.Token);
        if (result?.Hits == null || result.Hits.Length > 120 || result.Hits.Any(h => h == null || !double.IsFinite(h.Score) || h.Score is < -1.001 or > 1.001) ||
            result.Hits.Select(h => h.Id).Distinct().Count() != result.Hits.Length || result.Hits.Any(h => !documents.Any(d => d.Id == h.Id)))
            throw new AnalysisException("LocalSemanticInvalidResponse");
        return result;
    }
}
public sealed record LocalSemanticCandidates(Content[] Seeds, int Documents, int Available, string? Error, bool Indexed = false);

// No generative extraction prerequisite; bounded CPU retrieval over original, eligible conversations.
public sealed class LocalSemanticRetrieval(LocalSemanticOptions options, ILocalSemanticRanker ranker, CorpusSemanticIndex? index = null)
{
    public bool Enabled => options.Enabled;
    public async Task<LocalSemanticCandidates> RetrieveAsync(ProblemDbContext db, ResearchQuestion question, CancellationToken ct)
    {
        if (!Enabled) return new([], 0, 0, null);
        if (options.PersistentIndex && index != null) return await index.RetrieveAsync(question, ct);
        var now = DateTime.UtcNow;
        var posts = ResearchRetrieval.Posts(db, question, now);
        var scope = db.Contents.AsNoTracking().Where(c => c.Availability == "Available" && c.ExpiresUtc > now &&
            (c.Kind == "Post" || c.Kind == "Comment") && (c.Body != null || c.Title != null) &&
            posts.Any(p => p.Id == (c.Kind == "Post" ? c.Id : c.PostId) && p.Source == c.Source));
        var available = await scope.CountAsync(ct);
        var rows = await scope.OrderByDescending(c => c.CreatedUtc).ThenBy(c => c.Id).Take(options.MaxDocuments).ToArrayAsync(ct);
        if (rows.Length == 0) return new([], 0, available, null);
        var contextIds = rows.SelectMany(c => new[] { c.PostId, c.ParentId }).Where(id => id != null).Distinct().ToArray();
        var contexts = await db.Contents.AsNoTracking().Where(c => contextIds.Contains(c.Id) && c.Availability == "Available" && c.ExpiresUtc > now).ToDictionaryAsync(c => c.Id, ct);
        Content[] Context(Content row) => new[] { row.PostId, row.ParentId }.Distinct().Where(id => id != null && id != row.Id)
            .Select(id => contexts.GetValueOrDefault(id!)).Where(c => c != null && c.Source == row.Source &&
                (c.Kind == "Post" ? c.Id == row.PostId : c.Kind == "Comment" && c.PostId == row.PostId)).Cast<Content>().ToArray();
        var dependencies = rows.ToDictionary(c => c.Id, c => Context(c).Append(c).ToArray());
        var documents = rows.Select(c => new LocalSemanticDocument(c.Id,
            "Nội dung: " + Clip(VietnameseText.Normalize((c.Title ?? "") + "\n" + (c.Body ?? "")).Text, 1600) +
            string.Concat(Context(c).Select(p => "\nNgữ cảnh " + (p.Kind == "Post" ? "bài viết" : "cha") + ": " + Clip(VietnameseText.Normalize(p.Title + "\n" + p.Body).Text, 240))),
            new DateTimeOffset(DateTime.SpecifyKind(dependencies[c.Id].Min(d => d.ExpiresUtc), DateTimeKind.Utc)).ToUnixTimeSeconds())).ToArray();
        LocalSemanticResult ranked;
        try { ranked = await ranker.RankAsync(VietnameseText.Normalize(question.Q + "\n" + question.Focus).Text, documents, ct); }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return new([], rows.Length, available, "LocalSemanticTimeout"); }
        catch (Exception e) when (e is HttpRequestException or System.Text.Json.JsonException or AnalysisException)
        { return new([], rows.Length, available, "LocalSemanticUnavailable"); }
        // Re-check every source used by a hit after inference. Edits/deletion/expiry invalidate its context too.
        var ids = dependencies.Values.SelectMany(v => v).Select(c => c.Id).Distinct().ToArray();
        var current = await db.Contents.AsNoTracking().Where(c => ids.Contains(c.Id)).ToDictionaryAsync(c => c.Id, ct);
        now = DateTime.UtcNow;
        bool Fresh(string id) => dependencies.TryGetValue(id, out var deps) && deps.All(old => current.TryGetValue(old.Id, out var value) &&
            Intelligence.Available(value, now) && Intelligence.Revision(value) == Intelligence.Revision(old));
        var hits = ranked.Hits.Where(h => double.IsFinite(h.Score) && h.Score > 0 && Fresh(h.Id))
            .OrderByDescending(h => h.Score).ThenBy(h => h.Id, StringComparer.Ordinal).Select(h => current[h.Id]).ToArray();
        return new(hits, rows.Length, available, null);
    }
    private static string Clip(string text, int limit)
    {
        var length = Math.Min(limit, text.Length);
        if (length < text.Length && length > 0 && char.IsHighSurrogate(text[length - 1])) length--;
        return text[..length];
    }
}
