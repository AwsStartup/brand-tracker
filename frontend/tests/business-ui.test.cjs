const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../public/business.js'),'utf8');
function setup(){
  const status={textContent:''},timers=new Map();let next=0;
  const window={BrandTrackerAccountUi:{publish(update){
    assert.deepEqual(Object.keys(update),['checkoutStatus'],'Polling may only update the current checkout status');
    status.textContent=update.checkoutStatus;
  }}};
  const context=vm.createContext({Intl,URLSearchParams,Date,Math,document:{hidden:false,addEventListener(){}},
    activePage:'pricing',perform(){},window,setTimeout(fn){timers.set(++next,fn);return next;},clearTimeout(id){timers.delete(id);}});
  vm.runInContext(source,context);
  vm.runInContext("checkoutOrder={id:'one',state:'Pending'};",context);
  return {context,status,timers,run:code=>vm.runInContext(code,context)};
}
test('payment polling retries connection failure without claiming payment or rebuilding the form',async()=>{
  const s=setup();s.context.api=async()=>{throw Error('offline');};
  s.context.renderCheckout=()=>assert.fail('Must keep form on connection failure');
  await s.run('updateCheckout(false)');assert.match(s.status.textContent,/không cần chuyển khoản lần nữa/);assert.equal(s.timers.size,1);
});
test('an unchanged pending order keeps the current inputs and focus',async()=>{
  const s=setup();s.context.api=async()=>({order:{id:'one',state:'Pending'}});
  s.context.renderCheckout=()=>assert.fail('Unchanged order must not replace DOM');
  await s.run('updateCheckout(false)');assert.match(s.status.textContent,/Chưa nhận/);assert.equal(s.timers.size,1);
});
test('late result from another checkout cannot display a payment confirmation',async()=>{
  const s=setup();let resolve;s.context.api=()=>new Promise(r=>{resolve=r;});
  s.context.renderCheckout=()=>assert.fail('Stale response');
  const pending=s.run('updateCheckout(false)');s.run("checkoutOrder={id:'two',state:'Pending'};checkoutRequest++;");
  resolve({order:{id:'one',state:'Paid'}});await pending;assert.equal(s.status.textContent,'');
});
test('leaving the checkout or hiding the tab stops automatic requests',async()=>{
  const s=setup();s.run('scheduleCheckout()');assert.equal(s.timers.size,1);
  s.run("activePage='account';businessPageChanged('account')");assert.equal(s.timers.size,0);
  s.run("activePage='pricing';document.hidden=true;scheduleCheckout()");assert.equal(s.timers.size,0);
});
test('verified payment refreshes account and orders before ending polling',async()=>{
  const s=setup();const calls=[];s.context.api=async()=>({order:{id:'one',state:'Paid'}});
  s.context.renderCheckout=data=>{calls.push(data.order.state);s.run("checkoutOrder.state='Paid';");};
  s.context.refreshAccount=async()=>calls.push('account');s.context.loadMyOrders=async()=>calls.push('orders');s.context.loadPlans=async()=>calls.push('plans');
  await s.run('updateCheckout(false)');assert.deepEqual(calls,['Paid','account','orders','plans']);assert.equal(s.timers.size,0);
});
test('admin discount input allows 1-100% and 100% coupon activates free plan without gateway redirect',async()=>{
  const adminHtml=fs.readFileSync(path.join(__dirname,'../public/admin/index.html'),'utf8');
  assert.match(adminHtml,/id="bt-disc-pct"[^>]*min="1"[^>]*max="100"/);

  const commercialSrc=fs.readFileSync(path.join(__dirname,'../public/commercial.js'),'utf8');
  const published=[];
  const apiCalls=[];
  const window={dispatchEvent(){},BrandTrackerAccountUi:{publish(update){published.push(update);}}};
  const context=vm.createContext({
    Intl,URLSearchParams,Date,Math,CustomEvent:function(type,init){return{type,detail:init?.detail};},
    location:{search:'',assign(){assert.fail('0-VND order must never redirect to gateway');}},
    document:{hidden:false,addEventListener(){},querySelectorAll(){return[];},querySelector(){return null;}},
    activePage:'pricing',
    perform:fn=>fn(),
    window,
    setTimeout(){return 1;},clearTimeout(){},
    showPage(){},
    $:()=>null,
    api:async(url,method,body)=>{
      apiCalls.push({url,method,body});
      if(url==='/api/billing/quote') return {planId:'p1',planName:'Founder',listPriceVnd:399000,discountVnd:399000,amountVnd:0,discountCode:'VIP100'};
      if(url==='/api/billing/orders'&&method==='POST') return {order:{id:'o1',code:'PR0000000001',planName:'Founder',state:'Paid',amountVnd:0,listPriceVnd:399000,discountVnd:399000,discountCode:'VIP100',startsUtc:'2026-11-29T00:00:00Z',endsUtc:'2026-12-29T00:00:00Z'},bank:{},gateways:{sepay:false,vnpay:false}};
      if(url==='/api/account/me') return {enabled:true,user:{id:'u1',name:'Owner',email:'o@test',role:'Member'},entitlement:{plan:'Founder',limit:100,used:0}};
      if(url==='/api/billing/subscription') return {current:{plan:'Founder',limit:100,used:0},remaining:100,upcoming:[]};
      if(url==='/api/billing/plans') return {plans:[{id:'p1',name:'Founder',priceVnd:399000,durationDays:30,searchLimit:100}],freeSearchLimit:5,checkoutEnabled:false,freeCouponCheckoutEnabled:true,sepayEnabled:false,vnpayEnabled:true};
      if(url==='/api/billing/orders') return [];
      throw Error('Unexpected API call: '+url);
    },
  });
  vm.runInContext(source+'\n'+commercialSrc,context);
  vm.runInContext("accountState={user:{id:'u1'}};checkoutOrder=null;checkoutRequest=0;subscriptionState=null;",context);
  const plan={id:'p1',name:'Founder',priceVnd:399000,durationDays:30,searchLimit:100};
  const catalog={plans:[plan],checkoutEnabled:false,freeCouponCheckoutEnabled:true,sepayEnabled:false,vnpayEnabled:true};
  context.__testPlan=plan;context.__testCatalog=catalog;
  await vm.runInContext('reviewPurchase(__testPlan, __testCatalog)',context);
  const latestQuote=published.filter(x=>x.quote).at(-1).quote;
  assert.equal(latestQuote.isFreeOrder,true);
  assert.equal(latestQuote.confirm.title,'Kích hoạt gói miễn phí (0 đ)');
  assert.equal(latestQuote.confirm.disabled,false);

  await latestQuote.confirm.run();
  const finalCheckout=published.filter(x=>x.checkout).at(-1).checkout;
  assert.equal(finalCheckout.status,'Đã thanh toán');
  assert.match(finalCheckout.gatewayNotice,/Ưu đãi 100%/);
  assert.ok(!apiCalls.some(c=>c.url.includes('/vnpay')));
  assert.ok(apiCalls.some(c=>c.url==='/api/account/me'));
  assert.ok(apiCalls.some(c=>c.url==='/api/billing/plans'));
  assert.ok(apiCalls.some(c=>c.url==='/api/billing/orders'&&!c.method));
});
