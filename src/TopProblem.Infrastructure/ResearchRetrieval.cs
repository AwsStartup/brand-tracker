using System.Linq.Expressions;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

public sealed record ResearchCandidateSet(Content[] Posts, Content[] Seeds, int AvailablePosts, ResearchRetrievalInfo Info,
    ResearchTraceData? Trace = null);

// Retrieve candidate conversations, not answers. Original excerpts still pass semantic selection and review.
public sealed class ResearchRetrieval(ProblemDbContext db, IntelligenceOptions options, IEmbeddingProvider embeddings,
    LocalSemanticRetrieval? localSemantic = null)
{
    private const string SearchCollation = "Latin1_General_100_CI_AI";
    private sealed class Hit
    {
        public string PostId { get; init; } = "";
        public string ContentId { get; init; } = "";
        public int Score { get; init; }
    }
    private static readonly HashSet<string> StopWords = new(("toi ban cac nhung cua la va ve voi cho co khong gi nao " +
        "khi dang hien nay tinh hinh y tuong startup kinh doanh phan hoi nguoi dung kho khan van de " +
        "the a an of in on for to and is are what how feedback problems ideas").Split(' '));

    public static IQueryable<Content> Posts(ProblemDbContext db, ResearchQuestion q, DateTime now)
    {
        var query = db.Contents.AsNoTracking().Where(c => c.Kind == "Post" && c.Availability == "Available" && c.ExpiresUtc > now &&
            (c.Source == "reddit" || c.Source == "reddit-archive" || c.Source == "hackernews" || c.Source == "youtube" || c.Source == "tiktok" || c.Source == "threads" || c.Source == "facebook"));
        if (q.PostIds != null) query = query.Where(c => q.PostIds.Contains(c.Id));
        if (q.Source != null) query = query.Where(c => c.Source == q.Source);
        if (q.Community != null) query = query.Where(c => c.Community == q.Community);
        if (q.From != null) query = query.Where(c => c.CreatedUtc >= q.From);
        if (q.To != null) query = query.Where(c => c.CreatedUtc < q.To);
        return query;
    }

    public async Task<ResearchCandidateSet> RetrieveAsync(ResearchQuestion question, Func<CancellationToken, Task> beforeEmbedding, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var posts = Posts(db, question, now);
        var total = await posts.CountAsync(ct);
        if (total == 0)
        {
            var empty = new ResearchRetrievalInfo("empty-corpus", 0, 0, 0, null);
            return new([], [], 0, empty, new(1, ResearchTrace.Method, "Retrieved", now, empty, 0, [], [], [], []));
        }
        var terms = Terms(question);
        var contents = db.Contents.AsNoTracking().Where(c => c.Availability == "Available" && c.ExpiresUtc > now &&
            (c.Kind == "Post" || c.Kind == "Comment") && posts.Any(p => p.Id == (c.Kind == "Post" ? c.Id : c.PostId!) && p.Source == c.Source));
        var scored = contents.Select(Score(terms)).Where(c => c.Score > 0);
        var lexicalQuery = scored.GroupBy(c => c.PostId).Select(g => new { PostId = g.Key, Score = g.Max(c => c.Score) });
        var lexicalCount = await lexicalQuery.CountAsync(ct);
        var lexical = await lexicalQuery.OrderByDescending(c => c.Score).ThenBy(c => c.PostId).Take(120).ToArrayAsync(ct);
        var ranks = new Dictionary<string, double>(StringComparer.Ordinal);
        var mentionRanks = new Dictionary<string, int>(StringComparer.Ordinal);
        var localRanks = new Dictionary<string, int>(StringComparer.Ordinal);
        var mentionSeeds = new HashSet<string>(StringComparer.Ordinal);
        var localSeeds = new HashSet<string>(StringComparer.Ordinal);
        var traceSeeds = new List<TraceSeed>();
        for (var i = 0; i < lexical.Length; i++) ranks[lexical[i].PostId] = 1d / (60 + i + 1);
        var semanticSeeds = new Dictionary<string, List<string>>(StringComparer.Ordinal);
        var local = localSemantic?.Enabled == true ? await localSemantic.RetrieveAsync(db, question, ct) : null;
        var vectorCount = 0; string? degraded = options.VectorReady ? null : "EmbeddingNotConfigured";
        if (options.VectorReady)
        {
            var eligible = from e in db.MentionEmbeddings.AsNoTracking()
                           join m in db.ProblemMentions on e.MentionId equals m.Id
                           join u in db.AnalysisUnits on m.UnitId equals u.Id
                           join r in db.AnalysisRuns on u.RunId equals r.Id
                           join anchor in db.Contents on u.AnchorId equals anchor.Id
                           where e.Space == options.Embedding.Space && r.EmbeddingSpace == options.Embedding.Space &&
                               r.State != "Obsolete" && posts.Any(p => p.Id == r.PostId && p.Source == anchor.Source) &&
                               (anchor.Kind == "Post" ? anchor.Id : anchor.PostId) == r.PostId &&
                               anchor.Availability == "Available" && anchor.ExpiresUtc > now &&
                               r.Id == db.AnalysisRuns.Where(x => x.PostId == r.PostId).OrderByDescending(x => x.CreatedUtc).ThenByDescending(x => x.Id).Select(x => x.Id).First()
                           select new { m.Id, r.PostId, u.AnchorId, r.ContextHash };
            vectorCount = await eligible.CountAsync(ct);
            if (vectorCount == 0) degraded = "NoEmbeddingsInScope";
            else if (vectorCount > 10000) degraded = "VectorScopeTooLarge";
            else
            {
                var entries = await eligible.ToArrayAsync(ct);
                await beforeEmbedding(ct);
                try
                {
                    var vector = await embeddings.EmbedAsync(question.Q + "\n" + question.Focus, true, ct);
                    var hits = await new SqlExactVectorStore(db).SearchAsync(options.Embedding.Space, vector, entries.Select(e => e.Id).ToArray(), 200, ct);
                    var byId = entries.ToDictionary(e => e.Id);
                    var groups = hits.Where(h => double.IsFinite(h.Similarity) && h.Similarity > 0)
                        .GroupBy(h => byId[h.Id].PostId).Take(48).ToArray();
                    foreach (var group in groups)
                    {
                        var entry = byId[group.First().Id];
                        var rows = await db.Contents.AsNoTracking().Where(c => c.Id == entry.PostId || c.PostId == entry.PostId).Take(5002).ToArrayAsync(ct);
                        // Never promote stale derived vectors even if an edit bypassed normal invalidation.
                        if (rows.Length > 5001 || Intelligence.ThreadHash(rows, DateTime.UtcNow) != entry.ContextHash) continue;
                        semanticSeeds[entry.PostId] = group.Take(3).Select(h => byId[h.Id].AnchorId).Distinct().ToList();
                        mentionRanks[entry.PostId] = semanticSeeds.Count;
                        foreach (var id in semanticSeeds[entry.PostId]) mentionSeeds.Add(id);
                        ranks[entry.PostId] = ranks.GetValueOrDefault(entry.PostId) + 1d / (60 + semanticSeeds.Count);
                    }
                    if (semanticSeeds.Count == 0) degraded = "NoFreshSemanticMatches";
                }
                catch (AnalysisException) { degraded = "SemanticRetrievalUnavailable"; }
                catch (HttpRequestException) { degraded = "SemanticRetrievalUnavailable"; }
            }
        }

        if (local != null)
        {
            var groups = local.Seeds.GroupBy(c => c.Kind == "Post" ? c.Id : c.PostId!).Take(48).ToArray();
            for (var i = 0; i < groups.Length; i++)
            {
                var group = groups[i];
                localRanks[group.Key] = i + 1;
                foreach (var c in group.Where(c => c.Kind == "Comment")) localSeeds.Add(c.Id);
                ranks[group.Key] = ranks.GetValueOrDefault(group.Key) + 1d / (61 + i);
                semanticSeeds[group.Key] = group.Where(c => c.Kind == "Comment").Take(3).Select(c => c.Id)
                    .Concat(semanticSeeds.GetValueOrDefault(group.Key, [])).Distinct().Take(6).ToList();
            }
        }
        // Reserve four slots for recent discussions; do not let one high-volume thread occupy the list.
        now = DateTime.UtcNow;
        posts = Posts(db, question, now);
        var ids = ranks.OrderByDescending(p => p.Value).ThenBy(p => p.Key, StringComparer.Ordinal).Take(20).Select(p => p.Key).ToList();
        var recent = await posts.OrderByDescending(p => p.CreatedUtc).ThenBy(p => p.Id).Select(p => p.Id).Take(24).ToArrayAsync(ct);
        ids.AddRange(recent.Where(id => !ids.Contains(id)).Take(24 - ids.Count));
        var candidates = await posts.Where(p => ids.Contains(p.Id)).ToArrayAsync(ct);
        candidates = candidates.OrderBy(p => ids.IndexOf(p.Id)).ToArray();
        var seeds = new List<Content>();
        foreach (var post in candidates)
        {
            var matchingIds = await scored.Where(c => c.PostId == post.Id && c.ContentId != post.Id)
                .OrderByDescending(c => c.Score).ThenBy(c => c.ContentId).Select(c => c.ContentId).Take(3).ToArrayAsync(ct);
            var seedIds = semanticSeeds.GetValueOrDefault(post.Id, []).Concat(matchingIds).Distinct().Take(6).ToArray();
            var seedRows = await contents.Where(c => seedIds.Contains(c.Id)).ToArrayAsync(ct);
            var orderedSeeds = seedRows.OrderBy(c => Array.IndexOf(seedIds, c.Id)).ToArray();
            seeds.AddRange(orderedSeeds);
            foreach (var c in orderedSeeds)
                traceSeeds.Add(new(c.Id, post.Id, c.Version, ContentRevisions.Observation(c), Array.IndexOf(seedIds, c.Id) + 1,
                    new[] { matchingIds.Contains(c.Id) ? "lexical" : null, mentionSeeds.Contains(c.Id) ? "mention-vector" : null,
                        localSeeds.Contains(c.Id) ? "local-semantic" : null }.OfType<string>().ToArray()));
        }
        var mode = local?.Seeds.Length > 0 ? (local.Indexed ? "hybrid-corpus-index-rrf" : "hybrid-local-semantic-rrf") : semanticSeeds.Count > 0 ? "hybrid-corpus-rrf" : "lexical-corpus-with-recency";
        var info = new ResearchRetrievalInfo(mode, lexicalCount, vectorCount, semanticSeeds.Count, degraded,
            LocalDocuments: local?.Documents ?? 0, LocalAvailable: local?.Available ?? 0, LocalError: local?.Error);
        var fusionOrder = ranks.OrderByDescending(p => p.Value).ThenBy(p => p.Key, StringComparer.Ordinal).Select(p => p.Key).ToArray();
        var lexicalRanks = lexical.Select((p, i) => (p.PostId, Rank: i + 1)).ToDictionary(p => p.PostId, p => p.Rank, StringComparer.Ordinal);
        var traceIds = fusionOrder.Concat(ids).Distinct().ToArray();
        var traceRows = await posts.Where(p => traceIds.Contains(p.Id)).ToArrayAsync(ct);
        var candidateIds = candidates.Select(p => p.Id).ToArray();
        var tracePosts = traceRows.Select(p => new TracePost(p.Id, p.Version, ContentRevisions.Observation(p),
            lexicalRanks.TryGetValue(p.Id, out var lr) ? lr : null, mentionRanks.TryGetValue(p.Id, out var mr) ? mr : null,
            localRanks.TryGetValue(p.Id, out var sr) ? sr : null, ranks.GetValueOrDefault(p.Id),
            Array.IndexOf(fusionOrder, p.Id) is var fr && fr >= 0 ? fr + 1 : null,
            Array.IndexOf(candidateIds, p.Id) is var cr && cr >= 0 ? cr + 1 : null,
            candidateIds.Contains(p.Id) ? "CatalogCandidate" : "OutsideCandidateWindow"))
            .OrderBy(p => p.CatalogRank ?? int.MaxValue).ThenBy(p => p.FusionRank ?? int.MaxValue).ThenBy(p => p.Id, StringComparer.Ordinal).ToArray();
        return new(candidates, seeds.ToArray(), total, info,
            new(1, ResearchTrace.Method, "Retrieved", DateTime.UtcNow, info, total, tracePosts, traceSeeds.ToArray(), [], [],
                RecheckedExcludedPosts: traceIds.Length - traceRows.Length));
    }

    private static string Normalize(string text) => new string(text.ToLowerInvariant().Normalize(NormalizationForm.FormD)
        .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark).ToArray()).Replace('đ', 'd');
    private static string[] Terms(ResearchQuestion q) => Regex.Matches((q.Focus ?? "") + " " + q.Q, @"[\p{L}\p{N}]{2,}")
        .Select(m => m.Value.ToLowerInvariant()).Where(t => !StopWords.Contains(Normalize(t))).Distinct().Take(16).ToArray();

    private static Expression<Func<Content, Hit>> Score(string[] terms)
    {
        var c = Expression.Parameter(typeof(Content), "c");
        Expression score = Expression.Constant(0);
        foreach (var term in terms)
        {
            // SQL pattern metacharacters cannot occur: terms consist only of Unicode letters/digits.
            var pattern = "%[^a-z0-9]" + term + "[^a-z0-9]%";
            Expression<Func<Content, int>> one = row =>
                EF.Functions.Like(EF.Functions.Collate(" " + (row.Title ?? "") + " " + (row.Body ?? "") + " ", SearchCollation), pattern) ? 1 : 0;
            score = Expression.Add(score, new Substitute(one.Parameters[0], c).Visit(one.Body)!);
        }
        Expression<Func<Content, Hit>> shape = row => new Hit { PostId = row.Kind == "Post" ? row.Id : row.PostId!, ContentId = row.Id, Score = 0 };
        var body = (MemberInitExpression)new Substitute(shape.Parameters[0], c).Visit(shape.Body)!;
        return Expression.Lambda<Func<Content, Hit>>(Expression.MemberInit(body.NewExpression,
            body.Bindings.Select(binding => binding.Member.Name == nameof(Hit.Score) ? Expression.Bind(binding.Member, score) : binding)), c);
    }
    private sealed class Substitute(ParameterExpression from, ParameterExpression to) : ExpressionVisitor
    { protected override Expression VisitParameter(ParameterExpression node) => node == from ? to : base.VisitParameter(node); }

    // Choose a contiguous excerpt near a matched term, preserving offsets and original text for quotes.
    public static string Excerpt(string? text, ResearchQuestion question, int limit)
    {
        if (string.IsNullOrEmpty(text)) return "";
        // Match accent-insensitively, but map back to original UTF-16 offsets for verbatim evidence.
        var normalized = new StringBuilder(text.Length); var offsets = new List<int>(text.Length);
        var elements = StringInfo.GetTextElementEnumerator(text);
        while (elements.MoveNext())
        {
            var element = Normalize(elements.GetTextElement());
            normalized.Append(element);
            for (var i = 0; i < element.Length; i++) offsets.Add(elements.ElementIndex);
        }
        var searchable = normalized.ToString();
        var start = 0;
        foreach (var term in Terms(question))
        {
            var match = Regex.Match(searchable, @"(?<![\p{L}\p{N}])" + Regex.Escape(Normalize(term)) + @"(?![\p{L}\p{N}])", RegexOptions.CultureInvariant);
            if (!match.Success) continue;
            start = Math.Max(0, offsets[match.Index] - limit / 4); break;
        }
        if (start > 0 && char.IsLowSurrogate(text[start])) start--;
        var length = Math.Min(limit, text.Length - start);
        if (start + length < text.Length && length > 0 && char.IsHighSurrogate(text[start + length - 1])) length--;
        return text.Substring(start, length);
    }
}
