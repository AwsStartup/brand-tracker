((root, factory) => {
  const api = factory();
  if (root) root.EvidenceSelectionModel = api;
  if (typeof module === "object") module.exports = api;
})(typeof window === "object" ? window : null, () => {
  function normalize(postId, contentIds) {
    const valid = (id) => typeof id === "string" && id.trim().length > 0 && id.length <= 180 && !/[\u0000-\u001f\u007f]/.test(id);
    if (!valid(postId) || !Array.isArray(contentIds) || contentIds.length < 1 || contentIds.length > 160 || contentIds.some((id) => !valid(id) || id === postId)) throw Error("Cần chọn phản hồi hợp lệ trong một bài viết.");
    return { postId, contentIds: [...new Set(contentIds)].sort() };
  }
  function groups(nodes) {
    const map = /* @__PURE__ */ new Map();
    for (const node of nodes) {
      if (!["Comment", "Problem"].includes(node.kind) || !node.contentId || !node.postId || node.contentId === node.postId) continue;
      const group = map.get(node.postId) || /* @__PURE__ */ new Set();
      group.add(node.contentId);
      map.set(node.postId, group);
    }
    return [...map].map(([postId, ids]) => normalize(postId, [...ids]));
  }
  function sameIds(a, b) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && [...a].sort().every((id, i) => id === [...b].sort()[i]);
  }
  return { normalize, groups, sameIds };
});
