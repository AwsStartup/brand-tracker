(() => {
  const names = { facebook: "Facebook", threads: "Threads", tiktok: "TikTok", youtube: "YouTube", reddit: "Reddit" };
  const setups = { Disabled: "Chưa bật", ScriptMissing: "Thiếu công cụ", SessionMissing: "Chưa có kết nối", SessionPresentUnverified: "Có phiên kết nối", AnonymousUnverified: "Công khai", PublicSearchUnverified: "Công khai · có thể cần đăng nhập", ApiConfiguredUnverified: "Có API", GatewayConfiguredUnverified: "Có nguồn bổ sung" };
  const button = (label, action, cls = "secondary") => {
    const b = el("button", label, cls);
    b.type = "button";
    b.onclick = action;
    return b;
  }, num = (v) => Number(v).toLocaleString("vi-VN");
  window.renderTopicWatch = async (panel, topic) => {
    if (!topic) {
      panel.replaceChildren(el("p", "Tạo hoặc chọn chủ đề trước khi cài đặt lịch thu thập.", "topic-empty"));
      panel.dataset.watchKey = "";
      return;
    }
    const key = topic.id + ":" + topic.revision;
    if (panel.dataset.watchKey === key && panel.children.length) return;
    panel.dataset.watchKey = key;
    const shell = el("div", null, "topic-watch bt-watch-2col");
    const leftCol = el("div", null, "bt-watch-col-main");
    const rightCol = el("div", null, "bt-watch-col-side");
    const settingsCard = el("article", null, "topic-card bt-watch-settings-card");
    const cardTop = el("div", null, "d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2");
    const titleWrap = el("div");
    titleWrap.append(el("span", "CẤU HÌNH QUÉT TỰ ĐỘNG", "topic-kind"), el("h3", "Vấn đề, kênh quét & chu kỳ thu thập", "mb-0 mt-1"));
    if (window.openBrandTrackerIssueTemplatesModal) {
      cardTop.append(titleWrap, button("Chọn mẫu vấn đề", () => window.openBrandTrackerIssueTemplatesModal((q) => {
        const inp = settingsCard.querySelector('input[name="query"]');
        if (inp) {
          const prefix = topic.focus ? topic.focus + " " : "";
          inp.value = (prefix + q).trim();
          inp.dispatchEvent(new Event("input", { bubbles: true }));
          inp.focus();
        }
      }), "secondary bt-btn-xs"));
    } else {
      cardTop.append(titleWrap);
    }
    const status = el("p", null, "topic-status bt-watch-status-line");
    status.setAttribute("role", "status");
    const formHost = el("div", null, "bt-watch-form-host");
    const preview = el("div", null, "topic-watch-preview");
    settingsCard.append(cardTop, status, formHost);
    leftCol.append(settingsCard, preview);
    const follow = el("div", null, "topic-follow");
    rightCol.append(follow);
    shell.append(leftCol, rightCol);
    panel.replaceChildren(shell);
    window.mountTopicFollow?.(follow, topic);
    const active = () => panel.firstChild === shell && panel.dataset.watchKey === key;
    const path = "/api/account/research-topics/" + topic.id + "/watch-draft";
    status.textContent = "Đang tải cấu hình cài đặt…";
    try {
      let select2 = function(label2, options, value, name) {
        const l = el("label", label2), s = el("select");
        s.name = name;
        s.className = "form-select form-select-sm form-select-solid";
        for (const [v, t] of options) s.append(new Option(t, String(v)));
        s.value = String(value);
        l.append(s);
        grid.append(l);
        return s;
      };
      var select = select2;
      const data = await api(path);
      if (!active()) return;
      let revision = data.draft?.revision || 0;
      const plan = data.draft?.plan;
      status.textContent = data.draft?.scopeChanged ? "Phạm vi chủ đề vừa thay đổi. Kiểm tra lại từ khóa và nguồn rồi bấm Lưu cấu hình." : plan ? "Chỉnh từ khóa, nguồn hoặc chu kỳ rồi bấm Lưu cấu hình, hoặc gạt công tắc Bật/Tắt ở cột bên phải." : "Nhập từ khóa, chọn kênh quét và gạt công tắc Bật ở cột bên phải để bắt đầu.";
      const form = el("form", null, "topic-watch-form bt-watch-form-compact"), fields = el("fieldset"), grid = el("div", null, "topic-watch-grid bt-watch-grid-4");
      const label = el("label", "Từ khóa tìm trên nền tảng"), query = el("input");
      query.name = "query";
      query.className = "form-control form-control-sm form-control-solid";
      query.maxLength = 250;
      query.minLength = 2;
      query.required = true;
      query.placeholder = "Ví dụ: FPT Internet mất kết nối, lỗi CSKH";
      query.value = plan?.query || topic.focus || "";
      label.append(query);
      fields.append(label);
      const sources = el("fieldset", null, "topic-watch-sources bt-watch-sources-pills");
      sources.append(el("legend", "Kênh quét tự động"));
      const choices = [];
      for (const p of data.platforms || []) {
        const l = el("label", null, "topic-watch-source bt-watch-pill"), check = el("input"), text = el("span");
        check.type = "checkbox";
        check.value = p.id;
        check.checked = plan ? plan.platforms.includes(p.id) : p.enabled && (p.id === "youtube" || p.id === "facebook");
        check.setAttribute("aria-label", names[p.id] || p.id);
        l.title = setups[p.setup] || "Chưa xác minh";
        text.append(el("strong", names[p.id] || p.id), el("small", l.title));
        l.append(check, text);
        choices.push(check);
        sources.append(l);
      }
      const publicChannels = (data.platforms || []).filter((p) => p.setup === "PublicSearchUnverified").map((p) => names[p.id]).join(", ");
      if (publicChannels) {
        const hint = el("p", publicChannels + " sẽ thử tìm công khai. Khi nguồn yêu cầu đăng nhập, xem lý do trong lịch chạy.", "hint mb-0");
        hint.id = "topic-watch-public-sources";
        sources.setAttribute("aria-describedby", hint.id);
        fields.append(sources, hint);
      } else fields.append(sources);
      const interval = select2("Chu kỳ quét", [[1, "Mỗi giờ"], [6, "Mỗi 6 giờ"], [24, "Mỗi ngày (24h)"]], plan?.intervalHours || 24, "intervalHours");
      const posts = select2("Bài mỗi kênh / chu kỳ", CollectionSearchOptions.postChoices(), plan?.postsPerPlatform || 1, "postsPerPlatform");
      const budgetLabel = el("label", "Trần lượt / 30 ngày"), budget = el("input");
      budget.type = "number";
      budget.name = "credits";
      budget.className = "form-control form-control-sm form-control-solid";
      budget.min = "1";
      budget.max = "3000";
      budget.step = "1";
      budget.required = true;
      budget.value = String(plan?.creditsPer30Days || 30);
      budgetLabel.append(budget);
      grid.append(budgetLabel);
      const ai = select2("Sau khi có dữ liệu", [[0, "Chỉ thu thập"], [1, "Tự tổng hợp AI"]], plan?.includeAi ? 1 : 0, "includeAi");
      const searchOptions = CollectionSearchOptions.create("topic-watch", plan);
      fields.append(searchOptions.host, grid);
      const reload = button(null, () => {
        panel.dataset.watchKey = "";
        window.renderTopicWatch(panel, topic);
      }, "secondary bt-btn-xs bt-icon-action-btn");
      reload.setAttribute("aria-label", "Làm mới cấu hình");
      reload.title = "Làm mới cấu hình";
      reload.innerHTML = '<i class="ki-duotone ki-arrows-circle fs-4" aria-hidden="true"><span class="path1"></span><span class="path2"></span></i>';
      const actions = el("div", null, "topic-actions bt-watch-actions-bar"), save = button("Lưu cấu hình", () => submit(true), "btn btn-sm btn-primary fw-bold topic-primary"), run = button("Xem dự toán", () => submit(false));
      actions.append(save, run, reload);
      form.append(fields, actions);
      formHost.replaceChildren(form);
      form.onsubmit = (e) => {
        e.preventDefault();
        submit(true);
      };
      form.oninput = () => preview.replaceChildren();
      async function submit(persist, silent = false) {
        if (!form.reportValidity()) return null;
        const platforms = choices.filter((c) => c.checked).map((c) => c.value);
        if (!platforms.length) {
          status.textContent = "Chọn ít nhất một nền tảng.";
          return null;
        }
        const input = { topicRevision: topic.revision, revision, plan: { query: query.value, platforms, intervalHours: Number(interval.value), postsPerPlatform: Number(posts.value), creditsPer30Days: Number(budget.value), includeAi: ai.value === "1", ...searchOptions.values() } };
        fields.disabled = true;
        run.disabled = save.disabled = reload.disabled = true;
        status.textContent = persist ? "Đang lưu cấu hình…" : "Đang tính phạm vi và ngân sách…";
        try {
          const result = await api(path + (persist ? "" : "/preview"), persist ? "PUT" : "POST", input);
          if (!active()) return null;
          if (persist) {
            revision = result.revision;
            status.textContent = "Đã lưu cấu hình quét tự động.";
            if (!silent) {
              window.dispatchEvent(new CustomEvent("brandtracker:topic-watch-saved", { detail: { topicId: topic.id, draftRevision: result.revision, topicRevision: topic.revision } }));
            }
            return result;
          } else {
            preview.replaceChildren();
            const kpis = el("div", null, "topic-kpis bt-watch-preview-kpis");
            for (const [label2, value, tone] of [["Chu kỳ / 30 ngày", result.scheduledCycles30Days, "blue"], ["Chu kỳ trong ngân sách", result.budgetedCycles30Days, "violet"], ["Trần lượt dự toán", result.creditCeiling30Days, "amber"], ["Giới hạn bài có thể tải", result.maxPosts30Days, "teal"]]) {
              const c = el("article", null, "topic-kpi " + tone);
              c.append(el("span", label2), el("strong", num(value)));
              kpis.append(c);
            }
            preview.append(kpis);
            const card = el("article", null, "topic-card");
            card.append(el("h3", "Phạm vi và giới hạn"), el("p", `${result.creditsPerCycle} lượt / chu kỳ · tài khoản còn ${num(result.currentCreditsRemaining)} lượt ở kỳ hiện tại.`), el("p", "Kỳ hiện tại kết thúc: " + new Date(result.currentPeriodEndsUtc.endsWith("Z") ? result.currentPeriodEndsUtc : result.currentPeriodEndsUtc + "Z").toLocaleString("vi-VN"), "hint"));
            for (const warning of result.warnings || []) card.append(el("p", warning, "hint"));
            preview.append(card);
            status.textContent = "Dự toán phạm vi theo cài đặt hiện tại.";
            return result;
          }
        } catch (e) {
          if (active()) status.textContent = e.message;
          if (silent) throw e;
          return null;
        } finally {
          if (active()) {
            fields.disabled = false;
            run.disabled = save.disabled = reload.disabled = false;
          }
        }
      }
      panel.__saveWatchConfig = () => submit(true, true);
    } catch (e) {
      if (active()) {
        status.textContent = e.message;
        formHost.replaceChildren(button("Thử tải lại", () => {
          panel.dataset.watchKey = "";
          window.renderTopicWatch(panel, topic);
        }));
      }
    }
  };
})();
