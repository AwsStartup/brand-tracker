const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],orders=[];page.on('pageerror',e=>errors.push(e.message));
  const plan={id:'939ce9bd-c782-4a55-855e-7e3ff399e002',name:'Founder',description:'Kiểm tra giả thuyết bằng bằng chứng.',priceVnd:399000,durationDays:30,searchLimit:100,recommended:true};
  await page.route('**/api/**',async r=>{
   const path=new URL(r.request().url()).pathname;let json={};
   if(path==='/api/account/me')json={enabled:true,user:{id:'member',name:'Member',role:'Member'},entitlement:{plan:'Free',limit:5,used:0}};
   else if(path==='/api/account/csrf')json={token:'csrf-test'};
   else if(path==='/api/billing/subscription')json={current:{plan:'Free',limit:5,used:0,start:'2026-10-01T00:00:00Z',end:'2026-11-01T00:00:00Z'},remaining:5,upcoming:[],upcomingCount:0};
   else if(path==='/api/billing/plans')json={plans:[plan],proposals:[plan],freeSearchLimit:5,checkoutEnabled:true};
   else if(path==='/api/status')json={sources:[],intelligence:{configured:false}};
   else if(path==='/api/search')json={items:[],total:0};
   else if(path==='/api/research/audiences')json=[];
   else if(path==='/api/research/communities')json={items:[]};
   else if(path==='/api/billing/quote'){
    assert.equal(r.request().headers()['x-csrf-token'],'csrf-test');const data=r.request().postDataJSON();
    if(data.discountCode==='INVALID')return r.fulfill({status:400,json:{title:'Mã ưu đãi không khả dụng.'}});
    if(data.discountCode==='SLOW20')await new Promise(resolve=>setTimeout(resolve,400));
    const discounted=!!data.discountCode;
    json={planId:plan.id,planName:plan.name,listPriceVnd:399000,discountVnd:discounted?79800:0,amountVnd:discounted?319200:399000,discountCode:discounted?data.discountCode:null};
   }else if(path==='/api/billing/orders'&&r.request().method()==='POST'){
    const data=r.request().postDataJSON();orders.push(data);assert.equal(data.discountCode,'LAUNCH20');
    json={order:{id:'new',planName:'Founder',state:'Pending',listPriceVnd:399000,discountVnd:79800,amountVnd:319200,discountCode:'LAUNCH20',code:'PR1234567890',expiresUtc:'2026-10-09T00:00:00Z'},bank:{bankName:'TEST',bankAccount:'0000',bankAccountName:'TEST ONLY'}};
   }else if(path==='/api/billing/orders')json=[];
   else json=[];
   await r.fulfill({json});
  });
  await page.goto('http://127.0.0.1:5188/#pricing');
  await page.getByRole('button',{name:'Chọn gói này',exact:true}).click();
  const confirm=page.getByRole('button',{name:'Tạo đơn chuyển khoản',exact:true}),code=page.locator('input[name=discountCode]'),apply=page.getByRole('button',{name:'Áp dụng',exact:true});
  await confirm.waitFor();await page.waitForFunction(()=>document.querySelector('.commercial-totals')?.textContent.includes('399.000'));
  await code.fill('INVALID');assert.equal(await confirm.isDisabled(),true);await apply.click();await page.getByText('Mã ưu đãi không khả dụng.',{exact:true}).waitFor();assert.equal(await confirm.isDisabled(),true);assert.equal(orders.length,0);
  await code.fill('SLOW20');await apply.click();await code.fill('LAUNCH20');await page.waitForTimeout(550);assert.equal(await confirm.isDisabled(),true);
  await apply.click();await page.waitForFunction(()=>document.querySelector('.commercial-totals')?.textContent.includes('319.200'));
  fs.mkdirSync('artifacts/ui-check/commercial',{recursive:true});await page.screenshot({path:'artifacts/ui-check/commercial/quote-light.png'});
  await confirm.click();await page.getByText('Giá gốc 399.000',{exact:false}).waitFor();assert.equal(orders.length,1);assert.deepEqual(orders[0],{planId:plan.id,discountCode:'LAUNCH20'});
  await page.evaluate(()=>document.documentElement.dataset.theme='dark');await page.screenshot({path:'artifacts/ui-check/commercial/checkout-dark.png'});
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.querySelector('#studio-sidebar').getBoundingClientRect().right<=1);await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'artifacts/ui-check/commercial/pricing-mobile.png'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);assert.deepEqual(errors,[]);
  console.log('PASS quote, invalid code, stale quote race, CSRF, final discounted order, desktop/dark/mobile');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
