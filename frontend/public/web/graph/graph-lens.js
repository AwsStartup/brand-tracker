(function(root) {
  const primary = (n) => n.kind === "Comment" || n.kind === "Problem";
  function matches(n, f) {
    if (["reviewStatus", "reviewDecision", "reviewRelevance", "reviewSentiment", "reviewIntent", "reviewTag"].some((k) => f[k]) && n.kind !== "Comment") return false;
    if (f.reviewStatus && (n.review ? n.review.stale ? "stale" : "fresh" : "unreviewed") !== f.reviewStatus) return false;
    for (const [key, field] of [["reviewDecision", "decision"], ["reviewRelevance", "relevance"], ["reviewSentiment", "sentiment"], ["reviewIntent", "intent"]]) if (f[key] && (!n.review || n.review.stale ? "Unreviewed" : n.review[field]) !== f[key]) return false;
    if (f.reviewTag && (n.review?.stale || !n.review?.tags?.includes(f.reviewTag))) return false;
    if (f.classificationLayer && f.classification && (!root.GraphAnalytics || n.kind !== "Comment" || !root.GraphAnalytics.values(n, f.classificationLayer).includes(f.classification))) return false;
    if (f.source && n.source !== f.source) return false;
    if (f.q && ![n.label, ...n.topics, ...n.categories, ...n.audiences].join(" ").toLocaleLowerCase().includes(f.q.toLocaleLowerCase().trim())) return false;
    for (const [key, field] of [["topic", "topics"], ["category", "categories"], ["audience", "audiences"], ["stance", "stances"], ["sentiment", "sentiments"], ["signal", "signals"]]) {
      if (f[key] === "__unknown" && n[field].length) return false;
      if (f[key] && f[key] !== "__unknown" && !n[field].includes(f[key])) return false;
    }
    return (!f.minScore || n.sourceScore != null && n.sourceScore >= f.minScore) && (!f.complete || n.contextComplete);
  }
  function select(graph, f = {}) {
    const map = new Map(graph.nodes.map((n) => [n.id, n]));
    const allowed = (n) => n.kind === "Comment" ? f.comments !== false : n.kind === "Problem" ? f.problems !== false : n.kind === "Signal" ? !!f.signals : f.groups !== false;
    const sort = (a, b) => f.sort === "reach" ? (b.conversations || 0) - (a.conversations || 0) || b.strength - a.strength || a.id.localeCompare(b.id) : f.sort === "reactions" ? (b.sourceScore ?? -Infinity) - (a.sourceScore ?? -Infinity) || b.strength - a.strength || a.id.localeCompare(b.id) : b.strength - a.strength || (b.sourceScore ?? -Infinity) - (a.sourceScore ?? -Infinity) || a.id.localeCompare(b.id);
    const matchesAll = graph.nodes.filter((n) => primary(n) && allowed(n) && matches(n, f)).sort(sort);
    const limit = Math.max(10, Math.min(160, Number(f.limit) || 80));
    const chosen = matchesAll.slice(0, limit), ids = new Set(chosen.map((n) => n.id)), context = /* @__PURE__ */ new Set();
    if (f.context !== false && f.comments !== false) {
      for (const e of graph.edges) {
        const related = ids.has(e.to) && ["EVIDENCE_FOR", "CONTRADICTS"].includes(e.type) ? e.from : ids.has(e.from) && e.type === "REPLIES_TO" ? e.to : null;
        if (related && !ids.has(related) && map.get(related)?.kind === "Comment" && context.size < 40) context.add(related);
      }
    }
    context.forEach((id) => ids.add(id));
    const bridges = /* @__PURE__ */ new Map();
    for (const e of graph.edges) {
      const id = ids.has(e.from) ? e.to : ids.has(e.to) ? e.from : null;
      const n = map.get(id);
      if (n && !primary(n) && allowed(n)) bridges.set(id, (bridges.get(id) || 0) + 1);
    }
    [...bridges].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 60).forEach(([id]) => ids.add(id));
    let selectedEdges = graph.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && (f.semantic !== false || e.type !== "SIMILAR_TO"));
    if (f.focus && ids.has(f.focus)) {
      const neighbors = /* @__PURE__ */ new Set([f.focus]);
      for (let hop = 0; hop < (f.hops === 2 ? 2 : 1); hop++) {
        const before = new Set(neighbors);
        for (const e of selectedEdges) {
          if (before.has(e.from)) neighbors.add(e.to);
          if (before.has(e.to)) neighbors.add(e.from);
        }
      }
      for (const id of ids) if (!neighbors.has(id)) ids.delete(id);
      selectedEdges = selectedEdges.filter((e) => ids.has(e.from) && ids.has(e.to));
    }
    return {
      nodes: graph.nodes.filter((n) => ids.has(n.id)).map((n) => ({ ...n, contextOnly: context.has(n.id) })),
      edges: selectedEdges,
      matched: matchesAll.length,
      shown: chosen.filter((n) => ids.has(n.id)).length,
      recommendations: matchesAll.filter((n) => ids.has(n.id)).slice(0, 6),
      limited: matchesAll.length > limit
    };
  }
  root.GraphLens = { select, matches };
  if (typeof module === "object") module.exports = root.GraphLens;
})(typeof window === "object" ? window : globalThis);
