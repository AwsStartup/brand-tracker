/* Metadata for comments is kept separately from source data and AI classifications. */
((root, factory) => {
  const api = factory();
  if (root) root.GraphReviewModel = api;
  if (typeof module === 'object') module.exports = api;
})(typeof window === 'object' ? window : null, () => {
  const keys = ['reviewStatus', 'reviewDecision', 'reviewRelevance', 'reviewSentiment', 'reviewIntent', 'reviewTag'];

  function batches(graph) {
    const groups = new Map();
    const parents = new Map();
    for (const node of graph.nodes) {
      if (node.kind !== 'Comment' || !node.contentId || !node.postId) continue;
      if (node.contentId === node.postId || parents.has(node.contentId) && parents.get(node.contentId) !== node.postId) {
        throw Error('Phản hồi trong đồ thị chưa khớp bài nguồn.');
      }
      parents.set(node.contentId, node.postId);
      if (!groups.has(node.postId)) groups.set(node.postId, new Set());
      groups.get(node.postId).add(node.contentId);
    }
    const result = [];
    for (const [postId, ids] of groups) {
      const sortedIds = [...ids].sort();
      for (let offset = 0; offset < sortedIds.length; offset += 160) {
        result.push({postId, contentIds: sortedIds.slice(offset, offset + 160)});
      }
    }
    return result;
  }

  function validate(data, batch, brandId) {
    if (data?.brandId !== brandId || data.postId !== batch.postId || !Array.isArray(data.rows) ||
        data.rows.length !== batch.contentIds.length || new Set(data.rows.map(row => row.id)).size !== data.rows.length ||
        data.rows.some(row => row.postId !== batch.postId || !batch.contentIds.includes(row.id))) {
      throw Error('Nhãn trả về không khớp thương hiệu hoặc tập phản hồi. Hãy tải lại.');
    }
    for (const {review} of data.rows) {
      if (review === null) continue;
      if (!review || typeof review.stale !== 'boolean' ||
          !['Include', 'Exclude', 'NeedsReview'].includes(review.decision) ||
          !['Relevant', 'Irrelevant', 'Uncertain'].includes(review.relevance) ||
          !['Positive', 'Negative', 'Neutral', 'Mixed', 'Unknown'].includes(review.sentiment) ||
          !['Praise', 'Complaint', 'Question', 'Suggestion', 'Warning', 'Unknown'].includes(review.intent) ||
          !Array.isArray(review.tags) || review.tags.some(tag => typeof tag !== 'string')) {
        throw Error('Nhãn đã lưu chưa có định dạng hợp lệ. Hãy tải lại.');
      }
    }
    return data.rows;
  }

  function apply(graph: any, rows: any[], scope: any) {
    const byId = new Map<any, any>(rows.map((row: any) => [row.id, row]));
    graph.reviewScope = scope;
    for (const node of graph.nodes) {
      const row = byId.get(node.contentId);
      node.review = node.kind === 'Comment' && row && row.postId === node.postId ? row.review : null;
    }
    const counts = {comments: byId.size, annotated: 0, fresh: 0, stale: 0, unreviewed: 0};
    const tags = new Set();
    for (const {review} of byId.values()) {
      if (!review) {
        counts.unreviewed++;
        continue;
      }
      counts.annotated++;
      if (review.stale) counts.stale++;
      else {
        counts.fresh++;
        review.tags.forEach(tag => tags.add(tag));
      }
    }
    return {counts, tags: [...tags].sort()};
  }

  const clear = (graph, scope = null) => apply(graph, [], scope);
  return {keys, batches, validate, apply, clear};
});
