(() => {
  const labels = { Complete: "Hoàn tất", Failed: "Thất bại", Running: "Đang chạy", Stale: "Hết hiệu lực", Queued: "Trong hàng đợi", Partial: "Một phần", Cancelled: "Đã hủy", Keep: "Giữ", Review: "Cần xem lại", Reject: "Loại khỏi mẫu", Generation: "Tạo nội dung", Embedding: "Embedding", EmbeddingCache: "Cache embedding", ResponseReceived: "Đã nhận JSON", Started: "Chưa có phản hồi", CacheHit: "Cache cục bộ", TransportUnknown: "Lỗi kết nối", HttpRejected: "HTTP từ chối", InvalidResponse: "JSON lỗi", Expired: "Hết hạn", ExpiredByClock: "Đã qua thời hạn sử dụng", Deleted: "Nguồn đã xóa", Removed: "Nguồn đã gỡ", Suppressed: "Ẩn khỏi catalog" };
  const fmt = (v) => v == null ? "Chưa xác định" : Number(v).toLocaleString("vi-VN");
  const compact = (v) => new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 }).format(v);
  let root, admin, output, status, days, refresh, view = null, loadedAt = 0, ticket = 0, chartLibrary = null, raf = 0;
  const charts = [];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function active() {
    return admin && !admin.hidden && !root?.closest("[hidden]") && (!document.body.dataset.workspaceRoute || document.body.dataset.workspaceRoute === "admin") && window.businessSession?.user?.role === "Admin";
  }
  function dispose() {
    for (const c of charts) c.dispose();
    charts.length = 0;
  }
  function library() {
    if (window.echarts) return Promise.resolve();
    if (chartLibrary) return chartLibrary;
    chartLibrary = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/vendor/echarts.v6.1.0.min.js";
      script.onload = () => window.echarts ? resolve() : reject(Error("Không khởi tạo được biểu đồ."));
      script.onerror = () => {
        script.remove();
        chartLibrary = null;
        reject(Error("Không tải được thư viện biểu đồ."));
      };
      document.head.append(script);
    });
    return chartLibrary;
  }
  function mount() {
    if (root) return;
    admin = document.querySelector('[data-page="admin"]');
    if (!admin) return;
    root = el("section", null, "grid gap-5");
    root.id = "studio-analytics";
    root.setAttribute("aria-label", "Dashboard phân tích hệ thống");
    const headCard = el("div", null, "kt-card");
    const head = el("div", null, "kt-card-header flex-wrap gap-3 py-3.5");
    const titleWrap = el("div", null, "flex items-center gap-3 min-w-0");
    const iconBox = el("span", null, "inline-flex items-center justify-center size-9 rounded-lg bg-primary/10 text-primary shrink-0");
    iconBox.setAttribute("aria-hidden", "true");
    iconBox.append(el("i", null, "ki-filled ki-chart-simple-2 text-base"));
    const title = el("div", null, "min-w-0");
    title.append(el("h2", "Tổng quan hệ thống", "kt-card-title text-base font-bold text-mono"), el("p", "Dữ liệu, nghiên cứu và kinh doanh · giờ Việt Nam", "text-xs text-secondary-foreground mt-0.5"));
    titleWrap.append(iconBox, title);
    const controls = el("div", null, "flex items-center flex-wrap gap-2");
    days = el("select", null, "kt-select kt-select-sm w-28");
    days.setAttribute("aria-label", "Khoảng thời gian dashboard");
    for (const d of [7, 30, 90]) days.append(new Option(`${d} ngày`, String(d)));
    days.value = "30";
    refresh = el("button", null, "kt-btn kt-btn-outline kt-btn-sm kt-btn-icon");
    refresh.type = "button";
    refresh.setAttribute("aria-label", "Cập nhật số liệu");
    refresh.title = "Cập nhật số liệu";
    const refreshIc = el("i", null, "ki-filled ki-arrows-circle text-base");
    refreshIc.setAttribute("aria-hidden", "true");
    refresh.append(refreshIc);
    controls.append(days, refresh);
    head.append(titleWrap, controls);
    status = el("p", null, "analytics-status px-5 py-2.5 text-xs text-secondary-foreground bg-muted/30");
    status.setAttribute("role", "status");
    headCard.append(head, status);
    output = el("div", null, "grid gap-5");
    root.append(headCard, output);
    const kpisAnchor = document.getElementById("business-kpis");
    if (kpisAnchor) kpisAnchor.after(root);
    else admin.append(root);
    refresh.onclick = () => load(true);
    days.onchange = () => load(true);
    new ResizeObserver(scheduleResize).observe(root);
  }
  function scheduleResize() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (active()) for (const c of charts) c.resize();
    });
  }
  async function load(force = false) {
    if (!active()) return;
    if (!force && view && view.days === Number(days.value) && Date.now() - loadedAt < 4500) {
      if (!charts.length) {
        render();
        try {
          await library();
          if (active()) renderCharts();
        } catch (e) {
          status.textContent += " · " + e.message;
        }
      }
      scheduleResize();
      return;
    }
    const id = ++ticket;
    refresh.disabled = true;
    root.setAttribute("aria-busy", "true");
    dispose();
    if (!view && window.BrandTrackerSkeleton) window.BrandTrackerSkeleton.mount(output, window.BrandTrackerSkeleton.adminMetrics(6, 4));
    else output.replaceChildren();
    status.textContent = "Đang tổng hợp số liệu đã lưu…";
    try {
      const data = await api("/api/admin/analytics/studio?days=" + days.value);
      if (id !== ticket || !active()) return;
      if (!Array.isArray(data.daily) || !Array.isArray(data.sources)) throw Error("Không đọc được dữ liệu dashboard. Bấm cập nhật để thử lại.");
      view = data;
      loadedAt = Date.now();
      render();
      window.BrandTrackerSkeleton?.reveal(output);
      try {
        await library();
        if (id === ticket && active()) renderCharts();
      } catch (e) {
        if (id === ticket) status.textContent += " · " + e.message + " Bảng số liệu vẫn dùng được.";
      }
    } catch (e) {
      if (id === ticket && active()) {
        view = null;
        output.replaceChildren();
        status.textContent = e.message;
      }
    } finally {
      if (id === ticket) {
        refresh.disabled = false;
        root.removeAttribute("aria-busy");
      }
    }
  }
  function kpi(parent, label, value, note) {
    const card2 = el("article", null, "kt-card p-4 justify-between gap-1.5 analytics-kpi");
    card2.append(el("span", label, "text-xs font-semibold text-secondary-foreground"), el("strong", value, "text-xl font-extrabold text-mono tabular-nums"), el("small", note, "text-xs text-muted-foreground"));
    parent.append(card2);
  }
  function table(parent, headers, rows) {
    const foot = el("div", null, "kt-card-footer py-2.5");
    const disclosure = el("details", null, "analytics-data w-full");
    disclosure.append(el("summary", "Xem bảng số liệu", "cursor-pointer text-xs font-semibold text-primary"));
    const wrap = el("div", null, "kt-scrollable-x-auto mt-2.5 rounded-lg border border-border"), tbl = el("table", null, "kt-table table-auto kt-table-border w-full"), thead = el("thead"), head = el("tr");
    for (const h of headers) {
      const th = el("th", h);
      th.scope = "col";
      head.append(th);
    }
    thead.append(head);
    tbl.append(thead);
    const tbody = el("tbody");
    for (const row of Array.isArray(rows) ? rows : []) {
      const cells = Array.isArray(row) ? row : Object.values(row || {});
      const tr = el("tr");
      for (const cell of cells) tr.append(el("td", String(cell ?? "Chưa có")));
      tbody.append(tr);
    }
    tbl.append(tbody);
    wrap.append(tbl);
    disclosure.append(wrap);
    foot.append(disclosure);
    parent.append(foot);
  }
  function card(grid, id, title, note, headers, rows, nonempty) {
    const section = el("article", null, "kt-card justify-between");
    const head = el("div", null, "kt-card-header py-3.5");
    const copy = el("div", null, "flex flex-col gap-0.5");
    copy.append(el("h3", title, "kt-card-title text-sm font-bold text-mono"), el("p", note, "text-xs text-muted-foreground"));
    head.append(copy);
    const body = el("div", null, "kt-card-content p-4");
    const chart = el("div", null, "analytics-chart w-full");
    chart.style.height = "250px";
    chart.id = "analytics-" + id;
    chart.dataset.chart = id;
    chart.setAttribute("role", "img");
    chart.setAttribute("aria-label", title + "; bảng số liệu ở bên dưới.");
    if (!nonempty) {
      chart.dataset.empty = "true";
      chart.className = "analytics-chart analytics-empty w-full flex items-center justify-center rounded-lg border border-dashed border-border bg-muted/30";
      chart.append(el("p", "Chưa có dữ liệu trong khoảng này.", "text-xs text-muted-foreground"));
    }
    body.append(chart);
    section.append(head, body);
    table(section, headers, rows);
    grid.append(section);
  }
  function render() {
    dispose();
    output.replaceChildren();
    const d = view, ai = d.ai;
    const date = new Date(d.asOfUtc.endsWith("Z") ? d.asOfUtc : d.asOfUtc + "Z");
    status.textContent = `${date.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} · ${d.days} ngày lịch, gồm hôm nay${ai.truncated ? " · Usage/chi phí lấy mẫu 10.000 call mới nhất" : ""}`;
    const kpis = el("div", null, "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4");
    kpi(kpis, "Nội dung đang dùng", fmt(d.storedPosts + d.storedComments), `${fmt(d.storedPosts)} bài · ${fmt(d.storedComments)} comment`);
    kpi(kpis, "Lượt tổng hợp", fmt(d.answerStates.reduce((n, r) => n + r.count, 0)), `${fmt(d.cachedAnswers)} lượt dùng cache`);
    kpi(kpis, "Hữu ích / đã đánh giá", d.quality.usefulPercent == null ? "Chưa có mẫu" : fmt(d.quality.usefulPercent) + "%", `${fmt(d.quality.rated)}/${fmt(d.quality.eligible)} kết quả có đánh giá`);
    kpi(kpis, "Call AI trong kỳ", fmt(ai.totalCalls), `${fmt(ai.inputTokens)} in · ${fmt(ai.outputTokens)} out token`);
    kpi(kpis, "Chi phí AI đã biết", ai.estimatedVnd == null ? "Chưa xác định" : fmt(ai.estimatedVnd) + " ₫", `${fmt(ai.knownCostCalls)}/${fmt(ai.sampledCalls)} call có ước tính`);
    kpi(kpis, "Độ trễ AI p50 / p95", ai.p50Ms == null ? "Chưa đo độ trễ" : `${fmt(ai.p50Ms)} / ${fmt(ai.p95Ms)} ms`, `${fmt(d.newMembers)} thành viên mới trong kỳ`);
    output.append(kpis);
    const grid = el("div", null, "grid grid-cols-1 lg:grid-cols-2 gap-5");
    output.append(grid);
    card(grid, "volume", "Dữ liệu trong kho", "Theo lần cập nhật gần nhất của nội dung còn dùng được; không phải số mới thu thập mỗi ngày.", ["Ngày", "Bài viết", "Comment"], d.daily.map((r) => [r.date, fmt(r.posts), fmt(r.comments)]), d.daily.some((r) => r.posts + r.comments));
    card(grid, "answers", "Hoạt động nghiên cứu", "Tổng lượt gồm cache. Cache và thất bại là các phần của tổng, không cộng ba đường.", ["Ngày", "Tổng lượt", "Cache", "Thất bại"], d.daily.map((r) => [r.date, fmt(r.answers), fmt(r.cached), fmt(r.failed)]), d.daily.some((r) => r.answers));
    card(grid, "revenue", "Tiền gói đã xác nhận", "Theo ngày PaidUtc; gồm đơn đã thu hồi quyền sau thanh toán. Chưa đối soát hoàn tiền, MRR hoặc lợi nhuận.", ["Ngày", "VND", "Đơn đã xác nhận"], d.daily.map((r) => [r.date, fmt(r.collectedVnd), fmt(r.paidOrders)]), d.paidOrders > 0);
    card(grid, "sources", "Phân bố nguồn dữ liệu", "Toàn kho đang dùng, độc lập khoảng thời gian. Reply dựa trên liên kết cha đã lưu.", ["Nguồn", "Bài", "Comment", "Reply", "Có score"], d.sources.map((r) => [r.source, fmt(r.posts), fmt(r.comments), fmt(r.replies), fmt(r.scoreKnown)]), d.sources.length > 0);
    card(grid, "states", "Trạng thái tổng hợp", "Trạng thái receipt hiện tại của lượt được tạo trong kỳ; hoàn tất không xác nhận độ chính xác.", ["Trạng thái", "Lượt"], d.answerStates.map((r) => [labels[r.name] || r.name, fmt(r.count)]), d.answerStates.length > 0);
    const q = d.quality;
    card(grid, "quality", "Kết quả có giúp ích?", "Phản hồi khách trên lượt gốc hoàn tất; chưa có đánh giá giữ riêng. Không phải điểm accuracy.", ["Đánh giá", "Kết quả"], [["Hữu ích", q.useful], ["Một phần", q.partial], ["Chưa hữu ích", q.notUseful], ["Chưa đánh giá", q.eligible - q.rated]], q.eligible > 0);
    const telemetry = el("section", null, "kt-card");
    const telHead = el("div", null, "kt-card-header py-3.5");
    telHead.append(el("h3", "Coverage & vận hành kỹ thuật", "kt-card-title text-sm font-bold text-mono"));
    const telBody = el("div", null, "kt-card-content grid gap-4");
    const stats = el("div", null, "grid grid-cols-2 sm:grid-cols-4 gap-3");
    for (const [label, value] of [["Call AI trong kỳ", fmt(ai.totalCalls)], ["Call có usage / mẫu", `${fmt(ai.usageKnownCalls)} / ${fmt(ai.sampledCalls)}`], ["Token input đã ghi", fmt(ai.inputTokens)], ["Token output đã ghi", fmt(ai.outputTokens)], ["HTTP p50 / p95", `${fmt(ai.p50Ms)} / ${fmt(ai.p95Ms)} ms`], ["Call thiếu chi phí / mẫu", fmt(ai.unknownCostCalls)], ["Nội dung không dùng được", fmt(d.unavailable)], ["Thanh toán cần đối soát", fmt(d.paymentsToReview)]]) {
      const item = el("div", null, "rounded-lg border border-dashed border-border bg-muted/40 p-3 flex flex-col gap-1");
      item.append(el("span", label, "text-xs text-muted-foreground"), el("strong", value, "text-sm font-bold text-mono tabular-nums"));
      stats.append(item);
    }
    telBody.append(stats);
    const detail = el("details", null, "rounded-lg border border-border bg-muted/20 p-3.5");
    detail.append(el("summary", "Trạng thái nguồn, filter và call AI", "cursor-pointer text-xs font-semibold text-mono"));
    const detailBody = el("div", null, "grid gap-2 mt-3");
    for (const [label, rows] of [["Thu thập trong kỳ", d.crawlStates], ["Nội dung không dùng được · trạng thái đã lưu", d.availabilityStates || []], ["Filter comment toàn kho", d.filters], ["Loại call AI", ai.kinds], ["Trạng thái call AI", ai.states]]) {
      const line = el("div", null, "text-xs");
      line.append(el("strong", label + ": ", "text-mono"), el("span", rows.length ? rows.map((r) => `${labels[r.name] || r.name}: ${fmt(r.count)}`).join(" · ") : "Chưa có dữ liệu.", "text-secondary-foreground"));
      detailBody.append(line);
    }
    detail.append(detailBody);
    telBody.append(detail);
    telBody.append(el("p", "Chi phí và token chỉ thuộc nhật ký luồng tổng hợp mới, tối đa 10.000 call. Chi phí dùng giá cấu hình, chưa gồm browser/nguồn, giá ưu đãi cache provider hoặc hóa đơn.", "text-xs text-muted-foreground"));
    const links = el("div", null, "kt-card-footer flex-wrap gap-2 py-3");
    for (const [name, page] of [["Nhật ký AI", "ai-calls"], ["Đánh giá & chi phí", "measurement"], ["Mô phỏng giá gói", "operations"], ["Email", "email"]]) {
      const button = el("button", name, "kt-btn kt-btn-outline kt-btn-sm");
      button.type = "button";
      button.onclick = () => showPage("admin/" + page);
      links.append(button);
    }
    const recovery = el("button", "Khôi phục dữ liệu", "kt-btn kt-btn-outline kt-btn-sm");
    recovery.type = "button";
    recovery.onclick = () => {
      showPage("admin/collection");
      setTimeout(() => {
        const panel = document.getElementById("data-recovery");
        if (panel) {
          panel.open = true;
          panel.scrollIntoView({ behavior: reduced.matches ? "instant" : "smooth", block: "start" });
        }
      }, 60);
    };
    links.append(recovery);
    telemetry.append(telHead, telBody, links);
    output.append(telemetry);
  }
  function renderCharts() {
    if (!window.echarts || !active() || !view) return;
    dispose();
    const d = view;
    const scopeEl = root.closest(".bt-admin-shell") || root, style = getComputedStyle(scopeEl);
    const token = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
    const bodyText = getComputedStyle(document.body).getPropertyValue("--text").trim();
    const text = bodyText || token("--foreground", "#071437"), muted = token("--muted-foreground", "#4b5675"), line = token("--border", "#dce3ee"), surface = token("--card", "#ffffff");
    const colors = [token("--primary", "#2563eb"), "#7c3aed", "#16a34a", "#d97706", "#dc2626", muted];
    const dates = d.daily.map((r) => r.date.slice(8) + "/" + r.date.slice(5, 7));
    const axis = { axisLine: { lineStyle: { color: line } }, axisTick: { show: false }, axisLabel: { color: muted, fontSize: 11 }, splitLine: { lineStyle: { color: line, type: "dashed" } } };
    function draw(id, option) {
      const node = document.getElementById("analytics-" + id);
      if (!node || node.dataset.empty) return;
      const chart = echarts.init(node, null, { renderer: "svg" });
      charts.push(chart);
      chart.setOption({
        color: colors,
        backgroundColor: "transparent",
        textStyle: { fontFamily: "Inter,system-ui,sans-serif", color: text },
        animation: !reduced.matches,
        animationDuration: 220,
        animationDurationUpdate: 160,
        aria: { enabled: true, decal: { show: true } },
        legend: { bottom: 0, textStyle: { color: muted, fontSize: 12 } },
        grid: { left: 12, right: 14, top: 16, bottom: 50, containLabel: true },
        ...option,
        tooltip: { trigger: "axis", renderMode: "richText", confine: true, backgroundColor: surface, borderColor: line, textStyle: { color: text }, ...option.tooltip }
      });
    }
    const cartesian = { xAxis: { type: "category", data: dates, ...axis }, yAxis: { type: "value", min: 0, minInterval: 1, ...axis } };
    const zoom = d.days > 30 ? [{ type: "inside", start: 65, end: 100 }, { type: "slider", height: 12, bottom: 26, start: 65, end: 100, showDetail: false, borderColor: line }] : [];
    draw("volume", { ...cartesian, dataZoom: zoom, series: [{ name: "Comment", type: "bar", stack: "content", barMaxWidth: 18, itemStyle: { borderRadius: [3, 3, 0, 0] }, data: d.daily.map((r) => r.comments) }, { name: "Bài viết", type: "bar", stack: "content", data: d.daily.map((r) => r.posts) }] });
    draw("answers", { ...cartesian, dataZoom: zoom, series: [["Tổng lượt", "answers", colors[0]], ["Cache", "cached", colors[1]], ["Thất bại", "failed", colors[4]]].map(([name, key, color]) => ({ name, type: "line", symbol: "circle", symbolSize: 5, smooth: false, lineStyle: { width: 2, color }, itemStyle: { color }, data: d.daily.map((r) => r[key]) })) });
    draw("revenue", { ...cartesian, yAxis: { ...cartesian.yAxis, axisLabel: { color: muted, formatter: compact } }, dataZoom: zoom, series: [{ name: "VND đã xác nhận", type: "line", showSymbol: false, lineStyle: { width: 2 }, areaStyle: { opacity: 0.08 }, data: d.daily.map((r) => r.collectedVnd) }] });
    draw("sources", { xAxis: { type: "value", minInterval: 1, ...axis }, yAxis: { type: "category", inverse: true, data: d.sources.map((r) => r.source), ...axis }, series: [{ name: "Comment", type: "bar", stack: "source", barMaxWidth: 22, data: d.sources.map((r) => r.comments) }, { name: "Bài viết", type: "bar", stack: "source", data: d.sources.map((r) => r.posts) }] });
    draw("states", { tooltip: { trigger: "item", renderMode: "richText", confine: true }, series: [{ name: "Lượt tổng hợp", type: "pie", radius: ["45%", "70%"], center: ["50%", "45%"], label: { show: false }, itemStyle: { borderRadius: 3 }, data: d.answerStates.map((r) => ({ name: labels[r.name] || r.name, value: r.count, itemStyle: { color: r.name === "Complete" ? colors[2] : r.name === "Failed" ? colors[4] : r.name === "Running" ? colors[0] : colors[5] } })) }] });
    const q = d.quality;
    draw("quality", { color: [colors[2], colors[3], colors[4], colors[5]], tooltip: { trigger: "item", renderMode: "richText", confine: true }, series: [{ name: "Phản hồi khách", type: "pie", radius: ["45%", "70%"], center: ["50%", "45%"], label: { show: false }, itemStyle: { borderRadius: 3 }, data: [{ name: "Hữu ích", value: q.useful }, { name: "Một phần", value: q.partial }, { name: "Chưa hữu ích", value: q.notUseful }, { name: "Chưa đánh giá", value: q.eligible - q.rated }] }] });
    scheduleResize();
  }
  let wasActive = false;
  new MutationObserver(() => {
    mount();
    if (!root) return;
    const visible = active();
    if (visible && !wasActive) {
      wasActive = true;
      load();
    } else if (!visible && wasActive) {
      wasActive = false;
      ++ticket;
      refresh.disabled = false;
      root.removeAttribute("aria-busy");
      dispose();
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "data-studio-page"] });
  new MutationObserver(() => {
    if (active()) renderCharts();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  reduced.addEventListener("change", () => {
    if (active()) renderCharts();
  });
  window.addEventListener("pagehide", () => {
    ++ticket;
    dispose();
  });
  mount();
})();
