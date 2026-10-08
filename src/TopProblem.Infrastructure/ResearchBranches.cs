using TopProblem.Core;

namespace TopProblem.Infrastructure;

// Build a bounded conversation sample before any paid synthesis. Selection hints are never labels of truth.
public static class ResearchBranches
{
    public sealed record Pick(string ContentId, string Selection);

    public static Pick[] Select(CommentQualityReport quality, IReadOnlyDictionary<string, Content> rows,
        int limit, IEnumerable<string>? seeds = null)
    {
        if (limit <= 0) return [];
        var ranked = CommentQuality.Select(quality, limit, seeds);
        var scores = quality.Comments.ToDictionary(c => c.ContentId, StringComparer.Ordinal);
        var picks = new List<Pick>(); var used = new HashSet<string>(StringComparer.Ordinal);
        void Add(string id, string role) { if (picks.Count < limit && used.Add(id)) picks.Add(new(id, role)); }
        // Reserve a third for replies to selected anchors, including short corrections that rank poorly alone.
        var anchorLimit = Math.Max(1, limit - limit / 3);
        var anchors = ranked.Take(anchorLimit).ToArray();
        var children = rows.Values.Where(c => c.ParentId != null && scores.ContainsKey(c.Id))
            .ToLookup(c => c.ParentId!, StringComparer.Ordinal);
        foreach (var id in anchors) Add(id, "anchor");
        var candidates = anchors.Where(rows.ContainsKey).Select(id => (id, replies: children[id]
            .Where(c => c.Source == rows[id].Source && c.PostId == rows[id].PostId && c.Id != id &&
                scores[c.Id].Value != "NoText" && !used.Contains(c.Id))
            .OrderByDescending(c => scores[c.Id].Roles.Contains("counterpoint-candidate") || scores[c.Id].Roles.Contains("solution-candidate"))
            .ThenBy(c => scores[c.Id].DuplicateCount).ThenByDescending(c => scores[c.Id].Priority)
            .ThenBy(c => c.Id, StringComparer.Ordinal).Select(c => c.Id).ToArray()))
            .Where(x => x.replies.Length > 0).ToArray();
        // Round robin: one busy branch cannot take all reply slots. Prefer opposing/solution cues across parents.
        foreach (var item in candidates.OrderByDescending(x => scores[x.replies[0]].Roles.Contains("counterpoint-candidate") ||
                     scores[x.replies[0]].Roles.Contains("solution-candidate"))) Add(item.replies[0], "connected-reply");
        for (var depth = 1; depth < candidates.Select(x => x.replies.Length).DefaultIfEmpty().Max() && picks.Count < limit; depth++)
            foreach (var item in candidates.Where(x => x.replies.Length > depth)) Add(item.replies[depth], "connected-reply");
        foreach (var id in ranked) Add(id, "anchor");
        // Keep parent + reply adjacent during round-robin packing across posts.
        return picks.OrderBy(p => p.Selection == "connected-reply" && rows.TryGetValue(p.ContentId, out var c)
                ? Array.IndexOf(anchors, c.ParentId!) : Array.IndexOf(ranked, p.ContentId))
            .ThenBy(p => p.Selection == "connected-reply" ? 1 : 0).ToArray();
    }

    private sealed record Path(string? RootId, string Status, string[] Ancestors);
    private static Path Trace(Content comment, IReadOnlyDictionary<string, Content> rows)
    {
        var chain = new List<string>(); var seen = new HashSet<string>(StringComparer.Ordinal) { comment.Id };
        var cursor = comment;
        while (true)
        {
            if (cursor.ParentId == null) return new(null, "missing-parent", chain.ToArray());
            if (!seen.Add(cursor.ParentId)) return new(null, "cycle", chain.ToArray());
            if (!rows.TryGetValue(cursor.ParentId, out var parent) || parent.Source != comment.Source ||
                (parent.Kind == "Post" ? parent.Id != comment.PostId : parent.Kind != "Comment" || parent.PostId != comment.PostId))
                return new(null, "missing-parent", chain.ToArray());
            chain.Add(parent.Id);
            if (parent.Kind == "Post") return new(cursor.Id, "complete", chain.ToArray());
            if (chain.Count >= CommentQuality.MaxAncestors) return new(null, "depth-limit", chain.ToArray());
            cursor = parent;
        }
    }

