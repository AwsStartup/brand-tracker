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
function businessButton(label,work,cls='secondary'){const b=el('button',label,cls);b.type='button';b.onclick=()=>perform(async()=>{b.disabled=true;try{await work();}finally{b.disabled=false;}});return b;}
function bindForm(id,work){$(id).onsubmit=e=>{e.preventDefault();const form=e.currentTarget,submit=form.querySelector('button');perform(async()=>{submit.disabled=true;try{await work(fields(form),form);}finally{submit.disabled=false;}});};}
async function refreshAccount(){
  accountState=await api('/api/account/me');const u=accountState.user,admin=u?.role==='Admin';
  window.businessSession=accountState;
  $('account-nav').textContent=u?u.name:'Đăng nhập';$('admin-nav').hidden=!admin;
  $('account-anonymous').hidden=!!u;$('account-signed-in').hidden=!u;
  for(const node of document.querySelectorAll('[data-nav="sources"],[data-route="sources"],.analysis-controls'))node.hidden=accountState.enabled&&!admin;
  $('audience-form').closest('.panel').hidden=accountState.enabled&&!admin;
  document.querySelectorAll('[data-nav="audiences"]').forEach(node=>node.hidden=accountState.enabled&&!admin);
  if(u){const box=$('account-summary');box.replaceChildren();box.append(el('div',admin?'QUẢN TRỊ VIÊN':'TÀI KHOẢN NGHIÊN CỨU','eyebrow'),el('h2',u.name),el('p',u.email));
    const e=accountState.entitlement;box.append(el('p',admin?'Admin vận hành thư viện; không tính vào hạn mức khách hàng.':`${e.plan} · đã dùng ${e.used}/${e.limit} lượt · kỳ kết thúc ${businessDate(e.end)}`));
    const actions=el('div',null,'business-inline');actions.append(businessButton('Xem gói dịch vụ',()=>{showPage('pricing');}),businessButton('Đăng xuất',async()=>{await api('/api/account/logout','POST',{});await transitionSessionState('account');}));box.append(actions);
  }
  if(u&& !admin){subscriptionState=await api('/api/billing/subscription');renderSubscription(subscriptionState);}
  else {subscriptionState=null;$('subscription-summary').hidden=true;}
  return accountState;
}
function renderSubscription(s){
  const root=$('subscription-summary'),e=s.current;root.replaceChildren();root.hidden=false;
  root.append(el('div','GÓI & LƯỢT SỬ DỤNG','eyebrow'),el('h2',e.plan));
  const stats=el('div',null,'subscription-stats');
  for(const [value,label]of [[s.remaining,'lượt còn lại'],[e.used,'lượt đã dùng'],[e.limit,'lượt trong kỳ']]){const item=el('div');item.append(el('strong',String(value)),el('span',label));stats.append(item);}root.append(stats);
  const progress=el('progress');progress.max=Math.max(1,e.limit);progress.value=Math.min(e.used,e.limit);progress.setAttribute('aria-label',`Đã dùng ${e.used} trong ${e.limit} lượt`);root.append(progress);
  root.append(el('p',`${e.orderId?'Gói có hiệu lực đến':'Kỳ miễn phí kết thúc'} ${businessDate(e.end)}.`));
  if(!s.remaining)root.append(el('p','Bạn đã hết lượt trong kỳ này. Các kỳ mua trước chỉ mở lượt khi đến ngày bắt đầu; gia hạn không cộng lượt vào kỳ hiện tại.','business-notice'));
  else if(e.limit&&s.remaining/e.limit<=.2)root.append(el('p','Bạn còn tối đa 20% lượt trong kỳ. Hãy ưu tiên những câu hỏi cần nghiên cứu.','business-notice'));
  if(e.orderId&&new Date(e.end.endsWith('Z')?e.end:e.end+'Z').getTime()-Date.now()<3*86400000)root.append(el('p',s.upcomingCount?'Gói hiện tại sắp hết hạn. Kỳ đã mua sẽ bắt đầu theo lịch bên dưới.':'Gói sắp hết hạn. Sau đó tài khoản trở về phần miễn phí còn lại trong tháng.','hint'));
  if(s.upcomingCount){root.append(el('h3',`${s.upcomingCount} kỳ đã mua trước`),el('p','Mỗi kỳ có hạn mức riêng. Lượt chưa dùng của kỳ trước không chuyển sang kỳ sau.','hint'));
    for(const p of s.upcoming){const row=el('article',null,'business-row');row.append(el('strong',`${p.planName} · ${p.searchLimit} lượt`),el('p',`${businessDate(p.startsUtc)} → ${businessDate(p.endsUtc)}`),el('small',p.code));root.append(row);}
    if(s.upcomingCount>s.upcoming.length)root.append(el('p','Hiển thị 10 kỳ gần nhất. Xem thêm trong lịch sử đơn hàng.','hint'));
  }
  if(s.pendingOrder){const p=s.pendingOrder;root.append(el('p',`Đơn ${p.code} đang chờ chuyển khoản ${money(p.amountVnd)}. Hạn ${businessDate(p.expiresUtc)}.`, 'business-notice'),businessButton('Tiếp tục thanh toán',async()=>renderCheckout(await api('/api/billing/orders/'+p.id))));}
  root.append(businessButton('Cập nhật lượt sử dụng',refreshAccount));
}
async function loadPlans(){
  const result=await api('/api/billing/plans'),root=$('plan-cards');root.replaceChildren();
  $('pricing-note').textContent=result.checkoutEnabled?(result.vnpayEnabled&&result.sepayEnabled?'Thanh toán tự động qua mã VietQR (SePay) hoặc cổng thanh toán trực tuyến VNPay.':result.vnpayEnabled?'Thanh toán trực tuyến tự động qua cổng VNPay Sandbox.':'Thanh toán chuyển khoản VietQR được SePay xác nhận tự động.'):'Đang chuẩn bị mở bán. Bạn có thể đăng ký và dùng hạn mức miễn phí.';
  const free=el('article',null,'plan-card');free.append(el('span','KHÁM PHÁ GIÁ TRỊ','plan-pill'),el('h2','Free'),el('div','Miễn phí','plan-price'),el('p','Thử một câu hỏi cụ thể và kiểm tra bằng chứng trước khi chọn gói.'),el('strong',`${result.freeSearchLimit} lượt nghiên cứu / tháng UTC`),businessButton(accountState?.user?'Bắt đầu nghiên cứu':'Tạo tài khoản miễn phí',()=>showPage(accountState?.user?'explore':'account')));root.append(free);
  const proposed=!result.plans.length,plans=proposed?(result.proposals||[]):result.plans;
  for(const p of plans){const recommended=p.recommended||(result.proposals||[]).some(x=>x.id===p.id&&x.recommended),card=el('article',null,'plan-card'+(recommended?' featured':''));card.append(el('span',proposed?'GIÁ ĐỀ XUẤT · CHƯA MỞ BÁN':recommended?'DÀNH CHO FOUNDER':`${p.durationDays} NGÀY SỬ DỤNG`,'plan-pill'),el('h2',p.name),el('div',money(p.priceVnd),'plan-price'),el('span',`/ ${p.durationDays} ngày · trả trước`,'hint'),el('p',p.description),el('strong',`${p.searchLimit} lượt nghiên cứu / kỳ`),el('small','Một tài khoản · dùng chung các công cụ nghiên cứu'));
    const reserved=subscriptionState?.reservedPlanId,otherPlan=reserved&&reserved!==p.id,samePending=subscriptionState?.pendingOrder?.planId===p.id;
    if(reserved===p.id)card.append(el('p',`Mua thêm một kỳ; bắt đầu sau ${businessDate(subscriptionState.paidUntilUtc)}. Không cộng lượt vào kỳ hiện tại.`,'hint'));
    if(otherPlan)card.append(el('p','Bạn có gói khác đang dùng hoặc đã mua trước. Có thể đổi gói sau khi các kỳ đó kết thúc.','hint'));
    const buy=businessButton(proposed?'Chưa mở bán':samePending?'Tiếp tục thanh toán':reserved===p.id?'Mua kỳ tiếp theo':'Chọn gói này',async()=>{if(!accountState?.user){showPage('account');return;}if(samePending)renderCheckout(await api('/api/billing/orders/'+subscriptionState.pendingOrder.id));else await reviewPurchase(p);});buy.disabled=proposed||otherPlan||(!samePending&&!result.checkoutEnabled);card.append(buy);root.append(card);}
}
function copyTransfer(label,value){return businessButton(label,async()=>{if(!navigator.clipboard?.writeText)throw Error('Trình duyệt chưa hỗ trợ sao chép tại địa chỉ này. Hãy chọn và sao chép giá trị hiển thị.');await navigator.clipboard.writeText(String(value));$('message').textContent='Đã sao chép. Hãy kiểm tra lại trong ứng dụng ngân hàng trước khi chuyển.';});}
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
    else if($('checkout-status'))$('checkout-status').textContent='Chưa nhận xác nhận thanh toán. Hệ thống sẽ kiểm tra tiếp tự động.';
  }catch(error){if(request===checkoutRequest&&checkoutOrder?.id===id&&$('checkout-status'))$('checkout-status').textContent=manual?error.message:'Chưa kết nối được. Hệ thống sẽ thử lại; bạn không cần chuyển khoản lần nữa.';}
  finally{if(request===checkoutRequest)scheduleCheckout();}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(checkoutTimer);else scheduleCheckout();});
