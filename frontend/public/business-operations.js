/* Account email API adapter and admin business operations. Loaded on demand. */
(()=>{
 let mounted=false;
 const statuses={Pending:'Chờ gửi',Sending:'Đang gửi',Sent:'SMTP đã nhận',Failed:'Gửi thất bại',Unknown:'Chưa xác định đã gửi',Cancelled:'Đã hủy',Expired:'Hết hạn'};
 async function guarded(button,action){button.disabled=true;try{await action();}catch(e){$('message').textContent=e.message;}finally{button.disabled=false;}}
 function mount(){
  const admin=document.querySelector('[data-page="admin"]');
  if(mounted||!admin)return;mounted=true;
  const operations=el('details',null,'panel');operations.id='business-operations';operations.append(el('summary','Hiệu quả kinh doanh & kế hoạch gói'));
  const ops=el('div');operations.append(ops);admin.append(operations);
  operations.addEventListener('toggle',()=>{if(operations.open)loadOperations(ops).catch(e=>ops.textContent=e.message);});
  const emails=el('details',null,'panel');emails.id='admin-email-outbox';emails.append(el('summary','Vận hành email'));
  const logs=el('div');emails.append(logs);admin.append(emails);
  emails.addEventListener('toggle',()=>{if(emails.open)loadMailLog(logs).catch(e=>logs.textContent=e.message);});
 }
 window.BrandTrackerAccountNotifications={
  preferences:()=>api('/api/account/notifications'),
  requestCode:()=>api('/api/account/notifications/verify/request','POST',{}),
  verifyCode:code=>api('/api/account/notifications/verify','POST',{code}),
  save:choices=>api('/api/account/notifications','PUT',choices),
  history:async()=> (await api('/api/account/notifications/history')).map(n=>({
   id:n.id,
   subject:n.subject,
   detail:`${statuses[n.state]||n.state} · ${businessDate(n.createdUtc)}${n.errorCode?' · '+n.errorCode:''}`
  }))
 };
 function renderEmails(root,rows){root.replaceChildren();for(const n of rows){const row=el('article',null,'business-row');row.append(el('strong',n.subject),el('p',`${statuses[n.state]||n.state} · ${businessDate(n.createdUtc)}${n.errorCode?' · '+n.errorCode:''}`));root.append(row);}if(!rows.length)root.append(el('p','Chưa có email.','hint'));}
 async function loadMailLog(root){const d=await api('/api/admin/notifications');root.replaceChildren(el('p',`${d.ready?'SMTP đã cấu hình':'SMTP chưa sẵn sàng'} · ${d.pending} chờ gửi · ${d.uncertain} chưa xác định`),el('p','SMTP đã nhận chưa chứng minh thư đến inbox. Lượt không xác định không tự gửi lại để tránh thư trùng. Cấu hình Email ở server; bí mật không hiển thị tại đây.','hint'));
  const refresh=el('button','Cập nhật email','secondary');refresh.onclick=()=>guarded(refresh,()=>loadMailLog(root));const list=el('div');renderEmails(list,Array.isArray(d?.items)?d.items:(Array.isArray(d)?d:[]));root.append(refresh,list);}
 async function loadOperations(root){
  const d=await api('/api/admin/business/health');root.replaceChildren(el('h2','Hiệu quả 30 ngày gần nhất'));
  const grid=el('div',null,'business-kpis');
  for(const [label,value]of [['Tiền đã thu',money(d.collectedVnd)],['Giảm giá',money(d.discountVnd)],['Khách mới trả phí',`${d.converted}/${d.registered}`],['Kỳ đã gia hạn',`${d.renewedPeriods}/${d.renewalEligiblePeriods}`],['Lượt đã tính',d.chargedActions],['Lượt đã hoàn',d.refundedActions],['Câu trả lời cache',`${d.cachedAnswers}/${d.answerRuns}`]]){const item=el('article',null,'business-kpi');item.append(el('span',label),el('strong',String(value)));grid.append(item);}root.append(grid);
  root.append(el('p','Tiền thu theo ngày thanh toán, không phải MRR hoặc lợi nhuận. Gia hạn chỉ đếm kỳ nối tiếp liền nhau; mẫu nhỏ chưa đủ kết luận về thị trường.','hint'),el('p',d.costStatus,'hint'));
  const rdy=d.readiness||d||{};
  root.append(el('p',`Sẵn sàng vận hành: thanh toán ${rdy.paymentConfigured?'đã cấu hình':'chưa cấu hình'} · checkout ${rdy.checkoutEnabled?'bật':'tắt'} · email ${rdy.emailReady?'sẵn sàng':'chưa cấu hình'} · ${rdy.publishedPlans??0} gói đang hiển thị.`));
  const form=el('form',null,'business-form');form.append(el('h3','Mô phỏng biên đóng góp'),el('p','Các số bên dưới là giả định để thiết kế giá/discount. Chưa gồm thuế, CAC, chi phí cố định hoặc hoàn tiền.','hint'));
  const presets=el('select');presets.setAttribute('aria-label','Gói mô phỏng');for(const [name,price,credits]of [['Explorer',149000,30],['Founder',399000,100],['Research Pro',999000,300]]){const o=new Option(name,JSON.stringify({priceVnd:price,credits}));presets.append(o);}form.append(presets);
  const fields=el('div',null,'business-columns'),inputs={};
  for(const [name,label,value,min,max]of [['priceVnd','Giá gói (VND)',149000,1000,100000000],['credits','Lượt / kỳ',30,1,100000],['discountPercent','Giảm giá (%)',20,0,40],['utilizationPercent','Dùng hạn mức (%)',100,1,100],['costPerCreditVnd','Chi phí / lượt (VND)',1000,0,1000000],['paymentFeePercent','Phí thu tiền (%)',2,0,20],['supportCostVnd','Hỗ trợ / kỳ (VND)',10000,0,100000000],['targetMarginPercent','Biên mục tiêu (%)',70,0,99]]){
   const l=el('label',label),i=el('input');i.type='number';i.name=name;i.value=value;i.min=min;i.max=max;i.required=true;l.append(i);fields.append(l);inputs[name]=i;
  }
  presets.onchange=()=>{const p=JSON.parse(presets.value);inputs.priceVnd.value=p.priceVnd;inputs.credits.value=p.credits;};
  const calc=el('button','Tính kịch bản'),result=el('div',null,'commercial-totals');result.setAttribute('role','status');form.append(fields,calc,result);
  form.onsubmit=e=>{e.preventDefault();guarded(calc,async()=>{const body=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,Number(v.value)]));const r=await api('/api/admin/business/economics','POST',body);
   result.replaceChildren(el('strong',`${r.marginPercent}% biên đóng góp · ${r.meetsTarget?'đạt':'chưa đạt'} mục tiêu`),el('p',`Giá sau giảm: ${money(r.netRevenueVnd)} · Chi phí biến đổi: ${money(r.variableCostVnd)} · Đóng góp: ${money(r.contributionVnd)}`),el('p',`Trần chi phí mỗi lượt để đạt mục tiêu: ${money(r.maximumCostPerCreditVnd)}. Giá trị âm nghĩa là phí và hỗ trợ đã vượt phần ngân sách cho phép.`));});};root.append(form);
  root.append(el('p','Phase tiếp theo: top-up có ledger và hoàn tiền; hạn mức thu thập riêng; workspace/ghế doanh nghiệp. Các tính năng này chưa nằm trong quyền mua hiện tại.','hint'));
 }
 new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});mount();
})();
