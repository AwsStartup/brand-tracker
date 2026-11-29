(() => {
  const form = $("discovery-form");
  form.classList.add("research-form");
  $("discovery-results").classList.add("research-results");
  const modeRow = el("div", null, "research-modes");
  modeRow.setAttribute("role", "group");
  modeRow.setAttribute("aria-label", "Mục tiêu nghiên cứu");
  const mode = "feedback";
  let signature = "", requestKey = "", busy = false;
  const focusLabel = el("label", null, "research-focus");
  const focusText = el("span", "Thương hiệu");
  const focus = el("input");
  focus.id = "research-focus";
  focus.maxLength = 120;
  focus.required = true;
  focus.placeholder = "Ví dụ: FPT Telecom, Shopee…";
  focusLabel.append(focusText, focus);
  const options = el("div", null, "research-scope");
  const source = $("discovery-source").closest("label");
  source.querySelectorAll('option[value="fixture"],option[value="legacy"]').forEach((option) => option.remove());
  const dates = el("details", null, "research-dates");
  dates.append(el("summary", "Thời gian"));
  for (const [id, label] of [["discovery-from", "Đăng từ ngày"], ["discovery-to", "Đến trước ngày"]]) {
    const field = $(id), wrapper = el("label", label);
    wrapper.append(field);
    dates.append(wrapper);
  }
  options.append(focusLabel, source, dates);
  const help = el("p", "Tổng hợp từ kho hội thoại · Bằng chứng, suy luận và hướng kiểm chứng được tách rõ.", "research-help");
  const examples = el("div", null, "research-examples");
  const questions = [
    ["AWS", "Người dùng phản ánh vấn đề gì về chi phí AWS và có thể cải thiện như thế nào?", "Amazon Web Services (AWS)"],
    ["FPT Internet", "Khách hàng phản ánh vấn đề gì về kết nối FPT Internet và cách khắc phục?", "FPT Internet"],
    ["Thương hiệu cá nhân", "Khán giả phản hồi vấn đề gì về nội dung và dịch vụ của thương hiệu cá nhân này? Đề xuất cách cải thiện.", ""]
  ];
  modeRow.append(el("span", "Gợi ý nhanh:", "text-muted fs-8 fw-semibold me-1"));
  for (const [label, query, target] of questions) {
    const b = el("button", label, "secondary bt-compact-btn");
    b.type = "button";
    b.onclick = () => {
      focus.value = target;
      $("discovery-query").value = query;
      (target ? $("discovery-query") : focus).focus();
    };
    modeRow.append(b);
  }
  form.prepend(modeRow);
  form.querySelector(".discovery-input").after(options, help, examples);
  const EXPLORE_TEMPLATES = [
    { badge: "CHẤT LƯỢNG & KỸ THUẬT", title: "Lỗi sản phẩm & gián đoạn trải nghiệm", query: "Khách hàng đang phản ánh lỗi kỹ thuật, gián đoạn hay hạn chế chất lượng nào và nên ưu tiên cải thiện gì?", focus: "" },
    { badge: "CHI PHÍ & THANH TOÁN", title: "Giá bán, phí ẩn & đối soát thanh toán", query: "Người dùng phản ánh vấn đề gì về mức giá, chi phí phát sinh hoặc thanh toán và có thể cải thiện thế nào?", focus: "" },
    { badge: "CSKH & BẢO HÀNH", title: "Tốc độ hỗ trợ, khiếu nại & hậu mãi", query: "Khách hàng phàn nàn gì về quy trình chăm sóc khách hàng, bảo hành và xử lý khiếu nại? Đề xuất hướng khắc phục.", focus: "" },
    { badge: "VIỄN THÔNG · MẪU", title: "FPT Internet · Kết nối & dịch vụ", query: "Khách hàng phản ánh vấn đề gì về kết nối FPT Internet và cách khắc phục?", focus: "FPT Internet" },
    { badge: "ĐÁM MÂY · MẪU", title: "AWS · Chi phí & vận hành hạ tầng", query: "Người dùng phản ánh vấn đề gì về chi phí AWS và có thể cải thiện như thế nào?", focus: "Amazon Web Services (AWS)" },
    { badge: "THƯƠNG HIỆU CÁ NHÂN", title: "Uy tín nội dung & dịch vụ công khai", query: "Khán giả phản hồi vấn đề gì về nội dung và dịch vụ của thương hiệu cá nhân này? Đề xuất cách cải thiện.", focus: "" }
  ];
  let exploreModal = null;
  function openExploreTemplatesModal() {
    if (!exploreModal) {
      exploreModal = el("dialog", null, "bt-auto-modal bt-collect-tpl-dialog");
      exploreModal.id = "bt-explore-templates-modal";
      exploreModal.setAttribute("aria-label", "Chọn mẫu câu hỏi phân tích thương hiệu");
      const box = el("div", null, "bt-auto-modal-box bt-collect-tpl-box");
      const head = el("div", null, "bt-collect-tpl-head");
      const hTxt = el("div");
      hTxt.append(el("h3", "Mẫu câu hỏi phân tích thương hiệu", "fs-5 fw-bolder mb-1"), el("p", "Chọn nhanh góc nhìn phân tích dựa trên kho hội thoại đã thu thập.", "bt-collect-tpl-sub mb-0"));
      const closeBtn = el("button", "Đóng", "bt-modal-close-btn");
      closeBtn.type = "button";
      closeBtn.onclick = () => exploreModal.close();
      head.append(hTxt, closeBtn);
      const grid = el("div", null, "bt-collect-tpl-grid");
      for (const tpl of EXPLORE_TEMPLATES) {
        const card = el("button", null, "bt-collect-tpl-card");
        card.type = "button";
        card.append(el("span", tpl.badge, "bt-collect-tpl-badge"), el("strong", tpl.title, "bt-collect-tpl-title"), el("span", tpl.query, "bt-collect-tpl-desc"));
        card.onclick = () => {
          if (tpl.focus) focus.value = tpl.focus;
          $("discovery-query").value = tpl.query;
          exploreModal.close();
          (focus.value.trim() ? $("discovery-query") : focus).focus();
        };
        grid.append(card);
      }
      box.append(head, grid);
      exploreModal.append(box);
      exploreModal.addEventListener("click", (ev) => {
        if (ev.target === exploreModal) exploreModal.close();
      });
      document.body.append(exploreModal);
    }
    exploreModal.showModal?.();
  }
  const tplTrigger = $("bt-explore-template-btn");
  if (tplTrigger) tplTrigger.onclick = openExploreTemplatesModal;
  form.querySelector(".search-options").hidden = true;
  $("discovery-filters").hidden = true;
  $("studio-active-filters").hidden = true;
  $("discovery-submit").textContent = "Khám phá";
  document.querySelectorAll(".suggestions, .search-scope-details, .studio-summary").forEach((node) => node.hidden = true);
  $("discovery-status").textContent = "Nhập đối tượng cần theo dõi và câu hỏi về vấn đề thương hiệu.";
  const hero = document.querySelector('[data-page="explore"] h1');
  if (hero) hero.textContent = "Theo dõi vấn đề. Cải thiện thương hiệu.";
  const desc = document.querySelector(".hero-description");
  if (desc) desc.textContent = "Thu gom phản hồi về thương hiệu, doanh nghiệp và cá nhân có thương hiệu. Đối chiếu bằng chứng và đề xuất hướng giải quyết.";
  $("discovery-query").placeholder = "Thương hiệu này đang gặp vấn đề gì và nên cải thiện như thế nào?";
  function question() {
    return {
      q: $("discovery-query").value.trim(),
      mode,
      focus: focus.value.trim() || null,
      source: $("discovery-source").value || null,
      from: $("discovery-from").value ? $("discovery-from").value + "T00:00:00Z" : null,
      to: $("discovery-to").value ? $("discovery-to").value + "T00:00:00Z" : null
    };
  }
  function suggestions(plan, area) {
    const choices = el("div", null, "research-choices");
    for (const item of plan.suggestions || []) {
      const b = el("button", item.label, "secondary");
      b.type = "button";
      b.onclick = () => {
        focus.value = item.focus;
        $("discovery-query").value = item.query;
        if (!item.focus) focus.focus();
        else form.requestSubmit();
      };
      choices.append(b);
    }
    area.append(choices);
  }
  function citation(item) {
    const block = el("blockquote", null, "research-citation");
    block.append(el("p", item.quote));
    const row = el("div", null, "research-citation-meta");
    row.append(el("span", `${item.source}${item.publishedUtc ? " · " + item.publishedUtc.slice(0, 10) : ""}`, "hint"));
    const open = el("button", "Đọc trong hội thoại", "text-button");
    open.type = "button";
    open.onclick = () => perform(() => openThread(item.postId, item.contentId));
    row.append(open);
    block.append(row);
    return block;
  }
  function kiIcon(name, paths = 2, tone = "primary", size = "symbol-35px") {
    const sym = el("span", null, `symbol ${size} flex-shrink-0`);
    sym.setAttribute("aria-hidden", "true");
    let sp = "";
    for (let i = 1; i <= paths; i++) sp += `<span class="path${i}"></span>`;
    sym.innerHTML = `<span class="symbol-label bg-light-${tone} text-${tone}"><i class="ki-duotone ki-${name} fs-3 text-${tone}">${sp}</i></span>`;
    return sym;
  }
  const AREA_LABELS = {
    Product: "Sản phẩm & Kỹ thuật",
    Operations: "Vận hành & Giao nhận dịch vụ",
    CustomerSupport: "Chăm sóc khách hàng & Bảo hành",
    Pricing: "Giá & Thanh toán · Chính sách",
    Communication: "Truyền thông & Minh bạch thông tin"
  };
  const PRIO_BADGES = {
    Critical: ["Khẩn cấp", "danger"],
    High: ["Ưu tiên cao", "warning"],
    Normal: ["Bình thường", "primary"],
    Low: ["Theo dõi", "info"]
  };
  let playbookDialog = null;
  async function openPlaybookCrmDialog(finding, answer, preferredBrandId = null) {
    playbookDialog?.close();
    playbookDialog?.remove();
    const dlg = el("dialog", null, "bt-auto-modal bt-playbook-crm-dialog");
    dlg.id = "bt-playbook-crm-modal";
    dlg.addEventListener("click", (ev) => {
      if (ev.target === dlg) {
        dlg.close();
        dlg.remove();
      }
    });
    dlg.setAttribute("aria-label", "Chuyển giải pháp đề xuất sang CRM");
    const box = el("div", null, "bt-auto-modal-box bt-playbook-modal-box");
    const head = el("div", null, "bt-playbook-modal-head d-flex align-items-center justify-content-between gap-3");
    const titleWrap = el("div", null, "d-flex align-items-center gap-3 min-w-0");
    const headTxt = el("div", null, "min-w-0");
    headTxt.append(
      el("h3", "Khởi tạo hồ sơ vấn đề & hành động CRM", "fs-5 fw-bolder mb-0"),
      el("p", "Xác nhận thủ công trước khi lưu vào không gian CRM riêng của bạn", "bt-playbook-modal-sub mb-0")
    );
    titleWrap.append(kiIcon("rocket", 2, "primary", "symbol-35px"), headTxt);
    const closeBtn = el("button", "Đóng", "bt-modal-close-btn");
    closeBtn.type = "button";
    closeBtn.onclick = () => {
      dlg.close();
      dlg.remove();
    };
    head.append(titleWrap, closeBtn);
    box.append(head);
    const scrollBody = el("div", null, "bt-playbook-modal-body");
    const honestNotice = el("div", null, "bt-honest-ai-notice rounded p-3 mb-3");
    honestNotice.append(
      el("strong", "Nguyên tắc Honest AI · Xác nhận trước khi lưu", "d-block fs-7 mb-1"),
      el("span", "Giải pháp đề xuất và trích dẫn dưới đây được tổng hợp từ dữ liệu thu thập — hệ thống không tự động lưu vào CRM khi bạn chưa rà soát và bấm xác nhận.", "fs-8 d-block")
    );
    scrollBody.append(honestNotice);
    const status = el("p", "Đang tải danh sách thương hiệu của bạn…", "hint mb-3");
    status.setAttribute("role", "status");
    scrollBody.append(status);
    box.append(scrollBody);
    dlg.append(box);
    document.body.append(dlg);
    playbookDialog = dlg;
    dlg.showModal?.();
    let brands = [];
    try {
      brands = await api("/api/crm/brands") || [];
    } catch (err) {
      status.textContent = err.message || "Không tải được danh sách thương hiệu.";
      return;
    }
    if (!brands.length) {
      status.textContent = "Bạn cần khởi tạo ít nhất một hồ sơ thương hiệu trước khi lưu vấn đề CRM.";
      const goBrands = el("button", "Mở trang Thương hiệu →", "btn btn-sm btn-primary fw-bold");
      goBrands.type = "button";
      goBrands.onclick = () => {
        dlg.close();
        dlg.remove();
        showPage("brands");
      };
      scrollBody.append(goBrands);
      return;
    }
    status.textContent = "Kiểm tra thương hiệu, mức độ ưu tiên, checklist hành động và dẫn chứng trước khi lưu.";
    const pb = finding.playbook;
    const focusName = (answer?.plan?.scope?.focus || "").trim().toLowerCase();
    const form2 = el("form", null, "d-grid gap-3");
    if (pb) {
      const metaBadges = el("div", null, "d-flex flex-wrap align-items-center gap-2");
      if (pb.impactArea) metaBadges.append(el("span", `Lĩnh vực: ${AREA_LABELS[pb.impactArea] || pb.impactArea}`, "badge badge-light-info fw-bold"));
      if (pb.suggestedOwnerRole) metaBadges.append(el("span", `Phụ trách gợi ý: ${pb.suggestedOwnerRole}`, "badge badge-light-primary fw-semibold"));
      form2.append(metaBadges);
    }
    const rowTop = el("div", null, "bt-playbook-form-row");
    const brandField = el("label", null, "d-grid gap-1 fw-semibold fs-7");
    brandField.append(el("span", "Thương hiệu"));
    const brandSel = el("select", null, "form-select form-select-sm");
    for (const b of brands) {
      const opt = new Option(b.name, b.id);
      if (preferredBrandId && b.id === preferredBrandId) opt.selected = true;
      else if (!preferredBrandId && focusName && b.name.trim().toLowerCase().includes(focusName)) opt.selected = true;
      brandSel.append(opt);
    }
    brandField.append(brandSel);
    const prioField = el("label", null, "d-grid gap-1 fw-semibold fs-7");
    prioField.append(el("span", "Mức độ ưu tiên"));
    const prioSel = el("select", null, "form-select form-select-sm");
    for (const [val, [lbl]] of Object.entries(PRIO_BADGES)) {
      const opt = new Option(lbl, val);
      if ((pb?.suggestedPriority || "Normal") === val) opt.selected = true;
      prioSel.append(opt);
    }
    prioField.append(prioSel);
    rowTop.append(brandField, prioField);
    const titleField = el("label", null, "d-grid gap-1 fw-semibold fs-7");
    titleField.append(el("span", "Tên vấn đề CRM"));
    const titleInp = el("input", null, "form-control form-control-sm");
    titleInp.maxLength = 160;
    titleInp.required = true;
    titleInp.value = (finding.title || "").slice(0, 160);
    titleField.append(titleInp);
    const descParts = [
      finding.observation ? `Quan sát từ phản hồi: ${finding.observation}` : "",
      finding.inference ? `Nguyên nhân giả thuyết: ${finding.inference}` : "",
      finding.hypothesis ? `Giải pháp đề xuất (cần kiểm chứng): ${finding.hypothesis}` : "",
      finding.validationStep ? `Bước kiểm chứng: ${finding.validationStep}` : ""
    ].filter(Boolean).join("\n\n");
    const descField = el("label", null, "d-grid gap-1 fw-semibold fs-7");
    descField.append(el("span", "Mô tả, giả thuyết & bước kiểm chứng"));
    const descArea = el("textarea", null, "form-control form-control-sm");
    descArea.rows = 4;
    descArea.maxLength = 4e3;
    descArea.value = descParts.slice(0, 4e3);
    descField.append(descArea);
    form2.append(rowTop, titleField, descField);
    const actionChecks = [];
    const rawActions = pb?.actions?.length ? pb.actions : finding.hypothesis ? [{ title: finding.hypothesis.slice(0, 150), notes: finding.validationStep || "", suggestedRole: pb?.suggestedOwnerRole || "Vận hành", verificationMetric: finding.validationStep || "" }] : [];
    if (rawActions.length) {
      const actWrap = el("div", null, "bt-playbook-well p-3 rounded d-grid gap-2");
      const actHead = el("div", null, "d-flex flex-wrap align-items-center justify-content-between gap-2");
      const actCountBadge = el("span", `Đã chọn ${rawActions.length}/${rawActions.length}`, "badge badge-light-primary fw-bold bt-tnum");
      actHead.append(el("strong", "Checklist hành động khắc phục đề xuất", "fs-7"), actCountBadge);
      actWrap.append(actHead);
      const syncActCount = () => {
        const checkedCount = actionChecks.filter((x) => x.cb.checked).length;
        actCountBadge.textContent = `Đã chọn ${checkedCount}/${actionChecks.length}`;
      };
      rawActions.forEach((act, idx) => {
        const row = el("label", null, "bt-playbook-check-row d-flex align-items-start gap-2");
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = true;
        cb.addEventListener("change", syncActCount);
        const col = el("span", null, "d-grid gap-1 min-w-0 flex-grow-1");
        const line1 = el("span", null, "d-flex flex-wrap align-items-center gap-2");
        line1.append(el("strong", act.title || "Thực hiện bước kiểm chứng", "fs-7"));
        if (act.suggestedRole) line1.append(el("span", act.suggestedRole, "badge badge-light fw-semibold"));
        col.append(line1);
        if (act.verificationMetric) col.append(el("span", `Chỉ số kiểm chứng: ${act.verificationMetric}`, "bt-playbook-sub-note fs-8"));
        row.append(cb, col);
        actWrap.append(row);
        actionChecks.push({ cb, act, idx });
      });
      form2.append(actWrap);
    }
    const evidenceChecks = [];
    const rawEvidence = (finding.evidence || []).slice(0, 5);
    if (rawEvidence.length) {
      const evWrap = el("div", null, "bt-playbook-well p-3 rounded d-grid gap-2");
      const evHead = el("div", null, "d-flex flex-wrap align-items-center justify-content-between gap-2");
      const evCountBadge = el("span", `Đính kèm ${rawEvidence.length}/${rawEvidence.length}`, "badge badge-light-success fw-bold bt-tnum");
      evHead.append(el("strong", "Bằng chứng nguyên văn đính kèm hồ sơ CRM", "fs-7"), evCountBadge);
      evWrap.append(evHead);
      const syncEvCount = () => {
        const checkedCount = evidenceChecks.filter((x) => x.cb.checked).length;
        evCountBadge.textContent = `Đính kèm ${checkedCount}/${evidenceChecks.length}`;
      };
      rawEvidence.forEach((cite) => {
        const row = el("label", null, "bt-playbook-check-row d-flex align-items-start gap-2");
        const cb = el("input");
        cb.type = "checkbox";
        cb.checked = true;
        cb.addEventListener("change", syncEvCount);
        const col = el("span", null, "d-grid gap-1 min-w-0 flex-grow-1");
        col.append(
          el("span", `${String(cite.source || "nguồn công khai").toUpperCase()}${cite.publishedUtc ? " · " + cite.publishedUtc.slice(0, 10) : ""}`, "fw-bold fs-8"),
          el("span", `"${String(cite.quote || "").slice(0, 180)}${String(cite.quote || "").length > 180 ? "…" : ""}"`, "bt-playbook-sub-note fs-8")
        );
        row.append(cb, col);
        evWrap.append(row);
        evidenceChecks.push({ cb, cite });
      });
      form2.append(evWrap);
    }
    const btnRow = el("div", null, "d-flex flex-wrap justify-content-end gap-2 pt-3 border-top");
    const cancelB = el("button", "Hủy", "secondary");
    cancelB.type = "button";
    cancelB.onclick = () => {
      dlg.close();
      dlg.remove();
    };
    const saveB = el("button", "Xác nhận tạo hồ sơ CRM →", "btn btn-sm btn-primary fw-bold");
    saveB.type = "submit";
    btnRow.append(cancelB, saveB);
    form2.append(btnRow);
    scrollBody.append(form2);
    form2.onsubmit = async (ev) => {
      ev.preventDefault();
      if (!titleInp.value.trim()) {
        titleInp.focus();
        return;
      }
      saveB.disabled = true;
      cancelB.disabled = true;
      status.textContent = "Bước 1/3: Đang tạo hồ sơ vấn đề CRM…";
      try {
        const caseId = crypto.randomUUID();
        await api("/api/crm/cases/" + caseId, "PUT", {
          brandId: brandSel.value,
          title: titleInp.value.trim(),
          description: descArea.value.trim(),
          stage: "New",
          priority: prioSel.value,
          dueDate: null,
          resolution: "",
          revision: 0
        });
        const chosenActions = actionChecks.filter((x) => x.cb.checked);
        if (chosenActions.length) {
          status.textContent = `Bước 2/3: Đang lưu ${chosenActions.length} hành động khắc phục…`;
          for (const item of chosenActions) {
            const notes = [
              item.act.suggestedRole ? `Vai trò gợi ý: ${item.act.suggestedRole}` : "",
              item.act.verificationMetric ? `Chỉ số kiểm chứng: ${item.act.verificationMetric}` : "",
              item.act.notes || ""
            ].filter(Boolean).join("\n").slice(0, 2e3);
            await api(`/api/crm/cases/${caseId}/actions/${crypto.randomUUID()}`, "PUT", {
              title: (item.act.title || "Thực hiện cải thiện").slice(0, 160),
              notes,
              status: "Todo",
              dueDate: null,
              revision: 0
            });
          }
        }
        const chosenEvidence = evidenceChecks.filter((x) => x.cb.checked);
        if (chosenEvidence.length) {
          status.textContent = `Bước 3/3: Đang gắn ${chosenEvidence.length} bằng chứng nguyên văn…`;
          for (const { cite } of chosenEvidence) {
            const validUrl = cite.permalink && /^https?:\/\//i.test(cite.permalink) ? cite.permalink : "";
            const noteText = `[${cite.source || "source"}] ${cite.quote || ""}`.slice(0, 4e3);
            if (validUrl || noteText.length >= 10) {
              await api(`/api/crm/cases/${caseId}/evidence/${crypto.randomUUID()}`, "PUT", {
                title: `Trích dẫn gốc (${cite.source || "công khai"})`.slice(0, 160),
                url: validUrl,
                note: noteText,
                revision: 0
              });
            }
          }
        }
        dlg.close();
        dlg.remove();
        showPage("crm");
        await window.BrandTrackerCrm?.openCase?.(caseId);
      } catch (err) {
        saveB.disabled = false;
        cancelB.disabled = false;
        status.textContent = err.message || "Chưa tạo được hồ sơ CRM. Bản chỉnh sửa của bạn vẫn được giữ nguyên.";
      }
    };
  }
  function render(answer) {
    queueMicrotask(() => window.dispatchEvent(new CustomEvent("research-answer-rendered", { detail: answer })));
    if (document.body.dataset.workspaceMode === "analysis") {
      window.showInlineAnalysisResults?.(true);
    }
    const area = $("discovery-results");
    area.replaceChildren();
    const lead = el("section", null, "research-answer-lead card card-flush mb-4");
    const leadBody = el("div", null, "card-body p-5");
    if (answer.cache?.hit || answer.replayed) {
      const cacheBadge = el("p", answer.cache?.historical ? "Lịch sử đã lưu · 0 token mới · kết quả tại thời điểm " + new Date(answer.asOfUtc).toLocaleString("vi-VN") : "Dùng kết quả cache · 0 token mới · không trừ lượt", "hint badge badge-light-success fw-semibold mb-3 d-inline-block");
      leadBody.append(cacheBadge);
    }
    const leadHead = el("div", null, "d-flex align-items-center gap-3 mb-3");
    const leadTitleCol = el("div", null, "min-w-0 flex-grow-1");
    leadTitleCol.append(el("h2", answer.overview, "fs-4 fw-bolder mb-0"));
    leadHead.append(kiIcon("abstract-26", 2, "primary", "symbol-40px"), leadTitleCol);
    leadBody.append(leadHead);
    const c = answer.coverage;
    const kpiStrip = el("div", null, "row g-3 mb-3");
    for (const [kLabel, kVal, rawNum, kSub, kTone, kIc, kPaths] of [
      ["Bài đối chiếu", `${c.selectedPosts ?? 0}`, c.selectedPosts, `Trên ${c.catalogPosts ?? 0}/${c.availablePosts ?? 0} bài phạm vi`, "primary", "document", 2],
      ["Bình luận đã đọc", `${c.sampledComments ?? 0}`, c.sampledComments, `Trên ${c.availableComments ?? 0} bình luận khả dụng`, "info", "messages", 5],
      ["Phát hiện trích xuất", `${answer.findings?.length ?? 0}`, answer.findings?.length ?? 0, "Có dẫn chứng & phản chứng", "success", "verify", 2]
    ]) {
      const col = el("div", null, "col-sm-4");
      const box = el("div", null, "border border-dashed rounded p-3 d-flex align-items-center justify-content-between gap-2 h-100");
      const tCol = el("div");
      const numNode = el("strong", kVal, "fs-3 fw-bolder d-block lh-1 mb-1");
      tCol.append(numNode, el("span", kLabel, "fw-bold fs-8 d-block"), el("span", kSub, "text-muted fs-8 d-block"));
      box.append(tCol, kiIcon(kIc, kPaths, kTone, "symbol-35px"));
      col.append(box);
      kpiStrip.append(col);
      window.BrandTrackerMetronic?.animateCountUp?.(numNode, rawNum, kVal);
    }
    leadBody.append(kpiStrip);
    if (c.sentiment && c.sentiment.assessedComments > 0) {
      const s = c.sentiment;
      const assessed = Number(s.assessedComments) || 0;
      const neg = Number(s.negative) || 0;
      const mix = Number(s.mixed) || 0;
      const pos = Number(s.positive) || 0;
      const neu = Number(s.neutral) || 0;
      const filteredTotal = (Number(s.skippedNoise) || 0) + (Number(s.brandExcluded) || 0);
      const polTotal = Math.max(1, neg + mix + pos + neu);
      const pct = (n, d) => d > 0 ? Math.round(n * 100 / d) : 0;
      const sentPanel = el("section", null, "bt-playbook-well bt-ra-sentiment-panel rounded p-4 mb-3");
      sentPanel.setAttribute("aria-label", "Phễu lọc Pre-AI và phân bổ cảm xúc phạm vi câu hỏi");
      const topRow = el("div", null, "d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3");
      const left = el("div", null, "d-flex align-items-center gap-3 min-w-0");
      const titleCol = el("div", null, "min-w-0");
      titleCol.append(
        el("strong", s.localModelScored > 0 ? "Phễu lọc Pre-AI & Phân bổ Cảm xúc (ONNX cục bộ · 0 token)" : "Phễu lọc Pre-AI & Tín hiệu cảm xúc", "d-block fs-6 fw-bold"),
        el("span", `Đã đánh giá ${assessed.toLocaleString("vi-VN")} bình luận · Loại ${filteredTotal.toLocaleString("vi-VN")} nhiễu MXH / sai đối tượng (${(s.skippedNoise || 0).toLocaleString("vi-VN")} nhiễu · ${(s.brandExcluded || 0).toLocaleString("vi-VN")} ngoài thương hiệu)`, "bt-playbook-sub-note fs-8 d-block bt-tnum")
      );
      left.append(kiIcon("shield-search", 3, "info", "symbol-35px"), titleCol);
      const ratioPill = el("span", `Tiêu cực + Đan xen: ${pct(neg + mix, polTotal)}%`, "badge badge-light-danger fw-bold bt-tnum");
      topRow.append(left, ratioPill);
      const bar = el("div", null, "bt-sent-bar mb-3");
      bar.setAttribute("role", "img");
      bar.setAttribute("aria-label", `Phân bổ cảm xúc: ${neg} tiêu cực (${pct(neg, polTotal)}%), ${mix} khen chê đan xen (${pct(mix, polTotal)}%), ${pos} tích cực (${pct(pos, polTotal)}%), ${neu} trung tính (${pct(neu, polTotal)}%)`);
      for (const [val, segCls, lbl] of [
        [neg, "bt-sent-seg-negative", "Tiêu cực"],
        [mix, "bt-sent-seg-mixed", "Khen chê đan xen"],
        [pos, "bt-sent-seg-positive", "Tích cực"],
        [neu, "bt-sent-seg-neutral", "Trung tính"]
      ]) {
        if (val <= 0) continue;
        const seg = el("span", null, `bt-sent-seg ${segCls}`);
        seg.style.width = (val * 100 / polTotal).toFixed(2) + "%";
        seg.title = `${lbl}: ${val.toLocaleString("vi-VN")} (${pct(val, polTotal)}%)`;
        bar.append(seg);
      }
      const pills = el("div", null, "d-flex flex-wrap gap-2");
      for (const [lbl, cnt, tone] of [
        ["Tiêu cực", neg, "danger"],
        ["Khen chê đan xen", mix, "warning"],
        ["Tích cực", pos, "success"],
        ["Trung tính", neu, "info"]
      ]) {
        pills.append(el("span", `${lbl}: ${cnt.toLocaleString("vi-VN")} (${pct(cnt, polTotal)}%)`, `badge badge-light-${tone} fw-bold bt-tnum`));
      }
      const sentNote = el("p", "Phân bổ cảm xúc máy học cục bộ trong phạm vi câu hỏi — dùng để ưu tiên đọc, không thay thế kiểm chứng trích dẫn gốc.", "bt-playbook-sub-note fs-8 mt-2 mb-0");
      sentPanel.append(topRow, bar, pills, sentNote);
      leadBody.append(sentPanel);
    }
    leadBody.append(el("p", `${c.selectedPosts} bài được chọn · ${c.sampledComments}/${c.availableComments} bình luận được đọc trong các bài đó · Khảo sát ${c.catalogPosts}/${c.availablePosts} bài trong phạm vi`, "hint mb-1"));
    leadBody.append(el("p", "Kết quả từ mẫu trong kho, chưa được người đánh giá xác nhận. Không phải thống kê toàn thị trường.", "hint mb-2"));
    const diagWrap = el("div", null, "bt-ra-diagnostics-wrap");
    diagWrap.id = "research-technical-diagnostics";
    diagWrap.dataset.btFeature = "analysis.technicalDiagnostics";
    if (window.BrandTrackerFeatures?.isLoaded?.() && !window.BrandTrackerFeatures.isVisible("analysis.technicalDiagnostics")) {
      diagWrap.hidden = true;
    }
    const branches = window.renderResearchBranchCoverage?.(c);
    if (branches) diagWrap.append(branches);
    if (c.retrieval) {
      const retrieval = c.retrieval;
      const reasons = {
        EmbeddingNotConfigured: "Chưa cấu hình embedding.",
        NoEmbeddingsInScope: "Chưa có vector phù hợp trong phạm vi này.",
        VectorScopeTooLarge: "Phần vector vượt giới hạn lượt nhanh.",
        NoFreshSemanticMatches: "Không có kết quả vector còn hiệu lực phù hợp.",
        SemanticRetrievalUnavailable: "Tìm vector tạm thời không khả dụng."
      };
      const text = retrieval.mode === "hybrid-corpus-index-rrf" ? `Tìm theo nghĩa trên chỉ mục đã lưu: ${retrieval.localDocuments}/${retrieval.localAvailable} nội dung có vector còn hiệu lực trong phạm vi, kết hợp từ khóa. Không giới hạn theo các bài mới nhất.` : retrieval.mode === "hybrid-local-semantic-rrf" ? `Tìm theo nghĩa trực tiếp trong ${retrieval.localDocuments}/${retrieval.localAvailable} nội dung bằng mô hình cục bộ, kết hợp từ khóa. Cửa sổ ưu tiên nội dung mới; chưa phải tìm ngữ nghĩa toàn kho.` : retrieval.mode === "hybrid-corpus-rrf" ? `Tìm ứng viên trên toàn phạm vi, kết hợp nội dung gốc và vector đã lưu (${retrieval.semanticPosts} bài có tín hiệu vector).` : `Tìm ứng viên theo nội dung gốc trên toàn phạm vi, bổ sung bài mới. ${reasons[retrieval.degradedReason] || ""} AI chọn lại theo nghĩa trước khi tổng hợp.`;
      diagWrap.append(el("p", text, "hint research-retrieval mb-0"));
      if (retrieval.localError) diagWrap.append(el("p", retrieval.localError === "CorpusIndexPending" ? "Chỉ mục đang cập nhật ở nền; một phần nội dung mới hoặc vừa sửa chưa có vector còn hiệu lực." : "Bộ tìm ngữ nghĩa cục bộ chưa hoàn tất; kết quả dùng các đường truy hồi còn hoạt động.", "hint mt-1 mb-0"));
    }
    if (diagWrap.childNodes.length) leadBody.append(diagWrap);
    lead.append(leadBody);
    area.append(lead);
    const findingsHost = el("div", null, "bt-research-findings-host");
    findingsHost.id = "research-answer-findings";
    findingsHost.dataset.btFeature = "analysis.problemLocationAndPlaybook";
    if (window.BrandTrackerFeatures?.isLoaded?.() && !window.BrandTrackerFeatures.isVisible("analysis.problemLocationAndPlaybook")) {
      findingsHost.hidden = true;
    }
    answer.findings.forEach((finding, index) => {
      const card = el("article", null, "research-finding card card-flush mb-4");
      const cardBody = el("div", null, "card-body p-5");
      const headBar = el("div", null, "d-flex flex-wrap align-items-center justify-content-between gap-2 pb-3 mb-3 border-bottom");
      const heading = el("div", null, "research-finding-heading d-flex align-items-center gap-3 min-w-0");
      const numBadge = el("span", null, "symbol symbol-35px flex-shrink-0");
      numBadge.setAttribute("aria-hidden", "true");
      numBadge.append(el("span", String(index + 1).padStart(2, "0"), "symbol-label bg-light-primary text-primary fw-bolder fs-6 research-number"));
      const titleStack = el("div", null, "min-w-0");
      titleStack.append(el("h3", finding.title, "fs-5 fw-bolder mb-0"));
      if (finding.playbook?.impactArea || finding.playbook?.suggestedOwnerRole) {
        const locRow = el("div", null, "d-flex flex-wrap align-items-center gap-2 mt-2");
        if (finding.playbook.impactArea) {
          locRow.append(el("span", `Vấn đề ở đâu: ${AREA_LABELS[finding.playbook.impactArea] || finding.playbook.impactArea}`, "badge badge-light-info fw-bold"));
        }
        if (finding.playbook.suggestedOwnerRole) {
          locRow.append(el("span", `Phụ trách: ${finding.playbook.suggestedOwnerRole}`, "badge badge-light-primary fw-semibold"));
        }
        titleStack.append(locRow);
      }
      heading.append(numBadge, titleStack);
      headBar.append(heading, el("span", finding.conversations > 1 ? `${finding.conversations} hội thoại có dẫn chứng` : "Tín hiệu trong một hội thoại", "research-scope-tag badge badge-light-primary fw-bold"));
      cardBody.append(headBar);
      const basis = window.renderResearchFindingBasis?.(finding);
      if (basis) cardBody.append(basis);
      const partsGrid = el("div", null, "bt-finding-parts-grid");
      for (const [label, text, cls] of [["Bằng chứng", finding.observation, "observed"], ["Suy luận", finding.inference, "inferred"], ["Giải pháp đề xuất · cần kiểm chứng", finding.hypothesis, "hypothesis"], ["Bước tiếp theo", finding.validationStep, "next"]]) {
        if (!text) continue;
        const part = el("div", null, "research-part " + cls);
        part.append(el("h4", label), el("p", text));
        partsGrid.append(part);
      }
      cardBody.append(partsGrid);
      if (finding.playbook && finding.playbook.actions?.length) {
        const pb = finding.playbook;
        const [prioText, prioTone] = PRIO_BADGES[pb.suggestedPriority] || PRIO_BADGES.Normal;
        const pbBox = el("section", null, "bt-playbook-well bt-playbook-card rounded p-4 mt-3");
        pbBox.setAttribute("aria-label", "Playbook hành động đề xuất");
        const pbHead = el("div", null, "d-flex flex-wrap align-items-center justify-content-between gap-2 pb-3 mb-3 border-bottom");
        const pbLeft = el("div", null, "d-flex align-items-center gap-3 min-w-0");
        const pbTitleCol = el("div", null, "min-w-0");
        pbTitleCol.append(
          el("strong", "Playbook hành động đề xuất", "d-block fs-6 fw-bolder"),
          el("span", `Lĩnh vực tác động: ${AREA_LABELS[pb.impactArea] || pb.impactArea || "Chung"}`, "bt-playbook-sub-note fs-8 d-block")
        );
        pbLeft.append(kiIcon("setting-2", 2, "primary", "symbol-35px"), pbTitleCol);
        const pbBadges = el("div", null, "d-flex flex-wrap align-items-center gap-2");
        pbBadges.append(
          el("span", "Đề xuất · Cần kiểm chứng", "badge badge-light-warning fw-bold"),
          el("span", prioText, `badge badge-light-${prioTone} fw-bold`),
          ...pb.suggestedOwnerRole ? [el("span", pb.suggestedOwnerRole, "badge badge-light-primary fw-semibold")] : []
        );
        pbHead.append(pbLeft, pbBadges);
        pbBox.append(pbHead);
        const pbList = el("ol", null, "bt-playbook-actions mb-0");
        for (const act of pb.actions) {
          const li = el("li", null, "bt-playbook-action-item");
          const actHead = el("div", null, "d-flex flex-wrap align-items-center justify-content-between gap-2");
          actHead.append(el("strong", act.title, "fs-7 fw-bold"));
          if (act.suggestedRole) {
            actHead.append(el("span", act.suggestedRole, "badge badge-light fw-semibold"));
          }
          li.append(actHead);
          if (act.notes) {
            li.append(el("p", act.notes, "bt-playbook-sub-note fs-8 mt-1 mb-0"));
          }
          if (act.verificationMetric) {
            const metricRow = el("div", null, "bt-playbook-metric mt-2");
            metricRow.append(el("span", "Chỉ số kiểm chứng: ", "fw-bold"), el("span", act.verificationMetric));
            li.append(metricRow);
          }
          pbList.append(li);
        }
        pbBox.append(pbList);
        pbBox.append(el("p", "Giải pháp và chỉ số kiểm chứng được đề xuất dựa trên bằng chứng thu thập — cần chuyên viên xác minh thực tế trước khi triển khai hoặc lưu vào CRM.", "bt-playbook-disclaimer fs-8 mt-3 mb-0"));
        cardBody.append(pbBox);
      }
      const actionRow = el("div", null, "d-flex flex-wrap align-items-center justify-content-between gap-2 pt-3 mt-3 border-top");
      const evidence = el("button", `Đối chiếu ${finding.evidence.length} dẫn chứng · ${finding.counterEvidence.length} trái chiều`, "secondary");
      evidence.type = "button";
      evidence.onclick = () => window.inspectResearchFinding?.(finding);
      actionRow.append(evidence);
      if (window.businessSession?.user) {
        const toCrm = el("button", "Đưa vào xử lý vấn đề (CRM) →", "btn btn-sm btn-primary fw-bold");
        toCrm.type = "button";
        toCrm.onclick = () => openPlaybookCrmDialog(finding, answer);
        actionRow.append(toCrm);
      }
      cardBody.append(actionRow);
      card.append(cardBody);
      findingsHost.append(card);
    });
    if (findingsHost.childNodes.length) area.append(findingsHost);
    const gaps = el("section", null, "research-gaps");
    gaps.append(el("h3", "Phần cần tìm hiểu thêm"));
    const list = el("ul");
    answer.dataGaps.forEach((gap) => list.append(el("li", gap)));
    gaps.append(list);
    const refine = el("button", "Thu hẹp câu hỏi", "secondary");
    refine.onclick = () => focus.focus();
    gaps.append(refine);
    if (!window.businessSession?.enabled || window.businessSession?.user?.role === "Admin") {
      const collect = el("button", "Bổ sung bài viết", "secondary");
      collect.onclick = () => showPage("sources");
      gaps.append(collect);
    }
    area.append(gaps);
    const feedback = window.createResearchFeedback?.(answer.id);
    if (feedback) area.append(feedback);
    const usage = el("details", null, "research-usage");
    usage.dataset.btFeature = "analysis.technicalDiagnostics";
    if (window.BrandTrackerFeatures?.isLoaded?.() && !window.BrandTrackerFeatures.isVisible("analysis.technicalDiagnostics")) {
      usage.hidden = true;
    }
    usage.append(el("summary", "Phạm vi & lượt sử dụng"));
    usage.append(el("p", `${answer.replayed ? "Đang xem lại kết quả đã lưu; không trừ lượt mới." : answer.usage.calls === 0 ? "Không gọi AI; không trừ lượt." : "Lượt tổng hợp mới dùng 1 lượt tìm kiếm của gói (quản trị viên được miễn)."} Cache tối đa 24 giờ, tự vô hiệu khi dữ liệu hoặc cấu hình đổi. Lịch sử được giữ riêng.`, "hint"));
    usage.append(el("p", `${answer.usage.calls}/3 lượt gọi AI · ${answer.usage.inputTokens} input / ${answer.usage.outputTokens} output tokens${answer.usage.incomplete ? " · usage chưa đầy đủ" : ""}. Không chạy thu thập mới.`, "hint"));
    area.append(usage);
    if (answer.cache?.originalUsage) {
      const original = answer.cache.originalUsage;
      usage.append(el("p", `Lượt gốc: ${original.calls} lần gọi AI · ${original.inputTokens} input / ${original.outputTokens} output tokens`, "hint"));
    }
    if (answer.usage.embeddingRequests) usage.append(el("p", `${answer.usage.embeddingRequests}/1 yêu cầu embedding truy vấn, có thể dùng cache. Token embedding chưa nằm trong số token tổng hợp phía trên.`, "hint"));
  }
  window.BrandTrackerPlaybookCrm = Object.freeze({ open: openPlaybookCrmDialog, AREA_LABELS, PRIO_BADGES });
  window.renderResearchAnswer = render;
  window.submitResearchQuestion = async () => {
    if (busy) return;
    const q = question();
    const controls = [...form.querySelectorAll("input, select, button")].filter((control) => !control.disabled);
    controls.forEach((control) => control.disabled = true);
    busy = true;
    const button = $("discovery-submit");
    button.disabled = true;
    button.textContent = "Đang nghiên cứu…";
    if (document.body.dataset.workspaceRoute !== "explore") showPage("explore");
    window.showInlineAnalysisResults?.(true);
    $("discovery-overview").hidden = true;
    $("research-brief").hidden = true;
    $("evidence-selection").replaceChildren();
    window.setDiscoveryNetworkItems?.(null);
    const area = $("discovery-results");
    area.replaceChildren(el("p", "Đang kiểm tra phạm vi và đọc các hội thoại liên quan…", "research-loading"));
    if (window.ProcessingStudio) area.replaceChildren();
    const processing = window.ProcessingStudio?.create(area, { question: q.q, title: "Kiểm tra phạm vi & cache câu trả lời", focus: true });
    const metrics = $("found-count")?.closest(".search-scope-details");
    if (metrics) metrics.hidden = true;
    $("discovery-title").textContent = $("discovery-query").value;
    ["found-count", "indexed-count", "vector-count"].forEach((id) => $(id).textContent = "—");
    try {
      const plan = await api("/api/research/plan", "POST", q);
      if (plan.status !== "ready") {
        area.replaceChildren(el("h2", "Chọn hướng nghiên cứu"), el("p", plan.message));
        suggestions(plan, area);
        $("discovery-status").textContent = "Chưa gọi AI · Không trừ lượt";
        return;
      }
      const nextSignature = JSON.stringify(q);
      if (signature !== nextSignature || !requestKey) {
        signature = nextSignature;
        let saved;
        try {
          saved = JSON.parse(sessionStorage.getItem("problemradar.research.request") || "null");
        } catch {
        }
        requestKey = saved?.signature === signature ? saved.requestKey : crypto.randomUUID();
        try {
          sessionStorage.setItem("problemradar.research.request", JSON.stringify({ signature, requestKey }));
        } catch {
        }
      }
      $("discovery-status").textContent = "Chọn hội thoại theo nghĩa → tổng hợp bằng chứng → kiểm tra kết luận. Tối đa 3 lượt gọi AI.";
      const response = api("/api/research/answers", "POST", { question: q, requestKey });
      processing?.followAnswer(requestKey);
      const answer = await response;
      processing?.finish({ cached: answer.replayed });
      render(answer);
      window.ProcessingStudio?.reveal(area, false);
      document.getElementById("bt-inline-results-zone")?.scrollIntoView({ block: "nearest", behavior: "instant" });
      $("discovery-status").textContent = answer.status === "insufficient" ? "Chưa đủ bằng chứng phù hợp" : "Tổng hợp có dẫn chứng · Phạm vi khảo sát giới hạn";
    } catch (error) {
      area.replaceChildren(el("h2", "Chưa hoàn tất nghiên cứu"), el("p", error.message));
      const retry = el("button", "Kiểm tra lại lượt hiện tại", "secondary");
      retry.onclick = () => form.requestSubmit();
      const fresh = el("button", "Tạo lượt mới", "secondary");
      fresh.onclick = () => {
        signature = JSON.stringify(question());
        requestKey = crypto.randomUUID();
        try {
          sessionStorage.setItem("problemradar.research.request", JSON.stringify({ signature, requestKey }));
        } catch {
        }
        form.requestSubmit();
      };
      area.append(retry, fresh);
      $("discovery-status").textContent = "Kết quả chưa được công bố";
    } finally {
      processing?.dispose();
      busy = false;
      controls.forEach((control) => control.disabled = false);
      button.textContent = "Khám phá";
    }
  };
})();
