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
