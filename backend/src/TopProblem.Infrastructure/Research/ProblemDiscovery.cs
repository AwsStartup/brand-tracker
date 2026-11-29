using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record VectorHit(Guid Id, double Similarity);
public interface IVectorStore
{
    Task<IReadOnlyList<VectorHit>> SearchAsync(string space, float[] query, IReadOnlyCollection<Guid> allowedIds, int limit, CancellationToken token);
}
public sealed class SqlExactVectorStore(ProblemDbContext db) : IVectorStore
{
    public async Task<IReadOnlyList<VectorHit>> SearchAsync(string space, float[] query, IReadOnlyCollection<Guid> allowedIds, int limit, CancellationToken token)
    {
        if (allowedIds.Count > 10000) throw new AnalysisException("VectorScopeTooLarge");
        var normalized = VectorMath.Normalize(query); var scores = new List<VectorHit>();
        await foreach (var v in db.MentionEmbeddings.AsNoTracking().Where(v => v.Space == space && allowedIds.Contains(v.MentionId)).AsAsyncEnumerable().WithCancellation(token))
        {
            if (v.Dimensions != normalized.Length) throw new AnalysisException("EmbeddingDimensionMismatch");
            scores.Add(new(v.MentionId, VectorMath.Cosine(v.Vector, normalized)));
        }
        return scores.OrderByDescending(s => s.Similarity).ThenBy(s => s.Id).Take(limit).ToArray();
    }
}
public sealed record DiscoveryRequest(string Q, string? Source = null, DateTime? From = null, DateTime? To = null, int Limit = 10,
    string? Category = null, string? Stance = null, string? Sentiment = null, string? ClaimKind = null,
    string? Topic = null, string? Community = null, string? Kind = null, string? Experience = null, bool? ContextComplete = null,
    Guid? AudienceId = null, string? Intent = null);
public sealed record RankedProblem(ProblemCard Problem, double RankScore, double? VectorSimilarity);
public sealed record DiscoveryResult(string Mode, string? DegradedReason, object InterpretedQuery, int IndexedMentions,
    int VectorMentions, IReadOnlyList<RankedProblem> Items, string Grouping = "individual-mentions-not-market-size",
    DiscoveryOverview? Overview = null, ResearchBrief? Brief = null);
public sealed record DiscoveryFacet(string Value, int Count);
public sealed record DiscoveryOverview(int Mentions, int Conversations, DiscoveryFacet[] Categories, DiscoveryFacet[] Stances,
    DiscoveryFacet[] Topics, DiscoveryFacet[] ClaimKinds, string Scope = "returned-results-only",
    string Validation = "StructuralValid-SemanticUnreviewed");

