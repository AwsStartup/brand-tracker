const graphLabels = { Role: "Vai trò theo quy tắc", Post: "Bài viết", Comment: "Bình luận", Problem: "Vấn đề", Topic: "Chủ đề", Category: "Loại vấn đề", Audience: "Nhóm người dùng", Signal: "Dấu hiệu", Need: "Nhu cầu", Solution: "Giải pháp", Impact: "Ảnh hưởng", Entity: "Đối tượng" };
const graphRelations = { HAS_ROLE_CUE: "có dấu hiệu vai trò", REPLIES_TO: "trả lời", IN_THREAD: "thuộc hội thoại", EVIDENCE_FOR: "là bằng chứng cho", CONTRADICTS: "nêu phản biện", IN_TOPIC: "cùng chủ đề", CLASSIFIED_AS: "thuộc loại vấn đề", AFFECTS: "liên quan nhóm người dùng", REQUIRES: "nêu nhu cầu", PROPOSES: "nêu giải pháp", MENTIONS: "đề cập", HAS_SIGNAL: "có dấu hiệu theo quy tắc", SIMILAR_TO: "gần ngữ nghĩa (cần đối chiếu)" };
const graphTerms = { Cost: "Chi phí", Performance: "Hiệu năng", Reliability: "Độ ổn định", Availability: "Khả năng tiếp cận", Privacy: "Riêng tư", UX: "Trải nghiệm", Safety: "An toàn", Workflow: "Quy trình", Other: "Khác", ReportsProblem: "Kể vấn đề", Agrees: "Đồng tình", Contradicts: "Phản biện", SuggestsSolution: "Đề xuất giải pháp", Asks: "Hỏi", Unknown: "Chưa rõ", Negative: "Tiêu cực", Positive: "Tích cực", Neutral: "Trung tính", Mixed: "Trái chiều", QUESTION_CANDIDATE: "Có câu hỏi", PROBLEM_CANDIDATE: "Có dấu hiệu vấn đề", ATTEMPT_CANDIDATE: "Đã thử cách giải quyết", MONEY_MENTION: "Nhắc đến tiền", TIME_MENTION: "Nhắc đến thời gian", CONTEXT_REQUIRED: "Cần đọc câu cha" };
const graphColors = { Role: "#8098bf", Post: "#93c5fd", Comment: "#3b82f6", Problem: "#f5a000", Topic: "#7564f1", Category: "#d946ef", Audience: "#ec4899", Signal: "#94a3b8", Need: "#16c784", Solution: "#06b6d4", Impact: "#f97316", Entity: "#8195b8" };
Object.assign(graphTerms, GraphAnalytics.labels);
const graphSources = { fixture: "Dữ liệu mô phỏng", legacy: "Dữ liệu đã nhập", reddit: "Reddit live", "reddit-archive": "Reddit archive", youtube: "YouTube", tiktok: "TikTok", threads: "Threads", facebook: "Facebook", hackernews: "Hacker News" };
function renderEvidenceGraph(graph, postId) {
  const root = $("problem-graph");
  root.disposeGraph?.();
  root.replaceChildren();
  if (!graph.nodes.length) return;
  const reviewState = window.ThreadEvidenceWorkspace?.reviewState(postId);
  graph = { ...graph, nodes: graph.nodes.map((n) => ({ ...n, review: null })) };
  if (typeof d3 === "undefined" || !window.GraphMotion) {
    root.append(el("p", "Chưa tải được thư viện sơ đồ. Hãy tải lại trang."));
    return;
  }
  const shell = el("div", null, "network-shell graph-workspace"), filters = el("form", null, "network-filters"), main = el("section", null, "network-main"), side = el("aside", null, "network-inspector");
  shell.append(filters, main, side);
  root.append(shell);
  filters.onsubmit = (e) => e.preventDefault();
  const summary = el("p", null, "network-summary");
  summary.setAttribute("role", "status");
  const toolbar = el("div", null, "network-toolbar"), canvas = el("div", null, "network-canvas"), suggestions = el("div", null, "network-suggestions");
  main.append(summary, toolbar, canvas, suggestions);
  const cross = ["search-evidence-network", "multi-post-network"].includes(graph.graphType), multi = graph.graphType === "multi-post-network";
  const state = { colorLayer: "role", classificationLayer: "", classification: "", semantic: true, comments: true, problems: true, groups: true, signals: false, context: true, limit: 80, sort: cross ? "reach" : "strength", focus: null, hops: 1 }, controls = [];
  let visible, selectedId = null, motion, workspace, explorer, lab, dimension = "2d", fallbackReason = "", disposed = false, dimensionChosen = false, reviewController, workbench;
  const rendererPolicy = {};
  const analytics = GraphAnalytics.mount(root, graph, (layer, key) => {
    state.classificationLayer = layer;
    state.classification = key;
    state.focus = null;
    draw();
  });
  side.hidden = true;
  filters.classList.add("studio-graph-expanded");
  const clearSelection = () => {
    selectedId = null;
    side.hidden = true;
    motion?.select(null);
    workbench?.select(null);
  };
  filters.append(el("div", "CÁC LỚP PHÂN TÍCH", "eyebrow"), el("h3", "Nhìn theo góc của bạn"));
  const searchLabel = el("label", "Tìm trong sơ đồ"), query = el("input");
  query.type = "search";
  query.placeholder = "Ví dụ: chậm, chi phí…";
  query.setAttribute("aria-label", "Tìm trong sơ đồ");
  searchLabel.append(query);
  filters.append(searchLabel);
  let searchTimer;
  query.oninput = () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.q = query.value;
      state.focus = null;
      draw();
    }, 180);
  };
  function selectFilter(label, key, items) {
    const row = el("label", label), s = el("select");
    s.setAttribute("aria-label", label);
    for (const [value, text] of items) {
      const o = el("option", text);
      o.value = value;
      s.append(o);
    }
    s.value = state[key] || "";
    s.onchange = () => {
      state[key] = s.value;
      state.focus = null;
      draw();
    };
    row.append(s);
    filters.append(row);
    controls.push([s, key]);
  }
  selectFilter("Màu điểm theo", "colorLayer", Object.entries(GraphAnalytics.layers).map(([key, label]) => [key, label]));
  const activeClass = el("button", null, "secondary");
  activeClass.type = "button";
  activeClass.hidden = true;
  activeClass.onclick = () => {
    state.classificationLayer = "";
    state.classification = "";
    draw();
  };
  filters.append(activeClass);
  for (const [label, key, field] of [["Chủ đề", "topic", "topics"], ["Loại vấn đề", "category", "categories"], ["Nhóm người dùng", "audience", "audiences"], ["Góc nhìn", "stance", "stances"], ["Cảm xúc", "sentiment", "sentiments"], ["Dấu hiệu theo quy tắc", "signal", "signals"]]) {
    const values = [...new Set(graph.nodes.flatMap((n) => n[field] || []))].sort();
    selectFilter(label, key, [["", "Tất cả"], ...values.map((x) => [x, graphTerms[x] || x]), ...["stance", "sentiment"].includes(key) ? [["__unknown", "Chưa có nhãn"]] : []]);
  }
  if (cross) selectFilter("Nguồn trong sơ đồ", "source", [["", "Tất cả"], ...[...new Set(graph.nodes.map((n) => n.source).filter(Boolean))].sort().map((x) => [x, graphSources[x] || x])]);
  selectFilter("Ưu tiên hiển thị", "sort", cross ? [["reach", "Liên quan nhiều hội thoại"], ["strength", "Nổi bật trong bài gốc"]] : [["strength", "Đáng chú ý tổng hợp"], ["reactions", "Điểm / lượt thích cao"]]);
  selectFilter("Số điểm chính tối đa", "limit", [["40", "40 điểm"], ["80", "80 điểm"], ["160", "160 điểm"]]);
  const minLabel = el("label", "Điểm / lượt thích tối thiểu"), min = el("input");
  min.type = "number";
  min.min = 0;
  min.max = 2147483647;
  min.value = 0;
  min.setAttribute("aria-label", "Điểm / lượt thích tối thiểu");
  min.onchange = () => {
    state.minScore = Math.max(0, Number(min.value) || 0);
    state.focus = null;
    draw();
  };
  minLabel.append(min);
  minLabel.hidden = cross;
  filters.append(minLabel);
  const layers = el("fieldset");
  layers.append(el("legend", "Lớp hiển thị"));
  for (const [key, label] of [["comments", "Bình luận & phản hồi"], ["problems", "Vấn đề đã trích xuất"], ["groups", "Chủ đề, nhu cầu & giải pháp"], ["signals", "Dấu hiệu theo quy tắc"], ["context", "Giữ bằng chứng / câu cha làm bối cảnh"], ...cross && !multi ? [["semantic", "Liên kết gần ngữ nghĩa"]] : []]) {
    const l = el("label", null, "network-check"), input = el("input");
    input.type = "checkbox";
    input.checked = state[key];
    input.onchange = () => {
      state[key] = input.checked;
      state.focus = null;
      draw();
    };
    l.append(input, document.createTextNode(label));
    layers.append(l);
    controls.push([input, key]);
  }
  filters.append(layers);
  function button(label, fn) {
    const b = el("button", label, "secondary");
    b.type = "button";
    b.onclick = fn;
    return b;
  }
  filters.append(button("Đặt lại bộ lọc", () => {
    reviewController?.reset();
    for (const key of ["reviewStatus", "reviewDecision", "reviewRelevance", "reviewSentiment", "reviewIntent", "reviewTag"]) delete state[key];
    Object.assign(state, { colorLayer: "role", classificationLayer: "", classification: "", q: "", source: "", semantic: true, topic: "", category: "", audience: "", stance: "", sentiment: "", signal: "", minScore: 0, focus: null, sort: cross ? "reach" : "strength", limit: 80, comments: true, problems: true, groups: true, signals: false, context: true });
    query.value = "";
    min.value = 0;
    for (const [c, k] of controls) c.type === "checkbox" ? c.checked = state[k] : c.value = state[k];
    draw();
  }));
  const modeGroup = el("div", null, "graph-mode-group");
  const forceButton = button("Mạng lực", () => {
    motion.setLayout("force");
    forceButton.setAttribute("aria-pressed", "true");
    radialButton.setAttribute("aria-pressed", "false");
  });
  const radialButton = button("Vòng tròn", () => {
    motion.setLayout("radial");
    forceButton.setAttribute("aria-pressed", "false");
    radialButton.setAttribute("aria-pressed", "true");
  });
  forceButton.setAttribute("aria-pressed", "true");
  radialButton.setAttribute("aria-pressed", "false");
  modeGroup.append(forceButton, radialButton);
  const filterToggle = button("Bộ lọc", () => {
    filters.hidden = !filters.hidden;
    if (!filters.hidden && narrow.matches) side.hidden = true;
    filterToggle.setAttribute("aria-expanded", String(!filters.hidden));
  });
  const narrow = matchMedia("(max-width:960px)");
  const responsivePanels = () => {
    filters.hidden = narrow.matches;
    filterToggle.setAttribute("aria-expanded", String(!filters.hidden));
  };
  responsivePanels();
  narrow.addEventListener("change", responsivePanels);
  filterToggle.classList.add("graph-filter-toggle");
  const pause = button("Tạm dừng", () => motion.togglePause());
  pause.classList.add("graph-pause");
  const motionChoice = el("select", null, "graph-motion-choice");
  motionChoice.setAttribute("aria-label", "Chế độ chuyển động");
  motionChoice.title = "Chế độ chuyển động";
  for (const [value, label] of [["full", "Animation: Đầy đủ"], ["system", "Theo hệ thống"], ["reduced", "Giảm chuyển động"]]) {
    const option = el("option", label);
    option.value = value;
    motionChoice.append(option);
  }
  motionChoice.onchange = () => motion.setMotionPreference(motionChoice.value);
  const count = el("span", null, "graph-count");
  toolbar.append(filterToggle, modeGroup, count, motionChoice, pause);
  const unfocus = button("← Toàn mạng", () => {
    state.focus = null;
    clearSelection();
    draw();
    fit();
  });
  unfocus.classList.add("graph-unfocus");
  unfocus.hidden = true;
  toolbar.append(unfocus);
  const cameraControls = el("div", null, "graph-camera-controls");
  for (const [label, glyph, action] of [["Phóng to", "+", () => motion.zoomBy(1.3)], ["Thu nhỏ", "−", () => motion.zoomBy(0.77)], ["Vừa khung", "⤢", () => fit()], ["Đến nút đang chọn", "◎", () => motion.focusSelected()]]) {
    const b = button(glyph, action);
    b.title = label;
    b.setAttribute("aria-label", label);
    cameraControls.append(b);
  }
  const expand = button("⛶", () => {
    shell.classList.toggle("graph-maximized");
    document.body.classList.toggle("graph-fullscreen", shell.classList.contains("graph-maximized"));
    expand.setAttribute("aria-pressed", String(shell.classList.contains("graph-maximized")));
  });
  expand.title = "Mở rộng đồ thị";
  expand.setAttribute("aria-label", "Mở rộng đồ thị");
  expand.setAttribute("aria-pressed", "false");
  cameraControls.append(expand);
  main.append(cameraControls);
  const motionStatus = el("span", null, "graph-motion-status");
  motionStatus.setAttribute("role", "status");
  main.append(motionStatus);
  const scope = el("details", null, "graph-scope");
  scope.append(el("summary", "Phạm vi dữ liệu"), summary);
  filters.append(scope);
  const nodeExplorer = el("details", null, "graph-explorer");
  nodeExplorer.append(el("summary", "Danh sách nút & gợi ý"), suggestions);
  filters.append(nodeExplorer);
  const help = el("details", null, "graph-help");
  help.append(el("summary", "Cách đọc đồ thị"), el("p", "Màu theo lớp đang chọn; tím nhạt là comment nhiều nhãn, xám là chưa xác định. Kích thước comment là ưu tiên đọc theo chất lượng; điểm vấn đề dùng thang riêng. Đường đỏ đứt biểu thị phản biện; đường tím đứt là gần nghĩa, không chứng minh đồng tình. Kéo nút để sắp xếp, kéo nền để di chuyển. Nhấn Escape để bỏ chọn.", "hint"));
  filters.append(help);
  const legend = el("div", null, "network-legend");
  main.prepend(legend);
  function detail(n) {
    workspace?.closeDrawers();
    if (narrow.matches) {
      filters.hidden = true;
      filterToggle.setAttribute("aria-expanded", "false");
    }
    selectedId = n.id;
    workbench?.select(n.id);
    side.hidden = false;
    motion?.select(n.id);
    side.replaceChildren(el("span", graphLabels[n.kind] || n.kind, "source-badge"), el("h3", graphTerms[n.label] || n.label));
    lab?.select(n);
    const close = button("×", () => {
      clearSelection();
      canvas.querySelector("svg")?.focus();
    });
    close.className = "graph-inspector-close";
    close.setAttribute("aria-label", "Đóng chi tiết nút");
    side.prepend(close);
    if (cross) {
      side.append(el("p", `${n.conversations || 1} hội thoại có kết nối trực tiếp trong tập đã tải; không phải số người đồng ý.`, "network-notice"));
      if (n.source) side.append(el("p", `Nguồn: ${graphSources[n.source] || n.source}`, "hint"));
    }
    if (n.contextOnly) side.append(el("p", "Điểm này được giữ làm bối cảnh; không thuộc kết quả khớp bộ lọc.", "network-notice"));
    if (n.kind === "Comment" || n.kind === "Problem") {
      side.append(el("div", `${n.strength}/100`, "network-strength"), el("p", "Mức đáng chú ý trong hội thoại gốc. Không phải xác suất đúng, tỷ lệ đồng ý hay tỷ lệ thành công.", "hint"));
      GraphAnalytics.inspect(side, n);
      const why = el("ul");
      for (const reason of n.reasons) why.append(el("li", GraphAnalytics.label(reason)));
      side.append(why);
      const formula = el("details");
      formula.append(el("summary", "Cách tính mức đáng chú ý"), el("p", n.kind === "Comment" ? "Chi tiết cụ thể: 30 điểm; trải nghiệm: 20; lý lẽ: 20; khả năng hành động: 15; đủ ngữ cảnh: 10; tương tác: tối đa 5, chỉ cộng khi có nội dung cụ thể. Đây là gợi ý đọc theo quy tắc tiếng Việt, chưa phải nhãn đã kiểm định." : "Tương tác cao nhất trong bằng chứng: tối đa 40 điểm theo logarit. Số bình luận trích dẫn: tối đa 25 điểm (đủ 4). Tài khoản có tên: tối đa 20 điểm (đủ 3). Ngữ cảnh đầy đủ: 15 điểm."), el("p", "Tương tác được so với bình luận có điểm cao nhất trong phần hội thoại đã tải. Đây là công thức ưu tiên đọc, chưa được hiệu chỉnh bằng đánh giá người dùng.", "hint"));
      side.append(formula);
      if (n.sourceScore != null) side.append(el("p", `${n.scoreMeaning}: ${n.sourceScore}`));
      if (n.author) side.append(el("p", `Tài khoản: ${n.author}`, "hint"));
      if (n.observedUtc) side.append(el("p", `Ghi nhận: ${new Date(n.observedUtc.endsWith("Z") ? n.observedUtc : n.observedUtc + "Z").toLocaleString("vi-VN")}`, "hint"));
    }
    if (n.kind === "Post") GraphAnalytics.inspect(side, n);
    if (n.origin === "ai-unreviewed") side.append(el("p", "Diễn giải AI từ phân tích đã lưu; cần kiểm chứng bằng trích dẫn.", "network-notice"));
    if (n.origin === "shared-label") side.append(el("p", "Gộp theo nhãn giống nhau sau chuẩn hóa chữ và khoảng trắng. Chung nhãn không có nghĩa là cùng một vấn đề.", "hint"));
    if (n.kind === "Comment" && !n.contextComplete) side.append(el("p", "Chuỗi ngữ cảnh còn thiếu hoặc không hợp lệ trong phạm vi dữ liệu được đánh giá.", "network-notice"));
    if (n.contentId) side.append(button("Đọc trong hội thoại →", () => perform(() => openThread(n.postId || postId, n.contentId))));
    if (n.permalink) side.append(sourceLink(n.permalink, "Xem nguồn gốc ↗"));
    const actions = el("div", null, "network-actions");
    for (const hops of [1, 2]) actions.append(button(`Xem ${hops} lớp liên kết`, () => {
      state.focus = n.id;
      state.hops = hops;
      draw();
    }));
    side.append(actions);
    const links = visible.edges.filter((e) => e.from === n.id || e.to === n.id);
    side.append(el("h4", `${links.length} kết nối đang hiển thị`));
    for (const e of links.slice(0, 30)) {
      const other = visible.nodes.find((x) => x.id === (e.from === n.id ? e.to : e.from));
      if (!other) continue;
      const row = el("div", null, "network-connection");
      row.append(el("small", `${e.from === n.id ? "→" : "←"} ${graphRelations[e.type] || e.type}`), button((graphTerms[other.label] || other.label).slice(0, 170), () => detail(other)));
      if (e.type === "SIMILAR_TO") row.append(el("p", `Độ gần vector: ${e.similarity}. Không phải xác suất đúng hoặc đồng tình. So sánh trích dẫn của hai ý kiến trước khi kết luận.`, "hint"));
      for (const quote of e.evidence.slice(0, 2)) row.append(el("blockquote", quote.quote));
      side.append(row);
    }
    if (links.length > 30) side.append(el("p", "Hiển thị 30 kết nối đầu trong khung chi tiết.", "hint"));
    lab?.decorate(n, side);
  }
  function fit() {
    motion?.fit();
  }
  function draw() {
    visible = GraphLens.select(lab ? lab.project(graph) : graph, state);
    suggestions.replaceChildren();
    activeClass.hidden = !state.classification;
    activeClass.textContent = state.classification ? GraphAnalytics.label(state.classification) + " · Bỏ lọc ×" : "";
    legend.replaceChildren();
    const categories = /* @__PURE__ */ new Map();
    for (const n of visible.nodes) {
      const key = GraphAnalytics.category(n, state.colorLayer);
      n.displayColor = GraphAnalytics.colors[key] || graphColors[n.kind] || "#8995a7";
      categories.set(key, n.displayColor);
    }
    for (const [key, color] of categories) {
      const item = el("span", GraphAnalytics.labels[key] || graphLabels[key] || graphTerms[key] || key);
      item.style.setProperty("--node-color", color);
      legend.append(item);
    }
    analytics.update(visible);
    workspace?.update(visible);
    workbench?.update(visible);
    unfocus.hidden = !state.focus;
    lab?.update(visible);
    filterToggle.textContent = "Bộ lọc" + (Object.entries(state).filter(([k, v]) => ["q", "source", "topic", "category", "audience", "stance", "sentiment", "signal", "classification", "minScore"].includes(k) && v).length ? " •" : "");
    count.textContent = visible.nodes.length + " nút · " + visible.edges.length + " liên kết";
    canvas.querySelector(".network-empty")?.remove();
    const data = motion.update(visible), byId = new Map(data.map((n) => [n.id, n]));
    explorer?.update({ dimension, fallbackReason, nodeCount: visible.nodes.length, edgeCount: visible.edges.length, layers: [
      { key: "comments", label: "Bình luận gốc", count: visible.nodes.filter((n) => n.kind === "Comment").length, enabled: state.comments, origin: "source" },
      { key: "signals", label: "Dấu hiệu quy tắc", count: visible.nodes.filter((n) => n.kind === "Signal").length, enabled: state.signals, origin: "rule" },
      { key: "problems", label: "Diễn giải AI", count: visible.nodes.filter((n) => n.kind === "Problem").length, enabled: state.problems, origin: "ai" }
    ] });
    summary.textContent = `${visible.shown}/${visible.matched} điểm khớp bộ lọc · ${visible.nodes.length} nút, ${visible.edges.length} liên kết${state.focus ? " · đang xem vùng liên quan" : ""}. Dữ liệu: ${graph.shownComments}/${graph.availableComments} bình luận, ${graph.shownProblems}/${graph.availableProblems} vấn đề${graph.truncated ? " trong phần giới hạn được tải" : ""}.`;
    if (multi) summary.textContent += ` Phân tích chung ${graph.scope.conversations} bài. Nhãn quy tắc và AI đã lưu; không gọi AI mới. Chung nhãn không xác nhận cùng nỗi đau.`;
    else if (cross) summary.textContent += ` Phạm vi đã tải: ${graph.scope.includedProblems}/${graph.scope.requestedProblems} kết quả, ${graph.scope.conversations} hội thoại; ${graph.scope.vectorProblems} ý kiến có vector, ${graph.scope.similarityLinks} liên kết gần nghĩa. Không gọi AI mới.` + (graph.truncated ? " Một số kết quả không còn khả dụng hoặc vượt giới hạn tải." : "");
    if (graph.status !== "Complete") summary.textContent += " " + ({ NotAnalyzed: "Chưa phân tích AI: vẫn xem được tương tác, phản hồi và dấu hiệu quy tắc.", Obsolete: "Nhãn cũ không còn hợp lệ; chỉ hiển thị dữ liệu nguồn hiện có.", ScopeLimited: "Hội thoại quá lớn; chỉ tải phần có điểm nguồn cao nhất." }[graph.status] || "Phân tích hiện có: " + graph.status + ".");
    if (visible.limited) summary.textContent += " Tăng số điểm hoặc lọc hẹp để xem thêm.";
    if (!visible.nodes.length) {
      canvas.append(el("p", "Không có điểm nào khớp các lớp lọc này. Thử bỏ bớt điều kiện.", "network-empty"));
      clearSelection();
      return;
    }
    if (cross) {
      const shared = visible.nodes.filter((n) => n.kind !== "Post" && n.kind !== "Problem" && n.kind !== "Comment" && n.conversations > 1).sort((a, b) => b.conversations - a.conversations).slice(0, 5);
      if (shared.length) {
        suggestions.append(el("h3", "Những nhãn nối nhiều bài"));
        const groups = el("div", null, "network-picks");
        shared.forEach((n) => groups.append(button(`${graphTerms[n.label] || n.label} · ${n.conversations} hội thoại trong tập đã tải`, () => detail(byId.get(n.id)))));
        suggestions.append(groups);
      }
    }
    suggestions.append(el("h3", state.sort === "reactions" ? "Tương tác nổi bật trong phần đang xem" : "Nên xem trước"));
    const picks = el("div", null, "network-picks");
    for (const n of visible.recommendations) {
      const b = button(`${graphLabels[n.kind]} · ${state.sort === "reach" ? (n.conversations || 1) + " hội thoại liên quan" : state.sort === "reactions" ? (n.sourceScore ?? "chưa có") + " điểm nguồn" : n.strength + "/100"} · ${n.label.slice(0, 100)}`, () => detail(byId.get(n.id)));
      picks.append(b);
    }
    suggestions.append(picks);
    const accessible = el("details", null, "network-accessible");
    accessible.append(el("summary", "Chọn nút bằng danh sách văn bản"));
    for (const n of data) accessible.append(button(`${graphLabels[n.kind] || n.kind} · ${graphTerms[n.label] || n.label}`, () => detail(n)));
    suggestions.append(accessible);
    if (byId.has(selectedId)) detail(byId.get(selectedId));
    else if (selectedId) clearSelection();
  }
  if (cross && !multi) scope.append(el("p", "Đường tím đứt nối ý kiến gần nghĩa từ các bài khác nhau, cùng loại vấn đề. Hai ý kiến có thể trái chiều. Ngưỡng vector 0,85 là quy tắc thử nghiệm; chưa được hiệu chỉnh bằng đánh giá người dùng.", "network-notice"));
  motion = (window.GraphRenderer || GraphMotion).create({ host: canvas, policy: rendererPolicy, onDimension: (value, reason) => {
    dimension = value;
    fallbackReason = reason || "";
    if (explorer) draw();
  }, onSelect: detail, onClear: clearSelection, onState: ({ state: phase, paused, running, reduced, motionPreference }) => {
    motionStatus.textContent = { running: "Đang sắp xếp…", paused: "Đã tạm dừng", settled: "Bố cục ổn định", reduced: "Đã giảm chuyển động", hidden: "", disposed: "" }[phase] || "";
    motionStatus.dataset.state = phase;
    motionChoice.value = motionPreference;
    workbench?.motion({ state: phase, dimension, paused, running, reduced, motionPreference });
    pause.textContent = reduced ? "Bật animation" : paused ? "Tiếp tục" : running ? "Tạm dừng" : "Sắp xếp lại";
    pause.setAttribute("aria-pressed", String(paused));
  } });
  const escape = (event) => {
    if (event.key !== "Escape" || document.body.dataset.studioPage !== "graph") return;
    if (workspace?.closeDrawers(true)) {
      event.preventDefault();
      return;
    }
    if (shell.classList.contains("graph-maximized")) {
      shell.classList.remove("graph-maximized");
      document.body.classList.remove("graph-fullscreen");
      expand.setAttribute("aria-pressed", "false");
    } else if (!side.hidden) clearSelection();
    else if (matchMedia("(max-width:960px)").matches) {
      filters.hidden = true;
      filterToggle.setAttribute("aria-expanded", "false");
    }
  };
  document.addEventListener("keydown", escape);
  const lifetime = new MutationObserver(() => {
    if (!root.contains(shell)) root.disposeGraph?.();
  });
  lifetime.observe(root, { childList: true });
  workspace = GraphWorkspace.mount({ root, shell, filters, main, side, toolbar, legend, activeClass, onSelect: (n) => {
    detail(n);
    motion.focusSelected();
  } });
  if (window.GraphExplorerView && window.GraphRenderer) {
    shell.classList.add("bt-graph-upgraded");
    explorer = GraphExplorerView.create({ onDimension: (value) => {
      dimensionChosen = true;
      motion.setDimension(value);
    }, onLayer: (key, enabled) => {
      state[key] = enabled;
      for (const [c, k] of controls) if (k === key && c.type === "checkbox") c.checked = enabled;
      draw();
    } });
    filters.querySelector("h3").after(explorer.element);
  }
  if (window.GraphDataLab && window.GraphLabView && window.GraphLabModel) lab = GraphDataLab.mount({ shell, main, side, toolbar, graph, onSelect: (n) => detail(n), onChange: draw, onReload: () => {
    if (postId) perform(() => loadIntelligence(postId));
    else toolbar.querySelector(".graph-post-picker summary")?.click();
  } });
  else toolbar.append(button("Tải lại phòng lab", () => location.reload()));
  if (window.GraphReviewController && window.GraphReviewView && window.GraphReviewModel) reviewController = GraphReviewController.mount({ host: filters, graph, initialBrandId: reviewState?.brandId, onScope: () => lab?.refreshReviews(), onChange: (values) => {
    for (const key of GraphReviewModel.keys) delete state[key];
    Object.assign(state, values);
    state.focus = null;
    draw();
  } });
  if (window.GraphWorkbench && window.GraphWorkbenchView) workbench = GraphWorkbench.mount({ shell, host: main, onPick: detail, onFocus: () => motion.focusSelected(), onFit: fit });
  root.disposeGraph = () => {
    disposed = true;
    workbench?.dispose();
    reviewController?.dispose();
    lab?.dispose();
    explorer?.dispose();
    workspace.dispose();
    motion.dispose();
    clearTimeout(searchTimer);
    lifetime.disconnect();
    narrow.removeEventListener("change", responsivePanels);
    document.removeEventListener("keydown", escape);
    document.body.classList.remove("graph-fullscreen");
    root.disposeGraph = null;
  };
  draw();
  api("/api/config/evidence").then((policy) => {
    if (disposed || !policy?.graph || !["2d", "3d"].includes(policy.graph.defaultDimension)) return;
    Object.assign(rendererPolicy, policy.graph);
    state.limit = policy.graph.maxPrimaryNodes;
    for (const [c, k] of controls) if (k === "limit") {
      if (![...c.options].some((o) => o.value === String(state.limit))) {
        const option = el("option", state.limit + " điểm (mặc định quản trị)");
        option.value = String(state.limit);
        c.append(option);
      }
      c.value = String(state.limit);
    }
    if (!dimensionChosen) motion.setDimension?.(policy.graph.defaultDimension);
    let stored;
    try {
      stored = localStorage.getItem("problemradar.graph.motion");
    } catch {
    }
    if (!stored) motion.setMotionPreference(policy.graph.motion);
    draw();
  }).catch(() => {
  });
}
let discoveryNetworkResult = null;
function setDiscoveryNetworkItems(result) {
  discoveryNetworkResult = result;
  $("open-discovery-network").hidden = !result?.items?.length;
}
$("open-discovery-network").onclick = () => perform(async () => {
  const result = discoveryNetworkResult;
  if (!result?.items?.length) return;
  const button = $("open-discovery-network"), version = ++analysisVersion, searchVersion = discoveryVersion;
  clearTimeout(analysisTimer);
  button.disabled = true;
  button.textContent = "Đang nối các bằng chứng…";
  try {
    const graph = await api("/api/discovery/network", "POST", { problemIds: result.items.map((i) => i.problem.id) });
    if (version !== analysisVersion || searchVersion !== discoveryVersion) return;
    $("graph-context").textContent = (graph.nodes.some((n) => n.source === "fixture") ? "[CÓ DỮ LIỆU MÔ PHỎNG] " : "") + "Mạng kết quả: " + (result.interpretedQuery?.query || "Các bằng chứng đã chọn");
    $("graph-empty").hidden = true;
    renderEvidenceGraph(graph, null);
    if (!graph.nodes.length) $("problem-graph").append(el("p", "Các bằng chứng đã hết hạn hoặc không còn khả dụng. Hãy tìm kiếm lại.", "empty"));
    showPage("graph");
  } finally {
    button.disabled = false;
    button.textContent = "Xem mạng liên kết kết quả ↗";
  }
});
