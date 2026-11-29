(function() {
  const host = document.getElementById("graph-post-picker");
  if (!host) return;
  const picker = el("details", null, "graph-post-picker");
  picker.append(el("summary", "Chọn bài để phân tích chung"));
  const form = el("form", null, "graph-post-search"), query = el("input"), search = el("button", "Tìm bài", "secondary");
  query.type = "search";
  query.placeholder = "Tìm tiêu đề hoặc nội dung bài viết";
  query.maxLength = 200;
  query.setAttribute("aria-label", "Tìm bài để gộp");
  form.append(query, search);
  const selectedList = el("div", null, "graph-selected-posts"), list = el("div", null, "graph-post-list"), more = el("button", "Xem thêm bài", "secondary"), run = el("button", "Phân tích chung"), status = el("p", null, "hint");
  status.setAttribute("role", "status");
  more.type = run.type = "button";
  more.hidden = true;
  run.disabled = true;
  picker.append(form, selectedList, list, more, run, status);
  host.append(picker);
  const selected = /* @__PURE__ */ new Map();
  let page = 0, version = 0, loaded = false, loading = false, currentQuery = "";
  const update = () => {
    selectedList.replaceChildren();
    for (const [id, title] of selected) {
      const b = el("button", title + " ×", "secondary");
      b.type = "button";
      b.onclick = () => {
        selected.delete(id);
        update();
        for (const input of list.querySelectorAll("input")) if (input.value === id) input.checked = false;
      };
      selectedList.append(b);
    }
    run.disabled = selected.size === 0;
    run.textContent = `Phân tích chung (${selected.size}/8 bài)`;
  };
  async function load(reset) {
    if (loading && !reset) return;
    loading = true;
    const ticket = ++version;
    if (reset) {
      page = 0;
      currentQuery = query.value.trim();
      list.replaceChildren();
    }
    more.disabled = true;
    status.textContent = "Đang tải danh sách bài…";
    try {
      const result = await api("/api/search?" + new URLSearchParams({ kind: "Post", q: currentQuery, page: String(page + 1), pageSize: "30", sort: "newest" }));
      if (ticket !== version) return;
      page++;
      loaded = true;
      for (const post of result.items || []) {
        const row = el("label"), check = el("input");
        check.type = "checkbox";
        check.value = post.id;
        check.checked = selected.has(post.id);
        const title = post.title || post.snippet || post.id;
        check.onchange = () => {
          if (check.checked && selected.size >= 8) {
            check.checked = false;
            status.textContent = "Tối đa 8 bài mỗi đồ thị. Bỏ bớt bài đã chọn để thêm bài khác.";
            return;
          }
          if (check.checked) selected.set(post.id, title);
          else selected.delete(post.id);
          update();
        };
        row.append(check, el("span", title), el("small", `${post.source} · ${post.commentCount ?? "—"} bình luận`));
        list.append(row);
      }
      more.hidden = page * 30 >= result.total;
      status.textContent = `${result.total} bài khớp · chọn tối đa 8 bài. Dùng các lớp quy tắc và kết quả AI đã lưu, không phát sinh lượt AI mới.`;
    } catch (e) {
      if (ticket === version) status.textContent = e.message;
    } finally {
      if (ticket === version) {
        loading = false;
        more.disabled = false;
      }
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    load(true);
  };
  more.onclick = () => load(false);
  picker.addEventListener("toggle", () => {
    if (picker.open && !loaded) load(true);
  });
  run.onclick = async () => {
    if (!selected.size) return;
    const ticket = ++analysisVersion;
    clearTimeout(analysisTimer);
    run.disabled = true;
    status.textContent = "Đang đánh giá comment và nối các bài…";
    try {
      const graph = await api("/api/discovery/network", "POST", { postIds: [...selected.keys()] });
      if (ticket !== analysisVersion) return;
      $("graph-context").textContent = `Phân tích chung ${graph.scope?.conversations || 0}/${selected.size} bài đã chọn${graph.nodes.some((n) => n.source === "fixture") ? " · CÓ DỮ LIỆU MÔ PHỎNG" : ""}`;
      $("graph-empty").hidden = graph.nodes.length > 0;
      renderEvidenceGraph(graph, null);
      status.textContent = graph.nodes.length ? "Đã cập nhật đồ thị." : "Các bài đã chọn không còn khả dụng.";
      picker.open = false;
    } catch (e) {
      status.textContent = e.message;
    } finally {
      run.disabled = selected.size === 0;
    }
  };
})();