    public static ResearchSource[] Annotate(ResearchSource[] sources, IReadOnlyDictionary<string, Content> rows,
        IReadOnlyDictionary<string, string> selections)
    {
        var included = sources.GroupBy(s => s.ContentId).ToDictionary(g => g.Key, g => g.ToArray(), StringComparer.Ordinal);
        return sources.Select(s =>
        {
            if (!rows.TryGetValue(s.ContentId, out var c)) return s;
            if (s.Assessment is { } assessment && (string.IsNullOrWhiteSpace(c.Author) ||
                c.Author is "[deleted]" or "[removed]" or "unknown")) s = s with { Assessment = assessment with { AuthorKey = null } };
            if (c.Kind == "Post") return s with { Branch = new(null, "post", false, [], "post") };
            var path = Trace(c, rows); var status = path.Status;
            if (status == "complete")
            {
                if (path.Ancestors.Any(id => !included.ContainsKey(id))) status = "outside-sample";
                else if (path.Ancestors.Any(id => included[id].Any(x => x.Truncated))) status = "partial-text";
                else if (path.Ancestors.Any(id => string.IsNullOrWhiteSpace(rows[id].Title + rows[id].Body))) status = "empty-context";
            }
            return s with { Branch = new(path.RootId, status,
                s.ParentId != null && included.ContainsKey(s.ParentId), path.Ancestors,
                selections.GetValueOrDefault(s.ContentId, "ancestor")) };
        }).ToArray();
    }

    public static ResearchBranchCoverage Coverage(ResearchSource[] sources, IReadOnlyDictionary<string, Content> rows, bool scanLimited)
    {
        var comments = rows.Values.Where(c => c.Kind == "Comment").ToArray();
        var paths = comments.ToDictionary(c => c.Id, c => Trace(c, rows));
        var observed = comments.Where(c => paths[c.Id].RootId != null)
            .GroupBy(c => (PostId: c.PostId!, RootId: paths[c.Id].RootId!)).ToDictionary(g => g.Key, g => g.Count());
        var sampled = sources.Where(s => rows[s.ContentId].Kind == "Comment").DistinctBy(s => s.ContentId).ToArray();
        var samples = sampled.Where(s => s.Branch?.RootId != null).GroupBy(s => (s.PostId, RootId: s.Branch!.RootId!))
            .Select(g => new ResearchBranchSample(g.Key.PostId, g.Key.RootId, observed.GetValueOrDefault(g.Key),
                g.Count(), sampled.Any(s => s.ContentId == g.Key.RootId)))
            .OrderBy(s => s.PostId, StringComparer.Ordinal).ThenBy(s => s.RootId, StringComparer.Ordinal).ToArray();
        return new(comments.Length, observed.Count, samples.Length, paths.Count(x => x.Value.RootId == null),
            sampled.Count(s => s.Branch?.Status != "complete"), sampled.Count(s => s.Branch?.Selection == "connected-reply"), scanLimited, samples);
    }

    public static ResearchFindingBasis Basis(ResearchFindingDraft finding, ResearchSource[] sources)
    {
        var map = sources.ToDictionary(s => s.Id);
        ResearchSource[] Resolve(IEnumerable<ResearchQuote> quotes) => quotes.Select(q => map[q.SourceId]).DistinctBy(s => s.ContentId).ToArray();
        var support = Resolve(finding.Evidence); var counter = Resolve(finding.CounterEvidence);
        var cited = support.Concat(counter).DistinctBy(s => s.ContentId).ToArray();
        var comments = cited.Where(s => s.ContentId != s.PostId).ToArray();
        var knownDuplicates = comments.Where(s => s.Assessment != null).ToArray();
        return new(support.Count(s => s.ContentId != s.PostId), counter.Count(s => s.ContentId != s.PostId), comments.Length,
            cited.Count(s => s.ContentId == s.PostId), comments.Where(s => s.Branch?.RootId != null)
                .Select(s => (s.PostId, s.Branch!.RootId)).Distinct().Count(),
            comments.Select(s => s.Assessment?.AuthorKey).Where(x => x != null).Distinct().Count(),
            comments.Count(s => s.Assessment?.AuthorKey == null),
            knownDuplicates.Length - knownDuplicates.Select(s => s.Assessment!.DuplicateGroup).Distinct().Count(),
            comments.Count(s => s.Branch?.Status != "complete"));
    }
}