public sealed class ProblemDiscovery(ProblemDbContext db, ThreadIntelligence intelligence, IntelligenceOptions options,
    IEmbeddingProvider embeddings, IVectorStore vectors)
{
    public async Task<DiscoveryResult> SearchAsync(DiscoveryRequest request, CancellationToken token)
    {
        request = request with { Topic = Clean(request.Topic), Community = Clean(request.Community) };
        if (request.Intent != null && !ResearchIntent.Values.Contains(request.Intent))
            throw new ArgumentException("Invalid research intent.");
        if (string.IsNullOrWhiteSpace(request.Q) || request.Q.Length > 500 || request.Limit is < 1 or > 50 || request.Source?.Length > 24)
            throw new ArgumentException("Use a query up to 500 characters and 1–50 results.");
        if (request.Topic?.Length > 250 || request.Community?.Length > 200 ||
            (request.Kind != null && request.Kind is not ("Post" or "Comment")) ||
            (request.Experience != null && request.Experience is not ("self" or "other" or "unknown")))
            throw new ArgumentException("Invalid discovery context filter.");
        if ((request.Category != null && !Intelligence.Categories.Contains(request.Category)) ||
            (request.Stance != null && !Intelligence.Stances.Contains(request.Stance)) ||
            (request.Sentiment != null && !Intelligence.Sentiments.Contains(request.Sentiment)) ||
            (request.ClaimKind != null && !new[] { "Need", "Solution", "Impact", "Entity" }.Contains(request.ClaimKind)))
            throw new ArgumentException("Invalid discovery classification filter.");
        var dateFrom = request.From; var to = request.To; var inferredYear = false;
        var year = Regex.Match(request.Q, @"\b(20\d{2})\b");
        if (dateFrom == null && to == null && year.Success)
        { dateFrom = new DateTime(int.Parse(year.Value), 1, 1, 0, 0, 0, DateTimeKind.Utc); to = dateFrom.Value.AddYears(1); inferredYear = true; }
        if (dateFrom != null && to != null && dateFrom >= to) throw new ArgumentException("From must precede To (exclusive).");
        var audience = request.AudienceId is { } audienceId ? await new ResearchAudiences(db).GetAsync(audienceId, token) : null;
        var audienceKeys = audience?.Members.Select(m => m.Source + "\n" + m.Community).ToArray();
        var now = DateTime.UtcNow;
        var query = from p in db.ProblemMentions.AsNoTracking()
                    join u in db.AnalysisUnits on p.UnitId equals u.Id
                    join r in db.AnalysisRuns on u.RunId equals r.Id
                    join c in db.Contents on u.AnchorId equals c.Id
                    join post in db.Contents on r.PostId equals post.Id
                    where r.State != "Obsolete" && c.Availability == "Available" && c.ExpiresUtc > now &&
                        post.Availability == "Available" && post.ExpiresUtc > now &&
                        r.Id == db.AnalysisRuns.Where(x => x.PostId == r.PostId).OrderByDescending(x => x.CreatedUtc).ThenByDescending(x => x.Id).Select(x => x.Id).First() &&
                        (request.Source == null || request.Source == "" || c.Source == request.Source) &&
                        (request.Category == null || p.Category == request.Category) &&
                        (request.Stance == null || p.Stance == request.Stance) &&
                        (request.Sentiment == null || p.Sentiment == request.Sentiment) &&
                        (request.Topic == null || (c.Topic ?? post.Topic) == request.Topic) &&
                        (request.Community == null || (c.Community ?? post.Community) == request.Community) &&
                        (request.Kind == null || c.Kind == request.Kind) &&
                        (request.ContextComplete == null || u.ContextIncomplete != request.ContextComplete) &&
                        (request.Experience == null || (request.Experience == "self" && p.SelfReported == true) ||
                            (request.Experience == "other" && p.SelfReported == false) || (request.Experience == "unknown" && p.SelfReported == null)) &&
                        (dateFrom == null || c.CreatedUtc >= dateFrom) && (to == null || c.CreatedUtc < to)
                    select new { p.Id, r.PostId, c.Source, Community = c.Community ?? post.Community };
        // Pair source and community together; independent IN lists would include unintended cross-source pairs.
        if (audienceKeys != null) query = query.Where(c => audienceKeys.Contains(c.Source + "\n" + c.Community));
        var candidates = await query.OrderBy(c => c.Id).Take(10001).ToListAsync(token);
        if (candidates.Count > 10000) throw new AnalysisException("VectorScopeTooLarge");
        var allowed = candidates.Select(c => c.Id).ToHashSet(); var cards = new List<ProblemCard>();
        // Reads only latest run, revalidates whole-thread revisions and TTL before scoring derived text.
        foreach (var postId in candidates.Select(c => c.PostId).Distinct())
            cards.AddRange((await intelligence.ViewAsync(postId, token)).Problems.Where(c => allowed.Contains(c.Id)));
        // Claims are JSON in SQL Server 2019; filter validated cards before ranking or any paid embedding call.
        cards.RemoveAll(c => !Matches(c, request) || !InAudience(c, audience));
        var terms = Regex.Matches(request.Q.ToLowerInvariant(), @"[\p{L}\p{N}]{2,}").Select(m => m.Value)
            .Where(t => !new[] { "ý", "tưởng", "startup", "về", "năm", "ideas", "for", "the", "problems" }.Contains(t) && t != year.Value).Distinct().Take(20).ToArray();
        if (terms.Contains("it")) terms = terms.Concat(new[] { "software", "developer", "phần mềm", "lập trình", "coding", "cloud", "devops" }).ToArray();
        var lexical = cards.Select(c => new { c.Id, Score = terms.Count(t => Text(c).Contains(t, StringComparison.OrdinalIgnoreCase)) })
            .Where(x => x.Score > 0).OrderByDescending(x => x.Score).ThenBy(x => x.Id).Take(200).ToArray();
        var ranks = new Dictionary<Guid, double>();
        for (var i = 0; i < lexical.Length; i++) ranks[lexical[i].Id] = 1.0 / (60 + i + 1);
        IReadOnlyList<VectorHit> dense = []; string mode = "lexical-mentions"; string? degraded = null;
        var ids = cards.Select(c => c.Id).ToArray();
        var vectorCount = await db.MentionEmbeddings.CountAsync(v => v.Space == options.Embedding.Space && ids.Contains(v.MentionId), token);
        if (options.VectorReady && vectorCount > 0)
        {
            try
            {
                var vector = await embeddings.EmbedAsync(request.Q, true, token);
                dense = await vectors.SearchAsync(options.Embedding.Space, vector, ids, 200, token);
                for (var i = 0; i < dense.Count; i++) ranks[dense[i].Id] = ranks.GetValueOrDefault(dense[i].Id) + 1.0 / (60 + i + 1);
                mode = "hybrid-sql-exact-rrf";
            }
            catch (AnalysisException e) { degraded = e.Message; }
        }
        else degraded = options.VectorReady ? "NoEmbeddingsInScope" : "EmbeddingNotConfigured";
        var similarities = dense.ToDictionary(x => x.Id, x => x.Similarity);
        var ranked = cards.Where(c => ranks.ContainsKey(c.Id)).OrderByDescending(c => ranks[c.Id]).ThenBy(c => c.Id)
            .DistinctBy(c => Canonical(c.AnchorId) + "\n" + c.Pain.ToLowerInvariant()).Take(request.Limit).ToArray();
        // Re-read selected evidence after the (potentially slow) embedding call.
        var freshCards = new Dictionary<Guid, ProblemCard>();
        foreach (var postId in ranked.Select(c => c.PostId).Distinct())
            foreach (var c in (await intelligence.ViewAsync(postId, token)).Problems) freshCards[c.Id] = c;
        var items = ranked.Where(c => freshCards.ContainsKey(c.Id) && Matches(freshCards[c.Id], request) && InAudience(freshCards[c.Id], audience)).Select(c => new RankedProblem(freshCards[c.Id], ranks[c.Id],
            similarities.TryGetValue(c.Id, out var similarity) ? similarity : null)).ToArray();
        return new(mode, degraded, new { query = request.Q, intent = request.Q.Contains("startup", StringComparison.OrdinalIgnoreCase) ? "opportunity-evidence" : "problem-search",
            from = dateFrom, toExclusive = to, inferredYear, timeInterpretation = "evidence-published-time", unknownDatesExcluded = dateFrom != null || to != null,
            scope = "analyzed-content-only", audience = audience == null ? null : new { audience.Id, audience.Name, audience.Members },
            researchIntent = request.Intent, filters = new { request.Source, request.Category, request.Stance, request.Sentiment, request.ClaimKind,
                request.Topic, request.Community, request.Kind, request.Experience, request.ContextComplete } }, cards.Count, vectorCount, items,
                Overview: Overview(items.Select(i => i.Problem).ToArray()), Brief: ResearchBriefBuilder.Build(items.Select(i => i.Problem).ToArray()));
    }
    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    private static bool InAudience(ProblemCard c, AudienceView? audience) => audience == null || audience.Members.Any(m =>
        string.Equals(m.Source, c.Source, StringComparison.Ordinal) && string.Equals(m.Community, c.Community,
            m.Source == "youtube" ? StringComparison.Ordinal : StringComparison.OrdinalIgnoreCase));
    private static bool Matches(ProblemCard c, DiscoveryRequest r) =>
        ResearchIntent.Matches(c, r.Intent) &&
        (string.IsNullOrEmpty(r.Source) || c.Source == r.Source) &&
        (r.Topic == null || string.Equals(c.Topic, r.Topic, StringComparison.OrdinalIgnoreCase)) &&
        (r.Community == null || string.Equals(c.Community, r.Community, StringComparison.OrdinalIgnoreCase)) &&
        (r.Kind == null || c.Kind == r.Kind) && (r.ContextComplete == null || c.ContextComplete == r.ContextComplete) &&
        (r.Category == null || c.Category == r.Category) && (r.Stance == null || c.Stance == r.Stance) &&
        (r.Sentiment == null || c.Sentiment == r.Sentiment) &&
        (r.ClaimKind == null || c.Claims.Any(x => x.Kind == r.ClaimKind)) &&
        (r.Experience == null || (r.Experience == "self" && c.SelfReported == true) ||
            (r.Experience == "other" && c.SelfReported == false) || (r.Experience == "unknown" && c.SelfReported == null));
    public static DiscoveryOverview Overview(IReadOnlyList<ProblemCard> cards)
    {
        static DiscoveryFacet[] Counts(IEnumerable<string?> values) => values.Where(v => !string.IsNullOrWhiteSpace(v))
            .GroupBy(v => v!, StringComparer.OrdinalIgnoreCase).Select(g => new DiscoveryFacet(g.Key, g.Count()))
            .OrderByDescending(f => f.Count).ThenBy(f => f.Value, StringComparer.Ordinal).ToArray();
        return new(cards.Count, cards.Select(c => Canonical(c.PostId)).Distinct().Count(),
            Counts(cards.Select(c => c.Category)), Counts(cards.Select(c => c.Stance)), Counts(cards.Select(c => c.Topic)),
            Counts(cards.SelectMany(c => c.Claims.Select(x => x.Kind).Distinct())));
    }
    private static string Text(ProblemCard c) => string.Join(' ', c.Pain, c.Category, c.Topic, c.Community, c.Industry, c.Audience, c.Job,
        string.Join(' ', c.Claims.Select(x => x.Text)), string.Join(' ', c.Evidence.Select(x => x.Quote)));
    private static string Canonical(string id) => id.Replace("reddit-archive:", "reddit:", StringComparison.Ordinal);
}

