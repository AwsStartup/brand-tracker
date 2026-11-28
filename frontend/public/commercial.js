async function reviewPurchase(plan){
  clearTimeout(checkoutTimer);
  const selection=++checkoutRequest,owner=accountState?.user?.id;
  checkoutOrder=null;
  let code='',quote=null,version=0,checking=false,submitting=false;
  let message='';
  const isActive=()=>selection===checkoutRequest&&owner===accountState?.user?.id;
  function renderDraft(){
    if(!isActive())return;
    window.BrandTrackerAccountUi.publish({checkout:null,quote:{
      title:'Kiểm tra gói '+plan.name,
      description:`${plan.searchLimit} lượt / ${plan.durationDays} ngày. Mã ưu đãi không làm giảm hạn mức.`,
      code,message,checking,submitting,
      totals:quote?{
        list:'Giá gốc: '+money(quote.listPriceVnd),
        discount:quote.discountCode?`Ưu đãi ${quote.discountCode}: −${money(quote.discountVnd)}`:'Chưa áp dụng ưu đãi.',
        amount:'Cần thanh toán: '+money(quote.amountVnd)
      }:null,
      change(next){
        code=next;
        version++;
        quote=null;
        checking=false;
        message='Bấm Áp dụng để kiểm tra mã mới. Để trống nếu không dùng ưu đãi.';
        renderDraft();
      },
      refresh:refreshQuote,
      confirm:{title:'Tạo đơn chuyển khoản',disabled:!quote||submitting,run:()=>perform(confirmOrder)}
    }});
  }
  async function refreshQuote(){
    if(!isActive())return;
    const request=++version;
    quote=null;
    checking=true;
    message='Đang kiểm tra giá…';
    renderDraft();
    try{
      const result=await api('/api/billing/quote','POST',{planId:plan.id,discountCode:code});
      if(request===version&&isActive())quote=result;
    }catch(error){
      if(request===version&&isActive())message=error.message;
    }finally{
      if(request===version&&isActive()){
        checking=false;
        renderDraft();
      }
    }
  }
  async function confirmOrder(){
    if(!isActive()||submitting)return;
    if(!quote)throw Error('Hãy kiểm tra lại giá trước khi tạo đơn.');
    submitting=true;
    renderDraft();
    try{
      const data=await api('/api/billing/orders','POST',{planId:plan.id,discountCode:quote.discountCode});
      if(isActive())renderCheckout(data);
      await refreshAccount();
    }finally{
      submitting=false;
      renderDraft();
    }
  }
  const loading=refreshQuote();
  requestAnimationFrame(()=>{
    if(isActive())$('checkout-detail').scrollIntoView({
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',
      block:'start'
    });
  });
  await loading;
}
async function loadDiscounts(){
  const root=$('admin-discounts');if(!root)return;
  const items=await api('/api/admin/discounts');root.replaceChildren();
  if(!items.length){
    root.append(el('div','Chưa có mã ưu đãi. Tạo bản nháp rồi bật khi chiến dịch sẵn sàng.','rounded-xl border border-dashed border-input p-4 text-center text-xs text-secondary-foreground'));
    return;
  }
  for(const d of items){
    const row=el('article',null,'rounded-xl border border-border bg-muted/20 p-3.5 flex flex-wrap items-center justify-between gap-3');
    const info=el('div',null,'grid gap-1 min-w-0');
    const top=el('div',null,'flex items-center flex-wrap gap-2');
    top.append(
      el('strong',d.code,'font-mono text-sm font-bold text-mono'),
      el('span',`−${d.percent}%`,'kt-badge kt-badge-xs kt-badge-outline kt-badge-primary'),
      el('span',d.enabled?'Đã bật':'Đang tắt',`kt-badge kt-badge-xs kt-badge-outline ${d.enabled?'kt-badge-success':'kt-badge-secondary'}`)
    );
    info.append(
      top,
      el('p',`${d.name} · ${d.paid} đã thanh toán · ${d.reserved} giữ chỗ / ${d.maxRedemptions} lượt`,'text-xs text-foreground'),
      el('small',`${businessDate(d.startsUtc)} → ${businessDate(d.endsUtc)} · ${d.firstPurchaseOnly?'Chỉ lần mua đầu':'Cho phép khách đã mua'}${d.eligibleEmail?' · '+d.eligibleEmail:''}`,'text-xs text-muted-foreground tabular-nums')
    );
    row.append(info,businessButton(d.enabled?'Tạm tắt mã':'Bật mã',async()=>{await api('/api/admin/discounts/'+d.id+'/state','POST',{enabled:!d.enabled});await loadDiscounts();},`kt-btn kt-btn-sm ${d.enabled?'kt-btn-outline':'kt-btn-primary'}`));
    root.append(row);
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
