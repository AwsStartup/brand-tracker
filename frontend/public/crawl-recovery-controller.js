(() => {
  let view = null, owner = null, runs = [], selected = null, selectedId = null, timer = null, listVersion = 0, detailVersion = 0;
  const actor = () => window.businessSession?.user?.id || "local";
  const allowed = () => !window.businessSession?.enabled || window.businessSession?.user?.role === "Admin";
  const active = () => document.body.dataset.workspaceRoute === "sources" || document.body.dataset.workspaceRoute === "admin/collection";
  const names = { youtube: "YouTube", facebook: "Facebook", tiktok: "TikTok", threads: "Threads", reddit: "Reddit", "reddit-archive": "Reddit Archive", hackernews: "Hacker News" };
  const labels = { Queued: "Đang chờ xử lý", Running: "Đang thu thập", Deferred: "Chờ nguồn sẵn sàng", Complete: "Hoàn tất lượt thu thập", Partial: "Đã lưu một phần", Failed: "Chưa hoàn tất", Cancelled: "Đã dừng" };
  Object.assign(friendlyErrors, { CrawlCancelled: "Lượt thu thập đã dừng theo yêu cầu.", CrawlExecutionLost: "Tiến trình đã nhường quyền xử lý cho lượt khôi phục.", CrawlInterrupted: "Lượt bị gián đoạn. Phần đã lưu vẫn được giữ.", CrawlRecoveryLimit: "Đã đạt giới hạn tự tiếp tục. Kiểm tra nguồn trước khi tiếp tục thủ công.", CrawlRecoveryDeadline: "Đã hết thời gian tự tiếp tục. Phần đã lưu vẫn được giữ.", LiveResearchRequiresNewRun: "Tạo lượt tìm mới để tiếp tục tìm trực tiếp với hạn mức phù hợp.", SourceBusy: "Nguồn đang có tác vụ khác.", SourceCoolingDown: "Nguồn đang tạm nghỉ.", WorkspaceUnavailable: "Quyền thu thập đã thay đổi. Lượt này đã dừng." });
  function model(run) {
    const cancellable = ["Queued", "Running", "Deferred"].includes(run.state), stopping = cancellable && run.cancelRequested, ext = run.postExternalId || run.target || run.postId || "";
    return {
      ...run,
      sourceLabel: names[run.source] || run.source,
      title: (names[run.source] || run.source) + (ext ? " · " + ext : ""),
      stateLabel: stopping ? "Đã gửi yêu cầu dừng" : labels[run.state] || "Chưa rõ trạng thái",
      detail: [stopping ? "Đang chờ tiến trình xác nhận dừng. Phần đã lưu vẫn được giữ." : "", run.errorCode ? friendlyErrors[run.errorCode] || "Cần kiểm tra lại nguồn" : "", run.recoveryReason && run.recoveryReason !== run.errorCode ? friendlyErrors[run.recoveryReason] || "Nguồn đang chờ" : ""].filter(Boolean).join(" "),
      canCancel: cancellable && !stopping,
      canResume: !run.isLive && ["Partial", "Failed", "Cancelled"].includes(run.state),
      postId: run.initialFetched ? run.postId : null
    };
  }
  function reset() {
    clearTimeout(timer);
    timer = null;
    listVersion++;
    detailVersion++;
    view?.dispose();
    view = null;
    runs = [];
    selected = null;
    selectedId = null;
    owner = actor();
  }
  function ensure() {
    if (owner !== actor() || !allowed()) reset();
    if (!allowed()) return false;
    if (view) return true;
    const host = $("run-list");
    if (!host) return false;
    view = CrawlRecoveryView.create({ onRefresh: refresh, onInspect: track, onCancel: (id) => action(id, "cancel", {}), onResume: (id, input) => action(id, "resume", input), onOpenThread: (id) => perform(() => openThread(id)) });
    host.replaceChildren(view.element);
    host.classList.add("bt-crawl-recovery-host");
    const panel = host.closest(".panel");
    panel?.classList.add("bt-crawl-recovery-panel");
    const heading = panel?.querySelector(":scope>h2");
    if (heading) heading.hidden = true;
    $("refresh-runs").hidden = true;
    $("run").replaceChildren();
    return true;
  }
  function paint() {
    if (view) view.update({ runs: runs.map(model), selected: selected ? model(selected) : null });
  }
  function schedule() {
    clearTimeout(timer);
    timer = null;
    if (active() && allowed() && (runs.some((r) => ["Queued", "Running", "Deferred"].includes(r.state)) || selected && ["Queued", "Running", "Deferred"].includes(selected.state))) timer = setTimeout(() => refresh().catch((error) => view?.setError(error.message)), 4e3);
  }
  async function refresh() {
    if (!ensure()) return;
    const current = view, captured = actor(), ticket = ++listVersion;
    current.setBusy(true);
    current.setError("");
    try {
      const rows = await api("/api/runs");
      if (current !== view || captured !== actor() || ticket !== listVersion) return;
      runs = rows;
      if (selectedId) await readSelected(selectedId);
      paint();
      schedule();
    } finally {
      if (current === view && captured === actor() && ticket === listVersion) current.setBusy(false);
    }
  }
  async function readSelected(id) {
    const captured = actor(), ticket = ++detailVersion, current = view;
    const result = await api("/api/runs/" + encodeURIComponent(id));
    if (current === view && captured === actor() && ticket === detailVersion && selectedId === id) selected = result;
  }
  async function track(id) {
    if (!ensure()) return;
    const current = view, captured = actor(), ticket = detailVersion + 1;
    selectedId = id;
    selected = null;
    current.setError("");
    current.setBusy(true);
    paint();
    try {
      await readSelected(id);
      if (current === view && captured === actor() && ticket === detailVersion) {
        paint();
        schedule();
      }
    } finally {
      if (current === view && captured === actor() && ticket === detailVersion) current.setBusy(false);
    }
  }
  async function action(id, kind, input) {
    const captured = actor(), current = view;
    await api("/api/runs/" + encodeURIComponent(id) + "/" + kind, "POST", input);
    if (current === view && captured === actor()) await refresh();
  }
  function render(rows) {
    if (!ensure()) return;
    runs = rows;
    paint();
    schedule();
  }
  window.CrawlRecovery = { render, track };
  window.addEventListener("brandtracker:page", () => {
    if (owner !== actor() || !allowed()) reset();
    if (active()) refresh().catch((error) => view?.setError(error.message));
    else {
      clearTimeout(timer);
      timer = null;
    }
  });
})();
