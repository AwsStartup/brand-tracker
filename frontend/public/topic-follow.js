(() => {
  const labels = { Active: "Đang bật", Paused: "Đang tắt", ScopeChanged: "Cần cập nhật cấu hình", AccountDisabled: "Tài khoản không khả dụng", SourceUnavailable: "Nguồn chưa khả dụng", BudgetWaiting: "Chờ ngân sách chủ đề", QuotaWaiting: "Chờ hạn mức tài khoản", AccountBusy: "Chờ lượt đang chạy", Queued: "Đã xếp lịch", Running: "Đang tìm", Complete: "Hoàn tất", Partial: "Có dữ liệu · chưa đầy đủ", NoResults: "Chưa thu được bài", Cancelled: "Đã dừng", Failed: "Lượt tìm bị lỗi" };
  const names = { youtube: "YouTube", facebook: "Facebook", threads: "Threads", tiktok: "TikTok", reddit: "Reddit" };
  const schedulerMessage = (data) => data.scheduler?.message || "Chưa thể chạy lịch thu thập. Hãy thử cập nhật trạng thái.";
  const btn = (text, action, cls = "secondary") => {
    const b = el("button", text, cls);
    b.type = "button";
    b.onclick = action;
    return b;
  };
  const date = (v) => v ? new Date(v.endsWith("Z") ? v : v + "Z").toLocaleString("vi-VN") : "—";
  window.mountTopicFollow = (host, topic) => {
    const path = "/api/account/research-topics/" + topic.id + "/follow";
    let data = null, busy = false, version = 0, loading = false, view = { before: null, filter: "all", trail: [] }, inlineMessage = "";
    const alive = () => host.isConnected && host.closest("#topic-panel-watch");
    async function load(target = view) {
      const ticket = ++version;
      loading = true;
      host.setAttribute("aria-busy", "true");
      const params = new URLSearchParams();
      if (target.before) params.set("before", target.before);
      if (target.filter !== "all") params.set("filter", target.filter);
      try {
        const value = await api(path + (params.size ? "?" + params : ""));
        if (!alive() || ticket !== version) return;
        data = value;
        view = target;
        render();
      } catch (e) {
        if (alive() && ticket === version) {
          const select = host.querySelector(".topic-follow-filters select");
          if (select) select.value = view.filter;
          host.querySelector(".topic-follow-error")?.remove();
          const error = el("p", e.message, "topic-status topic-follow-error");
          error.setAttribute("role", "alert");
          if (data) host.prepend(error);
          else host.replaceChildren(error, btn("Tải trạng thái theo dõi", () => load(target)));
        }
      } finally {
        if (alive() && ticket === version) {
          loading = false;
          host.setAttribute("aria-busy", "false");
        }
      }
    }
    async function toggleFollow(nextEnabled, nextEmail) {
      if (busy) return;
      busy = true;
      ++version;
      loading = false;
      inlineMessage = "";
      host.setAttribute("aria-busy", "true");
      try {
        const f = data?.follow;
        if (!nextEnabled) {
          if (f) {
            await api(path, "PUT", { enabled: false, emailEnabled: false, topicRevision: topic.revision, draftRevision: 0, revision: f.revision });
          }
        } else {
          const panel = host.closest("#topic-panel-watch");
          let draftRev = 0;
          if (typeof panel?.__saveWatchConfig === "function") {
            const saved = await panel.__saveWatchConfig();
            if (!saved) {
              await load();
              return;
            }
            draftRev = saved.revision || 0;
          } else {
            const draft = await api(path.replace("/follow", "/watch-draft"));
            if (!draft?.draft || draft.draft.scopeChanged) throw Error("Hãy nhập từ khóa và lưu cấu hình trước khi bật theo dõi.");
            draftRev = draft.draft.revision || 0;
          }
          const latest = await api(path);
          if (!alive()) return;
          const cur = latest.follow;
          if (!latest.jobsEnabled) {
            busy = false;
            data = latest;
            view = { before: null, filter: "all", trail: [] };
            render();
            return;
          }
          const useEmail = nextEmail !== void 0 ? nextEmail : Boolean(cur?.emailEnabled) && Boolean(latest.emailReady);
          await api(path, "PUT", { enabled: true, emailEnabled: useEmail, topicRevision: topic.revision, draftRevision: draftRev, revision: cur?.revision || 0 });
        }
        busy = false;
        if (alive()) await load();
      } catch (e) {
        busy = false;
        if (alive()) {
          inlineMessage = e?.message || "Chưa cập nhật được trạng thái theo dõi.";
          render();
        }
      } finally {
        busy = false;
        if (alive()) host.setAttribute("aria-busy", "false");
      }
    }
    const onWatchSaved = async (ev) => {
      if (!alive() || ev?.detail?.topicId !== topic.id || !data?.follow?.enabled || busy) return;
      await toggleFollow(true, Boolean(data.follow.emailEnabled && data.emailReady));
    };
    window.addEventListener("brandtracker:topic-watch-saved", onWatchSaved);
    function render() {
      const f = data.follow, isOn = Boolean(f?.enabled);
      const card = el("article", null, "topic-card topic-follow-summary bt-follow-compact-card");
      const top = el("div", null, "topic-follow-heading d-flex align-items-center justify-content-between gap-2");
      const status = el("span", isOn ? labels[f.status] || "Đang bật" : "Đang tắt", "topic-follow-state" + (isOn ? " on" : ""));
      top.append(el("h3", "Theo dõi tự động", "mb-0"), status);
      card.append(top);
      const toggleRow = el("div", null, "d-flex align-items-center justify-content-between gap-3 p-3 rounded border mt-3 mb-2");
      const toggleMeta = el("div", null, "min-w-0");
      toggleMeta.append(
        el("strong", isOn ? data.jobsEnabled ? "Đang tự động quét theo lịch" : "Đã bật theo dõi" : "Tự động quét đang tắt", "d-block fs-6"),
        el("span", !data.jobsEnabled ? schedulerMessage(data) : isOn ? "Gạt tắt bất cứ lúc nào để dừng quét." : "Gạt bật để áp dụng cấu hình bên trái và chạy định kỳ.", "text-muted fs-8 d-block")
      );
      const swWrap = el("label", null, "form-check form-switch form-check-custom form-check-solid m-0 flex-shrink-0 cursor-pointer");
      const sw = el("input");
      sw.type = "checkbox";
      sw.className = "form-check-input";
      sw.checked = isOn;
      sw.disabled = busy || !isOn && !data.jobsEnabled;
      sw.setAttribute("aria-label", isOn ? "Tắt theo dõi tự động" : "Bật theo dõi tự động");
      sw.onchange = () => {
        void toggleFollow(sw.checked);
      };
      swWrap.append(sw);
      toggleRow.append(toggleMeta, swWrap);
      card.append(toggleRow);
      if (inlineMessage) {
        const errEl = el("p", inlineMessage, "topic-status text-danger mb-2");
        errEl.setAttribute("role", "alert");
        card.append(errEl);
      }
      if (f) {
        const p = JSON.parse(f.planJson);
        const dateLabel = CollectionSearchOptions.label(p.publishedWindow);
        const orderLabel = CollectionSearchOptions.priorityLabel(p.engagementPriority);
        card.append(
          el("p", p.query, "topic-follow-query fs-6 mt-2 mb-1"),
          el("p", [p.platforms.map((s) => names[s] || s).join(" · "), `mỗi ${p.intervalHours} giờ`, `Tối đa ${p.postsPerPlatform || 1} bài/nguồn`, dateLabel, orderLabel || (p.newestFirst ? "Ưu tiên bài mới nhất" : ""), p.includeAi ? "có AI tổng hợp" : "chỉ thu thập"].filter(Boolean).join(" · "), "hint my-1"),
          el("p", `Đã dùng ${data.rollingCredits} / ${p.creditsPer30Days} lượt (30 ngày). ${isOn ? "Chạy tiếp: " + date(f.nextRunUtc) : "Đang tắt."}`, "hint my-1")
        );
      }
      const footRow = el("div", null, "d-flex flex-wrap align-items-center justify-content-between gap-2 mt-2 pt-2 border-top");
      const emailWrap = el("label", null, "form-check form-switch form-check-custom form-check-solid form-check-sm m-0 d-inline-flex align-items-center gap-2 cursor-pointer");
      const emailSw = el("input");
      emailSw.type = "checkbox";
      emailSw.className = "form-check-input";
      emailSw.checked = Boolean(f?.emailEnabled && data.emailReady);
      emailSw.disabled = busy || !data.emailReady || !isOn;
      emailSw.setAttribute("aria-label", "Nhận email hằng ngày");
      emailSw.onchange = () => {
        if (isOn) void toggleFollow(true, emailSw.checked);
      };
      emailWrap.append(emailSw, el("span", "Nhận email hằng ngày (tùy chọn)", "fs-8 text-muted fw-semibold"));
      const rightActs = el("div", null, "d-flex align-items-center gap-2");
      const refreshBtn = btn(null, () => load(), "secondary bt-icon-action-btn");
      refreshBtn.setAttribute("aria-label", "Cập nhật thông báo");
      refreshBtn.title = "Cập nhật thông báo";
      refreshBtn.innerHTML = '<i class="ki-duotone ki-arrows-circle fs-4" aria-hidden="true"><span class="path1"></span><span class="path2"></span></i>';
      rightActs.append(refreshBtn);
      if (data.emailReady) footRow.append(emailWrap);
      footRow.append(rightActs);
      card.append(footRow);
      const history = el("article", null, "topic-card topic-follow-events bt-follow-compact-card mb-0");
      const histTop = el("div", null, "d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2");
      histTop.append(el("h3", `Thông báo & lịch chạy · ${data.unread || 0} chưa đọc`, "mb-0 fs-6"));
      const filters = el("div", null, "topic-actions topic-follow-filters py-0 border-0 m-0"), label = el("label", "Lọc lịch theo dõi"), select = el("select");
      select.className = "form-select form-select-sm form-select-solid";
      select.setAttribute("aria-label", "Lọc lịch theo dõi");
      for (const [value, text] of [["all", "Tất cả lượt"], ["changes", "Có thay đổi"], ["unread", "Chưa đọc"]]) select.append(new Option(text, value));
      select.value = view.filter;
      select.onchange = () => load({ before: null, filter: select.value, trail: [] });
      label.append(select);
      filters.append(label);
      if (view.before) filters.append(btn("Mới nhất", () => load({ before: null, filter: view.filter, trail: [] })), el("span", "Đang xem lượt cũ", "hint"));
      histTop.append(filters);
      history.append(histTop);
      const eventsScroll = el("div", null, "bt-follow-events-scroll");
      for (const c of data.cycles || []) {
        const row = el("article", null, "topic-follow-event" + (!c.readUtc && c.newPosts + c.changedPosts > 0 ? " unread" : ""));
        row.append(el("strong", `${labels[c.state] || c.state} · ${c.newPosts} bài lần đầu thấy · ${c.changedPosts} hội thoại thay đổi`), el("small", date(c.createdUtc)));
        if (c.sources?.length) {
          const sources = el("details", null, "mt-2");
          sources.append(el("summary", "Chi tiết theo nguồn"));
          for (const p of c.sources) {
            const detail = p.detail ? window.collectionSourceReason?.(p.detail) || p.detail : "";
            sources.append(el("small", [`${names[p.source] || p.source} · ${p.found} liên kết · ${p.collected} bài đã lưu`, detail].filter(Boolean).join(" · ")));
          }
          row.append(sources);
        }
        if (c.ai) row.append(el("small", c.ai.reused ? `AI · dùng lại kết quả đã lưu · 0 lượt gọi AI/embedding · lượt gốc ${date(c.ai.originalRunUtc)}` : `AI · ${c.ai.providerCalls} lượt gọi · ${c.ai.embeddingRequests} embedding · ${(c.ai.inputTokens + c.ai.outputTokens).toLocaleString("vi-VN")} token`, "topic-follow-ai"));
        const links = el("div", null, "topic-actions");
        for (const p of c.posts || []) links.append(btn((names[p.source] || p.source) + " · " + (p.title || "Mở hội thoại"), () => perform(() => openThread(p.id))));
        if (c.newPosts + c.changedPosts > 0 && !c.readUtc) links.append(btn("Đánh dấu đã đọc", async () => {
          if (busy) return;
          busy = true;
          const ticket = ++version, snapshot = view;
          loading = false;
          host.setAttribute("aria-busy", "false");
          try {
            await api(path + "/" + c.runId + "/read", "POST", {});
            if (alive() && ticket === version) await load(snapshot);
          } catch (e) {
            if (alive() && ticket === version) status.textContent = e.message;
          } finally {
            busy = false;
          }
        }));
        if (!c.completedUtc) links.append(btn("Xem tiến trình", () => window.openLiveResearchHistory?.(c.runId)));
        row.append(links);
        eventsScroll.append(row);
      }
      if (!data.cycles?.length) eventsScroll.append(el("p", view.before ? "Không còn lượt phù hợp ở trang này." : view.filter !== "all" ? "Không có lượt phù hợp bộ lọc." : "Chưa có lượt chạy nào.", "hint my-2"));
      history.append(eventsScroll);
      const pager = el("nav", null, "topic-actions topic-follow-pager pt-2 mt-2");
      pager.setAttribute("aria-label", "Phân trang lịch theo dõi");
      const newer = btn("Mới hơn", () => load({ before: view.trail.at(-1), filter: view.filter, trail: view.trail.slice(0, -1) })), older = btn("Cũ hơn", () => load({ before: data.nextBefore, filter: view.filter, trail: [...view.trail, view.before] }));
      newer.disabled = !view.trail.length;
      older.disabled = !data.nextBefore;
      pager.append(newer, el("span", `Trang ${view.trail.length + 1}`, "hint"), older);
      history.append(pager);
      host.replaceChildren(card, history);
    }
    load();
    const timer = setInterval(() => {
      if (!alive()) {
        clearInterval(timer);
        window.removeEventListener("brandtracker:topic-watch-saved", onWatchSaved);
        return;
      }
      if (!busy && !loading && !view.before && view.filter === "all" && !host.contains(document.activeElement) && !host.closest("#topic-panel-watch").hidden && !host.closest("[data-page]").hidden) load();
    }, 3e4);
  };
})();
