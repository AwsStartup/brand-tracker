(() => {
  const running = new Set();

  window.mountThreadSynthesis = (host, id, current) => {
    host.synthesisAbort?.abort();
    const lifetime = new AbortController();
    host.synthesisAbort = lifetime;

    const panel = el('section', null, 'thread-synthesis card card-flush bt-focal-primary-card');

    // Tinted Metronic Focal Header
    const head = el('div', null, 'card-header bt-synth-head d-flex flex-wrap align-items-center justify-content-between gap-2');
    const headLeft = el('div', null, 'd-flex align-items-center gap-3 min-w-0');
    if (typeof makeThreadKiSymbol === 'function') {
      headLeft.append(makeThreadKiSymbol('abstract-26', 2, 'primary', 'symbol-35px'));
    }
    const headCopy = el('div', null, 'min-w-0');
    headCopy.append(
      el('h3', 'Tổng hợp có dẫn chứng (AI)', 'fs-5 fw-bolder mb-0'),
      el('p', 'AI tổng hợp và kiểm chứng từ bằng chứng được phép · Lượt mới tính vào hạn mức của gói.', 'hint mb-0')
    );
    headLeft.append(headCopy);

    const reviewButton = el('button', 'Sàng lọc và chốt bằng chứng', 'secondary bt-compact-btn');
    reviewButton.type = 'button';
    reviewButton.onclick = () => perform(async () => {
      if (host.dataset.reviewBrandId && window.ThreadEvidenceWorkspace?.openReview) {
        return ThreadEvidenceWorkspace.openReview(id, host.dataset.reviewBrandId);
      }
      if (currentThreadId !== id) await openThread(id);
      window.ThreadEvidenceWorkspace?.selectReview();
    });
    head.append(headLeft, reviewButton);

    const body = el('div', null, 'card-body bt-synth-body');
    const reviewInfo = el('p', null, 'hint bt-synth-review-pill mb-3');

    const form = el('form', null, 'bt-synth-form');
    const fieldsGrid = el('div', null, 'bt-synth-fields');

    const focusLabel = el('label', 'Thương hiệu / doanh nghiệp / cá nhân có thương hiệu', 'bt-synth-label');
    const focus = el('input');
    focus.className = 'form-control form-control-sm form-control-solid mt-1';
    focus.maxLength = 120;
    focus.required = true;
    focus.placeholder = 'Tên chính xác của đối tượng trong bài viết';
    focusLabel.append(focus);

    const label = el('label', 'Câu hỏi cho bài viết này', 'bt-synth-label');
    const input = el('textarea');
    input.className = 'form-control form-control-sm form-control-solid mt-1';
    input.rows = 2;
    input.maxLength = 500;
    input.required = true;
    input.value = 'Đối tượng thương hiệu đã chọn gặp vấn đề gì trong bài viết và các phản hồi? Đề xuất cách cải thiện, giữ phản chứng và điều chưa đủ bằng chứng.';
    label.append(input);

    fieldsGrid.append(focusLabel, label);

    const actionsBar = el('div', null, 'bt-synth-actions d-flex flex-wrap align-items-center gap-2');
    const submit = el('button', 'Tổng hợp bài này', 'btn btn-sm btn-primary fw-bold');
    submit.type = 'submit';
    const fresh = el('button', 'Tạo lượt mới', 'secondary bt-compact-btn');
    fresh.type = 'button';
    fresh.hidden = true;
    const state = el('p', null, 'hint mb-0 bt-synth-status');
    state.setAttribute('role', 'status');
    actionsBar.append(submit, fresh, state);

    form.append(fieldsGrid, actionsBar);

    const result = el('div', null, 'thread-synthesis-result');
    body.append(reviewInfo, form, result);
    panel.append(head, body);
    host.append(panel);

    const reviewSnapshot = () => {
      const snapshot = window.ThreadEvidenceWorkspace?.snapshot(id);
      return host.dataset.reviewBrandId && snapshot?.brandId !== host.dataset.reviewBrandId ? null : snapshot;
    };
    const requireReview = () => !!window.businessSession?.enabled || host.dataset.requireReviewedEvidence === 'true';

    const syncReview = () => {
      if (!current()) return;
      const snapshot = reviewSnapshot();
      const required = requireReview();
      focus.readOnly = required;
      if (snapshot) focus.value = snapshot.brandName;
      submit.disabled = required && !snapshot;
      reviewInfo.classList.toggle('is-ready', Boolean(snapshot));
      reviewInfo.textContent = snapshot
        ? 'Dùng bản chốt đã duyệt · ' + snapshot.anchors + ' bình luận · hiệu lực đến ' + new Date(snapshot.expiresUtc).toLocaleTimeString('vi-VN')
        : 'Chọn thương hiệu, duyệt phản hồi và xác nhận ngữ cảnh ở tab Sàng lọc trước khi phân tích.';
    };
    window.addEventListener('brandtracker:review-changed', syncReview, { signal: lifetime.signal });
    syncReview();

    let newRequest = false;
    fresh.onclick = () => { newRequest = true; form.requestSubmit(); };

    form.onsubmit = async event => {
      event.preventDefault();
      const question: Record<string, any> = { q: input.value.trim(), mode: 'feedback', focus: focus.value.trim(), postIds: [id] };
      if (!question.q) return;
      const snapshot = reviewSnapshot();
      if (requireReview() && !snapshot) {
        state.textContent = 'Cần chốt bằng chứng đã duyệt trước khi phân tích.';
        return;
      }
      if (snapshot) { question.reviewSnapshotId = snapshot.id; question.focus = snapshot.brandName; }
      const signature = JSON.stringify(question);
      if (running.has(signature)) {
        state.textContent = 'Lượt này đang chạy. Chờ hoàn tất rồi kiểm tra lại.';
        return;
      }
      let receipt;
      try { receipt = JSON.parse(sessionStorage.getItem('problemradar.thread-synthesis.request') || 'null'); } catch {}
      const requestKey = !newRequest && receipt?.signature === signature ? receipt.requestKey : crypto.randomUUID();
      newRequest = false;
      try { sessionStorage.setItem('problemradar.thread-synthesis.request', JSON.stringify({ signature, requestKey })); } catch {}

      running.add(signature);
      submit.disabled = true;
      fresh.disabled = true;
      input.disabled = true;
      result.replaceChildren();
      state.textContent = 'Đang chọn bằng chứng, nối ngữ cảnh và kiểm tra kết luận…';
      const processing = window.ProcessingStudio?.create(result, { question: question.q, title: 'Kiểm tra cache & ngữ cảnh bài viết', focus: true });
      try {
        const response = api('/api/research/answers', 'POST', { question, requestKey });
        processing?.followAnswer(requestKey);
        const answer = await response;
        if (!current()) return;
        processing?.dispose();
        state.textContent = answer.replayed
          ? 'Kết quả đã lưu · không trừ lượt mới'
          : answer.status === 'insufficient'
            ? 'Chưa đủ bằng chứng phù hợp'
            : 'Tổng hợp có dẫn chứng · cần người đánh giá xác nhận';

        const overviewCard = el('div', null, 'bt-synth-overview-card');
        overviewCard.append(el('h3', answer.overview || 'Chưa có kết luận đủ bằng chứng', 'fs-5 fw-bold mb-1'));
        const c = answer.coverage;
        overviewCard.append(el('p', `Đã đọc ${c.sampledComments}/${c.availableComments} comment trong phạm vi bài · ${answer.usage.calls}/3 lượt gọi AI`, 'hint mb-0'));
        const branches = window.renderResearchBranchCoverage?.(c);
        if (branches) overviewCard.append(branches);
        result.append(overviewCard);

        const findingsGrid = el('div', null, 'bt-synth-findings-grid');
        for (const finding of answer.findings) {
          const card = el('article', null, 'research-finding bt-finding-card');
          card.append(el('h4', finding.title, 'bt-finding-title'));
          const basis = window.renderResearchFindingBasis?.(finding);
          if (basis) card.append(basis);

          const partsGrid = el('div', null, 'bt-finding-parts-grid');
          for (const [heading, text, tone] of [
            ['Bằng chứng', finding.observation, 'evidence'],
            ['Suy luận', finding.inference, 'inference'],
            ['Giải pháp đề xuất · cần kiểm chứng', finding.hypothesis, 'hypothesis'],
            ['Cách kiểm chứng', finding.validationStep, 'validation']
          ]) {
            if (text) {
              const part = el('div', null, 'research-part bt-finding-part is-' + tone);
              part.append(el('strong', heading), el('p', text));
              partsGrid.append(part);
            }
          }
          card.append(partsGrid);

          for (const [heading, quotes] of [['Đối chiếu lời gốc', finding.evidence], ['Phản biện', finding.counterEvidence]]) {
            if (!quotes.length) continue;
            const details = el('details', null, 'bt-finding-quotes');
            details.append(el('summary', `${heading} · ${quotes.length}`));
            for (const quote of quotes) {
              const block = el('blockquote');
              block.append(el('p', quote.quote));
              const open = el('button', 'Đọc ngữ cảnh', 'secondary bt-compact-btn');
              open.type = 'button';
              open.onclick = () => perform(() => openThread(quote.postId, quote.contentId));
              block.append(open);
              details.append(block);
            }
            card.append(details);
          }
          findingsGrid.append(card);
        }
        if (answer.findings.length) result.append(findingsGrid);

        const gaps = el('details', null, 'bt-synth-gaps');
        gaps.append(el('summary', 'Giới hạn kết luận'));
        const list = el('ul');
        answer.dataGaps.forEach(g => list.append(el('li', g)));
        gaps.append(list);
        result.append(gaps);
        fresh.hidden = false;
        submit.textContent = 'Xem lại lượt này';
        window.ProcessingStudio?.reveal(result, true);
      } catch (error) {
        if (current()) {
          state.textContent = error.message;
          submit.textContent = 'Kiểm tra lại lượt này';
          fresh.hidden = false;
        }
      } finally {
        processing?.dispose();
        running.delete(signature);
        submit.disabled = false;
        fresh.disabled = false;
        input.disabled = false;
        syncReview();
      }
    };
  };
})();
