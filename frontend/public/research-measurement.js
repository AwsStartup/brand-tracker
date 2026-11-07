/* Feedback never submits a research request. Cost estimates use frozen server-side rates. */
(()=>{
 const reasons={Relevant:'Đúng trọng tâm',Actionable:'Giúp chọn bước tiếp theo',OffTopic:'Lạc đề',Shallow:'Còn chung chung',WeakEvidence:'Bằng chứng chưa thuyết phục',MissingContext:'Thiếu ngữ cảnh'};
 const costStatus={Running:'Đang chạy',CacheNoNewGeneration:'Cache · không tạo AI mới',NoGeneration:'Không gọi AI tạo nội dung',UsageIncomplete:'Usage chưa đầy đủ',RateMissing:'Chưa có đơn giá lúc chạy',Estimated:'Ước tính theo đơn giá đã lưu'};
 const amount=v=>v==null?'Chưa xác định':new Intl.NumberFormat('vi-VN',{maximumFractionDigits:4}).format(v)+' ₫';
 window.createResearchFeedback=id=>{
  if(!id||!window.businessSession?.enabled||!window.businessSession?.user)return null;
  const panel=el('details',null,'research-feedback');panel.append(el('summary','Kết quả này có giúp ích cho bạn?'));
  const root=el('div');panel.append(root);let loaded=false,busy=false;
  const endpoint='/api/account/research-feedback/'+encodeURIComponent(id);
  panel.addEventListener('toggle',async()=>{
   if(!panel.open||loaded||busy)return;busy=true;root.textContent='Đang tải đánh giá…';
   try{
    const saved=await api(endpoint);if(!panel.isConnected)return;
    root.replaceChildren();const form=el('form',null,'feedback-form');
    const ratingLabel=el('label','Mức hữu ích'),rating=el('select');rating.required=true;rating.setAttribute('aria-label','Mức hữu ích');
    for(const [key,label]of [['','Chọn đánh giá'],['Useful','Hữu ích'],['Partial','Một phần'],['NotUseful','Chưa hữu ích']])rating.append(new Option(label,key));
    rating.value=saved.rating||'';ratingLabel.append(rating);
    const reasonLabel=el('label','Lý do · tùy chọn'),reason=el('select');reason.setAttribute('aria-label','Lý do · tùy chọn');reason.append(new Option('Không chọn lý do',''));
    for(const [key,label]of Object.entries(reasons))reason.append(new Option(label,key));reason.value=saved.reason||'';reasonLabel.append(reason);
    const save=el('button','Lưu đánh giá'),remove=el('button','Gỡ đánh giá','secondary');remove.type='button';remove.hidden=!saved.rating;
    const status=el('p',null,'hint');status.setAttribute('role','status');
    const controls=el('div',null,'business-inline');controls.append(save,remove);form.append(ratingLabel,reasonLabel,controls,status);
    root.append(form,el('p','Không gọi AI hoặc trừ lượt. Cache dùng chung một đánh giá với kết quả gốc; bạn có thể sửa hoặc gỡ.','hint'));
    async function write(deleting){
     if(busy)return;busy=true;[rating,reason,save,remove].forEach(n=>n.disabled=true);status.textContent='Đang lưu…';
     try{await api(endpoint,deleting?'DELETE':'PUT',deleting?undefined:{rating:rating.value,reason:reason.value||null});
      if(deleting){rating.value='';reason.value='';}remove.hidden=deleting;status.textContent=deleting?'Đã gỡ đánh giá.':'Đã lưu đánh giá. Cảm ơn bạn đã phản hồi.';
     }catch(e){status.textContent=e.message;}finally{busy=false;[rating,reason,save,remove].forEach(n=>n.disabled=false);}
    }
    form.onsubmit=e=>{e.preventDefault();write(false);};remove.onclick=()=>write(true);loaded=true;
   }catch(e){root.textContent=e.message+' Đóng và mở lại để thử lại.';}finally{busy=false;}
  });return panel;
 };
 let mounted=false;
 function mount(){
  const admin=document.querySelector('[data-page="admin"]');if(mounted||!admin)return;mounted=true;
  const panel=el('details',null,'panel');panel.id='research-measurement';panel.append(el('summary','Chi phí nghiên cứu & mức hữu ích'));
  const root=el('div');panel.append(root);admin.append(panel);let busy=false;
  async function load(){
   if(busy)return;busy=true;root.textContent='Đang đọc số liệu…';
   try{
    const d=await api('/api/admin/business/research-metrics');root.replaceChildren(el('h2','Theo dõi nghiên cứu trong 30 ngày'));
    const grid=el('div',null,'business-kpis'),q=d.quality;
    for(const [title,value]of [['AI ước tính · phần đã biết',amount(d.configuredRateEstimateVnd)],['Lượt chưa xác định chi phí',`${d.unknownCostRuns}/${d.sampledRuns}`],['Kết quả đã được đánh giá',`${q.ratedAnswers}/${q.eligibleAnswers}`],['Hữu ích trong số đã đánh giá',q.usefulAmongRatedPercent==null?'Chưa có đánh giá':q.usefulAmongRatedPercent+'%']]){
     const card=el('article',null,'business-kpi');card.append(el('span',title),el('strong',value));grid.append(card);
    }root.append(grid);
    root.append(el('p',`${d.sampledRuns} lượt trong phạm vi${d.truncated?' · chỉ tính '+d.limit+' lượt mới nhất; chưa phải toàn bộ 30 ngày':''}. ${d.inputTokens} input / ${d.outputTokens} output token đã ghi · ${d.incompleteRuns} lượt usage chưa đầy đủ · ${d.cacheRuns} cache · ${d.refundedRuns} lượt đã hoàn.`, 'hint'));
    root.append(el('p','Ước tính AI tạo nội dung theo đơn giá VND đã lưu lúc chạy, không phải hóa đơn hoặc tổng chi phí. Chưa gồm embedding, ưu đãi token cache của provider, browser/nguồn, lưu trữ, hỗ trợ và thuế. Lượt cũ không được tự gán đơn giá hiện tại.','hint'));
    root.append(el('p',`Khách hàng: ${q.usefulAnswers} hữu ích · ${q.partialAnswers} một phần · ${q.notUsefulAnswers} chưa hữu ích. Tỷ lệ phản hồi: ${q.responsePercent==null?'chưa có mẫu':q.responsePercent+'%'}. ${q.excludedRatings} đánh giá ngoài phạm vi đủ điều kiện. Đây là phản hồi tự chọn, không phải độ chính xác AI; không tính cache thành kết quả mới hoặc phiếu admin.`, 'hint'));
    if(q.reasons.length){const list=el('ul');for(const r of q.reasons)list.append(el('li',`${reasons[r.reason]||r.reason}: ${r.count}`));root.append(list);}
    const detail=el('details');detail.append(el('summary','30 lượt mới nhất · đối chiếu chi phí'));
    for(const item of d.items){const row=el('article',null,'business-row');row.append(el('strong',`${item.provider||'Chưa lưu provider'} / ${item.model||'Chưa lưu model'}`),el('p',`${costStatus[item.estimate.status]||item.estimate.status} · ${amount(item.estimate.estimatedAiVnd)}`),el('small',`${item.id} · ${businessDate(item.createdUtc)} · ${item.rateVersion||'Chưa có phiên bản giá'}${item.refunded?' · Đã hoàn lượt; chi phí vẫn có thể phát sinh':''}`));detail.append(row);}root.append(detail);
    const refresh=el('button','Cập nhật số liệu','secondary');refresh.onclick=load;root.append(refresh);
   }catch(e){root.textContent=e.message+' Đóng và mở lại để thử lại.';}finally{busy=false;}
  }
  panel.addEventListener('toggle',()=>{if(panel.open)load();});
 }
 new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});mount();
})();
