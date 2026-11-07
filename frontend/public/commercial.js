async function reviewPurchase(plan){
  clearTimeout(checkoutTimer);checkoutRequest++;checkoutOrder=null;
  const root=$('checkout-detail');root.hidden=false;root.replaceChildren(el('h2','Kiểm tra gói '+plan.name),el('p',`${plan.searchLimit} lượt / ${plan.durationDays} ngày. Mã ưu đãi không làm giảm hạn mức.`));
  const form=el('form',null,'commercial-coupon'),label=el('label','Mã ưu đãi (nếu có)'),input=el('input');input.name='discountCode';input.maxLength=32;input.autocomplete='off';input.placeholder='Nhập mã được cấp';label.append(input);
  const apply=el('button','Áp dụng','secondary');apply.type='submit';form.append(label,apply);
  const totals=el('div',null,'commercial-totals');totals.setAttribute('aria-live','polite');
  let quote=null,version=0;
  const confirm=businessButton('Tạo đơn chuyển khoản',async()=>{
    if(!quote)throw Error('Hãy kiểm tra lại giá trước khi tạo đơn.');
    input.disabled=true;apply.disabled=true;
    try{
      const data=await api('/api/billing/orders','POST',{planId:plan.id,discountCode:quote.discountCode});
      if(root.contains(form))renderCheckout(data);
      await refreshAccount();
    }finally{input.disabled=false;apply.disabled=false;}
  });confirm.disabled=true;
  async function refreshQuote(){
    const current=++version,code=input.value;quote=null;confirm.disabled=true;apply.disabled=true;totals.textContent='Đang kiểm tra giá…';
    try{
      const result=await api('/api/billing/quote','POST',{planId:plan.id,discountCode:code});
      if(current!==version||!root.contains(form))return;
      quote=result;totals.replaceChildren(el('p','Giá gốc: '+money(result.listPriceVnd)),el('p',result.discountCode?`Ưu đãi ${result.discountCode}: −${money(result.discountVnd)}`:'Chưa áp dụng ưu đãi.'),el('strong','Cần thanh toán: '+money(result.amountVnd)));
      confirm.disabled=false;
    }catch(e){if(current===version)totals.textContent=e.message;}
    finally{if(current===version)apply.disabled=false;}
  }
  input.addEventListener('input',()=>{version++;quote=null;confirm.disabled=true;apply.disabled=false;totals.textContent='Bấm Áp dụng để kiểm tra mã mới. Để trống nếu không dùng ưu đãi.';});
  form.onsubmit=e=>{e.preventDefault();refreshQuote();};
  root.append(form,totals,el('p','Mỗi đơn dùng một mã. Giá và điều kiện được kiểm tra lại khi tạo đơn; lượt ưu đãi chỉ được giữ trong thời hạn thanh toán.','hint'),confirm);
  root.scrollIntoView({behavior:'smooth',block:'start'});await refreshQuote();
}

async function loadDiscounts(){
  const root=$('admin-discounts');if(!root)return;
  const items=await api('/api/admin/discounts');root.replaceChildren();
  if(!items.length)root.append(el('p','Chưa có mã ưu đãi. Tạo bản nháp rồi bật khi chiến dịch sẵn sàng.','hint'));
  for(const d of items){
    const row=el('article',null,'business-row');
    row.append(el('strong',`${d.code} · giảm ${d.percent}% · ${d.enabled?'Đã bật':'Đang tắt'}`),el('p',d.name),el('p',`${d.paid} đã thanh toán · ${d.reserved} đang giữ chỗ / ${d.maxRedemptions} lượt`),el('small',`${businessDate(d.startsUtc)} → ${businessDate(d.endsUtc)}`),el('p',`${d.firstPurchaseOnly?'Chỉ lần mua đầu':'Cho phép khách đã mua'} · 1 lần / tài khoản${d.eligibleEmail?' · Chỉ dành cho '+d.eligibleEmail:''}`));
    row.append(businessButton(d.enabled?'Tạm tắt mã':'Bật mã',async()=>{await api('/api/admin/discounts/'+d.id+'/state','POST',{enabled:!d.enabled});await loadDiscounts();}));root.append(row);
  }
}

function setupCommercial(){
  $('install-plan-templates').onclick=()=>perform(async()=>{const button=$('install-plan-templates');button.disabled=true;try{const r=await api('/api/admin/plan-templates','POST',{});$('message').textContent=`Đã tạo ${r.created} gói nháp. Gói hiện có giữ nguyên.`;await loadAdminPlans();}finally{button.disabled=false;}});
  $('discount-launch-preset').onclick=()=>{
    const f=$('discount-form');f.elements.code.value='LAUNCH20';f.elements.name.value='Ưu đãi ra mắt · lần mua đầu';f.elements.percent.value=20;f.elements.maxRedemptions.value=100;f.elements.firstPurchaseOnly.checked=true;
    const local=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16),now=new Date();f.elements.starts.value=local(now);f.elements.ends.value=local(new Date(now.getTime()+30*86400000));
  };
  bindForm('discount-form',async(data,form)=>{
    const starts=new Date(data.starts),ends=new Date(data.ends);if(!Number.isFinite(starts.getTime())||!Number.isFinite(ends.getTime()))throw Error('Chọn thời gian bắt đầu và kết thúc.');
    await api('/api/admin/discounts','POST',{code:data.code,name:data.name,percent:Number(data.percent),maxRedemptions:Number(data.maxRedemptions),startsUtc:starts.toISOString(),endsUtc:ends.toISOString(),firstPurchaseOnly:form.elements.firstPurchaseOnly.checked,eligibleEmail:data.eligibleEmail||null,planId:data.planId||null});
    form.reset();$('message').textContent='Đã lưu ưu đãi ở trạng thái tắt. Kiểm tra điều kiện trước khi bật.';await loadDiscounts();
  });
}
