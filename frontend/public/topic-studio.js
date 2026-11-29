(() => {
  const root = document.querySelector('[data-page="research"]');
  root.classList.add("monitor-workspace");
  root.dataset.state = "empty";
  root.setAttribute("aria-busy", "false");
  let topics = [], selected = null, entries = [], answer = null, tab = "overview", epoch = 0, loaded = false, chart = null, chartPromise = null, lastAnswer = null, overviewReqGen = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)"), fmt = (n) => Number(n || 0).toLocaleString("vi-VN");
  const date = (v) => v ? new Date(v.endsWith("Z") ? v : v + "Z").toLocaleString("vi-VN") : "—";
  const button = (text, action, cls = "secondary") => {
    const b = el("button", text, cls);
    b.type = "button";
    b.onclick = action;
    return b;
  };
  const iconButton = (iconName, paths, label, action, cls = "secondary bt-btn-xs bt-icon-action-btn") => {
    const b = el("button", null, cls);
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.title = label;
    let inner = "";
    for (let p = 1; p <= paths; p++) inner += `<span class="path${p}"></span>`;
    b.innerHTML = `<i class="ki-duotone ki-${iconName} fs-4" aria-hidden="true">${inner}</i>`;
    b.onclick = action;
    return b;
  };
  const ISSUE_TEMPLATES = [
    { id: "quality-bug", badge: "Chất lượng & Kỹ thuật", title: "Lỗi sản phẩm / gián đoạn dịch vụ", issue: "lỗi kỹ thuật, gián đoạn dịch vụ, chất lượng kém", question: "Khách hàng đang gặp lỗi kỹ thuật, gián đoạn hay chất lượng sản phẩm/dịch vụ chưa ổn ở điểm nào?", intervalHours: 6 },
    { id: "support-warranty", badge: "CSKH & Hậu mãi", title: "Phản hồi chậm, bảo hành & thái độ phục vụ", issue: "chăm sóc khách hàng chậm, khiếu nại bảo hành, thái độ phục vụ", question: "Khách hàng phàn nàn gì về tốc độ hỗ trợ CSKH, quy trình bảo hành và thái độ nhân viên?", intervalHours: 6 },
    { id: "pricing-billing", badge: "Giá cước & Thanh toán", title: "Tăng giá, phí ẩn & sự cố thanh toán", issue: "tăng giá, cước phí cao, lỗi thanh toán hoàn tiền", question: "Người dùng phản ánh vấn đề gì về mức giá, phí phát sinh, thanh toán hoặc hoàn tiền?", intervalHours: 24 },
    { id: "delivery-ops", badge: "Giao nhận & Điểm bán", title: "Giao hàng trễ, sai đơn & chờ đợi lâu", issue: "giao hàng chậm, thất lạc sai đơn, hết hàng chờ lâu", question: "Khách hàng gặp bức xúc gì trong khâu giao nhận, đóng gói hoặc trải nghiệm tại điểm bán?", intervalHours: 6 },
    { id: "reputation-crisis", badge: "Uy tín & Truyền thông", title: "Khiếu nại gay gắt, tin đồn & khủng hoảng", issue: "phốt khiếu nại, bức xúc tẩy chay, tranh cãi uy tín", question: "Có tin đồn, bài bóc phốt hoặc làn sóng bức xúc nào đang ảnh hưởng đến uy tín thương hiệu?", intervalHours: 1 },
    { id: "competitor-switch", badge: "So sánh & Rời bỏ", title: "Ý định đổi sang đối thủ & đề xuất cải tiến", issue: "chuyển sang hãng khác, so sánh chất lượng, góp ý cải thiện", question: "Vì sao khách hàng cân nhắc rời bỏ sang đối thủ và họ kỳ vọng thương hiệu cải thiện điều gì?", intervalHours: 24 }
  ];
  const SOURCE_META = {
    youtube: { label: "YouTube", abbr: "YT", cls: "is-yt" },
    facebook: { label: "Facebook", abbr: "FB", cls: "is-fb" },
    tiktok: { label: "TikTok", abbr: "TT", cls: "is-tt" },
    threads: { label: "Threads", abbr: "TH", cls: "is-th" },
    reddit: { label: "Reddit", abbr: "RD", cls: "is-rd" },
    "reddit-archive": { label: "Reddit Archive", abbr: "RA", cls: "is-rd" },
    hackernews: { label: "Hacker News", abbr: "HN", cls: "is-default" },
    fixture: { label: "Mô phỏng", abbr: "FX", cls: "is-default" }
  };
  let cachedBrands = [], activeBrand = null, activeIdentity = null, identityReqGen = 0;
  const autoBasicNotice = el("div", null, "bt-basic-advanced-notice");
  autoBasicNotice.id = "bt-auto-basic-notice";
  autoBasicNotice.hidden = true;
  const autoBasicCopy = el("div", null, "min-w-0");
  autoBasicCopy.append(
    el("strong", "Lịch theo dõi định kỳ tự động thuộc chế độ Nâng cao", "d-block fs-6 fw-bold mb-1"),
    el("span", "Ở chế độ Cơ bản, bạn có thể dùng Thu thập thủ công nhanh hoặc bật chế độ Nâng cao để lập lịch quét định kỳ theo chu kỳ.", "text-muted fs-7 d-block")
  );
  const autoBasicActions = el("div", null, "d-flex flex-wrap align-items-center gap-2");
  autoBasicActions.append(button("Thu thập thủ công ngay →", () => window.showPage?.("collect"), "btn btn-sm btn-primary fw-bold"));
  const autoBasicSwitchBtn = button("Mở chế độ Nâng cao", () => window.BrandTrackerMode?.set?.("advanced"), "secondary bt-compact-btn");
  autoBasicActions.append(autoBasicSwitchBtn);
  autoBasicNotice.append(autoBasicCopy, autoBasicActions);
  const autoHero = el("section", null, "card card-flush bt-auto-studio-card mb-4");
  autoHero.id = "bt-auto-studio";
  autoHero.dataset.btFeature = "collect.scheduledWatchAndBatch";
  autoHero.setAttribute("aria-label", "Tạo chủ đề thu thập tự động theo thương hiệu");
  const kiSym = (name, paths = 2, tone = "primary", size = "symbol-35px") => {
    const wrap = el("span", null, `symbol ${size} flex-shrink-0`);
    wrap.setAttribute("aria-hidden", "true");
    let spans = "";
    for (let i = 1; i <= paths; i++) spans += `<span class="path${i}"></span>`;
    wrap.innerHTML = `<span class="symbol-label bg-light-${tone} text-${tone}"><i class="ki-duotone ki-${name} fs-3 text-${tone}">${spans}</i></span>`;
    return wrap;
  };
  const autoHeroBody = el("div", null, "card-body py-3 px-4");
  const autoTopRow = el("div", null, "d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2");
  const autoTitleWrap = el("div", null, "d-flex flex-wrap align-items-center gap-2");
  autoTitleWrap.append(kiSym("timer", 3, "primary", "symbol-35px"), el("h2", "Lịch tự động", "fs-5 fw-bolder mb-0"));
  const autoTopActions = el("div", null, "d-flex flex-wrap align-items-center gap-2");
  const inspectBrandKwBtn = button("Từ khóa thương hiệu", () => activeBrand ? openBrandIdentityModal(activeBrand) : window.showPage?.("brands"), "secondary bt-btn-xs");
  inspectBrandKwBtn.id = "bt-open-brand-kw-modal";
  const manageBrandsBtn = button("Thương hiệu →", () => window.showPage?.("brands"), "secondary bt-btn-xs");
  autoTopActions.append(inspectBrandKwBtn, manageBrandsBtn);
  autoTopRow.append(autoTitleWrap, autoTopActions);
  const quickForm = el("form", null, "bt-auto- streamlined-form");
  quickForm.id = "bt-auto-quick-form";
  const quickGrid = el("div", null, "bt-auto-creator-grid");
  const brandFieldWrap = el("div", null, "bt-auto-field");
  const brandLabelRow = el("div", null, "d-flex align-items-center justify-content-between gap-1");
  brandLabelRow.append(el("label", "Thương hiệu", "bt-auto-field-label"), el("span", "Đang tải…", "fs-8 text-success fw-bold"));
  const brandReadyBadge = brandLabelRow.lastChild;
  const brandSelect = el("select");
  brandSelect.id = "bt-auto-brand-select";
  brandSelect.className = "form-select form-select-sm form-select-solid";
  brandSelect.setAttribute("aria-label", "Chọn thương hiệu đã thiết lập");
  const fallbackBrandInput = el("input");
  fallbackBrandInput.id = "bt-auto-focus";
  fallbackBrandInput.className = "form-control form-control-sm form-control-solid";
  fallbackBrandInput.placeholder = "Nhập tên thương hiệu…";
  fallbackBrandInput.maxLength = 120;
  fallbackBrandInput.hidden = true;
  brandFieldWrap.append(brandLabelRow, brandSelect, fallbackBrandInput);
  const issueFieldWrap = el("div", null, "bt-auto-field bt-auto-field-wide");
  const issueLabelRow = el("div", null, "d-flex align-items-center justify-content-between gap-2");
  const issueLbl = el("label", "Vấn đề", "bt-auto-field-label");
  issueLbl.htmlFor = "bt-auto-issue";
  issueLabelRow.append(issueLbl);
  const issueInputGroup = el("div", null, "d-flex align-items-center gap-2");
  const qIssue = el("input");
  qIssue.id = "bt-auto-issue";
  qIssue.className = "form-control form-control-sm form-control-solid flex-grow-1";
  qIssue.required = true;
  qIssue.minLength = 2;
  qIssue.maxLength = 200;
  qIssue.placeholder = "Ví dụ: lỗi mạng, giao chậm, CSKH…";
  qIssue.value = ISSUE_TEMPLATES[0].issue;
  const pickIssueBtn = button("Mẫu sẵn", () => openIssueTemplatesModal((tpl) => applyIssueTemplate(tpl)), "secondary bt-btn-xs flex-shrink-0");
  pickIssueBtn.id = "bt-open-issue-modal";
  issueInputGroup.append(qIssue, pickIssueBtn);
  issueFieldWrap.append(issueLabelRow, issueInputGroup);
  const intervalFieldWrap = el("label", null, "bt-auto-field");
  intervalFieldWrap.append(el("span", "Chu kỳ", "bt-auto-field-label"));
  const qInterval = el("select");
  qInterval.id = "bt-auto-interval";
  qInterval.className = "form-select form-select-sm form-select-solid";
  for (const [v, t] of [[6, "Mỗi 6 giờ"], [24, "Mỗi ngày (24h)"], [1, "Mỗi giờ"]]) qInterval.append(new Option(t, String(v)));
  intervalFieldWrap.append(qInterval);
  const submitWrap = el("div", null, "bt-auto-field bt-auto-submit-col");
  submitWrap.append(el("span", " ", "bt-auto-field-label bt-hide-mobile"));
  const quickSubmit = el("button", "+ Tạo lịch", "btn btn-sm btn-primary fw-bold bt-auto-submit-btn w-100");
  quickSubmit.id = "bt-auto-apply-btn";
  quickSubmit.type = "submit";
  submitWrap.append(quickSubmit);
  const quickSearchOptions = CollectionSearchOptions.create("topic-quick");
  const postsField = el("label", null, "bt-auto-field");
  const quickPosts = el("select");
  quickPosts.id = "bt-auto-post-limit";
  quickPosts.className = "form-select form-select-sm form-select-solid";
  for (const [value, text] of CollectionSearchOptions.postChoices()) quickPosts.append(new Option(text, String(value)));
  postsField.append(el("span", "Số bài tải / nguồn", "bt-auto-field-label"), quickPosts);
  quickGrid.append(brandFieldWrap, issueFieldWrap, intervalFieldWrap, quickSearchOptions.host, postsField, submitWrap);
  const quickStatus = el("p", null, "bt-auto-status mb-0");
  quickStatus.id = "bt-auto-status";
  quickStatus.setAttribute("role", "status");
  quickForm.append(quickGrid, quickStatus);
  autoHeroBody.append(autoTopRow, quickForm);
  autoHero.append(autoHeroBody);
  let selectedIssueMeta = { title: ISSUE_TEMPLATES[0].title, question: ISSUE_TEMPLATES[0].question };
  function applyIssueTemplate(tpl) {
    qIssue.value = tpl.issue;
    if (tpl.intervalHours) qInterval.value = String(tpl.intervalHours);
    selectedIssueMeta = { title: tpl.title, question: tpl.question };
    const bName = currentBrandName();
    quickStatus.textContent = `Đã chọn loại vấn đề “${tpl.title}”${bName ? ` cho thương hiệu ${bName}` : ""}. Bấm “+ Tạo lịch tự động” để lưu.`;
  }
  function currentBrandName() {
    if (!fallbackBrandInput.hidden) return fallbackBrandInput.value.trim();
    return activeBrand?.name || cachedBrands.find((b) => b.id === brandSelect.value)?.name || "";
  }
  const shell = el("div", null, "topic-shell"), rail = el("aside", null, "topic-rail card card-flush"), railHead = el("div", null, "topic-rail-head");
  const railTitleGroup = el("div", null, "d-flex align-items-center gap-2 mb-2");
  railTitleGroup.append(kiSym("folder", 2, "info", "symbol-30px"), el("h2", "Chủ đề thu thập", "mb-0"));
  const railBtns = el("div", null, "d-flex flex-wrap align-items-center gap-2");
  railBtns.append(button("+ Tạo chủ đề", () => edit(), "btn btn-sm btn-primary fw-bold"), iconButton("arrows-circle", 2, "Cập nhật chủ đề", load));
  railHead.append(railTitleGroup, railBtns);
  const searchLabel = el("label", "Tìm chủ đề", "topic-search");
  const topicSearch = el("input");
  topicSearch.type = "search";
  topicSearch.className = "form-control form-control-sm form-control-solid";
  topicSearch.placeholder = "Lọc theo thương hiệu, vấn đề…";
  topicSearch.maxLength = 500;
  searchLabel.append(topicSearch);
  const listCount = el("p", null, "topic-list-count");
  listCount.setAttribute("role", "status");
  const list = el("div", null, "topic-list");
  list.setAttribute("aria-label", "Chủ đề nghiên cứu");
  rail.append(railHead, searchLabel, listCount, list);
  topicSearch.addEventListener("input", () => renderList());
  const main = el("div", null, "topic-main");
  const projectCard = el("div", null, "card card-flush bt-topic-project-navbar mb-3");
  const projectBody = el("div", null, "card-body pt-3 pb-0 px-4");
  const toolbar = el("div", null, "topic-toolbar"), title = el("div", null, "topic-title"), actions = el("div", null, "topic-actions");
  toolbar.append(title, actions);
  const notice = el("p", null, "topic-status my-2");
  notice.setAttribute("role", "status");
  const resultBar = el("div", null, "topic-result-bar");
  const resultLabel = el("label", "Kết quả đang xem"), resultPicker = el("select");
  resultPicker.id = "topic-result-picker";
  resultPicker.className = "form-select form-select-sm form-select-solid";
  resultPicker.setAttribute("aria-label", "Kết quả đang xem");
  resultLabel.append(resultPicker);
  const resultState = el("span", null, "topic-result-state badge badge-light-primary");
  resultBar.append(resultLabel, resultState);
  resultBar.hidden = true;
  resultPicker.addEventListener("change", () => {
    if (resultPicker.value) readAnswer(resultPicker.value);
  });
  const loadingHost = el("div", null, "topic-loading");
  const retry = button("Thử tải lại", () => retryWork?.(), "secondary topic-retry");
  retry.hidden = true;
  const tabs = el("div", null, "topic-tabs nav-line-tabs nav-line-tabs-2x");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Góc nhìn nghiên cứu");
  const panels = {};
  for (const [id, label] of [["overview", "Tổng quan"], ["findings", "Phát hiện"], ["evidence", "Bằng chứng"], ["history", "Lịch sử"], ["compare", "So sánh"], ["watch", "Cài đặt"]]) {
    const b = button(label, () => switchTab(id), "bt-topic-tab-btn" + (id === "watch" ? " bt-topic-tab-watch" : ""));
    b.id = "topic-tab-" + id;
    b.dataset.tab = id;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", "topic-panel-" + id);
    tabs.append(b);
    const panel = el("section", null, "topic-panel");
    panel.id = "topic-panel-" + id;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", b.id);
    panel.tabIndex = 0;
    panels[id] = panel;
  }
  tabs.onkeydown = (e) => {
    const items = [...tabs.children].filter((x) => !x.hidden), i = items.indexOf(document.activeElement);
    if (i < 0) return;
    let next;
    if (e.key === "ArrowRight") next = (i + 1) % items.length;
    if (e.key === "ArrowLeft") next = (i + items.length - 1) % items.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = items.length - 1;
    if (next !== void 0) {
      e.preventDefault();
      items[next].focus();
      switchTab(items[next].dataset.tab);
    }
  };
  projectBody.append(toolbar, resultBar, notice, retry, loadingHost, tabs);
  projectCard.append(projectBody);
  main.append(projectCard, ...Object.values(panels));
  shell.append(rail, main);
  root.append(autoBasicNotice, autoHero, shell);
  function syncScheduledFeatureVisibility() {
    const features = window.BrandTrackerFeatures;
    const loaded2 = Boolean(features?.isLoaded?.());
    const allowed = !loaded2 || features.isVisible("collect.scheduledWatchAndBatch");
    autoHero.hidden = !allowed;
    autoBasicNotice.hidden = allowed;
    autoBasicSwitchBtn.hidden = Boolean(loaded2 && features.getModePolicy()?.allowUserModeSwitch === false);
    const watchTabBtn = document.getElementById("topic-tab-watch");
    if (watchTabBtn) watchTabBtn.hidden = !allowed;
    if (!allowed && tab === "watch") switchTab("overview");
  }
  window.addEventListener("brandtracker:feature-catalog-changed", syncScheduledFeatureVisibility);
  window.addEventListener("brandtracker:mode-change", syncScheduledFeatureVisibility);
  syncScheduledFeatureVisibility();
  const dialog = el("dialog", null, "topic-dialog monitor-dialog");
  document.body.append(dialog);
  let returnFocus, dialogVersion = 0;
  function close() {
    dialog.close();
  }
  function modal(heading) {
    ++dialogVersion;
    returnFocus = document.activeElement;
    dialog.replaceChildren();
    const top = el("div", null, "topic-dialog-head"), h = el("h2", heading);
    h.id = "topic-dialog-title";
    dialog.setAttribute("aria-labelledby", h.id);
    top.append(h, button("Đóng", close));
    dialog.append(top);
    dialog.showModal();
    return dialog;
  }
  dialog.addEventListener("close", () => {
    if (!dialog.open && document.activeElement === document.body && returnFocus?.isConnected && returnFocus.getClientRects().length) returnFocus.focus();
  });
  document.addEventListener("close", (ev) => {
    if (ev.target?.id === "brand-identity-dialog" && !root.hidden && activeBrand?.id) {
      void selectBrand(activeBrand);
    }
  }, true);
  function extractIdentityKeywords(brand, identity) {
    const def = identity?.definition || {};
    const canonical = (def.canonicalName || brand?.name || "").trim();
    const aliases = Array.isArray(def.aliases) ? def.aliases : [];
    const approvedAliases = aliases.filter((a) => a?.value?.trim() && a.status === "Approved").map((a) => a.value.trim());
    const ctx = Array.isArray(def.contextTerms) ? def.contextTerms.map((x) => String(x || "").trim()).filter(Boolean) : [];
    return {
      canonical: canonical || brand?.name || "",
      reviewStatus: def.reviewStatus || "Draft",
      revision: identity?.revision || 0,
      aliases,
      approvedAliases,
      contextTerms: ctx,
      exclusions: Array.isArray(def.exclusions) ? def.exclusions : [],
      domains: Array.isArray(def.domains) ? def.domains : []
    };
  }
  async function selectBrand(brand) {
    if (!brand) return;
    activeBrand = brand;
    brandSelect.value = brand.id;
    fallbackBrandInput.value = brand.name;
    const reqId = ++identityReqGen;
    brandReadyBadge.textContent = "Đang đồng bộ keyword…";
    let identity = null;
    try {
      identity = await api("/api/crm/brands/" + brand.id + "/identity");
    } catch {
    }
    if (reqId !== identityReqGen) return;
    activeIdentity = identity;
    const info = extractIdentityKeywords(brand, identity);
    const kwCount = 1 + info.aliases.length + info.contextTerms.length;
    brandReadyBadge.textContent = info.revision > 0 ? `Đã nạp ${kwCount} keyword nhận diện` : "Dùng tên thương hiệu gốc";
    if (info.contextTerms.length && (!qIssue.value || ISSUE_TEMPLATES.some((t) => t.issue === qIssue.value))) {
      qIssue.value = info.contextTerms.slice(0, 3).join(", ");
    }
  }
  brandSelect.addEventListener("change", () => {
    const b = cachedBrands.find((x) => x.id === brandSelect.value);
    if (b) void selectBrand(b);
  });
  function openIssueTemplatesModal(onPick) {
    const bName = currentBrandName();
    const box = modal(`Chọn loại vấn đề cần thu thập${bName ? ` · ${bName}` : ""}`);
    const intro = el("p", "Chọn nhanh nhóm vấn đề bạn muốn hệ thống quét định kỳ. Hệ thống sẽ tự động ghép với bộ keyword nhận diện của thương hiệu đã chọn:", "hint mb-3");
    const grid = el("div", null, "bt-auto-presets-grid");
    for (const tpl of ISSUE_TEMPLATES) {
      const card = el("button", null, "bt-auto-preset-card");
      card.type = "button";
      card.dataset.issueId = tpl.id;
      card.append(
        el("span", tpl.badge, "bt-auto-preset-badge"),
        el("strong", tpl.title, "bt-auto-preset-title"),
        el("span", `Từ khóa vấn đề: ${tpl.issue} · Quét mỗi ${tpl.intervalHours}h`, "bt-auto-preset-meta")
      );
      card.onclick = () => {
        close();
        if (onPick) onPick(tpl);
        qIssue.focus();
      };
      grid.append(card);
    }
    box.append(intro, grid);
  }
  window.openBrandTrackerIssueTemplatesModal = (cb) => openIssueTemplatesModal((tpl) => cb(tpl.issue));
  function openBrandIdentityModal(brand) {
    const box = modal(`Bộ từ khóa nhận diện · ${brand.name}`);
    const info = extractIdentityKeywords(brand, activeIdentity);
    const wrap = el("div", null, "d-grid gap-3");
    const statusLine = el("div", null, "d-flex flex-wrap align-items-center justify-content-between gap-2 p-3 rounded border");
    statusLine.append(
      el("strong", `Tên chuẩn: ${info.canonical}`, "fs-6"),
      button("Chỉnh sửa ở Nhận diện thương hiệu", () => {
        close();
        if (window.BrandTrackerIdentity?.open) window.BrandTrackerIdentity.open({ id: brand.id, name: brand.name });
        else window.showPage?.("brands");
      }, "btn btn-sm btn-primary fw-bold")
    );
    const metaGrid = el("div", null, "bt-modal-kw-grid");
    const mkGroup = (heading, items, pickable = false) => {
      const sec = el("div", null, "p-3 rounded border");
      sec.append(el("div", heading, "fs-8 fw-bold text-uppercase text-muted mb-2"));
      if (!items.length) {
        sec.append(el("span", "Chưa thiết lập", "text-muted fs-7"));
        return sec;
      }
      const chips = el("div", null, "d-flex flex-wrap gap-2");
      for (const item of items) {
        const txt = typeof item === "string" ? item : item.value;
        const val = typeof item === "string" ? item : item.value;
        if (pickable) {
          chips.append(button(txt, () => {
            qIssue.value = val;
            close();
            qIssue.focus();
          }, "bt-auto-kw-pill"));
        } else {
          chips.append(el("span", txt, "badge badge-light fw-semibold"));
        }
      }
      sec.append(chips);
      return sec;
    };
    metaGrid.append(
      mkGroup("Bí danh / Sản phẩm / Kênh đã khai báo", info.aliases, false),
      mkGroup("Từ khóa vấn đề / ngữ cảnh (bấm để chọn)", info.contextTerms, true),
      mkGroup("Từ khóa loại trừ (tự động lọc nhiễu)", info.exclusions, false),
      mkGroup("Tên miền chính thức", info.domains, false)
    );
    wrap.append(statusLine, metaGrid);
    box.append(wrap);
  }
  function openTopicMoreModal() {
    if (!selected) return;
    const box = modal("Chi tiết chủ đề & công cụ mở rộng");
    const info = el("dl", null, "topic-context mb-4");
    for (const [label, value] of [["Tên chủ đề", selected.name], ["Thương hiệu theo dõi", selected.focus || "Cần bổ sung"], ["Câu hỏi / vấn đề trọng tâm", selected.question || "—"]]) {
      const fact = el("div");
      fact.append(el("dt", label), el("dd", value));
      info.append(fact);
    }
    const actWrap = el("div", null, "d-flex flex-wrap gap-2");
    actWrap.append(
      button("Sửa thông tin chủ đề", () => {
        close();
        edit(selected);
      }, "btn btn-sm btn-primary fw-bold"),
      button("Thêm kết quả phân tích đã lưu", () => {
        close();
        chooseAnswer();
      }, "secondary"),
      button("Chuyển sang Phân tích phản hồi →", () => {
        close();
        prepare();
      }, "secondary")
    );
    box.append(info, actWrap);
  }
  function jumpToConversations(queryText, postId = null) {
    const q = String(queryText || "").trim();
    const qEl = $("query"), srcEl = $("source");
    if (qEl) qEl.value = q;
    if (srcEl) srcEl.value = "";
    if (typeof page !== "undefined") page = 1;
    showPage("conversations");
    if (typeof search === "function") {
      perform(async () => {
        await search();
        if (postId) {
          const cards = [...document.querySelectorAll("#results .conversation-card")];
          const targetCard = cards.find((c) => c.dataset.postId === postId) || cards[0];
          if (targetCard) {
            targetCard.scrollIntoView?.({ behavior: "smooth", block: "center" });
          }
        }
      });
    }
  }
  let operation = null, retryWork = null, currentActor = actor(), wasActive = false, lastTopicLoadAt = 0;
  function actor() {
    return window.businessSession?.user?.id || null;
  }
  function current(ticket, owner) {
    return ticket === epoch && !root.hidden && owner === actor();
  }
  function beginLoading(text) {
    operation?.dispose();
    notice.hidden = false;
    notice.textContent = text;
    notice.dataset.tone = "info";
    retry.hidden = true;
    retryWork = null;
    root.dataset.state = "loading";
    root.setAttribute("aria-busy", "true");
    for (const control of actions.querySelectorAll("button")) control.disabled = true;
    resultPicker.disabled = true;
    operation = window.BrandTrackerMotion?.begin(loadingHost, { title: text, description: "Đọc dữ liệu đã lưu của tài khoản.", kind: "monitor" }) || null;
    return operation;
  }
  function endLoading(session) {
    session?.dispose();
    if (operation !== session) return;
    operation = null;
    root.setAttribute("aria-busy", "false");
    if (root.dataset.state !== "error") {
      root.dataset.state = selected ? "ready" : "empty";
      notice.hidden = !answer;
    }
    for (const control of actions.querySelectorAll("button")) control.disabled = false;
    resultPicker.disabled = false;
  }
  function error(e, work = null) {
    notice.hidden = false;
    notice.textContent = e.message || String(e);
    notice.dataset.tone = "error";
    root.dataset.state = "error";
    retryWork = work || null;
    retry.hidden = !work;
  }
  function clearPrivateView() {
    ++epoch;
    ++identityReqGen;
    ++overviewReqGen;
    operation?.dispose();
    operation = null;
    dispose();
    if (dialog.open) dialog.close();
    topics = [];
    selected = null;
    entries = [];
    answer = null;
    lastAnswer = null;
    loaded = false;
    cachedBrands = [];
    activeBrand = null;
    activeIdentity = null;
    topicSearch.value = "";
    panels.watch.replaceChildren();
    panels.watch.dataset.watchKey = "";
    brandSelect.replaceChildren();
    root.setAttribute("aria-busy", "false");
    root.dataset.state = "empty";
    retry.hidden = true;
    retryWork = null;
    renderList();
    render();
  }
  function syncPage() {
    if (window.businessSession === void 0 && document.querySelector('script[src*="business.js"]')) return;
    const owner = actor(), changedOwner = owner !== currentActor;
    if (changedOwner) {
      currentActor = owner;
      clearPrivateView();
    }
    if (root.hidden) {
      if (wasActive) {
        ++epoch;
        operation?.dispose();
        operation = null;
        dispose();
        root.setAttribute("aria-busy", "false");
        if (dialog.open) dialog.close();
      }
      wasActive = false;
      return;
    }
    if (window.businessSession?.enabled && !owner) return;
    if (!wasActive || changedOwner) {
      wasActive = true;
      if (!loaded || changedOwner || Date.now() - lastTopicLoadAt >= 1200) {
        lastTopicLoadAt = Date.now();
        load();
      }
    }
  }
  window.addEventListener("brandtracker:page", syncPage);
  window.addEventListener("brandtracker:session-ready", syncPage);
  function dispose() {
    chart?.dispose();
    chart = null;
  }
  function switchTab(id) {
    tab = id;
    for (const b of tabs.children) {
      const on = b.dataset.tab === id;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    }
    for (const [key, p] of Object.entries(panels)) p.hidden = key !== id;
    if (id === "overview") draw();
    else dispose();
    if (id === "watch") window.renderTopicWatch?.(panels.watch, selected);
  }
  function renderList() {
    const normalize = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
    const query = normalize(topicSearch.value.trim());
    const visible = topics.filter((topic) => normalize([topic.name, topic.focus, topic.question].join(" ")).includes(query));
    list.replaceChildren();
    listCount.textContent = query ? `${visible.length} / ${topics.length} chủ đề` : `${topics.length} chủ đề`;
    for (const topic of visible) {
      const choice = button("", () => open(topic.id), "topic-choice");
      choice.setAttribute("aria-pressed", String(topic.id === selected?.id));
      choice.append(el("span", topic.mode === "feedback" ? topic.focus || topic.name : "CHỦ ĐỀ CŨ", "topic-kind"), el("strong", topic.name), el("small", topic.question ? topic.question.slice(0, 55) + (topic.question.length > 55 ? "…" : "") : `${topic.savedAnswers} kết quả`));
      list.append(choice);
    }
    if (!visible.length) list.append(el("p", query ? "Không tìm thấy chủ đề phù hợp." : "Chọn thương hiệu & vấn đề ở thanh trên để tạo lịch thu thập đầu tiên.", "hint"));
  }
  async function loadBrandsForQuickStart() {
    if (!window.businessSession?.user) {
      brandSelect.hidden = true;
      fallbackBrandInput.hidden = false;
      brandReadyBadge.textContent = "Nhập thủ công";
      return;
    }
    try {
      const brands = await api("/api/crm/brands");
      cachedBrands = Array.isArray(brands) ? brands : [];
      brandSelect.replaceChildren();
      if (!cachedBrands.length) {
        brandSelect.hidden = true;
        fallbackBrandInput.hidden = false;
        brandReadyBadge.textContent = "Chưa có thương hiệu";
        return;
      }
      brandSelect.hidden = false;
      fallbackBrandInput.hidden = true;
      for (const b of cachedBrands) {
        brandSelect.append(new Option(b.name, b.id));
      }
      const preferred = window.__btPrefillBrand && cachedBrands.find((x) => x.id === window.__btPrefillBrand.id || x.name === window.__btPrefillBrand.name) || activeBrand && cachedBrands.find((x) => x.id === activeBrand.id) || cachedBrands[0];
      if (preferred) await selectBrand(preferred);
    } catch {
      brandSelect.hidden = true;
      fallbackBrandInput.hidden = false;
      brandReadyBadge.textContent = "";
    }
  }
  quickForm.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!quickForm.reportValidity() || quickSubmit.disabled) return;
    const bName = currentBrandName();
    if (!bName) {
      quickStatus.textContent = "Vui lòng chọn hoặc tạo thương hiệu trước ở mục Thương hiệu.";
      return;
    }
    const issueVal = qIssue.value.trim();
    const info = extractIdentityKeywords(activeBrand || { name: bName }, activeIdentity);
    const brandKeyword = info.canonical || bName;
    const combinedQuery = issueVal.toLowerCase().includes(brandKeyword.toLowerCase()) ? issueVal : `${brandKeyword} ${issueVal}`.slice(0, 250);
    const shortIssue = issueVal.split(",")[0].trim().slice(0, 55);
    const topicName = `${brandKeyword} · ${shortIssue}`.slice(0, 120);
    const topicQuestion = selectedIssueMeta?.question ? `${brandKeyword}: ${selectedIssueMeta.question}` : `Khách hàng đang phản ánh gì về vấn đề “${issueVal}” của ${brandKeyword}?`;
    quickSubmit.disabled = true;
    quickStatus.textContent = "Đang tạo chủ đề & thiết lập lịch thu thập tự động…";
    try {
      const norm = (v) => String(v || "").trim().toLowerCase();
      const existing = topics.find((t) => norm(t.name) === norm(topicName));
      const id = existing?.id || crypto.randomUUID();
      const savedTopic = await api("/api/account/research-topics/" + id, "PUT", {
        name: topicName,
        question: topicQuestion.slice(0, 500),
        focus: brandKeyword.slice(0, 120),
        mode: "feedback",
        revision: existing?.revision || 0
      });
      let draftRevision = 0;
      try {
        const curDraft = await api("/api/account/research-topics/" + savedTopic.id + "/watch-draft");
        draftRevision = curDraft?.draft?.revision || 0;
      } catch {
      }
      const savedDraft = await api("/api/account/research-topics/" + savedTopic.id + "/watch-draft", "PUT", {
        topicRevision: savedTopic.revision || 1,
        revision: draftRevision,
        plan: {
          query: combinedQuery,
          platforms: ["youtube", "facebook", "tiktok"],
          intervalHours: Number(qInterval.value) || 6,
          postsPerPlatform: Number(quickPosts.value) || 1,
          creditsPer30Days: 30,
          includeAi: false,
          ...quickSearchOptions.values()
        }
      });
      let activated = false, activationMessage = "";
      try {
        const curFollow = await api("/api/account/research-topics/" + savedTopic.id + "/follow");
        if (curFollow?.jobsEnabled) {
          await api("/api/account/research-topics/" + savedTopic.id + "/follow", "PUT", {
            enabled: true,
            emailEnabled: Boolean(curFollow?.follow?.emailEnabled && curFollow?.emailReady),
            topicRevision: savedTopic.revision || 1,
            draftRevision: savedDraft?.revision || 1,
            revision: curFollow?.follow?.revision || 0
          });
          activated = true;
        } else activationMessage = curFollow?.scheduler?.message || "Chưa thể chạy lịch thu thập.";
      } catch (e) {
        activationMessage = e?.message || "Chưa bật được lịch thu thập.";
      }
      topics = topics.filter((t) => t.id !== savedTopic.id);
      topics.unshift(savedTopic);
      await open(savedTopic.id);
      panels.watch.dataset.watchKey = "";
      switchTab("watch");
      quickStatus.textContent = activated ? `Đã tạo và bật lịch “${savedTopic.name}”. Bạn có thể gạt nút Bật/Tắt hoặc chỉnh nguồn bên dưới.` : `Đã lưu chủ đề “${savedTopic.name}”. ${activationMessage}`;
    } catch (e) {
      quickStatus.textContent = e.message || "Chưa tạo được lịch thu thập tự động.";
    } finally {
      quickSubmit.disabled = false;
    }
  };
  window.addEventListener("brandtracker:prefill-watch", (e) => {
    const b = e.detail || window.__btPrefillBrand;
    if (!b?.name) return;
    const matched = cachedBrands.find((x) => x.id === b.id || x.name === b.name);
    if (matched) {
      void selectBrand(matched);
    } else {
      fallbackBrandInput.hidden = false;
      brandSelect.hidden = true;
      fallbackBrandInput.value = b.name;
    }
    qIssue.focus();
  });
  async function mountLiveOverviewAnalytics(host, topic) {
    if (!topic || !window.businessSession?.user) return;
    const gen = ++overviewReqGen, owner = actor();
    const dash = el("div", null, "bt-topic-ovw-dashboard");
    if (window.BrandTrackerSkeleton) window.BrandTrackerSkeleton.mount(dash, window.BrandTrackerSkeleton.topicMonitor());
    else dash.innerHTML = '<div class="text-muted fs-7 py-3">Đang tổng hợp số liệu thu thập & lịch chạy sắp tới…</div>';
    host.append(dash);
    try {
      const followPath = "/api/account/research-topics/" + topic.id + "/follow";
      const followRes = await api(followPath).catch(() => null);
      if (gen !== overviewReqGen || owner !== actor() || !dash.isConnected) return;
      let plan = null;
      try {
        if (followRes?.follow?.planJson) plan = JSON.parse(followRes.follow.planJson);
      } catch {
      }
      const searchKey = (topic.focus || plan?.query || topic.name || "").trim();
      const searchParams = new URLSearchParams({ q: searchKey, page: "1", pageSize: "8", groupThreads: "true", sort: "newest" });
      const searchRes = await api("/api/search?" + searchParams).catch(() => ({ items: [], total: 0 }));
      if (gen !== overviewReqGen || owner !== actor() || !dash.isConnected) return;
      const items = Array.isArray(searchRes?.items) ? searchRes.items : [];
      const totalPosts = Number(searchRes?.total ?? items.length) || 0;
      const sampleComments = items.reduce((acc, it) => acc + (Number(it.commentCount) || 0), 0);
      const cycles = Array.isArray(followRes?.cycles) ? followRes.cycles : [];
      const newDetected = cycles.reduce((acc, c) => acc + (Number(c.newPosts) || 0) + (Number(c.changedPosts) || 0), 0);
      const f = followRes?.follow;
      dash.replaceChildren();
      window.BrandTrackerSkeleton?.reveal(dash);
      const kpiRow = el("div", null, "bt-topic-ovw-kpis mb-4");
      const mkStat = (label, val, sub, tone, iconName, paths = 2) => {
        const c = el("div", null, "bt-ovw-stat-card");
        const top = el("div", null, "d-flex align-items-center justify-content-between gap-2 mb-1");
        top.append(el("span", label, "fs-8 fw-bold text-muted text-uppercase"), kiSym(iconName, paths, tone, "symbol-30px"));
        c.append(top, el("strong", val, "fs-3 fw-bolder d-block lh-1 my-1"), el("span", sub, "fs-8 text-muted d-block text-truncate"));
        return c;
      };
      kpiRow.append(
        mkStat("Bài đã thu thập", fmt(totalPosts), sampleComments ? `${fmt(sampleComments)} bình luận trong mẫu gần nhất` : "Khớp theo thương hiệu / chủ đề", "primary", "message-text-2", 3),
        mkStat("Trạng thái lịch", f?.enabled ? "Đang chạy" : f ? "Tạm dừng" : "Chưa bật", plan ? `Quét mỗi ${plan.intervalHours} giờ` : "Thiết lập ở tab Cài đặt", f?.enabled ? "success" : "warning", "shield-tick", 2),
        mkStat("Lịch chạy sắp tới", f?.enabled && f.nextRunUtc ? date(f.nextRunUtc) : "Chưa xếp lịch", plan?.platforms?.length ? plan.platforms.map((s) => SOURCE_META[s]?.label || s).join(" · ") : "Bật lịch ở tab Cài đặt", "info", "calendar-8", 6),
        mkStat("Biến động ghi nhận", `${fmt(newDetected)} cập nhật`, `${fmt(followRes?.unread || 0)} thông báo chưa đọc · ${cycles.length} chu kỳ`, "primary", "notification-bing", 3)
      );
      dash.append(kpiRow);
      const grid = el("div", null, "bt-topic-ovw-grid");
      const postsCard = el("article", null, "card card-flush bt-ovw-panel");
      const postsHead = el("div", null, "card-header py-3 px-4 d-flex flex-wrap align-items-center justify-content-between gap-2");
      const postsTitle = el("div", null, "d-flex align-items-center gap-2");
      const postsTextCol = el("div");
      postsTextCol.append(el("h3", "Bài viết & phản hồi đã thu thập", "fs-5 fw-bolder mb-0"), el("span", "Bấm vào bài viết để xem chi tiết tại trang Phản hồi", "text-muted fs-8 d-block"));
      postsTitle.append(kiSym("messages", 5, "primary", "symbol-35px"), postsTextCol);
      const viewAllConvBtn = button("Xem tất cả ở Phản hồi →", () => jumpToConversations(searchKey), "secondary bt-btn-xs");
      viewAllConvBtn.id = "bt-ovw-open-conversations";
      postsHead.append(postsTitle, viewAllConvBtn);
      const postsBody = el("div", null, "card-body py-3 px-4");
      if (!items.length) {
        const emptyBox = el("div", null, "text-center py-6");
        const emptyArt = el("div", null, "mb-3");
        emptyArt.setAttribute("aria-hidden", "true");
        emptyArt.innerHTML = '<img src="/assets/media/svg/illustrations/easy/3.svg" class="h-90px theme-light-show" alt="" /><img src="/assets/media/svg/illustrations/easy/3-dark.svg" class="h-90px theme-dark-show" alt="" />';
        emptyBox.append(
          emptyArt,
          el("strong", "Chưa có bài viết nào được thu thập cho chủ đề này", "d-block fs-6 mb-1"),
          el("p", "Bật lịch thu thập tự động ở tab Cài đặt hoặc chạy 1 lượt thu thập thủ công để nạp dữ liệu ban đầu.", "text-muted fs-7 mb-3")
        );
        const eBtns = el("div", null, "d-flex flex-wrap justify-content-center gap-2");
        eBtns.append(
          button("Mở tab Cài đặt lịch", () => switchTab("watch"), "btn btn-sm btn-primary fw-bold"),
          button("Thu thập thủ công ngay →", () => window.BrandTrackerGoldenFlow?.collectManual({ name: topic.focus || topic.name }), "secondary bt-btn-xs")
        );
        emptyBox.append(eBtns);
        postsBody.append(emptyBox);
      } else {
        const listWrap = el("div", null, "d-flex flex-column gap-2");
        for (const item of items.slice(0, 6)) {
          const pid = item.postId || item.id;
          const sm = SOURCE_META[item.source] || { label: String(item.source || "Nguồn").toUpperCase(), abbr: "MXH", cls: "is-default" };
          const row = el("div", null, "bt-ovw-post-row");
          const badge = el("span", sm.abbr, `bt-ovw-src-badge ${sm.cls}`);
          badge.title = sm.label;
          const infoCol = el("div", null, "min-w-0 flex-grow-1");
          const titleBtn = el("button", item.title || "Bài viết chưa có tiêu đề", "bt-ovw-post-title");
          titleBtn.type = "button";
          titleBtn.onclick = () => {
            if (pid && typeof openThread === "function") {
              returnPage = "conversations";
              perform(() => openThread(pid));
            } else jumpToConversations(item.title || searchKey, pid);
          };
          const subLine = el("div", null, "text-muted fs-8 d-flex flex-wrap gap-2 mt-1");
          subLine.append(
            el("span", sm.label, "fw-semibold"),
            el("span", item.community ? `· ${item.community}` : ""),
            el("span", `· ${fmt(item.commentCount || 0)} bình luận`),
            el("span", item.retrievedUtc || item.createdUtc ? `· ${date(item.retrievedUtc || item.createdUtc)}` : "")
          );
          infoCol.append(titleBtn, subLine);
          const goBtn = button("Chi tiết →", () => jumpToConversations(item.title || searchKey, pid), "secondary bt-btn-xs flex-shrink-0");
          row.append(badge, infoCol, goBtn);
          listWrap.append(row);
        }
        postsBody.append(listWrap);
      }
      postsCard.append(postsHead, postsBody);
      const sideCol = el("div", null, "d-grid gap-3 align-content-start");
      const schedCard = el("article", null, "card card-flush bt-ovw-panel");
      const schedBody = el("div", null, "card-body p-4");
      const schedHead = el("div", null, "d-flex align-items-center justify-content-between gap-2 mb-3");
      const schedTitleWrap = el("div", null, "d-flex align-items-center gap-2");
      schedTitleWrap.append(kiSym("time", 2, "warning", "symbol-30px"), el("h3", "Lịch chạy sắp tới", "fs-6 fw-bolder mb-0"));
      schedHead.append(
        schedTitleWrap,
        el("span", f?.enabled ? "Đang bật" : "Chưa bật", `badge ${f?.enabled ? "badge-light-success" : "badge-light-warning"} fw-bold`)
      );
      schedBody.append(schedHead);
      if (f && plan) {
        const quotaPct = plan.creditsPer30Days > 0 ? Math.min(100, Math.round(Number(followRes.rollingCredits || 0) / plan.creditsPer30Days * 100)) : 0;
        schedBody.append(
          el("div", `Từ khóa quét: “${plan.query}”`, "fs-7 fw-bold mb-1"),
          el("div", f.enabled ? `Lần quét tiếp theo: ${date(f.nextRunUtc)}` : "Lịch đang tạm dừng — không phát sinh lượt quét mới.", "text-muted fs-8 mb-2"),
          el("div", `Ngân sách 30 ngày: ${followRes.rollingCredits || 0} / ${plan.creditsPer30Days} lượt (${quotaPct}%)`, "fs-8 fw-semibold mb-1")
        );
        const bar = el("div", null, "bt-ovw-meter mb-3"), fill = el("span");
        fill.style.width = quotaPct + "%";
        bar.append(fill);
        schedBody.append(bar);
      } else {
        schedBody.append(el("p", "Chủ đề này chưa bật lịch chạy định kỳ. Mở tab Cài đặt để gạt nút Bật.", "text-muted fs-8 mb-3"));
      }
      schedBody.append(button(f?.enabled ? "Điều chỉnh cài đặt lịch →" : "Thiết lập & bật lịch ngay →", () => switchTab("watch"), "btn btn-sm btn-primary fw-bold w-100"));
      schedCard.append(schedBody);
      const distCard = el("article", null, "card card-flush bt-ovw-panel");
      const distBody = el("div", null, "card-body p-4");
      distBody.append(el("h3", "Tỷ trọng nguồn & Lượt chạy gần đây", "fs-6 fw-bolder mb-3"));
      const counts = /* @__PURE__ */ new Map();
      for (const it of items) {
        const k = it.source || "other";
        counts.set(k, (counts.get(k) || 0) + 1);
      }
      if (counts.size) {
        const barsWrap = el("div", null, "d-grid gap-2 mb-3");
        for (const [src, cnt] of counts.entries()) {
          const pct = Math.round(cnt / items.length * 100);
          const sm = SOURCE_META[src] || { label: src.toUpperCase() };
          const r = el("div");
          const top = el("div", null, "d-flex justify-content-between fs-8 fw-semibold mb-1");
          top.append(el("span", sm.label), el("span", `${cnt} bài (${pct}%)`));
          const meter = el("div", null, "bt-ovw-meter"), fill = el("span");
          fill.style.width = pct + "%";
          meter.append(fill);
          r.append(top, meter);
          barsWrap.append(r);
        }
        distBody.append(barsWrap);
      }
      if (cycles.length) {
        const cycWrap = el("div", null, "border-top pt-2 d-grid gap-1");
        for (const c of cycles.slice(0, 3)) {
          cycWrap.append(el("div", `${date(c.createdUtc)} · +${c.newPosts} bài mới · ${c.changedPosts} thay đổi`, "fs-8 text-muted"));
        }
        distBody.append(cycWrap);
      } else if (!counts.size) {
        distBody.append(el("p", "Số liệu phân bổ kênh và lịch sử các chu kỳ quét sẽ hiển thị tại đây ngay khi có dữ liệu.", "text-muted fs-8 mb-0"));
      }
      distCard.append(distBody);
      sideCol.append(schedCard, distCard);
      grid.append(postsCard, sideCol);
      dash.append(grid);
    } catch {
      if (dash.isConnected) dash.replaceChildren();
    }
  }
  async function load() {
    const ticket = ++epoch, owner = actor(), session = beginLoading("Đang tải chủ đề…");
    void loadBrandsForQuickStart();
    try {
      const data = await api("/api/account/research-topics");
      if (!current(ticket, owner)) return;
      topics = data;
      loaded = true;
      renderList();
      if (topics.length) await open(selected?.id && topics.some((topic) => topic.id === selected.id) ? selected.id : topics[0].id);
      else {
        selected = null;
        answer = null;
        entries = [];
        render();
      }
    } catch (e) {
      if (current(ticket, owner)) {
        loaded = false;
        error(e, load);
      }
    } finally {
      endLoading(session);
    }
  }
  async function open(id) {
    const ticket = ++epoch, owner = actor();
    selected = topics.find((topic) => topic.id === id) || null;
    answer = null;
    entries = [];
    dispose();
    panels.watch.replaceChildren();
    panels.watch.dataset.watchKey = "";
    renderList();
    render();
    const session = beginLoading("Đang mở chủ đề…");
    try {
      const data = await api("/api/account/research-topics/" + id);
      if (!current(ticket, owner)) return;
      selected = data.topic;
      entries = data.entries;
      renderList();
      render();
      const latest = entries.find((entry) => entry.canOpen);
      if (latest) await readAnswer(latest.id, ticket);
    } catch (e) {
      if (current(ticket, owner)) error(e, () => open(id));
    } finally {
      endLoading(session);
    }
  }
  async function readAnswer(id, ticket = ++epoch) {
    const owner = actor();
    answer = null;
    dispose();
    render();
    resultPicker.value = id;
    const session = beginLoading("Đang kiểm tra bằng chứng của kết quả đã lưu…");
    try {
      const data = await api("/api/research/answers/" + id);
      if (!current(ticket, owner)) return;
      answer = data;
      render();
    } catch (e) {
      if (current(ticket, owner)) {
        answer = null;
        render();
        error(Error(e.message + " Chọn kết quả khác trong Lịch sử hoặc chuẩn bị câu hỏi mới."), () => readAnswer(id));
      }
    } finally {
      endLoading(session);
    }
  }
  function prepare() {
    if (!selected) return;
    if (selected.mode !== "feedback" || !selected.focus?.trim()) {
      edit(selected);
      return;
    }
    showPage("explore");
    $("research-focus").value = selected.focus;
    $("discovery-query").value = selected.question;
    for (const id of ["discovery-source", "discovery-from", "discovery-to"]) if ($(id)) $(id).value = "";
    $("discovery-query").focus();
    $("discovery-status").textContent = "Câu hỏi từ chủ đề “" + selected.name + "”. Kiểm tra phạm vi rồi bấm Khám phá để chạy.";
  }
  function render() {
    dispose();
    const hasSavedReports = entries.length > 0;
    title.replaceChildren(
      el("span", selected ? selected.focus ? `THƯƠNG HIỆU · ${selected.focus}` : "CHỦ ĐỀ THƯƠNG HIỆU" : "BẮT ĐẦU THEO DÕI", "topic-kind"),
      el("h2", selected?.name || "Chưa có chủ đề nào")
    );
    const readable = entries.filter((entry) => entry.canOpen);
    resultBar.hidden = readable.length === 0;
    resultPicker.replaceChildren(new Option("Chọn kết quả đã lưu", ""));
    for (const entry of readable) resultPicker.append(new Option(date(entry.createdUtc) + " · " + entry.question, entry.id));
    resultPicker.value = answer?.id || "";
    resultState.textContent = answer ? { complete: "Đã có kết quả", limited: "Phạm vi giới hạn", insufficient: "Thiếu bằng chứng" }[answer.status] || "Kết quả đã lưu" : "Chưa chọn kết quả";
    resultState.dataset.state = answer?.status || "empty";
    notice.dataset.tone = "info";
    retry.hidden = true;
    actions.replaceChildren();
    if (selected) {
      actions.append(
        button("Cài thu gom tự động", () => switchTab("watch"), "btn btn-sm btn-primary fw-bold"),
        iconButton("pencil", 2, "Sửa chủ đề", () => edit(selected)),
        iconButton("plus", 2, "Thêm kết quả", chooseAnswer),
        iconButton("trash", 5, "Xóa chủ đề", () => removeTopic(selected), "secondary bt-btn-xs bt-icon-action-btn text-danger")
      );
      if (hasSavedReports) {
        actions.append(button("Nghiên cứu tiếp", prepare, "topic-primary"));
      }
    }
    for (const b of tabs.children) {
      const tid = b.dataset.tab;
      if (tid === "findings" || tid === "evidence" || tid === "history") {
        b.hidden = !hasSavedReports;
      }
    }
    if (!hasSavedReports && ["findings", "evidence", "history"].includes(tab)) tab = "overview";
    notice.textContent = answer ? `Kết quả ngày ${date(answer.asOfUtc)} · Xem lại không gọi AI · Số liệu thuộc kết quả đang chọn, không phải toàn bộ chủ đề.` : "";
    notice.hidden = !answer && root.dataset.state !== "error" && root.dataset.state !== "loading";
    Object.entries(panels).forEach(([key, p]) => {
      if (key !== "watch") p.replaceChildren();
    });
    if (answer) {
      renderAnswer();
    } else if (selected && window.businessSession?.user) {
      void mountLiveOverviewAnalytics(panels.overview, selected);
    } else {
      const compactCard = el("div", null, "topic-empty bt-topic-compact-cta");
      compactCard.append(
        el("h3", selected ? `Tổng quan chủ đề “${selected.name}”` : "Chưa có chủ đề thu thập tự động nào"),
        el("p", selected ? "Mở tab Cài đặt để cấu hình từ khóa & bật lịch chạy tự động, hoặc thêm kết quả từ lịch sử." : "Chọn thương hiệu ở thanh trên, nhập vấn đề cần theo dõi rồi bấm “+ Tạo lịch tự động”.")
      );
      const ctaRow = el("div", null, "d-flex flex-wrap justify-content-center gap-2 mt-3");
      if (selected) {
        ctaRow.append(button("Mở tab Cài đặt", () => switchTab("watch"), "btn btn-primary fw-bold"), button("Thêm kết quả đã lưu", chooseAnswer, "secondary"));
      } else {
        ctaRow.append(button("Chọn loại vấn đề mẫu", () => openIssueTemplatesModal((tpl) => applyIssueTemplate(tpl)), "btn btn-primary fw-bold"), button("Tạo chủ đề thủ công", () => edit(), "secondary"));
      }
      compactCard.append(ctaRow);
      panels.overview.append(compactCard);
    }
    if (!answer) {
      for (const key of ["findings", "evidence"]) panels[key].append(el("p", "Chọn một kết quả còn hiệu lực để xem nội dung.", "topic-empty"));
    }
    window.renderTopicComparison?.(panels.compare, entries, selected);
    const history = panels.history;
    history.append(el("p", "Chọn một kết quả đã lưu để xem chi tiết.", "hint"));
    for (const entry of entries) {
      const row = el("article", null, "topic-history-row"), body = el("div");
      body.append(el("h3", entry.question), el("small", `${date(entry.createdUtc)} · ${entry.state === "Complete" ? "Đã lưu" : entry.state}`));
      const b = button(answer?.id === entry.id ? "Đang xem" : "Mở dashboard", () => readAnswer(entry.id));
      b.disabled = !entry.canOpen;
      row.append(body, b);
      history.append(row);
    }
    if (!entries.length) history.append(el("p", "Chưa có kết quả trong chủ đề.", "topic-empty"));
    switchTab(tab);
  }
  function renderAnswer() {
    const c = answer.coverage, findings = answer.findings || [], citations = findings.flatMap((f) => [...f.evidence || [], ...f.counterEvidence || []]), unique = new Set(citations.map((x) => x.contentId));
    const kpis = el("div", null, "topic-kpis");
    for (const [label, value, tone] of [["Phát hiện", findings.length, "violet"], ["Nội dung dẫn chứng", unique.size, "blue"], ["Bài được chọn", c.selectedPosts, "teal"], ["Bình luận được đọc", c.sampledComments, "amber"]]) {
      const card = el("div", null, "topic-kpi " + tone);
      card.append(el("span", label), el("strong", fmt(value)));
      kpis.append(card);
    }
    panels.overview.append(kpis);
    const summary = el("article", null, "topic-summary");
    summary.append(el("span", "GÓC NHÌN TỔNG QUAN", "topic-kind"), el("h3", answer.overview));
    panels.overview.append(summary);
    const grid = el("div", null, "topic-chart-grid"), dist = el("article", null, "topic-card"), coverage = el("article", null, "topic-card");
    dist.append(el("h3", "Nguồn của bằng chứng"));
    const chartNode = el("div", null, "topic-source-chart");
    chartNode.id = "topic-source-chart";
    chartNode.setAttribute("aria-label", "Phân bố nội dung được trích dẫn theo nguồn");
    dist.append(chartNode);
    const sources = /* @__PURE__ */ new Map();
    for (const item of citations) {
      if (!sources.has(item.source)) sources.set(item.source, /* @__PURE__ */ new Set());
      sources.get(item.source).add(item.contentId);
    }
    const data = [...sources].map(([name, ids]) => ({ name, value: ids.size }));
    chartNode.dataset.values = JSON.stringify(data);
    const legend = el("div", null, "topic-source-legend");
    data.forEach((r, i) => {
      const item = el("div");
      item.style.setProperty("--swatch", ["#7662e8", "#2889da", "#16a89b", "#d9922d", "#dd6589"][i % 5]);
      item.append(el("span", r.name), el("strong", fmt(r.value)));
      legend.append(item);
    });
    dist.append(legend);
    coverage.append(el("h3", "Độ phủ kết quả"));
    for (const [label, n, d] of [["Bài được khảo sát", c.catalogPosts, c.availablePosts], ["Bình luận được đọc", c.sampledComments, c.availableComments]]) {
      const row = el("div", null, "topic-coverage");
      row.append(el("span", label), el("strong", `${fmt(n)} / ${fmt(d)}`));
      const meter = el("div", null, "topic-meter"), fill = el("span");
      fill.style.width = (d > 0 ? Math.min(100, 100 * n / d) : 0) + "%";
      meter.append(fill);
      coverage.append(row, meter);
    }
    coverage.append(el("p", "Mẫu hội thoại đã thu thập; không đại diện toàn thị trường. Chưa đo cảm xúc hoặc bot nếu không có nhãn đã kiểm chứng.", "hint"));
    grid.append(dist, coverage);
    panels.overview.append(grid);
    const gaps = el("article", null, "topic-card");
    gaps.append(el("h3", "Hướng cần đào sâu"));
    for (const g of answer.dataGaps || []) gaps.append(el("p", g));
    if (!answer.dataGaps?.length) gaps.append(el("p", "Chưa có hướng bổ sung được ghi trong kết quả này.", "hint"));
    panels.overview.append(gaps);
    if (answer.topicSynthesis?.answerIds?.length) {
      const basis = el("article", null, "topic-card");
      basis.append(el("h3", "Kết quả nguồn của bản tổng hợp"), el("p", "Mở từng kết quả để đối chiếu. Hệ thống kiểm tra lại hiệu lực bằng chứng khi đọc.", "hint"));
      const sourceActions = el("div", null, "topic-actions");
      answer.topicSynthesis.answerIds.forEach((id, i) => sourceActions.append(button("Kết quả nguồn " + (i + 1), () => readAnswer(id))));
      if (entries.some((e) => e.id === answer.id)) {
        const download = button("Xuất bộ đánh giá", () => exportEvaluation(download));
        download.title = "Tải JSON gồm kết quả và ngữ cảnh nguồn để đánh giá; không gọi AI.";
        sourceActions.append(download);
      }
      basis.append(sourceActions);
      panels.overview.append(basis);
    }
    findings.forEach((f, i) => {
      const card = el("article", null, "topic-finding");
      card.append(el("span", String(i + 1).padStart(2, "0"), "topic-index"), el("h3", f.title));
      for (const [label, text, tone] of [["Quan sát", f.observation, "blue"], ["Suy luận", f.inference, "violet"], ["Giải pháp đề xuất", f.hypothesis, "amber"], ["Kiểm chứng tiếp", f.validationStep, "teal"]]) if (text) {
        const p = el("div", null, "topic-claim " + tone);
        p.append(el("span", label), el("p", text));
        card.append(p);
      }
      card.append(button(`Xem ${(f.evidence || []).length} dẫn chứng · ${(f.counterEvidence || []).length} phản chứng`, () => inspect(f)));
      panels.findings.append(card);
      for (const [items, counter] of [[f.evidence || [], false], [f.counterEvidence || [], true]]) for (const cite of items) {
        const row = citation(cite, counter);
        row.prepend(el("h3", f.title));
        panels.evidence.append(row);
      }
    });
    if (!findings.length) {
      panels.findings.append(el("p", "Kết quả chưa có phát hiện đủ căn cứ.", "topic-empty"));
      panels.evidence.append(el("p", "Chưa có trích dẫn trong kết quả này.", "topic-empty"));
    }
  }
  function citation(c, counter) {
    const row = el("article", null, "topic-citation" + (counter ? " counter" : ""));
    row.append(el("span", counter ? "GÓC NHÌN TRÁI CHIỀU" : "BẰNG CHỨNG", "topic-kind"), el("blockquote", c.quote), el("small", `${c.source} · ${c.publishedUtc ? date(c.publishedUtc) : "Chưa có ngày đăng"}`), button("Mở hội thoại", () => {
      if (dialog.open) close();
      perform(() => openThread(c.postId, c.contentId));
    }));
    return row;
  }
  function inspect(f) {
    const box = modal(f.title);
    const nav = el("div", null, "topic-actions"), body = el("div");
    function select(counter) {
      body.replaceChildren();
      nav.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(Boolean(i) === counter)));
      for (const c of (counter ? f.counterEvidence : f.evidence) || []) body.append(citation(c, counter));
      if (!body.children.length) body.append(el("p", "Không có trích dẫn thuộc nhóm này."));
    }
    nav.append(button("Bằng chứng", () => select(false)), button("Trái chiều", () => select(true)));
    box.append(nav, body);
    select(false);
  }
  function edit(topic) {
    const box = modal(topic ? "Chỉnh sửa chủ đề" : "Tạo chủ đề nghiên cứu");
    const version = dialogVersion, owner = actor(), form = el("form", null, "topic-form"), fields = {};
    const active = () => dialog.open && version === dialogVersion && owner === actor() && !root.hidden;
    if (!topic && cachedBrands.length) {
      const helper = el("div", null, "p-3 rounded border bg-light d-grid gap-2");
      helper.append(el("span", "Chọn nhanh từ Thương hiệu đã thiết lập:", "fs-8 fw-bold text-uppercase text-muted"));
      const chips = el("div", null, "d-flex flex-wrap gap-2");
      for (const b of cachedBrands.slice(0, 8)) {
        chips.append(button(b.name, () => {
          fields.focus.value = b.name;
          if (!fields.name.value) fields.name.value = "Theo dõi " + b.name;
          if (!fields.question.value) fields.question.value = `Khách hàng đang gặp vấn đề hoặc phản ánh gì về ${b.name}?`;
        }, "bt-auto-kw-pill"));
      }
      helper.append(chips);
      form.append(helper);
    }
    for (const [key, label2, max] of [["name", "Tên chủ đề", 120], ["question", "Câu hỏi trọng tâm", 500], ["focus", "Thương hiệu / doanh nghiệp / cá nhân có thương hiệu", 120]]) {
      const labelNode = el("label", label2), input = el(key === "question" ? "textarea" : "input");
      input.name = key;
      input.maxLength = max;
      input.required = true;
      input.value = topic?.[key] || (key === "focus" && !topic ? currentBrandName() : "");
      labelNode.append(input);
      form.append(labelNode);
      fields[key] = input;
    }
    const label = el("label", "Mục tiêu"), mode = el("select");
    mode.setAttribute("aria-label", "Mục tiêu");
    mode.append(new Option("Theo dõi vấn đề thương hiệu", "feedback"));
    mode.value = "feedback";
    label.append(mode);
    form.append(label);
    const status = el("p");
    status.setAttribute("role", "status");
    const submit = el("button", "Lưu chủ đề", "topic-primary");
    submit.type = "submit";
    form.append(status, submit);
    box.append(form);
    const id = topic?.id || crypto.randomUUID();
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      try {
        const saved = await api("/api/account/research-topics/" + id, "PUT", { name: fields.name.value, question: fields.question.value, focus: fields.focus.value, mode: mode.value, revision: topic?.revision || 0 });
        if (!active()) return;
        close();
        topics = topics.filter((item) => item.id !== id);
        topics.unshift(saved);
        await open(id);
      } catch (error2) {
        if (active()) status.textContent = error2.message;
      } finally {
        submit.disabled = false;
      }
    };
  }
  async function removeTopic(topic) {
    if (!topic?.id) return;
    if (!window.confirm(`Xóa chủ đề “${topic.name}” và dừng mọi lịch theo dõi của chủ đề này?`)) return;
    try {
      await api("/api/account/research-topics/" + topic.id, "DELETE");
      topics = topics.filter((item) => item.id !== topic.id);
      if (selected?.id === topic.id) {
        selected = null;
        answer = null;
        entries = [];
        panels.watch.replaceChildren();
        panels.watch.dataset.watchKey = "";
      }
      renderList();
      if (topics.length) await open(topics[0].id);
      else render();
      quickStatus.textContent = `Đã xóa chủ đề “${topic.name}”.`;
    } catch (e) {
      error(e);
    }
  }
  async function chooseAnswer() {
    if (!selected) return;
    const topicId = selected.id, box = modal("Thêm kết quả vào chủ đề"), version = dialogVersion, owner = actor();
    const body = el("div"), status = el("p", null, "hint"), more = button("Xem thêm", () => page2(next));
    const active = () => dialog.open && version === dialogVersion && owner === actor() && !root.hidden;
    status.setAttribute("role", "status");
    box.append(el("p", "Chọn kết quả từ lịch sử của bạn. Thêm và xem lại không gọi AI.", "hint"), status, body, more);
    let next = 0, loading = false;
    async function page2(offset) {
      if (loading || offset === null) return;
      loading = true;
      more.disabled = true;
      try {
        const data = await api("/api/research/history?kind=answers&offset=" + offset);
        if (!active()) return;
        for (const item of data.items) {
          const row = el("div", null, "topic-history-row");
          const add = iconButton("plus", 2, "Thêm", async () => {
            if (add.disabled || !active()) return;
            add.disabled = true;
            try {
              await api("/api/account/research-topics/" + topicId + "/answers", "POST", { runId: item.id });
              if (!active()) return;
              close();
              await load();
              if (owner === actor() && !root.hidden) await open(topicId);
            } catch (error2) {
              if (active()) {
                status.textContent = error2.message;
                add.disabled = false;
              }
            }
          }, "secondary bt-btn-xs bt-icon-action-btn bt-icon-action-btn--xs");
          add.disabled = !item.canOpen;
          row.append(el("span", item.question), add);
          body.append(row);
        }
        next = data.nextOffset;
        more.hidden = next === null;
        status.textContent = data.total ? `${data.total} lượt trong lịch sử` : "Chưa có kết quả. Hãy nghiên cứu một câu hỏi trước.";
      } catch (error2) {
        if (active()) status.textContent = error2.message;
      } finally {
        loading = false;
        more.disabled = false;
      }
    }
    await page2(0);
  }
  async function draw() {
    dispose();
    if (tab !== "overview" || root.hidden || !answer) return;
    const node = $("topic-source-chart");
    if (!node) return;
    const values = JSON.parse(node.dataset.values || "[]");
    if (!values.length) {
      node.textContent = "Chưa có bằng chứng được trích dẫn.";
      return;
    }
    const ticket = epoch;
    try {
      if (!window.echarts) {
        chartPromise ??= new Promise((resolve, reject) => {
          const s = el("script");
          s.src = "/vendor/echarts.v6.1.0.min.js";
          s.onload = resolve;
          s.onerror = () => {
            chartPromise = null;
            s.remove();
            reject(Error("Biểu đồ chưa tải được; xem số liệu bên dưới."));
          };
          document.head.append(s);
        });
        await chartPromise;
      }
      if (ticket !== epoch || root.hidden || tab !== "overview" || !node.isConnected || !window.echarts) return;
      dispose();
      chart = echarts.init(node);
      chart.setOption({ animation: !reduced.matches, color: ["#7662e8", "#2889da", "#16a89b", "#d9922d", "#dd6589"], series: [{ type: "pie", radius: ["56%", "84%"], label: { show: false }, data: values, itemStyle: { borderRadius: 5 } }] });
    } catch (e) {
      if (node.isConnected) node.textContent = e.message;
    }
  }
  new ResizeObserver(() => chart?.resize()).observe(main);
  reduced.addEventListener("change", draw);
  new MutationObserver(syncPage).observe(root, { attributes: true, attributeFilter: ["hidden"] });
  window.addEventListener("pagehide", dispose);
  window.addEventListener("research-answer-rendered", (e) => {
    lastAnswer = e.detail;
    const area = $("discovery-results");
    if (!lastAnswer?.id || !window.businessSession?.user) return;
    const slot = document.querySelector('[data-page="problems"] .result-tabs') || area;
    slot.querySelectorAll(".bt-save-topic-btn").forEach((n) => n.remove());
    const b = button("Lưu vào chủ đề nghiên cứu", async () => {
      showPage("research");
      await load();
      const box = modal("Lưu kết quả vào chủ đề"), status = el("p");
      box.append(status);
      if (!topics.length) {
        box.append(el("p", "Tạo chủ đề trước, sau đó thêm kết quả từ Lịch sử."), button("Tạo chủ đề", () => {
          close();
          edit();
        }));
        return;
      }
      for (const t of topics) box.append(button(t.name, async () => {
        try {
          await api("/api/account/research-topics/" + t.id + "/answers", "POST", { runId: e.detail.id });
          close();
          await load();
          await open(t.id);
        } catch (err) {
          status.textContent = err.message;
        }
      }));
    }, "topic-primary bt-save-topic-btn btn btn-sm btn-primary fw-bold");
    slot.append(b);
  });
  async function exportEvaluation(b) {
    const ticket = epoch, topicId = selected.id, answerId = answer.id;
    b.disabled = true;
    notice.textContent = "Đang kiểm tra nguồn và chuẩn bị bộ đánh giá…";
    try {
      const data = await api(`/api/account/research-topics/${topicId}/answers/${answerId}/evaluation`);
      if (ticket !== epoch || root.hidden) return;
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), a = document.createElement("a");
      a.href = url;
      a.download = "topic-evaluation-" + answerId + ".json";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1e3);
      notice.textContent = "Đã tải bộ đánh giá kèm nội dung nguồn. Nhãn chấm điểm đang để trống; không dùng thêm lượt AI.";
    } catch (e) {
      if (ticket === epoch) error(e);
    } finally {
      b.disabled = false;
    }
  }
  window.inspectResearchFinding = inspect;
  window.addEventListener("topic-synthesis-saved", async (e) => {
    if (root.hidden || selected?.id !== e.detail.topicId) return;
    await load();
    await readAnswer(e.detail.answerId);
    switchTab("overview");
  });
  render();
  syncPage();
})();
