(() => {
  const reasons = { Relevant: "Đúng trọng tâm", Actionable: "Giúp chọn bước tiếp theo", OffTopic: "Lạc đề", Shallow: "Còn chung chung", WeakEvidence: "Bằng chứng chưa thuyết phục", MissingContext: "Thiếu ngữ cảnh" };
  const costStatus = { Running: "Đang chạy", CacheNoNewGeneration: "Cache · không tạo AI mới", NoGeneration: "Không gọi AI tạo nội dung", UsageIncomplete: "Usage chưa đầy đủ", RateMissing: "Chưa có đơn giá lúc chạy", Estimated: "Ước tính theo đơn giá đã lưu" };
  const amount = (v) => v == null ? "Chưa xác định" : new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 }).format(v) + " ₫";
  window.createResearchFeedback = (id) => {
    if (!id || !window.businessSession?.enabled || !window.businessSession?.user) return null;
    const panel = el("details", null, "research-feedback");
    panel.append(el("summary", "Kết quả này có giúp ích cho bạn?"));
    const root = el("div");
    panel.append(root);
    let loaded = false, busy = false;
    const endpoint = "/api/account/research-feedback/" + encodeURIComponent(id);
    panel.addEventListener("toggle", async () => {
      if (!panel.open || loaded || busy) return;
      busy = true;
      root.textContent = "Đang tải đánh giá…";
      try {
        const saved = await api(endpoint);
        if (!panel.isConnected) return;
        root.replaceChildren();
        const form = el("form", null, "feedback-form");
        const ratingLabel = el("label", "Mức hữu ích"), rating = el("select");
        rating.required = true;
        rating.setAttribute("aria-label", "Mức hữu ích");
        for (const [key, label] of [["", "Chọn đánh giá"], ["Useful", "Hữu ích"], ["Partial", "Một phần"], ["NotUseful", "Chưa hữu ích"]]) rating.append(new Option(label, key));
        rating.value = saved.rating || "";
        ratingLabel.append(rating);
        const reasonLabel = el("label", "Lý do · tùy chọn"), reason = el("select");
        reason.setAttribute("aria-label", "Lý do · tùy chọn");
        reason.append(new Option("Không chọn lý do", ""));
        for (const [key, label] of Object.entries(reasons)) reason.append(new Option(label, key));
        reason.value = saved.reason || "";
        reasonLabel.append(reason);
        const save = el("button", "Lưu đánh giá"), remove = el("button", "Gỡ đánh giá", "secondary");
        remove.type = "button";
        remove.hidden = !saved.rating;
        const status = el("p", null, "hint");
        status.setAttribute("role", "status");
        const controls = el("div", null, "business-inline");
        controls.append(save, remove);
        form.append(ratingLabel, reasonLabel, controls, status);
        root.append(form, el("p", "Không gọi AI hoặc trừ lượt. Cache dùng chung một đánh giá với kết quả gốc; bạn có thể sửa hoặc gỡ.", "hint"));
        async function write(deleting) {
          if (busy) return;
          busy = true;
          [rating, reason, save, remove].forEach((n) => n.disabled = true);
          status.textContent = "Đang lưu…";
          try {
            await api(endpoint, deleting ? "DELETE" : "PUT", deleting ? void 0 : { rating: rating.value, reason: reason.value || null });
            if (deleting) {
              rating.value = "";
              reason.value = "";
            }
            remove.hidden = deleting;
            status.textContent = deleting ? "Đã gỡ đánh giá." : "Đã lưu đánh giá. Cảm ơn bạn đã phản hồi.";
          } catch (e) {
            status.textContent = e.message;
          } finally {
            busy = false;
            [rating, reason, save, remove].forEach((n) => n.disabled = false);
          }
        }
        form.onsubmit = (e) => {
          e.preventDefault();
          write(false);
        };
        remove.onclick = () => write(true);
        loaded = true;
      } catch (e) {
        root.textContent = e.message + " Đóng và mở lại để thử lại.";
      } finally {
        busy = false;
      }
    });
    return panel;
  };
  let mounted = false, lastLoadedAt = 0;
  function mount() {
    const admin = document.querySelector('[data-page="admin"]');
    if (mounted || !admin) return;
    mounted = true;
    const panel = el("div", null, "grid gap-5");
    panel.id = "research-measurement";
    admin.append(panel);
    let busy = false;
    async function load() {
      if (busy) return;
      busy = true;
      if (!panel.children.length && window.BrandTrackerSkeleton) window.BrandTrackerSkeleton.mount(panel, window.BrandTrackerSkeleton.adminMetrics(4, 4));
      try {
        const d = await api("/api/admin/business/research-metrics");
        const q = d.quality;
        const heroCard = el("section", null, "kt-card");
        const head = el("div", null, "kt-card-header flex-wrap gap-3 py-4 upgrade-bg");
        const lead = el("div", null, "flex items-center gap-3 min-w-0");
        const icon = el("span", null, "inline-flex items-center justify-center size-10 rounded-xl bg-primary/10 text-primary shrink-0");
        icon.setAttribute("aria-hidden", "true");
        icon.append(el("i", null, "ki-filled ki-chart-simple-2 text-xl"));
        const copy = el("div", null, "min-w-0");
        copy.append(el("h2", "Theo dõi chất lượng nghiên cứu & Chi phí AI 30 ngày", "kt-card-title text-base font-bold text-mono"), el("p", "Ước tính AI tạo nội dung theo đơn giá VND đã lưu lúc chạy; phản hồi khách là tự chọn, không phải độ chính xác AI.", "text-xs text-secondary-foreground mt-0.5"));
        lead.append(icon, copy);
        const refresh = el("button", "Cập nhật số liệu", "kt-btn kt-btn-outline kt-btn-sm");
        refresh.type = "button";
        refresh.onclick = load;
        head.append(lead, refresh);
        const body = el("div", null, "kt-card-content grid gap-4");
        const grid = el("div", null, "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4");
        for (const [title, value, ic] of [["AI ước tính · phần đã biết", amount(d.configuredRateEstimateVnd), "ki-wallet"], ["Lượt chưa xác định chi phí", `${d.unknownCostRuns}/${d.sampledRuns}`, "ki-information-2"], ["Kết quả đã được đánh giá", `${q.ratedAnswers}/${q.eligibleAnswers}`, "ki-star"], ["Hữu ích trong số đã đánh giá", q.usefulAmongRatedPercent == null ? "Chưa có đánh giá" : q.usefulAmongRatedPercent + "%", "ki-verify"]]) {
          const card = el("article", null, "rounded-xl border border-dashed border-border bg-muted/40 p-4 flex flex-col justify-between gap-2");
          const top = el("div", null, "flex items-center justify-between gap-2");
          top.append(el("span", title, "text-xs font-semibold text-secondary-foreground"), el("i", null, `ki-filled ${ic} text-primary text-base`));
          card.append(top, el("strong", value, "text-xl font-extrabold text-mono tabular-nums"));
          grid.append(card);
        }
        body.append(grid);
        body.append(el("p", `${d.sampledRuns} lượt trong phạm vi${d.truncated ? " · chỉ tính " + d.limit + " lượt mới nhất" : ""}. ${d.inputTokens} input / ${d.outputTokens} output token đã ghi · ${d.incompleteRuns} lượt usage chưa đầy đủ · ${d.cacheRuns} cache · ${d.refundedRuns} lượt đã hoàn.`, "text-xs text-secondary-foreground"));
        const fbRow = el("div", null, "flex flex-wrap items-center gap-2");
        fbRow.append(
          el("span", `Hữu ích: ${q.usefulAnswers}`, "kt-badge kt-badge-outline kt-badge-success kt-badge-sm"),
          el("span", `Một phần: ${q.partialAnswers}`, "kt-badge kt-badge-outline kt-badge-warning kt-badge-sm"),
          el("span", `Chưa hữu ích: ${q.notUsefulAnswers}`, "kt-badge kt-badge-outline kt-badge-destructive kt-badge-sm"),
          el("span", `Tỷ lệ phản hồi: ${q.responsePercent == null ? "chưa có mẫu" : q.responsePercent + "%"}`, "kt-badge kt-badge-outline kt-badge-sm")
        );
        for (const r of q.reasons || []) fbRow.append(el("span", `${reasons[r.reason] || r.reason}: ${r.count}`, "kt-badge kt-badge-outline kt-badge-sm"));
        body.append(fbRow);
        heroCard.append(head, body);
        const tableCard = el("section", null, "kt-card kt-card-grid min-w-full");
        const tHead = el("div", null, "kt-card-header py-3.5");
        tHead.append(el("h3", "30 lượt nghiên cứu mới nhất · đối chiếu chi phí", "kt-card-title text-sm font-bold text-mono"));
        const wrap = el("div", null, "kt-scrollable-x-auto");
        const tbl = el("table", null, "kt-table table-auto kt-table-border w-full");
        const thead = el("thead"), trH = el("tr");
        for (const col of ["Provider / Model", "Trạng thái chi phí", "Ước tính AI", "Thời gian & Phiên bản giá"]) {
          const th = el("th", col);
          th.scope = "col";
          trH.append(th);
        }
        thead.append(trH);
        tbl.append(thead);
        const tbody = el("tbody");
        if (!(d.items || []).length) {
          const tr = el("tr"), td = el("td", "Chưa có lượt nghiên cứu nào trong 30 ngày gần nhất.", "py-6 text-center text-sm text-muted-foreground");
          td.colSpan = 4;
          tr.append(td);
          tbody.append(tr);
        } else {
          for (const item of d.items) {
            const tr = el("tr");
            tr.append(
              el("td", `${item.provider || "Chưa lưu provider"} / ${item.model || "Chưa lưu model"}`, "font-semibold text-mono"),
              el("td", costStatus[item.estimate.status] || item.estimate.status),
              el("td", amount(item.estimate.estimatedAiVnd), "tabular-nums font-semibold"),
              el("td", `${businessDate(item.createdUtc)} · ${item.rateVersion || "Chưa có phiên bản giá"}${item.refunded ? " · Đã hoàn lượt" : ""}`, "text-xs text-muted-foreground")
            );
            tbody.append(tr);
          }
        }
        tbl.append(tbody);
        wrap.append(tbl);
        tableCard.append(tHead, wrap);
        lastLoadedAt = Date.now();
        panel.replaceChildren(heroCard, tableCard);
        window.BrandTrackerSkeleton?.reveal(panel);
      } catch (e) {
        lastLoadedAt = 0;
        panel.replaceChildren(el("div", e.message, "kt-alert kt-alert-destructive"));
      } finally {
        busy = false;
      }
    }
    panel.addEventListener("bt:admin-panel-activate", () => {
      if (!lastLoadedAt || Date.now() - lastLoadedAt >= 1200) load();
    });
  }
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true });
  mount();
})();
