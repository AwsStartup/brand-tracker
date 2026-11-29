/* ==========================================================================
   BrandTracker · Metronic Demo 10 Dashboard, Launcher, Calendar & 175 Widgets
   Powered by /api/dashboard/overview, /api/crm/calendar, ApexCharts & FullCalendar
   ========================================================================== */
(() => {
  'use strict';

  let activeDays = 14;
  let activeDashTab = 'executive';
  let activeProjectDayIdx = 0;
  let overviewSeq = 0;
  let lastOverview = null;
  let lastOverviewAt = 0;
  let lastCalendar = null;
  let lastStatus = null;
  let chartInstances = [];
  let calendarInstance = null;
  let widgetCatalogCache = null;

  const KIND_LABELS = {
    Business: 'Doanh nghiệp',
    Product: 'Sản phẩm / Dịch vụ',
    PublicPerson: 'Thương hiệu cá nhân'
  };

  const STAGE_LABELS = {
    New: 'Mới ghi nhận',
    InProgress: 'Đang xử lý',
    Waiting: 'Chờ kiểm chứng',
    Resolved: 'Đã giải quyết'
  };

  const PRIORITY_LABELS = {
    Low: 'Thấp',
    Normal: 'Bình thường',
    High: 'Cao',
    Critical: 'Khẩn cấp'
  };

  const ACTIVITY_LABELS = {
    Note: 'Ghi chú nội bộ',
    BrandCaseCreated: 'Tạo hồ sơ vấn đề',
    CaseUpdated: 'Cập nhật hồ sơ',
    StageChanged: 'Chuyển giai đoạn',
    CaseResolved: 'Đã giải quyết',
    CaseReopened: 'Mở lại hồ sơ',
    ActionCreated: 'Thêm hành động',
    ActionUpdated: 'Cập nhật hành động',
    ActionDone: 'Hoàn thành hành động',
    EvidenceAdded: 'Gắn bằng chứng',
    EvidenceUpdated: 'Cập nhật bằng chứng'
  };

  const SOURCE_ICONS = {
    youtube: '/assets/media/svg/brand-logos/youtube-3.svg',
    facebook: '/assets/media/svg/brand-logos/facebook-4.svg',
    tiktok: 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#111827"/><path d="M15.6 6.2c.6.9 1.5 1.5 2.6 1.6v2.2c-1-.1-1.9-.4-2.6-.9v4.6a4.4 4.4 0 1 1-3.8-4.3v2.3a2.1 2.1 0 1 0 1.5 2V5h2.3v1.2Z" fill="#fff"/></svg>'),
    reddit: '/assets/media/svg/brand-logos/reddit.svg',
    'reddit-archive': '/assets/media/svg/brand-logos/reddit.svg',
    threads: '/assets/media/svg/brand-logos/instagram-2-1.svg',
    hackernews: '/assets/media/svg/misc/infography.svg'
  };

  function esc(str) {
    const d = document.createElement('div');
    d.textContent = str == null ? '' : String(str);
    return d.innerHTML;
  }

  function ki(name, cls = 'fs-2', paths = 2) {
    let s = '';
    for (let i = 1; i <= paths; i++) s += `<span class="path${i}"></span>`;
    return `<i class="ki-duotone ki-${name} ${cls}" aria-hidden="true">${s}</i>`;
  }

  function fmtTimeHm(utc) {
    if (!utc) return '--:--';
    const d = new Date(utc.endsWith('Z') ? utc : utc + 'Z');
    if (Number.isNaN(d.getTime())) return '--:--';
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
  }

  function fmtShortDate(isoDate) {
    if (!isoDate) return 'Chưa đặt hạn';
    const parts = String(isoDate).split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return String(isoDate);
  }

  function destroyCharts() {
    for (const c of chartInstances) {
      try { c.destroy(); } catch {}
    }
    chartInstances = [];
    if (calendarInstance) {
      try { calendarInstance.destroy(); } catch {}
      calendarInstance = null;
    }
  }

  function isDark() {
    return document.documentElement.dataset.theme === 'dark';
  }

  // ==========================================================================
  // 1. MULTI-PERSPECTIVE DEMO 10 DASHBOARD (/dashboard)
  //    Integrates Default, Website Analytics (Research), Marketing/Social & Projects
  // ==========================================================================
  function buildProjectsHeroRow(data) {
    const brands = data.brands || [];
    const totalFeedback = (data.storedPosts || 0) + (data.storedComments || 0);
    const doneActions = data.doneActions || 0;
    const totalActions = data.totalActions || 0;
    const overdueActions = data.overdueActions || 0;
    const pendingActions = Math.max(0, totalActions - doneActions);
    const resolveRate = data.totalCases > 0
      ? Math.round(((data.totalCases - (data.openCases || 0)) * 100) / data.totalCases)
      : 100;
    const avatarColors = ['bt-dash-avatar-primary', 'bt-dash-avatar-success', 'bt-dash-avatar-warning', 'bt-dash-avatar-info', 'bt-dash-avatar-danger'];

    return `
      <!-- Projects & Executive KPI Row (demo10/dist/dashboards/projects.html) -->
      <div class="row g-5 g-xl-8 mb-5">
        <!-- Card Widget 16: Active Cases & Resolution Progress (#080655) -->
        <div class="col-md-6 col-xl-3">
          <div class="card card-flush border-0 h-100 bt-dash-navy-card">
            <div class="card-header pt-5 border-0 d-flex align-items-start justify-content-between flex-nowrap gap-2">
              <div class="card-title d-flex flex-column m-0 min-w-0 flex-grow-1">
                <span class="bt-dash-navy-metric lh-1 ls-n2">${data.openCases || 0}</span>
                <span class="bt-dash-navy-sub pt-2 fw-semibold fs-7">Hồ sơ vấn đề đang xử lý</span>
              </div>
              <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                <span class="symbol-label bt-dash-navy-icon">${ki('briefcase', 'fs-3 text-white', 2)}</span>
              </span>
            </div>
            <div class="card-body d-flex align-items-end pt-2">
              <div class="d-flex flex-column w-100">
                <div class="d-flex justify-content-between fw-bold fs-7 bt-dash-navy-sub w-100 mb-2">
                  <span>${data.resolvedCases30d || 0} đã xử lý (30 ngày)</span>
                  <span class="bt-tnum">${resolveRate}%</span>
                </div>
                <div class="h-8px w-100 rounded" style="background:rgba(255,255,255,0.2)">
                  <div class="rounded h-8px" role="progressbar" style="width:${resolveRate}%;background:#f43f5e" aria-valuenow="${resolveRate}" aria-valuemin="0" aria-valuemax="100"></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Card Widget 7: Tracked Brands & Symbol Group -->
        <div class="col-md-6 col-xl-3">
          <div class="card card-flush h-100 bt-dash-kpi-card">
            <div class="card-header pt-5 border-0 d-flex align-items-start justify-content-between flex-nowrap gap-2">
              <div class="card-title d-flex flex-column m-0 min-w-0 flex-grow-1">
                <span class="fs-2hx fw-bolder lh-1 ls-n2 bt-tnum">${data.brandsCount || 0}</span>
                <span class="text-muted pt-2 fw-semibold fs-7">Thương hiệu &amp; Cá nhân</span>
              </div>
              <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                <span class="symbol-label bg-light-primary text-primary">${ki('abstract-26', 'fs-3 text-primary', 2)}</span>
              </span>
            </div>
            <div class="card-body d-flex flex-column justify-content-end pt-2">
              <span class="fs-7 fw-bold text-muted d-block mb-2">Danh mục nhận diện hiện có</span>
              <div class="symbol-group symbol-hover flex-nowrap">
                ${brands.length ? brands.slice(0, 5).map((b, idx) => `
                  <div class="symbol symbol-35px symbol-circle" title="${esc(b.name)}">
                    <span class="symbol-label ${avatarColors[idx % avatarColors.length]} fw-bold">${esc(((b.name || 'B').trim()[0] || 'B').toUpperCase())}</span>
                  </div>
                `).join('') : `
                  <span class="badge badge-light">Chưa tạo thương hiệu</span>
                `}
                ${brands.length > 5 ? `<div class="symbol symbol-35px symbol-circle"><span class="symbol-label bg-light fw-bold fs-8">+${brands.length - 5}</span></div>` : ''}
              </div>
            </div>
          </div>
        </div>

        <!-- Card Widget 17: Action Execution Ring + Bullet Legend -->
        <div class="col-md-6 col-xl-3">
          <div class="card card-flush h-100 bt-dash-kpi-card">
            <div class="card-header pt-5 border-0">
              <div class="card-title d-flex flex-column m-0">
                <div class="d-flex align-items-center gap-2">
                  <span class="fs-2hx fw-bolder lh-1 ls-n2 bt-tnum">${doneActions}/${totalActions}</span>
                  <span class="badge badge-light-success fw-bold bt-tnum">${totalActions > 0 ? Math.round((doneActions * 100) / totalActions) : 100}%</span>
                </div>
                <span class="text-muted pt-2 fw-semibold fs-6">Hành động khắc phục CRM</span>
              </div>
            </div>
            <div class="card-body pt-1 pb-4 d-flex align-items-center gap-3">
              <div id="bt_card_widget_17_chart" style="width:76px;min-height:76px" class="flex-shrink-0"></div>
              <div class="d-grid gap-2 flex-grow-1 fs-7 fw-semibold">
                <div class="d-flex align-items-center justify-content-between"><span class="d-inline-flex align-items-center gap-2"><span class="bullet w-8px h-4px rounded bg-success"></span><span class="text-muted">Hoàn tất</span></span><strong class="bt-tnum">${doneActions}</strong></div>
                <div class="d-flex align-items-center justify-content-between"><span class="d-inline-flex align-items-center gap-2"><span class="bullet w-8px h-4px rounded bg-primary"></span><span class="text-muted">Đang làm</span></span><strong class="bt-tnum">${pendingActions}</strong></div>
                <div class="d-flex align-items-center justify-content-between"><span class="d-inline-flex align-items-center gap-2"><span class="bullet w-8px h-4px rounded bg-danger"></span><span class="text-muted">Quá hạn</span></span><strong class="bt-tnum">${overdueActions}</strong></div>
              </div>
            </div>
          </div>
        </div>

        <!-- List Widget 25: Highlights with Dashed Separators -->
        <div class="col-md-6 col-xl-3">
          <div class="card card-flush h-100 bt-dash-kpi-card">
            <div class="card-header pt-5 pb-1 border-0 d-flex align-items-center justify-content-between gap-2">
              <h3 class="card-title fw-bold fs-5 mb-0">Điểm nhấn dữ liệu</h3>
              <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                <span class="symbol-label bg-light-info text-info">${ki('chart-simple-2', 'fs-3 text-info', 4)}</span>
              </span>
            </div>
            <div class="card-body pt-3 d-flex flex-column justify-content-center">
              <div class="d-flex flex-stack">
                <span class="text-muted fw-semibold fs-7">Kho phản hồi công khai</span>
                <span class="d-inline-flex align-items-center fw-bolder fs-6 bt-tnum">${ki('arrow-up-right', 'fs-4 text-success me-1', 2)}${totalFeedback.toLocaleString('vi-VN')}</span>
              </div>
              <div class="separator separator-dashed my-3"></div>
              <div class="d-flex flex-stack">
                <span class="text-muted fw-semibold fs-7">Bằng chứng đã ghim CRM</span>
                <span class="d-inline-flex align-items-center fw-bolder fs-6 bt-tnum">${ki('shield-tick', 'fs-4 text-primary me-1', 2)}${data.totalEvidence || 0}</span>
              </div>
              <div class="separator separator-dashed my-3"></div>
              <div class="d-flex flex-stack">
                <span class="text-muted fw-semibold fs-7">Báo cáo tổng hợp đã lưu</span>
                <span class="d-inline-flex align-items-center fw-bolder fs-6 bt-tnum">${ki('chart-simple-2', 'fs-4 text-info me-1', 4)}${data.savedAnswers || 0}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function buildLocalSentimentBadge(statusData) {
    const ls = statusData?.localSentiment;
    const checked = ls?.checkedUtc ? ` · Kiểm tra lúc ${fmtTimeHm(ls.checkedUtc)}` : '';
    const scopeNote = `Trạng thái dịch vụ ONNX cục bộ (không đại diện độ phủ toàn kho)${checked}.`;
    if (ls?.ready === true) {
      return `<span class="badge badge-light-success fw-bold bt-onnx-status-pill" data-onnx-state="ready" title="${esc(scopeNote)}"><span class="bt-status-dot is-ready" aria-hidden="true"></span>ONNX INT8 Sẵn sàng · 0 token</span>`;
    }
    if (ls?.state === 'Starting') {
      return `<span class="badge badge-light-warning fw-bold bt-onnx-status-pill" data-onnx-state="starting" title="${esc(scopeNote)}"><span class="bt-status-dot is-warning" aria-hidden="true"></span>ONNX INT8 Đang khởi động</span>`;
    }
    if (ls?.configured === true) {
      const stateText = ls.state === 'Unauthorized' ? 'Lỗi xác thực'
        : ls.state === 'ModelMismatch' ? 'Sai phiên bản'
        : ls.state === 'Timeout' ? 'Quá thời gian'
        : 'Tạm ngắt';
      return `<span class="badge badge-light-danger fw-bold bt-onnx-status-pill" data-onnx-state="degraded" title="${esc(scopeNote)}"><span class="bt-status-dot is-danger" aria-hidden="true"></span>ONNX ${esc(stateText)} · Dự phòng quy tắc</span>`;
    }
    return `<span class="badge badge-light fw-bold bt-onnx-status-pill" data-onnx-state="disabled" title="${esc(scopeNote)}"><span class="bt-status-dot is-muted" aria-hidden="true"></span>ONNX chưa bật · Dự phòng quy tắc</span>`;
  }

  function buildSentimentAnalyticsCard(data, statusData) {
    const sent = data.sentiment || { scoredComments: 0, negative: 0, positive: 0, mixed: 0, neutral: 0, needsReview: 0, filteredNoiseComments: 0 };
    const scored = Number(sent.scoredComments) || 0;
    const negative = Number(sent.negative) || 0;
    const mixed = Number(sent.mixed) || 0;
    const positive = Number(sent.positive) || 0;
    const neutral = Number(sent.neutral) || 0;
    const needsReview = Number(sent.needsReview) || 0;
    const filteredNoise = Number(sent.filteredNoiseComments) || 0;
    const storedComments = Math.max(Number(data.storedComments) || 0, scored + filteredNoise);

    const pctOf = (part, whole) => (whole > 0 ? Math.round((part * 100) / whole) : 0);
    const noisePct = pctOf(filteredNoise, storedComments);
    const scoredPct = pctOf(scored, storedComments);
    const negPct = pctOf(negative, scored);
    const mixedPct = pctOf(mixed, scored);
    const posPct = pctOf(positive, scored);
    const neuPct = pctOf(neutral, scored);
    const negMixedPct = pctOf(negative + mixed, scored);
    const barTotal = Math.max(1, negative + mixed + positive + neutral);
    const segW = (v) => (scored > 0 && v > 0 ? ((v * 100) / barTotal).toFixed(2) : '0');

    const funnelSteps = [
      { label: 'Bình luận thu thập', value: storedComments, sub: `Trong kho (${data.days || activeDays} ngày)`, tone: 'primary', icon: 'messages', paths: 5 },
      { label: 'Lọc nhiễu MXH', value: filteredNoise, sub: `${noisePct}% spam / chấm hóng đã loại`, tone: 'warning', icon: 'filter', paths: 2 },
      { label: 'Chấm ONNX cục bộ', value: scored, sub: `${scoredPct}% đạt chuẩn phân cực`, tone: 'success', icon: 'shield-tick', paths: 2 },
      { label: 'Cần chuyên viên duyệt', value: needsReview, sub: 'Ưu tiên đọc & đối chiếu ngữ cảnh', tone: 'danger', icon: 'eye', paths: 3 }
    ];

    const polarityCards = [
      { label: 'Tiêu cực', value: negative, pct: negPct, sub: 'Phàn nàn, lỗi & rủi ro thương hiệu', tone: 'danger', icon: 'cross-circle', paths: 2 },
      { label: 'Khen chê đan xen', value: mixed, pct: mixedPct, sub: 'Có liên từ đối lập (nhưng, tuy nhiên…)', tone: 'warning', icon: 'arrows-loop', paths: 2 },
      { label: 'Tích cực', value: positive, pct: posPct, sub: 'Điểm mạnh & phản hồi đối chứng', tone: 'success', icon: 'verify', paths: 2 },
      { label: 'Trung tính', value: neutral, pct: neuPct, sub: 'Vùng đệm thông tin & câu hỏi mở', tone: 'info', icon: 'information-5', paths: 3 }
    ];

    return `
      <!-- Multi-Layer Pre-AI Filter Funnel & Local ONNX INT8 Sentiment Analytics -->
      <div class="card card-flush mb-5 bt-sentiment-analytics-card" data-widget="pre-ai-sentiment-funnel">
        <div class="card-header py-4 d-flex align-items-center justify-content-between flex-wrap gap-3">
          <div class="d-flex align-items-center gap-3 min-w-0">
            <span class="symbol symbol-40px flex-shrink-0" aria-hidden="true">
              <span class="symbol-label bg-light-primary text-primary">${ki('shield-search', 'fs-2 text-primary', 2)}</span>
            </span>
            <div class="min-w-0">
              <h2 class="fs-5 fw-bolder mb-0">Phễu lọc Pre-AI &amp; Phân bổ Cảm xúc (ONNX cục bộ)</h2>
              <span class="text-muted fs-8 d-block">Tiền xử lý bình luận công khai trước AI · 2 cực tính, vùng đệm trung tính &amp; tách mệnh đề đan xen</span>
            </div>
          </div>
          <div class="d-flex flex-wrap align-items-center gap-2">
            ${buildLocalSentimentBadge(statusData)}
            <a href="/conversations" data-nav="conversations" class="secondary">Kiểm duyệt hội thoại →</a>
            <a href="/problems" data-nav="problems" class="btn btn-sm btn-primary fw-bold">Tổng hợp giải pháp →</a>
          </div>
        </div>
        <div class="card-body py-4">
          <!-- Stage 1..4 Pre-AI Filter Funnel -->
          <div class="bt-funnel-pipeline mb-5" role="list" aria-label="Phễu lọc đa tầng Pre-AI">
            ${funnelSteps.map((st, idx) => `
              <div class="bt-funnel-step border border-dashed rounded p-3 d-flex align-items-center justify-content-between gap-2" role="listitem">
                <div class="min-w-0">
                  <span class="text-muted fw-bold fs-8 d-block">Tầng ${idx + 1} · ${esc(st.label)}</span>
                  <strong class="fs-2 fw-bolder d-block lh-sm my-1 bt-tnum">${st.value.toLocaleString('vi-VN')}</strong>
                  <span class="text-muted fs-8 d-block">${esc(st.sub)}</span>
                </div>
                <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                  <span class="symbol-label bg-light-${st.tone} text-${st.tone}">${ki(st.icon, `fs-3 text-${st.tone}`, st.paths)}</span>
                </span>
              </div>
            `).join('')}
          </div>

          <!-- Proportional Stacked Sentiment Polarity Distribution Bar -->
          <div class="bt-sent-distribution rounded p-4 mb-4">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
              <div class="d-flex flex-wrap align-items-center gap-2">
                <strong class="fs-6 fw-bold">Tỷ trọng phân cực cảm xúc</strong>
                <span class="badge badge-light-primary fw-bold bt-tnum">${scored.toLocaleString('vi-VN')} bình luận đã chấm</span>
              </div>
              <div class="d-flex flex-wrap align-items-center gap-2 fs-8 fw-semibold">
                <span class="badge badge-light-danger fw-bold bt-tnum">Tiêu cực + Đan xen: ${negMixedPct}%</span>
                <span class="badge badge-light-success fw-bold bt-tnum">Tích cực: ${posPct}%</span>
              </div>
            </div>
            ${scored > 0 ? `
              <div class="bt-sent-bar" role="img" aria-label="Phân bổ cảm xúc: ${negative} tiêu cực (${negPct}%), ${mixed} khen chê đan xen (${mixedPct}%), ${positive} tích cực (${posPct}%), ${neutral} trung tính (${neuPct}%)">
                ${negative > 0 ? `<span class="bt-sent-seg bt-sent-seg-negative" style="width:${segW(negative)}%" title="Tiêu cực: ${negative.toLocaleString('vi-VN')} (${negPct}%)"></span>` : ''}
                ${mixed > 0 ? `<span class="bt-sent-seg bt-sent-seg-mixed" style="width:${segW(mixed)}%" title="Khen chê đan xen: ${mixed.toLocaleString('vi-VN')} (${mixedPct}%)"></span>` : ''}
                ${positive > 0 ? `<span class="bt-sent-seg bt-sent-seg-positive" style="width:${segW(positive)}%" title="Tích cực: ${positive.toLocaleString('vi-VN')} (${posPct}%)"></span>` : ''}
                ${neutral > 0 ? `<span class="bt-sent-seg bt-sent-seg-neutral" style="width:${segW(neutral)}%" title="Trung tính: ${neutral.toLocaleString('vi-VN')} (${neuPct}%)"></span>` : ''}
              </div>
            ` : `
              <div class="bt-sent-bar is-empty" role="img" aria-label="Chưa có bình luận được chấm cảm xúc trong giai đoạn này"></div>
              <p class="text-muted fs-8 mt-2 mb-0">Chưa có bình luận nào được chấm cảm xúc cục bộ trong kho ${data.days || activeDays} ngày gần đây. Hãy thu thập thêm hội thoại hoặc mở Thư viện hội thoại.</p>
            `}
            <div class="row g-3 mt-3">
              ${polarityCards.map((c) => `
                <div class="col-6 col-xl-3">
                  <div class="bt-sent-metric-tile border border-dashed rounded p-3 d-flex align-items-center justify-content-between gap-2 h-100">
                    <div class="min-w-0">
                      <div class="d-flex align-items-baseline gap-2 mb-1">
                        <strong class="fs-3 fw-bolder lh-1 bt-tnum">${c.value.toLocaleString('vi-VN')}</strong>
                        <span class="badge badge-light-${c.tone} fw-bold bt-tnum">${c.pct}%</span>
                      </div>
                      <span class="fw-bold fs-7 d-block">${esc(c.label)}</span>
                      <span class="text-muted fs-8 d-block">${esc(c.sub)}</span>
                    </div>
                    <span class="symbol symbol-35px flex-shrink-0" aria-hidden="true">
                      <span class="symbol-label bg-light-${c.tone} text-${c.tone}">${ki(c.icon, `fs-3 text-${c.tone}`, c.paths)}</span>
                    </span>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <p class="text-muted fs-8 mb-0">Gợi ý cảm xúc chạy bằng mô hình ONNX INT8 cục bộ (0 token LLM trả phí), phục vụ ưu tiên đọc và sàng lọc — không tự động thay thế xác nhận thủ công của chuyên viên.</p>
        </div>
      </div>
    `;
  }

  function buildResearchAnalyticsPane(data, statusData) {
    const totalFeedback = (data.storedPosts || 0) + (data.storedComments || 0);
    const sources = data.sources || [];
    const threads = data.recentThreads || [];
    const allPlatforms = ['youtube', 'facebook', 'tiktok', 'threads', 'reddit'];
    const platformRows = allPlatforms.map((key) => {
      const hit = sources.find((s) => s.source === key) || { source: key, posts: 0, comments: 0 };
      const count = (hit.posts || 0) + (hit.comments || 0);
      const pct = totalFeedback > 0 ? Math.round((count * 100) / totalFeedback) : 0;
      return { ...hit, count, pct };
    });

    return `
      ${buildSentimentAnalyticsCard(data, statusData)}

      <!-- Website Analytics / Research Dashboard (demo10/dist/dashboards/website-analytics.html) -->
      <div class="row g-5 g-xl-8 mb-5">
        <!-- Chart Widget 27: Corpus Composition -->
        <div class="col-xl-4">
          <div class="card card-flush h-100 bt-dash-kpi-card">
            <div class="card-header py-5 border-0 d-flex align-items-start justify-content-between flex-nowrap gap-2">
              <div class="min-w-0 flex-grow-1">
                <div class="d-flex align-items-center gap-2 mb-1">
                  <span class="fs-2hx fw-bolder lh-1 ls-n2 bt-tnum">${totalFeedback.toLocaleString('vi-VN')}</span>
                  <span class="badge badge-light-primary fw-bold">${data.days} ngày</span>
                </div>
                <span class="fs-7 fw-semibold text-muted d-block">Cấu trúc kho bằng chứng nghiên cứu</span>
              </div>
              <a href="/explore" data-nav="explore" class="secondary flex-shrink-0 text-nowrap">Phân tích →</a>
            </div>
            <div class="card-body pt-0">
              <div id="bt_wa_chart_27" style="min-height:255px"></div>
            </div>
          </div>
        </div>

        <!-- Chart Widget 28: Daily Research & Collection Volume -->
        <div class="col-xl-4">
          <div class="card card-flush h-100 bt-dash-kpi-card">
            <div class="card-header py-5 border-0 d-flex align-items-start justify-content-between flex-nowrap gap-2">
              <div class="min-w-0 flex-grow-1">
                <div class="d-flex align-items-center gap-2 mb-1">
                  <span class="fs-2hx fw-bolder lh-1 ls-n2 bt-tnum">${(data.savedAnswers || 0).toLocaleString('vi-VN')}</span>
                  <span class="badge badge-light-success fw-bold">${data.trackedTopics || 0} chủ đề</span>
                </div>
                <span class="fs-7 fw-semibold text-muted d-block">Nhịp độ thu thập &amp; tổng hợp theo ngày</span>
              </div>
              <a href="/research" data-nav="research" class="secondary flex-shrink-0 text-nowrap">Sổ theo dõi</a>
            </div>
            <div class="card-body pt-0">
              <div id="bt_wa_chart_28" style="min-height:255px"></div>
            </div>
          </div>
        </div>

        <!-- List Widget 9: Evidence by Social Networks -->
        <div class="col-xl-4">
          <div class="card card-flush h-100 bt-dash-kpi-card">
            <div class="card-header py-5 border-0">
              <div>
                <div class="d-flex align-items-center gap-2 mb-1">
                  <span class="fs-2hx fw-bolder lh-1 ls-n2 bt-tnum">${sources.length}</span>
                  <span class="badge badge-light-info fw-bold">Nguồn hoạt động</span>
                </div>
                <span class="fs-7 fw-semibold text-muted d-block">Tỷ trọng phản hồi theo nền tảng mạng xã hội</span>
              </div>
            </div>
            <div class="card-body pt-2 d-grid gap-3">
              ${platformRows.map((p) => `
                <div class="d-flex align-items-center justify-content-between gap-3 py-1 border-bottom">
                  <div class="d-flex align-items-center gap-3 min-w-0">
                    <img src="${SOURCE_ICONS[p.source] || '/assets/media/svg/misc/infography.svg'}" class="w-30px h-30px rounded-1 flex-shrink-0" alt="" />
                    <div class="min-w-0">
                      <a href="/conversations" data-nav="conversations" class="fw-bold text-decoration-none d-block" style="color:var(--bt-d10-text)">${esc(p.source.toUpperCase())}</a>
                      <span class="text-muted fs-7">${p.posts} bài · ${p.comments} bình luận</span>
                    </div>
                  </div>
                  <div class="text-end flex-shrink-0">
                    <strong class="d-block">${p.count}</strong>
                    <span class="badge ${p.pct > 0 ? 'badge-light-success' : 'badge-light'}">${p.pct}%</span>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="row g-5 g-xl-8">
        <div class="col-xl-8">
          <div class="card card-flush h-100">
            <div class="card-header pt-6 border-0 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div>
                <h3 class="fs-4 fw-bold mb-1">Hội thoại nghiên cứu vừa thu thập</h3>
                <span class="text-muted fs-7">Mở trực tiếp để kiểm tra trích dẫn nguyên văn hoặc dựng đồ thị bằng chứng 2D/3D</span>
              </div>
              <a href="/conversations" data-nav="conversations" class="btn btn-sm btn-primary fw-bold">Thư viện hội thoại →</a>
            </div>
            <div class="card-body pt-2">
              ${threads.length ? `
                <div class="table-responsive">
                  <table class="table table-row-dashed align-middle">
                    <thead><tr><th>Nguồn</th><th>Tiêu đề hội thoại</th><th>Cộng đồng / Kênh</th><th>Bình luận</th><th class="text-end">Thao tác</th></tr></thead>
                    <tbody>
                      ${threads.map((t) => `
                        <tr>
                          <td><span class="badge badge-light-primary fw-bold">${esc(t.source.toUpperCase())}</span></td>
                          <td class="fw-bold text-break">${esc(t.title)}</td>
                          <td class="text-muted">${esc(t.community || 'Công khai')}</td>
                          <td><strong>${t.commentCount || 0}</strong></td>
                          <td class="text-end text-nowrap"><a href="/threads/${encodeURIComponent(t.id)}" data-open-thread="${esc(t.id)}" class="secondary text-nowrap">Đọc gốc →</a></td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              ` : `<div class="border border-dashed rounded p-6 text-center text-muted">Chưa có hội thoại nào trong kho. Hãy thu thập bài mới để bắt đầu phân tích.</div>`}
            </div>
          </div>
        </div>
        <div class="col-xl-4">
          <div class="card h-100">
            <div class="card-body d-flex flex-column flex-center text-center p-7">
              <span class="badge badge-light-info fw-bold mb-3">NGHIÊN CỨU CÓ BẰNG CHỨNG</span>
              <h3 class="fs-3 fw-bolder mb-2">Đặt câu hỏi tổng hợp mới hoặc mở Đồ thị 3D</h3>
              <img src="/assets/media/svg/illustrations/easy/2.svg" class="w-175px my-5" alt="" />
              <p class="text-muted fs-7 mb-5">Mọi phát hiện đều neo trực tiếp vào lời bình luận gốc, tách biệt ý kiến đồng tình, phản biện và giải pháp.</p>
              <div class="d-flex flex-wrap justify-content-center gap-2">
                <a href="/explore" data-nav="explore" class="btn btn-sm btn-primary fw-bold">Đặt câu hỏi AI</a>
                <a href="/graph" data-nav="graph" class="secondary">Mở đồ thị 2D/3D</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function buildMarketingSocialPane(data) {
    const sources = data.sources || [];
    const totalFeedback = (data.storedPosts || 0) + (data.storedComments || 0);
    const socialCards = [
      ['youtube', 'YouTube', 'Video & Bình luận'],
      ['facebook', 'Facebook', 'Bài đăng & Reply'],
      ['tiktok', 'TikTok', 'Clip & Phản hồi'],
      ['threads', 'Threads', 'Chuỗi thảo luận'],
      ['reddit', 'Reddit', 'Cộng đồng chuyên sâu']
    ];

    return `
      <!-- Marketing & Social Channels Dashboard (demo10/dist/dashboards/marketing.html & social.html) -->
      <div class="row g-5 mb-5">
        ${socialCards.map(([key, title, desc]) => {
          const hit = sources.find((s) => s.source === key) || { posts: 0, comments: 0 };
          const total = (hit.posts || 0) + (hit.comments || 0);
          return `
            <div class="col-6 col-md-4 col-xl-2">
              <div class="card h-100 bt-hover-elevate">
                <div class="card-body d-flex justify-content-between align-items-start flex-column p-5">
                  <img src="${SOURCE_ICONS[key]}" class="w-35px h-35px rounded-2" alt="" />
                  <div class="d-flex flex-column my-5">
                    <span class="fw-bolder fs-2hx lh-1 ls-n2">${total}</span>
                    <span class="fw-bold fs-6 mt-1">${esc(title)}</span>
                    <span class="text-muted fs-8">${esc(desc)}</span>
                  </div>
                  <span class="badge ${total > 0 ? 'badge-light-success' : 'badge-light'} fw-bold">${hit.posts || 0} bài · ${hit.comments || 0} cmt</span>
                </div>
              </div>
            </div>
          `;
        }).join('')}
        <!-- Social Card Widget 1: Royal Purple Watch Campaign Banner (#4318a3) -->
        <div class="col-md-4 col-xl-2">
          <div class="card card-flush border-0 h-100 bt-dash-purple-card">
            <div class="card-body d-flex flex-column justify-content-between p-5">
              <div>
                <span class="badge badge-light-success fw-bold mb-3">Theo dõi tự động</span>
                <h3 class="text-white fs-4 fw-bolder mb-2">${data.trackedTopics || 0} Chiến dịch</h3>
                <p class="bt-dash-navy-sub fs-7 mb-0">Quét định kỳ phản hồi thương hiệu trên các kênh đã bật.</p>
              </div>
              <a href="/research" data-nav="research" class="btn btn-sm bt-featured-white-btn fw-bold mt-4">Cấu hình lịch →</a>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-5 g-xl-8">
        <!-- Marketing List Widget 1 & List Widget 2 -->
        <div class="col-xl-5 d-grid gap-5">
          <div class="card card-flush">
            <div class="card-header pt-5 border-0">
              <div>
                <h3 class="card-label fw-bold fs-4 mb-1">Chỉ số lan tỏa &amp; Theo dõi kênh</h3>
                <span class="text-muted fs-7">Tổng hợp từ ${totalFeedback.toLocaleString('vi-VN')} mẫu nội dung công khai</span>
              </div>
            </div>
            <div class="card-body pt-2">
              <div class="d-flex flex-stack"><span class="fw-semibold text-muted">Bài đăng gốc đã lưu</span><strong class="fs-5">${data.storedPosts || 0}</strong></div>
              <div class="separator separator-dashed my-3"></div>
              <div class="d-flex flex-stack"><span class="fw-semibold text-muted">Bình luận &amp; phản hồi khách hàng</span><strong class="fs-5">${data.storedComments || 0}</strong></div>
              <div class="separator separator-dashed my-3"></div>
              <div class="d-flex flex-stack"><span class="fw-semibold text-muted">Vấn đề chuyển sang xử lý CRM</span><strong class="fs-5">${data.totalCases || 0}</strong></div>
            </div>
          </div>

          <div class="card card-flush">
            <div class="card-header pt-5 border-0">
              <div>
                <h3 class="card-label fw-bold fs-4 mb-1">Lối tắt vận hành đa kênh</h3>
                <span class="text-muted fs-7">Truy cập nhanh các công cụ thu gom &amp; chẩn đoán</span>
              </div>
            </div>
            <div class="card-body pt-2">
              <div class="d-flex flex-stack"><a href="/collect" data-nav="collect" class="fw-bold text-decoration-none">Thu thập trực tiếp từ URL / Từ khóa</a><span>↗</span></div>
              <div class="separator separator-dashed my-3"></div>
              <div class="d-flex flex-stack"><a href="/collected" data-nav="collected" class="fw-bold text-decoration-none">Kết quả phiên thu thập gần nhất</a><span>↗</span></div>
              <div class="separator separator-dashed my-3"></div>
              <div class="d-flex flex-stack"><a href="/brands" data-nav="brands" class="fw-bold text-decoration-none">Bộ từ khóa &amp; Bí danh nhận diện thương hiệu</a><span>↗</span></div>
            </div>
          </div>
        </div>

        <!-- Social Chart Widget 1: Posts vs Comments Stacked/Grouped Bar -->
        <div class="col-xl-7">
          <div class="card card-flush h-100">
            <div class="card-header pt-6 border-0 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div>
                <h3 class="card-label fw-bold fs-4 mb-1">Biểu đồ bài đăng &amp; thảo luận theo ngày</h3>
                <span class="text-muted fs-7">So sánh lượng bài viết gốc và bình luận phản hồi thu được trong ${data.days} ngày</span>
              </div>
              <a href="/collect" data-nav="collect" class="btn btn-sm btn-primary fw-bold">Thu thập thêm →</a>
            </div>
            <div class="card-body pt-2">
              <div id="bt_mkt_chart_1" style="min-height:320px"></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function buildProjectsCrmPane(data, calData) {
    const actions = data.upcomingActions || [];
    const daily = (data.daily || []).slice(-7);
    const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    if (activeProjectDayIdx >= daily.length) activeProjectDayIdx = Math.max(0, daily.length - 1);
    const selectedDayIso = daily[activeProjectDayIdx]?.date || '';

    return `
      <!-- Projects & Case Delivery Dashboard (demo10/dist/dashboards/projects.html) -->
      ${buildProjectsHeroRow(data)}

      <div class="row g-5 g-xl-8 mb-5">
        <!-- Timeline Widget 3: 7-Day Date Pill Selector + Action Schedule -->
        <div class="col-xl-7">
          <div class="card h-100">
            <div class="card-header border-0 pt-5 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div>
                <h3 class="card-label fw-bold fs-4 mb-1">Lịch trình xử lý &amp; Hạn hành động CRM</h3>
                <span class="text-muted fs-7">${data.dueSoonActions || 0} việc sắp đến hạn · ${data.overdueActions || 0} việc quá hạn cần ưu tiên</span>
              </div>
              <a href="/crm" data-nav="crm" class="btn btn-sm btn-primary fw-bold">Mở bảng Kanban →</a>
            </div>
            <div class="card-body pt-4">
              <ul class="nav nav-pills d-flex flex-wrap justify-content-between gap-2 mb-6" role="tablist" aria-label="Chọn ngày xem tiến độ">
                ${daily.map((d, idx) => {
                  const dt = new Date(d.date + 'T00:00:00Z');
                  const dow = Number.isNaN(dt.getTime()) ? 'Ngày' : dayNames[dt.getUTCDay()];
                  const dayNum = d.date.slice(-2);
                  const active = idx === activeProjectDayIdx;
                  return `
                    <li class="nav-item">
                      <button type="button" class="btn d-flex flex-column flex-center rounded-pill min-w-50px py-3 px-3 ${active ? 'btn-danger text-white fw-bolder' : 'btn-light'}" data-proj-day="${idx}">
                        <span class="fs-8">${esc(dow)}</span>
                        <span class="fs-6 fw-bold">${esc(dayNum)}</span>
                      </button>
                    </li>
                  `;
                }).join('')}
              </ul>

              <div class="d-grid gap-3">
                ${actions.length ? actions.map((a) => {
                  const tone = a.isOverdue ? 'danger' : a.priority === 'Critical' || a.priority === 'High' ? 'warning' : 'primary';
                  const matchDay = selectedDayIso && a.dueDate === selectedDayIso;
                  return `
                    <div class="border ${matchDay ? 'border-primary' : 'border-dashed'} rounded p-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
                      <div class="d-flex align-items-center gap-3 min-w-0">
                        <span class="bullet bullet-vertical h-40px bg-${tone} flex-shrink-0"></span>
                        <div class="min-w-0">
                          <a href="/crm/cases/${encodeURIComponent(a.caseId)}" data-nav="crm/cases/${esc(a.caseId)}" class="fw-bold text-decoration-none d-block text-break" style="color:var(--bt-d10-text)">${esc(a.title)}</a>
                          <span class="text-muted fs-7">${esc(a.brandName)} · Hạn: <strong class="${a.isOverdue ? 'crm-cell-due is-overdue' : ''}">${esc(fmtShortDate(a.dueDate))}</strong></span>
                        </div>
                      </div>
                      <span class="badge badge-light-${tone} fw-bold">${esc(PRIORITY_LABELS[a.priority] || a.priority || 'Bình thường')}</span>
                    </div>
                  `;
                }).join('') : `<div class="border border-dashed rounded p-6 text-center text-muted">Chưa có hành động tồn đọng nào cần xử lý.</div>`}
              </div>
            </div>
          </div>
        </div>

        <!-- Priority & Stage Breakdown Chart -->
        <div class="col-xl-5">
          <div class="card card-flush h-100">
            <div class="card-header pt-5 border-0">
              <div>
                <h3 class="card-label fw-bold fs-4 mb-1">Phân bổ mức độ ưu tiên &amp; Giai đoạn CRM</h3>
                <span class="text-muted fs-7">Tổng cộng ${data.totalCases || 0} hồ sơ vấn đề trên toàn bộ thương hiệu</span>
              </div>
            </div>
            <div class="card-body d-flex flex-column justify-content-between">
              <div id="bt_stage_donut_chart" style="min-height:220px"></div>
              <div class="d-flex flex-wrap justify-content-between gap-2 pt-3 border-top">
                ${['New', 'InProgress', 'Waiting', 'Resolved'].map((st) => {
                  const found = (data.stages || []).find((x) => (x.name || x.stage) === st);
                  return `<span class="badge badge-light">${esc(STAGE_LABELS[st])}: ${found ? found.count : 0}</span>`;
                }).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- FullCalendar CRM Deadlines -->
      <div class="card mb-4">
        <div class="card-header py-5 d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h2 class="card-label fw-bold fs-4 mb-1">Lịch hạn xử lý Vấn đề &amp; Hành động (CRM Calendar)</h2>
            <span class="text-muted fw-semibold d-block">${(calData?.events || []).length} mốc hạn xử lý được gắn ngày trong không gian riêng của bạn</span>
          </div>
          <a href="/crm" data-nav="crm" class="btn btn-sm btn-primary">Quản lý trên bảng Kanban →</a>
        </div>
        <div class="card-body">
          <div id="kt_calendar_widget_1"></div>
        </div>
      </div>
    `;
  }

  function renderDashboard(data, calData, statusData) {
    const root = document.getElementById('demo10-dashboard-page');
    if (!root) return;
    destroyCharts();

    const st = statusData || lastStatus || window.sourceStatus || null;
    const u = window.businessSession?.user;
    const totalFeedback = (data.storedPosts || 0) + (data.storedComments || 0);
    const topSources = (data.sources || []).slice(0, 3);
    const activities = data.recentActivities || [];
    const actions = data.upcomingActions || [];
    const brands = data.brands || [];
    const threads = data.recentThreads || [];
    const alerts = data.alerts || [];

    const dashTabs = [
      ['executive', 'Tổng hợp Điều hành', 'element-11', 4],
      ['research', 'Nghiên cứu & Bằng chứng', 'chart-simple-2', 4],
      ['marketing', 'Đa kênh & Truyền thông', 'share', 6],
      ['projects', 'Dự án Xử lý & Lịch CRM', 'check-square', 2]
    ];

    root.innerHTML = `
      <!-- Multi-Dashboard Switcher & Period Controls Card (Demo 10 Dashboards Suite) -->
      <div class="card card-flush mb-6">
        <div class="card-body pt-5 pb-0 px-6">
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
            <div>
              <span class="badge badge-light-primary me-2">Múi giờ ${esc(data.timeZone || 'Asia/Ho_Chi_Minh')}</span>
              <span class="text-muted fw-semibold">Dữ liệu điều hành riêng của ${esc(u?.name || 'phiên hiện tại')}</span>
            </div>
            <div class="d-flex flex-wrap align-items-center gap-2">
              <div class="btn-group" role="group" aria-label="Khoảng thời gian biểu đồ">
                ${[7, 14, 30].map((d) => `
                  <button type="button" class="${activeDays === d ? 'btn btn-sm btn-primary' : 'secondary'}" data-dash-days="${d}">${d} ngày</button>
                `).join('')}
              </div>
              <button type="button" class="secondary bt-icon-action-btn" id="bt-dash-refresh-btn" aria-label="Làm mới" title="Làm mới bảng điều khiển">${ki('arrows-circle', 'fs-4', 2)}</button>
            </div>
          </div>

          <ul class="nav nav-stretch nav-line-tabs nav-line-tabs-2x border-transparent fs-6 fw-bold" role="tablist" aria-label="Chế độ bảng điều khiển">
            ${(dashTabs as Array<[string, string, string, number]>).map(([id, label, icon, paths]) => `
              <li class="nav-item">
                <button type="button" role="tab" aria-selected="${activeDashTab === id}" class="nav-link bt-dash-tab-btn d-inline-flex align-items-center gap-2 py-4 me-6 ${activeDashTab === id ? 'active' : ''}" data-dash-tab="${id}">
                  ${ki(icon, 'fs-4', paths)}
                  <span>${esc(label)}</span>
                </button>
              </li>
            `).join('')}
          </ul>
        </div>
      </div>

      ${activeDashTab === 'research'
        ? buildResearchAnalyticsPane(data, st)
        : activeDashTab === 'marketing'
        ? buildMarketingSocialPane(data)
        : activeDashTab === 'projects'
        ? buildProjectsCrmPane(data, calData)
        : `
      ${buildProjectsHeroRow(data)}

      ${buildSentimentAnalyticsCard(data, st)}

      <!-- ROW 1: Mixed Widget 12 (Progress) + Mixed Widget 5 (Trends) + List Widget 5 (Activities Timeline) -->
      <div class="row g-5 g-xl-8 mb-5">
        <!-- Col 1: Mixed Widget 12 (Demo 10 Crimson Card + Bucketed Bar Chart + 2x2 Tinted Stat Tiles) -->
        <div class="col-xl-4">
          <div class="card card-xl-stretch h-100 bt-dash-mixed-card">
            <div class="card-header border-0 bg-danger d-flex align-items-center justify-content-between flex-nowrap gap-2">
              <div class="min-w-0 flex-grow-1">
                <h2 class="card-title fw-bold text-white fs-4 mb-0">Tiến độ xử lý thương hiệu</h2>
                <span class="d-block fs-8 mt-1" style="color:rgba(255,255,255,0.86)">Biến động ${data.days} ngày · ${(data.daily || []).reduce((acc, d) => acc + (d.casesCreated || d.posts || 0), 0)} mới · ${(data.daily || []).reduce((acc, d) => acc + (d.casesResolved || 0), 0)} đã xong</span>
              </div>
              <a href="/crm" data-nav="crm" class="btn btn-sm btn-icon flex-shrink-0" style="background:rgba(255,255,255,0.2);color:#fff" title="Mở danh sách vấn đề" aria-label="Mở danh sách vấn đề">
                ${ki('category', 'fs-4 text-white', 4)}
              </a>
            </div>
            <div class="card-body p-0 d-flex flex-column justify-content-between">
              <div class="bt-mixed12-chart-band">
                <div id="bt_mixed_widget_12_chart" style="height: 176px;"></div>
              </div>
              <div class="bt-mixed12-stats-shell">
                <div class="row g-3">
                  <div class="col-6">
                    <a href="/brands" data-nav="brands" class="bt-mixed12-stat-tile is-primary">
                      <span class="d-flex align-items-center justify-content-between gap-2">
                        <span class="bt-mixed12-stat-label">Thương hiệu</span>
                        ${ki('briefcase', 'fs-4 text-primary flex-shrink-0', 2)}
                      </span>
                      <span class="bt-mixed12-stat-value">${data.brandsCount}</span>
                    </a>
                  </div>
                  <div class="col-6">
                    <a href="/crm" data-nav="crm" class="bt-mixed12-stat-tile is-danger">
                      <span class="d-flex align-items-center justify-content-between gap-2">
                        <span class="bt-mixed12-stat-label">Vấn đề mở</span>
                        ${ki('abstract-26', 'fs-4 text-danger flex-shrink-0', 2)}
                      </span>
                      <span class="bt-mixed12-stat-value">${data.openCases}</span>
                    </a>
                  </div>
                  <div class="col-6">
                    <a href="/crm" data-nav="crm" class="bt-mixed12-stat-tile is-warning">
                      <span class="d-flex align-items-center justify-content-between gap-2">
                        <span class="bt-mixed12-stat-label">Việc quá hạn</span>
                        ${ki('time', 'fs-4 text-warning flex-shrink-0', 2)}
                      </span>
                      <span class="bt-mixed12-stat-value ${data.overdueActions > 0 ? 'is-overdue' : ''}">${data.overdueActions}</span>
                    </a>
                  </div>
                  <div class="col-6">
                    <a href="/crm" data-nav="crm" class="bt-mixed12-stat-tile is-success" title="Hồ sơ đã giải quyết trong 30 ngày gần đây">
                      <span class="d-flex align-items-center justify-content-between gap-2">
                        <span class="bt-mixed12-stat-label">Đã xử lý</span>
                        ${ki('verify', 'fs-4 text-success flex-shrink-0', 2)}
                      </span>
                      <span class="bt-mixed12-stat-value">${data.resolvedCases30d}</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Col 2: Mixed Widget 5 (Demo 10 Trends Smooth Area Chart + Top Sources) -->
        <div class="col-xl-4">
          <div class="card card-xl-stretch h-100">
            <div class="card-header border-0 py-4 d-flex align-items-center justify-content-between flex-nowrap gap-2">
              <div class="min-w-0 flex-grow-1">
                <h2 class="card-label fw-bold fs-4 mb-1">Xu hướng phản hồi</h2>
                <span class="text-muted fw-semibold fs-8 d-block text-truncate">${totalFeedback.toLocaleString('vi-VN')} nội dung khả dụng (${data.days} ngày)</span>
              </div>
              <a href="/conversations" data-nav="conversations" class="secondary flex-shrink-0 text-nowrap" aria-label="Mở thư viện phản hồi">Xem nguồn</a>
            </div>
            <div class="card-body d-flex flex-column justify-content-between pt-2">
              <div id="bt_mixed_widget_5_chart" style="height: 155px;"></div>
              <div class="d-grid gap-4 mt-4">
                ${topSources.length ? topSources.map((s) => `
                  <div class="d-flex align-items-center justify-content-between gap-2">
                    <div class="d-flex align-items-center gap-3 min-w-0">
                      <div class="symbol symbol-45px flex-shrink-0">
                        <span class="symbol-label bg-light">
                          <img src="${SOURCE_ICONS[s.source] || '/assets/media/svg/misc/infography.svg'}" class="h-25px" alt="" />
                        </span>
                      </div>
                      <div class="min-w-0">
                        <a href="/conversations" data-nav="conversations" class="fw-bold text-decoration-none d-block text-truncate" style="color:var(--bt-d10-text)">${esc(s.source.toUpperCase())}</a>
                        <span class="text-muted d-block">${s.posts} bài đăng · ${s.comments} bình luận</span>
                      </div>
                    </div>
                    <span class="badge badge-light-primary bt-tnum flex-shrink-0">${s.posts + s.comments} mẫu</span>
                  </div>
                `).join('') : `
                  <div class="p-4 rounded border text-center">
                    <p class="text-muted mb-2">Chưa có phản hồi nào được thu thập trong kho của bạn.</p>
                    <a href="/collect" data-nav="collect" class="btn btn-sm btn-primary">Thu thập phản hồi đầu tiên</a>
                  </div>
                `}
              </div>
            </div>
          </div>
        </div>

        <!-- Col 3: List Widget 5 (Demo 10 Activities Timeline with .timeline-label) -->
        <div class="col-xl-4">
          <div class="card card-xl-stretch h-100">
            <div class="card-header border-0 py-4 d-flex align-items-center justify-content-between flex-nowrap gap-2">
              <div class="min-w-0 flex-grow-1">
                <h2 class="fw-bold fs-4 mb-1">Nhật ký xử lý CRM</h2>
                <span class="text-muted fw-semibold fs-8 d-block text-truncate">${data.totalEvidence} bằng chứng · ${data.doneActions}/${data.totalActions} hành động hoàn tất</span>
              </div>
              <a href="/crm" data-nav="crm" class="secondary flex-shrink-0 text-nowrap">Mở CRM</a>
            </div>
            <div class="card-body pt-2">
              ${activities.length ? `
                <div class="timeline-label">
                  ${activities.slice(0, 7).map((act) => {
                    const tone = act.kind === 'CaseResolved' || act.kind === 'ActionDone' ? 'success'
                      : act.kind === 'BrandCaseCreated' ? 'danger'
                      : act.kind === 'EvidenceAdded' ? 'info' : 'primary';
                    return `
                      <div class="timeline-item mb-4 d-flex align-items-start gap-3">
                        <div class="fw-bold flex-shrink-0" style="width:48px;color:var(--bt-d10-text)">${esc(fmtTimeHm(act.createdUtc))}</div>
                        <span class="bullet bullet-dot bg-${tone} mt-2 flex-shrink-0" style="width:10px;height:10px"></span>
                        <div class="flex-grow-1 min-w-0">
                          <a href="/crm/cases/${encodeURIComponent(act.caseId)}" data-nav="crm/cases/${esc(act.caseId)}" class="fw-bold text-decoration-none d-block bt-clamp-2" style="color:var(--bt-d10-text)">
                            ${esc(ACTIVITY_LABELS[act.kind] || act.kind)} · ${esc(act.brandName)}
                          </a>
                          <span class="text-muted d-block bt-clamp-2">${esc(act.summary || act.caseTitle)}</span>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : `
                <div class="p-5 rounded border text-center">
                  <p class="text-muted mb-2">Chưa có hoạt động xử lý hồ sơ nào được ghi nhận.</p>
                  <a href="/brands" data-nav="brands" class="secondary">Khởi tạo thương hiệu &amp; vấn đề →</a>
                </div>
              `}
            </div>
          </div>
        </div>
      </div>

      <!-- ROW 2: List Widget 3 (Todo Actions) + Tables Widget 9 (Brand Statistics & Progress) -->
      <div class="row g-5 g-xl-8 mb-5">
        <!-- Col 1: List Widget 3 (Todo & Upcoming Actions) -->
        <div class="col-xl-4">
          <div class="card card-xl-stretch h-100">
            <div class="card-header border-0 py-5 d-flex align-items-center justify-content-between">
              <div>
                <h2 class="card-title fw-bold fs-4 mb-1">Hành động cần thực hiện</h2>
                <span class="text-muted fw-semibold d-block">${data.dueSoonActions} việc đến hạn trong 7 ngày tới</span>
              </div>
              <a href="/crm" data-nav="crm" class="secondary">Tất cả</a>
            </div>
            <div class="card-body pt-2 d-grid gap-4">
              ${actions.length ? actions.slice(0, 6).map((a) => {
                const barTone = a.isOverdue ? 'danger' : a.priority === 'Critical' || a.priority === 'Urgent' || a.priority === 'High' ? 'warning' : 'success';
                return `
                  <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
                    <div class="d-flex align-items-center gap-3 flex-grow-1 min-w-0">
                      <span class="bullet bullet-vertical h-40px bg-${barTone} flex-shrink-0"></span>
                      <div class="flex-grow-1 min-w-0">
                        <a href="/crm/cases/${encodeURIComponent(a.caseId)}" data-nav="crm/cases/${esc(a.caseId)}" class="fw-bold text-decoration-none d-block bt-clamp-2" style="color:var(--bt-d10-text)">${esc(a.title)}</a>
                        <span class="text-muted d-block bt-clamp-2">${esc(a.brandName)} · Hạn: <strong class="${a.isOverdue ? 'crm-cell-due is-overdue' : ''}">${esc(fmtShortDate(a.dueDate))}</strong></span>
                      </div>
                    </div>
                    <span class="badge badge-light-${barTone} flex-shrink-0">${esc(PRIORITY_LABELS[a.priority] || a.priority || 'Bình thường')}</span>
                  </div>
                `;
              }).join('') : `
                <div class="p-5 rounded border text-center">
                  <p class="text-muted mb-0">Không có hành động nào đang tồn đọng.</p>
                </div>
              `}
            </div>
          </div>
        </div>

        <!-- Col 2: Tables Widget 9 (Brands Directory & Action Progress) -->
        <div class="col-xl-8">
          <div class="card card-xl-stretch h-100">
            <div class="card-header border-0 pt-5 d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div>
                <h2 class="card-label fw-bold fs-4 mb-1">Thương hiệu đang theo dõi &amp; Tiến độ xử lý</h2>
                <span class="text-muted fw-semibold d-block">${data.brandsCount} hồ sơ thương hiệu · ${data.trackedTopics} chủ đề theo dõi định kỳ</span>
              </div>
              <a href="/brands" data-nav="brands" class="btn btn-sm btn-primary">${ki('plus-square', 'fs-4 text-white me-1', 3)}Quản lý thương hiệu</a>
            </div>
            <div class="card-body py-3">
              ${brands.length ? `
                <div class="table-responsive">
                  <table class="table table-row-dashed align-middle gs-0 gy-4 bt-dash-brands-table">
                    <thead>
                      <tr>
                        <th scope="col" class="text-nowrap">Thương hiệu</th>
                        <th scope="col" class="text-nowrap">Phân loại</th>
                        <th scope="col" class="text-nowrap">Hồ sơ vấn đề</th>
                        <th scope="col" class="text-nowrap">Tiến độ</th>
                        <th scope="col" class="text-end text-nowrap">Mở</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${brands.map((b) => {
                        const pct = typeof b.progressPercent === 'number'
                          ? b.progressPercent
                          : (b.totalActions > 0 ? Math.round((b.doneActions * 100) / b.totalActions) : 0);
                        return `
                        <tr>
                          <td style="min-width:145px">
                            <div class="d-flex align-items-center gap-2">
                              <div class="symbol symbol-35px flex-shrink-0">
                                <span class="symbol-label bg-light-primary fw-bold text-primary">${esc(((b.name || 'B').trim()[0] || 'B').toUpperCase())}</span>
                              </div>
                              <div class="min-w-0">
                                <a href="/brands" data-nav="brands" class="fw-bold text-decoration-none d-block text-truncate" style="max-width:130px;color:var(--bt-d10-text)">${esc(b.name)}</a>
                                ${b.website ? `<span class="text-muted fs-8 d-block text-truncate" style="max-width:130px">${esc(b.website.replace(/^https?:\/\//, ''))}</span>` : `<span class="text-muted fs-8 d-block">Chưa gắn website</span>`}
                              </div>
                            </div>
                          </td>
                          <td class="text-nowrap"><span class="badge badge-light">${esc(KIND_LABELS[b.kind] || b.kind)}</span></td>
                          <td class="text-nowrap">
                            <span class="fw-bold d-block bt-tnum">${b.openCases || 0} đang mở</span>
                            <span class="text-muted fs-8 d-block bt-tnum">${b.resolvedCases || 0} đã xong</span>
                          </td>
                          <td style="min-width:104px">
                            <div class="d-flex justify-content-between mb-1 fs-8">
                              <span class="text-muted fw-bold bt-tnum">${pct}%</span>
                              <span class="text-muted bt-tnum">${b.doneActions || 0}/${b.totalActions || 0}</span>
                            </div>
                            <div class="progress h-6px w-100">
                              <div class="progress-bar ${pct >= 80 ? 'bg-success' : pct >= 40 ? 'bg-primary' : 'bg-warning'}" role="progressbar" style="width:${pct}%" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"></div>
                            </div>
                          </td>
                          <td class="text-end text-nowrap">
                            <a href="/crm" data-nav="crm" class="secondary bt-icon-action-btn" aria-label="Xem hồ sơ ${esc(b.name)}" title="Mở hồ sơ CRM của ${esc(b.name)}">${ki('arrow-right', 'fs-4', 2)}</a>
                          </td>
                        </tr>
                      `;}).join('')}
                    </tbody>
                  </table>
                </div>
              ` : `
                <div class="p-6 rounded border text-center my-3">
                  <h3 class="fs-5 fw-bold mb-2">Bắt đầu với thương hiệu đầu tiên của bạn</h3>
                  <p class="text-muted mb-4">Tạo hồ sơ doanh nghiệp, sản phẩm hoặc thương hiệu cá nhân để thu gom phản hồi và theo dõi giải pháp cải thiện.</p>
                  <a href="/brands" data-nav="brands" class="btn btn-primary">Mở danh bạ thương hiệu →</a>
                </div>
              `}
            </div>
          </div>
        </div>
      </div>

      <!-- ROW 3: List Widget 2 (Recent Threads) + List Widget 6 (Signals/Alerts) + Stage Distribution Chart -->
      <div class="row g-5 g-xl-8 mb-5">
        <!-- Col 1: List Widget 2 (Recent Collected Threads) -->
        <div class="col-xl-4">
          <div class="card card-xl-stretch h-100">
            <div class="card-header border-0 py-5 d-flex align-items-center justify-content-between">
              <h2 class="card-title fw-bold fs-4 mb-0">Hội thoại mới thu thập</h2>
              <a href="/conversations" data-nav="conversations" class="secondary">Thư viện</a>
            </div>
            <div class="card-body pt-2 d-grid gap-4">
              ${threads.length ? threads.slice(0, 5).map((t) => `
                <div class="d-flex align-items-center gap-3">
                  <div class="symbol symbol-40px flex-shrink-0">
                    <span class="symbol-label bg-light">
                      <img src="${SOURCE_ICONS[t.source] || '/assets/media/svg/misc/infography.svg'}" class="h-20px" alt="" />
                    </span>
                  </div>
                  <div class="flex-grow-1 min-w-0">
                    <a href="/threads/${encodeURIComponent(t.id)}" data-open-thread="${esc(t.id)}" class="fw-bold text-decoration-none d-block bt-clamp-2" style="color:var(--bt-d10-text)">${esc(t.title)}</a>
                    <span class="text-muted d-block bt-clamp-2">${esc(t.source.toUpperCase())}${t.community ? ' · ' + esc(t.community) : ''} · ${t.commentCount} bình luận</span>
                  </div>
                </div>
              `).join('') : `
                <div class="p-4 rounded border text-center">
                  <p class="text-muted mb-2">Chưa có bài viết hoặc video công khai nào trong thư viện.</p>
                  <a href="/collect" data-nav="collect" class="secondary">Thu thập mới →</a>
                </div>
              `}
            </div>
          </div>
        </div>

        <!-- Col 2: List Widget 6 (Operational Signals & Attention Items) -->
        <div class="col-xl-4">
          <div class="card card-xl-stretch h-100">
            <div class="card-header border-0 py-5">
              <h2 class="card-title fw-bold fs-4 mb-0">Tín hiệu cần chú ý</h2>
            </div>
            <div class="card-body pt-0 d-grid gap-3">
              ${alerts.length ? alerts.map((al) => {
                const tone = al.tone || al.severity || 'info';
                const rawRoute = String(al.targetRoute || al.route || '/crm');
                const href = rawRoute.startsWith('/') ? rawRoute : '/' + rawRoute;
                return `
                <div class="d-flex align-items-start gap-3 p-4 rounded border" style="background:var(--bt-d10-subtle)">
                  <span class="badge badge-light-${esc(tone)} flex-shrink-0 mt-1">${tone === 'danger' ? 'Khẩn' : tone === 'warning' ? 'Chú ý' : 'Thông tin'}</span>
                  <div class="flex-grow-1 min-w-0">
                    <a href="${esc(href)}" data-nav="${esc(href.replace(/^\//, ''))}" class="fw-bold text-decoration-none d-block text-break" style="color:var(--bt-d10-text)">${esc(al.title)}</a>
                    <span class="text-muted d-block mt-1 text-break">${esc(al.detail)}</span>
                  </div>
                </div>
              `;}).join('') : `
                <div class="p-4 rounded border text-center">
                  <p class="text-muted mb-0">Mọi hạng mục theo dõi đều đang trong ngưỡng ổn định.</p>
                </div>
              `}
            </div>
          </div>
        </div>

        <!-- Col 3: Charts Widget (CRM Stage & Research Breakdown) -->
        <div class="col-xl-4">
          <div class="card card-xl-stretch h-100">
            <div class="card-header border-0 py-5">
              <div>
                <h2 class="card-label fw-bold fs-4 mb-1">Phân bố giai đoạn vấn đề</h2>
                <span class="text-muted fw-semibold d-block">${data.totalCases} hồ sơ CRM · ${data.savedAnswers} báo cáo phân tích đã lưu</span>
              </div>
            </div>
            <div class="card-body d-flex flex-column justify-content-between pt-0">
              <div id="bt_stage_donut_chart" style="min-height: 200px;"></div>
              <div class="d-flex flex-wrap justify-content-between gap-2 pt-3 border-top">
                ${['New', 'InProgress', 'Waiting', 'Resolved'].map((st) => {
                  const found = (data.stages || []).find((x) => (x.name || x.stage) === st);
                  return `<span class="badge badge-light">${esc(STAGE_LABELS[st])}: ${found ? found.count : 0}</span>`;
                }).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ROW 4: Demo 10 Calendar Widget 1 (#kt_calendar_widget_1) -->
      <div class="card mb-4">
        <div class="card-header py-5 d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h2 class="card-label fw-bold fs-4 mb-1">Lịch hạn xử lý Vấn đề &amp; Hành động (CRM Calendar)</h2>
            <span class="text-muted fw-semibold d-block">${(calData?.events || []).length} mốc hạn xử lý được gắn ngày trong không gian riêng của bạn</span>
          </div>
          <a href="/crm" data-nav="crm" class="btn btn-sm btn-primary">Quản lý trên bảng Kanban →</a>
        </div>
        <div class="card-body">
          <div id="kt_calendar_widget_1"></div>
        </div>
      </div>
      `}

      <!-- Event Preview Modal -->
      <div id="bt-calendar-event-modal" class="bt-d10-drawer-backdrop d-flex align-items-center justify-content-center p-4" hidden>
        <div class="card w-100" style="max-width: 520px;" role="dialog" aria-modal="true" aria-labelledby="bt-cal-modal-title">
          <div class="card-header d-flex align-items-center justify-content-between">
            <h3 id="bt-cal-modal-title" class="fs-4 fw-bold mb-0">Chi tiết mốc hạn xử lý</h3>
            <button type="button" id="bt-cal-modal-close" class="secondary" aria-label="Đóng hộp thoại lịch">Đóng</button>
          </div>
          <div class="card-body" id="bt-cal-modal-body"></div>
        </div>
      </div>
    `;

    // Bind dashboard perspective tabs, period buttons, day pills & refresh
    root.querySelectorAll('[data-dash-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeDashTab = btn.dataset.dashTab || 'executive';
        renderDashboard(data, calData, st);
      });
    });
    root.querySelectorAll('[data-proj-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeProjectDayIdx = Number(btn.dataset.projDay) || 0;
        renderDashboard(data, calData, st);
      });
    });
    root.querySelectorAll('[data-dash-days]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeDays = Number(btn.dataset.dashDays) || 14;
        void loadDashboardAndLauncher(true);
      });
    });
    root.querySelector('#bt-dash-refresh-btn')?.addEventListener('click', () => void loadDashboardAndLauncher(true));
    root.querySelectorAll('[data-open-thread]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        if (typeof window.openThread === 'function') window.perform(() => window.openThread(link.dataset.openThread));
      });
    });
    root.querySelector('#bt-cal-modal-close')?.addEventListener('click', () => {
      const m = document.getElementById('bt-calendar-event-modal');
      if (m) m.hidden = true;
    });

    mountDashboardCharts(data);
    mountDashboardCalendar(calData?.events || []);
  }

  function fmtDm(iso) {
    if (!iso || typeof iso !== 'string') return '';
    const parts = iso.slice(0, 10).split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}` : iso.slice(5);
  }

  function bucketDailySeries(daily, maxBuckets) {
    if (!Array.isArray(daily) || daily.length === 0) return [];
    if (daily.length <= maxBuckets) {
      return daily.map((d) => ({
        label: fmtDm(d.date),
        rangeLabel: fmtDm(d.date),
        posts: Number(d.posts) || 0,
        comments: Number(d.comments) || 0,
        casesCreated: Number(d.casesCreated) || 0,
        casesResolved: Number(d.casesResolved) || 0,
        answers: Number(d.answers) || 0
      }));
    }
    const buckets = [];
    const size = daily.length / maxBuckets;
    for (let i = 0; i < maxBuckets; i += 1) {
      const start = Math.floor(i * size);
      const end = i === maxBuckets - 1 ? daily.length : Math.floor((i + 1) * size);
      const slice = daily.slice(start, Math.max(start + 1, end));
      const first = slice[0];
      const last = slice[slice.length - 1];
      buckets.push({
        label: fmtDm(last.date),
        rangeLabel: slice.length > 1 ? `${fmtDm(first.date)} – ${fmtDm(last.date)}` : fmtDm(first.date),
        posts: slice.reduce((a, x) => a + (Number(x.posts) || 0), 0),
        comments: slice.reduce((a, x) => a + (Number(x.comments) || 0), 0),
        casesCreated: slice.reduce((a, x) => a + (Number(x.casesCreated) || 0), 0),
        casesResolved: slice.reduce((a, x) => a + (Number(x.casesResolved) || 0), 0),
        answers: slice.reduce((a, x) => a + (Number(x.answers) || 0), 0)
      });
    }
    return buckets;
  }

  function mountDashboardCharts(data) {
    if (typeof window.ApexCharts !== 'function') return;
    const daily = data.daily || [];
    const dark = isDark();
    const axisColor = dark ? '#b5b7c8' : '#4b5675';
    const gridColor = dark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.25)';

    // 1. Mixed Widget 12 Bar Chart (Bucketed to max 7 clean bars for crisp proportions on 7/14/30d)
    const el12 = document.getElementById('bt_mixed_widget_12_chart');
    if (el12) {
      const buckets12 = bucketDailySeries(daily, 7);
      const createdSeries = buckets12.map((b) => b.casesCreated || b.posts || 0);
      const resolvedSeries = buckets12.map((b) => b.casesResolved || 0);
      const hasAnyActivity = createdSeries.some((v) => v > 0) || resolvedSeries.some((v) => v > 0);
      if (!buckets12.length || !hasAnyActivity) {
        el12.innerHTML = `<div class="d-flex flex-column align-items-center justify-content-center h-100 text-center px-4" style="color:rgba(255,255,255,0.88)"><span class="fw-bold fs-6 mb-1">Chưa có biến động mới</span><span class="fs-8" style="color:rgba(255,255,255,0.75)">Dữ liệu hồ sơ &amp; phản hồi ${data.days || 14} ngày qua đang ổn định</span></div>`;
      } else {
        const c12 = new window.ApexCharts(el12, {
          series: [
            { name: 'Hồ sơ / Phản hồi mới', data: createdSeries },
            { name: 'Đã giải quyết', data: resolvedSeries }
          ],
          chart: { type: 'bar', height: 176, toolbar: { show: false }, fontFamily: 'Inter, sans-serif' },
          plotOptions: { bar: { horizontal: false, columnWidth: '54%', borderRadius: 5, borderRadiusApplication: 'end' } },
          stroke: { show: false },
          dataLabels: { enabled: false },
          legend: { show: false },
          colors: ['#ffffff', 'rgba(255,255,255,0.42)'],
          grid: {
            borderColor: 'rgba(255,255,255,0.18)',
            strokeDashArray: 4,
            xaxis: { lines: { show: false } },
            yaxis: { lines: { show: true } },
            padding: { top: -8, right: 8, bottom: 0, left: 4 }
          },
          xaxis: {
            categories: buckets12.map((b) => b.label),
            axisBorder: { show: false },
            axisTicks: { show: false },
            labels: {
              rotate: 0,
              style: { colors: 'rgba(255,255,255,0.88)', fontSize: '11px', fontWeight: 600 }
            }
          },
          yaxis: {
            min: 0,
            forceNiceScale: true,
            tickAmount: 3,
            labels: {
              style: { colors: 'rgba(255,255,255,0.78)', fontSize: '11px' },
              formatter: (v) => String(Math.round(v))
            }
          },
          tooltip: {
            theme: dark ? 'dark' : 'light',
            x: {
              formatter: (_val, opts) => buckets12[opts.dataPointIndex]?.rangeLabel || ''
            }
          }
        });
        c12.render();
        chartInstances.push(c12);
      }
    }

    // 2. Mixed Widget 5 Smooth Area Chart (Posts + Comments)
    const el5 = document.getElementById('bt_mixed_widget_5_chart');
    if (el5) {
      const buckets5 = bucketDailySeries(daily, 10);
      const c5 = new window.ApexCharts(el5, {
        series: [
          { name: 'Bình luận & phản hồi', data: buckets5.map((b) => b.comments + b.posts) }
        ],
        chart: { type: 'area', height: 155, toolbar: { show: false }, sparkline: { enabled: true }, fontFamily: 'Inter, sans-serif' },
        stroke: { curve: 'smooth', width: 2.5 },
        fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.3, opacityTo: 0.02, stops: [0, 95, 100] } },
        colors: ['#7239ea'],
        grid: { padding: { top: 10, bottom: 4, left: 2, right: 2 } },
        xaxis: { categories: buckets5.map((b) => b.rangeLabel) },
        tooltip: { theme: dark ? 'dark' : 'light' }
      });
      c5.render();
      chartInstances.push(c5);
    }

    // 3. Stage Donut Chart
    const elDonut = document.getElementById('bt_stage_donut_chart');
    if (elDonut) {
      const stageOrder = ['New', 'InProgress', 'Waiting', 'Resolved'];
      const counts = stageOrder.map((st) => (data.stages || []).find((x) => (x.name || x.stage) === st)?.count || 0);
      const total = counts.reduce((a, b) => a + b, 0);
      if (total === 0) {
        elDonut.innerHTML = `<div class="d-flex align-items-center justify-content-center h-100 text-muted py-8">Chưa có hồ sơ vấn đề để vẽ biểu đồ tỷ trọng.</div>`;
      } else {
        const cDonut = new window.ApexCharts(elDonut, {
          series: counts,
          labels: stageOrder.map((st) => STAGE_LABELS[st]),
          chart: { type: 'donut', height: 210, fontFamily: 'Inter, sans-serif' },
          colors: ['#64748b', '#009ef7', '#f59e0b', '#16a34a'],
          legend: { position: 'bottom', labels: { colors: axisColor } },
          dataLabels: { enabled: false },
          tooltip: { theme: dark ? 'dark' : 'light' }
        });
        cDonut.render();
        chartInstances.push(cDonut);
      }
    }

    // 4. Projects Card Widget 17 Mini Action Ring
    const el17 = document.getElementById('bt_card_widget_17_chart');
    if (el17) {
      const done = data.doneActions || 0;
      const overdue = data.overdueActions || 0;
      const pending = Math.max(0, (data.totalActions || 0) - done - overdue);
      const ringSeries = (done + overdue + pending) > 0 ? [done, pending, overdue] : [1, 0, 0];
      const c17 = new window.ApexCharts(el17, {
        series: ringSeries,
        labels: ['Hoàn tất', 'Đang làm', 'Quá hạn'],
        chart: { type: 'donut', height: 76, width: 76, sparkline: { enabled: true } },
        colors: ['#16a34a', '#1d4ed8', '#dc2626'],
        stroke: { width: 0 },
        plotOptions: { pie: { donut: { size: '68%' } } },
        tooltip: { enabled: false }
      });
      c17.render();
      chartInstances.push(c17);
    }

    // 5. Website Analytics Chart Widget 27 (Corpus Composition Bar)
    const elWa27 = document.getElementById('bt_wa_chart_27');
    if (elWa27) {
      const cWa27 = new window.ApexCharts(elWa27, {
        series: [{
          name: 'Số lượng',
          data: [data.storedPosts || 0, data.storedComments || 0, data.totalEvidence || 0, data.savedAnswers || 0]
        }],
        chart: { type: 'bar', height: 255, toolbar: { show: false }, fontFamily: 'Inter, sans-serif' },
        plotOptions: { bar: { horizontal: true, borderRadius: 6, barHeight: '52%', distributed: true } },
        colors: ['#1d4ed8', '#7c3aed', '#0ea5e9', '#16a34a'],
        dataLabels: { enabled: false },
        legend: { show: false },
        grid: { borderColor: gridColor, strokeDashArray: 4 },
        xaxis: {
          categories: ['Bài viết gốc', 'Bình luận', 'Bằng chứng CRM', 'Báo cáo AI'],
          labels: { style: { colors: axisColor, fontSize: '11px' } }
        },
        yaxis: { labels: { style: { colors: axisColor, fontWeight: 600, fontSize: '12px' } } },
        tooltip: { theme: dark ? 'dark' : 'light' }
      });
      cWa27.render();
      chartInstances.push(cWa27);
    }

    // 6. Website Analytics Chart Widget 28 (Daily Research & Collection Area)
    const elWa28 = document.getElementById('bt_wa_chart_28');
    if (elWa28) {
      const buckets28 = bucketDailySeries(daily, 6);
      const cWa28 = new window.ApexCharts(elWa28, {
        series: [
          { name: 'Phản hồi thu thập', data: buckets28.map((b) => b.posts + b.comments) },
          { name: 'Báo cáo tổng hợp', data: buckets28.map((b) => b.answers) }
        ],
        chart: { type: 'area', height: 255, toolbar: { show: false }, fontFamily: 'Inter, sans-serif' },
        stroke: { curve: 'smooth', width: 2.5 },
        colors: ['#0ea5e9', '#16a34a'],
        dataLabels: { enabled: false },
        fill: { type: 'gradient', gradient: { opacityFrom: 0.32, opacityTo: 0.03 } },
        grid: { borderColor: gridColor, strokeDashArray: 4 },
        xaxis: {
          categories: buckets28.map((b) => b.label),
          labels: { rotate: 0, style: { colors: axisColor, fontSize: '11px' } }
        },
        yaxis: {
          min: 0,
          forceNiceScale: true,
          labels: { style: { colors: axisColor, fontSize: '11px' }, formatter: (v) => String(Math.round(v)) }
        },
        legend: { position: 'bottom', labels: { colors: axisColor } },
        tooltip: {
          theme: dark ? 'dark' : 'light',
          x: { formatter: (_val, opts) => buckets28[opts.dataPointIndex]?.rangeLabel || '' }
        }
      });
      cWa28.render();
      chartInstances.push(cWa28);
    }

    // 7. Marketing & Social Chart Widget 1 (Posts vs Comments Grouped Column)
    const elMkt1 = document.getElementById('bt_mkt_chart_1');
    if (elMkt1) {
      const bucketsMkt = bucketDailySeries(daily, 10);
      const cMkt1 = new window.ApexCharts(elMkt1, {
        series: [
          { name: 'Bài đăng gốc', data: bucketsMkt.map((b) => b.posts) },
          { name: 'Bình luận phản hồi', data: bucketsMkt.map((b) => b.comments) }
        ],
        chart: { type: 'bar', height: 320, toolbar: { show: false }, fontFamily: 'Inter, sans-serif' },
        plotOptions: { bar: { horizontal: false, columnWidth: '58%', borderRadius: 5, borderRadiusApplication: 'end' } },
        stroke: { show: false },
        colors: ['#1d4ed8', '#16a34a'],
        dataLabels: { enabled: false },
        grid: { borderColor: gridColor, strokeDashArray: 4 },
        xaxis: {
          categories: bucketsMkt.map((b) => b.label),
          labels: { rotate: 0, style: { colors: axisColor, fontSize: '11px' } }
        },
        yaxis: {
          min: 0,
          forceNiceScale: true,
          labels: { style: { colors: axisColor, fontSize: '11px' }, formatter: (v) => String(Math.round(v)) }
        },
        legend: { position: 'top', labels: { colors: axisColor } },
        tooltip: {
          theme: dark ? 'dark' : 'light',
          x: { formatter: (_val, opts) => bucketsMkt[opts.dataPointIndex]?.rangeLabel || '' }
        }
      });
      cMkt1.render();
      chartInstances.push(cMkt1);
    }
  }

  function mountDashboardCalendar(events) {
    const calEl = document.getElementById('kt_calendar_widget_1');
    if (!calEl) return;
    if (!window.FullCalendar?.Calendar) {
      calEl.innerHTML = `<p class="text-muted mb-0">Danh sách hạn xử lý: ${events.length} sự kiện.</p>`;
      return;
    }

    const fcEvents = events.map((ev) => ({
      id: ev.id,
      title: `${ev.kind === 'action' ? 'Việc: ' : 'Hồ sơ: '}${ev.title} (${ev.brandName})`,
      start: ev.date,
      allDay: true,
      className: ev.isOverdue ? 'bg-danger text-white border-0 px-2' : ev.kind === 'action' ? 'bg-primary text-white border-0 px-2' : 'bg-success text-white border-0 px-2',
      extendedProps: ev
    }));

    calendarInstance = new window.FullCalendar.Calendar(calEl, {
      headerToolbar: {
        left: 'prev,next today',
        center: 'title',
        right: 'dayGridMonth,listMonth'
      },
      locale: 'vi',
      buttonText: { today: 'Hôm nay', month: 'Tháng', list: 'Danh sách' },
      initialView: 'dayGridMonth',
      height: 540,
      events: fcEvents,
      eventClick(info) {
        info.jsEvent.preventDefault();
        const ev = info.event.extendedProps;
        const modal = document.getElementById('bt-calendar-event-modal');
        const body = document.getElementById('bt-cal-modal-body');
        if (!modal || !body) return;
        body.innerHTML = `
          <div class="d-grid gap-3">
            <div>
              <span class="badge badge-light-${ev.isOverdue ? 'danger' : 'primary'} mb-2">${ev.kind === 'action' ? 'Hành động kiểm chứng' : 'Hồ sơ vấn đề'} · ${esc(ev.stageOrStatus)}</span>
              <h4 class="fs-4 fw-bold mb-1">${esc(ev.title)}</h4>
              <p class="text-muted mb-0">Thương hiệu: <strong>${esc(ev.brandName)}</strong> · Hạn xử lý: <strong>${esc(fmtShortDate(ev.date))}</strong></p>
            </div>
            ${ev.description ? `<p class="mb-0">${esc(ev.description)}</p>` : ''}
            <div class="d-flex justify-content-end gap-2 pt-3 border-top">
              <a href="/crm/cases/${encodeURIComponent(ev.caseId)}" data-nav="crm/cases/${esc(ev.caseId)}" class="btn btn-primary" id="bt-cal-open-case">Mở hồ sơ CRM →</a>
            </div>
          </div>
        `;
        body.querySelector('#bt-cal-open-case')?.addEventListener('click', () => { modal.hidden = true; });
        modal.hidden = false;
      }
    });
    calendarInstance.render();
  }

  // ==========================================================================
  // 2. DEMO 10 LAUNCHER (/launcher) — Matches template-dashboard/demo10/dist/index.html
  // ==========================================================================
  function renderLauncher(data) {
    const root = document.getElementById('demo10-launcher-page');
    if (!root) return;
    const d = data || { brandsCount: 0, openCases: 0, overdueActions: 0, storedPosts: 0, storedComments: 0, recentActivities: [] };

    root.innerHTML = `
      <div class="p-6 p-lg-10 rounded-4" style="background: #130061 url('/assets/media/misc/header-bg.png') center/cover no-repeat; color:#fff;">
        <div class="row g-7 align-items-stretch">
          <div class="col-xl-8">
            <div class="mb-6">
              <span class="badge" style="background:rgba(255,255,255,0.16);color:#fff">METRONIC DEMO 10 · WORKSPACE LAUNCHER</span>
              <h2 class="fs-1 fw-bolder text-white mt-2 mb-1">Trung tâm khởi chạy BrandTracker</h2>
              <p class="mb-0" style="color:rgba(255,255,255,0.82)">Chọn nhanh phân hệ công việc từ thu gom phản hồi công khai đến xử lý vấn đề và kiểm chứng giải pháp.</p>
            </div>
            <div class="row g-5">
              <div class="col-md-5">
                <a href="/dashboard" data-nav="dashboard" class="bt-d10-launcher-card h-100 p-6 d-flex flex-column justify-content-between" style="background-color:#7c2ae8;">
                  <div>
                    <h3 class="fs-3 fw-bolder text-uppercase mb-4 text-white">Tổng quan &amp; Chỉ số</h3>
                    <div class="d-grid gap-2 mb-5">
                      <span>▸ ${d.brandsCount} thương hiệu đang quản lý</span>
                      <span>▸ ${d.openCases} vấn đề đang mở</span>
                      <span>▸ Lịch hạn xử lý FullCalendar</span>
                    </div>
                    <span class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;font-weight:700">Vào Dashboard →</span>
                  </div>
                  <img class="mw-100 h-150px mx-auto mt-4" src="/assets/media/illustrations/sigma-1/12.png" alt="" />
                </a>
              </div>
              <div class="col-md-7 d-grid gap-5">
                <div class="row g-5">
                  <div class="col-sm-6">
                    <a href="/brands" data-nav="brands" class="bt-d10-launcher-card p-6 text-center h-100" style="background-color:#c92a42;">
                      <img class="mw-100 h-90px mb-4 mx-auto" src="/assets/media/illustrations/sigma-1/4.png" alt="" />
                      <h4 class="fs-5 fw-bold text-uppercase mb-1 text-white">Thương hiệu &amp; CRM</h4>
                      <span style="color:rgba(255,255,255,0.88)">Hồ sơ, Kanban &amp; kết quả</span>
                    </a>
                  </div>
                  <div class="col-sm-6">
                    <a href="/collect" data-nav="collect" class="bt-d10-launcher-card p-6 text-center h-100" style="background-color:#13794e;">
                      <img class="mw-100 h-90px mb-4 mx-auto" src="/assets/media/illustrations/sigma-1/5.png" alt="" />
                      <h4 class="fs-5 fw-bold text-uppercase mb-1 text-white">Thu thập phản hồi</h4>
                      <span style="color:rgba(255,255,255,0.88)">YouTube, Facebook, TikTok, Reddit</span>
                    </a>
                  </div>
                </div>
                <a href="/explore" data-nav="explore" class="bt-d10-launcher-card p-6 d-flex flex-wrap align-items-center gap-4" style="background-color:#e4e94b;color:#071437 !important;">
                  <img class="mw-100 h-110px" src="/assets/media/illustrations/sigma-1/11.png" alt="" />
                  <div class="flex-grow-1" style="color:#071437">
                    <h3 class="fs-4 fw-bolder text-uppercase mb-2" style="color:#071437 !important">Phân tích &amp; Đồ thị bằng chứng</h3>
                    <p class="mb-3" style="color:#1e293b !important">Tổng hợp vấn đề có trích dẫn gốc, phản chứng và đề xuất cải thiện.</p>
                    <span class="btn btn-sm" style="background:#071437;color:#ffffff !important;font-weight:700">Mở không gian phân tích →</span>
                  </div>
                </a>
              </div>
            </div>
          </div>

          <!-- Demo 10 Launcher Right Sidebar Summary -->
          <div class="col-xl-4">
            <div class="p-6 rounded-4 h-100 d-flex flex-column justify-content-between" style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.16)">
              <div>
                <h3 class="fs-4 fw-bold text-white mb-4">Trạng thái công việc hôm nay</h3>
                <div class="d-grid gap-3 mb-6">
                  <div class="p-4 rounded-3" style="background:rgba(255,255,255,0.1)">
                    <span class="d-block" style="color:rgba(255,255,255,0.78)">Hành động quá hạn</span>
                    <strong class="fs-2 text-white">${d.overdueActions}</strong>
                  </div>
                  <div class="p-4 rounded-3" style="background:rgba(255,255,255,0.1)">
                    <span class="d-block" style="color:rgba(255,255,255,0.78)">Kho phản hồi khả dụng</span>
                    <strong class="fs-2 text-white">${(d.storedPosts || 0) + (d.storedComments || 0)}</strong>
                  </div>
                </div>
                <h4 class="fs-6 fw-bold text-uppercase text-white mb-3">Hoạt động gần nhất</h4>
                <div class="d-grid gap-2">
                  ${(d.recentActivities || []).slice(0, 4).map((a) => `
                    <div class="py-2 border-bottom" style="border-color:rgba(255,255,255,0.14) !important">
                      <div class="fw-semibold text-white">${esc(ACTIVITY_LABELS[a.kind] || a.kind)} · ${esc(a.brandName)}</div>
                      <div style="color:rgba(255,255,255,0.75)">${esc(a.summary || a.caseTitle)}</div>
                    </div>
                  `).join('') || `<p style="color:rgba(255,255,255,0.78)">Chưa ghi nhận hoạt động mới.</p>`}
                </div>
              </div>
              <div class="pt-4 mt-4 border-top" style="border-color:rgba(255,255,255,0.16) !important">
                <a href="/conversations" data-nav="conversations" class="btn btn-light w-100 fw-bold">Mở thư viện hội thoại</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  async function loadDashboardAndLauncher(force = false) {
    const route = document.body.dataset.workspaceRoute || '';
    if (route !== 'dashboard' && route !== 'launcher') return;

    const session = window.businessSession;
    if (session === undefined && document.querySelector('script[src*="business.js"]')) return;
    if (session?.enabled && !session?.user) return;
    if (!force && lastOverview && Date.now() - lastOverviewAt < 1200) {
      if (route === 'dashboard' && !document.getElementById('demo10-dashboard-page')?.children.length) {
        renderDashboard(lastOverview, lastCalendar, lastStatus);
      } else if (route === 'launcher' && !document.getElementById('demo10-launcher-page')?.children.length) {
        renderLauncher(lastOverview);
      }
      return;
    }

    const dashEl = document.getElementById('demo10-dashboard-page');
    if (route === 'dashboard' && dashEl && !lastOverview) {
      if (window.BrandTrackerSkeleton) {
        window.BrandTrackerSkeleton.mount(dashEl, window.BrandTrackerSkeleton.dashboard());
      } else {
        dashEl.innerHTML = `<div class="card card-body py-10 text-center" role="status">Đang tải số liệu tổng quan và lịch xử lý từ máy chủ…</div>`;
      }
    }

    const ticket = ++overviewSeq;
    try {
      const [ov, cal, st] = await Promise.all([
        window.api(`/api/dashboard/overview?days=${activeDays}`),
        session?.enabled === false ? Promise.resolve({ events: [] }) : window.api('/api/crm/calendar').catch(() => ({ events: [] })),
        window.api('/api/status').catch(() => window.sourceStatus || null)
      ]);
      if (ticket !== overviewSeq) return;
      lastOverview = ov;
      lastOverviewAt = Date.now();
      lastCalendar = cal;
      lastStatus = st;
      window.BrandTrackerReactive?.markFresh('dashboard');
      if (document.body.dataset.workspaceRoute === 'dashboard') {
        renderDashboard(ov, cal, st);
        window.BrandTrackerSkeleton?.reveal(dashEl);
      } else if (document.body.dataset.workspaceRoute === 'launcher') {
        renderLauncher(ov);
        window.BrandTrackerSkeleton?.reveal(document.getElementById('demo10-launcher-page'));
      }
    } catch (err) {
      if (ticket !== overviewSeq) return;
      if (route === 'dashboard' && dashEl) {
        dashEl.innerHTML = `
          <div class="card card-body d-grid gap-3">
            <div class="alert alert-danger mb-0" role="alert">${esc(err?.message || 'Chưa tải được bảng tổng quan.')}</div>
            <div><button type="button" class="secondary" id="bt-dash-error-retry">Thử lại</button></div>
          </div>
        `;
        dashEl.querySelector('#bt-dash-error-retry')?.addEventListener('click', () => void loadDashboardAndLauncher(true));
      } else if (route === 'launcher') {
        renderLauncher(null);
      }
    }
  }

  // ==========================================================================
  // 3. DEMO 10 FULL 175-WIDGET LIBRARY (/admin/widgets)
  // ==========================================================================
  async function mountWidgetShowcase(container) {
    if (!container) return;
    container.innerHTML = `<div class="card card-body py-8 text-center" role="status">Đang nạp danh mục 175 biến thể Widget gốc của Metronic Demo 10…</div>`;
    try {
      if (!widgetCatalogCache) {
        const res = await fetch('/assets/demo10-widgets.json');
        if (!res.ok) throw new Error('Không đọc được demo10-widgets.json');
        widgetCatalogCache = await res.json();
      }
      const allWidgets = widgetCatalogCache.widgets || [];
      const families = ['all', ...new Set(allWidgets.map((w) => w.family))];
      let selectedFamily = 'all';
      let query = '';
      let page = 1;
      const pageSize = 18;

      container.innerHTML = `
        <div class="card card-flush mb-6">
          <div class="card-body">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
              <div>
                <span class="badge badge-light-primary mb-2">METRONIC v8.2.0 DEMO 10 · 100% WIDGET CATALOG</span>
                <h2 class="fs-3 fw-bold mb-1">Thư viện toàn bộ ${allWidgets.length} Widget gốc của Demo 10 (M001–M175)</h2>
                <p class="text-muted mb-0">Trích xuất trực tiếp từ <code>template-dashboard/demo10/dist</code>, phân loại theo họ widget và ánh xạ mục tiêu nghiệp vụ BrandTracker.</p>
              </div>
              <input type="search" id="bt-widget-search" name="bt_widget_search" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" class="form-control form-control-solid" style="max-width:300px" placeholder="Tìm mã M001, tên widget, trang…" aria-label="Tìm kiếm trong 175 widget Demo 10" />
            </div>
            <div class="d-flex flex-wrap gap-2" id="bt-widget-family-bar" role="group" aria-label="Lọc theo họ widget"></div>
          </div>
        </div>
        <div class="d-flex align-items-center justify-content-between mb-4">
          <span id="bt-widget-count-label" class="fw-semibold text-muted"></span>
          <div class="d-flex align-items-center gap-2">
            <button type="button" class="secondary" id="bt-widget-prev">← Trang trước</button>
            <span id="bt-widget-page-info" class="fw-bold"></span>
            <button type="button" class="secondary" id="bt-widget-next">Trang sau →</button>
          </div>
        </div>
        <div class="bt-widget-showcase-grid" id="bt-widget-grid"></div>
      `;

      const familyBar = container.querySelector('#bt-widget-family-bar');
      const searchInput = container.querySelector('#bt-widget-search');
      const grid = container.querySelector('#bt-widget-grid');
      const countLabel = container.querySelector('#bt-widget-count-label');
      const pageInfo = container.querySelector('#bt-widget-page-info');
      const prevBtn = container.querySelector('#bt-widget-prev');
      const nextBtn = container.querySelector('#bt-widget-next');

      function paintWidgets() {
        const q = query.trim().toLowerCase();
        const filtered = allWidgets.filter((w) =>
          (selectedFamily === 'all' || w.family === selectedFamily) &&
          (!q || (w.key + ' ' + w.label + ' ' + w.title + ' ' + w.target + ' ' + w.sourceFile).toLowerCase().includes(q))
        );
        const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
        if (page > totalPages) page = totalPages;
        const slice = filtered.slice((page - 1) * pageSize, page * pageSize);

        familyBar.innerHTML = families.map((fam) => {
          const cnt = fam === 'all' ? allWidgets.length : allWidgets.filter((w) => w.family === fam).length;
          return `<button type="button" class="${selectedFamily === fam ? 'btn btn-sm btn-primary' : 'secondary'}" data-fam="${esc(fam)}">${esc(fam.toUpperCase())} (${cnt})</button>`;
        }).join('');
        familyBar.querySelectorAll('[data-fam]').forEach((btn) => {
          btn.onclick = () => { selectedFamily = btn.dataset.fam; page = 1; paintWidgets(); };
        });

        countLabel.textContent = `Hiển thị ${slice.length} / ${filtered.length} biến thể widget`;
        pageInfo.textContent = `Trang ${page}/${totalPages}`;
        prevBtn.disabled = page <= 1;
        nextBtn.disabled = page >= totalPages;

        grid.innerHTML = slice.map((w) => `
          <article class="card card-flush">
            <div class="card-header py-4 d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div>
                <span class="badge badge-light-primary me-2">${esc(w.key)}</span>
                <strong class="fs-6">${esc(w.label)}</strong>
                <span class="text-muted d-block mt-1">${esc(w.target)} · Nguồn: <code>${esc(w.sourceFile)}:${w.line}</code></span>
              </div>
              <span class="badge badge-light">${w.usesCount} nơi dùng</span>
            </div>
            <div class="card-body pt-3">
              <div class="bt-widget-preview-frame">${w.html}</div>
            </div>
          </article>
        `).join('');

        try {
          window.KTMenu?.createInstances?.();
          window.KTWidgets?.init?.();
        } catch {}
      }

      searchInput.oninput = () => { query = searchInput.value; page = 1; paintWidgets(); };
      prevBtn.onclick = () => { if (page > 1) { page--; paintWidgets(); } };
      nextBtn.onclick = () => { page++; paintWidgets(); };
      paintWidgets();
    } catch (e) {
      container.innerHTML = `<div class="alert alert-danger" role="alert">${esc(e?.message || 'Không thể tải danh mục widget Demo 10.')}</div>`;
    }
  }

  Object.assign(window, {
    BrandTrackerDemo10Dashboard: {
      reload: () => loadDashboardAndLauncher(true),
      setTab: (tabId) => {
        activeDashTab = tabId || 'executive';
        if (lastOverview) renderDashboard(lastOverview, lastCalendar, lastStatus);
      }
    },
    BrandTrackerDemo10Showcase: { mount: mountWidgetShowcase }
  });

  window.addEventListener('brandtracker:page', () => {
    void loadDashboardAndLauncher(false);
  });
  window.addEventListener('brandtracker:session-ready', () => {
    void loadDashboardAndLauncher(true);
  });
  window.addEventListener('brandtracker:session-changed', () => {
    lastOverview = null;
    lastCalendar = null;
    lastStatus = null;
    void loadDashboardAndLauncher(true);
  });
  window.addEventListener('studio-theme-change', () => {
    if (document.body.dataset.workspaceRoute === 'dashboard' && lastOverview) {
      renderDashboard(lastOverview, lastCalendar, lastStatus);
    }
  });
})();
