(() => {
  const running = new Set();
  window.mountThreadSynthesis = (host,id,current) => {
    host.synthesisAbort?.abort();const lifetime=new AbortController();host.synthesisAbort=lifetime;
    const panel=el('section',null,'thread-synthesis'),form=el('form'),label=el('label','Câu hỏi cho bài viết này');
    const input=el('textarea');input.rows=2;input.maxLength=500;input.required=true;
    input.value='Đối tượng thương hiệu đã chọn gặp vấn đề gì trong bài viết và các phản hồi? Đề xuất cách cải thiện, giữ phản chứng và điều chưa đủ bằng chứng.';
    label.append(input);const focusLabel=el('label','Thương hiệu / doanh nghiệp / cá nhân có thương hiệu'),focus=el('input');focus.maxLength=120;focus.required=true;focus.placeholder='Tên chính xác của đối tượng trong bài viết';focusLabel.append(focus);const submit=el('button','Tổng hợp bài này');submit.type='submit';
    const fresh=el('button','Tạo lượt mới','secondary');fresh.type='button';fresh.hidden=true;
    const state=el('p',null,'hint');state.setAttribute('role','status');
    const result=el('div',null,'thread-synthesis-result');
    const reviewSnapshot=()=>{const snapshot=window.ThreadEvidenceWorkspace?.snapshot(id);return host.dataset.reviewBrandId&&snapshot?.brandId!==host.dataset.reviewBrandId?null:snapshot;};
    const requireReview=()=>!!window.businessSession?.enabled||host.dataset.requireReviewedEvidence==='true';
    const reviewInfo=el('p',null,'hint'),reviewButton=el('button','Sàng lọc và chốt bằng chứng','secondary');reviewButton.type='button';reviewButton.onclick=()=>perform(async()=>{if(host.dataset.reviewBrandId&&window.ThreadEvidenceWorkspace?.openReview)return ThreadEvidenceWorkspace.openReview(id,host.dataset.reviewBrandId);if(currentThreadId!==id)await openThread(id);window.ThreadEvidenceWorkspace?.selectReview();});
    const syncReview=()=>{if(!current())return;const snapshot=reviewSnapshot();const required=requireReview();focus.readOnly=required;if(snapshot)focus.value=snapshot.brandName;submit.disabled=required&&!snapshot;reviewInfo.textContent=snapshot?'Dùng bản chốt đã duyệt · '+snapshot.anchors+' bình luận · hiệu lực đến '+new Date(snapshot.expiresUtc).toLocaleTimeString('vi-VN'):'Chọn thương hiệu, duyệt phản hồi và xác nhận ngữ cảnh ở tab Sàng lọc trước khi phân tích.';};
    window.addEventListener('brandtracker:review-changed',syncReview,{signal:lifetime.signal});syncReview();
    form.append(focusLabel,label,submit,fresh);panel.append(form,
      el('p','AI tổng hợp và kiểm chứng từ bằng chứng được phép · Lượt mới tính vào hạn mức của gói.','hint'),reviewInfo,reviewButton,state,result);host.append(panel);
    let newRequest=false;
    fresh.onclick=()=>{newRequest=true;form.requestSubmit();};
    form.onsubmit=async event=>{
      event.preventDefault();const question={q:input.value.trim(),mode:'feedback',focus:focus.value.trim(),postIds:[id]};if(!question.q)return;
      const snapshot=reviewSnapshot();
      if(requireReview()&&!snapshot){state.textContent='Cần chốt bằng chứng đã duyệt trước khi phân tích.';return;}
      if(snapshot){question.reviewSnapshotId=snapshot.id;question.focus=snapshot.brandName;}
      const signature=JSON.stringify(question);if(running.has(signature)){state.textContent='Lượt này đang chạy. Chờ hoàn tất rồi kiểm tra lại.';return;}
      let receipt;try{receipt=JSON.parse(sessionStorage.getItem('problemradar.thread-synthesis.request')||'null');}catch{}
      const requestKey=!newRequest&&receipt?.signature===signature?receipt.requestKey:crypto.randomUUID();newRequest=false;
      try{sessionStorage.setItem('problemradar.thread-synthesis.request',JSON.stringify({signature,requestKey}));}catch{}
      running.add(signature);submit.disabled=true;fresh.disabled=true;input.disabled=true;result.replaceChildren();
      state.textContent='Đang chọn bằng chứng, nối ngữ cảnh và kiểm tra kết luận…';
      const processing=window.ProcessingStudio?.create(result,{question:question.q,title:'Kiểm tra cache & ngữ cảnh bài viết',focus:true});
      try{
        const response=api('/api/research/answers','POST',{question,requestKey});processing?.followAnswer(requestKey);
        const answer=await response;if(!current())return;processing?.dispose();
        state.textContent=answer.replayed?'Kết quả đã lưu · không trừ lượt mới':answer.status==='insufficient'?'Chưa đủ bằng chứng phù hợp':'Tổng hợp có dẫn chứng · cần người đánh giá xác nhận';
        result.append(el('h3',answer.overview||'Chưa có kết luận đủ bằng chứng'));
        const c=answer.coverage;result.append(el('p',`Đã đọc ${c.sampledComments}/${c.availableComments} comment trong phạm vi bài · ${answer.usage.calls}/3 lượt gọi AI`,'hint'));
        const branches=window.renderResearchBranchCoverage?.(c);if(branches)result.append(branches);
        for(const finding of answer.findings){
          const card=el('article',null,'research-finding');card.append(el('h4',finding.title));
          const basis=window.renderResearchFindingBasis?.(finding);if(basis)card.append(basis);
          for(const [heading,text] of [['Bằng chứng',finding.observation],['Suy luận',finding.inference],['Giải pháp đề xuất · cần kiểm chứng',finding.hypothesis],['Cách kiểm chứng',finding.validationStep]]){
            if(text){const part=el('div',null,'research-part');part.append(el('strong',heading),el('p',text));card.append(part);}
          }
          for(const [heading,quotes] of [['Đối chiếu lời gốc',finding.evidence],['Phản biện',finding.counterEvidence]]){
            if(!quotes.length)continue;const details=el('details');details.append(el('summary',`${heading} · ${quotes.length}`));
            for(const quote of quotes){const block=el('blockquote');block.append(el('p',quote.quote));
              const open=el('button','Đọc ngữ cảnh','secondary');open.type='button';open.onclick=()=>perform(()=>openThread(quote.postId,quote.contentId));block.append(open);details.append(block);}
            card.append(details);
          }
          result.append(card);
        }
        const gaps=el('details');gaps.append(el('summary','Giới hạn kết luận'));const list=el('ul');answer.dataGaps.forEach(g=>list.append(el('li',g)));gaps.append(list);result.append(gaps);
        fresh.hidden=false;submit.textContent='Xem lại lượt này';
        window.ProcessingStudio?.reveal(result,true);
      }catch(error){if(current()){state.textContent=error.message;submit.textContent='Kiểm tra lại lượt này';fresh.hidden=false;}}
      finally{processing?.dispose();running.delete(signature);submit.disabled=false;fresh.disabled=false;input.disabled=false;syncReview();}
    };
  };
})();
