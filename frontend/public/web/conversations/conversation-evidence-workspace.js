(() => {
  let view, review, selectionView, generation = 0, current = null, pendingSelection = null, tabStatsListener = null;
  const actor = () => window.businessSession?.user?.id || null;
  async function openSelection(postId, contentIds, brandId = null) {
    if (!window.EvidenceSelectionModel) throw Error("Công cụ chọn phản hồi chưa sẵn sàng. Hãy tải lại trang.");
    return openRequested({ ...EvidenceSelectionModel.normalize(postId, contentIds), actorId: actor(), brandId });
  }
  async function openReview(postId, brandId = null) {
    if (typeof postId !== "string" || !postId.trim() || postId.length > 180) throw Error("Cần chọn bài viết hợp lệ.");
    return openRequested({ postId, contentIds: null, actorId: actor(), brandId });
  }
  async function openRequested(request) {
    pendingSelection = request;
    try {
      await openThread(request.postId);
      if (current?.id === request.postId && current.actorId === actor()) view?.setTab("review");
    } finally {
      if (pendingSelection === request) pendingSelection = null;
    }
  }
  function begin(id) {
    const requested = pendingSelection?.postId === id && pendingSelection.actorId === actor() ? pendingSelection : null, previousBrand = requested?.brandId || (current?.actorId === actor() ? current.brandId : null);
    pendingSelection = null;
    const version = ++generation;
    review?.dispose();
    selectionView?.dispose();
    if (tabStatsListener) {
      window.removeEventListener("brandtracker:thread-tab-change", tabStatsListener);
      tabStatsListener = null;
    }
    current = { id, version, actorId: actor(), scopeVersion: 0, selectionIds: requested?.contentIds || null, brandId: null, brands: [], rows: [], snapshot: null, total: 0, counts: {}, busy: false, error: null, availableComments: null };
    view = ConversationWorkspaceView.mount($("thread"));
    view.setTab("conversation");
    view.slots.review.replaceChildren();
    view.slots.properties.replaceChildren();
    let synthesis = $("thread-reviewed-synthesis");
    if (!synthesis) {
      synthesis = el("div");
      synthesis.id = "thread-reviewed-synthesis";
      view.slots.analysis.prepend(synthesis);
    }
    synthesis.replaceChildren();
    const alive = () => current?.version === version && currentThreadId === id && current.actorId === actor();
    window.mountThreadSynthesis?.(synthesis, id, alive);
    const footer = el("div", null, "bt-review-pagination"), more = el("button", "Xem thêm 50 phản hồi", "secondary bt-compact-btn"), status = el("p", null, "hint"), confirmation = el("div", null, "bt-review-confirmation"), stale = el("div");
    more.type = "button";
    more.hidden = true;
    status.setAttribute("role", "status");
    function update() {
      if (!alive()) return;
      const scoped = Array.isArray(current.selectionIds);
      review.update({ ...current, canSnapshot: !current.error && current.counts.included > 0 && (!scoped || current.rows.length === current.selectionIds.length && current.counts.needsReview === 0 && current.counts.stale === 0) });
      selectionView?.update({ active: scoped, selectedCount: current.selectionIds?.length || 0, loadedCount: current.rows.length, readyCount: current.counts.included || 0, pendingCount: current.counts.needsReview || 0, totalComments: current.availableComments, busy: current.busy, error: current.error, labels: current.rows.map((row) => ({ id: row.id, label: row.text })) });
      more.hidden = current.rows.length >= current.total;
    }
    function invalidate() {
      current.scopeVersion++;
      current.snapshot = null;
      confirmation.replaceChildren();
      window.dispatchEvent(new CustomEvent("brandtracker:review-changed", { detail: { postId: id } }));
    }
    function resetRows() {
      current.rows = [];
      current.total = 0;
      current.counts = {};
      current.availableComments = null;
      update();
    }
    async function run(action) {
      if (!alive() || current.busy) return;
      current.busy = true;
      current.error = null;
      review.setBusy(true);
      review.setError("");
      update();
      try {
        await action();
      } catch (e) {
        if (alive()) {
          current.error = e.message;
          review.setError(e.message);
        }
      } finally {
        if (alive()) {
          current.busy = false;
          update();
          review.setBusy(false);
        }
      }
    }
    async function load(append = false) {
      if (!current.brandId) return;
      const brandId = current.brandId, scopeVersion = current.scopeVersion, selectionIds = current.selectionIds ? [...current.selectionIds] : null, offset = append ? current.rows.length : 0;
      const params = new URLSearchParams({ brandId, offset });
      selectionIds?.forEach((contentId) => params.append("contentId", contentId));
      const data = await api("/api/threads/" + encodeURIComponent(id) + "/review?" + params);
      if (!alive() || current.brandId !== brandId || current.scopeVersion !== scopeVersion) return;
      if (!data || !Array.isArray(data.rows) || !Number.isInteger(data.total) || data.total < 0 || !data.counts || ["included", "needsReview", "stale", "excluded"].some((key) => !Number.isInteger(data.counts[key]) || data.counts[key] < 0) || data.rows.some((row) => !row || typeof row.id !== "string" || typeof row.text !== "string"))
        throw Error("Dữ liệu duyệt phản hồi chưa hợp lệ. Hãy thử tải lại.");
      if (selectionIds && (!EvidenceSelectionModel.sameIds(data.selectionIds, selectionIds) || data.total !== selectionIds.length || data.rows.some((row) => !selectionIds.includes(row.id)))) throw Error("Dữ liệu trả về chưa khớp tập đã chọn. Hãy tải lại, không mở rộng phạm vi tự động.");
      current.rows = append ? current.rows.concat(data.rows) : data.rows;
      current.total = data.total;
      current.counts = data.counts;
      current.availableComments = data.availableComments ?? data.total;
      stale.replaceChildren();
      for (const row of current.rows.filter((r) => r.stale)) {
        const notice = el("p", null, "hint"), ack = el("button", "Đã đọc nội dung mới · duyệt lại", "secondary");
        ack.type = "button";
        notice.append(document.createTextNode((row.author || "Bình luận") + ": " + row.text.slice(0, 100) + " "), ack);
        ack.onclick = () => {
          row.stale = false;
          notice.remove();
          update();
        };
        stale.append(notice);
      }
      update();
    }
    async function save(changes) {
      if (changes.some((c) => c.stale)) throw Error("Cần đọc và xác nhận nội dung mới trước khi duyệt lại.");
      await api("/api/threads/" + encodeURIComponent(id) + "/review", "PUT", { brandId: current.brandId, operationKey: crypto.randomUUID(), changes: changes.map(({ stale: stale2, author, text, origin, contextOnly, ...c }) => c) });
      if (!alive()) return;
      invalidate();
      await load();
      status.textContent = "Đã lưu đánh giá cho thương hiệu đã chọn.";
    }
    async function preview() {
      const brandId = current.brandId, scopeVersion = current.scopeVersion;
      const anchorIds = current.selectionIds ? current.rows.filter((r) => r.decision === "Include" && r.relevance === "Relevant" && !r.stale).map((r) => r.id) : null;
      const params = new URLSearchParams({ brandId });
      anchorIds?.forEach((contentId) => params.append("contentId", contentId));
      if (anchorIds && (!anchorIds.length || current.counts.needsReview > 0)) throw Error("Cần duyệt từng phản hồi trong tập đã chọn trước khi chốt.");
      const data = await api("/api/threads/" + encodeURIComponent(id) + "/review/preview?" + params);
      if (!alive() || brandId !== current.brandId || scopeVersion !== current.scopeVersion) return;
      confirmation.replaceChildren(el("h3", "Xác nhận phạm vi trước khi gửi AI"), el("p", data.anchors + " bình luận được chọn. Đọc và xác nhận phần bài gốc / câu cha dưới đây; chúng chỉ làm ngữ cảnh.", "hint"));
      const approvals = [];
      for (const item of data.context) {
        const details = el("details"), summary = el("summary", item.kind === "Post" ? "Bài viết gốc" : "Bình luận cha"), body = el("p", item.text || "(Nguồn không có văn bản)"), label = el("label"), check2 = el("input");
        check2.type = "checkbox";
        label.append(check2, document.createTextNode("Cho phép dùng nội dung này làm ngữ cảnh"));
        details.append(summary, body, label);
        confirmation.append(details);
        approvals.push([item.id, check2]);
      }
      const freeze = el("button", "Chốt bằng chứng đã xác nhận"), cancel = el("button", "Hủy", "secondary");
      freeze.type = cancel.type = "button";
      freeze.disabled = approvals.length > 0;
      const check = () => freeze.disabled = approvals.some(([, box]) => !box.checked);
      approvals.forEach(([, box]) => box.onchange = check);
      cancel.onclick = () => confirmation.replaceChildren();
      freeze.onclick = () => run(async () => {
        if (scopeVersion !== current.scopeVersion) return;
        const result = await api("/api/threads/" + encodeURIComponent(id) + "/review/snapshots", "POST", { brandId, previewHash: data.hash, approvedContextIds: approvals.map(([id2]) => id2), ...anchorIds ? { anchorIds } : {} });
        if (!alive() || brandId !== current.brandId || scopeVersion !== current.scopeVersion) return;
        current.snapshot = { ...result, brandId, brandName: current.brands.find((b) => b.id === brandId).name };
        confirmation.replaceChildren();
        update();
        status.textContent = "Đã chốt bằng chứng. Mở tab Phân tích để đặt câu hỏi.";
        window.dispatchEvent(new CustomEvent("brandtracker:review-changed", { detail: { postId: id } }));
      });
      confirmation.append(freeze, cancel);
    }
    review = FeedbackReviewView.create({
      onSave: (contentId, change) => run(() => save([{ id: contentId, ...change }])),
      onCreateCase: (contentIds) => {
        const brandId = current.brandId, scopeVersion = current.scopeVersion;
        window.BrandTrackerCrmIntake?.open({ brandId, postId: id, contentIds, scopeValid: () => alive() && current.brandId === brandId && current.scopeVersion === scopeVersion });
      },
      onBulk: (ids, change) => run(() => save(current.rows.filter((r) => ids.includes(r.id)).map((r) => ({ ...r, ...change, relevance: change.decision === "Include" ? "Relevant" : r.relevance })))),
      onSnapshot: () => run(preview),
      onReload: () => run(async () => {
        invalidate();
        await load();
      }),
      onSelectBrand: (brandId) => run(async () => {
        invalidate();
        current.brandId = brandId;
        resetRows();
        await load();
      })
    });
    selectionView = window.EvidenceSelectionView?.create({ onClear: () => run(async () => {
      invalidate();
      current.selectionIds = null;
      resetRows();
      await load();
      status.textContent = "Đang xem toàn bộ phản hồi trong bài. Bản chốt trước đã được bỏ.";
    }), onRetry: () => run(async () => {
      invalidate();
      resetRows();
      await load();
    }) });
    footer.append(status, more);
    view.slots.review.append(...selectionView ? [selectionView.element] : [], review.element, stale, footer, confirmation);
    more.onclick = () => run(() => load(true));
    run(async () => {
      if (!window.businessSession?.enabled) {
        status.textContent = "Đăng nhập tài khoản doanh nghiệp để lưu đánh giá theo thương hiệu.";
        update();
        return;
      }
      const brands = await api("/api/crm/brands");
      if (!alive()) return;
      current.brands = Array.isArray(brands) ? brands : [];
      if (requested?.brandId && !current.brands.some((b) => b.id === requested.brandId)) throw Error("Thương hiệu đã chọn không còn khả dụng. Hãy chọn lại thương hiệu.");
      current.brandId = current.brands.some((b) => b.id === previousBrand) ? previousBrand : current.brands[0]?.id || null;
      if (current.brandId) await load();
      else {
        update();
        status.textContent = "Tạo thương hiệu trong mục Thương hiệu trước khi sàng lọc.";
      }
    });
  }
  function overview(data) {
    if (!view) return;
    const p = data.post;
    const grid = el("div", null, "bt-props-grid");
    const profileCard = el("section", null, "card card-flush bt-props-card");
    const profHead = el("div", null, "card-header bt-props-card-head d-flex align-items-center justify-content-between gap-2");
    const profHeadLeft = el("div", null, "d-flex align-items-center gap-2");
    if (typeof makeThreadKiSymbol === "function") profHeadLeft.append(makeThreadKiSymbol("document", 2, "primary", "symbol-30px"));
    profHeadLeft.append(el("h4", "Hồ sơ bài viết & Nguồn gốc", "fs-6 fw-bold mb-0"));
    profHead.append(profHeadLeft);
    if (p.permalink) {
      const linkBtn = sourceLink(p.permalink, "Mở nguồn ↗");
      linkBtn.classList.add("btn", "btn-sm", "bt-btn-soft-primary", "fw-bold");
      profHead.append(linkBtn);
    }
    const profBody = el("div", null, "card-body bt-props-card-body");
    const dl = el("dl", null, "bt-cw-properties");
    const fmtDate = (v) => typeof conversationDate === "function" ? conversationDate(v, true) : String(v);
    const availMap = { Available: "Khả dụng", Partial: "Một phần", Deleted: "Đã xóa tại nguồn", Removed: "Đã gỡ", Suppressed: "Đã ẩn" };
    const entries = [
      ["Nguồn", p.source === "fixture" ? "MÔ PHỎNG" : String(p.source || "").toUpperCase()],
      ["Tác giả", p.engagement?.authorName || p.author],
      ["Nhóm / kênh", p.community],
      ["Chủ đề", p.topic],
      ["Tình trạng", availMap[p.availability] || p.availability],
      ["Ngày đăng", p.createdUtc ? fmtDate(p.createdUtc) : null],
      ["Thu thập", p.retrievedUtc ? fmtDate(p.retrievedUtc) : null],
      ["Quan sát nguồn", p.sourceObservedUtc && p.sourceObservedUtc !== p.retrievedUtc ? fmtDate(p.sourceObservedUtc) : null]
    ];
    for (const [key, value] of entries) {
      if (!value) continue;
      dl.append(el("dt", key), el("dd", String(value)));
    }
    if (p.permalink) {
      const ddLink = el("dd");
      ddLink.append(sourceLink(p.permalink, p.permalink.length > 64 ? p.permalink.slice(0, 64) + "…" : p.permalink));
      dl.append(el("dt", "Liên kết gốc"), ddLink);
    }
    profBody.append(dl);
    profileCard.append(profHead, profBody);
    const statsCard = el("section", null, "card card-flush bt-props-card");
    const statsHead = el("div", null, "card-header bt-props-card-head d-flex align-items-center justify-content-between gap-2");
    const statsHeadLeft = el("div", null, "d-flex align-items-center gap-2");
    if (typeof makeThreadKiSymbol === "function") statsHeadLeft.append(makeThreadKiSymbol("chart-simple-2", 4, "info", "symbol-30px"));
    statsHeadLeft.append(el("h4", "Thông số & Tình trạng thu thập", "fs-6 fw-bold mb-0"));
    const loadStatsBtn = el("button", "Tải thông số", "secondary bt-compact-btn");
    loadStatsBtn.type = "button";
    statsHead.append(statsHeadLeft, loadStatsBtn);
    const statsBody = el("div", null, "card-body bt-props-card-body");
    const statsMount = el("div", null, "bt-props-stats-mount");
    statsMount.append(el("p", "Bấm “Tải thông số” hoặc mở tab Thông tin để nạp thống kê thu thập chi tiết.", "hint mb-0"));
    statsBody.append(statsMount);
    statsCard.append(statsHead, statsBody);
    const triggerLoadStats = () => {
      if (window.__btCurrentThreadStats && window.__btCurrentThreadStats.id === p.id) {
        loadStatsBtn.disabled = true;
        Promise.resolve(window.__btCurrentThreadStats.load(statsMount)).then((res) => {
          if (res) statsMount.dataset.rendered = "true";
        }).finally(() => {
          loadStatsBtn.disabled = false;
          loadStatsBtn.textContent = "Làm mới thông số";
        });
      }
    };
    loadStatsBtn.onclick = triggerLoadStats;
    if (tabStatsListener) window.removeEventListener("brandtracker:thread-tab-change", tabStatsListener);
    tabStatsListener = (ev) => {
      if (ev.detail?.key === "properties" && statsMount.isConnected && statsMount.dataset.rendered !== "true") {
        triggerLoadStats();
      }
    };
    window.addEventListener("brandtracker:thread-tab-change", tabStatsListener);
    grid.append(profileCard, statsCard);
    view.slots.properties.replaceChildren(grid);
  }
  window.ThreadEvidenceWorkspace = {
    begin,
    overview,
    openSelection,
    openReview,
    analysisHost: () => $("thread-reviewed-synthesis"),
    snapshot: (id) => current?.id === id && current.actorId === actor() ? current.snapshot : null,
    reviewState: (id) => current?.id === id && current.actorId === actor() ? { brandId: current.brandId, brandName: current.brands.find((b) => b.id === current.brandId)?.name, rows: current.rows } : null,
    selectReview: () => view?.setTab("review"),
    selectConversation: () => view?.setTab("conversation")
  };
})();
