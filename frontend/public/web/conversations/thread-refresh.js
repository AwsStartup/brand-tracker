(() => {
  const attempts = /* @__PURE__ */ new Map(), active = /* @__PURE__ */ new Set();
  Object.assign(friendlyErrors, {
    ThreadCollectionActive: "Bài này đang có lượt thu thập. Xem tiến độ tại Nguồn dữ liệu.",
    RefreshPostNotFound: "Không tìm thấy bài đã thu thập.",
    RefreshPostUnavailable: "Bài đã bị xóa hoặc ẩn chủ động; không thể cập nhật.",
    RefreshPostNotSupported: "Bài này không có định danh nguồn hỗ trợ cập nhật.",
    RefreshQueueFull: "Hàng đợi đã đầy; hãy thử lại sau.",
    RefreshCommentLimit: "Bài đã có 5.000 comment trong kho, đạt giới hạn cập nhật hiện tại.",
    SourceDisabled: "Nguồn chưa được bật trên server."
  });
  window.mountThreadRefresh = (host, post, id) => {
    if (window.businessSession?.enabled && window.businessSession?.user?.role !== "Admin") return;
    if (!["reddit", "reddit-archive", "youtube", "tiktok", "threads", "facebook", "hackernews"].includes(post.source) || ["Suppressed", "Deleted", "Removed"].includes(post.availability)) return;
    const panel = el("details", null, "thread-refresh");
    panel.append(el("summary", "Cập nhật bình luận"));
    const form = el("form"), fields = el("div", null, "thread-refresh-fields");
    const input = (title, value, max) => {
      const label = el("label", title), box = el("input");
      box.type = "number";
      box.min = 1;
      box.max = max;
      box.value = value;
      box.required = true;
      label.append(box);
      fields.append(label);
      return box;
    };
    const comments = input("Comment mới tối đa", 500, 5e3), requests = input("Lượt tải tối đa", 40, 500);
    const submit = el("button", "Cập nhật từ nguồn", "secondary");
    submit.type = "submit";
    const state = el("p", null, "hint");
    state.setAttribute("role", "status");
    const reload = el("button", "Tải dữ liệu mới", "secondary");
    reload.type = "button";
    reload.hidden = true;
    reload.onclick = () => perform(() => openThread(id));
    const check = el("button", "Kiểm tra tiến độ", "secondary");
    check.type = "button";
    check.hidden = true;
    form.append(fields, submit);
    panel.append(form, el("p", "Quét lại từ đầu, bổ sung comment/reply và cập nhật tương tác. Giữ dữ liệu cũ; không tự gọi AI. Nguồn có thể chỉ trả về một phần bình luận.", "hint"), state, check, reload);
    host.append(panel);
    let runId = null, timer = null;
    const poll = async () => {
      clearTimeout(timer);
      if (!panel.isConnected || !runId) return;
      check.disabled = true;
      try {
        const run = await api("/api/runs/" + runId);
        if (!panel.isConnected) return;
        const running = ["Queued", "Running", "Deferred"].includes(run.state);
        const labels = { Queued: "Đang chờ", Running: "Đang cập nhật", Deferred: "Chờ nguồn sẵn sàng", Complete: "Đã cập nhật phần nguồn trả về", Partial: "Cập nhật một phần", Failed: "Cập nhật chưa thành công", Cancelled: "Đã dừng" };
        state.textContent = `${labels[run.state] || run.state} · ${run.observedComments} comment trong kho · ${run.requestCount}/${run.maxRequests} lượt tải${run.errorCode ? " · " + (friendlyErrors[run.errorCode] || run.errorCode) : ""}`;
        reload.hidden = running;
        check.hidden = !running;
        submit.disabled = running;
        comments.disabled = requests.disabled = running;
        if (running) timer = setTimeout(poll, 2500);
        else {
          active.delete(id);
          submit.textContent = "Cập nhật thêm lượt mới";
        }
      } catch (e) {
        if (panel.isConnected) {
          state.textContent = "Đã gửi yêu cầu. Chưa đọc được tiến độ: " + e.message;
          check.hidden = false;
        }
      } finally {
        check.disabled = false;
      }
    };
    check.onclick = poll;
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (active.has(id)) {
        state.textContent = "Bài này đang được cập nhật. Xem hàng đợi tại Nguồn dữ liệu.";
        return;
      }
      const body = { maxNewComments: Number(comments.value), maxRequests: Number(requests.value) };
      if (!Number.isInteger(body.maxNewComments) || body.maxNewComments < 1 || body.maxNewComments > 5e3 || !Number.isInteger(body.maxRequests) || body.maxRequests < 1 || body.maxRequests > 500) return;
      const signature = JSON.stringify(body), storage = "problemradar.refresh." + id;
      let attempt = attempts.get(id);
      if (!attempt) {
        try {
          attempt = JSON.parse(sessionStorage.getItem(storage) || "null");
        } catch {
        }
      }
      if (attempt?.signature !== signature) attempt = { signature, key: crypto.randomUUID() };
      attempts.set(id, attempt);
      try {
        sessionStorage.setItem(storage, JSON.stringify(attempt));
      } catch {
      }
      active.add(id);
      submit.disabled = comments.disabled = requests.disabled = true;
      reload.hidden = true;
      state.textContent = "Đang gửi yêu cầu cập nhật…";
      try {
        const result = await api("/api/threads/" + encodeURIComponent(id) + "/refresh", "POST", { ...body, requestKey: attempt.key });
        runId = result.id;
        attempts.delete(id);
        try {
          sessionStorage.removeItem(storage);
        } catch {
        }
        active.delete(id);
        await poll();
      } catch (e) {
        active.delete(id);
        if (panel.isConnected) {
          state.textContent = e.message;
          submit.disabled = comments.disabled = requests.disabled = false;
        }
      }
    };
  };
})();
