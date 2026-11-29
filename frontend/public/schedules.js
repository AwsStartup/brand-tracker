let scheduleLoadVersion = 0;
const scheduleTime = (value) => value ? new Date(value.endsWith("Z") ? value : value + "Z").toLocaleString("vi-VN") : "Chưa chạy";
const checkLabels = { Checking: "Đang kiểm tra nguồn", Complete: "Đã kiểm tra", Partial: "Danh sách mới bị lỗi; vẫn kiểm tra bài đang theo dõi", Failed: "Chưa lấy được danh sách", BacklogFull: "Chờ hàng đợi bớt đầy", Interrupted: "Lượt kiểm tra bị gián đoạn", Paused: "Đã tạm dừng" };
const scheduleNames = { hackernews: "Hacker News", reddit: "Reddit", youtube: "YouTube", facebook: "Facebook", threads: "Threads", tiktok: "TikTok" };
const scheduleSorts = { reddit: ["relevance", "recent", "top"], youtube: ["relevance", "popular"], facebook: ["relevance"], threads: ["relevance", "recent"], tiktok: ["relevance"] };
const scheduleRanges = { reddit: ["all", "hour", "day", "week", "month", "year"], youtube: ["all", "day", "week", "month", "year"] };
const scheduleSortLabels = { relevance: "Liên quan", recent: "Mới nhất", top: "Top", popular: "Phổ biến", best: "Best", new: "Mới nhất", hot: "Hot" };
const scheduleRangeLabels = { all: "Mọi thời điểm", hour: "Giờ gần đây", day: "Ngày gần đây", week: "Tuần gần đây", month: "Tháng gần đây", year: "Năm gần đây" };
Object.assign(friendlyErrors, { ScheduleBusy: "Lịch đang chờ, đang chạy hoặc vừa chạy trong phút qua. Hãy cập nhật trạng thái.", Paused: "Bật lại lịch trước khi chạy ngay.", SchedulerDisabled: "Worker đang tắt trên server.", ScheduleSearchTimeout: "Tìm kiếm vượt thời gian chờ; sẽ kiểm tra lại ở kỳ sau.", NativeSearchDisabled: "Tìm kiếm nền tảng chưa bật.", PublicJsonAccessDenied: "Reddit từ chối public JSON. Cần cấu hình truy cập Reddit phù hợp; đổi chu kỳ không xử lý được lỗi này.", SourceTransportFailure: "Không kết nối được nguồn; sẽ kiểm tra lại ở kỳ tiếp theo.", NativeSearchLoginRequired: "Nền tảng yêu cầu đăng nhập trên server.", NativeSearchChallenge: "Nền tảng yêu cầu xác minh trên server.", NativeSearchNoVisibleResults: "Không thấy bài viết trong trang tìm kiếm.", NativeBrowserNotInstalled: "Server chưa cài trình duyệt tìm kiếm.", NativeSearchPageUnavailable: "Trang tìm kiếm chưa khả dụng với phiên hiện tại.", NativeSearchAccessDenied: "Nền tảng từ chối truy cập.", NativeSearchUnavailable: "Chưa truy cập được tìm kiếm nền tảng.", NativeSearchTimeout: "Nền tảng phản hồi quá lâu." });
let scheduleEditing = null, scheduleHealth = null;
function configureScheduleSources() {
  const topic = $("schedule-mode").value === "topic", old = $("schedule-source").value;
  const ids = topic ? ["youtube", "reddit", "facebook", "threads", "tiktok"] : ["hackernews", "reddit"];
  $("schedule-source").replaceChildren(...ids.map((id) => new Option(scheduleNames[id], id)));
  if (ids.includes(old)) $("schedule-source").value = old;
  configureScheduleFilters();
}
function configureScheduleFilters() {
  const topic = $("schedule-mode").value === "topic", source = $("schedule-source").value, reddit = !topic && source === "reddit";
  $("schedule-community").disabled = !reddit || !!scheduleEditing;
  $("schedule-community").required = reddit;
  $("schedule-community").closest("label").hidden = !reddit;
  $("schedule-query").required = topic;
  $("schedule-query").disabled = !topic || !!scheduleEditing;
  $("schedule-query").closest("label").hidden = !topic;
  $("schedule-time").closest("label").hidden = !topic;
  $("schedule-sort").replaceChildren(...(topic ? scheduleSorts[source] : source === "reddit" ? ["hot", "top", "new"] : ["top", "best", "new"]).map((id) => new Option(scheduleSortLabels[id], id)));
  $("schedule-time").replaceChildren(...(scheduleRanges[source] || ["all"]).map((id) => new Option(scheduleRangeLabels[id], id)));
  if (topic && (scheduleRanges[source] || []).includes("day")) $("schedule-time").value = "day";
  $("schedule-source-help").textContent = (topic ? "Dùng tìm kiếm của nền tảng để tìm tối đa 20 bài ứng viên mỗi lượt, rồi tải bài/comment trong budget. Kết quả phụ thuộc từ khóa và quyền truy cập; không tự xác nhận mọi bài đúng chủ đề." : "Theo dõi danh sách nổi bật hoặc mới nhất của nguồn.") + (scheduleEditing ? " Để đổi nguồn hoặc chủ đề, tạo lịch mới để giữ riêng bài theo dõi và lịch sử." : "");
}
$("schedule-mode").onchange = configureScheduleSources;
$("schedule-source").onchange = configureScheduleFilters;
configureScheduleSources();
function resetScheduleEditor() {
  scheduleEditing = null;
  $("schedule-form").reset();
  $("schedule-mode").disabled = false;
  $("schedule-source").disabled = false;
  $("schedule-save").textContent = "Bật lịch thu thập";
  $("schedule-cancel-edit").hidden = true;
  configureScheduleSources();
}
$("schedule-cancel-edit").onclick = resetScheduleEditor;
function editSchedule(s) {
  scheduleEditing = s;
  $("schedule-mode").value = s.mode || "listing";
  configureScheduleSources();
  $("schedule-source").value = s.source;
  configureScheduleFilters();
  $("schedule-mode").disabled = true;
  $("schedule-source").disabled = true;
  for (const [id, value] of Object.entries({ "schedule-name": s.name, "schedule-query": s.query || "", "schedule-community": s.community || "", "schedule-sort": s.sort, "schedule-time": s.timeRange || "all", "schedule-interval": s.intervalMinutes, "schedule-posts": s.maxPosts, "schedule-comments": s.maxComments, "schedule-requests": s.maxRequests })) $(id).value = value;
  $("schedule-save").textContent = "Lưu thay đổi";
  $("schedule-cancel-edit").hidden = false;
  $("schedule-form").closest("details").open = true;
  $("schedule-name").focus();
  $("schedule-form").scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}
