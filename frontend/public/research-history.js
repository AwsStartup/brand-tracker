(() => {
  const form = $("discovery-form"), panel = el("details", null, "research-history");
  panel.id = "research-history";
  panel.dataset.btFeature = "analysis.technicalDiagnostics";
  if (window.BrandTrackerFeatures?.isLoaded?.() && !window.BrandTrackerFeatures.isVisible("analysis.technicalDiagnostics")) panel.hidden = true;
  panel.append(el("summary", "Lịch sử tìm kiếm & phân tích"));
  const controls = el("div", null, "research-history-controls"), filter = el("select"), refresh = el("button", null, "secondary bt-icon-action-btn");
  filter.setAttribute("aria-label", "Loại lịch sử");
  refresh.type = "button";
  refresh.setAttribute("aria-label", "Cập nhật");
  refresh.title = "Cập nhật lịch sử nghiên cứu";
  refresh.innerHTML = '<i class="ki-duotone ki-arrows-circle fs-4" aria-hidden="true"><span class="path1"></span><span class="path2"></span></i>';
  for (const [value, label] of [["all", "Tất cả"], ["answers", "Tổng hợp AI"], ["live", "Tìm trực tiếp"], ["analyses", "Phân tích hội thoại"]]) {
    const option = el("option", label);
    option.value = value;
    filter.append(option);
  }
  const status = el("p", null, "hint"), list = el("ol", null, "research-history-list"), more = el("button", "Xem thêm lịch sử", "secondary");
  more.type = "button";
  more.hidden = true;
  status.setAttribute("role", "status");
  controls.append(filter, refresh);
  panel.append(controls, status, list, more);
  const sumNode = panel.querySelector("summary");
  if (sumNode) {
    sumNode.className = "d-flex align-items-center justify-content-between gap-2";
    const leftWrap = el("span", null, "d-inline-flex align-items-center gap-2");
    const ic = el("span", null, "symbol symbol-30px flex-shrink-0");
    ic.setAttribute("aria-hidden", "true");
    ic.innerHTML = '<span class="symbol-label bg-light-warning text-warning"><i class="ki-duotone ki-time fs-4 text-warning"><span class="path1"></span><span class="path2"></span></i></span>';
    leftWrap.append(ic, el("span", "Lịch sử tìm kiếm & phân tích", "fw-bold fs-6"));
    sumNode.replaceChildren(leftWrap, el("span", "0 Token khi mở lại", "badge badge-light fw-semibold"));
  }
  const hostSlot = document.getElementById("bt-explore-history-slot");
  if (hostSlot) hostSlot.append(panel);
  else form.before(panel);
  const labels = { answers: "Tổng hợp AI", live: "Tìm trực tiếp", analyses: "Phân tích hội thoại" }, states = { Complete: "Hoàn tất", Partial: "Một phần", Failed: "Lỗi", Stale: "Dữ liệu đã đổi", Expired: "Đã hết hạn", Queued: "Đang chờ", Running: "Đang chạy", Cancelled: "Đã dừng", Obsolete: "Dữ liệu đã đổi", Unavailable: "Không khả dụng" };
  let version = 0, next = null, exportSequence = 0;
  async function open(entry, button) {
    button.disabled = true;
    try {
      if (entry.kind === "answers") {
        const answer = await api("/api/research/answers/" + entry.id);
        if (document.body.dataset.workspaceRoute !== "explore") showPage("explore");
        window.showInlineAnalysisResults?.(true);
        $("discovery-title").textContent = entry.question;
        $("discovery-status").textContent = "Đang xem kết quả đã lưu · không gọi AI";
        $("discovery-overview").hidden = true;
        $("research-brief").hidden = true;
        window.setDiscoveryNetworkItems?.(null);
        window.renderResearchAnswer(answer);
      } else if (entry.kind === "analyses") await openThread(entry.postId);
      else window.openLiveResearchHistory?.(entry.id);
    } catch (e) {
      status.textContent = e.message;
    } finally {
      button.disabled = false;
    }
  }
  async function load(append = false) {
    const ticket = ++version, offset = append ? next : 0;
    if (offset === null) return;
    if (!append) list.replaceChildren();
    refresh.disabled = true;
    more.disabled = true;
    status.textContent = "Đang tải lịch sử…";
    const admin = !window.businessSession?.enabled || window.businessSession?.user?.role === "Admin";
    filter.querySelector('option[value="analyses"]').hidden = !admin;
    if (!admin && filter.value === "analyses") filter.value = "all";
    try {
      const result = await api("/api/research/history?kind=" + encodeURIComponent(filter.value) + "&offset=" + offset);
      if (ticket !== version) return;
      for (const entry of result.items) {
        const row = el("li"), body = el("div", null, "research-history-body");
        body.append(el("strong", entry.question));
        const tokens = entry.inputTokens + entry.outputTokens;
        body.append(el("span", `${labels[entry.kind]} · ${new Date(entry.createdUtc).toLocaleString("vi-VN")} · ${states[entry.state] || entry.state}${entry.kind === "live" ? "" : ` · ${entry.cached ? "Cache · " : ""}${tokens.toLocaleString("vi-VN")} token${entry.usageIncomplete ? " (chưa đầy đủ)" : ""} · ${entry.calls} AI · ${entry.embeddings} embedding`}`, "hint"));
        row.append(body);
        if (entry.canOpen) {
          const button = el("button", entry.kind === "analyses" ? "Mở hội thoại" : "Xem lại", "secondary");
          button.type = "button";
          button.onclick = () => open(entry, button);
          row.append(button);
        }
        if (entry.kind === "answers" && window.businessSession?.user) {
          const trace = el("button", "Tải trace", "secondary");
          trace.type = "button";
          trace.title = "Tải dấu vết truy hồi đã lưu để kiểm tra lựa chọn nguồn. Không chạy lại AI.";
          trace.onclick = async () => {
            trace.disabled = true;
            try {
              const data = await api("/api/account/research-traces/" + entry.id);
              const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), link = el("a");
              link.href = url;
              link.download = "brandtracker-trace-" + entry.id + ".json";
              document.body.append(link);
              link.click();
              link.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1e3);
              status.textContent = "Đã tải trace truy hồi đã lưu · không gọi AI. Thứ hạng và điểm ưu tiên cần người đánh giá kiểm tra.";
            } catch (e) {
              status.textContent = e.message;
            } finally {
              trace.disabled = false;
            }
          };
          row.append(trace);
          const sources = el("button", "Bộ nguồn đánh giá", "secondary");
          sources.type = "button";
          sources.title = "Tải văn bản nguồn đúng phiên bản cùng trace để tạo phiếu chấm độc lập. File chứa nội dung bài và bình luận.";
          const extra = el("button", "⋯", "secondary research-history-extra"), menu = el("div", null, "research-history-export-menu");
          extra.type = "button";
          extra.setAttribute("aria-label", "Xuất dữ liệu nghiên cứu");
          extra.setAttribute("aria-expanded", "false");
          menu.id = "history-export-" + ++exportSequence;
          menu.setAttribute("popover", "auto");
          extra.setAttribute("aria-controls", menu.id);
          extra.onclick = () => {
            if (menu.matches(":popover-open")) {
              menu.hidePopover();
              return;
            }
            const rect = extra.getBoundingClientRect();
            menu.style.left = Math.max(8, Math.min(rect.right - 220, innerWidth - 228)) + "px";
            menu.style.top = Math.min(rect.bottom + 6, innerHeight - 80) + "px";
            menu.showPopover();
            sources.focus();
          };
          menu.addEventListener("toggle", () => extra.setAttribute("aria-expanded", String(menu.matches(":popover-open"))));
          sources.onclick = async () => {
            menu.hidePopover();
            extra.focus();
            sources.disabled = true;
            try {
              const data = await api("/api/account/research-traces/" + entry.id + "/evaluation");
              const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), link = el("a");
              link.href = url;
              link.download = "brandtracker-evaluation-" + entry.id + ".json";
              document.body.append(link);
              link.click();
              link.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1e3);
              status.textContent = "Đã tải bộ nguồn · file chứa văn bản bài/bình luận. Các nhãn còn chờ người review; không gọi AI.";
            } catch (e) {
              status.textContent = e.message;
            } finally {
              sources.disabled = false;
            }
          };
          menu.append(sources);
          row.append(extra, menu);
        }
        list.append(row);
      }
      next = result.nextOffset;
      more.hidden = next === null;
      status.textContent = result.total ? `${result.total} lượt đã lưu · xem lại không gọi AI` : "Chưa có lịch sử tìm kiếm hoặc phân tích.";
    } catch (e) {
      if (ticket === version) {
        status.textContent = e.message;
        more.hidden = true;
      }
    } finally {
      if (ticket === version) {
        refresh.disabled = false;
        more.disabled = false;
      }
    }
  }
  panel.addEventListener("toggle", () => {
    if (panel.open) load();
    else {
      version++;
      list.replaceChildren();
      status.textContent = "";
      next = null;
    }
  });
  refresh.onclick = () => load();
  filter.onchange = () => load();
  more.onclick = () => load(true);
})();
