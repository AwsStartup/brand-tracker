/* BrandTracker · 1-Click Quick AI Insight, Post Issue Diagnostics & Corpus Issue Radar
   Connects:
   - GET  /api/threads/{id}/latest-insight   (0 token on thread open: sentiment + ABSA + detected issues + 3-horizon solutions)
   - POST /api/threads/{id}/quick-insight    (1-click thread AI insight)
   - GET  /api/insights/issue-radar          (0 token corpus-wide ABSA + clustered issues + hotspot posts on /explore)
   - POST /api/research/quick-insight        (1-click corpus brand AI insight on /explore)
   All user/source strings rendered via text nodes only (zero XSS). */
(() => {
  'use strict';

  const AREA_LABELS = {
    Product: 'Sản phẩm & Kỹ thuật',
    CustomerSupport: 'Chăm sóc khách hàng & Bảo hành',
    Pricing: 'Giá & Thanh toán · Chính sách',
    Communication: 'Truyền thông & Minh bạch thông tin',
    Operations: 'Vận hành & Giao nhận dịch vụ'
  };

  const AREA_ICONS = {
    Product: ['rocket', 2, 'primary'],
    CustomerSupport: ['messages', 5, 'info'],
    Pricing: ['wallet', 4, 'warning'],
    Communication: ['notification-on', 5, 'success'],
    Operations: ['truck', 5, 'danger']
  };

  const PRIO_MAP = {
    Critical: ['Khẩn cấp', 'danger'],
    High: ['Ưu tiên cao', 'warning'],
    Normal: ['Bình thường', 'primary'],
    Low: ['Theo dõi', 'info']
  };

  function makeKi(iconName, paths = 2, cls = 'fs-3') {
    const ic = document.createElement('i');
    ic.className = `ki-duotone ki-${iconName} ${cls}`;
    ic.setAttribute('aria-hidden', 'true');
    for (let i = 1; i <= paths; i++) {
      const sp = document.createElement('span');
      sp.className = 'path' + i;
      ic.appendChild(sp);
    }
    return ic;
  }

  function makeSymbol(iconName, paths = 2, tone = 'primary', size = 'symbol-35px') {
    const sym = document.createElement('span');
    sym.className = `symbol ${size} flex-shrink-0`;
    sym.setAttribute('aria-hidden', 'true');
    const lbl = document.createElement('span');
    lbl.className = `symbol-label bg-light-${tone} text-${tone}`;
    lbl.appendChild(makeKi(iconName, paths, `fs-3 text-${tone}`));
    sym.appendChild(lbl);
    return sym;
  }

  function areaLabelOf(area) {
    return AREA_LABELS[area] || area || 'Vận hành & Giao nhận dịch vụ';
  }

  function areaIconOf(area) {
    return AREA_ICONS[area] || ['flag', 2, 'warning'];
  }

  function pct(part, total) {
    return total > 0 ? Math.round((Number(part || 0) * 100) / total) : 0;
  }

  function getActorId() {
    return window.businessSession?.user?.id || null;
  }

  function formatActionTitle(act) {
    return act?.title || act?.detail || 'Thực hiện bước cải thiện đề xuất';
  }

  function formatActionDetail(act) {
    return act?.detail || act?.notes || '';
  }

  function formatActionOwner(act) {
    return act?.ownerRole || act?.suggestedRole || '';
  }

  function formatActionMetric(act) {
    return act?.successMetric || act?.verificationMetric || '';
  }

  let findingDetailDialog: HTMLDialogElement | null = null;
  function openFindingDetailModal(finding: any, index: number, answer: any, opts: Record<string, any> = {}) {
    findingDetailDialog?.close();
    findingDetailDialog?.remove();
    const {
      onJumpQuote,
      preferredBrandId,
      focusName = '',
      badgeOriginLabel = 'Đề xuất tham khảo',
      onRunDeepAi = null
    } = opts;
    const pb = finding.playbook || null;

    const dlg = el('dialog', null, 'bt-qi-detail-dialog') as HTMLDialogElement;
    dlg.id = 'bt-finding-detail-modal';
    dlg.setAttribute('aria-label', finding.title || 'Chi tiết kết luận phân tích');
    dlg.addEventListener('click', (ev) => {
      if (ev.target === dlg) { dlg.close(); dlg.remove(); }
    });

    const box = el('div', null, 'bt-qi-detail-box');

    // Header
    const head = el('div', null, 'bt-qi-detail-head');
    const headLeft = el('div', null, 'd-flex align-items-start gap-3 min-w-0 flex-grow-1');
    const numSym = el('span', null, 'symbol symbol-35px flex-shrink-0');
    numSym.setAttribute('aria-hidden', 'true');
    numSym.append(el('span', String(index + 1).padStart(2, '0'), 'symbol-label bg-light-primary text-primary fw-bolder fs-6 bt-tnum'));
    const titleWrap = el('div', null, 'min-w-0 flex-grow-1');
    titleWrap.append(
      el('h3', finding.title || 'Chi tiết phát hiện vấn đề', 'bt-qi-title'),
      el('p', 'Thông tin phân tích đầy đủ, trích dẫn gốc và các bước xử lý chi tiết.', 'bt-qi-subtitle')
    );
    headLeft.append(numSym, titleWrap);

    const closeBtn = el('button', null, 'bt-qi-modal-close-btn flex-shrink-0');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Đóng');
    closeBtn.title = 'Đóng';
    closeBtn.append(makeKi('cross', 2, 'fs-3'));
    closeBtn.onclick = () => { dlg.close(); dlg.remove(); };
    head.append(headLeft, closeBtn);

    // Body
    const body = el('div', null, 'bt-qi-detail-body');

    // Context & Signals
    const metaSec = el('div', null, 'bt-qi-detail-section');
    const locStrip = el('div', null, 'bt-qi-location-strip');
    const impactArea = pb?.impactArea || finding.impactArea;
    if (impactArea) {
      const areaPill = el('span', null, 'bt-qi-area-badge');
      areaPill.append(makeKi('geolocation', 2, 'fs-6'), document.createTextNode('Khâu ảnh hưởng: ' + (finding.areaLabel || areaLabelOf(impactArea))));
      locStrip.append(areaPill);
    }
    if (finding.subAspect) {
      locStrip.append(el('span', finding.subAspect, 'badge badge-light-info fw-semibold'));
    }
    const ownerRole = pb?.suggestedOwnerRole || finding.suggestedOwnerRole;
    if (ownerRole) {
      const ownerPill = el('span', null, 'bt-qi-owner-badge');
      ownerPill.append(makeKi('profile-user', 4, 'fs-6'), document.createTextNode('Phụ trách gợi ý: ' + ownerRole));
      locStrip.append(ownerPill);
    }
    const prio = pb?.suggestedPriority || finding.suggestedPriority;
    if (prio) {
      const [pLabel, pTone] = PRIO_MAP[prio] || PRIO_MAP.Normal;
      locStrip.append(el('span', pLabel, `badge badge-light-${pTone} fw-bold`));
    }
    if (finding.includesRootPost) {
      locStrip.append(el('span', 'Nêu từ bài đăng gốc', 'badge badge-light-danger fw-bold'));
    }
    if (locStrip.childNodes.length) metaSec.append(locStrip);

    if (Array.isArray(finding.riskSignals) && finding.riskSignals.length) {
      const riskRow = el('div', null, 'bt-qi-risk-strip');
      for (const sig of finding.riskSignals.slice(0, 6)) {
        riskRow.append(el('span', sig, 'bt-qi-risk-pill'));
      }
      metaSec.append(riskRow);
    }
    if (metaSec.childNodes.length) body.append(metaSec);

    // Analysis summary
    const rootCauseText = pb?.rootCauseHypothesis || finding.inference || '';
    if (finding.observation || rootCauseText) {
      const diagSec = el('div', null, 'bt-qi-detail-section');
      diagSec.append(el('h4', 'Kết luận & nguyên nhân', 'bt-qi-detail-section-title'));
      if (finding.observation) {
        const obs = el('p', null, 'mb-0 bt-qi-conclusion-text');
        obs.append(el('strong', 'Ghi nhận thực tế: '), document.createTextNode(finding.observation));
        diagSec.append(obs);
      }
      if (rootCauseText) {
        const inf = el('p', null, 'mb-0 bt-qi-conclusion-text');
        inf.append(el('strong', 'Nhận định nguyên nhân gốc: '), document.createTextNode(rootCauseText));
        diagSec.append(inf);
      }
      body.append(diagSec);
    }

    // Quotes
    const quotes = Array.isArray(finding.evidence) ? finding.evidence.slice(0, 5) : [];
    if (quotes.length) {
      const qSec = el('div', null, 'bt-qi-detail-section');
      qSec.append(el('h4', `Trích dẫn thực tế từ khách hàng (${quotes.length})`, 'bt-qi-detail-section-title'));
      const qList = el('div', null, 'bt-qi-quote-list');
      for (const cite of quotes) {
        const bq = el('blockquote', null, 'bt-qi-quote');
        bq.append(el('p', `“${cite.quote || ''}”`, 'mb-2'));
        const qMeta = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-2 fs-8 bt-qi-subtitle');
        const metaLeft = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
        if (cite.isRootPost) metaLeft.append(el('span', 'BÀI ĐĂNG GỐC', 'badge badge-light-primary fw-bold'));
        const srcAuthor = [
          String(cite.source || 'nguồn công khai').toUpperCase(),
          cite.author ? '@' + String(cite.author).replace(/^@/, '') : '',
          cite.publishedUtc ? String(cite.publishedUtc).slice(0, 10) : ''
        ].filter(Boolean).join(' · ');
        metaLeft.append(el('span', srcAuthor));
        qMeta.append(metaLeft);

        if (cite.postId || cite.contentId) {
          const jumpLabel = cite.isRootPost ? 'Mở bài đăng gốc →' : 'Đọc ngữ cảnh gốc →';
          const jumpBtn = el('button', jumpLabel, 'secondary bt-compact-btn');
          jumpBtn.type = 'button';
          jumpBtn.onclick = () => {
            dlg.close();
            dlg.remove();
            if (typeof onJumpQuote === 'function') onJumpQuote(cite);
            else if (typeof openThread === 'function' && cite.postId) perform(() => openThread(cite.postId, cite.isRootPost ? null : cite.contentId));
          };
          qMeta.append(jumpBtn);
        }
        bq.append(qMeta);
        qList.append(bq);
      }
      qSec.append(qList);
      body.append(qSec);
    }

    // Counter-evidence
    const counterQuotes = Array.isArray(finding.counterEvidence) ? finding.counterEvidence.slice(0, 3) : [];
    if (counterQuotes.length) {
      const ceSec = el('div', null, 'bt-qi-detail-section');
      ceSec.append(el('h4', 'Ý kiến trái chiều / Điểm cộng đối chứng', 'bt-qi-detail-section-title'));
      for (const ce of counterQuotes) {
        const cbq = el('blockquote', null, 'bt-qi-counter-quote');
        cbq.append(el('p', `“${ce.quote || ''}”`, 'mb-0'));
        ceSec.append(cbq);
      }
      body.append(ceSec);
    }

    // Workarounds
    const workarounds = Array.isArray(finding.workarounds) ? finding.workarounds.slice(0, 3) : [];
    if (workarounds.length) {
      const wkBox = el('div', null, 'bt-qi-workaround-well');
      wkBox.append(el('strong', 'Cách xử lý / Góp ý người dùng đã thử', 'fs-7 fw-bold'));
      for (const wk of workarounds) {
        wkBox.append(el('div', `• “${wk.quote || ''}”${wk.author ? ' — @' + String(wk.author).replace(/^@/, '') : ''}`));
      }
      body.append(wkBox);
    }

    // Full 3-step action plan
    const actions = Array.isArray(pb?.actions) && pb.actions.length
      ? pb.actions
      : (finding.hypothesis ? [{ title: finding.hypothesis, detail: finding.validationStep || '' }] : []);
    if (actions.length) {
      const actBox = el('div', null, 'bt-qi-actions-well');
      const actHead = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-2');
      actHead.append(
        el('strong', 'Kế hoạch hành động đề xuất (cần kiểm chứng)', 'fs-7 fw-bold'),
        el('span', badgeOriginLabel, 'badge badge-light-warning fw-bold')
      );
      const ol = el('ol', null, 'bt-qi-actions-ol');
      for (const act of actions.slice(0, 4)) {
        const li = el('li');
        const line = el('div');
        line.append(el('strong', formatActionTitle(act)));
        const owner = formatActionOwner(act);
        if (owner) line.append(document.createTextNode(' '), el('span', owner, 'badge badge-light fw-semibold ms-1'));
        li.append(line);
        const detail = formatActionDetail(act);
        if (detail) li.append(el('div', detail, 'fs-8 bt-qi-subtitle mt-1'));
        const metric = formatActionMetric(act);
        if (metric) li.append(el('div', 'Chỉ số theo dõi: ' + metric, 'fs-8 fw-semibold text-primary mt-1'));
        ol.append(li);
      }
      actBox.append(actHead, ol);
      body.append(actBox);
    }

    // Footer
    const foot = el('div', null, 'bt-qi-detail-foot');
    const evCount = finding.evidenceCount ?? (Array.isArray(finding.evidence) ? finding.evidence.length : 0);
    const ceCount = Array.isArray(finding.counterEvidence) ? finding.counterEvidence.length : 0;
    const sampleParts = [`${evCount} dẫn chứng`];
    if (finding.uniqueAuthors > 1) sampleParts.push(`${finding.uniqueAuthors} tài khoản`);
    if (finding.postCount > 1) sampleParts.push(`${finding.postCount} bài viết`);
    sampleParts.push(`${ceCount} ý kiến trái chiều`);
    foot.append(el('span', sampleParts.join(' · '), 'fs-8 bt-qi-subtitle bt-tnum'));

    const btnGroup = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
    if (typeof onRunDeepAi === 'function') {
      const aiBtn = el('button', 'AI Kiểm chứng sâu →', 'secondary');
      aiBtn.type = 'button';
      aiBtn.onclick = () => {
        dlg.close();
        dlg.remove();
        onRunDeepAi(finding);
      };
      btnGroup.append(aiBtn);
    }
    if (window.businessSession?.user && window.BrandTrackerPlaybookCrm?.open) {
      const crmBtn = el('button', 'Chuyển vào CRM', 'btn btn-sm btn-primary fw-bold');
      crmBtn.type = 'button';
      const fallbackAnswer = answer || { plan: { scope: { focus: focusName } } };
      crmBtn.onclick = () => {
        dlg.close();
        dlg.remove();
        window.BrandTrackerPlaybookCrm.open(finding, fallbackAnswer, preferredBrandId || null);
      };
      btnGroup.append(crmBtn);
    }
    foot.append(btnGroup);

    box.append(head, body, foot);
    dlg.append(box);
    document.body.append(dlg);
    findingDetailDialog = dlg;
    dlg.showModal?.();
  }

  let radarMetricsDialog: HTMLDialogElement | null = null;
  function openRadarMetricsModal(data: any, targetName: string) {
    radarMetricsDialog?.close();
    radarMetricsDialog?.remove();
    const sum = data?.summary || {};
    const matrix = Array.isArray(data?.aspectMatrix) ? data.aspectMatrix.filter((m) => m.painCount > 0 || m.positiveCount > 0) : [];
    const hotspots = Array.isArray(data?.hotspotPosts) ? data.hotspotPosts.slice(0, 8) : [];

    const dlg = el('dialog', null, 'bt-qi-detail-dialog') as HTMLDialogElement;
    dlg.id = 'bt-radar-metrics-modal';
    dlg.setAttribute('aria-label', 'Số liệu chi tiết & bài viết nổi bật');
    dlg.addEventListener('click', (ev) => {
      if (ev.target === dlg) { dlg.close(); dlg.remove(); }
    });

    const box = el('div', null, 'bt-qi-detail-box');
    const head = el('div', null, 'bt-qi-detail-head');
    const headLeft = el('div', null, 'd-flex align-items-center gap-3 min-w-0 flex-grow-1');
    const titleWrap = el('div', null, 'min-w-0');
    titleWrap.append(
      el('h3', `Chi tiết số liệu · ${targetName}`, 'bt-qi-title'),
      el('p', 'Tổng quan dữ liệu đã quét, tỷ trọng theo từng khâu và danh sách bài viết nổi bật.', 'bt-qi-subtitle')
    );
    headLeft.append(makeSymbol('chart-simple-2', 4, 'info', 'symbol-35px'), titleWrap);
    const closeBtn = el('button', null, 'bt-qi-modal-close-btn flex-shrink-0');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Đóng');
    closeBtn.title = 'Đóng';
    closeBtn.append(makeKi('cross', 2, 'fs-3'));
    closeBtn.onclick = () => { dlg.close(); dlg.remove(); };
    head.append(headLeft, closeBtn);

    const body = el('div', null, 'bt-qi-detail-body');

    // Full 4 detailed KPI tiles
    const kpiSec = el('div', null, 'bt-qi-detail-section');
    kpiSec.append(el('h4', 'Chỉ số quét dữ liệu', 'bt-qi-detail-section-title'));
    const kpiGrid = el('div', null, 'bt-radar-kpi-grid is-four');
    for (const [numText, lbl, sub, ic, paths, tone] of [
      [`${Number(sum.postsWithIssues || 0)}/${Number(sum.analyzedPosts || 0)}`, 'Bài viết có vấn đề', `${Number(sum.analyzedComments || 0).toLocaleString('vi-VN')} bình luận đã quét`, 'document', 2, 'primary'],
      [`${Number(sum.detectedIssueClusters || 0)}`, 'Vấn đề nổi bật', 'Mỗi vấn đề có sẵn lộ trình 3 bước', 'flag', 2, 'danger'],
      [`${Number(sum.negativeOrMixedComments || 0).toLocaleString('vi-VN')}`, 'Phản ánh tiêu cực & đan xen', `Đã lọc ${Number(sum.skippedNoise || 0).toLocaleString('vi-VN')} bình luận nhiễu`, 'shield-search', 3, 'warning'],
      [`${Number(sum.workaroundComments || 0).toLocaleString('vi-VN')}`, 'Góp ý từ khách hàng', `${Number(sum.counterpointComments || 0).toLocaleString('vi-VN')} ý kiến tích cực đối chứng`, 'verify', 2, 'success']
    ] as Array<[string, string, string, string, number, string]>) {
      const tile = el('div', null, 'bt-radar-kpi-tile');
      const col = el('div', null, 'min-w-0');
      col.append(
        el('div', numText, 'bt-radar-kpi-num'),
        el('div', lbl, 'bt-radar-kpi-label'),
        el('div', sub, 'fs-8 bt-qi-subtitle mt-1')
      );
      tile.append(col, makeSymbol(ic, paths, tone, 'symbol-35px'));
      kpiGrid.append(tile);
    }
    kpiSec.append(kpiGrid);
    body.append(kpiSec);

    // Aspect distribution
    if (matrix.length) {
      const matSec = el('div', null, 'bt-qi-detail-section');
      matSec.append(el('h4', 'Phân bổ theo từng khâu vận hành', 'bt-qi-detail-section-title'));
      const matGrid = el('div', null, 'bt-aspect-matrix-grid');
      for (const m of matrix) {
        const [ic, paths, tone] = areaIconOf(m.impactArea);
        const tile = el('div', null, 'bt-aspect-tile');
        const top = el('div', null, 'd-flex align-items-center justify-content-between gap-2 w-100');
        const left = el('div', null, 'd-flex align-items-center gap-2 min-w-0');
        left.append(makeSymbol(ic, paths, tone, 'symbol-30px'), el('strong', m.areaLabel || areaLabelOf(m.impactArea), 'fs-7 fw-bold'));
        top.append(left, el('span', `${Number(m.painCount || 0)} phản ánh`, `badge ${m.painCount > 0 ? 'badge-light-danger' : 'badge-light-success'} fw-bold bt-tnum`));
        tile.append(top);
        tile.append(el('div', `${Number(m.postCount || 0)} bài viết · ${Number(m.positiveCount || 0)} tích cực đối chứng`, 'bt-qi-area-chip-role bt-tnum'));
        const miniTotal = Math.max(1, Number(m.painCount || 0) + Number(m.positiveCount || 0));
        const miniBar = el('div', null, 'bt-aspect-mini-bar');
        if (m.painCount > 0) {
          const s1 = el('span');
          s1.style.width = ((m.painCount * 100) / miniTotal).toFixed(1) + '%';
          s1.style.background = '#dc2626';
          miniBar.append(s1);
        }
        if (m.positiveCount > 0) {
          const s2 = el('span');
          s2.style.width = ((m.positiveCount * 100) / miniTotal).toFixed(1) + '%';
          s2.style.background = '#16a34a';
          miniBar.append(s2);
        }
        tile.append(miniBar);
        matGrid.append(tile);
      }
      matSec.append(matGrid);
      body.append(matSec);
    }

    // Hotspot posts
    if (hotspots.length) {
      const hsSec = el('div', null, 'bt-qi-detail-section');
      hsSec.append(el('h4', 'Bài viết tập trung nhiều phản ánh nhất', 'bt-qi-detail-section-title'));
      const hsGrid = el('div', null, 'bt-hotspot-grid');
      for (const h of hotspots) {
        const item = el('article', null, 'bt-hotspot-item');
        const left = el('div', null, 'min-w-0 flex-grow-1 d-grid gap-1');
        const badges = el('div', null, 'd-flex flex-wrap align-items-center gap-1');
        badges.append(
          el('span', String(h.source || 'POST').toUpperCase(), 'badge badge-light-primary fw-bold'),
          el('span', h.primaryAreaLabel || areaLabelOf(h.primaryArea), 'badge badge-light-info fw-semibold'),
          el('span', `${Number(h.painSignalCount || 0)} phản ánh`, 'badge badge-light-danger fw-bold bt-tnum')
        );
        const hTitle = el('h5', h.title || h.postId, 'bt-hotspot-title');
        hTitle.title = h.title || h.postId;
        left.append(badges, hTitle);

        const openBtn = el('button', 'Mở bài →', 'secondary bt-compact-btn flex-shrink-0');
        openBtn.type = 'button';
        openBtn.onclick = () => {
          dlg.close();
          dlg.remove();
          if (typeof openThread === 'function') perform(() => openThread(h.postId));
        };
        item.append(left, openBtn);
        hsGrid.append(item);
      }
      hsSec.append(hsGrid);
      body.append(hsSec);
    }

    const foot = el('div', null, 'bt-qi-detail-foot');
    foot.append(el('span', 'Dữ liệu tự động tổng hợp cục bộ, không tiêu tốn token AI.', 'fs-8 bt-qi-subtitle'));
    const doneBtn = el('button', 'Đóng', 'btn btn-sm btn-primary fw-bold');
    doneBtn.type = 'button';
    doneBtn.onclick = () => { dlg.close(); dlg.remove(); };
    foot.append(doneBtn);

    box.append(head, body, foot);
    dlg.append(box);
    document.body.append(dlg);
    radarMetricsDialog = dlg;
    dlg.showModal?.();
  }

  function buildFindingCard(finding: any, index: number, answer: any, opts: Record<string, any> = {}) {
    const {
      onJumpQuote,
      preferredBrandId,
      focusName = '',
      badgeOriginLabel = 'Honest AI · Đề xuất',
      onRunDeepAi = null,
      summaryMode = false
    } = opts;
    const pb = finding.playbook || null;
    const card = el('article', null, 'bt-qi-finding-card' + (summaryMode ? ' is-summary' : ''));
    if (finding.issueKey) card.dataset.issueKey = finding.issueKey;
    if (pb?.impactArea || finding.impactArea) card.dataset.impactArea = pb?.impactArea || finding.impactArea;

    const impactArea = pb?.impactArea || finding.impactArea;
    const prio = pb?.suggestedPriority || finding.suggestedPriority;
    const actions = Array.isArray(pb?.actions) && pb.actions.length
      ? pb.actions
      : (finding.hypothesis ? [{ title: finding.hypothesis, detail: finding.validationStep || '' }] : []);
    const evCount = finding.evidenceCount ?? (Array.isArray(finding.evidence) ? finding.evidence.length : 0);

    // Friendly Conclusion-First Summary Card (for /explore Analysis page)
    if (summaryMode) {
      const head = el('div', null, 'bt-qi-finding-head');
      const titleGroup = el('div', null, 'bt-qi-finding-title-group');
      const numSym = el('span', null, 'symbol symbol-30px flex-shrink-0');
      numSym.setAttribute('aria-hidden', 'true');
      numSym.append(el('span', String(index + 1).padStart(2, '0'), 'symbol-label bg-light-primary text-primary fw-bolder fs-7 bt-tnum'));

      const titleCol = el('div', null, 'min-w-0 flex-grow-1');
      titleCol.append(el('h4', finding.title || 'Phát hiện vấn đề', 'bt-qi-finding-title'));

      // At most 3 calm metadata pills (Priority + Area + Count)
      const metaStrip = el('div', null, 'bt-qi-location-strip mt-2');
      if (prio) {
        const [pLabel, pTone] = PRIO_MAP[prio] || PRIO_MAP.Normal;
        metaStrip.append(el('span', pLabel, `badge badge-light-${pTone} fw-bold`));
      }
      if (impactArea) {
        metaStrip.append(el('span', finding.areaLabel || areaLabelOf(impactArea), 'bt-qi-area-badge'));
      }
      if (evCount > 0) {
        metaStrip.append(el('span', `${evCount} phản ánh`, 'badge badge-light fw-semibold bt-tnum'));
      }
      if (metaStrip.childNodes.length) titleCol.append(metaStrip);

      titleGroup.append(numSym, titleCol);
      head.append(titleGroup);
      card.append(head);

      const summaryBody = el('div', null, 'bt-qi-summary-body');
      const conclusionText = pb?.rootCauseHypothesis || finding.inference || finding.observation || '';
      if (conclusionText) {
        summaryBody.append(el('p', conclusionText, 'bt-qi-conclusion-text'));
      }
      if (actions.length) {
        const tip = el('div', null, 'bt-qi-priority-tip');
        tip.append(makeKi('rocket', 2, 'fs-4 text-primary flex-shrink-0 mt-1'));
        const tipCopy = el('div', null, 'min-w-0 flex-grow-1');
        tipCopy.append(
          el('span', 'Gợi ý ưu tiên: ', 'bt-qi-priority-tip-label'),
          document.createTextNode(formatActionTitle(actions[0]))
        );
        tip.append(tipCopy);
        summaryBody.append(tip);
      }
      if (summaryBody.childNodes.length) card.append(summaryBody);

      const foot = el('div', null, 'bt-qi-finding-foot');
      const footSummaryParts = [];
      if (evCount > 0) footSummaryParts.push(`${evCount} trích dẫn`);
      if (actions.length > 0) footSummaryParts.push(`${actions.length} bước xử lý`);
      foot.append(el('span', footSummaryParts.join(' · ') || 'Kết luận tóm tắt', 'fs-8 bt-qi-subtitle bt-tnum'));

      const btnGroup = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
      const detailBtn = el('button', null, 'secondary bt-compact-btn');
      detailBtn.type = 'button';
      detailBtn.append(makeKi('eye', 3, 'fs-5'), el('span', 'Xem chi tiết'));
      detailBtn.onclick = () => openFindingDetailModal(finding, index, answer, opts);
      btnGroup.append(detailBtn);

      if (window.businessSession?.user && window.BrandTrackerPlaybookCrm?.open) {
        const crmBtn = el('button', 'Chuyển vào CRM', 'btn btn-sm btn-primary fw-bold');
        crmBtn.type = 'button';
        const fallbackAnswer = answer || { plan: { scope: { focus: focusName } } };
        crmBtn.onclick = () => window.BrandTrackerPlaybookCrm.open(finding, fallbackAnswer, preferredBrandId || null);
        btnGroup.append(crmBtn);
      }
      foot.append(btnGroup);
      card.append(foot);

      return card;
    }

    const head = el('div', null, 'bt-qi-finding-head');
    const titleGroup = el('div', null, 'bt-qi-finding-title-group');
    const numSym = el('span', null, 'symbol symbol-30px flex-shrink-0');
    numSym.setAttribute('aria-hidden', 'true');
    numSym.append(el('span', String(index + 1).padStart(2, '0'), 'symbol-label bg-light-primary text-primary fw-bolder fs-7 bt-tnum'));
    const titleCol = el('div', null, 'min-w-0 flex-grow-1');
    titleCol.append(el('h4', finding.title || 'Phát hiện vấn đề', 'bt-qi-finding-title'));

    const locStrip = el('div', null, 'bt-qi-location-strip mt-2');
    if (impactArea) {
      const areaPill = el('span', null, 'bt-qi-area-badge');
      areaPill.append(makeKi('geolocation', 2, 'fs-6'), document.createTextNode('Vấn đề ở đâu: ' + (finding.areaLabel || areaLabelOf(impactArea))));
      locStrip.append(areaPill);
    }
    if (finding.subAspect) {
      locStrip.append(el('span', finding.subAspect, 'badge badge-light-info fw-semibold'));
    }
    const ownerRole = pb?.suggestedOwnerRole || finding.suggestedOwnerRole;
    if (ownerRole) {
      const ownerPill = el('span', null, 'bt-qi-owner-badge');
      ownerPill.append(makeKi('profile-user', 4, 'fs-6'), document.createTextNode('Phụ trách gợi ý: ' + ownerRole));
      locStrip.append(ownerPill);
    }
    if (prio) {
      const [pLabel, pTone] = PRIO_MAP[prio] || PRIO_MAP.Normal;
      locStrip.append(el('span', pLabel, `badge badge-light-${pTone} fw-bold`));
    }
    if (finding.includesRootPost) {
      locStrip.append(el('span', 'Nêu từ bài đăng gốc', 'badge badge-light-danger fw-bold'));
    }
    if (locStrip.childNodes.length) titleCol.append(locStrip);
    titleGroup.append(numSym, titleCol);
    head.append(titleGroup);
    card.append(head);

    if (Array.isArray(finding.riskSignals) && finding.riskSignals.length) {
      const riskRow = el('div', null, 'bt-qi-risk-strip');
      for (const sig of finding.riskSignals.slice(0, 4)) {
        riskRow.append(el('span', sig, 'bt-qi-risk-pill'));
      }
      card.append(riskRow);
    }

    if (finding.observation) {
      const obs = el('p', null, 'mb-0 bt-qi-conclusion-text');
      obs.append(el('strong', 'Ghi nhận thực tế: '), document.createTextNode(finding.observation));
      card.append(obs);
    }
    const rootCauseText = pb?.rootCauseHypothesis || finding.inference || '';
    if (rootCauseText) {
      const inf = el('p', null, 'mb-0 bt-qi-conclusion-text bt-qi-subtitle');
      inf.append(el('strong', 'Nhận định nguyên nhân gốc: '), document.createTextNode(rootCauseText));
      card.append(inf);
    }

    const quotes = Array.isArray(finding.evidence) ? finding.evidence.slice(0, 3) : [];
    if (quotes.length) {
      const qList = el('div', null, 'bt-qi-quote-list');
      for (const cite of quotes) {
        const bq = el('blockquote', null, 'bt-qi-quote');
        bq.append(el('p', `“${cite.quote || ''}”`, 'mb-1'));
        const qMeta = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-2 fs-8 bt-qi-subtitle');
        const metaLeft = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
        if (cite.isRootPost) {
          metaLeft.append(el('span', 'BÀI ĐĂNG GỐC', 'badge badge-light-primary fw-bold'));
        }
        const srcAuthor = [
          String(cite.source || 'nguồn công khai').toUpperCase(),
          cite.author ? '@' + String(cite.author).replace(/^@/, '') : '',
          cite.publishedUtc ? String(cite.publishedUtc).slice(0, 10) : ''
        ].filter(Boolean).join(' · ');
        metaLeft.append(el('span', srcAuthor));
        qMeta.append(metaLeft);

        if (cite.postId || cite.contentId) {
          const jumpLabel = cite.isRootPost ? 'Mở bài đăng gốc →' : 'Đọc ngữ cảnh gốc →';
          const jumpBtn = el('button', jumpLabel, 'secondary bt-compact-btn');
          jumpBtn.type = 'button';
          jumpBtn.onclick = () => {
            if (typeof onJumpQuote === 'function') onJumpQuote(cite);
            else if (typeof openThread === 'function' && cite.postId) perform(() => openThread(cite.postId, cite.isRootPost ? null : cite.contentId));
          };
          qMeta.append(jumpBtn);
        }
        bq.append(qMeta);
        qList.append(bq);
      }
      card.append(qList);
    }

    const counterQuotes = Array.isArray(finding.counterEvidence) ? finding.counterEvidence.slice(0, 2) : [];
    if (counterQuotes.length) {
      const ceWrap = el('div', null, 'd-grid gap-1');
      ceWrap.append(el('strong', 'Ý kiến trái chiều / Điểm cộng đối chứng', 'fs-8 fw-bold'));
      for (const ce of counterQuotes) {
        const cbq = el('blockquote', null, 'bt-qi-counter-quote');
        cbq.append(el('p', `“${ce.quote || ''}”`, 'mb-0'));
        ceWrap.append(cbq);
      }
      card.append(ceWrap);
    }

    const workarounds = Array.isArray(finding.workarounds) ? finding.workarounds.slice(0, 2) : [];
    if (workarounds.length) {
      const wkBox = el('div', null, 'bt-qi-workaround-well');
      wkBox.append(el('strong', 'Cách xử lý / Góp ý người dùng đã thử trong thảo luận', 'fs-8 fw-bold'));
      for (const wk of workarounds) {
        wkBox.append(el('div', `• “${wk.quote || ''}”${wk.author ? ' — @' + String(wk.author).replace(/^@/, '') : ''}`));
      }
      card.append(wkBox);
    }

    if (actions.length) {
      const actBox = el('div', null, 'bt-qi-actions-well');
      const actHead = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-2');
      actHead.append(
        el('strong', 'Giải pháp & Kịch bản hành động thực tế (cần kiểm chứng)', 'fs-7 fw-bold'),
        el('span', badgeOriginLabel, 'badge badge-light-warning fw-bold')
      );
      const ol = el('ol', null, 'bt-qi-actions-ol');
      for (const act of actions.slice(0, 4)) {
        const li = el('li');
        const line = el('div');
        line.append(el('strong', formatActionTitle(act)));
        const owner = formatActionOwner(act);
        if (owner) line.append(document.createTextNode(' '), el('span', owner, 'badge badge-light fw-semibold ms-1'));
        li.append(line);
        const detail = formatActionDetail(act);
        if (detail) li.append(el('div', detail, 'fs-8 bt-qi-subtitle'));
        const metric = formatActionMetric(act);
        if (metric) li.append(el('div', 'Chỉ số đo lường: ' + metric, 'fs-8 fw-semibold text-primary mt-1'));
        ol.append(li);
      }
      actBox.append(actHead, ol);
      card.append(actBox);
    }

    const foot = el('div', null, 'bt-qi-finding-foot');
    const ceCount = Array.isArray(finding.counterEvidence) ? finding.counterEvidence.length : 0;
    const sampleParts = [`${evCount} dẫn chứng nguyên văn`];
    if (finding.uniqueAuthors > 1) sampleParts.push(`${finding.uniqueAuthors} tài khoản`);
    if (finding.postCount > 1) sampleParts.push(`${finding.postCount} bài viết`);
    sampleParts.push(`${ceCount} ý kiến trái chiều`);
    foot.append(el('span', sampleParts.join(' · '), 'fs-8 bt-qi-subtitle bt-tnum'));

    const btnGroup = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
    if (typeof onRunDeepAi === 'function') {
      const aiBtn = el('button', 'AI Kiểm chứng sâu →', 'secondary bt-compact-btn');
      aiBtn.type = 'button';
      aiBtn.onclick = () => onRunDeepAi(finding);
      btnGroup.append(aiBtn);
    }
    if (window.businessSession?.user && window.BrandTrackerPlaybookCrm?.open) {
      const crmBtn = el('button', 'Chuyển vào CRM', 'btn btn-sm btn-primary fw-bold');
      crmBtn.type = 'button';
      const fallbackAnswer = answer || { plan: { scope: { focus: focusName } } };
      crmBtn.onclick = () => window.BrandTrackerPlaybookCrm.open(finding, fallbackAnswer, preferredBrandId || null);
      btnGroup.append(crmBtn);
    }
    foot.append(btnGroup);
    card.append(foot);

    return card;
  }

  // =========================================================================
  // PART A: Thread Detail Quick Insight & 0-Token Post Issue Diagnostics (#thread)
  // =========================================================================
  let threadTicket = 0;
  let threadAbort = null;
  let threadState = {
    postId: null,
    actorId: null,
    data: null,
    loading: false,
    runningAi: false,
    error: ''
  };

  function ensureThreadContainers() {
    const zone = document.getElementById('thread-quick-insight-zone');
    if (!zone) return null;
    let quickHost = document.getElementById('thread-quick-insight');
    if (!quickHost) {
      quickHost = el('section', null, 'bt-qi-card bt-focal-primary-card');
      quickHost.id = 'thread-quick-insight';
      quickHost.setAttribute('aria-label', '1-Click AI phân tích vấn đề và gợi ý giải pháp');
      quickHost.hidden = true;
      zone.append(quickHost);
    }
    let pulseHost = document.getElementById('thread-sentiment-pulse');
    if (!pulseHost) {
      pulseHost = el('section', null, 'bt-qi-card');
      pulseHost.id = 'thread-sentiment-pulse';
      pulseHost.setAttribute('aria-label', 'Chẩn đoán vấn đề và giải pháp thực tế từ bài viết');
      pulseHost.hidden = true;
      zone.append(pulseHost);
    }
    return { zone, quickHost, pulseHost };
  }

  function renderThreadSentimentPulse(pulseHost, data) {
    const features = window.BrandTrackerFeatures;
    const show = Boolean(features?.isLoaded() && features.isVisible('thread.sentimentPulse') && data?.localSpotlight);
    pulseHost.hidden = !show;
    if (!show) {
      pulseHost.replaceChildren();
      return;
    }

    const sp = data.localSpotlight;
    const target = data.target || null;
    const neg = Number(sp.negativeCount || 0);
    const mix = Number(sp.mixedCount || 0);
    const pos = Number(sp.positiveCount || 0);
    const neu = Number(sp.neutralCount || 0);
    const polTotal = neg + mix + pos + neu;
    const negMixPct = pct(neg + mix, polTotal);
    const detectedIssues = Array.isArray(sp.detectedIssues) ? sp.detectedIssues : [];

    pulseHost.replaceChildren();

    const head = el('div', null, 'bt-qi-card-head');
    const headLeft = el('div', null, 'd-flex align-items-center gap-3 min-w-0');
    const titleWrap = el('div', null, 'min-w-0');
    const titleLine = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
    titleLine.append(
      el('h3', 'Chẩn đoán Vấn đề & Giải pháp Thực tế từ Bài viết', 'bt-qi-title'),
      el('span', 'Điểm nóng phản ánh từ phễu lọc cục bộ (0 token)', 'badge badge-light-info fw-semibold')
    );
    const scopeParts = [
      `Quan sát ${Number(sp.observedComments || 0).toLocaleString('vi-VN')} bình luận`,
      `Giữ ${Number(sp.keptComments || 0).toLocaleString('vi-VN')} có tín hiệu`,
      `Lọc ${Number(sp.skippedNoise || 0).toLocaleString('vi-VN')} nhiễu`
    ];
    if (Number(sp.brandExcluded || 0) > 0) {
      scopeParts.push(`Loại ${Number(sp.brandExcluded).toLocaleString('vi-VN')} ngoài thương hiệu`);
    }
    if (sp.postHasIssueSignal) {
      scopeParts.push('Đã quét cả thân bài đăng gốc');
    }
    titleWrap.append(titleLine, el('p', scopeParts.join(' · '), 'bt-qi-subtitle bt-tnum'));
    headLeft.append(makeSymbol('chart-pie-simple', 2, 'info', 'symbol-35px'), titleWrap);

    const headRight = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
    if (sp.postHasIssueSignal) {
      headRight.append(el('span', 'Bài gốc nêu vấn đề', 'badge badge-light-danger fw-bold'));
    }
    if (polTotal > 0) {
      headRight.append(el('span', `Tiêu cực + Khen chê: ${negMixPct}%`, `badge ${negMixPct >= 40 ? 'badge-light-danger' : 'badge-light-warning'} fw-bold bt-tnum`));
    }
    head.append(headLeft, headRight);

    const body = el('div', null, 'bt-qi-card-body');

    // 1. Sentiment ratio bar & pills
    const barWrap = el('div', null, 'bt-qi-pulse-bar-wrap');
    if (polTotal > 0) {
      const bar = el('div', null, 'bt-sent-bar');
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', `Tỷ lệ cảm xúc cục bộ: Tiêu cực ${neg} (${pct(neg, polTotal)}%), Khen chê ${mix} (${pct(mix, polTotal)}%), Tích cực ${pos} (${pct(pos, polTotal)}%), Trung tính ${neu} (${pct(neu, polTotal)}%)`);
      for (const [val, cls, lbl] of [
        [neg, 'bt-sent-seg-negative', 'Tiêu cực'],
        [mix, 'bt-sent-seg-mixed', 'Khen chê'],
        [pos, 'bt-sent-seg-positive', 'Tích cực'],
        [neu, 'bt-sent-seg-neutral', 'Trung tính']
      ] as Array<[number, string, string]>) {
        if (val <= 0) continue;
        const seg = el('span', null, `bt-sent-seg ${cls}`);
        seg.style.width = ((val * 100) / polTotal).toFixed(2) + '%';
        seg.title = `${lbl}: ${val} (${pct(val, polTotal)}%)`;
        bar.append(seg);
      }
      barWrap.append(bar);
    }

    const pills = el('div', null, 'd-flex flex-wrap gap-2');
    for (const [lbl, cnt, tone] of [
      ['Tiêu cực', neg, 'danger'],
      ['Khen chê', mix, 'warning'],
      ['Tích cực', pos, 'success'],
      ['Trung tính', neu, 'info']
    ]) {
      pills.append(el('span', `${lbl}: ${cnt.toLocaleString('vi-VN')} (${pct(cnt, polTotal)}%)`, `badge badge-light-${tone} fw-bold bt-tnum`));
    }
    barWrap.append(pills);
    body.append(barWrap);

    // 2. Aspect-Based Brand Breakdown (ABSA) or Legacy Suspected Areas
    const aspectBreakdown = Array.isArray(sp.aspectBreakdown) ? sp.aspectBreakdown : [];
    const areas = Array.isArray(sp.suspectedAreas) ? sp.suspectedAreas : [];
    if (aspectBreakdown.length) {
      const abBlock = el('div', null, 'd-grid gap-2');
      abBlock.append(el('strong', 'Ma trận khía cạnh thương hiệu ghi nhận trong bài (ABSA)', 'fs-7 fw-bold'));
      const grid = el('div', null, 'bt-aspect-matrix-grid');
      for (const ab of aspectBreakdown) {
        const [ic, paths, tone] = areaIconOf(ab.impactArea);
        const tile = el('div', null, 'bt-aspect-tile');
        const top = el('div', null, 'd-flex align-items-center justify-content-between gap-2');
        const left = el('div', null, 'd-flex align-items-center gap-2 min-w-0');
        left.append(makeSymbol(ic, paths, tone, 'symbol-30px'), el('strong', ab.areaLabel || areaLabelOf(ab.impactArea), 'fs-7 fw-bold'));
        top.append(left, el('span', `${Number(ab.painCount || 0).toLocaleString('vi-VN')} phản ánh`, `badge ${ab.painCount > 0 ? 'badge-light-danger' : 'badge-light-success'} fw-bold bt-tnum`));
        tile.append(top);
        if (ab.suggestedOwnerRole) {
          tile.append(el('div', 'Phụ trách: ' + ab.suggestedOwnerRole, 'bt-qi-area-chip-role'));
        }
        const miniTotal = Math.max(1, Number(ab.painCount || 0) + Number(ab.positiveCount || 0));
        const miniBar = el('div', null, 'bt-aspect-mini-bar');
        if (ab.painCount > 0) {
          const pSeg = el('span');
          pSeg.style.width = ((ab.painCount * 100) / miniTotal).toFixed(1) + '%';
          pSeg.style.background = '#dc2626';
          miniBar.append(pSeg);
        }
        if (ab.positiveCount > 0) {
          const gSeg = el('span');
          gSeg.style.width = ((ab.positiveCount * 100) / miniTotal).toFixed(1) + '%';
          gSeg.style.background = '#16a34a';
          miniBar.append(gSeg);
        }
        tile.append(miniBar);
        grid.append(tile);
      }
      abBlock.append(grid);
      body.append(abBlock);
    } else if (areas.length) {
      const areasBlock = el('div', null, 'd-grid gap-2');
      areasBlock.append(el('strong', 'Khâu nghi ngờ phát sinh vấn đề', 'fs-7 fw-bold'));
      const areasRow = el('div', null, 'bt-qi-areas-row');
      for (const area of areas) {
        const chip = el('div', null, 'bt-qi-area-chip');
        const sym = makeSymbol('flag', 2, 'warning', 'symbol-28px');
        const txt = el('div', null, 'min-w-0');
        const topLine = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
        topLine.append(
          el('strong', area.areaLabel || areaLabelOf(area.impactArea)),
          el('span', `${Number(area.commentCount || 0).toLocaleString('vi-VN')} bình luận`, 'badge badge-light-danger fw-bold bt-tnum')
        );
        txt.append(topLine);
        if (area.suggestedOwnerRole) {
          txt.append(el('div', 'Bộ phận liên quan: ' + area.suggestedOwnerRole, 'bt-qi-area-chip-role'));
        }
        chip.append(sym, txt);
        areasRow.append(chip);
      }
      areasBlock.append(areasRow);
      body.append(areasBlock);
    }

    // 3. Extracted Concrete Issues + 3-Horizon Practical Remediation Playbooks (0 token, CRM-ready!)
    if (detectedIssues.length) {
      const issueBlock = el('div', null, 'd-grid gap-2');
      const issueHead = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-2');
      issueHead.append(
        el('strong', `Vấn đề thực tế trích xuất & Giải pháp đề xuất (${detectedIssues.length})`, 'fs-7 fw-bold'),
        el('span', 'Trích xuất cục bộ 0 token · Xác nhận trước khi lưu CRM', 'fs-8 bt-qi-subtitle')
      );
      issueBlock.append(issueHead);

      const list = el('div', null, 'bt-qi-findings-list');
      const canRunAi = Boolean(data.aiReady && !data.isSyntheticFixture && !threadState.runningAi);
      const makeThreadIssueCard = (issue, idx) => buildFindingCard(issue, idx, null, {
        preferredBrandId: target?.brandId || null,
        focusName: target?.brandName || target?.focus || '',
        badgeOriginLabel: 'Chẩn đoán cục bộ · Đề xuất tham khảo',
        onRunDeepAi: canRunAi
          ? (picked) => void runThreadQuickAi(`Kiểm chứng sâu vấn đề "${picked.title}" của ${target?.brandName || target?.focus || 'thương hiệu'} trong bài viết này và đề xuất phương án khắc phục thực tế.`)
          : null,
        onJumpQuote: (cite) => {
          if (cite.isRootPost) {
            window.ThreadEvidenceWorkspace?.selectConversation?.();
            document.getElementById('thread-body')?.scrollIntoView({ block: 'center', behavior: 'instant' });
          } else if (cite.postId === data.postId && cite.contentId && typeof threadReader?.focus === 'function') {
            perform(() => threadReader.focus(cite.contentId));
          } else if (cite.postId && typeof openThread === 'function') {
            perform(() => openThread(cite.postId, cite.contentId));
          }
        }
      });

      list.append(makeThreadIssueCard(detectedIssues[0], 0));
      if (detectedIssues.length > 1) {
        const moreDetails = el('details', null, 'bt-qi-more-issues');
        const moreSum = el('summary', `Xem thêm ${detectedIssues.length - 1} vấn đề trích xuất khác trong bài viết`, 'bt-qi-more-issues-summary');
        const moreList = el('div', null, 'bt-qi-findings-list mt-2');
        detectedIssues.slice(1).forEach((issue, idx) => {
          moreList.append(makeThreadIssueCard(issue, idx + 1));
        });
        moreDetails.append(moreSum, moreList);
        list.append(moreDetails);
      }
      issueBlock.append(list);
      body.append(issueBlock);
    } else {
      // Fallback: Top Negative / Mixed Verbatim Signals (when mock or thread has raw signals without archetype cluster)
      const signals = Array.isArray(sp.topSignals) ? sp.topSignals : [];
      if (signals.length) {
        const sigBlock = el('div', null, 'd-grid gap-2');
        sigBlock.append(el('strong', 'Trích dẫn phản ánh tiêu cực nổi bật', 'fs-7 fw-bold'));
        const grid = el('div', null, 'bt-qi-signals-grid');
        for (const sig of signals) {
          const isMixed = sig.sentiment === 'Mixed' || sig.sentiment === 'MixedCue';
          const card = el('article', null, 'bt-qi-signal-item' + (isMixed ? ' is-mixed' : ''));
          const topMeta = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-2');
          const leftBadges = el('div', null, 'd-flex flex-wrap align-items-center gap-1');
          leftBadges.append(
            el('span', isMixed ? 'Khen chê' : 'Tiêu cực', `badge ${isMixed ? 'badge-light-warning' : 'badge-light-danger'} fw-bold`),
            el('span', sig.areaLabel || areaLabelOf(sig.impactArea), 'badge badge-light-primary fw-semibold')
          );
          topMeta.append(leftBadges);
          if (sig.author) topMeta.append(el('span', sig.author, 'fs-8 fw-semibold bt-qi-subtitle'));

          const quoteEl = el('p', `“${sig.quote || ''}”`, 'bt-qi-signal-quote');

          const foot = el('div', null, 'bt-qi-signal-foot');
          const metaParts = [];
          if (typeof sig.confidence === 'number') metaParts.push(`Độ tin cậy cục bộ ${Math.round(sig.confidence * 100)}%`);
          if (sig.publishedUtc) metaParts.push(String(sig.publishedUtc).slice(0, 10));
          foot.append(el('span', metaParts.join(' · ') || 'Phễu lọc cục bộ', 'bt-tnum'));
          if (sig.contentId) {
            const jump = el('button', 'Xem bình luận →', 'secondary bt-compact-btn');
            jump.type = 'button';
            jump.onclick = () => {
              if (typeof threadReader?.focus === 'function') {
                perform(() => threadReader.focus(sig.contentId));
              } else if (typeof openThread === 'function' && data.postId) {
                perform(() => openThread(data.postId, sig.contentId));
              }
            };
            foot.append(jump);
          }
          card.append(topMeta, quoteEl, foot);
          grid.append(card);
        }
        sigBlock.append(grid);
        body.append(sigBlock);
      } else {
        body.append(el('p', 'Phễu lọc cục bộ chưa ghi nhận bình luận tiêu cực hoặc bức xúc nổi bật trong bài viết này.', 'bt-qi-subtitle mb-0'));
      }
    }

    pulseHost.append(head, body);
  }

  function renderThreadQuickInsight(quickHost, data) {
    const features = window.BrandTrackerFeatures;
    const show = Boolean(features?.isLoaded() && features.isVisible('thread.quickAiInsight') && (data || threadState.loading || threadState.error));
    quickHost.hidden = !show;
    if (!show) {
      quickHost.replaceChildren();
      return;
    }

    quickHost.replaceChildren();
    const target = data?.target || null;
    const answer = data?.latestAiAnswer || null;
    const targetLabel = target?.brandName || target?.focus || 'Thương hiệu đang khảo sát';
    const isAiOffIdle = Boolean(data && !answer && !threadState.loading && !threadState.runningAi && !threadState.error && (data.aiReady === false || data.isSyntheticFixture));
    quickHost.classList.toggle('bt-focal-primary-card', !isAiOffIdle);

    const head = el('div', null, 'bt-qi-card-head');
    const headLeft = el('div', null, 'd-flex align-items-center gap-3 min-w-0');
    const titleWrap = el('div', null, 'min-w-0');
    const titleRow = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
    titleRow.append(
      el('h3', 'AI Insight & Giải pháp cho bài viết này', 'bt-qi-title'),
      el('span', `Đối tượng: ${targetLabel}`, 'badge badge-light-primary fw-bold')
    );
    const headSubtitle = answer
      ? 'Kết quả AI đã kiểm chứng trích dẫn nguyên văn · Xem lại 0 token.'
      : data?.isSyntheticFixture
        ? 'Bài mẫu thử nghiệm (fixture) chỉ dùng cho phễu lọc cục bộ (0 token).'
        : data?.aiReady === false
          ? 'Mô hình AI nâng cao đang tắt trên máy chủ · Dùng ngay thẻ Chẩn đoán Vấn đề & Giải pháp 0 token bên dưới.'
          : 'Bấm 1 nút để AI chỉ rõ vấn đề ở khâu nào, trích dẫn nguyên văn và đề xuất hành động — không cần duyệt tay từng bình luận.';
    titleWrap.append(
      titleRow,
      el('p', headSubtitle, 'bt-qi-subtitle')
    );
    headLeft.append(makeSymbol('abstract-26', 2, 'primary', 'symbol-35px'), titleWrap);

    const headRight = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
    if (answer) {
      headRight.append(el('span', answer.replayed ? 'Đã lưu · 0 token' : 'Vừa tổng hợp AI', 'badge badge-light-success fw-bold'));
    }
    const runBtn = el('button', threadState.runningAi ? 'Đang phân tích AI…' : (answer ? 'Phân tích AI lại' : 'Phân tích AI ngay'), answer ? 'secondary bt-compact-btn' : 'btn btn-sm btn-primary fw-bold');
    runBtn.type = 'button';
    runBtn.id = 'bt-thread-quick-ai-btn';
    runBtn.disabled = Boolean(threadState.runningAi || threadState.loading || data?.isSyntheticFixture || data?.aiReady === false);
    runBtn.onclick = () => void runThreadQuickAi();
    headRight.append(runBtn);
    head.append(headLeft, headRight);

    const body = el('div', null, 'bt-qi-card-body');

    if (threadState.loading && !data) {
      const st = el('p', 'Đang tải điểm nóng và kết quả AI gần nhất (0 token)…', 'bt-qi-status-pill');
      st.setAttribute('role', 'status');
      body.append(st);
    }

    if (threadState.error) {
      const errBox = el('div', threadState.error, 'alert alert-danger py-2 px-3 mb-0 fs-7');
      errBox.setAttribute('role', 'alert');
      body.append(errBox);
    }

    if (threadState.runningAi) {
      const st = el('div', null, 'bt-qi-overview-box d-flex align-items-center gap-3');
      st.setAttribute('role', 'status');
      st.append(makeSymbol('rocket', 2, 'primary', 'symbol-30px'), el('span', 'Đang chạy phễu lọc 5 tầng, tổng hợp AI, kiểm chứng trích dẫn nguyên văn và tạo Playbook hành động…', 'fw-semibold fs-7'));
      body.append(st);
    }

    if (!threadState.runningAi && data) {
      if (answer) {
        const ovw = el('div', null, 'bt-qi-overview-box');
        ovw.append(el('strong', answer.overview || 'Chưa có kết luận đủ bằng chứng trong bài viết này.', 'd-block fs-6 fw-bold mb-1'));
        const cov = answer.coverage;
        if (cov) {
          ovw.append(el('span', `Đã đọc ${Number(cov.sampledComments || 0).toLocaleString('vi-VN')}/${Number(cov.availableComments || 0).toLocaleString('vi-VN')} bình luận · ${answer.findings?.length || 0} phát hiện có dẫn chứng · Cần người phụ trách rà soát trước khi lưu CRM.`, 'fs-8 bt-qi-subtitle bt-tnum d-block'));
        }
        body.append(ovw);

        const findings = Array.isArray(answer.findings) ? answer.findings : [];
        if (findings.length) {
          const list = el('div', null, 'bt-qi-findings-list');
          findings.forEach((finding, idx) => {
            list.append(buildFindingCard(finding, idx, answer, {
              preferredBrandId: target?.brandId || null,
              focusName: targetLabel,
              onJumpQuote: (cite) => {
                if (cite.postId === data.postId && cite.contentId && typeof threadReader?.focus === 'function') {
                  perform(() => threadReader.focus(cite.contentId));
                } else if (cite.postId && typeof openThread === 'function') {
                  perform(() => openThread(cite.postId, cite.contentId));
                }
              }
            }));
          });
          body.append(list);
        } else {
          body.append(el('p', 'Bài viết này chưa đủ bình luận mang bằng chứng rõ ràng để kết luận vấn đề cụ thể.', 'bt-qi-subtitle mb-0'));
        }
      } else if (!isAiOffIdle) {
        const ctaRow = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-3');
        ctaRow.append(el('span', `Chưa có bản tổng hợp LLM cho bài viết này. Bấm “Phân tích AI ngay” để AI đối chiếu sâu ngữ cảnh bình luận về ${targetLabel} hoặc dùng ngay các vấn đề & giải pháp trích xuất cục bộ bên dưới.`, 'fs-7'));
        body.append(ctaRow);
      }
    }

    quickHost.append(head);
    if (body.childNodes.length) quickHost.append(body);
  }

  function paintThreadQuickInsight() {
    const hosts = ensureThreadContainers();
    if (!hosts) return;
    renderThreadQuickInsight(hosts.quickHost, threadState.data);
    renderThreadSentimentPulse(hosts.pulseHost, threadState.data);
  }

  async function loadThreadLatestInsight(postId) {
    if (!postId) return;
    await window.BrandTrackerFeatures?.ready;
    if (!window.BrandTrackerFeatures?.isLoaded()) return;
    const needQuick = window.BrandTrackerFeatures.isVisible('thread.quickAiInsight');
    const needPulse = window.BrandTrackerFeatures.isVisible('thread.sentimentPulse');
    if (!needQuick && !needPulse) {
      paintThreadQuickInsight();
      return;
    }

    threadAbort?.abort();
    const ctrl = new AbortController();
    threadAbort = ctrl;
    const ticket = ++threadTicket;
    const owner = getActorId();

    threadState = {
      postId,
      actorId: owner,
      data: null,
      loading: true,
      runningAi: false,
      error: ''
    };
    paintThreadQuickInsight();

    try {
      const res = await fetch('/api/threads/' + encodeURIComponent(postId) + '/latest-insight', {
        credentials: 'same-origin',
        cache: 'no-store',
        signal: ctrl.signal
      });
      if (!res.ok) {
        if (res.status === 404) {
          if (ticket === threadTicket && currentThreadId === postId && getActorId() === owner) {
            threadState.loading = false;
            threadState.data = null;
            paintThreadQuickInsight();
          }
          return;
        }
        const problem = await res.json().catch(() => ({}));
        throw new Error(problem.title || problem.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      if (ctrl.signal.aborted || ticket !== threadTicket || currentThreadId !== postId || getActorId() !== owner) return;
      if (!data || typeof data !== 'object' || Array.isArray(data) || !data.postId) {
        threadState.loading = false;
        threadState.data = null;
        paintThreadQuickInsight();
        return;
      }
      threadState.data = data;
      threadState.loading = false;
      paintThreadQuickInsight();
    } catch (err) {
      if (ctrl.signal.aborted || ticket !== threadTicket || currentThreadId !== postId || getActorId() !== owner) return;
      threadState.loading = false;
      threadState.error = err?.message || 'Chưa tải được điểm nóng bài viết.';
      paintThreadQuickInsight();
    }
  }

  async function runThreadQuickAi(customQuestion = null) {
    const postId = threadState.postId || currentThreadId;
    if (!postId || threadState.runningAi) return;
    const ticket = ++threadTicket;
    const owner = getActorId();
    const brandId = threadState.data?.target?.brandId || null;

    threadState.runningAi = true;
    threadState.error = '';
    paintThreadQuickInsight();

    try {
      const payload: Record<string, any> = {};
      if (brandId) payload.brandId = brandId;
      if (typeof customQuestion === 'string' && customQuestion.trim()) payload.question = customQuestion.trim();
      const res = await api('/api/threads/' + encodeURIComponent(postId) + '/quick-insight', 'POST', payload);
      if (ticket !== threadTicket || currentThreadId !== postId || getActorId() !== owner) return;
      threadState.runningAi = false;
      threadState.data = {
        ...(threadState.data || { postId }),
        target: res?.target || threadState.data?.target || null,
        latestAiAnswer: res?.answer || null
      };
      paintThreadQuickInsight();
      document.getElementById('thread-quick-insight')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    } catch (err) {
      if (ticket !== threadTicket || currentThreadId !== postId || getActorId() !== owner) return;
      threadState.runningAi = false;
      threadState.error = err?.message || 'Chưa thể chạy phân tích AI cho bài viết này.';
      paintThreadQuickInsight();
    }
  }

  function resetThreadState() {
    threadAbort?.abort();
    threadAbort = null;
    threadTicket++;
    threadState = { postId: null, actorId: null, data: null, loading: false, runningAi: false, error: '' };
    const q = document.getElementById('thread-quick-insight');
    const p = document.getElementById('thread-sentiment-pulse');
    if (q) { q.hidden = true; q.replaceChildren(); }
    if (p) { p.hidden = true; p.replaceChildren(); }
  }

  // =========================================================================
  // PART B: Analysis Page (/explore) — 1-Click Brand Insight + 0-Token Issue Radar
  // =========================================================================
  let exploreBrands = [];
  let exploreBrandsOwner = undefined;
  let exploreBrandsLoaded = false;
  let exploreBusy = false;
  let exploreLastResult = null;
  let exploreLastError = '';
  let exploreReqTicket = 0;

  let radarTicket = 0;
  let radarAbort = null;
  let radarData = null;
  let radarLoading = false;
  let radarSelectedArea = 'all';
  let radarLoadedSignature = '';

  function ensureExploreQuickInsight() {
    const discovery = document.getElementById('discovery');
    if (!discovery) return null;
    let host = document.getElementById('research-quick-insight');
    if (!host) {
      host = el('section', null, 'bt-qi-card bt-focal-primary-card');
      host.id = 'research-quick-insight';
      host.setAttribute('aria-label', '1-Click AI phân tích tổng thể theo Thương hiệu');
      host.hidden = true;

      const head = el('div', null, 'bt-qi-card-head');
      const headLeft = el('div', null, 'd-flex align-items-center gap-3 min-w-0');
      const titleWrap = el('div', null, 'min-w-0');
      titleWrap.append(
        el('h2', 'AI Phân tích Vấn đề & Giải pháp', 'bt-qi-title'),
        el('p', 'Chọn thương hiệu để AI tóm tắt vấn đề nổi bật và gợi ý giải pháp ưu tiên.', 'bt-qi-subtitle')
      );
      headLeft.append(makeSymbol('abstract-26', 2, 'primary', 'symbol-40px'), titleWrap);

      const headRight = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
      const switchAdvBtn = el('button', 'Mở bộ lọc chuyên sâu', 'secondary bt-compact-btn');
      switchAdvBtn.type = 'button';
      switchAdvBtn.id = 'bt-qi-open-advanced-btn';
      switchAdvBtn.onclick = () => window.BrandTrackerMode?.set?.('advanced');
      headRight.append(switchAdvBtn);
      head.append(headLeft, headRight);

      const body = el('div', null, 'bt-qi-card-body');
      const controls = el('form', null, 'bt-explore-qi-controls');
      controls.id = 'bt-explore-qi-form';

      const brandField = el('div', null, 'bt-explore-qi-field');
      const brandLbl = el('label', 'Thương hiệu');
      brandLbl.htmlFor = 'bt-qi-brand-select';
      const brandSel = el('select', null, 'form-select form-select-sm form-select-solid');
      brandSel.id = 'bt-qi-brand-select';
      brandSel.setAttribute('aria-label', 'Chọn thương hiệu để phân tích AI');
      const customFocus = el('input', null, 'form-control form-control-sm form-control-solid');
      customFocus.id = 'bt-qi-focus-input';
      customFocus.type = 'text';
      customFocus.maxLength = 120;
      customFocus.placeholder = 'Nhập tên thương hiệu cần phân tích (VD: Viettel Post, FPT Internet…)';
      customFocus.setAttribute('aria-label', 'Tên thương hiệu cần phân tích');
      customFocus.hidden = true;
      brandField.append(brandLbl, brandSel, customFocus);

      const runBtn = el('button', null, 'btn btn-primary bt-explore-qi-cta');
      runBtn.type = 'submit';
      runBtn.id = 'bt-qi-brand-submit';
      runBtn.append(makeKi('abstract-26', 2, 'fs-4 text-white'), el('span', 'AI Phân tích Vấn đề & Giải pháp', 'bt-qi-btn-label'));

      controls.append(brandField, runBtn);

      const statusLine = el('p', '', 'bt-qi-status-pill');
      statusLine.id = 'bt-qi-brand-status';
      statusLine.setAttribute('role', 'status');

      const resultArea = el('div', null, 'd-grid gap-3');
      resultArea.id = 'bt-qi-brand-result';

      body.append(controls, statusLine, resultArea);
      host.append(head, body);

      brandSel.addEventListener('change', () => {
        const isManual = brandSel.value === '__manual__';
        customFocus.hidden = !isManual;
        if (isManual) customFocus.focus();
        radarSelectedArea = 'all';
        void loadExploreIssueRadar(true);
      });

      controls.addEventListener('submit', (ev) => {
        ev.preventDefault();
        void runBrandQuickInsight();
      });

      discovery.before(host);
    }

    let radarHost = document.getElementById('research-issue-radar');
    if (!radarHost) {
      radarHost = el('section', null, 'bt-qi-card');
      radarHost.id = 'research-issue-radar';
      radarHost.setAttribute('aria-label', 'Radar vấn đề thực tế và ma trận khía cạnh thương hiệu');
      radarHost.hidden = true;
      host.after(radarHost);
    }

    return host;
  }

  function currentExploreTargetParams() {
    const sel = document.getElementById('bt-qi-brand-select');
    const inp = document.getElementById('bt-qi-focus-input');
    const useSelect = sel && !sel.hidden && sel.value && sel.value !== '__manual__';
    return {
      brandId: useSelect ? sel.value : null,
      focus: !useSelect ? (inp?.value || '').trim() || null : null
    };
  }

  async function loadExploreIssueRadar(force = false) {
    const features = window.BrandTrackerFeatures;
    const radarHost = document.getElementById('research-issue-radar');
    if (!radarHost) return;
    if (window.businessSession === undefined && document.querySelector('script[src*="business.js"]')) return;
    if (window.businessSession?.enabled && !window.businessSession?.user) {
      radarHost.hidden = true;
      radarHost.replaceChildren();
      return;
    }
    if (!features?.isLoaded() || !features.isVisible('analysis.oneClickBrandInsight') || document.body.dataset.workspaceMode !== 'analysis') {
      radarHost.hidden = true;
      return;
    }

    const { brandId, focus } = currentExploreTargetParams();
    const owner = getActorId() || 'anon';
    const sig = `${owner}|${brandId || ''}|${focus || ''}`;
    if (!force && sig === radarLoadedSignature && radarData && Date.now() - (radarHost.dataset.loadedAt ? Number(radarHost.dataset.loadedAt) : 0) < 1200) {
      renderExploreIssueRadar();
      return;
    }

    radarAbort?.abort();
    const ctrl = new AbortController();
    radarAbort = ctrl;
    const ticket = ++radarTicket;
    radarLoading = true;
    renderExploreIssueRadar();

    try {
      const qs = new URLSearchParams();
      if (brandId) qs.set('brandId', brandId);
      else if (focus) qs.set('focus', focus);
      const url = '/api/insights/issue-radar' + (qs.toString() ? '?' + qs.toString() : '');
      const res = await fetch(url, {
        credentials: 'same-origin',
        cache: 'no-store',
        signal: ctrl.signal
      });
      if (!res.ok) {
        if (ticket === radarTicket) {
          radarLoading = false;
          radarData = null;
          renderExploreIssueRadar();
        }
        return;
      }
      const json = await res.json().catch(() => null);
      if (ctrl.signal.aborted || ticket !== radarTicket) return;
      if (!json || typeof json !== 'object' || Array.isArray(json) || !json.summary) {
        radarLoading = false;
        radarData = null;
        renderExploreIssueRadar();
        return;
      }
      radarLoadedSignature = sig;
      radarData = json;
      radarLoading = false;
      radarHost.dataset.loadedAt = String(Date.now());
      renderExploreIssueRadar();
      window.BrandTrackerSkeleton?.reveal(radarHost);
    } catch {
      if (ctrl.signal.aborted || ticket !== radarTicket) return;
      radarLoading = false;
      radarData = null;
      renderExploreIssueRadar();
    }
  }

  function renderExploreIssueRadar() {
    const radarHost = document.getElementById('research-issue-radar');
    if (!radarHost) return;
    const features = window.BrandTrackerFeatures;
    const allowed = Boolean(
      document.body.dataset.workspaceMode === 'analysis' &&
      features?.isLoaded() &&
      features.isVisible('analysis.oneClickBrandInsight') &&
      (radarLoading || radarData)
    );
    radarHost.hidden = !allowed;
    if (!allowed) {
      radarHost.replaceChildren();
      return;
    }

    radarHost.replaceChildren();
    const targetName = radarData?.target?.brandName || radarData?.target?.focus || 'Kho hội thoại';
    const sum = radarData?.summary || {};

    const head = el('div', null, 'bt-qi-card-head');
    const headLeft = el('div', null, 'd-flex align-items-center gap-3 min-w-0');
    const titleWrap = el('div', null, 'min-w-0');
    const scopeLine = sum.analyzedPosts
      ? `Tổng hợp từ ${Number(sum.analyzedPosts || 0).toLocaleString('vi-VN')} bài viết · ${Number(sum.analyzedComments || 0).toLocaleString('vi-VN')} bình luận của ${targetName}`
      : `Tự động tổng hợp vấn đề nổi bật từ phản hồi của ${targetName}`;
    titleWrap.append(
      el('h3', 'Tổng hợp vấn đề nổi bật', 'bt-qi-title'),
      el('p', scopeLine, 'bt-qi-subtitle bt-tnum')
    );
    headLeft.append(makeSymbol('chart-simple-2', 4, 'info', 'symbol-35px'), titleWrap);

    const headRight = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
    if (radarSelectedArea !== 'all') {
      const clearAreaBtn = el('button', 'Hiện tất cả khâu', 'secondary bt-compact-btn');
      clearAreaBtn.type = 'button';
      clearAreaBtn.onclick = () => {
        radarSelectedArea = 'all';
        renderExploreIssueRadar();
      };
      headRight.append(clearAreaBtn);
    }
    if (sum.analyzedPosts) {
      const metricsBtn = el('button', null, 'secondary bt-compact-btn');
      metricsBtn.type = 'button';
      metricsBtn.id = 'bt-radar-details-btn';
      metricsBtn.append(makeKi('chart-simple-2', 4, 'fs-5'), el('span', 'Chi tiết số liệu'));
      metricsBtn.onclick = () => openRadarMetricsModal(radarData, targetName);
      headRight.append(metricsBtn);
    }
    const refreshBtn = el('button', null, 'secondary bt-icon-action-btn');
    refreshBtn.type = 'button';
    refreshBtn.id = 'bt-radar-refresh-btn';
    refreshBtn.disabled = radarLoading;
    refreshBtn.setAttribute('aria-label', radarLoading ? 'Đang quét lại dữ liệu' : 'Làm mới tổng hợp');
    refreshBtn.title = radarLoading ? 'Đang quét lại dữ liệu…' : 'Làm mới tổng hợp';
    refreshBtn.append(makeKi('arrows-circle', 2, 'fs-4'));
    refreshBtn.onclick = () => void loadExploreIssueRadar(true);
    headRight.append(refreshBtn);
    head.append(headLeft, headRight);

    const body = el('div', null, 'bt-qi-card-body');

    if (radarLoading && !radarData) {
      if (window.BrandTrackerSkeleton) {
        body.append(window.BrandTrackerSkeleton.issueRadar());
      } else {
        const st = el('p', 'Đang tổng hợp các vấn đề nổi bật từ kho bài viết…', 'bt-qi-status-pill');
        st.setAttribute('role', 'status');
        body.append(st);
      }
      radarHost.append(head, body);
      return;
    }

    if (!sum.analyzedPosts) {
      body.append(el('p', `Chưa có bài viết nào trong kho khớp với ${targetName}. Hãy chuyển sang mục Thu thập để lấy bài thảo luận mới về thương hiệu.`, 'bt-qi-subtitle mb-0'));
      radarHost.append(head, body);
      return;
    }

    // 1. 3 Key Metrics Only (secondary metrics & hotspot posts live in "Chi tiết số liệu" modal)
    const kpiGrid = el('div', null, 'bt-radar-kpi-grid');
    for (const [numText, lbl, ic, paths, tone] of [
      [`${Number(sum.detectedIssueClusters || 0)}`, 'Vấn đề cần chú ý', 'flag', 2, 'danger'],
      [`${Number(sum.negativeOrMixedComments || 0).toLocaleString('vi-VN')}`, 'Phản ánh tiêu cực', 'shield-search', 3, 'warning'],
      [`${Number(sum.workaroundComments || 0).toLocaleString('vi-VN')}`, 'Góp ý từ khách hàng', 'verify', 2, 'success']
    ] as Array<[string, string, string, number, string]>) {
      const tile = el('div', null, 'bt-radar-kpi-tile');
      const col = el('div', null, 'min-w-0');
      col.append(
        el('div', numText, 'bt-radar-kpi-num'),
        el('div', lbl, 'bt-radar-kpi-label')
      );
      tile.append(col, makeSymbol(ic, paths, tone, 'symbol-40px'));
      kpiGrid.append(tile);
    }
    body.append(kpiGrid);

    // 2. Clean Topic Filter Pills (click to filter issues by area)
    const matrix = Array.isArray(radarData.aspectMatrix) ? radarData.aspectMatrix.filter((m) => m.painCount > 0 || m.positiveCount > 0) : [];
    if (matrix.length) {
      const matBlock = el('div', null, 'd-grid gap-2');
      matBlock.append(el('span', 'Lọc theo nhóm vấn đề', 'fs-7 fw-semibold bt-qi-subtitle mt-0'));
      const pillBar = el('div', null, 'bt-aspect-pill-bar');
      for (const m of matrix) {
        const [ic, paths, tone] = areaIconOf(m.impactArea);
        const isActive = radarSelectedArea === m.impactArea;
        const btn = el('button', null, 'bt-aspect-tile' + (isActive ? ' is-active' : ''));
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(isActive));
        btn.onclick = () => {
          radarSelectedArea = radarSelectedArea === m.impactArea ? 'all' : m.impactArea;
          renderExploreIssueRadar();
        };
        btn.append(
          makeKi(ic, paths, `fs-4 text-${tone}`),
          el('span', m.areaLabel || areaLabelOf(m.impactArea), 'fs-7 fw-bold'),
          el('span', `${Number(m.painCount || 0)}`, `badge ${m.painCount > 0 ? 'badge-light-danger' : 'badge-light-success'} fw-bold bt-tnum`)
        );
        pillBar.append(btn);
      }
      matBlock.append(pillBar);
      body.append(matBlock);
    }

    // 3. Conclusion-First Problem Cards (+ "Xem chi tiết" modal button right beside CRM CTA)
    const allIssues = Array.isArray(radarData.issues) ? radarData.issues : [];
    const filteredIssues = radarSelectedArea === 'all'
      ? allIssues
      : allIssues.filter((it) => it.impactArea === radarSelectedArea);

    if (filteredIssues.length) {
      const issBlock = el('div', null, 'd-grid gap-3');
      issBlock.append(el('strong', `Kết luận phân tích & gợi ý ưu tiên (${filteredIssues.length})`, 'fs-6 fw-bold'));
      const list = el('div', null, 'bt-qi-findings-list');
      filteredIssues.forEach((issue, idx) => {
        list.append(buildFindingCard(issue, idx, null, {
          summaryMode: true,
          preferredBrandId: radarData.target?.brandId || null,
          focusName: targetName,
          badgeOriginLabel: 'Tổng hợp cục bộ · Đề xuất 3 bước',
          onRunDeepAi: radarData.aiReady
            ? (picked) => void runBrandQuickInsight(`Phân tích sâu vấn đề "${picked.title}" của ${targetName}, kiểm chứng dẫn chứng nguyên văn và đề xuất giải pháp thực tế ưu tiên.`)
            : null
        }));
      });
      issBlock.append(list);
      body.append(issBlock);
    } else {
      body.append(el('p', 'Chưa phát hiện cụm phàn nàn tiêu cực rõ ràng trong phạm vi đang lọc.', 'bt-qi-subtitle mb-0'));
    }

    radarHost.append(head, body);
  }

  function populateExploreBrandSelect() {
    const sel = document.getElementById('bt-qi-brand-select');
    const inp = document.getElementById('bt-qi-focus-input');
    if (!sel || !inp) return;
    const prevVal = sel.value;
    sel.replaceChildren();
    if (exploreBrands.length > 0) {
      sel.hidden = false;
      for (const b of exploreBrands) {
        sel.append(new Option(b.name, b.id));
      }
      sel.append(new Option('＋ Nhập tên thương hiệu khác…', '__manual__'));
      if (prevVal && [...sel.options].some((o) => o.value === prevVal)) {
        sel.value = prevVal;
      } else {
        sel.value = exploreBrands[0].id;
      }
      inp.hidden = sel.value !== '__manual__';
    } else {
      sel.hidden = true;
      inp.hidden = false;
    }
  }

  async function ensureExploreBrandsLoaded() {
    if (window.businessSession === undefined && document.querySelector('script[src*="business.js"]')) return;
    const features = window.BrandTrackerFeatures;
    if (!features?.isLoaded() || !features.isVisible('analysis.oneClickBrandInsight')) return;
    const owner = getActorId();
    if (exploreBrandsOwner === owner && exploreBrandsLoaded) {
      void loadExploreIssueRadar(false);
      return;
    }
    exploreBrandsOwner = owner;
    exploreBrands = [];
    exploreBrandsLoaded = false;

    if (!window.businessSession?.user) {
      exploreBrandsLoaded = true;
      populateExploreBrandSelect();
      void loadExploreIssueRadar(false);
      return;
    }

    try {
      const list = await api('/api/crm/brands');
      if (getActorId() !== owner) return;
      exploreBrands = Array.isArray(list) ? list : [];
      exploreBrandsLoaded = true;
      populateExploreBrandSelect();
      void loadExploreIssueRadar(false);
    } catch {
      if (getActorId() !== owner) return;
      exploreBrandsLoaded = true;
      populateExploreBrandSelect();
      void loadExploreIssueRadar(false);
    }
  }

  function renderExploreQuickResult() {
    const host = document.getElementById('bt-qi-brand-result');
    const statusLine = document.getElementById('bt-qi-brand-status');
    const submitBtn = document.getElementById('bt-qi-brand-submit');
    if (!host) return;

    if (submitBtn) {
      submitBtn.disabled = exploreBusy;
      const lbl = submitBtn.querySelector('.bt-qi-btn-label');
      if (lbl) lbl.textContent = exploreBusy ? 'Đang phân tích AI…' : 'AI Phân tích Vấn đề & Giải pháp';
    }

    if (exploreLastError) {
      host.replaceChildren();
      const err = el('div', exploreLastError, 'alert alert-danger py-2 px-3 mb-0 fs-7');
      err.setAttribute('role', 'alert');
      host.append(err);
      if (statusLine) statusLine.textContent = '';
      return;
    }

    if (exploreBusy) {
      host.replaceChildren();
      if (statusLine) statusLine.textContent = 'Đang đối chiếu kho hội thoại, lọc nhiễu 5 tầng, kiểm chứng trích dẫn nguyên văn và tạo Playbook hành động…';
      return;
    }

    if (!exploreLastResult?.answer) {
      host.replaceChildren();
      if (statusLine) statusLine.textContent = '';
      return;
    }

    const { target, answer } = exploreLastResult;
    const features = window.BrandTrackerFeatures;
    const showPlaybook = !features?.isLoaded() || features.isVisible('analysis.problemLocationAndPlaybook');

    if (statusLine) {
      statusLine.textContent = answer.replayed
        ? `Kết quả đã lưu cho ${target?.brandName || target?.focus || 'thương hiệu'} · 0 token mới.`
        : `Đã hoàn tất phân tích cho ${target?.brandName || target?.focus || 'thương hiệu'} · Cần người phụ trách kiểm chứng trước khi lưu CRM.`;
    }

    host.replaceChildren();

    const ovw = el('div', null, 'bt-qi-overview-box d-flex flex-wrap align-items-start justify-content-between gap-3');
    const ovwCopy = el('div', null, 'min-w-0 flex-grow-1');
    ovwCopy.append(el('strong', answer.overview || 'Chưa có đủ bằng chứng để kết luận vấn đề.', 'd-block fs-6 fw-bold mb-1'));
    const c = answer.coverage;
    if (c) {
      ovwCopy.append(el('span', `Đối chiếu ${Number(c.selectedPosts || 0).toLocaleString('vi-VN')} bài · ${Number(c.sampledComments || 0).toLocaleString('vi-VN')}/${Number(c.availableComments || 0).toLocaleString('vi-VN')} bình luận · ${answer.findings?.length || 0} phát hiện có dẫn chứng`, 'fs-8 bt-qi-subtitle bt-tnum d-block'));
    }
    ovw.append(ovwCopy);
    host.append(ovw);

    const findingsWrap = el('div', null, 'bt-qi-findings-list');
    findingsWrap.id = 'research-answer-findings-inline';
    if (!showPlaybook) {
      findingsWrap.hidden = true;
    } else {
      const findings = Array.isArray(answer.findings) ? answer.findings : [];
      if (findings.length) {
        findings.forEach((f, idx) => {
          findingsWrap.append(buildFindingCard(f, idx, answer, {
            summaryMode: true,
            preferredBrandId: target?.brandId || null,
            focusName: target?.brandName || target?.focus || ''
          }));
        });
      } else {
        findingsWrap.append(el('p', 'Chưa tìm thấy đủ bằng chứng phản ánh rõ ràng trong kho hiện tại. Hãy thu thập thêm bài viết cho thương hiệu này.', 'bt-qi-subtitle mb-0'));
      }
    }
    host.append(findingsWrap);
  }

  async function runBrandQuickInsight(customQuestion = null) {
    if (exploreBusy) return;
    const sel = document.getElementById('bt-qi-brand-select');
    const inp = document.getElementById('bt-qi-focus-input');
    const useSelect = sel && !sel.hidden && sel.value && sel.value !== '__manual__';
    const brandId = useSelect ? sel.value : null;
    const focusVal = !useSelect ? (inp?.value || '').trim() : null;

    if (!brandId && !focusVal) {
      exploreLastError = 'Vui lòng chọn thương hiệu hoặc nhập tên thương hiệu cần phân tích.';
      renderExploreQuickResult();
      inp?.focus();
      return;
    }

    const ticket = ++exploreReqTicket;
    const owner = getActorId();
    exploreBusy = true;
    exploreLastError = '';
    renderExploreQuickResult();
    document.getElementById('research-quick-insight')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });

    try {
      const body: Record<string, any> = {};
      if (brandId) body.brandId = brandId;
      if (focusVal) body.focus = focusVal;
      if (typeof customQuestion === 'string' && customQuestion.trim()) body.question = customQuestion.trim();
      const res = await api('/api/research/quick-insight', 'POST', body);
      if (ticket !== exploreReqTicket || getActorId() !== owner) return;
      exploreBusy = false;
      exploreLastResult = res;
      renderExploreQuickResult();
    } catch (err) {
      if (ticket !== exploreReqTicket || getActorId() !== owner) return;
      exploreBusy = false;
      exploreLastError = err?.message || 'Chưa thể chạy phân tích nhanh cho thương hiệu này.';
      renderExploreQuickResult();
    }
  }

  function syncExploreQuickInsight() {
    const features = window.BrandTrackerFeatures;
    const host = ensureExploreQuickInsight();
    if (!host) return;
    const isAnalysisMode = document.body.dataset.workspaceMode === 'analysis';
    const show = Boolean(isAnalysisMode && features?.isLoaded() && features.isVisible('analysis.oneClickBrandInsight'));
    host.hidden = !show;

    const radarHost = document.getElementById('research-issue-radar');
    if (radarHost && !show) {
      radarHost.hidden = true;
    }

    const advBtn = document.getElementById('bt-qi-open-advanced-btn');
    if (advBtn) {
      const policy = features?.getModePolicy?.();
      const canSwitch = policy?.allowUserModeSwitch !== false;
      const isBasic = (features?.getEffectiveMode?.() || 'basic') === 'basic';
      advBtn.hidden = !(canSwitch && isBasic);
    }

    if (show) {
      void ensureExploreBrandsLoaded();
      renderExploreQuickResult();
    }
  }

  // Lifecycle listeners
  window.addEventListener('brandtracker:feature-catalog-changed', () => {
    syncExploreQuickInsight();
    if (currentThreadId && document.body.dataset.workspaceRoute === 'thread') {
      if (!threadState.data && !threadState.loading) {
        void loadThreadLatestInsight(currentThreadId);
      } else {
        paintThreadQuickInsight();
      }
    }
  });

  window.addEventListener('brandtracker:page', (ev) => {
    syncExploreQuickInsight();
    if (ev?.detail?.page !== 'thread') {
      threadAbort?.abort();
    }
  });

  window.addEventListener('brandtracker:session-ready', () => {
    syncExploreQuickInsight();
  });

  window.addEventListener('brandtracker:session-changed', () => {
    exploreBrandsOwner = undefined;
    exploreBrandsLoaded = false;
    exploreLastResult = null;
    exploreLastError = '';
    radarAbort?.abort();
    radarData = null;
    radarLoadedSignature = '';
    radarSelectedArea = 'all';
    resetThreadState();
    syncExploreQuickInsight();
  });

  document.getElementById('close-thread')?.addEventListener('click', resetThreadState);

  window.BrandTrackerQuickInsight = Object.freeze({
    onThreadOpen: (id) => { void loadThreadLatestInsight(id); },
    resetThread: resetThreadState,
    syncExplore: syncExploreQuickInsight,
    reloadRadar: () => { void loadExploreIssueRadar(true); }
  });

  syncExploreQuickInsight();
})();
