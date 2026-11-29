(() => {
  let panel, body, status, refresh, busy = false, version = 0;
  const attempts = /* @__PURE__ */ new Map(), jobs = /* @__PURE__ */ new Map();
  const number = (v) => Number(v).toLocaleString("vi-VN");
  function mount() {
    if (panel) return;
    const sources = document.querySelector('[data-page="sources"]');
    if (!sources) return;
    const slot = document.getElementById("bt-sources-recovery-slot") || sources;
    panel = el("details", null, "panel data-recovery card card-flush");
    panel.id = "data-recovery";
    panel.append(el("summary", "Khôi phục dữ liệu lịch sử"));
    panel.append(el("p", "Phục hồi bằng chứng từ snapshot đã kiểm tra hoặc crawl lại bài. Nội dung đã xóa/gỡ/ẩn không được dựng lại từ backup; thời điểm quan sát cũ được giữ.", "hint"));
    refresh = el("button", "Kiểm tra dữ liệu", "secondary");
    refresh.type = "button";
    status = el("p", null, "hint");
    status.setAttribute("role", "status");
    body = el("div");
    panel.append(refresh, status, body);
    slot.append(panel);
    refresh.onclick = () => load();
    panel.addEventListener("toggle", () => {
      if (panel.open) load();
      else version++;
    });
  }
  async function load() {
    if (busy || window.businessSession?.user?.role !== "Admin") return;
    const ticket = ++version;
    refresh.disabled = true;
    status.textContent = "Đang kiểm tra trạng thái nội dung…";
    try {
      const report = await api("/api/admin/data-recovery");
      if (ticket !== version) return;
      render(report);
      status.textContent = `${number(report.missingText)} nội dung Expired chưa có body · ${businessDate(report.asOfUtc)}`;
    } catch (e) {
      if (ticket === version) status.textContent = e.message;
    } finally {
      if (ticket === version) refresh.disabled = false;
    }
  }
  function attempt(signature) {
    if (!attempts.has(signature)) attempts.set(signature, crypto.randomUUID());
    return attempts.get(signature);
  }
  async function action(signature, button, work) {
    if (busy) return;
    busy = true;
    refresh.disabled = true;
    panel.setAttribute("aria-busy", "true");
    button.disabled = true;
    try {
      await work(attempt(signature));
      attempts.delete(signature);
    } catch (e) {
      status.textContent = e.message + " Có thể thử lại cùng thao tác; mã yêu cầu được giữ.";
    } finally {
      busy = false;
      refresh.disabled = false;
      button.disabled = false;
      panel.removeAttribute("aria-busy");
    }
  }
  function render(report) {
    body.replaceChildren();
    const stats = el("div", null, "recovery-sources");
    for (const row of report.bySource) {
      const item = el("span", `${row.source} · ${number(row.count)}`);
      stats.append(item);
    }
    body.append(stats);
    const backup = el("section", null, "recovery-section");
    backup.append(el("h3", "Từ bản sao chỉ đọc"));
    if (!report.snapshots.length) backup.append(el("p", "Chưa có snapshot audit. Dùng công cụ inspect-backup để kiểm tra bản sao trong database tạm trước khi nhập.", "hint"));
    for (const copy of report.snapshots) {
      const row = el("article", null, "recovery-row");
      row.append(el("strong", copy.eligible == null ? "Snapshot chưa đọc được" : `${number(copy.eligible)} nội dung khớp và đủ điều kiện`));
      const name = el("details");
      name.append(el("summary", "Thông tin snapshot"), el("code", copy.database));
      row.append(name);
      if (copy.error) row.append(el("p", copy.error, "hint"));
      const apply = el("button", "Khôi phục tối đa 100 nội dung", "secondary");
      apply.type = "button";
      apply.disabled = !(copy.eligible > 0);
      apply.onclick = () => action("snapshot:" + copy.database, apply, async (key) => {
        status.textContent = "Đang khôi phục và cập nhật phiên bản; hoàn tất khi transaction được lưu…";
        const result = await api("/api/admin/data-recovery/apply", "POST", { snapshot: copy.database, requestKey: key, limit: 100 });
        const report2 = await api("/api/admin/data-recovery");
        render(report2);
        status.textContent = result.replayed ? `Đã ghi đợt này trước đó · không khôi phục thêm. Receipt ${result.auditId}.` : `Đã khôi phục ${number(result.restored)} · bỏ qua ${number(result.skipped)} · còn ${number(result.remaining)} trong snapshot tại checkpoint. Receipt ${result.auditId}.`;
      });
      row.append(apply);
      backup.append(row);
    }
    body.append(backup);
    const roots = el("section", null, "recovery-section");
    roots.append(el("h3", "Crawl lại bài đã mất nội dung"), el("p", "Mỗi thao tác quét lại bài với tối đa 10 request và 50 comment mới; cập nhật nội dung cũ trong ngân sách nguồn. Nguồn bị chặn hoặc thiếu phiên có thể không phục hồi được. Không gọi AI.", "hint"));
    if (report.truncated) roots.append(el("p", "Hiển thị 50 nhóm có nhiều nội dung thiếu nhất. Sau phục hồi, kiểm tra lại để xem nhóm tiếp theo.", "hint"));
    if (!report.roots.length) roots.append(el("p", "Không có nhóm Expired thiếu body.", "hint"));
    for (const post of report.roots) {
      const row = el("article", null, "recovery-row");
      row.append(el("strong", post.title || post.postId || "Chưa có định danh bài"), el("p", `${post.source} · ${number(post.missing)} nội dung thiếu`, "hint"));
      if (post.reason) row.append(el("p", post.reason, "hint"));
      const start = el("button", "Crawl lại bài", "secondary");
      start.type = "button";
      start.disabled = !post.canRecrawl;
      const progress = el("p", null, "hint");
      progress.setAttribute("role", "status");
      const resume = el("button", "Tiếp tục · thêm 10 request", "secondary");
      resume.type = "button";
      resume.hidden = true;
      async function poll(id) {
        const run = await api("/api/runs/" + id);
        progress.textContent = `${run.state}${run.errorCode ? " · " + run.errorCode : ""} · ${number(run.requestCount || 0)} request đã dùng. Complete chỉ xác nhận nguồn kết thúc; kiểm tra số nội dung còn thiếu.`;
        resume.hidden = !["Partial", "Failed", "Cancelled"].includes(run.state) || !Number.isInteger(run.maxRequests) || run.maxRequests >= 100;
        const budget = { maxComments: run.maxComments, maxRequests: Math.min(100, run.maxRequests + 10) };
        resume.onclick = () => action("resume:" + id + ":" + budget.maxRequests, resume, async () => {
          await api("/api/runs/" + id + "/resume", "POST", budget);
          await poll(id);
          status.textContent = "Đã tiếp tục cùng cursor với ngân sách mới. Kiểm tra trạng thái và nội dung còn thiếu.";
        });
      }
      const check = el("button", "Xem trạng thái", "secondary");
      check.type = "button";
      check.hidden = !jobs.has(post.postId);
      check.onclick = () => action("status:" + post.postId, check, async () => poll(jobs.get(post.postId)));
      start.onclick = () => action("recrawl:" + post.postId, start, async (key) => {
        const result = await api("/api/threads/" + encodeURIComponent(post.postId) + "/refresh", "POST", { requestKey: key, maxNewComments: 50, maxRequests: 10 });
        jobs.set(post.postId, result.id);
        check.hidden = false;
        await poll(result.id);
        status.textContent = "Đã ghi lượt crawl. Xem trạng thái và kiểm tra dữ liệu sau khi xử lý.";
      });
      row.append(start, check, resume, progress);
      roots.append(row);
    }
    body.append(roots);
    const history = el("details", null, "recovery-section");
    history.append(el("summary", "20 đợt khôi phục gần nhất"));
    for (const item of report.history) {
      const row = el("p", `Receipt ${item.id} · ${businessDate(item.createdUtc)} · ${number(item.restored)} phục hồi, ${number(item.skipped)} bỏ qua, ${number(item.remaining)} còn lại tại checkpoint`, "hint");
      history.append(row);
    }
    if (!report.history.length) history.append(el("p", "Chưa có đợt khôi phục.", "hint"));
    body.append(history);
  }
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true });
  mount();
})();
