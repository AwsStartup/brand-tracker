(() => {
  const names = { Post: "Bài viết", Comment: "Bình luận / reply", Problem: "Vấn đề AI", Topic: "Chủ đề", Role: "Vai trò quy tắc", Category: "Loại vấn đề", Signal: "Dấu hiệu", Need: "Nhu cầu", Solution: "Giải pháp", Audience: "Nhóm người dùng", Impact: "Ảnh hưởng", Entity: "Đối tượng" };
  const metrics = { sourceScore: "Điểm nguồn", likes: "Lượt thích", reactions: "Cảm xúc nguồn", views: "Lượt xem", shares: "Chia sẻ", comments: "Bình luận nguồn báo", replies: "Reply trong phần đã tải" };
  function mount({ shell, main, side, toolbar, graph, onSelect, onChange, onReload }) {
    let disposed = false, selected = null, visible = graph, options = {}, focusDepth = 0, direction = "both", start = null, end = null, isolate = false, treeTimer, readVersion = 0;
    const pins = /* @__PURE__ */ new Map(), snapshots = [], cleanups = [];
    const button = (text, action, cls = "secondary") => {
      const b = el("button", text, cls);
      b.type = "button";
      b.onclick = action;
      return b;
    };
    const toggle = button("Phòng lab", () => setOpen(!shell.classList.contains("bt-lab-open")));
    toggle.classList.add("bt-lab-toggle");
    toggle.setAttribute("aria-expanded", "false");
    toolbar.append(toggle);
    const view = GraphLabView.create({ onClose: () => setOpen(false) });
    view.element.hidden = true;
    shell.append(view.element);
    function setOpen(value) {
      shell.classList.toggle("bt-lab-open", value);
      view.element.hidden = !value;
      toggle.setAttribute("aria-expanded", String(value));
      if (!value) toggle.focus();
    }
    const selectedBox = el("div", null, "bt-lab-current"), search = el("input"), tree = el("div", null, "bt-lab-tree");
    search.type = "search";
    search.placeholder = "Tìm bài viết, phản hồi, tác giả…";
    search.setAttribute("aria-label", "Tìm dữ liệu trong phòng lab");
    view.slots.explorer.append(selectedBox, search, tree);
    function showNode(n) {
      onSelect(n);
      inspect(n);
    }
    function origin(n) {
      return n.review ? n.review.stale ? "Người duyệt · nguồn đã đổi" : "Người duyệt · " + ({ Positive: "Tích cực", Negative: "Tiêu cực", Neutral: "Trung tính", Mixed: "Trái chiều", Unknown: "Chưa rõ" }[n.review.sentiment] || "Chưa rõ") : n.origin === "ai-unreviewed" ? "AI · chưa thẩm định" : n.kind === "Role" || n.kind === "Signal" ? "Quy tắc · chưa kiểm định" : "Dữ liệu nguồn";
    }
    function properties(n, host) {
      const dl = el("dl", null, "bt-lab-properties");
      for (const [label, value] of [["Loại", names[n.kind] || n.kind], ["Nguồn nhãn", origin(n)], ["Tài khoản", n.author || "Chưa rõ"], ["Ngày đăng", n.publishedUtc ? new Date(n.publishedUtc).toLocaleString("vi-VN") : "Chưa có"], ...Object.entries(metrics).map(([key2, label2]) => [label2, GraphLabModel.metric(n, key2) ?? "Chưa có"])]) dl.append(el("dt", label), el("dd", String(value)));
      host.append(dl);
      if (n.permalink) host.append(sourceLink(n.permalink, "Mở nguồn gốc ↗"));
    }
    function inspect(n) {
      selected = n;
      selectedBox.replaceChildren(el("h3", "Đang chọn"), el("p", n.label || n.id), el("p", "Trích đoạn trong đồ thị; mở hội thoại để đọc đầy đủ.", "hint"));
      properties(n, selectedBox);
      const actions = el("div", null, "bt-lab-actions");
      actions.append(button(pins.has(n.id) ? "Đã ghim" : "Ghim đối chiếu", () => pin(n)), button("Điểm đầu", () => {
        start = n.id;
        renderPath();
        view.setTab("trace");
      }), button("Điểm cuối", () => {
        end = n.id;
        renderPath();
        view.setTab("trace");
      }));
      if (n.contentId) actions.append(button("Đọc hội thoại", () => perform(() => openThread(n.postId || n.contentId, n.contentId))));
      selectedBox.append(actions);
      if (n.contentId && ["Post", "Comment"].includes(n.kind)) {
        const full = el("details"), summary = el("summary", "Đọc toàn bộ nội dung nguồn"), body = el("p");
        let loaded = false;
        full.append(summary, body);
        selectedBox.append(full);
        const version = ++readVersion;
        full.addEventListener("toggle", async () => {
          if (!full.open || loaded) return;
          loaded = true;
          body.textContent = "Đang đọc nguồn đã lưu…";
          try {
            const data = await ThreadReader.fetch(n.postId || n.contentId, 0, n.contentId);
            if (disposed || version !== readVersion) return;
            const source = n.kind === "Post" ? data.post : data.comments?.map((x) => x.comment).find((c) => c.id === n.contentId);
            body.textContent = source ? (source.title ? source.title + "\n" : "") + (source.body || "Không có văn bản gốc.") : "Nguồn không còn trong phần được phép đọc. Mở hội thoại để kiểm tra lại.";
          } catch (e) {
            if (!disposed && version === readVersion) {
              body.textContent = e.message;
              loaded = false;
            }
          }
        });
      }
    }
    function renderTree() {
      tree.replaceChildren();
      const query = search.value.trim().toLocaleLowerCase("vi");
      const forest = GraphLabModel.replyForest(graph), groups = /* @__PURE__ */ new Map();
      for (const row of forest) {
        const n = row.node;
        if (query && ![n.label, n.author, n.source].join(" ").toLocaleLowerCase("vi").includes(query)) continue;
        const key2 = (n.source || "Chưa rõ nguồn") + " · " + (n.postId || n.id);
        if (!groups.has(key2)) groups.set(key2, []);
        groups.get(key2).push(row);
      }
      for (const [key2, rows] of groups) {
        const group = el("details"), summary = el("summary", key2 + " · " + rows.length + " nội dung");
        group.open = groups.size === 1;
        group.append(summary);
        for (const row of rows.sort((a, b) => a.depth - b.depth || a.node.id.localeCompare(b.node.id))) {
          const n = row.node, b = button((names[n.kind] || n.kind) + " · " + String(n.label || n.id).slice(0, 110), () => showNode(n));
          b.style.setProperty("--lab-depth", row.depth);
          b.title = n.label || n.id;
          group.append(b);
          if (row.state !== "complete") group.append(el("small", { cycle: "Chuỗi reply có vòng lặp", "depth-limit": "Chuỗi vượt độ sâu hiển thị", "outside-sample": "Chưa có liên kết cha trong phần đã tải" }[row.state]));
        }
        tree.append(group);
      }
      const groupsOnly = graph.nodes.filter((n) => !["Post", "Comment"].includes(n.kind) && (!query || String(n.label).toLocaleLowerCase("vi").includes(query)));
      if (groupsOnly.length) {
        const group = el("details");
        group.append(el("summary", "Nhãn & diễn giải · " + groupsOnly.length));
        groupsOnly.forEach((n) => group.append(button((names[n.kind] || n.kind) + " · " + n.label, () => showNode(n))));
        tree.append(group);
      }
      if (!tree.children.length) tree.append(el("p", "Không có dữ liệu khớp trong phần đã tải.", "hint"));
    }
    search.oninput = () => {
      clearTimeout(treeTimer);
      treeTimer = setTimeout(renderTree, 150);
    };
    renderTree();
    function field(label, control) {
      const row = el("label", label, "bt-lab-field");
      row.append(control);
      view.slots.filters.append(row);
      return control;
    }
    function select(label, items, change) {
      const s = el("select");
      s.setAttribute("aria-label", label);
      for (const [value, text] of items) {
        const o = el("option", text);
        o.value = value;
        s.append(o);
      }
      s.onchange = () => change(s.value);
      return field(label, s);
    }
    function list(title, key2, values, labelFn) {
      const group = el("details");
      group.append(el("summary", title));
      const checked = new Set(values);
      for (const value of values) {
        const label = el("label", null, "bt-lab-check"), box = el("input");
        box.type = "checkbox";
        box.checked = true;
        box.dataset.filterValue = value;
        box.onchange = () => {
          options[key2] = [...group.querySelectorAll("input:checked")].map((c) => c.dataset.filterValue);
          onChange();
        };
        label.append(box, document.createTextNode(labelFn(value)));
        group.append(label);
      }
      view.slots.filters.append(group);
    }
    list("Loại điểm", "nodeKinds", [...new Set(graph.nodes.map((n) => n.kind))].sort(), (k) => names[k] || k);
    list("Loại liên kết", "edgeTypes", [...new Set(graph.edges.map((e) => e.type))].sort(), (k) => (typeof graphRelations === "object" ? graphRelations[k] : null) || k);
    select("Xuất xứ nhãn cảm xúc", [["rule", "Quy tắc · chưa kiểm định"], ["human", "Người duyệt · theo thương hiệu"], ["ai", "AI · chưa thẩm định"]], (v) => {
      options.labelOrigin = v;
      onChange();
    });
    select("Lọc cảm xúc", [["", "Tất cả"], ["Positive", "Tích cực"], ["Negative", "Tiêu cực"], ["Mixed", "Trái chiều"], ["Neutral", "Trung tính"], ["Unknown", "Chưa rõ"]], (v) => {
      options.sentiment = v;
      onChange();
    });
    const author = el("input");
    author.type = "search";
    author.setAttribute("aria-label", "Tài khoản trong phần đã tải");
    author.onchange = () => {
      options.author = author.value.trim();
      onChange();
    };
    field("Tài khoản", author);
    for (const [label, key2] of [["Từ ngày đăng (UTC)", "from"], ["Đến ngày đăng (UTC)", "to"]]) {
      const input = el("input");
      input.type = "date";
      input.onchange = () => {
        options[key2] = input.value;
        onChange();
      };
      field(label, input);
    }
    select("Ngày chưa biết", [["", "Theo khoảng ngày"], ["unknown", "Chỉ nội dung chưa có ngày"]], (v) => {
      options.dates = v;
      onChange();
    });
    select("Chỉ số nguồn", [["", "Không lọc chỉ số"], ...Object.entries(metrics)], (v) => {
      options.metric = v;
      onChange();
    });
    select("Tình trạng chỉ số", [["", "Tất cả"], ["known", "Có số liệu"], ["unknown", "Chưa có số liệu"]], (v) => {
      options.metricStatus = v;
      onChange();
    });
    const minimum = el("input");
    minimum.type = "number";
    minimum.min = 0;
    minimum.placeholder = "Không giới hạn";
    minimum.onchange = () => {
      options.minMetric = minimum.value === "" ? "" : Math.max(0, Number(minimum.value) || 0);
      onChange();
    };
    field("Giá trị tối thiểu", minimum);
    const depth = select("Vùng quanh điểm đã chọn", [["0", "Toàn tập"], ["1", "1 bước"], ["2", "2 bước"], ["3", "3 bước"], ["5", "5 bước"]], (v) => {
      focusDepth = Number(v);
      onChange();
    });
    select("Hướng liên kết", [["both", "Cả hai hướng"], ["out", "Đi theo chiều mũi tên"], ["in", "Đi ngược chiều mũi tên"]], (v) => {
      direction = v;
      onChange();
      renderPath();
    });
    const filterControls = [...view.slots.filters.querySelectorAll("input,select")], initialControls = filterControls.map((c) => ({ value: c.value, checked: c.checked }));
    const restoreControls = (values) => filterControls.forEach((c, i) => {
      c.value = values[i].value;
      if (c.type === "checkbox") c.checked = values[i].checked;
    });
    view.slots.filters.append(
      button("Đặt lại bộ lọc Lab", () => {
        options = {};
        focusDepth = 0;
        direction = "both";
        isolate = false;
        restoreControls(initialControls);
        onChange();
      })
    );
    function pin(n) {
      if (pins.has(n.id)) {
        view.setTab("pins");
        return;
      }
      if (pins.size >= 8) {
        view.setStatus("Tối đa 8 nội dung để đối chiếu. Bỏ ghim một nội dung trước.");
        return;
      }
      pins.set(n.id, n);
      renderPins();
      view.setTab("pins");
    }
    function renderPins() {
      view.slots.pins.replaceChildren(el("p", pins.size + "/8 nội dung được ghim trong phiên này. Tập dữ liệu đổi sẽ xóa ghim.", "hint"));
      if (window.EvidenceSelectionModel && window.ThreadEvidenceWorkspace?.openSelection) {
        const groups = EvidenceSelectionModel.groups([...pins.values()]), actions = el("div", null, "bt-lab-actions");
        groups.forEach((group, i) => actions.append(button("Sàng lọc " + group.contentIds.length + " phản hồi đã ghim · bài " + (i + 1), () => perform(() => ThreadEvidenceWorkspace.openSelection(group.postId, group.contentIds, graph.reviewScope?.brandId || null)))));
        if (groups.length) view.slots.pins.append(el("p", "Chuyển đúng phản hồi gốc theo từng bài. Ghim không tự đánh dấu liên quan hoặc đưa vào AI.", "hint"), actions);
      }
      for (const n of pins.values()) {
        const card = el("article", null, "bt-lab-pin");
        card.append(el("h3", names[n.kind] || n.kind), el("p", n.label || n.id));
        properties(n, card);
        card.append(button("Bỏ ghim", () => {
          pins.delete(n.id);
          renderPins();
        }), button("Định vị", () => showNode(n)));
        view.slots.pins.append(card);
      }
    }
    renderPins();
    const pathInfo = el("div");
    view.slots.trace.append(el("p", "Chọn điểm đầu và điểm cuối trong Explorer hoặc khung chi tiết. Đường đi chỉ mô tả các liên kết đang có, không chứng minh lan truyền hay nhân quả.", "hint"), pathInfo);
    function renderPath() {
      const current = GraphLabModel.filter(graph, options), result = GraphLabModel.path(current, start, end, direction), map = new Map(graph.nodes.map((n) => [n.id, n]));
      pathInfo.replaceChildren(el("p", "Đầu: " + (map.get(start)?.label.slice(0, 100) || "Chưa chọn")), el("p", "Cuối: " + (map.get(end)?.label.slice(0, 100) || "Chưa chọn")));
      if (result.status === "found") {
        const list2 = el("ol", null, "bt-lab-path");
        result.nodes.forEach((id, i) => {
          const row = el("li");
          row.append(button(map.get(id).label || id, () => showNode(map.get(id))));
          if (result.edges[i]) row.append(el("small", (typeof graphRelations === "object" ? graphRelations[result.edges[i].type] : null) || result.edges[i].type));
          list2.append(row);
        });
        pathInfo.append(list2, button(isolate ? "Hiện toàn tập" : "Chỉ hiện đường liên kết", () => {
          isolate = !isolate;
          onChange();
          renderPath();
        }));
      } else pathInfo.append(el("p", start && end ? "Không tìm thấy đường trong tập đã tải và bộ lọc hiện tại." : "Chưa chọn đủ hai điểm.", "hint"));
    }
    renderPath();
    const insightSummary = el("div"), reviewActions = el("div", null, "bt-lab-review-cta");
    const history = el("details");
    history.append(el("summary", "Biến động chỉ số đã ghi nhận"));
    const changes = graph.metricChanges || [];
    for (const change of changes) {
      const row = el("p");
      row.textContent = (metrics[change.metric] || change.metric) + ": " + change.before + " → " + change.after + " (" + (change.delta >= 0 ? "+" : "") + change.delta + ") · " + new Date(change.fromUtc).toLocaleString("vi-VN") + " → " + new Date(change.toUtc).toLocaleString("vi-VN") + " · " + change.observations + " lần ghi nhận";
      history.append(row);
    }
    if (!changes.length) history.append(el("p", "Chưa có ít nhất hai lần ghi nhận cùng chỉ số. Không thể suy ra biến động từ một ảnh chụp dữ liệu.", "hint"));
    history.append(el("p", "Chênh lệch bộ đếm nguồn không xác nhận số người, đồng thuận hay quan hệ nhân quả.", "hint"));
    view.slots.insights.append(el("h3", "Từ bằng chứng đến hành động"), el("p", "Các thống kê mô tả phần đang hiển thị, không đại diện toàn mạng xã hội. Nhãn AI và nhãn quy tắc cần được đối chiếu trước khi ra quyết định.", "hint"), insightSummary, history, reviewActions, button("Tải lại đồ thị đã cấp quyền", () => onReload?.()));
    const aiPosts = [...new Set(graph.nodes.map((n) => n.postId || (n.kind === "Post" ? n.id : null)).filter(Boolean))].slice(0, 8), aiChoice = el("select"), aiHost = el("div", null, "bt-lab-ai");
    aiChoice.setAttribute("aria-label", "Bài viết cho câu hỏi trong phòng lab");
    aiPosts.forEach((id, i) => {
      const post = graph.nodes.find((n) => n.id === id && n.kind === "Post"), o = el("option", post?.label.slice(0, 90) || "Bài viết " + (i + 1));
      o.value = id;
      aiChoice.append(o);
    });
    aiHost.dataset.requireReviewedEvidence = "true";
    view.slots.insights.append(aiChoice, aiHost);
    const mountAi = () => {
      aiHost.dataset.reviewBrandId = graph.reviewScope?.brandId || "";
      aiHost.synthesisAbort?.abort();
      aiHost.replaceChildren();
      const id = aiChoice.value;
      if (id) window.mountThreadSynthesis?.(aiHost, id, () => !disposed && aiChoice.value === id);
    };
    aiChoice.onchange = mountAi;
    mountAi();
    const resize = el("input");
    resize.type = "range";
    resize.min = 280;
    resize.max = 520;
    resize.value = 340;
    resize.setAttribute("aria-label", "Độ rộng phòng lab");
    resize.oninput = () => shell.style.setProperty("--lab-width", resize.value + "px");
    view.slots.filters.append(el("label", "Độ rộng bảng công cụ"), resize);
    function project(data) {
      let filtered = GraphLabModel.filter(data, options);
      let ids = null;
      if (isolate && start && end) {
        const result = GraphLabModel.path(filtered, start, end, direction);
        ids = new Set(result.nodes);
      } else if (focusDepth && selected) ids = new Set(GraphLabModel.neighbors(filtered, selected.id, focusDepth, direction));
      if (ids) filtered = { ...filtered, nodes: filtered.nodes.filter((n) => ids.has(n.id)), edges: filtered.edges.filter((e) => ids.has(e.from) && ids.has(e.to)) };
      return filtered;
    }
    const key = (e) => {
      if (e.key === "Escape" && shell.classList.contains("bt-lab-open") && !["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) {
        setOpen(false);
        e.preventDefault();
      }
    };
    shell.addEventListener("keydown", key);
    cleanups.push(() => shell.removeEventListener("keydown", key));
    return {
      project,
      refreshReviews() {
        for (const [id, n] of pins) pins.set(id, { ...n, review: graph.nodes.find((x) => x.id === id)?.review || null });
        renderPins();
        if (selected) inspect(graph.nodes.find((x) => x.id === selected.id) || selected);
        mountAi();
      },
      select(n) {
        const changed = selected?.id !== n.id;
        inspect(n);
        if (changed && focusDepth) queueMicrotask(() => {
          if (!disposed) onChange();
        });
      },
      decorate(n, host) {
        host.append(button("Ghim trong phòng lab", () => {
          setOpen(true);
          pin(n);
        }), button("Truy vết từ điểm này", () => {
          start = n.id;
          setOpen(true);
          renderPath();
          view.setTab("trace");
        }));
      },
      update(data) {
        visible = data;
        view.setStatus(data.nodes.length + " điểm · " + data.edges.length + " liên kết · " + graph.nodes.length + " điểm trong tập đã tải" + (graph.truncated ? " · nguồn chưa đầy đủ" : ""));
        insightSummary.replaceChildren();
        const sentiments = /* @__PURE__ */ new Map();
        for (const n of data.nodes.filter((n2) => n2.kind === "Comment")) {
          const label = n.review && !n.review.stale ? "Người duyệt: " + ({ Positive: "Tích cực", Negative: "Tiêu cực", Neutral: "Trung tính", Mixed: "Trái chiều", Unknown: "Chưa rõ" }[n.review.sentiment] || "Chưa rõ") : n.assessment?.sentiment ? "Quy tắc: " + GraphAnalytics.label(n.assessment.sentiment) : "Chưa có nhãn";
          sentiments.set(label, (sentiments.get(label) || 0) + 1);
        }
        for (const [label, count] of sentiments) insightSummary.append(el("p", label + " · " + count + " bình luận"));
        reviewActions.replaceChildren();
        const posts = [...new Set(data.nodes.map((n) => n.postId || (n.kind === "Post" ? n.id : null)).filter(Boolean))];
        posts.slice(0, 8).forEach((id, i) => reviewActions.append(button("Mở sàng lọc bài " + (i + 1), () => perform(async () => {
          if (window.ThreadEvidenceWorkspace?.openReview) return ThreadEvidenceWorkspace.openReview(id, graph.reviewScope?.brandId || null);
          await openThread(id);
          window.ThreadEvidenceWorkspace?.selectReview();
        }))));
      },
      dispose() {
        disposed = true;
        aiHost.synthesisAbort?.abort();
        clearTimeout(treeTimer);
        cleanups.forEach((f) => f());
        view.dispose();
        toggle.remove();
        shell.classList.remove("bt-lab-open");
        shell.style.removeProperty("--lab-width");
      }
    };
  }
  window.GraphDataLab = { mount };
})();
