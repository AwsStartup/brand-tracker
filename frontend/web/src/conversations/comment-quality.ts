(() => {
  let generation = 0;
  const labels = {
    Candidate: 'Có tín hiệu cụ thể',
    Uncertain: 'Cần đọc ngữ cảnh',
    NoText: 'Không có văn bản',
    PositiveCue: 'Dấu hiệu tích cực (quy tắc)',
    NegativeCue: 'Dấu hiệu tiêu cực (quy tắc)',
    MixedCue: 'Cảm xúc hỗn hợp (quy tắc)',
    Positive: 'Tích cực (ONNX cục bộ)',
    Negative: 'Tiêu cực (ONNX cục bộ)',
    Mixed: 'Khen chê đan xen (ONNX cục bộ)',
    Neutral: 'Trung tính (ONNX cục bộ)',
    Unknown: 'Chưa xác định',
    'pain-candidate': 'Khó khăn',
    'experience-candidate': 'Trải nghiệm',
    'solution-candidate': 'Giải pháp',
    'counterpoint-candidate': 'Phản biện',
    question: 'Câu hỏi',
    'agreement-context-required': 'Đồng tình · cần ngữ cảnh',
    'external-reference-unverified': 'Có liên kết · chưa xác minh',
    'speculation-candidate': 'Giả định / phỏng đoán',
    'figurative-context-required': 'Cách nói bóng / đùa · cần ngữ cảnh',
    'quoted-context-required': 'Có lời dẫn lại · cần xác định người nói',
    'vi-teencode-normalized': 'Có chuẩn hóa teencode để đọc tín hiệu',
    'ambiguous-shorthand-preserved': 'Từ viết tắt chưa rõ nghĩa · giữ nguyên',
    'cost-or-time-detail': 'Có chi phí / thời gian',
    'reason-given': 'Có lý do',
    'attempt-or-solution': 'Có cách xử lý',
    'first-person-context': 'Có lời kể cá nhân',
    'missing-or-cyclic-context': 'Thiếu ngữ cảnh / vòng lặp',
    'repeated-text-not-proof-of-bot': 'Văn bản lặp · chưa biết nguyên nhân',
    'near-duplicate-semantic-group': 'Gần trùng ngữ nghĩa (E5) · gộp nhóm ưu tiên',
    'local-sentiment-negative': 'Cực tính tiêu cực (ONNX)',
    'local-sentiment-positive': 'Cực tính tích cực (ONNX)',
    'local-sentiment-clause-mixed': 'Tách mệnh đề khen/chê đan xen (ONNX)',
    empty: 'Thiếu văn bản',
    'retain-with-parent': 'Đọc cùng comment cha'
  };

  const sentShort = {
    Negative: ['Tiêu cực', 'danger'],
    NegativeCue: ['Tiêu cực (quy tắc)', 'danger'],
    Mixed: ['Khen chê đan xen', 'warning'],
    MixedCue: ['Hỗn hợp (quy tắc)', 'warning'],
    Positive: ['Tích cực', 'success'],
    PositiveCue: ['Tích cực (quy tắc)', 'success'],
    Neutral: ['Trung tính', 'info'],
    Unknown: ['Chưa xác định', 'secondary']
  };

  function makeKi(iconName, paths, cls) {
    const ic = el('i', null, `ki-duotone ki-${iconName} ${cls}`);
    ic.setAttribute('aria-hidden', 'true');
    for (let i = 1; i <= paths; i++) ic.append(el('span', null, `path${i}`));
    return ic;
  }

  function makeSymbol(iconName, paths, tone, size = 'symbol-30px') {
    const sym = el('span', null, `symbol ${size} flex-shrink-0`);
    sym.setAttribute('aria-hidden', 'true');
    const lbl = el('span', null, `symbol-label bg-light-${tone} text-${tone}`);
    lbl.append(makeKi(iconName, paths, `fs-4 text-${tone}`));
    sym.append(lbl);
    return sym;
  }

  function buildFunnelPanel(funnel) {
    const wrap = el('section', null, 'bt-cq-funnel rounded p-3 mb-2');
    wrap.setAttribute('aria-label', 'Phễu lọc Pre-AI và phân bổ cảm xúc cục bộ');

    const observed = Number(funnel.observed) || 0;
    const skippedNoise = Number(funnel.skippedNoise) || 0;
    const contextOnly = Number(funnel.contextOnly) || 0;
    const eligibleKeep = Number(funnel.eligibleKeep) || 0;
    const semDup = Number(funnel.semanticDuplicates) || 0;
    const scored = Number(funnel.localSentimentScored) || 0;
    const negative = Number(funnel.negative) || 0;
    const mixed = Number(funnel.mixed) || 0;
    const positive = Number(funnel.positive) || 0;
    const neutral = Number(funnel.neutral) || 0;

    const pct = (n, d) => (d > 0 ? Math.round((n * 100) / d) : 0);

    const grid = el('div', null, 'bt-cq-funnel-grid');
    const steps = [
      ['Quan sát', observed, 'Bình luận khả dụng', 'primary'],
      ['Lọc nhiễu MXH', skippedNoise, `${pct(skippedNoise, observed)}% bỏ qua`, 'warning'],
      ['Giữ phân tích', eligibleKeep, contextOnly > 0 ? `+${contextOnly} chỉ ngữ cảnh` : `${pct(eligibleKeep, observed)}% đạt chuẩn`, 'info'],
      ['ONNX cục bộ', scored, '0 token LLM', 'success']
    ];
    for (const [title, val, sub, tone] of steps) {
      const tile = el('div', null, 'bt-cq-funnel-tile rounded p-2');
      const top = el('div', null, 'd-flex align-items-center justify-content-between gap-1');
      top.append(el('span', title, 'bt-cq-funnel-lbl'), el('strong', val.toLocaleString('vi-VN'), `bt-cq-funnel-val bt-tnum text-${tone}`));
      tile.append(top, el('span', sub, 'bt-cq-funnel-sub d-block'));
      grid.append(tile);
    }
    wrap.append(grid);

    if (semDup > 0) {
      const dupRow = el('div', null, 'd-flex flex-wrap align-items-center gap-2 mt-2');
      dupRow.append(el('span', `Trùng ngữ nghĩa (E5): ${semDup.toLocaleString('vi-VN')} bình luận`, 'badge badge-light-info fw-semibold bt-tnum'));
      wrap.append(dupRow);
    }

    const polTotal = negative + mixed + positive + neutral;
    if (polTotal > 0) {
      const barHead = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-2 mt-3 mb-1');
      barHead.append(
        el('span', 'Phân bổ cảm xúc cục bộ', 'fw-bold fs-8'),
        el('span', `Tiêu cực + Đan xen: ${pct(negative + mixed, polTotal)}%`, 'badge badge-light-danger fw-bold bt-tnum')
      );
      const bar = el('div', null, 'bt-sent-bar');
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', `Tiêu cực ${negative}, Đan xen ${mixed}, Tích cực ${positive}, Trung tính ${neutral}`);
      for (const [val, cls, lbl] of [
        [negative, 'bt-sent-seg-negative', 'Tiêu cực'],
        [mixed, 'bt-sent-seg-mixed', 'Khen chê đan xen'],
        [positive, 'bt-sent-seg-positive', 'Tích cực'],
        [neutral, 'bt-sent-seg-neutral', 'Trung tính']
      ] as Array<[number, string, string]>) {
        if (val <= 0) continue;
        const seg = el('span', null, `bt-sent-seg ${cls}`);
        seg.style.width = ((val * 100) / polTotal).toFixed(2) + '%';
        seg.title = `${lbl}: ${val.toLocaleString('vi-VN')} (${pct(val, polTotal)}%)`;
        bar.append(seg);
      }
      const legend = el('div', null, 'd-flex flex-wrap gap-1 mt-2');
      for (const [lbl, val, tone] of [
        ['Tiêu cực', negative, 'danger'],
        ['Đan xen', mixed, 'warning'],
        ['Tích cực', positive, 'success'],
        ['Trung tính', neutral, 'info']
      ]) {
        legend.append(el('span', `${lbl}: ${val.toLocaleString('vi-VN')}`, `badge badge-light-${tone} fw-bold bt-tnum`));
      }
      wrap.append(barHead, bar, legend);
    }

    return wrap;
  }

  window.loadCommentQuality = async id => {
    const version = ++generation, host = $('comment-quality');
    if (!host) return;
    host.dataset.btFeature = 'thread.qualityMatrixDetail';
    if (window.BrandTrackerFeatures?.isLoaded?.() && !window.BrandTrackerFeatures.isVisible('thread.qualityMatrixDetail')) {
      host.hidden = true;
    }
    host.replaceChildren(el('p', 'Đang đánh giá tín hiệu trong hội thoại…', 'hint'));
    const current = () => version === generation && currentThreadId === id;
    try {
      const data = await api('/api/threads/' + encodeURIComponent(id) + '/comment-quality');
      if (!current()) return;
      host.replaceChildren();

      const hasLocalOnnx = (data.localSentimentCount || 0) > 0 || (data.funnel?.localSentimentScored || 0) > 0;
      const headRow = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-2 mb-2');
      const headLeft = el('div', null, 'd-flex align-items-center gap-2 min-w-0');
      headLeft.append(makeSymbol('shield-search', 2, hasLocalOnnx ? 'success' : 'primary', 'symbol-30px'), el('h3', 'Giá trị thông tin trong bình luận', 'fs-6 fw-bold mb-0'));
      const modeBadge = el('span', hasLocalOnnx ? 'ONNX INT8 · 0 token' : 'Sàng lọc quy tắc', `badge ${hasLocalOnnx ? 'badge-light-success' : 'badge-light'} fw-bold`);
      headRow.append(headLeft, modeBadge);

      const summary = el('p', `${data.concreteCandidates}/${data.observed} comment có tín hiệu cụ thể · ${data.contextMissing} thiếu ngữ cảnh · ${data.repeatedComments} có văn bản lặp`, 'hint fw-semibold bt-tnum mb-2');
      const funnelPanel = data.funnel ? buildFunnelPanel(data.funnel) : null;
      const note = el('p', hasLocalOnnx
        ? 'Kết hợp quy tắc cấu trúc và mô hình cảm xúc ONNX cục bộ (0 lượt gọi LLM trả phí). Nhãn gợi ý chưa thay thế duyệt thủ công.'
        : 'Sàng lọc bằng quy tắc, không tốn lượt AI. Điểm ưu tiên đọc chưa phải độ tin cậy; chưa kết luận bot/người.', 'hint mb-2');

      const details = el('details', null, 'bt-quality-details'), title = el('summary', 'Xem thang đánh giá từng comment'), list = el('div', null, 'd-grid gap-2 mt-2');
      details.id = 'thread-quality';
      details.append(title, list);
      host.append(headRow, summary, ...(funnelPanel ? [funnelPanel] : []), note, details);
      if (!window.ThreadEvidenceWorkspace) window.mountThreadSynthesis?.(host, id, current);

      const render = item => {
        const a = item.assessment;
        const isClauseMixed = a.clauseMixed === true;
        const card = el('details', null, `quality-comment${isClauseMixed ? ' is-clause-mixed' : ''}`);
        if (isClauseMixed) card.dataset.clauseMixed = 'true';

        const [sShort, sTone] = sentShort[a.sentiment] || [labels[a.sentiment] || a.sentiment || 'Chưa xác định', 'secondary'];
        const confPct = typeof a.confidence === 'number' ? Math.round(a.confidence * 100) : null;
        const sum = el('summary', null, 'bt-cq-item-summary');
        const badgesRow = el('span', null, 'bt-cq-summary-badges');
        badgesRow.append(
          el('span', `${a.priority}/100`, 'badge badge-light-primary fw-bold bt-tnum'),
          el('span', labels[a.value] || a.value, 'badge badge-light fw-semibold'),
          ...(isClauseMixed && a.sentiment === 'Mixed' ? [] : [el('span', sShort, `badge badge-light-${sTone} fw-bold`)])
        );
        if (isClauseMixed) {
          badgesRow.append(el('span', 'Khen chê đan xen · Đối lập', 'badge badge-light-warning fw-bold bt-clause-mixed-pill'));
        }
        if (a.binaryPolarity) {
          const isNeg = a.binaryPolarity === 'Negative';
          const polLabel = `2 cực tính: ${isNeg ? 'Tiêu cực' : 'Tích cực'}${confPct != null ? ' · ' + confPct + '%' : ''}`;
          badgesRow.append(el('span', polLabel, `badge badge-light-${isNeg ? 'danger' : 'success'} fw-bold bt-tnum`));
        }
        if (a.semanticDuplicateGroup) {
          badgesRow.append(el('span', `Trùng ngữ nghĩa E5`, 'badge badge-light-info fw-semibold'));
        }
        const previewSpan = el('span', item.preview || 'Không có văn bản', 'bt-cq-summary-preview');
        sum.append(badgesRow, previewSpan);
        card.append(sum);

        if (isClauseMixed) {
          card.append(el('div', 'Phát hiện liên từ đối lập (khen chê đan xen) — hãy đọc kỹ vế phàn nàn để tách khía cạnh vấn đề thương hiệu.', 'bt-cq-clause-alert mt-2'));
        }

        const polarityTag = a.binaryPolarity
          ? ` · 2 cực tính: ${a.binaryPolarity === 'Negative' ? 'Tiêu cực' : 'Tích cực'}${confPct != null ? ' (' + confPct + '%)' : ''}`
          : '';
        card.append(el('p', (a.roles || []).map(r => labels[r] || r).join(' · ') || 'Chưa nhận diện vai trò', 'hint mt-2'));
        card.append(el('p', `Cụ thể ${a.specificity}/3 · Trải nghiệm ${a.experience}/2 · Lý do ${a.reasoning}/2 · Hành động ${a.actionability}/2`, 'bt-tnum'));
        card.append(el('p', `${labels[a.sentiment] || a.sentiment}${polarityTag} · ${a.contextComplete ? 'Có chuỗi ngữ cảnh trong kho' : 'Chưa đủ ngữ cảnh'} · Tương tác ${a.engagementCount ?? 'chưa rõ'} · ${a.replyCount} reply đã thu thập`, 'hint bt-tnum'));
        if (Array.isArray(a.reasons) && a.reasons.length) {
          card.append(el('p', a.reasons.map(r => labels[r] || r).join(' · '), 'hint'));
        }
        const inspect = el('button', 'Đọc trong hội thoại →', 'secondary');
        inspect.type = 'button';
        inspect.onclick = () => perform(() => openThread(id, a.contentId));
        card.append(inspect);
        list.append(card);
      };

      (data.items || []).forEach(render);
      const more = el('button', 'Xem thêm 50 comment', 'secondary');
      more.type = 'button';
      let next = data.nextOffset;
      more.hidden = next == null;
      details.append(more);
      more.onclick = async () => {
        more.disabled = true;
        try {
          const page = await api('/api/threads/' + encodeURIComponent(id) + '/comment-quality?offset=' + next);
          if (!current()) return;
          if (page.snapshot !== data.snapshot) { await window.loadCommentQuality(id); return; }
          (page.items || []).forEach(render);
          next = page.nextOffset;
          more.hidden = next == null;
        } catch {
          if (current()) { more.textContent = 'Chưa tải được · thử lại'; }
        } finally {
          more.disabled = false;
        }
      };
    } catch (error) {
      if (current()) {
        host.replaceChildren(el('p', error.message === 'ThreadScopeTooLarge'
          ? 'Hội thoại vượt 5.000 comment; cần chế độ đánh giá theo lô.'
          : 'Chưa tải được thang đánh giá comment. Mở lại hội thoại để thử lại.', 'hint'));
      }
    }
  };
})();
