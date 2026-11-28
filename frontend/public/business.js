let accountState=null,csrfToken=null,checkoutTimer=null,adminUsersPage=1,adminOrdersPage=1,adminAuditPage=1;
let adminPaymentsPage=1;
let subscriptionState=null,checkoutOrder=null,businessReady=false,checkoutRequest=0;
const paymentReason={OutgoingTransfer:'Giao dịch chuyển ra',WrongAccount:'Không đúng tài khoản nhận',UnknownOrder:'Chưa xác định được đơn hàng',OrderNotPending:'Đơn không còn chờ thanh toán',ExpiredOrder:'Chuyển tiền sau hạn đơn',AmountMismatch:'Số tiền không khớp',DifferentActivePlan:'Khách còn gói khác đang hiệu lực',DisabledAccount:'Tài khoản khách đang khóa'};
const money=v=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(v);
const businessDate=v=>v?new Date(v.endsWith('Z')?v:v+'Z').toLocaleString('vi-VN'):'—';
const orderState={Pending:'Chờ chuyển khoản',Paid:'Đã thanh toán',Expired:'Hết hạn thanh toán',Cancelled:'Đã hủy',Revoked:'Đã thu hồi quyền',Review:'Cần đối soát',Reviewed:'Đã đối soát',Applied:'Đã kích hoạt'};
async function businessCsrf(){
  if(accountState?.enabled===false)return null;
  if(!csrfToken){const r=await fetch('/api/account/csrf');if(!r.ok)throw Error('Chưa kết nối được phiên bảo mật. Hãy tải lại trang.');csrfToken=(await r.json()).token;}
  return csrfToken;
}
const fields=form=>Object.fromEntries(new FormData(form));
function businessButton(label,work,cls='kt-btn kt-btn-sm kt-btn-outline'){const b=el('button',label,cls);b.type='button';b.onclick=()=>perform(async()=>{b.disabled=true;try{await work();}finally{b.disabled=false;}});return b;}
function bindForm(id,work){$(id).onsubmit=e=>{e.preventDefault();const form=e.currentTarget,submit=form.querySelector('button:not([type="button"])')||form.querySelector('button');perform(async()=>{submit.disabled=true;try{await work(fields(form),form);}finally{submit.disabled=false;}});};}
function applyWorkspaceRbacNav(ws,enabled,admin){
  const isMember=Boolean(enabled&&!admin&&ws&&!ws.isOwner);
  const perms=new Set(ws?.permissions||[]);
  const canAnalysis=!isMember||perms.has('analysis.run');
  const canManual=!isMember||perms.has('collection.manual');
  const canSchedule=!isMember||perms.has('collection.schedule');
  const canEvidence=!isMember||perms.has('evidence.read');
  document.querySelectorAll('[data-bt-accordion="analysis"]').forEach(n=>{n.hidden=!canAnalysis;});
  document.querySelectorAll('[data-nav="collect"]').forEach(n=>{const item=n.closest('.menu-item');if(item)item.hidden=!canManual;else n.hidden=!canManual;});
  document.querySelectorAll('[data-nav="research"]').forEach(n=>{const item=n.closest('.menu-item');if(item)item.hidden=!canSchedule;});
  document.querySelectorAll('[data-bt-accordion="collection"]').forEach(n=>{n.hidden=!canManual&&!canSchedule;});
  document.querySelectorAll('[data-route="conversations"]').forEach(n=>{const item=n.closest('.menu-item');if(item)item.hidden=!canEvidence;});
  const secBtn=$('bt-toolbar-secondary');if(secBtn)secBtn.hidden=!canManual;
}
async function refreshAccount(){
  accountState=await api('/api/account/me');const u=accountState.user,admin=u?.role==='Admin';
  const previousOwner=window.businessSession?.user?.id;
  window.businessSession=accountState;
  const accLabel=$('account-nav-label')||$('account-nav');if(accLabel)accLabel.textContent=u?'Tài khoản & thông báo':'Đăng nhập';$('admin-nav').hidden=!admin;
  if(previousOwner!==u?.id){
    subscriptionState=null;
    checkoutOrder=null;
    checkoutRequest++;
    clearTimeout(checkoutTimer);
    window.BrandTrackerAccountUi.publish({entitlement:null,orders:[],checkout:null,quote:null,checkoutStatus:''});
  }
  for(const node of document.querySelectorAll('[data-nav="sources"],[data-route="sources"]'))node.hidden=Boolean(accountState.enabled);
  for(const node of document.querySelectorAll('.analysis-controls'))node.hidden=accountState.enabled&&!admin;
  $('audience-form').closest('.panel').hidden=accountState.enabled&&!admin;
  document.querySelectorAll('[data-nav="audiences"]').forEach(node=>node.hidden=accountState.enabled&&!admin);
  const ws=accountState.activeWorkspace||null;
  applyWorkspaceRbacNav(ws,accountState.enabled,admin);
  const wsRoleMap={Owner:'Chủ không gian',Manager:'Quản lý đội ngũ',Analyst:'Chuyên viên phân tích',Responder:'Nhân sự xử lý Kanban',Viewer:'Thành viên xem báo cáo'};
  const e=accountState.entitlement;
  window.BrandTrackerAccountUi.publish({
    activeWorkspace:ws,
    workspaces:accountState.workspaces||[],
    profile:u?{
      id:u.id,
      name:u.name,
      email:u.email,
      role:admin?'Quản trị viên':(ws&&!ws.isOwner?`${wsRoleMap[ws.role]||ws.role} · ${ws.name}`:'Tài khoản nghiên cứu'),
      entitlement:admin?'Admin vận hành thư viện; không tính vào hạn mức khách hàng.':(e?`${e.plan} · đã dùng ${e.used}/${e.limit} lượt · kỳ kết thúc ${businessDate(e.end)}`:''),
      pricing:{title:'Xem gói dịch vụ',run:()=>showPage('pricing')},
      signOut:{title:'Đăng xuất',run:()=>perform(async()=>{
        await api('/api/account/logout','POST',{});
        await transitionSessionState('account');
      })}
    }:null
  });
  window.dispatchEvent(new CustomEvent('brandtracker:workspace-context',{detail:{user:u,activeWorkspace:ws,workspaces:accountState.workspaces||[]}}));
  if(u&&!admin){
    const subscription=await api('/api/billing/subscription');
    if(accountState.user?.id===u.id){
      subscriptionState=subscription;
      renderSubscription(subscription);
    }
  }else{
    subscriptionState=null;
    window.BrandTrackerAccountUi.publish({entitlement:null});
  }
  return accountState;
}
function renderSubscription(s){
  const e=s.current,p=s.pendingOrder;
  const quotaNote=!s.remaining
    ?'Bạn đã hết lượt trong kỳ này. Các kỳ mua trước chỉ mở lượt khi đến ngày bắt đầu; gia hạn không cộng lượt vào kỳ hiện tại.'
    :e.limit&&s.remaining/e.limit<=.2?'Bạn còn tối đa 20% lượt trong kỳ. Hãy ưu tiên những câu hỏi cần nghiên cứu.':'';
  const endsSoon=e.orderId&&new Date(e.end.endsWith('Z')?e.end:e.end+'Z').getTime()-Date.now()<3*86400000;
  window.BrandTrackerAccountUi.publish({entitlement:{
    plan:e.plan,
    remaining:s.remaining,
    used:e.used,
    limit:e.limit,
    period:`${e.orderId?'Gói có hiệu lực đến':'Kỳ miễn phí kết thúc'} ${businessDate(e.end)}.`,
    quotaNote,
    expiryNote:endsSoon?(s.upcomingCount?'Gói hiện tại sắp hết hạn. Kỳ đã mua sẽ bắt đầu theo lịch bên dưới.':'Gói sắp hết hạn. Sau đó tài khoản trở về phần miễn phí còn lại trong tháng.'):'',
    upcomingCount:s.upcomingCount,
    upcomingPeriods:(s.upcoming||[]).map(period=>({
      code:period.code,
      name:`${period.planName} · ${period.searchLimit} lượt`,
      period:`${businessDate(period.startsUtc)} → ${businessDate(period.endsUtc)}`
    })),
    pendingOrder:p?{
      label:`Đơn ${p.code} đang chờ chuyển khoản ${money(p.amountVnd)}. Hạn ${businessDate(p.expiresUtc)}.`,
      action:{title:'Tiếp tục thanh toán',run:()=>perform(async()=>renderCheckout(await api('/api/billing/orders/'+p.id)))}
    }:undefined,
    refresh:{title:'Cập nhật lượt sử dụng',run:()=>perform(refreshAccount)}
  }});
}
async function loadPlans(){
  const result=await api('/api/billing/plans');
  const pricingNote=result.checkoutEnabled?(result.vnpayEnabled&&result.sepayEnabled?'Thanh toán tự động qua mã VietQR (SePay) hoặc cổng thanh toán trực tuyến VNPay.':result.vnpayEnabled?'Thanh toán trực tuyến tự động qua cổng VNPay Sandbox.':'Thanh toán chuyển khoản VietQR được SePay xác nhận tự động.'):'Đang chuẩn bị mở bán. Bạn có thể đăng ký và dùng hạn mức miễn phí.';
  const plans=[{
    id:'free',
    label:'Dùng thử',
    name:'Free',
    price:'Miễn phí',
    description:'Thử một câu hỏi cụ thể và kiểm tra bằng chứng.',
    quota:`${result.freeSearchLimit} lượt nghiên cứu / tháng UTC`,
    seats:'1 tài khoản cá nhân',
    isBusiness:false,
    action:{
      title:accountState?.user?'Bắt đầu nghiên cứu':'Tạo tài khoản miễn phí',
      run:()=>showPage(accountState?.user?'explore':'account')
    }
  }];
  const proposed=!result.plans.length;
  const sourcePlans=proposed?[...(result.proposals||[]),...(result.businessProposal?[result.businessProposal]:[])]:result.plans;
  for(const p of sourcePlans){
    const recommended=p.recommended||(result.proposals||[]).some(x=>x.id===p.id&&x.recommended);
    const reserved=subscriptionState?.reservedPlanId,otherPlan=reserved&&reserved!==p.id;
    const pendingOrder=subscriptionState?.pendingOrder,samePending=pendingOrder?.planId===p.id;
    const isBiz=p.planTier==='Business'||(p.includedSeats||1)>1;
    const incSeats=p.includedSeats||1,maxSeats=p.maxSeats||incSeats,extraPrice=p.extraSeatPriceVnd||0;
    const seatsText=isBiz
      ?`${incSeats} thành viên${maxSeats>incSeats?` (mở rộng tới ${maxSeats} ghế${extraPrice>0?` · +${money(extraPrice)}/ghế`:''})`:''}`
      :'1 tài khoản cá nhân';
    plans.push({
      id:p.id,label:proposed?'Giá đề xuất':isBiz?'Doanh nghiệp':recommended?'Đề xuất':`${p.durationDays} ngày`,name:p.name,
      price:money(p.priceVnd),term:`/ ${p.durationDays} ngày · trả trước`,
      description:p.description,quota:`${p.searchLimit} lượt nghiên cứu / kỳ${isBiz?' (dùng chung đội ngũ)':''}`,
      seats:seatsText,isBusiness:isBiz,includedSeats:incSeats,maxSeats,extraSeatPriceVnd:extraPrice,
      featured:recommended,
      note:reserved===p.id
        ?`Mua thêm một kỳ; bắt đầu sau ${businessDate(subscriptionState.paidUntilUtc)}. Không cộng lượt vào kỳ hiện tại.`
        :otherPlan?'Bạn có gói khác đang dùng hoặc đã mua trước. Có thể đổi gói sau khi các kỳ đó kết thúc.':'',
      action:{
        title:proposed?'Chưa mở bán':samePending?'Tiếp tục thanh toán':reserved===p.id?'Mua kỳ tiếp theo':'Chọn gói này',
        disabled:!!(proposed||otherPlan||(!samePending&&!result.checkoutEnabled)),
        run:()=>perform(async()=>{
          if(!accountState?.user){showPage('account');return;}
          if(samePending)renderCheckout(await api('/api/billing/orders/'+pendingOrder.id));
          else await reviewPurchase(p);
        })
      }
    });
  }
  window.BrandTrackerAccountUi.publish({plans,pricingNote});
}
function copyTransfer(title,value){
  return {title,run:()=>perform(async()=>{
    if(!navigator.clipboard?.writeText)throw Error('Trình duyệt chưa hỗ trợ sao chép tại địa chỉ này. Hãy chọn và sao chép giá trị hiển thị.');
    await navigator.clipboard.writeText(String(value));
    $('message').textContent='Đã sao chép. Hãy kiểm tra lại trong ứng dụng ngân hàng trước khi chuyển.';
  })};
}
function businessPageChanged(name){
  clearTimeout(checkoutTimer);
  if(businessReady&&name==='account')perform(refreshAccount);
  if(businessReady&&name==='pricing'){perform(async()=>{await refreshAccount();await loadPlans();});scheduleCheckout();}
}
function scheduleCheckout(){clearTimeout(checkoutTimer);if(checkoutOrder?.state==='Pending'&&activePage==='pricing'&&!document.hidden)checkoutTimer=setTimeout(()=>updateCheckout(false),7000);}
async function updateCheckout(manual){
  const id=checkoutOrder?.id;if(!id)return;const request=++checkoutRequest;
  try{const fresh=await api('/api/billing/orders/'+id);if(request!==checkoutRequest||checkoutOrder?.id!==id||activePage!=='pricing')return;
    if(fresh.order.state!==checkoutOrder.state){renderCheckout(fresh);await refreshAccount();await loadMyOrders();await loadPlans();}
    else window.BrandTrackerAccountUi.publish({checkoutStatus:'Chưa nhận xác nhận thanh toán. Hệ thống sẽ kiểm tra tiếp tự động.'});
  }catch(error){
    if(request===checkoutRequest&&checkoutOrder?.id===id&&activePage==='pricing'){
      window.BrandTrackerAccountUi.publish({checkoutStatus:manual?error.message:'Chưa kết nối được. Hệ thống sẽ thử lại; bạn không cần chuyển khoản lần nữa.'});
    }
  }
  finally{if(request===checkoutRequest)scheduleCheckout();}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(checkoutTimer);else scheduleCheckout();});
