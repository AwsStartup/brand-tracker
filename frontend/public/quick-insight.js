/* BrandTracker · 1-Click Quick AI Insight & 0-Token Sentiment Pulse Controller
   Connects:
   - GET  /api/threads/{id}/latest-insight   (0 token on thread open)
   - POST /api/threads/{id}/quick-insight    (1-click thread AI insight)
   - POST /api/research/quick-insight        (1-click corpus brand AI insight on /explore)
   All user/source strings rendered via text nodes only (zero XSS). */
(() => {
  'use strict';

  const AREA_LABELS = {
    Product: 'Sản phẩm & Kỹ thuật',
    CustomerSupport: 'Chăm sóc khách hàng & Bảo hành',
    Pricing: 'Giá, Thanh toán & Chính sách',
    Communication: 'Truyền thông & Minh bạch thông tin',
    Operations: 'Vận hành & Giao nhận dịch vụ'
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

  function buildFindingCard(finding, index, answer, opts = {}) {
    const { onJumpQuote, preferredBrandId } = opts;
    const pb = finding.playbook || null;
    const card = el('article', null, 'bt-qi-finding-card');

    const head = el('div', null, 'bt-qi-finding-head');
    const titleGroup = el('div', null, 'bt-qi-finding-title-group');
    const numSym = el('span', null, 'symbol symbol-30px flex-shrink-0');
    numSym.setAttribute('aria-hidden', 'true');
    numSym.append(el('span', String(index + 1).padStart(2, '0'), 'symbol-label bg-light-primary text-primary fw-bolder fs-7 bt-tnum'));
    const titleCol = el('div', null, 'min-w-0 flex-grow-1');
    titleCol.append(el('h4', finding.title || 'Phát hiện vấn đề', 'bt-qi-finding-title'));

    const locStrip = el('div', null, 'bt-qi-location-strip mt-2');
    if (pb?.impactArea) {
      const areaPill = el('span', null, 'bt-qi-area-badge');
      areaPill.append(makeKi('geolocation', 2, 'fs-6'), document.createTextNode('Vấn đề ở đâu: ' + areaLabelOf(pb.impactArea)));
      locStrip.append(areaPill);
    }
    if (pb?.suggestedOwnerRole) {
      const ownerPill = el('span', null, 'bt-qi-owner-badge');
      ownerPill.append(makeKi('profile-user', 4, 'fs-6'), document.createTextNode('Phụ trách gợi ý: ' + pb.suggestedOwnerRole));
      locStrip.append(ownerPill);
    }
    if (pb?.suggestedPriority) {
      const [pLabel, pTone] = PRIO_MAP[pb.suggestedPriority] || PRIO_MAP.Normal;
      locStrip.append(el('span', pLabel, `badge badge-light-${pTone} fw-bold`));
    }
    if (locStrip.childNodes.length) titleCol.append(locStrip);
    titleGroup.append(numSym, titleCol);
    head.append(titleGroup);
    card.append(head);

    if (finding.observation) {
      const obs = el('p', null, 'mb-0 fs-7');
      obs.append(el('strong', 'Ghi nhận thực tế: '), document.createTextNode(finding.observation));
      card.append(obs);
    }
    const rootCauseText = pb?.rootCauseHypothesis || finding.inference || '';
    if (rootCauseText) {
      const inf = el('p', null, 'mb-0 fs-7 bt-qi-subtitle');
      inf.append(el('strong', 'Nhận định nguyên nhân: '), document.createTextNode(rootCauseText));
      card.append(inf);
    }

    const quotes = Array.isArray(finding.evidence) ? finding.evidence.slice(0, 2) : [];
    if (quotes.length) {
      const qList = el('div', null, 'bt-qi-quote-list');
      for (const cite of quotes) {
        const bq = el('blockquote', null, 'bt-qi-quote');
        bq.append(el('p', `“${cite.quote || ''}”`, 'mb-1'));
        const qMeta = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-2 fs-8 bt-qi-subtitle');
        qMeta.append(el('span', `${String(cite.source || 'nguồn công khai').toUpperCase()}${cite.publishedUtc ? ' · ' + String(cite.publishedUtc).slice(0, 10) : ''}`));
        if (cite.postId || cite.contentId) {
          const jumpBtn = el('button', 'Đọc ngữ cảnh gốc →', 'secondary bt-compact-btn');
          jumpBtn.type = 'button';
          jumpBtn.onclick = () => {
            if (typeof onJumpQuote === 'function') onJumpQuote(cite);
            else if (typeof openThread === 'function' && cite.postId) perform(() => openThread(cite.postId, cite.contentId));
          };
          qMeta.append(jumpBtn);
        }
        bq.append(qMeta);
        qList.append(bq);
      }
      card.append(qList);
    }

    const actions = Array.isArray(pb?.actions) && pb.actions.length
      ? pb.actions
      : (finding.hypothesis ? [{ title: finding.hypothesis, detail: finding.validationStep || '' }] : []);
    if (actions.length) {
      const actBox = el('div', null, 'bt-qi-actions-well');
      const actHead = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-2');
      actHead.append(
        el('strong', 'Giải pháp & Hành động gợi ý (cần kiểm chứng)', 'fs-7 fw-bold'),
        el('span', 'Honest AI · Đề xuất', 'badge badge-light-warning fw-bold')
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
    const evCount = Array.isArray(finding.evidence) ? finding.evidence.length : 0;
    const ceCount = Array.isArray(finding.counterEvidence) ? finding.counterEvidence.length : 0;
    foot.append(el('span', `${evCount} dẫn chứng nguyên văn · ${ceCount} ý kiến trái chiều`, 'fs-8 bt-qi-subtitle bt-tnum'));

    const btnGroup = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
    if (window.businessSession?.user && window.BrandTrackerPlaybookCrm?.open) {
      const crmBtn = el('button', 'Chuyển vào CRM', 'btn btn-sm btn-primary fw-bold');
      crmBtn.type = 'button';
      crmBtn.onclick = () => window.BrandTrackerPlaybookCrm.open(finding, answer, preferredBrandId || null);
      btnGroup.append(crmBtn);
    }
    foot.append(btnGroup);
    card.append(foot);

    return card;
  }

  // =========================================================================
  // PART A: Thread Detail Quick Insight & 0-Token Sentiment Pulse (#thread)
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
      pulseHost.setAttribute('aria-label', 'Điểm nóng cảm xúc và phản ánh tiêu cực cục bộ');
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
    const neg = Number(sp.negativeCount || 0);
    const mix = Number(sp.mixedCount || 0);
    const pos = Number(sp.positiveCount || 0);
    const neu = Number(sp.neutralCount || 0);
    const polTotal = neg + mix + pos + neu;
    const negMixPct = pct(neg + mix, polTotal);

    pulseHost.replaceChildren();

    const head = el('div', null, 'bt-qi-card-head');
    const headLeft = el('div', null, 'd-flex align-items-center gap-3 min-w-0');
    const titleWrap = el('div', null, 'min-w-0');
    const titleLine = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
    titleLine.append(
      el('h3', 'Điểm nóng cảm xúc & Khâu nghi ngờ', 'bt-qi-title'),
      el('span', 'Điểm nóng phản ánh từ phễu lọc cục bộ (0 token)', 'badge badge-light-info fw-semibold')
    );
    titleWrap.append(
      titleLine,
      el('p', `Quan sát ${Number(sp.observedComments || 0).toLocaleString('vi-VN')} bình luận · Giữ ${Number(sp.keptComments || 0).toLocaleString('vi-VN')} có tín hiệu · Lọc ${Number(sp.skippedNoise || 0).toLocaleString('vi-VN')} nhiễu`, 'bt-qi-subtitle bt-tnum')
    );
    headLeft.append(makeSymbol('chart-pie-simple', 2, 'info', 'symbol-35px'), titleWrap);

    const headRight = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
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
      ]) {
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

    // 2. Suspected Areas chips (Khâu nghi ngờ phát sinh vấn đề)
    const areas = Array.isArray(sp.suspectedAreas) ? sp.suspectedAreas : [];
    if (areas.length) {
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

    // 3. Top Negative / Mixed Verbatim Signals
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

    const head = el('div', null, 'bt-qi-card-head');
    const headLeft = el('div', null, 'd-flex align-items-center gap-3 min-w-0');
    const titleWrap = el('div', null, 'min-w-0');
    const titleRow = el('div', null, 'd-flex flex-wrap align-items-center gap-2');
    titleRow.append(
      el('h3', 'AI Insight & Giải pháp cho bài viết này', 'bt-qi-title'),
      el('span', `Đối tượng: ${targetLabel}`, 'badge badge-light-primary fw-bold')
    );
    titleWrap.append(
      titleRow,
      el('p', answer
        ? 'Kết quả AI đã kiểm chứng trích dẫn nguyên văn · Xem lại 0 token.'
        : 'Bấm 1 nút để AI chỉ rõ vấn đề ở khâu nào, trích dẫn nguyên văn và đề xuất hành động — không cần duyệt tay từng bình luận.', 'bt-qi-subtitle')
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
      st.append(makeSymbol('cpu', 5, 'primary', 'symbol-30px'), el('span', 'Đang chạy phễu lọc 5 tầng, tổng hợp AI, kiểm chứng trích dẫn nguyên văn và tạo Playbook hành động…', 'fw-semibold fs-7'));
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
      } else {
        if (data.isSyntheticFixture) {
          body.append(el('p', 'Bài mẫu thử nghiệm (fixture) chỉ dùng cho phễu lọc cục bộ (0 token); hãy chọn một bài viết thu thập thực tế để chạy tổng hợp AI.', 'bt-qi-subtitle mb-0'));
        } else if (data.aiReady === false) {
          body.append(el('p', 'Mô hình AI chưa được bật cấu hình trên máy chủ. Bạn vẫn xem được điểm nóng phản ánh cục bộ (0 token) ở thẻ bên dưới.', 'bt-qi-subtitle mb-0'));
        } else {
          const ctaRow = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-3');
          ctaRow.append(el('span', `Chưa có bản phân tích AI cho bài viết này. Bấm “Phân tích AI ngay” để AI tự động đọc phản hồi về ${targetLabel} và đề xuất giải pháp.`, 'fs-7'));
          body.append(ctaRow);
        }
      }
    }

    quickHost.append(head, body);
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

  async function runThreadQuickAi() {
    const postId = threadState.postId || currentThreadId;
    if (!postId || threadState.runningAi) return;
    const ticket = ++threadTicket;
    const owner = getActorId();
    const brandId = threadState.data?.target?.brandId || null;

    threadState.runningAi = true;
    threadState.error = '';
    paintThreadQuickInsight();

    try {
      const payload = brandId ? { brandId } : {};
      const res = await api('/api/threads/' + encodeURIComponent(postId) + '/quick-insight', 'POST', payload);
      if (ticket !== threadTicket || currentThreadId !== postId || getActorId() !== owner) return;
      threadState.runningAi = false;
      threadState.data = {
        ...(threadState.data || { postId }),
        target: res?.target || threadState.data?.target || null,
        latestAiAnswer: res?.answer || null
      };
      paintThreadQuickInsight();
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
  // PART B: Analysis Page (/explore) — 1-Click Brand Insight (#research-quick-insight)
  // =========================================================================
  let exploreBrands = [];
  let exploreBrandsOwner = undefined;
  let exploreBrandsLoaded = false;
  let exploreBusy = false;
  let exploreLastResult = null;
  let exploreLastError = '';
  let exploreReqTicket = 0;

  function ensureExploreQuickInsight() {
    const discovery = document.getElementById('discovery');
    if (!discovery) return null;
    let host = document.getElementById('research-quick-insight');
    if (host) return host;

    host = el('section', null, 'bt-qi-card bt-focal-primary-card');
    host.id = 'research-quick-insight';
    host.setAttribute('aria-label', '1-Click AI phân tích tổng thể theo Thương hiệu');
    host.hidden = true;

    const head = el('div', null, 'bt-qi-card-head');
    const headLeft = el('div', null, 'd-flex align-items-center gap-3 min-w-0');
    const titleWrap = el('div', null, 'min-w-0');
    titleWrap.append(
      el('h2', 'AI Phân tích Vấn đề & Giải pháp theo Thương hiệu', 'bt-qi-title'),
      el('p', 'Chọn thương hiệu và bấm 1 nút duy nhất — AI tổng hợp toàn bộ kho hội thoại, chỉ rõ vấn đề ở khâu nào, trích dẫn nguyên văn và đề xuất Playbook CRM.', 'bt-qi-subtitle')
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
    });

    controls.addEventListener('submit', (ev) => {
      ev.preventDefault();
      void runBrandQuickInsight();
    });

    const cardBody = discovery.querySelector(':scope > .card-body');
    if (cardBody) cardBody.prepend(host);
    else discovery.prepend(host);

    return host;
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
    const features = window.BrandTrackerFeatures;
    if (!features?.isLoaded() || !features.isVisible('analysis.oneClickBrandInsight')) return;
    const owner = getActorId();
    if (exploreBrandsOwner === owner && exploreBrandsLoaded) return;
    exploreBrandsOwner = owner;
    exploreBrands = [];
    exploreBrandsLoaded = false;

    if (!window.businessSession?.user) {
      exploreBrandsLoaded = true;
      populateExploreBrandSelect();
      return;
    }

    try {
      const list = await api('/api/crm/brands');
      if (getActorId() !== owner) return;
      exploreBrands = Array.isArray(list) ? list : [];
      exploreBrandsLoaded = true;
      populateExploreBrandSelect();
    } catch {
      if (getActorId() !== owner) return;
      exploreBrandsLoaded = true;
      populateExploreBrandSelect();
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
    const openFullBtn = el('button', 'Mở báo cáo chi tiết →', 'secondary bt-compact-btn flex-shrink-0');
    openFullBtn.type = 'button';
    openFullBtn.onclick = () => {
      if (typeof window.renderResearchAnswer === 'function') {
        showPage('problems');
        const tEl = document.getElementById('discovery-title');
        if (tEl) tEl.textContent = `Phân tích nhanh · ${target?.brandName || target?.focus || 'Thương hiệu'}`;
        window.renderResearchAnswer(answer);
      }
    };
    ovw.append(ovwCopy, openFullBtn);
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
            preferredBrandId: target?.brandId || null
          }));
        });
      } else {
        findingsWrap.append(el('p', 'Chưa tìm thấy đủ bằng chứng phản ánh rõ ràng trong kho hiện tại. Hãy thu thập thêm bài viết cho thương hiệu này.', 'bt-qi-subtitle mb-0'));
      }
    }
    host.append(findingsWrap);
  }

  async function runBrandQuickInsight() {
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

    try {
      const body = {};
      if (brandId) body.brandId = brandId;
      if (focusVal) body.focus = focusVal;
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

  window.addEventListener('brandtracker:session-changed', () => {
    exploreBrandsOwner = undefined;
    exploreBrandsLoaded = false;
    exploreLastResult = null;
    exploreLastError = '';
    resetThreadState();
    syncExploreQuickInsight();
  });

  document.getElementById('close-thread')?.addEventListener('click', resetThreadState);

  window.BrandTrackerQuickInsight = Object.freeze({
    onThreadOpen: (id) => { void loadThreadLatestInsight(id); },
    resetThread: resetThreadState,
    syncExplore: syncExploreQuickInsight
  });

  syncExploreQuickInsight();
})();