async function loadScheduleHealth() {
  try {
    scheduleHealth = await api("/api/collection/status");
    const h = scheduleHealth;
    $("schedule-engine").textContent = `${h.state === "Ready" ? "● Bộ lập lịch đang hoạt động" : h.state === "Disabled" ? "Bộ lập lịch đang tắt" : "Chưa có worker lịch phản hồi"} · ${h.backlog} tác vụ đang chờ/chạy · ${h.due} lịch đến hạn${h.lastCheckUtc ? " · Kiểm tra gần nhất: " + scheduleTime(h.lastCheckUtc) : ""}`;
    $("schedule-engine").dataset.state = h.state;
  } catch {
    scheduleHealth = null;
    $("schedule-engine").textContent = "Chưa đọc được trạng thái bộ lập lịch. Bấm Cập nhật lịch để thử lại.";
  }
}
const isScheduleSurfaceActive = () => document.body.dataset.workspaceRoute === "sources" || document.body.dataset.workspaceRoute === "admin/collection" || document.body.dataset.studioPage === "sources";
async function loadSchedules() {
  const version = ++scheduleLoadVersion;
  const rows = await api("/api/collection/schedules");
  if (rows.length || location.hash === "#sources" || isScheduleSurfaceActive()) await loadScheduleHealth();
  if (version !== scheduleLoadVersion) return;
  const list = $("schedule-list");
  list.replaceChildren();
  for (const item of Array.isArray(rows) ? rows : []) {
    const s = item?.schedule || item, c = item?.lastCheck;
    if (!s || typeof s !== "object") continue;
    const card = el("article", null, "schedule-card"), title = el("div", null, "section-title");
    const running = s.leaseUntilUtc && new Date(s.leaseUntilUtc.endsWith("Z") ? s.leaseUntilUtc : s.leaseUntilUtc + "Z") > /* @__PURE__ */ new Date();
    const state = !s.enabled ? "Đã tắt" : running ? "Đang kiểm tra" : c?.state === "Failed" ? "Lỗi nguồn" : c?.state === "Partial" ? "Cần chú ý" : c?.state === "BacklogFull" ? "Chờ hàng đợi" : "Đang bật";
    title.append(el("h3", s.name || s.target || "Lịch thu thập"), el("span", state, "pill"));
    card.append(title);
    card.append(el("p", `${scheduleNames[s.source] || s.source}${s.mode === "topic" ? " · Chủ đề: " + (s.query || s.target || "") + " · " + (scheduleRangeLabels[s.timeRange || "all"] || s.timeRange) : s.community ? " · r/" + s.community : ""} · ${scheduleSortLabels[s.sort || "relevance"] || s.sort || "Liên quan"} · mỗi ${s.intervalMinutes === 1440 ? "ngày" : (s.intervalMinutes || 60) / 60 + " giờ"} · tối đa ${s.maxPosts ?? 1} tác vụ/lượt`));
    card.append(el("p", `Thêm tối đa ${s.maxComments ?? 50} bình luận, ${s.maxRequests ?? 10} lượt tải/tác vụ; cập nhật cả bài đã theo dõi. ${s.enabled ? "Kiểm tra kế tiếp: " + scheduleTime(s.nextRunUtc) : "Đã dừng xếp thêm tác vụ; tác vụ đã xếp hàng không tự hủy."}`, "hint"));
    card.append(el("p", c ? `${checkLabels[c.state] || c.state} · ${scheduleTime(c.startedUtc)} · ${c.monitored || 0}/200 bài theo dõi · ${c.queued} tác vụ: ${Math.max(0, c.queued - (c.refreshQueued || 0) - (c.continued || 0) - (c.retried || 0))} bài mới, ${c.refreshQueued || 0} cập nhật, ${c.continued || 0} tiếp tục, ${c.retried || 0} thử lại.${c.blocked ? " " + c.blocked + " bài cần kiểm tra thủ công." : ""}${c.errorCode ? " " + (friendlyErrors[c.errorCode] || c.errorCode) : ""}` : "Đang chờ lần kiểm tra đầu tiên. Bộ lập lịch kiểm tra mỗi phút.", "hint"));
    const actions = el("div", null, "audience-actions d-flex flex-wrap align-items-center gap-2");
    const toggleWrap = el("label", null, "form-check form-switch form-check-custom form-check-solid form-check-sm m-0 d-inline-flex align-items-center gap-2 cursor-pointer");
    const toggle = el("input");
    toggle.type = "checkbox";
    toggle.className = "form-check-input";
    toggle.checked = Boolean(s.enabled);
    toggle.setAttribute("aria-label", `${s.enabled ? "Tắt" : "Bật"} lịch ${s.name}`);
    toggle.onchange = () => perform(async () => {
      toggle.disabled = true;
      try {
        await api("/api/collection/schedules/" + s.id + "/enabled", "POST", { enabled: toggle.checked });
        await loadSchedules();
      } catch (err) {
        toggle.checked = !toggle.checked;
        throw err;
      } finally {
        toggle.disabled = false;
      }
    });
    toggleWrap.append(toggle, el("span", s.enabled ? "Đang bật" : "Đang tắt", "fs-8 fw-semibold"));
    const run = el("button", "Chạy ngay", "secondary");
    run.disabled = !s.enabled || !!running || scheduleHealth?.state !== "Ready";
    run.setAttribute("aria-label", "Chạy ngay lịch " + s.name);
    run.onclick = () => perform(async () => {
      run.disabled = true;
      try {
        await api("/api/collection/schedules/" + s.id + "/run", "POST", {});
        $("schedule-status").textContent = "Đã yêu cầu kiểm tra lịch. Theo dõi lượt kiểm tra và hàng đợi crawl bên dưới.";
        await loadSchedules();
      } finally {
        run.disabled = false;
      }
    });
    const edit = el("button", null, "secondary bt-icon-action-btn");
    edit.type = "button";
    edit.disabled = !!running;
    edit.setAttribute("aria-label", "Chỉnh lịch " + s.name);
    edit.title = "Chỉnh lịch";
    edit.innerHTML = '<i class="ki-duotone ki-pencil fs-5" aria-hidden="true"><span class="path1"></span><span class="path2"></span></i>';
    edit.onclick = () => editSchedule(s);
    const del = el("button", null, "secondary bt-icon-action-btn text-danger");
    del.type = "button";
    del.disabled = !!running;
    del.setAttribute("aria-label", "Xóa lịch " + s.name);
    del.title = "Xóa lịch";
    del.innerHTML = '<i class="ki-duotone ki-trash fs-5" aria-hidden="true"><span class="path1"></span><span class="path2"></span><span class="path3"></span><span class="path4"></span><span class="path5"></span></i>';
    del.onclick = () => {
      if (!window.confirm(`Xóa vĩnh viễn lịch thu thập “${s.name || s.target}”?`)) return;
      perform(async () => {
        del.disabled = true;
        try {
          await api("/api/collection/schedules/" + s.id, "DELETE");
          $("schedule-status").textContent = "Đã xóa lịch thu thập.";
          await loadSchedules();
        } finally {
          del.disabled = false;
        }
      });
    };
    const history = el("button", "Xem lịch sử", "secondary"), historyArea = el("div", null, "schedule-history");
    historyArea.hidden = true;
    history.onclick = () => perform(async () => {
      if (!historyArea.hidden) {
        historyArea.hidden = true;
        return;
      }
      const checks = await api("/api/collection/schedules/" + s.id + "/checks");
      historyArea.replaceChildren();
      checks.forEach((r) => historyArea.append(el("p", `${scheduleTime(r.startedUtc)} · ${checkLabels[r.state] || r.state} · ${r.queued} tác vụ (${r.refreshQueued || 0} cập nhật, ${r.continued || 0} tiếp tục, ${r.retried || 0} thử lại)${r.blocked ? " · " + r.blocked + " bài dừng tự động" : ""}${r.errorCode ? " · " + (friendlyErrors[r.errorCode] || r.errorCode) : ""}`, "hint")));
      if (!checks.length) historyArea.append(el("p", "Chưa có lượt chạy.", "hint"));
      historyArea.hidden = false;
    });
    const watched = el("button", "Bài đang theo dõi", "secondary"), watchArea = el("div", null, "schedule-history");
    watchArea.hidden = true;
    watched.onclick = () => perform(async () => {
      if (!watchArea.hidden) {
        watchArea.hidden = true;
        return;
      }
      const posts = await api("/api/collection/schedules/" + s.id + "/posts");
      watchArea.replaceChildren();
      const reasons = { ContinuationLimit: "Đã đạt giới hạn tiếp tục tự động", RetryLimit: "Đã thử lại 3 lần", MissingCheckpoint: "Thiếu checkpoint", CancelledByUser: "Người dùng đã hủy", SourceUnavailableOrSuppressed: "Nguồn không còn khả dụng hoặc đã ẩn", ManualReviewRequired: "Cần kiểm tra thủ công" };
      posts.forEach((p) => {
        const row = el("p", null, "hint");
        row.append(el("strong", p.externalId + " · "));
        row.append(document.createTextNode(p.stopReason ? reasons[p.stopReason] || friendlyErrors[p.stopReason] || p.stopReason : "Kiểm tra sớm nhất: " + scheduleTime(p.nextDueUtc)));
        watchArea.append(row);
      });
      watchArea.append(el("p", "Tối đa 200 bài/lịch; tối đa 10 lần tiếp tục, 3 lần thử lại lỗi tạm thời. Bài dừng cần kiểm tra tại Nguồn dữ liệu; lượt crawl thủ công thành công có thể mở lại theo dõi. Không tự chạy AI.", "hint"));
      watchArea.hidden = false;
    });
    actions.append(toggleWrap, run, edit, del, history, watched);
    card.append(actions, historyArea, watchArea);
    list.append(card);
  }
  if (!rows.length) list.append(el("p", "Chưa có lịch tự động. Tạo một lịch và chọn nguồn muốn theo dõi.", "hint"));
}
$("schedule-form").onsubmit = (event) => {
  event.preventDefault();
  if ($("schedule-save").disabled) return;
  perform(async () => {
    $("schedule-save").disabled = true;
    try {
      const topic = $("schedule-mode").value === "topic";
      await api("/api/collection/schedules" + (scheduleEditing ? "/" + scheduleEditing.id : ""), scheduleEditing ? "PUT" : "POST", {
        name: $("schedule-name").value,
        source: $("schedule-source").value,
        mode: $("schedule-mode").value,
        query: topic ? $("schedule-query").value.trim() : null,
        timeRange: topic ? $("schedule-time").value : "all",
        community: !topic && $("schedule-source").value === "reddit" ? $("schedule-community").value.trim() : null,
        sort: $("schedule-sort").value,
        intervalMinutes: Number($("schedule-interval").value),
        maxPosts: Number($("schedule-posts").value),
        maxComments: Number($("schedule-comments").value),
        maxRequests: Number($("schedule-requests").value)
      });
      $("schedule-status").textContent = scheduleEditing ? "Đã lưu lịch. Chu kỳ mới tính từ lúc lưu; có thể chọn Chạy ngay." : "Đã lưu lịch và yêu cầu kiểm tra đầu tiên. Xem trạng thái nguồn và lịch sử để biết kết quả; không tự gọi AI.";
      resetScheduleEditor();
      await loadSchedules();
    } finally {
      $("schedule-save").disabled = false;
    }
  });
};
$("schedules-refresh").onclick = () => perform(loadSchedules);
new MutationObserver(() => {
  if (isScheduleSurfaceActive() && (!window.businessSession?.enabled || window.businessSession?.user?.role === "Admin")) loadScheduleHealth();
}).observe(document.body, { attributes: true, attributeFilter: ["data-studio-page", "data-workspace-route"] });
setInterval(() => {
  if (document.visibilityState === "visible" && isScheduleSurfaceActive() && (!window.businessSession?.enabled || window.businessSession?.user?.role === "Admin")) {
    if (!$("schedule-form").closest("details").open && !$("schedule-list").querySelector(".schedule-history:not([hidden])")) perform(loadSchedules);
    else loadScheduleHealth();
  }
}, 3e4);
