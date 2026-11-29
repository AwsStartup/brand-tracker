(() => {
  let mounted = false, lastLoadedAt = 0;
  const states = { Started: "Chưa ghi nhận phản hồi", ResponseReceived: "Đã nhận JSON", HttpRejected: "HTTP từ chối", TransportUnknown: "Không xác định phản hồi", InvalidResponse: "JSON không hợp lệ", CacheHit: "Cache cục bộ" };
  const kinds = { Generation: "Tạo nội dung", Embedding: "Embedding", EmbeddingCache: "Cache embedding" };
  const number = (v) => v == null ? "Chưa có" : Number(v).toLocaleString("vi-VN");
  function mount() {
    const admin = document.querySelector('[data-page="admin"]');
    if (mounted || !admin) return;
    mounted = true;
    const panel = el("section", null, "kt-card");
    panel.id = "provider-calls";
    const head = el("div", null, "kt-card-header flex-wrap gap-3 py-4 upgrade-bg");
    const lead = el("div", null, "flex items-center gap-3 min-w-0");
    const icon = el("span", null, "inline-flex items-center justify-center size-10 rounded-xl bg-primary/10 text-primary shrink-0");
    icon.setAttribute("aria-hidden", "true");
    icon.append(el("i", null, "ki-filled ki-technology-4 text-xl"));
    const copy = el("div", null, "min-w-0");
    copy.append(el("h2", "Nhật ký gọi AI & Embedding", "kt-card-title text-base font-bold text-mono"), el("p", "Metadata kỹ thuật cho các lượt tổng hợp mới. Không lưu prompt, comment hay nội dung trả lời tại đây.", "text-xs text-secondary-foreground mt-0.5"));
    lead.append(icon, copy);
    head.append(lead);
    const body = el("div", null, "kt-card-content grid gap-4");
    const form = el("form", null, "grid grid-cols-1 sm:grid-cols-3 gap-3 items-end rounded-xl border border-border bg-muted/30 p-3.5");
    form.autocomplete = "off";
    const kindWrap = el("label", null, "flex flex-col gap-1"), kind = el("select", null, "kt-select");
    kind.setAttribute("aria-label", "Loại lời gọi");
    for (const [value, label] of [["all", "Tất cả loại gọi"], ...Object.entries(kinds)]) kind.append(new Option(label, value));
    kindWrap.append(el("span", "Loại lời gọi", "kt-form-label text-xs font-semibold"), kind);
    const runWrap = el("label", null, "flex flex-col gap-1"), run = el("input", null, "kt-input");
    run.name = "bt_provider_call_run_id";
    run.autocomplete = "off";
    run.setAttribute("data-lpignore", "true");
    run.setAttribute("data-1p-ignore", "true");
    run.setAttribute("data-form-type", "other");
    run.placeholder = "UUID lượt nghiên cứu (tùy chọn)";
    run.setAttribute("aria-label", "Mã lượt nghiên cứu");
    run.maxLength = 36;
    run.pattern = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
    runWrap.append(el("span", "Mã lượt nghiên cứu", "kt-form-label text-xs font-semibold"), run);
    const refresh = el("button", "Lọc nhật ký", "kt-btn kt-btn-primary w-full");
    form.append(kindWrap, runWrap, refresh);
    const status = el("p", null, "text-2sm font-medium text-secondary-foreground");
    status.setAttribute("role", "status");
    const list = el("div", null, "divide-y divide-border rounded-xl border border-border overflow-hidden");
    body.append(form, status, list, el("p", "Chi phí dùng đơn giá VND đã lưu lúc gọi; chưa áp ưu đãi cached tokens của provider.", "text-xs text-muted-foreground"));
    const foot = el("div", null, "kt-card-footer justify-end gap-2 py-3.5");
    const previous = el("button", "Trang trước", "kt-btn kt-btn-outline kt-btn-sm"), next = el("button", "Trang sau", "kt-btn kt-btn-outline kt-btn-sm");
    previous.type = next.type = "button";
    foot.append(previous, next);
    panel.append(head, body, foot);
    admin.append(panel);
    let version = 0, offset = 0, nextOffset = null;
    async function load(skip = 0) {
      const ticket = ++version;
      lastLoadedAt = Date.now();
      refresh.disabled = previous.disabled = next.disabled = true;
      if (!list.children.length && window.BrandTrackerSkeleton) {
        window.BrandTrackerSkeleton.mount(list, window.BrandTrackerSkeleton.adminTable(5, 4));
      } else {
        list.replaceChildren();
      }
      status.textContent = "Đang đọc nhật ký…";
      try {
        const params = new URLSearchParams({ kind: kind.value, offset: String(skip) });
        if (run.value.trim()) params.set("runId", run.value.trim());
        const result = await api("/api/admin/business/provider-calls?" + params);
        if (ticket !== version) return;
        offset = skip;
        nextOffset = result.nextOffset;
        lastLoadedAt = Date.now();
        list.replaceChildren();
        status.textContent = `${result.total} bản ghi trong 30 ngày${result.capped ? " · giới hạn xem 5.025 bản ghi mới nhất" : ""} · Trang ${Math.floor(skip / 25) + 1}`;
        for (const row of result.items) {
          const card = el("details", null, "bg-card p-4"), rowHead = el("summary", null, "cursor-pointer flex flex-wrap items-center justify-between gap-2");
          const rowState = row.state || row.status || "ResponseReceived";
          const rowKind = row.kind || (String(row.operation || "").toLowerCase().includes("embed") ? "Embedding" : "Generation");
          const tone = rowState === "ResponseReceived" || rowState === "CacheHit" || rowState === "Success" ? "kt-badge-success" : rowState === "HttpRejected" || rowState === "InvalidResponse" || rowState === "Failed" ? "kt-badge-destructive" : "kt-badge-warning";
          const badges = el("div", null, "flex flex-wrap items-center gap-2");
          badges.append(el("span", states[rowState] || rowState, `kt-badge kt-badge-outline kt-badge-sm ${tone}`), el("span", row.estimatedVnd == null ? "Chi phí chưa xác định" : number(row.estimatedVnd) + " ₫ ước tính", "kt-badge kt-badge-outline kt-badge-sm tabular-nums"));
          rowHead.append(el("strong", `${kinds[rowKind] || rowKind} · ${row.provider || "AI"} / ${row.model || "Chưa rõ"}`, "text-sm font-semibold text-mono"), badges);
          card.append(rowHead);
          card.append(el("p", `${businessDate(row.startedUtc || row.createdUtc)} · ${(row.durationMs ?? row.latencyMs) == null ? "Chưa có thời gian" : number(row.durationMs ?? row.latencyMs) + " ms"} · ${row.operation || "—"}`, "text-xs text-muted-foreground mt-2"));
          const stats = el("dl", null, "grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3 rounded-lg border border-dashed border-border bg-muted/40 p-3 m-0");
          for (const [label, value] of [["Input", number(row.inputTokens)], ["Output", number(row.outputTokens)], ["Input cache", number(row.cachedInputTokens)], ["Reasoning", number(row.reasoningTokens)], ["Tổng token", number(row.totalTokens)], ["HTTP", row.httpStatus ?? "Chưa có"], ["Model trả về", row.returnedModel || "Chưa có"], ["Mã lượt", row.runId]]) {
            const cell = el("div", null, "flex flex-col");
            cell.append(el("dt", label, "text-xs text-muted-foreground"), el("dd", String(value), "m-0 text-xs font-semibold text-mono truncate"));
            stats.append(cell);
          }
          card.append(stats);
          if (row.errorCode) card.append(el("p", row.errorCode, "text-xs text-destructive mt-2"));
          const related = el("button", "Xem cùng lượt", "kt-btn kt-btn-outline kt-btn-sm mt-3");
          related.type = "button";
          related.onclick = () => {
            run.value = row.runId;
            load();
          };
          card.append(related);
          list.append(card);
        }
        if (!result.items.length) list.append(el("p", "Chưa có bản ghi phù hợp trong khoảng 30 ngày gần nhất.", "p-6 text-center text-sm text-muted-foreground"));
        window.BrandTrackerSkeleton?.reveal(list);
      } catch (e) {
        if (ticket === version) {
          lastLoadedAt = 0;
          list.replaceChildren();
          status.textContent = e.message;
          nextOffset = null;
        }
      } finally {
        if (ticket === version) {
          refresh.disabled = false;
          previous.disabled = offset === 0;
          next.disabled = nextOffset == null;
        }
      }
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      load();
    };
    previous.onclick = () => load(Math.max(0, offset - 25));
    next.onclick = () => {
      if (nextOffset != null) load(nextOffset);
    };
    panel.addEventListener("bt:admin-panel-activate", () => {
      if (!lastLoadedAt || Date.now() - lastLoadedAt >= 1200) load(offset);
    });
  }
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true });
  mount();
})();
