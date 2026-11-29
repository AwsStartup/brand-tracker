((root, factory) => {
  const api = factory();
  if (typeof module === "object") module.exports = api;
  if (root) root.GraphLabModel = api;
})(typeof window === "object" ? window : null, () => {
  const edgeId = (e) => e.from + "\0" + e.to + "\0" + e.type;
  function metric(node, key) {
    if (key === "sourceScore") return Number.isFinite(node.sourceScore) ? node.sourceScore : null;
    if (key === "replies") return Number.isFinite(node.replies) ? node.replies : null;
    const count = node.engagement?.metrics?.[key]?.count;
    return Number.isFinite(count) ? count : null;
  }
  function filter(graph, options = {}) {
    const nodes = graph.nodes.filter((n) => {
      if (options.nodeKinds && !options.nodeKinds.includes(n.kind)) return false;
      if (options.origins?.length && !options.origins.includes(n.origin || "source")) return false;
      if (options.author && !String(n.author || "").toLocaleLowerCase("vi").includes(options.author.toLocaleLowerCase("vi"))) return false;
      if (options.sentiment) {
        if (options.labelOrigin === "human" && (!n.review || n.review.stale || n.kind !== "Comment")) return false;
        const values = options.labelOrigin === "human" ? [n.review && !n.review.stale ? n.review.sentiment : "Unknown"] : options.labelOrigin === "ai" ? n.sentiments?.length ? n.sentiments : ["Unknown"] : [{ PositiveCue: "Positive", NegativeCue: "Negative", MixedCue: "Mixed" }[n.assessment?.sentiment] || "Unknown"];
        if (!values.includes(options.sentiment)) return false;
      }
      if (options.from || options.to || options.dates === "unknown") {
        const date = n.publishedUtc ? Date.parse(n.publishedUtc) : NaN;
        if (options.dates === "unknown") {
          if (Number.isFinite(date)) return false;
        } else {
          if (!Number.isFinite(date)) return false;
          if (options.from && date < Date.parse(options.from + "T00:00:00Z")) return false;
          if (options.to && date >= Date.parse(options.to + "T00:00:00Z") + 864e5) return false;
        }
      }
      if (options.metric) {
        const value = metric(n, options.metric);
        if (options.metricStatus === "unknown") return value === null;
        if (value === null && (options.minMetric !== "" && options.minMetric != null || options.metricStatus === "known")) return false;
        if (value !== null && options.minMetric !== "" && options.minMetric != null && value < Number(options.minMetric)) return false;
      }
      return true;
    });
    const ids = new Set(nodes.map((n) => n.id));
    return { ...graph, nodes, edges: graph.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && (!options.edgeTypes || options.edgeTypes.includes(e.type))) };
  }
  function neighbors(graph, start, hops = 1, direction = "both") {
    const ids = new Set(graph.nodes.map((n) => n.id));
    if (!ids.has(start)) return [];
    const depth = Math.max(0, Math.min(5, Number(hops) || 0)), seen = /* @__PURE__ */ new Set([start]);
    let frontier = [start];
    for (let level = 0; level < depth; level++) {
      const next = [];
      for (const id of frontier) for (const e of graph.edges) {
        const other = direction !== "in" && e.from === id ? e.to : direction !== "out" && e.to === id ? e.from : null;
        if (other && ids.has(other) && !seen.has(other)) {
          seen.add(other);
          next.push(other);
        }
      }
      frontier = next;
      if (!frontier.length) break;
    }
    return [...seen];
  }
  function path(graph, start, end, direction = "both") {
    const ids = new Set(graph.nodes.map((n) => n.id));
    if (!ids.has(start) || !ids.has(end)) return { status: "missing", nodes: [], edges: [] };
    const queue = [start], previous = /* @__PURE__ */ new Map([[start, null]]);
    let index = 0;
    while (index < queue.length && previous.size <= 1e3) {
      const id = queue[index++];
      if (id === end) break;
      for (const e of graph.edges) {
        const other = direction !== "in" && e.from === id ? e.to : direction !== "out" && e.to === id ? e.from : null;
        if (other && ids.has(other) && !previous.has(other)) {
          previous.set(other, { id, edge: e });
          queue.push(other);
        }
      }
    }
    if (!previous.has(end)) return { status: "unconnected", nodes: [], edges: [] };
    const nodes = [], edges = [];
    for (let id = end; id != null; ) {
      nodes.push(id);
      const p = previous.get(id);
      if (p) edges.push(p.edge);
      id = p?.id ?? null;
    }
    return { status: "found", nodes: nodes.reverse(), edges: edges.reverse() };
  }
  function replyForest(graph) {
    const rows = graph.nodes.filter((n) => n.kind === "Comment" || n.kind === "Post"), ids = new Set(rows.map((n) => n.id)), parents = /* @__PURE__ */ new Map();
    for (const e of graph.edges) if (["REPLIES_TO", "IN_THREAD"].includes(e.type) && ids.has(e.from) && ids.has(e.to) && !parents.has(e.from)) parents.set(e.from, e.to);
    return rows.map((node) => {
      let cursor = node.id, depth = 0;
      const seen = /* @__PURE__ */ new Set([cursor]);
      let state = "complete";
      while (parents.has(cursor) && depth < 20) {
        cursor = parents.get(cursor);
        if (seen.has(cursor)) {
          state = "cycle";
          break;
        }
        seen.add(cursor);
        depth++;
      }
      if (depth === 20) state = "depth-limit";
      if (node.kind === "Comment" && !parents.has(node.id)) state = "outside-sample";
      return { node, parentId: parents.get(node.id) || null, depth: Math.min(depth, 8), state };
    });
  }
  return { metric, filter, neighbors, path, replyForest, edgeId };
});
