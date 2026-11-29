(function(root) {
  const labels = {
    Unknown: "Chưa xác định",
    Multi: "Nhiều nhãn",
    Candidate: "Có chi tiết đáng đọc",
    Uncertain: "Chưa đủ dấu hiệu",
    NoText: "Thiếu nội dung",
    PositiveCue: "Dấu hiệu tích cực",
    NegativeCue: "Dấu hiệu tiêu cực",
    MixedCue: "Dấu hiệu trái chiều",
    "pain-candidate": "Nêu khó khăn",
    "experience-candidate": "Trải nghiệm",
    "solution-candidate": "Cách giải quyết",
    "counterpoint-candidate": "Phản biện",
    question: "Câu hỏi",
    "agreement-context-required": "Đồng tình · cần ngữ cảnh",
    "external-reference-unverified": "Dẫn nguồn chưa kiểm chứng",
    "speculation-candidate": "Giả định",
    "figurative-context-required": "Nói bóng / đùa",
    "quoted-context-required": "Trích lời người khác",
    Positive: "AI · Tích cực",
    Negative: "AI · Tiêu cực",
    Neutral: "AI · Trung tính",
    Mixed: "AI · Trái chiều",
    ReportsProblem: "AI · Nêu vấn đề",
    Agrees: "AI · Đồng tình",
    Contradicts: "AI · Phản biện",
    SuggestsSolution: "AI · Giải pháp",
    Asks: "AI · Câu hỏi",
    likes: "Lượt thích",
    reactions: "React",
    shares: "Chia sẻ",
    views: "Lượt xem",
    comments: "Bình luận nguồn báo",
    replies: "Reply nguồn báo",
    score: "Điểm nguồn",
    reposts: "Đăng lại",
    quotes: "Trích dẫn",
    bookmarks: "Lượt lưu",
    "vi-teencode-normalized": "Đã chuẩn hóa teencode để đọc tín hiệu",
    "ambiguous-shorthand-preserved": "Giữ từ viết tắt chưa rõ nghĩa",
    "cost-or-time-detail": "Có chi phí / thời gian",
    "reason-given": "Có lý do",
    "attempt-or-solution": "Có cách xử lý",
    "first-person-context": "Có lời kể cá nhân",
    "missing-or-cyclic-context": "Thiếu ngữ cảnh / vòng lặp",
    "repeated-text-not-proof-of-bot": "Văn bản lặp · chưa biết nguyên nhân",
    empty: "Thiếu văn bản",
    "retain-with-parent": "Cần đọc cùng comment cha"
  };
  Object.assign(labels, { Unreviewed: "Chưa có nhãn người duyệt", StaleReview: "Nhãn người duyệt · nguồn đã đổi", HumanUnknown: "Người duyệt · chưa rõ", HumanPositive: "Người duyệt · tích cực", HumanNegative: "Người duyệt · tiêu cực", HumanMixed: "Người duyệt · trái chiều", HumanNeutral: "Người duyệt · trung tính" });
  const colors = {
    Unknown: "#8995a7",
    Multi: "#b67bf4",
    Candidate: "#20b99c",
    Uncertain: "#e3ad47",
    NoText: "#6e7a8c",
    PositiveCue: "#20b99c",
    NegativeCue: "#f07884",
    MixedCue: "#b67bf4",
    "pain-candidate": "#f07884",
    "experience-candidate": "#56a4f5",
    "solution-candidate": "#20b99c",
    "counterpoint-candidate": "#e3ad47",
    question: "#55c9dc",
    "agreement-context-required": "#92b958",
    "external-reference-unverified": "#b599e0",
    "speculation-candidate": "#d38db8",
    "figurative-context-required": "#e39863",
    "quoted-context-required": "#a3acbd",
    Positive: "#20b99c",
    Negative: "#f07884",
    Neutral: "#8da2c0",
    Mixed: "#b67bf4",
    ReportsProblem: "#f07884",
    Agrees: "#56a4f5",
    Contradicts: "#e3ad47",
    SuggestsSolution: "#20b99c",
    Asks: "#55c9dc"
  };
  Object.assign(colors, { Unreviewed: colors.Unknown, StaleReview: "#e3ad47", HumanUnknown: colors.Unknown, HumanPositive: colors.Positive, HumanNegative: colors.Negative, HumanNeutral: colors.Neutral, HumanMixed: colors.Mixed });
  const reactions = { "1635855486666999": "LIKE", "1678524932434102": "LOVE", "115940658764963": "HAHA", "478547315650144": "WOW", "908563459236466": "SAD", "444813342392137": "ANGRY", "613557422527858": "CARE" };
  const reactionLabels = { LIKE: "👍 Thích", LOVE: "❤️ Tim", HAHA: "😆 Haha", WOW: "😮 Wow", SAD: "😢 Buồn", ANGRY: "😡 Phẫn nộ", CARE: "🤗 Thương thương" };
  const layers = { role: "Vai trò · quy tắc tiếng Việt", value: "Giá trị · quy tắc", cue: "Cảm xúc · quy tắc", stance: "Góc nhìn · AI đã lưu", sentiment: "Cảm xúc · AI đã lưu", review: "Cảm xúc · người duyệt", kind: "Loại nút" };
  const label = (k) => labels[k] || reactionLabels[reactions[k] || k] || k;
  function values(n, layer) {
    if (layer === "kind") return [n.kind];
    if (n.kind !== "Comment") return [n.kind];
    if (layer === "review") return [!n.review ? "Unreviewed" : n.review.stale ? "StaleReview" : "Human" + (n.review.sentiment || "Unknown")];
    const a = n.assessment;
    const raw = layer === "role" ? a?.roles : layer === "value" ? [a?.value] : layer === "cue" ? [a?.sentiment] : layer === "stance" ? n.stances : n.sentiments;
    const result = [...new Set((raw || []).filter(Boolean))];
    return result.length ? result : ["Unknown"];
  }
  function category(n, layer) {
    const v = values(n, layer);
    return v.length > 1 ? "Multi" : v[0];
  }
  function color(n, layer, palette = {}) {
    return colors[category(n, layer)] || palette[n.kind] || "#8995a7";
  }
  function distribution(nodes, layer) {
    const counts = /* @__PURE__ */ new Map();
    for (const n of nodes.filter((n2) => n2.kind === "Comment")) for (const v of values(n, layer)) counts.set(v, (counts.get(v) || 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }
  function observations(nodes) {
    const groups = /* @__PURE__ */ new Map();
    for (const n of nodes.filter((n2) => n2.kind === "Comment" || n2.kind === "Post")) {
      const entries = [...Object.entries(n.engagement?.metrics || {}), ...(n.engagement?.reactions || []).map((r) => ["reaction:" + (reactions[r.type] || r.type), r.value])];
      const seen = /* @__PURE__ */ new Set();
      for (const [metric, v] of entries) {
        if (seen.has(metric)) continue;
        seen.add(metric);
        const key = [n.source, n.kind, metric].join("|");
        if (!groups.has(key)) groups.set(key, { source: n.source, kind: n.kind, metric, total: 0, known: 0, displayOnly: 0 });
        const row = groups.get(key);
        if (Number.isSafeInteger(v?.count)) {
          row.total += v.count;
          row.known++;
        } else if (v?.display) row.displayOnly++;
      }
    }
    return [...groups.values()];
  }
  function mount(host, graph, onFilter) {
    const panel = el("details", null, "graph-analytics"), title = el("summary", "Biểu đồ chất lượng & tương tác");
    panel.append(title);
    host.prepend(panel);
    const note = el("p", null, "hint"), grid = el("div", null, "graph-analytics-grid");
    panel.append(note, grid);
    const history = el("details"), historyBody = el("div", null, "graph-trend-list");
    history.append(el("summary", "Biến động tương tác theo thời gian"), historyBody);
    panel.append(history);
    const changes = graph.metricChanges || [], date = (value) => new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : value + "Z").toLocaleString("vi-VN");
    if (!changes.length) historyBody.append(el("p", "Chưa đủ hai lần quan sát có số chính xác. Chưa thể kết luận xu hướng tăng hay giảm.", "hint"));
    for (const change of changes) {
      const post = graph.nodes.find((n) => n.id === change.postId);
      historyBody.append(el("p", `${post?.label || change.postId} · ${label(change.metric.replace("reaction:", ""))}: ${change.before} → ${change.after} (${change.delta > 0 ? "+" : ""}${change.delta}) · ${date(change.fromUtc)} → ${date(change.toUtc)} · ${change.observations} lần ghi nhận`));
    }
    historyBody.append(el("p", "So sánh từng chỉ số của từng bài trong tối đa 100 lần ghi nhận gần nhất. Số giảm có thể do nguồn điều chỉnh. Đây chưa phải xu hướng của toàn xã hội.", "hint"));
    const topicDetails = el("details");
    topicDetails.append(el("summary", "Chủ đề liên quan nhiều bài"));
    const topics = graph.nodes.filter((n) => n.kind === "Topic" && n.conversations > 1);
    for (const n of topics) topicDetails.append(el("p", `${n.label} · ${n.conversations} bài có liên kết`));
    topicDetails.append(el("p", topics.length ? "Chung nhãn là gợi ý đào sâu; chưa chứng minh chủ đề mới hoặc cùng một nỗi đau." : "Chưa có nhãn chủ đề chung giữa các bài trong tập này.", "hint"));
    panel.append(topicDetails);
    return { update(visible) {
      const comments = visible.nodes.filter((n) => n.kind === "Comment" && !n.contextOnly);
      title.textContent = `Biểu đồ · ${comments.length} bình luận đang xem / ${graph.availableComments} trong phạm vi nguồn`;
      note.textContent = `Biểu đồ chỉ tính bình luận khớp bộ lọc đang hiển thị, không tính câu cha giữ làm bối cảnh. Đồ thị đã tải ${graph.shownComments}/${graph.availableComments} bình luận. Nhãn quy tắc chưa kiểm định; một comment có thể thuộc nhiều vai trò. React là phản ứng của người đọc, không phải cảm xúc chắc chắn của người viết.`;
      grid.replaceChildren();
      for (const layer of ["role", "value", "cue", "stance", "sentiment"]) {
        const card2 = el("section", null, "graph-chart");
        card2.append(el("h4", layers[layer]));
        for (const [key, count] of distribution(comments, layer)) {
          const row = el("button", null, "graph-bar");
          row.type = "button";
          row.title = "Lọc bình luận: " + label(key);
          row.onclick = () => onFilter(layer, key);
          row.append(el("span", label(key)), el("strong", String(count)));
          const track = el("i");
          track.style.width = 100 * count / Math.max(1, comments.length) + "%";
          track.style.background = colors[key] || "#8995a7";
          row.append(track);
          card2.append(row);
        }
        if (!comments.length) card2.append(el("p", "Không có bình luận trong phần đang xem.", "hint"));
        grid.append(card2);
      }
      const card = el("section", null, "graph-chart");
      card.append(el("h4", "Tương tác quan sát được"));
      const obs = observations([...comments, ...graph.nodes.filter((n) => n.kind === "Post")]);
      for (const row of obs) {
        const text = `${row.source} · ${row.kind === "Post" ? "Bài viết" : "Bình luận"} · ${label(row.metric.replace("reaction:", ""))}: ${row.known ? row.total.toLocaleString("vi-VN") : "chưa có số chính xác"} (${row.known} nội dung có số${row.displayOnly ? "; " + row.displayOnly + " chỉ có số hiển thị" : ""})`;
        card.append(el("p", text));
        if (row.metric.startsWith("reaction:") && row.known) {
          const bar = el("progress");
          bar.max = Math.max(1, ...obs.filter((r) => r.source === row.source && r.kind === row.kind && r.metric.startsWith("reaction:")).map((r) => r.total));
          bar.value = Math.max(0, row.total);
          bar.setAttribute("aria-label", text);
          bar.title = "So sánh số react đã biết trong cùng nguồn và cùng loại nội dung; không phải tỷ lệ tổng react.";
          card.append(bar);
        }
      }
      card.append(el("p", "Bài viết: toàn bộ bài trong tập đã tải. Bình luận: phần đang xem. Không cộng chung các nền tảng, không coi thiếu dữ liệu là 0. Phân bố react có thể chỉ gồm các loại nguồn trả về.", "hint"));
      grid.append(card);
    } };
  }
  function inspect(host, n) {
    if (n.assessment) {
      const a = n.assessment;
      host.append(el("h4", "Giá trị trong bình luận"), el("p", values(n, "role").map(label).join(" · ")), el("p", `${label(a.value)} · ${label(a.sentiment)}`));
      host.append(el("p", `Cụ thể ${a.specificity}/3 · Trải nghiệm ${a.experience}/2 · Lý lẽ ${a.reasoning}/2 · Hành động ${a.actionability}/2`), el("p", `${a.replyCount} reply đã thu thập · ${a.duplicateCount} nội dung trùng · ${a.contextComplete ? "Đủ chuỗi ngữ cảnh" : "Thiếu ngữ cảnh"}`));
      host.append(el("p", `Phương pháp: ${a.method}. Bot/người: chưa xác định. Trùng nội dung không chứng minh tài khoản là bot.`, "hint"));
      host.append(el("p", "AI đã lưu: " + ([...n.stances || [], ...n.sentiments || []].map(label).join(" · ") || "Chưa có nhãn AI")));
    }
    if (n.engagement && root.renderEngagement) host.append(root.renderEngagement(n.engagement, { details: true, postId: n.postId, contentId: n.contentId }));
  }
  root.GraphAnalytics = { labels, colors, layers, label, values, category, color, distribution, observations, mount, inspect };
  if (typeof module === "object") module.exports = root.GraphAnalytics;
})(typeof window === "object" ? window : globalThis);
