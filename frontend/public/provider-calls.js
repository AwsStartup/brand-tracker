/* Metadata only. Opening the ledger never invokes a provider. */
(()=>{
 let mounted=false;
 const states={Started:'Chưa ghi nhận phản hồi',ResponseReceived:'Đã nhận JSON',HttpRejected:'HTTP từ chối',TransportUnknown:'Không xác định phản hồi',InvalidResponse:'JSON không hợp lệ',CacheHit:'Cache cục bộ'};
 const kinds={Generation:'Tạo nội dung',Embedding:'Embedding',EmbeddingCache:'Cache embedding'};
 const number=v=>v==null?'Chưa có':Number(v).toLocaleString('vi-VN');
 function mount(){
  const admin=document.querySelector('[data-page="admin"]');if(mounted||!admin)return;mounted=true;
  const panel=el('details',null,'panel');panel.id='provider-calls';panel.append(el('summary','Nhật ký gọi AI & embedding'));
  panel.append(el('p','Metadata cho các lượt tổng hợp mới. “Đã nhận JSON” không xác nhận nội dung đúng hoặc câu trả lời đã hoàn tất. Không lưu prompt, comment hay nội dung trả lời tại đây.','hint'));
  const form=el('form',null,'provider-call-controls'),kind=el('select');kind.setAttribute('aria-label','Loại lời gọi');
  for(const [value,label]of [['all','Tất cả'],...Object.entries(kinds)])kind.append(new Option(label,value));
  const run=el('input');run.placeholder='Mã lượt nghiên cứu · tùy chọn';run.setAttribute('aria-label','Mã lượt nghiên cứu');run.maxLength=36;run.pattern='[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
  const refresh=el('button','Lọc nhật ký','secondary');form.append(kind,run,refresh);
  const status=el('p',null,'hint');status.setAttribute('role','status');const list=el('div',null,'provider-call-list');
  const previous=el('button','Trang trước','secondary'),next=el('button','Trang sau','secondary'),navigation=el('div',null,'business-inline');navigation.append(previous,next);
  panel.append(form,status,list,navigation,el('p','Chi phí dùng đơn giá VND đã lưu lúc gọi, tính toàn bộ input theo giá thường; chưa áp ưu đãi cached tokens/provider hoặc phí công cụ. Reasoning OpenAI nằm trong output; Gemini được đối chiếu tổng token trước khi ước tính. Không cộng số này lần nữa vào tổng ước tính theo lượt.','hint'));admin.append(panel);
  let version=0,offset=0,nextOffset=null;
  async function load(skip=0){
   const ticket=++version;refresh.disabled=previous.disabled=next.disabled=true;list.replaceChildren();status.textContent='Đang đọc nhật ký…';
   try{
    const params=new URLSearchParams({kind:kind.value,offset:skip});if(run.value.trim())params.set('runId',run.value.trim());
    const result=await api('/api/admin/business/provider-calls?'+params);if(ticket!==version)return;offset=skip;nextOffset=result.nextOffset;
    status.textContent=`${result.total} bản ghi trong 30 ngày${result.capped?' · giới hạn xem 5.025 bản ghi mới nhất':''} · Trang ${Math.floor(skip/25)+1}`;
    for(const row of result.items){
     const card=el('details',null,'provider-call-row'),head=el('summary');
     head.append(el('strong',`${kinds[row.kind]||row.kind} · ${row.provider} / ${row.model}`),el('span',states[row.state]||row.state),el('span',row.estimatedVnd==null?'Chi phí chưa xác định':number(row.estimatedVnd)+' ₫ ước tính'));card.append(head);
     card.append(el('p',`${businessDate(row.startedUtc)} · ${row.durationMs==null?'Chưa có thời gian':number(row.durationMs)+' ms'} · ${row.operation}`,'hint'));
     const stats=el('dl',null,'provider-call-stats');
     for(const [label,value]of [['Input',number(row.inputTokens)],['Output',number(row.outputTokens)],['Input cache provider',number(row.cachedInputTokens)],['Reasoning',number(row.reasoningTokens)],['Tổng token',number(row.totalTokens)],['HTTP',row.httpStatus??'Chưa có'],['Model trả về',row.returnedModel||'Chưa có'],['Trạng thái provider',row.providerState||'Chưa có'],['Phiên bản giá',row.rateVersion||'Chưa cấu hình'],['Mã request',row.requestId||'Chưa có'],['Mã response',row.responseId||'Chưa có'],['Mã lượt',row.runId]]){stats.append(el('dt',label),el('dd',String(value)));}card.append(stats);
     if(row.errorCode)card.append(el('p',row.errorCode,'hint'));
     const related=el('button','Xem cùng lượt','secondary');related.type='button';related.onclick=()=>{run.value=row.runId;load();};card.append(related);list.append(card);
    }
    if(!result.items.length)list.append(el('p','Chưa có bản ghi phù hợp. Lượt cũ không được tự dựng lại nhật ký.','hint'));
   }catch(e){if(ticket===version){status.textContent=e.message;nextOffset=null;}}
   finally{if(ticket===version){refresh.disabled=false;previous.disabled=offset===0;next.disabled=nextOffset==null;}}
  }
  form.onsubmit=e=>{e.preventDefault();load();};previous.onclick=()=>load(Math.max(0,offset-25));next.onclick=()=>{if(nextOffset!=null)load(nextOffset);};
  panel.addEventListener('toggle',()=>{if(panel.open)load();else version++;});
 }
 new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});mount();
})();