function renderCheckout(data){
  clearTimeout(checkoutTimer);checkoutRequest++;checkoutOrder=data.order;const o=data.order,b=data.bank||{},gw=data.gateways||{sepay:Boolean(b.bankAccount),vnpay:false},root=$('checkout-detail');root.replaceChildren();root.hidden=false;
  root.append(el('div',orderState[o.state]||o.state,'business-badge'),el('h2',`${o.planName} · ${money(o.amountVnd)}`));
  if(o.discountVnd>0)root.append(el('p',`Giá gốc ${money(o.listPriceVnd)} · Ưu đãi ${o.discountCode}: −${money(o.discountVnd)}`,'business-notice'));
  if(typeof location!=='undefined'&&location.search){
    const qp=new URLSearchParams(location.search);
    if(qp.get('gateway')==='vnpay'){
      const vr=qp.get('result');
      const vMsg=vr==='paid'?'Giao dịch VNPay thành công! Gói dịch vụ đã được kích hoạt tự động.':vr==='cancelled'?'Bạn đã hủy giao dịch trên cổng VNPay. Đơn hàng vẫn còn hiệu lực để thanh toán lại.':vr==='review'?'Giao dịch VNPay đã ghi nhận và đang chờ đối soát bảo vệ.':'Giao dịch VNPay chưa hoàn tất. Bạn có thể thử lại hoặc quét mã VietQR bên dưới.';
      root.append(el('p',vMsg,'business-notice'));
    }
  }
  if(o.state==='Pending'){
    const grid=el('div',null,'bt-payment-gateways');
    if(gw.sepay||b.bankAccount){
      const sepayCard=el('div',null,'bt-gateway-card is-recommended');
      sepayCard.append(el('span','TỰ ĐỘNG · VIETQR & SEPAY','eyebrow'),el('h3','Chuyển khoản Ngân hàng 24/7'),el('p','Quét mã VietQR động hoặc chuyển đúng số tiền và giữ nguyên nội dung bên dưới để kích hoạt tức thì.'));
      if(b.vietQrUrl){
        const qrFrame=el('div',null,'bt-vietqr-frame'),qrImg=document.createElement('img');
        qrImg.src=b.vietQrUrl;qrImg.width=180;qrImg.height=180;qrImg.alt=`Mã VietQR thanh toán đơn ${o.code}`;qrImg.loading='lazy';
        qrFrame.append(qrImg);sepayCard.append(qrFrame);
      }
      sepayCard.append(el('p',`${b.bankName||''} · Chủ tài khoản: ${b.bankAccountName||''}`),el('div',b.bankAccount||'','transfer-value'),el('p','Nội dung chuyển khoản'),el('div',o.code,'transfer-value'));
      const copies=el('div',null,'business-inline');copies.append(copyTransfer('Sao chép tài khoản',b.bankAccount),copyTransfer('Sao chép số tiền',o.amountVnd),copyTransfer('Sao chép nội dung',o.code));sepayCard.append(copies);
      grid.append(sepayCard);
    }
    if(gw.vnpay){
      const vnpCard=el('div',null,'bt-gateway-card');
      vnpCard.append(el('span','CỔNG THANH TOÁN · VNPAY SANDBOX','eyebrow'),el('h3','Thẻ ATM Nội địa / Quốc tế / VNPay-QR'),el('p','Chuyển hướng an toàn sang cổng VNPay v2.1.0 (ký số HMAC-SHA512). Tự động kích hoạt gói ngay khi hoàn tất.'),
        businessButton('Thanh toán qua VNPay →',async()=>{
          const res=await api('/api/billing/orders/'+o.id+'/vnpay','POST',{});
          if(res?.paymentUrl&&typeof location!=='undefined')location.assign(res.paymentUrl);
        },'primary'));
      grid.append(vnpCard);
    }
    root.append(grid,el('p',`Hạn thanh toán: ${businessDate(o.expiresUtc)}`,'hint'));
    const status=el('p','Đang chờ xác nhận thanh toán tự động (SePay / VNPay). Tự kiểm tra mỗi 7 giây.','hint');status.id='checkout-status';status.setAttribute('role','status');root.append(status);
    const actions=el('div',null,'business-inline');
    actions.append(businessButton('Kiểm tra thanh toán',()=>updateCheckout(true)),businessButton('Hủy đơn',async()=>{checkoutRequest++;await api('/api/billing/orders/'+o.id+'/cancel','POST',{});renderCheckout(await api('/api/billing/orders/'+o.id));await refreshAccount();await loadPlans();await loadMyOrders();}));
    root.append(actions);
  }else root.append(el('p',o.state==='Paid'?`Quyền sử dụng từ ${businessDate(o.startsUtc)} đến ${businessDate(o.endsUtc)}.`:'Đơn không còn nhận thanh toán tự động. Nếu đã chuyển tiền, hãy liên hệ quản trị viên kèm mã đơn.'));
  if(activePage!=='pricing')showPage('pricing');
  scheduleCheckout();
}
async function loadMyOrders(){if(!accountState?.user)return;const orders=await api('/api/billing/orders'),root=$('my-orders');root.replaceChildren();
  for(const o of orders){const row=el('article',null,'business-row');row.append(el('strong',o.planName),el('p',`${money(o.amountVnd)} · ${orderState[o.state]||o.state}`),el('small',`${o.code} · ${businessDate(o.createdUtc)}`),businessButton('Xem đơn',async()=>renderCheckout(await api('/api/billing/orders/'+o.id))));root.append(row);}
  if(!orders.length)root.append(el('p','Chưa có đơn hàng.','hint'));
}
function adminPanel(name){if(window.BrandTrackerAdmin?.navigate(name))return;document.querySelectorAll('[data-admin-panel]').forEach(n=>n.hidden=n.dataset.adminPanel!==name);document.querySelectorAll('[data-admin-tab]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.adminTab===name)));}
async function loadAdmin(){if(accountState?.user?.role!=='Admin')return;const d=await api('/api/admin/overview'),root=$('business-kpis');root.replaceChildren();
  for(const [label,value] of [['Khách hàng',d.customers],['Gói đang hiệu lực',d.activeSubscriptions],['Tiền đơn đã nhận',money(d.collectedVnd)],['Đơn chờ thanh toán',d.pendingOrders],['Thu trong tháng UTC',money(d.collectedThisMonthVnd)],['Giao dịch cần đối soát',d.paymentsToReview],['Lượt tìm trong tháng UTC',d.searchesThisMonth],['Crawl đang chạy / chờ',d.crawlBacklog]]){const card=el('article',null,'business-kpi');card.append(el('span',label),el('strong',String(value)));root.append(card);}
  $('admin-readiness').textContent=`SePay: ${d.sepayConfigured??d.paymentConfigured?'đã cấu hình':'chưa cấu hình'} · VNPay: ${d.vnpayConfigured?'đã cấu hình':'chưa cấu hình'} · Checkout: ${d.checkoutEnabled?'đã bật':'chưa mở bán'} · Đăng ký: ${d.registrationEnabled?'đang mở':'đang đóng'}. Tiền đã nhận là tổng đơn thanh toán, chưa trừ khoản hoàn tiền xử lý ngoài hệ thống.`;
  await Promise.all([loadAdminUsers(),loadAdminPlans(),loadAdminOrders(),loadPayments(),loadAudit(),loadDiscounts()]);
}
function clearAdminRecordTable(root){window.BrandTrackerAdminUi?.clearTable(root);root.replaceChildren();}
function showAdminRecordTable(root,kind,items){
  if(!window.BrandTrackerAdminUi)return;
  const cards=[...root.querySelectorAll(':scope>.business-row')];
  const badge=(text,tone)=>{const node=el('span',text,'bt-admin-record-badge');node.dataset.tone=tone;return node;};
  const detail=(card,label)=>{const node=el('details',null,'bt-admin-record-detail');node.append(el('summary',label),card);return node;};
  const labels={users:['Khách hàng',['Khách hàng','Vai trò','Trạng thái','Quản lý']],orders:['Đơn hàng',['Đơn hàng','Khách hàng','Giá trị','Trạng thái','Chi tiết']],payments:['Giao dịch thanh toán',['Giao dịch','Số tiền','Trạng thái','Đối soát']],audit:['Nhật ký quản trị',['Thời gian','Hành động','Nội dung','Người thực hiện','Đối tượng']]};
  const rows=items.map((item,index)=>{
    const card=cards[index];let cells;
    if(kind==='users'){
      const identity=el('div',null,'bt-admin-record-identity');identity.append(card.querySelector('h3'),card.querySelector('p'));
      card.querySelector('small')?.remove();
      cells=[identity,item.role==='Admin'?'Quản trị viên':'Khách hàng',badge(item.disabled?'Đã khóa':'Đang hoạt động',item.disabled?'warning':'success'),card.children.length?detail(card,'Quản lý tài khoản'):'Tài khoản của bạn'];
    }else if(kind==='orders'){
      const identity=card.querySelector('h3');identity.remove();card.querySelector('p')?.remove();card.querySelector('p')?.remove();
      const customer=el('div',null,'bt-admin-record-identity');customer.append(el('strong',item.customerName),el('small',item.customerEmail));
      cells=[identity,customer,money(item.amountVnd),badge(orderState[item.state]||item.state,item.state==='Paid'?'success':item.state==='Pending'?'warning':'neutral'),detail(card,'Chi tiết & xử lý')];
    }else if(kind==='payments'){
      card.querySelector('h3')?.remove();card.querySelector('p')?.remove();
      cells=['SePay '+item.id,money(item.amountVnd),badge(orderState[item.state]||item.state,item.state==='Review'?'warning':'neutral'),detail(card,'Xem dữ liệu & đối soát')];
    }else cells=[businessDate(item.createdUtc),item.action,item.note||item.target,item.actorId||'Hệ thống',item.target];
    return {id:String(item.id||index),cells};
  });
  const [caption,columns]=labels[kind];window.BrandTrackerAdminUi.renderTable(root,{caption,columns,rows,emptyText:'Không có dữ liệu phù hợp với bộ lọc.'});
}
async function loadAdminUsers(){const q=$('admin-user-search').elements.q.value;const d=await api('/api/admin/users?'+new URLSearchParams({q,page:adminUsersPage})),root=$('admin-users');clearAdminRecordTable(root);
  for(const u of d.items){const row=el('article',null,'business-row');row.append(el('h3',u.name),el('p',u.email),el('small',`${u.role==='Admin'?'Quản trị viên':'Khách hàng'} · ${u.disabled?'Đã khóa':'Đang hoạt động'} · ${u.id}`));
    if(u.id!==accountState.user.id){const actions=el('div',null,'business-inline');actions.append(businessButton(u.disabled?'Mở khóa':'Khóa tài khoản',async()=>{await api('/api/admin/users/'+u.id,'POST',{role:u.role,disabled:!u.disabled});await loadAdminUsers();}));
      const role=el('select');role.setAttribute('aria-label','Vai trò của '+u.email);for(const [value,label]of [['Member','Khách hàng'],['Admin','Quản trị viên']]){const option=el('option',label);option.value=value;role.append(option);}role.value=u.role;
      actions.append(role,businessButton('Lưu quyền',async()=>{await api('/api/admin/users/'+u.id,'POST',{role:role.value,disabled:u.disabled});await loadAdminUsers();}));
      if(u.role==='Member')actions.append(businessButton('Tạo mã khôi phục',async()=>{const result=await api('/api/admin/users/'+u.id+'/reset','POST',{});const code=el('div',null,'business-secret');code.append(el('p','Chỉ gửi riêng cho chủ tài khoản sau khi xác minh. Mã hết hạn sau 30 phút:'),el('code',result.token));row.append(code);}));row.append(actions);}
    root.append(row);
  }
  showAdminRecordTable(root,'users',d.items);
  $('users-page').textContent=`Trang ${adminUsersPage} · ${d.total} tài khoản`;$('users-prev').disabled=adminUsersPage<=1;$('users-next').disabled=adminUsersPage*50>=d.total;
}
function editPlan(p){const f=$('plan-form');for(const k of ['id','name','description','priceVnd','durationDays','searchLimit'])f.elements[k].value=p[k];f.elements.published.checked=p.published;$('plan-form-title').textContent='Chỉnh sửa '+p.name;}
async function loadAdminPlans(){const plans=await api('/api/admin/plans'),root=$('admin-plans');root.replaceChildren();for(const p of plans){const row=el('article',null,'business-row');row.append(el('h3',p.name),el('p',`${money(p.priceVnd)} · ${p.durationDays} ngày · ${p.searchLimit} lượt · ${p.published?'Đang mở bán':'Bản nháp'}`),businessButton('Chỉnh sửa',()=>editPlan(p)));root.append(row);}if(!plans.length)root.append(el('p','Chưa có gói bán. Tạo gói nháp bên dưới trước khi mở bán.'));}
function billingParams(formId,page){const data=fields($(formId)),params=new URLSearchParams({page});for(const k of ['q','state','from','to'])if(data[k])params.set(k,data[k]);return params;}
async function loadAdminOrders(){const d=await api('/api/admin/orders?'+billingParams('orders-filter',adminOrdersPage)),root=$('admin-orders');clearAdminRecordTable(root);for(const o of d.items){const row=el('article',null,'business-row');row.append(el('h3',o.code+' · '+o.planName),el('p',`${money(o.amountVnd)} · ${orderState[o.state]||o.state}`),el('p',`${o.customerName} · ${o.customerEmail}`),el('small',`Tạo lúc ${businessDate(o.createdUtc)}`));if(o.paidUtc)row.append(el('p',`${businessDate(o.startsUtc)} → ${businessDate(o.endsUtc)}`));if(o.state==='Paid'){const note=el('textarea');note.placeholder='Lý do thu hồi quyền sử dụng';note.setAttribute('aria-label','Lý do thu hồi '+o.code);note.maxLength=1000;row.append(note,businessButton('Thu hồi quyền (không hoàn tiền)',async()=>{await api('/api/admin/orders/'+o.id+'/revoke','POST',{note:note.value});await loadAdmin();}));}if(o.resolutionNote)row.append(el('p',o.resolutionNote));root.append(row);}
  showAdminRecordTable(root,'orders',d.items);
  if(!d.items.length&&!window.BrandTrackerAdminUi)root.append(el('p','Không có đơn phù hợp với bộ lọc.','hint'));
  $('orders-filter-summary').textContent=`${d.total} đơn phù hợp · tiền các đơn đã xác nhận: ${money(d.confirmedGrossVnd)}. Chưa trừ hoàn tiền xử lý ngoài hệ thống.`;
  $('admin-orders-page').textContent=`Trang ${adminOrdersPage} · ${d.total} đơn`;$('admin-orders-prev').disabled=adminOrdersPage<=1;$('admin-orders-next').disabled=adminOrdersPage*50>=d.total;
}
async function loadPayments(){
  const data=await api('/api/admin/payments?'+billingParams('payments-filter',adminPaymentsPage)),root=$('admin-payments');clearAdminRecordTable(root);
  for(const p of data.items){const row=el('article',null,'business-row');row.append(el('h3',`SePay ${p.id} · ${money(p.amountVnd)}`),el('p',orderState[p.state]||p.state),el('small',`${p.reference||'Không có mã tham chiếu'} · nhận lúc ${businessDate(p.receivedUtc)}`));
    if(p.reason)row.append(el('p',`${p.state==='Review'?'Lý do cần đối soát':'Lý do cần đối soát ban đầu'}: ${paymentReason[p.reason]||p.reason}`,'hint'));
    row.append(el('p',p.orderCode?`${p.orderCode} · ${p.customerName} · ${p.customerEmail}`:'Chưa gắn với đơn hàng'),el('p',p.receiverVerified?`Đã xác minh tài khoản nhận, đuôi ${p.accountSuffix}`:'Chưa có xác minh tài khoản nhận','hint'));
    if(p.transferContent)row.append(el('blockquote',p.transferContent));
    if(p.resolvedUtc)row.append(el('p',`Xử lý lúc ${businessDate(p.resolvedUtc)} · ${p.resolvedByName||'Hệ thống'}`,'hint'));
    if(p.resolutionNote)row.append(el('p',p.resolutionNote));
    if(p.state==='Review')renderPaymentActions(row,p);
    root.append(row);
  }
  showAdminRecordTable(root,'payments',data.items);
  if(!data.items.length&&!window.BrandTrackerAdminUi)root.append(el('p','Không có giao dịch phù hợp với bộ lọc.','hint'));
  $('payments-page').textContent=`Trang ${adminPaymentsPage} · ${data.total} giao dịch`;$('payments-prev').disabled=adminPaymentsPage<=1;$('payments-next').disabled=adminPaymentsPage*50>=data.total;
}
function renderPaymentActions(row,p){
  const note=el('textarea');note.placeholder='Căn cứ xác minh khách hàng hoặc kết quả xử lý bên ngoài (10–800 ký tự)';note.setAttribute('aria-label','Ghi chú đối soát '+p.id);note.maxLength=800;row.append(note);
  const preview=el('div',null,'reconcile-preview');preview.hidden=true;
  if(p.receiverVerified&&p.transferType==='in'){
    const label=el('label','Mã đơn cần khớp'),code=el('input');code.value=p.orderCode||'';code.maxLength=12;code.setAttribute('aria-label','Mã đơn đối soát '+p.id);label.append(code);row.append(label);
    code.oninput=()=>{preview.hidden=true;preview.replaceChildren();};
    row.append(businessButton('Xem trước quyền sẽ cấp',async()=>{
      preview.hidden=true;preview.replaceChildren();const codeValue=code.value.trim().toUpperCase();
      const d=await api('/api/admin/payments/'+p.id+'/preview?'+new URLSearchParams({orderCode:codeValue}));
      preview.append(el('h3','Kiểm tra trước khi cấp quyền'),el('p',`${d.customer.name} · ${d.customer.email}`),el('p',`${d.orderCode} · ${d.planName} · ${money(d.amountVnd)} · ${d.searchLimit} lượt`),el('p',`${businessDate(d.expectedStartsUtc)} → ${businessDate(d.expectedEndsUtc)}`),el('p','Chỉ xác nhận sau khi đã đối chiếu chủ đơn với người chuyển tiền. Thời hạn sẽ được tính lại khi xử lý.','hint'));
      preview.append(businessButton('Xác nhận khớp tiền và cấp quyền',async()=>{await api('/api/admin/payments/'+p.id+'/apply','POST',{orderCode:d.orderCode,note:note.value});await loadAdmin();$('message').textContent='Đã đối soát và cấp quyền. Nhật ký đã lưu.';}));preview.hidden=false;
    }));
  }
  row.append(preview,businessButton('Ghi nhận đã xử lý bên ngoài (không cấp quyền)',async()=>{await api('/api/admin/payments/'+p.id+'/review','POST',{note:note.value});await loadAdmin();}));
}
async function loadAudit(){const rows=await api('/api/admin/audit?page='+adminAuditPage),root=$('admin-audit');clearAdminRecordTable(root);for(const a of rows){const row=el('article',null,'business-row');row.append(el('strong',a.action),el('p',a.note||a.target),el('small',`${businessDate(a.createdUtc)} · ${a.actorId||'Hệ thống'} · ${a.target}`));root.append(row);}showAdminRecordTable(root,'audit',rows);$('audit-page').textContent='Trang '+adminAuditPage;$('audit-prev').disabled=adminAuditPage<=1;$('audit-next').disabled=rows.length<50;}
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
  showPage(targetRoute||(accountState.user?'brands':'account'));
}
async function startBusiness(){
  const entryPathname=location.pathname,entryHash=location.hash;
  const hasExplicitEntry=(entryPathname&&entryPathname!=='/'&&entryPathname!=='/index.html')||(entryHash&&!entryHash.startsWith('#comment-')&&entryHash!=='#main');
  const entryResolved=hasExplicitEntry?BrandTrackerRoutes.resolveLocation({pathname:entryPathname,hash:entryHash}):null;
  const fragment=await fetch('/business-fragment.html?v=20261107-ui5r1',{cache:'no-cache'});if(!fragment.ok)throw Error('Chưa tải được giao diện tài khoản.');const wrapper=el('div');wrapper.innerHTML=await fragment.text();$('main').append(...wrapper.children);
  bindForm('login-form',async(data,form)=>{await api('/api/account/login','POST',data);form.reset();await transitionSessionState('brands');});
  bindForm('register-form',async(data,form)=>{await api('/api/account/register','POST',data);form.reset();await transitionSessionState('brands');});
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
  bindForm('plan-form',async(data,form)=>{const input={name:data.name,description:data.description,priceVnd:Number(data.priceVnd),durationDays:Number(data.durationDays),searchLimit:Number(data.searchLimit),published:form.elements.published.checked};await api('/api/admin/plans'+(data.id?'/'+data.id:''),data.id?'PUT':'POST',input);form.reset();form.elements.id.value='';$('plan-form-title').textContent='Tạo gói mới';await loadAdminPlans();await loadPlans();});
  $('plan-new').onclick=()=>{$('plan-form').reset();$('plan-form').elements.id.value='';$('plan-form-title').textContent='Tạo gói mới';};
  setupCommercial();
  const me=await fetch('/api/account/me');if(me.status===503){accountState={enabled:false,user:null};window.businessSession=accountState;await status();await search();await refreshRuns();await loadResearch();await loadSchedules();const target=entryResolved?(entryResolved.path||entryResolved.route):'explore';if(entryResolved?.threadId){await openThread(entryResolved.threadId);}else showPage(target,false);return;}
  await refreshAccount();await loadPlans();
  if(accountState.user){await status();await search();await loadResearch();await loadMyOrders();if(accountState.user.role==='Admin'){await refreshRuns();await loadSchedules();await loadAdmin();}}
  else $('status').textContent='Đăng nhập để khám phá thư viện nghiên cứu';
  businessReady=true;
  window.BrandTrackerReactive?.syncRealtimeStream();
  const requested=entryResolved?entryResolved.route:(accountState.enabled?'brands':'explore');
  const resolvedTarget=accountState.enabled&&!accountState.user&&!['pricing','account'].includes(requested)?'account':requested.startsWith('admin')&&accountState.user?.role!=='Admin'?'account':(entryResolved?.path||requested);
  if(entryResolved?.threadId&&accountState.user){await openThread(entryResolved.threadId);}
  else if(entryResolved?.orderId&&accountState.user){showPage(resolvedTarget,false);try{renderCheckout(await api('/api/billing/orders/'+entryResolved.orderId));}catch{}}
  else showPage(resolvedTarget,false);
}
perform(startBusiness);