function renderCheckout(data){
  clearTimeout(checkoutTimer);
  checkoutRequest++;
  const o=data.order,b=data.bank||{},gateways=data.gateways||{sepay:Boolean(b.bankAccount),vnpay:false};
  checkoutOrder=o;
  const query=new URLSearchParams(location.search);
  const gatewayResult=query.get('gateway')==='vnpay'?query.get('result'):null;
  const notices={
    paid:'Giao dịch VNPay thành công! Gói dịch vụ đã được kích hoạt tự động.',
    cancelled:'Bạn đã hủy giao dịch trên cổng VNPay. Đơn hàng vẫn còn hiệu lực để thanh toán lại.',
    review:'Giao dịch VNPay đã ghi nhận và đang chờ đối soát bảo vệ.'
  };
  const pending=o.state==='Pending';
  const bank=pending&&(gateways.sepay||b.bankAccount)?{
    name:`${b.bankName||''} · Chủ tài khoản: ${b.bankAccountName||''}`,
    account:b.bankAccount||'',
    code:o.code,
    qr:b.vietQrUrl,
    copyActions:[
      copyTransfer('Sao chép tài khoản',b.bankAccount),
      copyTransfer('Sao chép số tiền',o.amountVnd),
      copyTransfer('Sao chép nội dung',o.code)
    ]
  }:undefined;
  const vnPay=pending&&gateways.vnpay?{
    title:'Thanh toán qua VNPay →',
    run:()=>perform(async()=>{
      const response=await api('/api/billing/orders/'+o.id+'/vnpay','POST',{});
      if(response?.paymentUrl)location.assign(response.paymentUrl);
    })
  }:undefined;
  const actions=pending?[
    {title:'Kiểm tra thanh toán',run:()=>updateCheckout(true)},
    {title:'Hủy đơn',run:()=>perform(async()=>{
      const owner=accountState?.user?.id;
      checkoutRequest++;
      await api('/api/billing/orders/'+o.id+'/cancel','POST',{});
      const fresh=await api('/api/billing/orders/'+o.id);
      if(owner!==accountState?.user?.id||checkoutOrder?.id!==o.id)return;
      renderCheckout(fresh);
      await refreshAccount();
      await loadPlans();
      await loadMyOrders();
    })}
  ]:undefined;
  window.BrandTrackerAccountUi.publish({
    quote:null,
    checkoutStatus:pending?'Đang chờ xác nhận thanh toán tự động (SePay / VNPay). Tự kiểm tra mỗi 7 giây.':'',
    checkout:{
      status:orderState[o.state]||o.state,
      title:`${o.planName} · ${money(o.amountVnd)}`,
      discount:o.discountVnd>0?`Giá gốc ${money(o.listPriceVnd)} · Ưu đãi ${o.discountCode}: −${money(o.discountVnd)}`:'',
      gatewayNotice:query.get('gateway')==='vnpay'
        ?(Object.hasOwn(notices,gatewayResult)?notices[gatewayResult]:'Giao dịch VNPay chưa hoàn tất. Bạn có thể thử lại hoặc quét mã VietQR.')
        :'',
      bank,vnPay,actions,
      note:pending?`Hạn thanh toán: ${businessDate(o.expiresUtc)}`:o.state==='Paid'
        ?`Quyền sử dụng từ ${businessDate(o.startsUtc)} đến ${businessDate(o.endsUtc)}.`
        :'Đơn không còn nhận thanh toán tự động. Nếu đã chuyển tiền, hãy liên hệ quản trị viên kèm mã đơn.'
    }
  });
  if(activePage!=='pricing')showPage('pricing');
  scheduleCheckout();
}
async function loadMyOrders(){
  const owner=accountState?.user?.id;
  if(!owner)return;
  const orders=await api('/api/billing/orders');
  if(accountState?.user?.id!==owner)return;
  window.BrandTrackerAccountUi.publish({orders:orders.map(o=>({
    code:o.code,title:o.planName,amount:money(o.amountVnd),
    status:orderState[o.state]||o.state,created:businessDate(o.createdUtc),
    action:{title:'Xem đơn',run:()=>perform(async()=>renderCheckout(await api('/api/billing/orders/'+o.id)))}
  }))});
}
function adminPanel(name){if(window.BrandTrackerAdmin?.navigate(name))return;document.querySelectorAll('[data-admin-panel]').forEach(n=>n.hidden=n.dataset.adminPanel!==name);document.querySelectorAll('[data-admin-tab]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.adminTab===name)));}
async function loadAdminBillingGateways(){
  const f=$('billing-gateways-form');if(!f)return;
  const g=await api('/api/admin/billing-gateways').catch(()=>null);
  if(!g||Array.isArray(g)||typeof g.checkoutEnabled!=='boolean')return;
  f.elements.checkoutEnabled.checked=Boolean(g.checkoutEnabled);
  f.elements.bankName.value=g.bankName||'';
  f.elements.bankAccount.value=g.bankAccount||'';
  f.elements.bankAccountName.value=g.bankAccountName||'';
  f.elements.sePayWebhookKey.value='';
  f.elements.sePayWebhookKey.placeholder=g.hasSePayWebhookKey?`Đang lưu khóa (${g.sePayKeyHint||'••••'}) · Nhập để thay`:'Nhập Webhook Key ≥ 32 ký tự';
  f.elements.vnPayEnabled.checked=Boolean(g.vnPayEnabled);
  f.elements.vnPayTmnCode.value=g.vnPayTmnCode||'';
  f.elements.vnPayHashSecret.value='';
  f.elements.vnPayHashSecret.placeholder=g.hasVnPayHashSecret?`Đang lưu khóa (${g.vnPaySecretHint||'••••'}) · Nhập để thay`:'Nhập HashSecret ≥ 16 ký tự';
  f.elements.vnPayPaymentUrl.value=g.vnPayPaymentUrl||'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
  f.elements.vnPayReturnUrl.value=g.vnPayReturnUrl||'';
  const sum=$('billing-gateways-summary');
  if(sum)sum.textContent=`Phiên bản #${g.revision||0} · VietQR SePay: ${g.sePayReady?'Sẵn sàng':'Chưa đủ khóa/STK'} · VNPay: ${g.vnPayReady?'Sẵn sàng':'Chưa kích hoạt'} · ${g.publishedPlansCount||0} gói đang mở bán.`;
}
async function loadAdmin(){
  if(accountState?.user?.role!=='Admin')return;
  const d=await api('/api/admin/overview'),root=$('business-kpis');
  if(!d||Array.isArray(d)||typeof d!=='object')return;
  root.replaceChildren();
  const kpiDefs=[
    ['Khách hàng',d.customers,'ki-users','bg-primary/10 text-primary'],
    ['Gói đang hiệu lực',d.activeSubscriptions,'ki-verify','bg-green-500/10 text-green-600'],
    ['Tiền đơn đã nhận',money(d.collectedVnd),'ki-wallet','bg-primary/10 text-primary'],
    ['Đơn chờ thanh toán',d.pendingOrders,'ki-time','bg-yellow-500/15 text-yellow-700'],
    ['Thu trong tháng UTC',money(d.collectedThisMonthVnd),'ki-chart-line-up-2','bg-green-500/10 text-green-600'],
    ['Giao dịch cần đối soát',d.paymentsToReview,'ki-shield-search','bg-yellow-500/15 text-yellow-700'],
    ['Lượt tìm trong tháng UTC',d.searchesThisMonth,'ki-magnifier','bg-violet-500/10 text-violet-600'],
    ['Crawl đang chạy / chờ',d.crawlBacklog,'ki-cloud-download','bg-primary/10 text-primary']
  ];
  for(const [label,value,kiCls,chipCls] of kpiDefs){
    const card=el('article',null,'kt-card p-4 flex flex-col justify-between gap-3');
    const head=el('div',null,'flex items-center justify-between gap-2');
    const lbl=el('span',label,'text-xs font-semibold text-secondary-foreground');
    const iconBox=el('div',null,`inline-flex items-center justify-center size-9 rounded-lg shrink-0 ${chipCls}`);
    iconBox.setAttribute('aria-hidden','true');
    iconBox.append(el('i',null,`ki-filled ${kiCls} text-base`));
    head.append(lbl,iconBox);
    const val=el('strong',String(value),'text-xl font-bold text-mono tabular-nums');
    card.append(head,val);
    root.append(card);
  }

  const hlTotal=$('bt-v95-highlight-total');
  if(hlTotal)hlTotal.textContent=money(d.collectedVnd||0);
  const hlMonth=$('bt-v95-highlight-month');
  if(hlMonth)hlMonth.textContent=`Tháng UTC: ${money(d.collectedThisMonthVnd||0)}`;
  const hlRows=$('bt-v95-highlight-rows');
  if(hlRows){
    hlRows.replaceChildren();
    for(const [icon,title,val] of [
      ['ki-users','Khách hàng & Gói hiệu lực',`${d.activeSubscriptions||0}/${d.customers||0} tài khoản`],
      ['ki-magnifier','Nghiên cứu tháng UTC',`${d.searchesThisMonth||0} lượt`],
      ['ki-shield-search','Đối soát & Hàng đợi Crawl',`${d.paymentsToReview||0} đối soát · ${d.crawlBacklog||0} crawl`]
    ]){
      const tile=el('div',null,'border border-dashed border-input rounded-lg p-3 bg-muted/30 flex items-center gap-2.5');
      const ic=el('span',null,'inline-flex items-center justify-center size-8 rounded-md bg-background border border-border text-primary shrink-0');
      ic.setAttribute('aria-hidden','true');
      ic.append(el('i',null,`ki-filled ${icon} text-sm`));
      const meta=el('div',null,'min-w-0 grid gap-0.5');
      meta.append(el('span',title,'text-xs text-secondary-foreground truncate'),el('strong',val,'text-sm font-bold text-mono tabular-nums'));
      tile.append(ic,meta);
      hlRows.append(tile);
    }
  }

  const pillsHost=$('bt-v95-readiness-pills');
  if(pillsHost){
    pillsHost.replaceChildren();
    const sepayOk=Boolean(d.sepayConfigured??d.paymentConfigured);
    for(const [txt,ok] of [
      [`SePay: ${sepayOk?'Sẵn sàng':'Chưa cấu hình'}`,sepayOk],
      [`VNPay: ${d.vnpayConfigured?'Sẵn sàng':'Chưa cấu hình'}`,Boolean(d.vnpayConfigured)],
      [`Checkout: ${d.checkoutEnabled?'Đang mở':'Đang đóng'}`,Boolean(d.checkoutEnabled)],
      [`Đăng ký: ${d.registrationEnabled?'Đang mở':'Tạm đóng'}`,Boolean(d.registrationEnabled)]
    ]){
      const p=el('span',txt,`kt-badge kt-badge-xs kt-badge-outline ${ok?'kt-badge-success':'kt-badge-warning'}`);
      pillsHost.append(p);
    }
  }
  $('admin-readiness').textContent=`SePay: ${d.sepayConfigured??d.paymentConfigured?'đã cấu hình':'chưa cấu hình'} · VNPay: ${d.vnpayConfigured?'đã cấu hình':'chưa cấu hình'} · Checkout: ${d.checkoutEnabled?'đã bật':'chưa mở bán'} · Đăng ký: ${d.registrationEnabled?'đang mở':'đang đóng'}.`;
  await Promise.all([loadAdminUsers(),loadAdminPlans(),loadAdminOrders(),loadPayments(),loadAudit(),loadDiscounts(),loadAdminBillingGateways()]);
}
function clearAdminRecordTable(root){window.BrandTrackerAdminUi?.clearTable(root);root.replaceChildren();}
function v95Badge(text,tone){
  const map={success:'kt-badge-success',warning:'kt-badge-warning',primary:'kt-badge-primary',danger:'kt-badge-destructive',neutral:'kt-badge-secondary'};
  const node=el('span',text,`kt-badge kt-badge-sm kt-badge-outline ${map[tone]||'kt-badge-secondary'}`);
  node.dataset.slot='badge';
  return node;
}
function v95Detail(card,label){
  const node=el('details',null,'group');
  const sum=el('summary',label,'kt-btn kt-btn-xs kt-btn-outline cursor-pointer list-none inline-flex items-center gap-1.5');
  card.className='mt-2.5 p-3 rounded-lg border border-dashed border-input bg-muted/30 grid gap-2.5 min-w-[240px]';
  node.append(sum,card);
  return node;
}
function showAdminRecordTable(root,kind,items){
  if(!window.BrandTrackerAdminUi)return;
  const cards=[...root.querySelectorAll(':scope>.business-row')];
  const labels={
    users:['Khách hàng',['Khách hàng','Vai trò','Trạng thái','Quản lý']],
    orders:['Đơn hàng',['Đơn hàng','Khách hàng','Giá trị','Trạng thái','Chi tiết']],
    payments:['Giao dịch thanh toán',['Giao dịch','Số tiền','Trạng thái','Đối soát']],
    audit:['Nhật ký quản trị',['Thời gian','Hành động','Nội dung','Người thực hiện','Đối tượng']]
  };
  const rows=items.map((item,index)=>{
    const card=cards[index];let cells;
    if(kind==='users'){
      const cellWrap=el('div',null,'flex items-center gap-3 min-w-[190px]');
      const mono=el('span',((String(item.name||item.email||'U').trim()[0])||'U').toLocaleUpperCase('vi-VN'),'bt-v95-user-monogram inline-flex items-center justify-center size-9 rounded-full bg-primary/10 text-primary border border-primary/20 font-bold text-xs shrink-0');
      mono.setAttribute('aria-hidden','true');
      const h3=card.querySelector('h3');if(h3)h3.className='text-sm font-semibold text-mono';
      const p=card.querySelector('p');if(p)p.className='text-xs text-muted-foreground';
      const identity=el('div',null,'grid gap-0.5 min-w-0');identity.append(h3,p);
      cellWrap.append(mono,identity);
      card.querySelector('small')?.remove();
      const rolePill=v95Badge(item.role==='Admin'?'Quản trị viên':'Khách hàng',item.role==='Admin'?'primary':'neutral');
      cells=[
        cellWrap,
        rolePill,
        v95Badge(item.disabled?'Đã khóa':'Đang hoạt động',item.disabled?'warning':'success'),
        card.children.length?v95Detail(card,'Quản lý tài khoản'):el('span','Tài khoản của bạn','text-xs text-muted-foreground')
      ];
    }else if(kind==='orders'){
      const identity=card.querySelector('h3');identity.remove();identity.className='text-sm font-semibold text-mono';
      card.querySelector('p')?.remove();card.querySelector('p')?.remove();
      const customer=el('div',null,'grid gap-0.5');
      customer.append(el('strong',item.customerName,'text-sm font-semibold text-mono'),el('small',item.customerEmail,'text-xs text-muted-foreground'));
      const amt=el('span',money(item.amountVnd),'font-semibold text-sm text-mono tabular-nums');
      cells=[
        identity,
        customer,
        amt,
        v95Badge(orderState[item.state]||item.state,item.state==='Paid'?'success':item.state==='Pending'?'warning':'neutral'),
        v95Detail(card,'Chi tiết & xử lý')
      ];
    }else if(kind==='payments'){
      card.querySelector('h3')?.remove();card.querySelector('p')?.remove();
      const txId=el('span','SePay '+item.id,'font-mono font-semibold text-xs text-mono');
      const amt=el('span',money(item.amountVnd),'font-semibold text-sm text-mono tabular-nums');
      cells=[
        txId,
        amt,
        v95Badge(orderState[item.state]||item.state,item.state==='Review'?'warning':item.state==='Applied'?'success':'neutral'),
        v95Detail(card,'Xem dữ liệu & đối soát')
      ];
    }else{
      cells=[
        el('span',businessDate(item.createdUtc),'text-xs text-secondary-foreground tabular-nums'),
        v95Badge(item.action,'primary'),
        item.note||item.target,
        el('span',item.actorId||'Hệ thống','text-xs font-medium text-mono'),
        el('span',item.target||'—','font-mono text-xs text-muted-foreground')
      ];
    }
    return {id:String(item.id||index),cells};
  });
  const [caption,columns]=labels[kind];
  window.BrandTrackerAdminUi.renderTable(root,{caption,columns,rows,emptyText:'Không có dữ liệu phù hợp với bộ lọc.'});
}
async function loadAdminUsers(){
  const q=$('admin-user-search').elements.q.value;
  const d=await api('/api/admin/users?'+new URLSearchParams({q,page:adminUsersPage})),items=Array.isArray(d?.items)?d.items:(Array.isArray(d)?d:[]),total=d?.total??items.length,root=$('admin-users');
  clearAdminRecordTable(root);
  for(const u of items){
    const row=el('article',null,'business-row');
    row.append(el('h3',u.name),el('p',u.email),el('small',`${u.role==='Admin'?'Quản trị viên':'Khách hàng'} · ${u.disabled?'Đã khóa':'Đang hoạt động'} · ${u.id}`));
    if(u.id!==accountState.user.id){
      const actions=el('div',null,'flex flex-wrap items-center gap-2');
      actions.append(businessButton(u.disabled?'Mở khóa':'Khóa tài khoản',async()=>{await api('/api/admin/users/'+u.id,'POST',{role:u.role,disabled:!u.disabled});await loadAdminUsers();}));
      const role=el('select',null,'kt-select kt-select-sm w-40');
      role.setAttribute('aria-label','Vai trò của '+u.email);
      for(const [value,label]of [['Member','Khách hàng'],['Admin','Quản trị viên']]){const option=el('option',label);option.value=value;role.append(option);}
      role.value=u.role;
      actions.append(role,businessButton('Lưu quyền',async()=>{await api('/api/admin/users/'+u.id,'POST',{role:role.value,disabled:u.disabled});await loadAdminUsers();},'kt-btn kt-btn-sm kt-btn-primary'));
      if(u.role==='Member'){
        actions.append(businessButton('Tạo mã khôi phục',async()=>{
          const result=await api('/api/admin/users/'+u.id+'/reset','POST',{});
          const code=el('div',null,'business-secret mt-2 p-2.5 rounded-lg border border-primary/30 bg-primary/5 grid gap-1');
          code.append(el('p','Chỉ gửi riêng cho chủ tài khoản sau khi xác minh. Mã hết hạn sau 30 phút:','text-xs text-secondary-foreground'),el('code',result.token,'font-mono text-xs font-bold text-primary'));
          row.append(code);
        }));
      }
      row.append(actions);
    }
    root.append(row);
  }
  showAdminRecordTable(root,'users',items);
  $('users-page').textContent=`Trang ${adminUsersPage} · ${total} tài khoản`;
  $('users-prev').disabled=adminUsersPage<=1;
  $('users-next').disabled=adminUsersPage*50>=total;
}
function syncPlanTierFields(){
  const f=$('plan-form');if(!f)return;
  const tierSel=f.elements.planTier;
  const bizWrap=$('plan-business-fields');
  if(bizWrap&&tierSel)bizWrap.hidden=tierSel.value!=='Business';
}
function editPlan(p){
  const f=$('plan-form');
  for(const k of ['id','name','description','priceVnd','durationDays','searchLimit'])f.elements[k].value=p[k];
  const isBiz=p.planTier==='Business'||(p.includedSeats||1)>1;
  if(f.elements.planTier)f.elements.planTier.value=isBiz?'Business':'Personal';
  if(f.elements.includedSeats)f.elements.includedSeats.value=p.includedSeats||(isBiz?5:1);
  if(f.elements.maxSeats)f.elements.maxSeats.value=p.maxSeats||(isBiz?50:1);
  if(f.elements.extraSeatPriceVnd)f.elements.extraSeatPriceVnd.value=p.extraSeatPriceVnd??(isBiz?99000:0);
  f.elements.published.checked=p.published;
  syncPlanTierFields();
  $('plan-form-title').textContent='Chỉnh sửa '+p.name;
}
async function loadAdminPlans(){
  const raw=await api('/api/admin/plans'),plans=Array.isArray(raw)?raw:(raw?.items||[]),root=$('admin-plans');
  root.replaceChildren();
  for(const p of plans){
    const isBiz=p.planTier==='Business'||(p.includedSeats||1)>1;
    const card=el('article',null,'kt-card justify-between bg-muted/20');
    const head=el('div',null,'kt-card-header py-3 flex-wrap gap-2');
    const left=el('div',null,'flex items-center gap-2 min-w-0');
    const ic=el('span',null,'inline-flex items-center justify-center size-8 rounded-lg bg-primary/10 text-primary shrink-0');
    ic.setAttribute('aria-hidden','true');
    ic.append(el('i',null,`ki-filled ${isBiz?'ki-users':'ki-tag'} text-sm`));
    left.append(ic,el('h3',p.name,'text-sm font-bold text-mono truncate'));
    const pill=v95Badge(p.published?'Đang mở bán':'Bản nháp',p.published?'success':'warning');
    head.append(left,pill);

    const body=el('div',null,'kt-card-content grid gap-3 py-4');
    const priceRow=el('div',null,'flex items-baseline gap-1.5');
    priceRow.append(el('strong',money(p.priceVnd),'text-xl font-bold text-mono tabular-nums'),el('span',`/ ${p.durationDays} ngày`,'text-xs text-muted-foreground'));
    const desc=el('p',p.description||'','text-xs text-secondary-foreground line-clamp-2');
    const stats=el('div',null,'grid grid-cols-2 gap-2');
    const s1=el('div',null,'border border-dashed border-input rounded-md px-2.5 py-1.5 bg-background');
    s1.append(el('div',`${p.searchLimit} lượt`,'text-xs font-bold text-mono tabular-nums'),el('div','Hạn mức / kỳ','text-2xs text-muted-foreground'));
    const s2=el('div',null,'border border-dashed border-input rounded-md px-2.5 py-1.5 bg-background');
    s2.append(el('div',isBiz?`${p.includedSeats||5}–${p.maxSeats||50} ghế`:'1 tài khoản','text-xs font-bold text-mono tabular-nums'),el('div',isBiz?(p.extraSeatPriceVnd>0?`+${money(p.extraSeatPriceVnd)}/ghế`:'Business Team'):'Gói cá nhân','text-2xs text-muted-foreground'));
    stats.append(s1,s2);
    body.append(priceRow,desc,stats);

    const foot=el('div',null,'kt-card-footer py-2.5 justify-end');
    foot.append(businessButton('Chỉnh sửa',()=>editPlan(p),'kt-btn kt-btn-sm kt-btn-outline w-full'));
    card.append(head,body,foot);
    root.append(card);
  }
  if(!plans.length){
    const empty=el('div',null,'md:col-span-2 xl:col-span-3 rounded-xl border border-dashed border-input p-6 text-center text-sm text-secondary-foreground');
    empty.textContent='Chưa có gói bán. Tạo gói nháp bên dưới trước khi mở bán.';
    root.append(empty);
  }
}
function billingParams(formId,page){const data=fields($(formId)),params=new URLSearchParams({page});for(const k of ['q','state','from','to'])if(data[k])params.set(k,data[k]);return params;}
async function loadAdminOrders(){
  const d=await api('/api/admin/orders?'+billingParams('orders-filter',adminOrdersPage)),items=Array.isArray(d?.items)?d.items:(Array.isArray(d)?d:[]),total=d?.total??items.length,root=$('admin-orders');
  clearAdminRecordTable(root);
  for(const o of items){
    const row=el('article',null,'business-row');
    row.append(el('h3',o.code+' · '+o.planName),el('p',`${money(o.amountVnd)} · ${orderState[o.state]||o.state}`),el('p',`${o.customerName} · ${o.customerEmail}`),el('small',`Tạo lúc ${businessDate(o.createdUtc)}`,'text-xs text-muted-foreground block'));
    if(o.paidUtc)row.append(el('p',`Hiệu lực: ${businessDate(o.startsUtc)} → ${businessDate(o.endsUtc)}`,'text-xs font-medium text-foreground'));
    if(o.state==='Paid'){
      const note=el('textarea',null,'kt-textarea p-2 text-xs');
      note.placeholder='Lý do thu hồi quyền sử dụng';
      note.setAttribute('aria-label','Lý do thu hồi '+o.code);
      note.maxLength=1000;
      row.append(note,businessButton('Thu hồi quyền (không hoàn tiền)',async()=>{await api('/api/admin/orders/'+o.id+'/revoke','POST',{note:note.value});await loadAdmin();},'kt-btn kt-btn-sm kt-btn-destructive'));
    }
    if(o.resolutionNote)row.append(el('p',o.resolutionNote,'text-xs text-secondary-foreground'));
    root.append(row);
  }
  showAdminRecordTable(root,'orders',items);
  if(!items.length&&!window.BrandTrackerAdminUi)root.append(el('p','Không có đơn phù hợp với bộ lọc.','text-xs text-secondary-foreground'));
  $('orders-filter-summary').textContent=`${total} đơn · Đã xác nhận: ${money(d?.confirmedGrossVnd||0)}`;
  $('admin-orders-page').textContent=`Trang ${adminOrdersPage} · ${total} đơn`;
  $('admin-orders-prev').disabled=adminOrdersPage<=1;
  $('admin-orders-next').disabled=adminOrdersPage*50>=total;
}
async function loadPayments(){
  const data=await api('/api/admin/payments?'+billingParams('payments-filter',adminPaymentsPage)),items=Array.isArray(data?.items)?data.items:(Array.isArray(data)?data:[]),total=data?.total??items.length,root=$('admin-payments');
  clearAdminRecordTable(root);
  for(const p of items){
    const row=el('article',null,'business-row');
    row.append(el('h3',`SePay ${p.id} · ${money(p.amountVnd)}`),el('p',orderState[p.state]||p.state),el('small',`${p.reference||'Không có mã tham chiếu'} · nhận lúc ${businessDate(p.receivedUtc)}`,'text-xs text-muted-foreground block'));
    if(p.reason)row.append(el('p',`${p.state==='Review'?'Lý do cần đối soát':'Lý do cần đối soát ban đầu'}: ${paymentReason[p.reason]||p.reason}`,'text-xs font-medium text-yellow-800 dark:text-yellow-300'));
    row.append(el('p',p.orderCode?`${p.orderCode} · ${p.customerName} · ${p.customerEmail}`:'Chưa gắn với đơn hàng','text-xs text-foreground'),el('p',p.receiverVerified?`Đã xác minh tài khoản nhận, đuôi ${p.accountSuffix}`:'Chưa có xác minh tài khoản nhận','text-xs text-secondary-foreground'));
    if(p.transferContent)row.append(el('blockquote',p.transferContent,'border-l-2 border-primary pl-2.5 py-1 text-xs font-mono text-mono bg-background rounded-r'));
    if(p.resolvedUtc)row.append(el('p',`Xử lý lúc ${businessDate(p.resolvedUtc)} · ${p.resolvedByName||'Hệ thống'}`,'text-xs text-muted-foreground'));
    if(p.resolutionNote)row.append(el('p',p.resolutionNote,'text-xs text-secondary-foreground'));
    if(p.state==='Review')renderPaymentActions(row,p);
    root.append(row);
  }
  showAdminRecordTable(root,'payments',items);
  if(!items.length&&!window.BrandTrackerAdminUi)root.append(el('p','Không có giao dịch phù hợp với bộ lọc.','text-xs text-secondary-foreground'));
  $('payments-page').textContent=`Trang ${adminPaymentsPage} · ${total} giao dịch`;
  $('payments-prev').disabled=adminPaymentsPage<=1;
  $('payments-next').disabled=adminPaymentsPage*50>=total;
}
function renderPaymentActions(row,p){
  const note=el('textarea',null,'kt-textarea p-2 text-xs');
  note.placeholder='Căn cứ xác minh khách hàng hoặc kết quả xử lý bên ngoài (10–800 ký tự)';
  note.setAttribute('aria-label','Ghi chú đối soát '+p.id);
  note.maxLength=800;
  row.append(note);
  const preview=el('div',null,'kt-card p-3 bg-background grid gap-1.5');
  preview.hidden=true;
  if(p.receiverVerified&&p.transferType==='in'){
    const label=el('label','Mã đơn cần khớp','grid gap-1 text-xs font-semibold text-mono'),code=el('input',null,'kt-input kt-input-sm font-mono uppercase');
    code.value=p.orderCode||'';code.maxLength=12;code.setAttribute('aria-label','Mã đơn đối soát '+p.id);label.append(code);row.append(label);
    code.oninput=()=>{preview.hidden=true;preview.replaceChildren();};
    row.append(businessButton('Xem trước quyền sẽ cấp',async()=>{
      preview.hidden=true;preview.replaceChildren();const codeValue=code.value.trim().toUpperCase();
      const d=await api('/api/admin/payments/'+p.id+'/preview?'+new URLSearchParams({orderCode:codeValue}));
      preview.append(
        el('h3','Kiểm tra trước khi cấp quyền','text-xs font-bold text-mono'),
        el('p',`${d.customer.name} · ${d.customer.email}`,'text-xs text-foreground'),
        el('p',`${d.orderCode} · ${d.planName} · ${money(d.amountVnd)} · ${d.searchLimit} lượt`,'text-xs font-semibold text-primary'),
        el('p',`${businessDate(d.expectedStartsUtc)} → ${businessDate(d.expectedEndsUtc)}`,'text-xs text-secondary-foreground tabular-nums'),
        el('p','Chỉ xác nhận sau khi đã đối chiếu chủ đơn với người chuyển tiền.','text-xs text-muted-foreground')
      );
      preview.append(businessButton('Xác nhận khớp tiền và cấp quyền',async()=>{await api('/api/admin/payments/'+p.id+'/apply','POST',{orderCode:d.orderCode,note:note.value});await loadAdmin();$('message').textContent='Đã đối soát và cấp quyền. Nhật ký đã lưu.';},'kt-btn kt-btn-sm kt-btn-primary'));
      preview.hidden=false;
    },'kt-btn kt-btn-sm kt-btn-outline'));
  }
  row.append(preview,businessButton('Ghi nhận đã xử lý bên ngoài (không cấp quyền)',async()=>{await api('/api/admin/payments/'+p.id+'/review','POST',{note:note.value});await loadAdmin();}));
}
async function loadAudit(){
  const raw=await api('/api/admin/audit?page='+adminAuditPage),rows=Array.isArray(raw)?raw:(raw?.items||[]),root=$('admin-audit');
  clearAdminRecordTable(root);
  for(const a of rows){
    const row=el('article',null,'business-row');
    row.append(el('strong',a.action),el('p',a.note||a.target),el('small',`${businessDate(a.createdUtc)} · ${a.actorId||'Hệ thống'} · ${a.target}`));
    root.append(row);
  }
  showAdminRecordTable(root,'audit',rows);
  $('audit-page').textContent='Trang '+adminAuditPage;
  $('audit-prev').disabled=adminAuditPage<=1;
  $('audit-next').disabled=rows.length<50;
}
async function transitionSessionState(targetRoute){
  csrfToken=null;checkoutOrder=null;clearTimeout(checkoutTimer);
  await refreshAccount();await loadPlans();
  if(accountState.user){
    await Promise.all([status(),search(),loadResearch(),loadMyOrders()]);
    if(accountState.user.role==='Admin')await Promise.all([refreshRuns(),loadSchedules(),loadAdmin()]);
  }else{
    $('status').textContent='Đăng nhập để khám phá thư viện nghiên cứu';
    $('results')?.replaceChildren();$('home-recent')?.replaceChildren();
  }
  window.dispatchEvent(new CustomEvent('brandtracker:session-changed',{detail:accountState}));
  showPage(targetRoute||(accountState.user?'dashboard':'landing'));
}
async function startBusiness(){
  const entryPathname=location.pathname,entryHash=location.hash;
  const hasExplicitEntry=(entryPathname&&entryPathname!=='/'&&entryPathname!=='/index.html')||(entryHash&&!entryHash.startsWith('#comment-')&&entryHash!=='#main');
  const entryResolved=hasExplicitEntry?BrandTrackerRoutes.resolveLocation({pathname:entryPathname,hash:entryHash}):null;
  const fragment=await fetch('/business-fragment.html?v=20261128-v95-full2',{cache:'no-cache'});
  if(!fragment.ok)throw Error('Chưa tải được giao diện quản trị.');
  const wrapper=el('div');wrapper.innerHTML=await fragment.text();$('main').append(wrapper.querySelector('[data-page="admin"]'));
  $('bt-overview-open-cms')?.addEventListener('click',()=>{window.__btAdminConfigKind='site-identity';adminPanel('system-config');});
  $('bt-overview-open-gateways')?.addEventListener('click',()=>{adminPanel('plans');setTimeout(()=>document.getElementById('admin-billing-gateways-panel')?.scrollIntoView({behavior:'smooth',block:'start'}),80);});
  if($('billing-gateways-form'))bindForm('billing-gateways-form',async(data,form)=>{
    await api('/api/admin/billing-gateways','PUT',{
      checkoutEnabled:form.elements.checkoutEnabled.checked,
      bankName:data.bankName||'',
      bankAccount:data.bankAccount||'',
      bankAccountName:data.bankAccountName||'',
      sePayWebhookKey:data.sePayWebhookKey||null,
      clearSePayWebhookKey:false,
      vnPayEnabled:form.elements.vnPayEnabled.checked,
      vnPayTmnCode:data.vnPayTmnCode||'',
      vnPayHashSecret:data.vnPayHashSecret||null,
      clearVnPayHashSecret:false,
      vnPayPaymentUrl:data.vnPayPaymentUrl||'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
      vnPayReturnUrl:data.vnPayReturnUrl||''
    });
    await loadAdmin();
    await loadPlans();
    $('message').textContent='Đã lưu cấu hình cổng thanh toán VietQR / VNPay.';
  });
  bindForm('login-form',async(data,form)=>{await api('/api/account/login','POST',data);form.reset();await transitionSessionState('dashboard');});
  bindForm('register-form',async(data,form)=>{await api('/api/account/register','POST',data);form.reset();await transitionSessionState('dashboard');});
  bindForm('password-form',async(data,form)=>{await api('/api/account/password','POST',data);form.reset();$('message').textContent='Đã đổi mật khẩu. Vui lòng đăng nhập lại bằng mật khẩu mới.';await transitionSessionState('account');});
  bindForm('reset-form',async(data,form)=>{await api('/api/account/reset','POST',data);form.reset();$('message').textContent='Đã đổi mật khẩu. Bạn có thể đăng nhập.';});
  $('orders-refresh').onclick=()=>perform(async()=>{await refreshAccount();await loadMyOrders();});$('admin-refresh').onclick=()=>perform(loadAdmin);
  document.querySelectorAll('[data-admin-tab]').forEach(b=>b.onclick=()=>adminPanel(b.dataset.adminTab));adminPanel('customers');
  bindForm('admin-user-search',async()=>{adminUsersPage=1;await loadAdminUsers();});
  bindForm('orders-filter',async()=>{adminOrdersPage=1;await loadAdminOrders();});
  bindForm('payments-filter',async()=>{adminPaymentsPage=1;await loadPayments();});
  $('payments-prev').onclick=()=>perform(async()=>{adminPaymentsPage--;await loadPayments();});
  $('payments-next').onclick=()=>perform(async()=>{adminPaymentsPage++;await loadPayments();});
  for(const [id,work]of [['users-prev',()=>{adminUsersPage--;return loadAdminUsers();}],['users-next',()=>{adminUsersPage++;return loadAdminUsers();}],['admin-orders-prev',()=>{adminOrdersPage--;return loadAdminOrders();}],['admin-orders-next',()=>{adminOrdersPage++;return loadAdminOrders();}],['audit-prev',()=>{adminAuditPage--;return loadAudit();}],['audit-next',()=>{adminAuditPage++;return loadAudit();}]])$(id).onclick=()=>perform(work);
  $('plan-tier-select')?.addEventListener('change',()=>{
    const f=$('plan-form');
    if(f?.elements.planTier?.value==='Business'&&Number(f.elements.includedSeats.value)<=1){
      f.elements.includedSeats.value='5';
      f.elements.maxSeats.value='50';
      if(!Number(f.elements.extraSeatPriceVnd.value))f.elements.extraSeatPriceVnd.value='99000';
    }
    syncPlanTierFields();
  });
  const installBizBtn=$('install-business-template');
  if(installBizBtn)installBizBtn.onclick=()=>perform(async()=>{
    await api('/api/admin/plans/install-business-template','POST',{});
    await loadAdminPlans();await loadPlans();
    $('message').textContent='Đã thêm mẫu gói Business Team (5 ghế) ở dạng nháp. Bạn có thể tùy chỉnh thông số ghế và mở bán.';
  });
  bindForm('plan-form',async(data,form)=>{
    const isBiz=data.planTier==='Business';
    const input={
      name:data.name,description:data.description,priceVnd:Number(data.priceVnd),durationDays:Number(data.durationDays),searchLimit:Number(data.searchLimit),
      published:form.elements.published.checked,
      planTier:isBiz?'Business':'Personal',
      includedSeats:isBiz?Number(data.includedSeats||5):1,
      maxSeats:isBiz?Number(data.maxSeats||50):1,
      extraSeatPriceVnd:isBiz?Number(data.extraSeatPriceVnd||0):0
    };
    await api('/api/admin/plans'+(data.id?'/'+data.id:''),data.id?'PUT':'POST',input);
    form.reset();form.elements.id.value='';syncPlanTierFields();$('plan-form-title').textContent='Tạo gói mới';await loadAdminPlans();await loadPlans();
  });
  $('plan-new').onclick=()=>{$('plan-form').reset();$('plan-form').elements.id.value='';syncPlanTierFields();$('plan-form-title').textContent='Tạo gói mới';};
  setupCommercial();
  const me=await fetch('/api/account/me');if(me.status===503){accountState={enabled:false,user:null};window.businessSession=accountState;await status();await search();await refreshRuns();await loadResearch();await loadSchedules();if(window.businessSession!==accountState)return;const latest503=(location.pathname!==entryPathname||location.hash!==entryHash)?BrandTrackerRoutes.resolveLocation({pathname:location.pathname,hash:location.hash}):entryResolved;const target=latest503?(latest503.path||latest503.route):'explore';if(latest503?.threadId){if(currentThreadId!==latest503.threadId)await openThread(latest503.threadId);}else if(!(document.body.dataset.studioPage==='thread'&&currentThreadId))showPage(target,false);return;}
  await refreshAccount();await loadPlans();
  if(accountState.user){await status();await search();await loadResearch();await loadMyOrders();if(accountState.user.role==='Admin'){await refreshRuns();await loadSchedules();await loadAdmin();}}
  else $('status').textContent='Đăng nhập để khám phá thư viện nghiên cứu';
  businessReady=true;
  window.BrandTrackerReactive?.syncRealtimeStream();
  const activeEntry=(location.pathname!==entryPathname||location.hash!==entryHash)?BrandTrackerRoutes.resolveLocation({pathname:location.pathname,hash:location.hash}):entryResolved;
  let preferredHome='dashboard';
  if(accountState?.activeWorkspace&&!accountState.activeWorkspace.isOwner&&!(accountState.activeWorkspace.permissions||[]).includes('analysis.run'))preferredHome='crm';
  if(accountState?.user?.id){try{const savedHome=localStorage.getItem('brandtracker.pref.default-route.v1.'+accountState.user.id);if(['dashboard','brands','crm','explore','research','collect','conversations'].includes(savedHome))preferredHome=savedHome;}catch{}}
  const hasInviteParam=new URLSearchParams(location.search).has('invite');
  const requested=hasInviteParam?'account':activeEntry?activeEntry.route:(accountState.enabled?(accountState.user?preferredHome:'landing'):'explore');
  const resolvedTarget=hasInviteParam?'account':accountState.enabled&&accountState.user&&(requested==='landing'||activeEntry?.authView)?preferredHome:accountState.enabled&&!accountState.user&&!['pricing','account','landing'].includes(requested)?'account':requested.startsWith('admin')&&accountState.user?.role!=='Admin'?'account':(activeEntry?.path||requested);
  if(activeEntry?.threadId&&accountState.user){if(currentThreadId!==activeEntry.threadId)await openThread(activeEntry.threadId);}
  else if(activeEntry?.orderId&&accountState.user){showPage(resolvedTarget,false);try{renderCheckout(await api('/api/billing/orders/'+activeEntry.orderId));}catch{}}
  else if(!(document.body.dataset.studioPage==='thread'&&currentThreadId))showPage(resolvedTarget,false);
}
perform(startBusiness);
