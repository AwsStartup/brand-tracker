(function(root) {
  "use strict";
  const key = (c) => JSON.stringify([c.source, c.contentId]);
  function scopeKey(scope) {
    if (!scope || typeof scope.q !== "string" || !scope.mode) return null;
    return JSON.stringify([
      scope.q.trim(),
      scope.mode,
      scope.focus || null,
      scope.source || null,
      scope.community || null,
      scope.from || null,
      scope.to || null,
      scope.postIds == null ? null : [...new Set(scope.postIds)].sort()
    ]);
  }
  function compare(input) {
    if (!Array.isArray(input) || input.length < 2 || input.length > 5) throw Error("Chọn từ 2 đến 5 kết quả.");
    const canonical = /* @__PURE__ */ new Set(), items = input.map((a) => {
      if (!a?.id || !Number.isFinite(Date.parse(a.asOfUtc)) || !Array.isArray(a.findings)) throw Error("Kết quả thiếu thông tin để so sánh.");
      const id = a.cache?.sourceId || a.id;
      if (canonical.has(id)) throw Error("Các lựa chọn chứa cùng một kết quả gốc.");
      canonical.add(id);
      return a;
    }).sort((a, b) => Date.parse(a.asOfUtc) - Date.parse(b.asOfUtc) || a.id.localeCompare(b.id));
    const content = /* @__PURE__ */ new Map(), rows = [];
    for (const a of items) {
      const seen = /* @__PURE__ */ new Set(), posts = /* @__PURE__ */ new Set();
      for (const f of a.findings) for (const [role, citations] of [["evidence", f.evidence || []], ["counter", f.counterEvidence || []]]) for (const c of citations) {
        if (!c.source || !c.contentId || !c.postId || typeof c.quote !== "string") throw Error("Trích dẫn thiếu định danh hoặc nội dung.");
        const id = key(c);
        seen.add(id);
        posts.add(JSON.stringify([c.source, c.postId]));
        if (!content.has(id)) content.set(id, { id, source: c.source, contentId: c.contentId, postId: c.postId, runs: /* @__PURE__ */ new Set(), roles: /* @__PURE__ */ new Set(), quotes: /* @__PURE__ */ new Map() });
        const entry = content.get(id);
        if (entry.postId !== c.postId) throw Error("Cùng nội dung có liên kết bài viết không nhất quán.");
        entry.runs.add(a.id);
        entry.roles.add(role);
        const qkey = JSON.stringify([c.field || "", c.quote]);
        if (!entry.quotes.has(qkey)) entry.quotes.set(qkey, { ...c, runs: /* @__PURE__ */ new Set(), roles: /* @__PURE__ */ new Set() });
        entry.quotes.get(qkey).runs.add(a.id);
        entry.quotes.get(qkey).roles.add(role);
      }
      rows.push({
        id: a.id,
        at: a.asOfUtc,
        question: a.plan?.scope?.q || "Chưa rõ câu hỏi",
        scope: a.plan?.scope || null,
        contents: seen.size,
        posts: posts.size,
        findings: a.findings.length,
        keys: seen
      });
    }
    const first = rows[0].keys, last = rows.at(-1).keys;
    const evidence = [...content.values()].map((e) => ({
      ...e,
      runs: [...e.runs],
      roles: [...e.roles],
      quotes: [...e.quotes.values()].map((q) => ({ ...q, runs: [...q.runs], roles: [...q.roles] })),
      change: last.has(e.id) ? first.has(e.id) ? "shared" : "added" : first.has(e.id) ? "absent" : "intermediate"
    }));
    const scopes = items.map((a) => scopeKey(a.plan?.scope));
    const sources = [...new Set(evidence.map((e) => e.source))].sort().map((source) => ({ source, count: evidence.filter((e) => e.source === source).length }));
    return {
      rows: rows.map(({ keys, ...r }) => r),
      evidence,
      sources,
      uniqueContents: evidence.length,
      uniquePosts: new Set(evidence.map((e) => JSON.stringify([e.source, e.postId]))).size,
      repeatedContents: evidence.filter((e) => e.runs.length > 1).length,
      added: evidence.filter((e) => e.change === "added").length,
      shared: evidence.filter((e) => e.change === "shared").length,
      absent: evidence.filter((e) => e.change === "absent").length,
      intermediate: evidence.filter((e) => e.change === "intermediate").length,
      differentScopes: scopes.some((s) => s === null) || new Set(scopes).size > 1,
      sameTime: Date.parse(items[0].asOfUtc) === Date.parse(items.at(-1).asOfUtc)
    };
  }
  const api = { compare };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TopicComparisonData = api;
})(typeof window === "undefined" ? globalThis : window);
