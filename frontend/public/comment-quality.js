(() => {
  let generation = 0;
  const labels = {Candidate:'Có tín hiệu cụ thể',Uncertain:'Cần đọc ngữ cảnh',NoText:'Không có văn bản',
    PositiveCue:'Dấu hiệu tích cực (quy tắc)',NegativeCue:'Dấu hiệu tiêu cực (quy tắc)',MixedCue:'Cảm xúc hỗn hợp (quy tắc)',
    Positive:'Tích cực (ONNX cục bộ)',Negative:'Tiêu cực (ONNX cục bộ)',Mixed:'Khen chê đan xen (ONNX cục bộ)',Neutral:'Trung tính (ONNX cục bộ)',Unknown:'Chưa xác định',
    'pain-candidate':'Khó khăn','experience-candidate':'Trải nghiệm','solution-candidate':'Giải pháp',
    'counterpoint-candidate':'Phản biện','question':'Câu hỏi','agreement-context-required':'Đồng tình · cần ngữ cảnh',
    'external-reference-unverified':'Có liên kết · chưa xác minh',
    'speculation-candidate':'Giả định / phỏng đoán', 'figurative-context-required':'Cách nói bóng / đùa · cần ngữ cảnh',
    'quoted-context-required':'Có lời dẫn lại · cần xác định người nói',
    'vi-teencode-normalized':'Có chuẩn hóa teencode để đọc tín hiệu',
    'ambiguous-shorthand-preserved':'Từ viết tắt chưa rõ nghĩa · giữ nguyên',
    'cost-or-time-detail':'Có chi phí / thời gian','reason-given':'Có lý do','attempt-or-solution':'Có cách xử lý',
    'first-person-context':'Có lời kể cá nhân','missing-or-cyclic-context':'Thiếu ngữ cảnh / vòng lặp',
    'repeated-text-not-proof-of-bot':'Văn bản lặp · chưa biết nguyên nhân',
    'near-duplicate-semantic-group':'Gần trùng ngữ nghĩa (E5) · gộp nhóm ưu tiên',
    'local-sentiment-negative':'Cực tính tiêu cực (ONNX)','local-sentiment-positive':'Cực tính tích cực (ONNX)',
    'local-sentiment-clause-mixed':'Tách mệnh đề khen/chê đan xen (ONNX)',
    'empty':'Thiếu văn bản','retain-with-parent':'Đọc cùng comment cha'};
  window.loadCommentQuality = async id => {
    const version = ++generation, host = $('comment-quality'); if (!host) return;
    host.replaceChildren(el('p','Đang đánh giá tín hiệu trong hội thoại…','hint'));
    const current = () => version === generation && currentThreadId === id;
    try {
      const data = await api('/api/threads/' + encodeURIComponent(id) + '/comment-quality'); if (!current()) return;
      host.replaceChildren();
      const headRow = el('div',null,'d-flex align-items-center gap-2 mb-2');
      const sym = el('span',null,'symbol symbol-30px flex-shrink-0');
      sym.setAttribute('aria-hidden','true');
      const symLbl = el('span',null,'symbol-label bg-light-success text-success');
      const symIc = el('i',null,'ki-duotone ki-shield-search fs-4 text-success');
      symIc.append(el('span',null,'path1'),el('span',null,'path2'));
      symLbl.append(symIc); sym.append(symLbl);
      const heading = el('h3','Giá trị thông tin trong bình luận','fs-6 fw-bold mb-0');
      headRow.append(sym,heading);
      const summary = el('p',`${data.concreteCandidates}/${data.observed} comment có tín hiệu cụ thể · ${data.contextMissing} thiếu ngữ cảnh · ${data.repeatedComments} có văn bản lặp`,'hint fw-semibold mb-1');
      const funnel = data.funnel;
      const funnelBox = funnel ? el('p',
        `Phễu lọc Pre-AI: ${funnel.eligibleKeep}/${funnel.observed} giữ phân tích · ${funnel.skippedNoise} lọc nhiễu MXH · ${funnel.localSentimentScored || 0} chấm cảm xúc cục bộ (Tiêu cực: ${funnel.negative || 0} · Tích cực: ${funnel.positive || 0} · Đan xen: ${funnel.mixed || 0} · Trung tính: ${funnel.neutral || 0})`,
        'hint mb-1') : null;
      const note = el('p', data.localSentimentCount > 0
        ? 'Kết hợp quy tắc cấu trúc và mô hình cảm xúc ONNX cục bộ (0 lượt gọi LLM trả phí). Nhãn gợi ý chưa thay thế duyệt thủ công.'
        : 'Sàng lọc bằng quy tắc, không tốn lượt AI. Điểm ưu tiên đọc chưa phải độ tin cậy; chưa kết luận bot/người.','hint mb-2');
      const details = el('details',null,'bt-quality-details'), title = el('summary','Xem thang đánh giá từng comment'), list = el('div',null,'d-grid gap-2 mt-2');
      details.append(title,list); host.append(headRow,summary,...(funnelBox?[funnelBox]:[]),note,details);
      if(!window.ThreadEvidenceWorkspace)window.mountThreadSynthesis?.(host,id,current);
      const render = item => {
        const a = item.assessment, card = el('details',null,'quality-comment');
        const polarityTag = a.binaryPolarity ? ` · Cực tính: ${a.binaryPolarity === 'Negative' ? 'Tiêu cực' : 'Tích cực'}${a.confidence != null ? ' (' + Math.round(a.confidence * 100) + '%)' : ''}` : '';
        card.append(el('summary',`${a.priority}/100 · ${labels[a.value] || a.value} · ${labels[a.sentiment] || a.sentiment} · ${item.preview || 'Không có văn bản'}`));
        card.append(el('p',a.roles.map(r => labels[r] || r).join(' · ') || 'Chưa nhận diện vai trò','hint'));
        card.append(el('p',`Cụ thể ${a.specificity}/3 · Trải nghiệm ${a.experience}/2 · Lý do ${a.reasoning}/2 · Hành động ${a.actionability}/2`));
        card.append(el('p',`${labels[a.sentiment] || a.sentiment}${polarityTag} · ${a.contextComplete ? 'Có chuỗi ngữ cảnh trong kho' : 'Chưa đủ ngữ cảnh'} · Tương tác ${a.engagementCount ?? 'chưa rõ'} · ${a.replyCount} reply đã thu thập`,'hint'));
        card.append(el('p',a.reasons.map(r => labels[r] || r).join(' · '),'hint'));
        const inspect = el('button','Đọc trong hội thoại →','secondary'); inspect.type = 'button';
        inspect.onclick = () => perform(() => openThread(id,a.contentId)); card.append(inspect); list.append(card);
      };
      data.items.forEach(render);
      const more = el('button','Xem thêm 50 comment','secondary'); more.type='button'; let next=data.nextOffset;
      more.hidden=next==null; details.append(more);
      more.onclick = async () => {
        more.disabled=true;
        try {
          const page=await api('/api/threads/'+encodeURIComponent(id)+'/comment-quality?offset='+next); if(!current())return;
          if(page.snapshot!==data.snapshot){await window.loadCommentQuality(id);return;}
          page.items.forEach(render);next=page.nextOffset;more.hidden=next==null;
        } catch { if(current()) { more.textContent='Chưa tải được · thử lại'; } }
        finally { more.disabled=false; }
      };
    } catch(error) {
      if(current())host.replaceChildren(el('p',error.message==='ThreadScopeTooLarge'
        ? 'Hội thoại vượt 5.000 comment; cần chế độ đánh giá theo lô.' : 'Chưa tải được thang đánh giá comment. Mở lại hội thoại để thử lại.','hint'));
    }
  };
})();
