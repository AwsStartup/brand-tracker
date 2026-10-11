/* Research answers lead with findings; original comments remain one click away. */
(() => {
  const form = $('discovery-form');
  form.classList.add('research-form');
  $('discovery-results').classList.add('research-results');
  const modeRow = el('div', null, 'research-modes'); modeRow.setAttribute('role', 'group'); modeRow.setAttribute('aria-label', 'Mục tiêu nghiên cứu');
  let mode = 'startup', signature = '', requestKey = '', busy = false;
  const buttons = [];
  const focusLabel = el('label', null, 'research-focus');
  const focusText = el('span', 'Lĩnh vực hoặc nhóm người dùng');
  const focus = el('input'); focus.id = 'research-focus'; focus.maxLength = 120; focus.placeholder = 'Ví dụ: nông nghiệp, cửa hàng nhỏ, sinh viên…';
  focusLabel.append(focusText, focus);
  const options = el('div', null, 'research-scope'); options.append(focusLabel);
  const dates = el('details', null, 'research-dates'); dates.append(el('summary', 'Thời gian bằng chứng'));
  for (const [id, label] of [['discovery-from', 'Đăng từ ngày'], ['discovery-to', 'Đến trước ngày']]) {
    const field = $(id), wrapper = el('label', label); wrapper.append(field); dates.append(wrapper);
  }
  options.append(dates);
  const source = $('discovery-source').closest('label'); options.append(source);
  source.querySelectorAll('option[value="fixture"],option[value="legacy"]').forEach(option => option.remove());
  const help = el('p', 'Tổng hợp từ kho hội thoại · Bằng chứng, suy luận và hướng kiểm chứng được tách rõ.', 'research-help');
  const examples = el('div', null, 'research-examples');
  const questions = {
    startup: [['Cửa hàng nhỏ', 'Cửa hàng nhỏ đang gặp khó khăn gì khi vận hành?', 'Cửa hàng nhỏ'], ['Nông nghiệp', 'Người trồng rau gặp khó khăn gì khi tìm đầu ra?', 'Nông nghiệp — hộ trồng rau'], ['Công nghệ', 'Lập trình viên gặp khó khăn gì khi dùng công cụ AI?', 'Công nghệ và phần mềm']],
    feedback: [['AWS', 'Người dùng phản hồi gì về AWS?', 'Amazon Web Services (AWS)'], ['FPT Internet', 'Người dùng phản hồi gì về dịch vụ Internet FPT?', 'FPT Internet']]
  };
  function changeMode(value) {
    mode = value; focus.value = '';
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    focusText.textContent = mode === 'startup' ? 'Lĩnh vực hoặc nhóm người dùng' : 'Doanh nghiệp / sản phẩm';
    focus.placeholder = mode === 'startup' ? 'Ví dụ: nông nghiệp, cửa hàng nhỏ, sinh viên…' : 'Ví dụ: AWS, FPT Internet…';
    $('discovery-query').placeholder = mode === 'startup' ? 'Bạn muốn khám phá khó khăn của ai, trong lĩnh vực nào?' : 'Bạn muốn hiểu điều gì về trải nghiệm người dùng?';
    examples.replaceChildren(el('span', 'Câu hỏi mẫu', 'hint'));
    questions[mode].forEach(([label, query, target]) => {
      const b = el('button', label, 'secondary'); b.type = 'button';
      b.onclick = () => { focus.value = target; $('discovery-query').value = query; $('discovery-query').focus(); };
      examples.append(b);
    });
  }
  for (const [value, label] of [['startup', 'Ý tưởng startup'], ['feedback', 'Phản hồi doanh nghiệp']]) {
    const b = el('button', label, 'secondary'); b.type = 'button'; b.dataset.mode = value; b.onclick = () => changeMode(value); buttons.push(b); modeRow.append(b);
  }
  form.prepend(modeRow); form.querySelector('.discovery-input').after(options, help, examples);
  // Legacy label filters operate on old mentions and must not silently narrow a synthesized answer.
  form.querySelector('.search-options').hidden = true;
  $('discovery-filters').hidden = true; $('studio-active-filters').hidden = true;
  $('discovery-submit').textContent = 'Khám phá';
  document.querySelectorAll('.suggestions, .search-scope-details, .studio-summary').forEach(node => node.hidden = true);
  $('discovery-status').textContent = 'Chọn mục tiêu và câu hỏi để tổng hợp từ hội thoại trong kho.';
  const hero = document.querySelector('[data-page="explore"] h1'); if (hero) hero.textContent = 'Từ lời người dùng đến vấn đề đáng giải quyết';
  const desc = document.querySelector('.hero-description'); if (desc) desc.textContent = 'Khám phá cơ hội startup và hiểu phản hồi doanh nghiệp từ những hội thoại đã thu thập.';
  changeMode('startup');

  function question() {
    return {q: $('discovery-query').value.trim(), mode, focus: focus.value.trim() || null, source: $('discovery-source').value || null,
      from: $('discovery-from').value ? $('discovery-from').value + 'T00:00:00Z' : null,
      to: $('discovery-to').value ? $('discovery-to').value + 'T00:00:00Z' : null};
  }
  function suggestions(plan, area) {
    const choices = el('div', null, 'research-choices');
    for (const item of plan.suggestions || []) {
      const b = el('button', item.label, 'secondary'); b.type = 'button';
      b.onclick = () => { focus.value = item.focus; $('discovery-query').value = item.query; if (!item.focus) focus.focus(); else form.requestSubmit(); };
      choices.append(b);
    }
    area.append(choices);
  }
  function citation(item) {
    const block = el('blockquote', null, 'research-citation'); block.append(el('p', item.quote));
    const row = el('div', null, 'research-citation-meta');
    row.append(el('span', `${item.source}${item.publishedUtc ? ' · ' + item.publishedUtc.slice(0, 10) : ''}`, 'hint'));
    const open = el('button', 'Đọc trong hội thoại', 'text-button'); open.type = 'button';
    open.onclick = () => perform(() => openThread(item.postId, item.contentId)); row.append(open); block.append(row); return block;
  }
  function render(answer) {
    const area = $('discovery-results'); area.replaceChildren();
    const lead = el('section', null, 'research-answer-lead');
    if(answer.cache?.hit||answer.replayed)lead.append(el('p',answer.cache?.historical?'Lịch sử đã lưu · 0 token mới · kết quả tại thời điểm '+new Date(answer.asOfUtc).toLocaleString('vi-VN'):'Dùng kết quả cache · 0 token mới · không trừ lượt','hint'));
    lead.append(el('div', answer.plan.scope.mode === 'startup' ? 'CƠ HỘI TỪ KHÓ KHĂN THỰC TẾ' : 'GÓC NHÌN TỪ PHẢN HỒI', 'eyebrow'), el('h2', answer.overview));
    const c = answer.coverage;
    lead.append(el('p', `${c.selectedPosts} bài được chọn · ${c.sampledComments}/${c.availableComments} bình luận được đọc trong các bài đó · Khảo sát ${c.catalogPosts}/${c.availablePosts} bài trong phạm vi`, 'hint'));
    lead.append(el('p', 'Kết quả từ mẫu trong kho, chưa được người đánh giá xác nhận. Không phải thống kê toàn thị trường.', 'hint'));
    const branches=window.renderResearchBranchCoverage?.(c);if(branches)lead.append(branches);
    if (c.retrieval) {
      const retrieval = c.retrieval;
      const reasons = {EmbeddingNotConfigured:'Chưa cấu hình embedding.', NoEmbeddingsInScope:'Chưa có vector phù hợp trong phạm vi này.',
        VectorScopeTooLarge:'Phần vector vượt giới hạn lượt nhanh.', NoFreshSemanticMatches:'Không có kết quả vector còn hiệu lực phù hợp.',
        SemanticRetrievalUnavailable:'Tìm vector tạm thời không khả dụng.'};
      const text = retrieval.mode === 'hybrid-corpus-index-rrf'
        ? `Tìm theo nghĩa trên chỉ mục đã lưu: ${retrieval.localDocuments}/${retrieval.localAvailable} nội dung có vector còn hiệu lực trong phạm vi, kết hợp từ khóa. Không giới hạn theo các bài mới nhất.`
        : retrieval.mode === 'hybrid-local-semantic-rrf'
        ? `Tìm theo nghĩa trực tiếp trong ${retrieval.localDocuments}/${retrieval.localAvailable} nội dung bằng mô hình cục bộ, kết hợp từ khóa. Cửa sổ ưu tiên nội dung mới; chưa phải tìm ngữ nghĩa toàn kho.`
        : retrieval.mode === 'hybrid-corpus-rrf'
        ? `Tìm ứng viên trên toàn phạm vi, kết hợp nội dung gốc và vector đã lưu (${retrieval.semanticPosts} bài có tín hiệu vector).`
        : `Tìm ứng viên theo nội dung gốc trên toàn phạm vi, bổ sung bài mới. ${reasons[retrieval.degradedReason] || ''} AI chọn lại theo nghĩa trước khi tổng hợp.`;
      lead.append(el('p', text, 'hint research-retrieval'));
      if (retrieval.localError) lead.append(el('p',retrieval.localError === 'CorpusIndexPending'
        ? 'Chỉ mục đang cập nhật ở nền; một phần nội dung mới hoặc vừa sửa chưa có vector còn hiệu lực.'
        : 'Bộ tìm ngữ nghĩa cục bộ chưa hoàn tất; kết quả dùng các đường truy hồi còn hoạt động.','hint'));
    }
    area.append(lead);
    answer.findings.forEach((finding, index) => {
      const card = el('article', null, 'research-finding');
      const heading = el('div', null, 'research-finding-heading'); heading.append(el('span', String(index + 1).padStart(2, '0'), 'research-number'), el('h3', finding.title));
      card.append(heading, el('span', finding.conversations > 1 ? `${finding.conversations} hội thoại có dẫn chứng` : 'Tín hiệu trong một hội thoại', 'research-scope-tag'));
      const basis=window.renderResearchFindingBasis?.(finding);if(basis)card.append(basis);
      for (const [label, text, cls] of [['Bằng chứng', finding.observation, 'observed'], ['Suy luận', finding.inference, 'inferred'], ['Cần kiểm chứng', finding.hypothesis, 'hypothesis'], ['Bước tiếp theo', finding.validationStep, 'next']]) {
        if (!text) continue; const part = el('div', null, 'research-part ' + cls); part.append(el('h4', label), el('p', text)); card.append(part);
      }
      const evidence = el('details'); evidence.append(el('summary', `Đối chiếu ${finding.evidence.length} trích dẫn`));
      finding.evidence.forEach(item => evidence.append(citation(item))); card.append(evidence);
      if (finding.counterEvidence.length) { const counter = el('details', null, 'research-counter'); counter.append(el('summary', `Góc nhìn trái chiều · ${finding.counterEvidence.length}`)); finding.counterEvidence.forEach(item => counter.append(citation(item))); card.append(counter); }
      area.append(card);
    });
    const gaps = el('section', null, 'research-gaps'); gaps.append(el('h3', 'Phần cần tìm hiểu thêm'));
    const list = el('ul'); answer.dataGaps.forEach(gap => list.append(el('li', gap))); gaps.append(list);
    const refine = el('button', 'Thu hẹp câu hỏi', 'secondary'); refine.onclick = () => focus.focus(); gaps.append(refine);
    if (!window.businessSession?.enabled || window.businessSession?.user?.role === 'Admin') {
      const collect = el('button', 'Bổ sung bài viết', 'secondary'); collect.onclick = () => showPage('sources'); gaps.append(collect);
    }
    area.append(gaps);
    const feedback=window.createResearchFeedback?.(answer.id);if(feedback)area.append(feedback);
    const usage = el('details', null, 'research-usage'); usage.append(el('summary', 'Phạm vi & lượt sử dụng'));
    usage.append(el('p', `${answer.replayed ? 'Đang xem lại kết quả đã lưu; không trừ lượt mới.' : answer.usage.calls === 0 ? 'Không gọi AI; không trừ lượt.' : 'Lượt tổng hợp mới dùng 1 lượt tìm kiếm của gói (quản trị viên được miễn).'} Cache tối đa 24 giờ, tự vô hiệu khi dữ liệu hoặc cấu hình đổi. Lịch sử được giữ riêng.`, 'hint'));
    usage.append(el('p', `${answer.usage.calls}/3 lượt gọi AI · ${answer.usage.inputTokens} input / ${answer.usage.outputTokens} output tokens${answer.usage.incomplete ? ' · usage chưa đầy đủ' : ''}. Không chạy thu thập mới.`, 'hint')); area.append(usage);
    if(answer.cache?.originalUsage){const original=answer.cache.originalUsage;usage.append(el('p',`Lượt gốc: ${original.calls} lần gọi AI · ${original.inputTokens} input / ${original.outputTokens} output tokens`,'hint'));}
    if (answer.usage.embeddingRequests) usage.append(el('p', `${answer.usage.embeddingRequests}/1 yêu cầu embedding truy vấn, có thể dùng cache. Token embedding chưa nằm trong số token tổng hợp phía trên.`, 'hint'));
  }
  window.renderResearchAnswer = render;
  window.submitResearchQuestion = async () => {
    if (busy) return;
    const q = question();
    const controls = [...form.querySelectorAll('input, select, button')].filter(control => !control.disabled);
    controls.forEach(control => control.disabled = true);
    busy = true; const button = $('discovery-submit'); button.disabled = true; button.textContent = 'Đang nghiên cứu…';
    buttons.forEach(b => b.disabled = true);
    showPage('problems'); $('discovery-overview').hidden = true; $('research-brief').hidden = true; $('evidence-selection').replaceChildren();
    window.setDiscoveryNetworkItems?.(null);
    const area = $('discovery-results'); area.replaceChildren(el('p', 'Đang kiểm tra phạm vi và đọc các hội thoại liên quan…', 'research-loading'));
    if(window.ProcessingStudio)area.replaceChildren();
    const processing=window.ProcessingStudio?.create(area,{question:q.q,title:'Kiểm tra phạm vi & cache câu trả lời',focus:true});
    const metrics = $('found-count')?.closest('.search-scope-details'); if (metrics) metrics.hidden = true;
    $('discovery-title').textContent = $('discovery-query').value;
    ['found-count', 'indexed-count', 'vector-count'].forEach(id => $(id).textContent = '—');
    try {
      const plan = await api('/api/research/plan', 'POST', q);
      if (plan.status !== 'ready') {
        area.replaceChildren(el('h2', 'Chọn hướng nghiên cứu'), el('p', plan.message)); suggestions(plan, area);
        $('discovery-status').textContent = 'Chưa gọi AI · Không trừ lượt'; return;
      }
      const nextSignature = JSON.stringify(q);
      if (signature !== nextSignature || !requestKey) {
        signature = nextSignature;
        let saved; try { saved = JSON.parse(sessionStorage.getItem('problemradar.research.request') || 'null'); } catch {}
        requestKey = saved?.signature === signature ? saved.requestKey : crypto.randomUUID();
        try { sessionStorage.setItem('problemradar.research.request', JSON.stringify({signature, requestKey})); } catch {}
      }
      $('discovery-status').textContent = 'Chọn hội thoại theo nghĩa → tổng hợp bằng chứng → kiểm tra kết luận. Tối đa 3 lượt gọi AI.';
      const response=api('/api/research/answers', 'POST', {question: q, requestKey});
      processing?.followAnswer(requestKey);
      const answer = await response;
      processing?.finish({cached:answer.replayed});
      render(answer);
      window.ProcessingStudio?.reveal(area,true);
      $('discovery-status').textContent = answer.status === 'insufficient' ? 'Chưa đủ bằng chứng phù hợp' : 'Tổng hợp có dẫn chứng · Phạm vi khảo sát giới hạn';
    } catch (error) {
      area.replaceChildren(el('h2', 'Chưa hoàn tất nghiên cứu'), el('p', error.message));
      const retry = el('button', 'Kiểm tra lại lượt hiện tại', 'secondary'); retry.onclick = () => form.requestSubmit();
      const fresh = el('button', 'Tạo lượt mới', 'secondary'); fresh.onclick = () => {
        signature = JSON.stringify(question()); requestKey = crypto.randomUUID();
        try { sessionStorage.setItem('problemradar.research.request', JSON.stringify({signature, requestKey})); } catch {}
        form.requestSubmit();
      };
      area.append(retry, fresh); $('discovery-status').textContent = 'Kết quả chưa được công bố';
    } finally {
      processing?.dispose();
      busy = false; controls.forEach(control => control.disabled = false); button.textContent = 'Khám phá';
    }
  };
})();
