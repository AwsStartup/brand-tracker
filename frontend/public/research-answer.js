/* Research answers lead with findings; original comments remain one click away. */
(() => {
  const form = $('discovery-form');
  form.classList.add('research-form');
  $('discovery-results').classList.add('research-results');
  const modeRow = el('div', null, 'research-modes'); modeRow.setAttribute('role', 'group'); modeRow.setAttribute('aria-label', 'Mục tiêu nghiên cứu');
  const mode = 'feedback';
  let signature = '', requestKey = '', busy = false;
  const focusLabel = el('label', null, 'research-focus');
  const focusText = el('span', 'Thương hiệu');
  const focus = el('input'); focus.id = 'research-focus'; focus.maxLength = 120; focus.required = true; focus.placeholder = 'Ví dụ: FPT Telecom, Shopee…';
  focusLabel.append(focusText, focus);
  const options = el('div', null, 'research-scope');
  const source = $('discovery-source').closest('label');
  source.querySelectorAll('option[value="fixture"],option[value="legacy"]').forEach(option => option.remove());
  const dates = el('details', null, 'research-dates'); dates.append(el('summary', 'Thời gian'));
  for (const [id, label] of [['discovery-from', 'Đăng từ ngày'], ['discovery-to', 'Đến trước ngày']]) {
    const field = $(id), wrapper = el('label', label); wrapper.append(field); dates.append(wrapper);
  }
  options.append(focusLabel, source, dates);
  const help = el('p', 'Tổng hợp từ kho hội thoại · Bằng chứng, suy luận và hướng kiểm chứng được tách rõ.', 'research-help');
  const examples = el('div', null, 'research-examples');
  const questions = [
    ['AWS', 'Người dùng phản ánh vấn đề gì về chi phí AWS và có thể cải thiện như thế nào?', 'Amazon Web Services (AWS)'],
    ['FPT Internet', 'Khách hàng phản ánh vấn đề gì về kết nối FPT Internet và cách khắc phục?', 'FPT Internet'],
    ['Thương hiệu cá nhân', 'Khán giả phản hồi vấn đề gì về nội dung và dịch vụ của thương hiệu cá nhân này? Đề xuất cách cải thiện.', '']
  ];
  modeRow.append(el('span', 'Gợi ý nhanh:', 'text-muted fs-8 fw-semibold me-1'));
  for (const [label, query, target] of questions) {
    const b = el('button', label, 'secondary bt-compact-btn'); b.type = 'button';
    b.onclick = () => { focus.value = target; $('discovery-query').value = query; (target ? $('discovery-query') : focus).focus(); };
    modeRow.append(b);
  }
  form.prepend(modeRow); form.querySelector('.discovery-input').after(options, help, examples);

  // Accessible Metronic Modal for 1-Click Analysis Question Templates on /explore
  const EXPLORE_TEMPLATES = [
    { badge: 'CHẤT LƯỢNG & KỸ THUẬT', title: 'Lỗi sản phẩm & gián đoạn trải nghiệm', query: 'Khách hàng đang phản ánh lỗi kỹ thuật, gián đoạn hay hạn chế chất lượng nào và nên ưu tiên cải thiện gì?', focus: '' },
    { badge: 'CHI PHÍ & THANH TOÁN', title: 'Giá bán, phí ẩn & đối soát thanh toán', query: 'Người dùng phản ánh vấn đề gì về mức giá, chi phí phát sinh hoặc thanh toán và có thể cải thiện thế nào?', focus: '' },
    { badge: 'CSKH & BẢO HÀNH', title: 'Tốc độ hỗ trợ, khiếu nại & hậu mãi', query: 'Khách hàng phàn nàn gì về quy trình chăm sóc khách hàng, bảo hành và xử lý khiếu nại? Đề xuất hướng khắc phục.', focus: '' },
    { badge: 'VIỄN THÔNG · MẪU', title: 'FPT Internet · Kết nối & dịch vụ', query: 'Khách hàng phản ánh vấn đề gì về kết nối FPT Internet và cách khắc phục?', focus: 'FPT Internet' },
    { badge: 'ĐÁM MÂY · MẪU', title: 'AWS · Chi phí & vận hành hạ tầng', query: 'Người dùng phản ánh vấn đề gì về chi phí AWS và có thể cải thiện như thế nào?', focus: 'Amazon Web Services (AWS)' },
    { badge: 'THƯƠNG HIỆU CÁ NHÂN', title: 'Uy tín nội dung & dịch vụ công khai', query: 'Khán giả phản hồi vấn đề gì về nội dung và dịch vụ của thương hiệu cá nhân này? Đề xuất cách cải thiện.', focus: '' }
  ];
  let exploreModal = null;
  function openExploreTemplatesModal() {
    if (!exploreModal) {
      exploreModal = el('dialog', null, 'bt-auto-modal bt-collect-tpl-dialog');
      exploreModal.id = 'bt-explore-templates-modal';
      exploreModal.setAttribute('aria-label', 'Chọn mẫu câu hỏi phân tích thương hiệu');
      const box = el('div', null, 'bt-auto-modal-box bt-collect-tpl-box');
      const head = el('div', null, 'bt-collect-tpl-head');
      const hTxt = el('div');
      hTxt.append(el('h3', 'Mẫu câu hỏi phân tích thương hiệu', 'fs-5 fw-bolder mb-1'), el('p', 'Chọn nhanh góc nhìn phân tích dựa trên kho hội thoại đã thu thập.', 'bt-collect-tpl-sub mb-0'));
      const closeBtn = el('button', 'Đóng', 'bt-modal-close-btn'); closeBtn.type = 'button';
      closeBtn.onclick = () => exploreModal.close();
      head.append(hTxt, closeBtn);
      const grid = el('div', null, 'bt-collect-tpl-grid');
      for (const tpl of EXPLORE_TEMPLATES) {
        const card = el('button', null, 'bt-collect-tpl-card'); card.type = 'button';
        card.append(el('span', tpl.badge, 'bt-collect-tpl-badge'), el('strong', tpl.title, 'bt-collect-tpl-title'), el('span', tpl.query, 'bt-collect-tpl-desc'));
        card.onclick = () => {
          if (tpl.focus) focus.value = tpl.focus;
          $('discovery-query').value = tpl.query;
          exploreModal.close();
          (focus.value.trim() ? $('discovery-query') : focus).focus();
        };
        grid.append(card);
      }
      box.append(head, grid);
      exploreModal.append(box);
      exploreModal.addEventListener('click', ev => { if (ev.target === exploreModal) exploreModal.close(); });
      document.body.append(exploreModal);
    }
    exploreModal.showModal?.();
  }
  const tplTrigger = $('bt-explore-template-btn');
  if (tplTrigger) tplTrigger.onclick = openExploreTemplatesModal;
  // Legacy label filters operate on old mentions and must not silently narrow a synthesized answer.
  form.querySelector('.search-options').hidden = true;
  $('discovery-filters').hidden = true; $('studio-active-filters').hidden = true;
  $('discovery-submit').textContent = 'Khám phá';
  document.querySelectorAll('.suggestions, .search-scope-details, .studio-summary').forEach(node => node.hidden = true);
  $('discovery-status').textContent = 'Nhập đối tượng cần theo dõi và câu hỏi về vấn đề thương hiệu.';
  const hero = document.querySelector('[data-page="explore"] h1'); if (hero) hero.textContent = 'Theo dõi vấn đề. Cải thiện thương hiệu.';
  const desc = document.querySelector('.hero-description'); if (desc) desc.textContent = 'Thu gom phản hồi về thương hiệu, doanh nghiệp và cá nhân có thương hiệu. Đối chiếu bằng chứng và đề xuất hướng giải quyết.';
  $('discovery-query').placeholder = 'Thương hiệu này đang gặp vấn đề gì và nên cải thiện như thế nào?';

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
  function kiIcon(name, paths = 2, tone = 'primary', size = 'symbol-35px') {
    const sym = el('span', null, `symbol ${size} flex-shrink-0`);
    sym.setAttribute('aria-hidden', 'true');
    let sp = ''; for (let i = 1; i <= paths; i++) sp += `<span class="path${i}"></span>`;
    sym.innerHTML = `<span class="symbol-label bg-light-${tone} text-${tone}"><i class="ki-duotone ki-${name} fs-3 text-${tone}">${sp}</i></span>`;
    return sym;
  }
  function render(answer) {
    queueMicrotask(()=>window.dispatchEvent(new CustomEvent('research-answer-rendered',{detail:answer})));
    const area = $('discovery-results'); area.replaceChildren();
    const lead = el('section', null, 'research-answer-lead card card-flush mb-4');
    const leadBody = el('div', null, 'card-body p-5');
    if(answer.cache?.hit||answer.replayed){
      const cacheBadge = el('p',answer.cache?.historical?'Lịch sử đã lưu · 0 token mới · kết quả tại thời điểm '+new Date(answer.asOfUtc).toLocaleString('vi-VN'):'Dùng kết quả cache · 0 token mới · không trừ lượt','hint badge badge-light-success fw-semibold mb-3 d-inline-block');
      leadBody.append(cacheBadge);
    }
    const leadHead = el('div', null, 'd-flex align-items-center gap-3 mb-3');
    const leadTitleCol = el('div', null, 'min-w-0 flex-grow-1');
    leadTitleCol.append(el('h2', answer.overview, 'fs-4 fw-bolder mb-0'));
    leadHead.append(kiIcon('abstract-26', 2, 'primary', 'symbol-40px'), leadTitleCol);
    leadBody.append(leadHead);
    const c = answer.coverage;
    const kpiStrip = el('div', null, 'row g-3 mb-3');
    for (const [kLabel, kVal, rawNum, kSub, kTone, kIc, kPaths] of [
      ['Bài đối chiếu', `${c.selectedPosts ?? 0}`, c.selectedPosts, `Trên ${c.catalogPosts ?? 0}/${c.availablePosts ?? 0} bài phạm vi`, 'primary', 'document', 2],
      ['Bình luận đã đọc', `${c.sampledComments ?? 0}`, c.sampledComments, `Trên ${c.availableComments ?? 0} bình luận khả dụng`, 'info', 'messages', 5],
      ['Phát hiện trích xuất', `${answer.findings?.length ?? 0}`, answer.findings?.length ?? 0, 'Có dẫn chứng & phản chứng', 'success', 'verify', 2]
    ]) {
      const col = el('div', null, 'col-sm-4');
      const box = el('div', null, 'border border-dashed rounded p-3 d-flex align-items-center justify-content-between gap-2 h-100');
      const tCol = el('div');
      const numNode = el('strong', kVal, 'fs-3 fw-bolder d-block lh-1 mb-1');
      tCol.append(numNode, el('span', kLabel, 'fw-bold fs-8 d-block'), el('span', kSub, 'text-muted fs-8 d-block'));
      box.append(tCol, kiIcon(kIc, kPaths, kTone, 'symbol-35px'));
      col.append(box);
      kpiStrip.append(col);
      window.BrandTrackerMetronic?.animateCountUp?.(numNode, rawNum, kVal);
    }
    leadBody.append(kpiStrip);
    leadBody.append(el('p', `${c.selectedPosts} bài được chọn · ${c.sampledComments}/${c.availableComments} bình luận được đọc trong các bài đó · Khảo sát ${c.catalogPosts}/${c.availablePosts} bài trong phạm vi`, 'hint mb-1'));
    leadBody.append(el('p', 'Kết quả từ mẫu trong kho, chưa được người đánh giá xác nhận. Không phải thống kê toàn thị trường.', 'hint mb-2'));
    const branches=window.renderResearchBranchCoverage?.(c);if(branches)leadBody.append(branches);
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
      leadBody.append(el('p', text, 'hint research-retrieval mb-0'));
      if (retrieval.localError) leadBody.append(el('p',retrieval.localError === 'CorpusIndexPending'
        ? 'Chỉ mục đang cập nhật ở nền; một phần nội dung mới hoặc vừa sửa chưa có vector còn hiệu lực.'
        : 'Bộ tìm ngữ nghĩa cục bộ chưa hoàn tất; kết quả dùng các đường truy hồi còn hoạt động.','hint mt-1 mb-0'));
    }
    lead.append(leadBody);
    area.append(lead);
    answer.findings.forEach((finding, index) => {
      const card = el('article', null, 'research-finding card card-flush mb-4');
      const cardBody = el('div', null, 'card-body p-5');
      const headBar = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-2 pb-3 mb-3 border-bottom');
      const heading = el('div', null, 'research-finding-heading d-flex align-items-center gap-3 min-w-0');
      const numBadge = el('span', null, 'symbol symbol-35px flex-shrink-0');
      numBadge.setAttribute('aria-hidden', 'true');
      numBadge.append(el('span', String(index + 1).padStart(2, '0'), 'symbol-label bg-light-primary text-primary fw-bolder fs-6 research-number'));
      heading.append(numBadge, el('h3', finding.title, 'fs-5 fw-bolder mb-0'));
      headBar.append(heading, el('span', finding.conversations > 1 ? `${finding.conversations} hội thoại có dẫn chứng` : 'Tín hiệu trong một hội thoại', 'research-scope-tag badge badge-light-primary fw-bold'));
      cardBody.append(headBar);
      const basis=window.renderResearchFindingBasis?.(finding);if(basis)cardBody.append(basis);
      const partsGrid = el('div', null, 'bt-finding-parts-grid');
      for (const [label, text, cls] of [['Bằng chứng', finding.observation, 'observed'], ['Suy luận', finding.inference, 'inferred'], ['Giải pháp đề xuất · cần kiểm chứng', finding.hypothesis, 'hypothesis'], ['Bước tiếp theo', finding.validationStep, 'next']]) {
        if (!text) continue; const part = el('div', null, 'research-part ' + cls); part.append(el('h4', label), el('p', text)); partsGrid.append(part);
      }
      cardBody.append(partsGrid);
      const actionRow = el('div', null, 'd-flex flex-wrap align-items-center justify-content-between gap-2 pt-3 mt-3 border-top');
      const evidence = el('button', `Đối chiếu ${finding.evidence.length} dẫn chứng · ${finding.counterEvidence.length} trái chiều`, 'secondary');
      evidence.type='button';evidence.onclick=()=>window.inspectResearchFinding?.(finding);
      actionRow.append(evidence);
      if (window.businessSession?.user) {
        const toCrm = el('button', 'Đưa vào xử lý vấn đề (CRM) →', 'btn btn-sm btn-primary fw-bold');
        toCrm.type = 'button';
        toCrm.onclick = () => showPage('crm');
        actionRow.append(toCrm);
      }
      cardBody.append(actionRow);
      card.append(cardBody);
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
      window.ProcessingStudio?.reveal(area,false);
      window.scrollTo({top:0,behavior:'instant'});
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
