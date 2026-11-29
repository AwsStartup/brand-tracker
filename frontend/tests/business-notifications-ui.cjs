const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  let available=false,verified=false,requested=0,saved=0,calculated=0;
  const mail={subject:'<script>never execute</script>',state:'Unknown',createdUtc:'2026-10-11T00:00:00Z',errorCode:'SmtpAcceptanceUnknown'};
  await page.route('**/api/**',async r=>{
   const path=new URL(r.request().url()).pathname,method=r.request().method();let json=[];
   if(method!=='GET')assert.equal(r.request().headers()['x-csrf-token'],'csrf-test');
   if(path==='/api/account/me')json={enabled:true,user:{id:'admin',name:'Admin',email:'admin@example.test',role:'Admin'}};
   else if(path==='/api/account/csrf')json={token:'csrf-test'};
   else if(path==='/api/status')json={sources:[],intelligence:{configured:false}};
   else if(path==='/api/search')json={items:[],total:0};
   else if(path==='/api/research/communities')json={items:[]};
   else if(path==='/api/billing/plans')json={plans:[],proposals:[],freeSearchLimit:5,checkoutEnabled:false};
   else if(path==='/api/account/notifications'&&method==='GET')json={email:'admin@example.test',available,verified,billing:false,research:false,collectionDigest:false,canReceiveCollection:true};
   else if(path==='/api/account/notifications'&&method==='PUT'){assert.deepEqual(r.request().postDataJSON(),{billing:true,research:true,collectionDigest:true});saved++;return r.fulfill({status:204});}
   else if(path==='/api/account/notifications/verify/request'){requested++;return r.fulfill({status:202,json:{}});}
   else if(path==='/api/account/notifications/verify'){assert.equal(r.request().postDataJSON().code,'123456');verified=true;return r.fulfill({status:204});}
   else if(path==='/api/account/notifications/history')json=[mail];
   else if(path==='/api/admin/business/health')json={collectedVnd:399000,discountVnd:0,registered:5,converted:1,renewedPeriods:1,renewalEligiblePeriods:2,chargedActions:5,refundedActions:1,cachedAnswers:3,answerRuns:8,costStatus:'Chưa đủ telemetry chi phí',readiness:{paymentConfigured:false,checkoutEnabled:false,emailReady:false,publishedPlans:0}};
   else if(path==='/api/admin/business/economics'){
    const data=r.request().postDataJSON();assert.equal(data.priceVnd,149000);assert.equal(data.discountPercent,20);calculated++;
    json={marginPercent:64.45,meetsTarget:false,netRevenueVnd:119200,variableCostVnd:42384,contributionVnd:76816,maximumCostPerCreditVnd:779.2};
   }else if(path==='/api/admin/notifications')json={ready:false,pending:1,uncertain:1,items:[mail]};
   else if(path==='/api/admin/overview')json={customers:5,activeSubscriptions:1,collectedVnd:399000,pendingOrders:0,collectedThisMonthVnd:399000,paymentsToReview:0,searchesThisMonth:5,crawlBacklog:0};
   else if(['/api/admin/users','/api/admin/orders','/api/admin/payments'].includes(path))json={items:[],total:0};
   await r.fulfill({json});
  });
  await page.goto('http://127.0.0.1:5188/#account');
  const email=page.locator('#email-preferences');await email.locator('summary').click();
  await email.getByText('Xác minh địa chỉ để chọn thông báo bạn muốn nhận.',{exact:true}).waitFor();
  assert.equal(await email.getByRole('button',{name:'Gửi mã xác minh',exact:true}).isDisabled(),true);
  assert.equal(await email.getByRole('checkbox',{name:/Thanh toán, sắp hết gói/}).isDisabled(),true);
  available=true;await email.locator('summary').click();await email.locator('summary').click();
  fs.mkdirSync('artifacts/ui-check/business-email',{recursive:true});
  for(const [width,height] of [[1440,1000],[390,844]]){
   await page.setViewportSize({width,height});
   for(const theme of ['light','dark']){
    await page.evaluate(t=>{document.documentElement.dataset.theme=t;document.documentElement.dataset.bsTheme=t;},theme);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await email.screenshot({path:`artifacts/ui-check/business-email/settings-${width}-${theme}.png`,animations:'disabled'});
   }
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.evaluate(()=>{document.documentElement.dataset.theme='light';document.documentElement.dataset.bsTheme='light';});
  await email.getByRole('button',{name:'Gửi mã xác minh',exact:true}).click();await email.getByText('Đã xếp email vào hàng đợi.',{exact:false}).waitFor();assert.equal(requested,1);
  await email.getByLabel('Mã xác minh',{exact:true}).fill('123456');await email.getByRole('button',{name:'Xác minh',exact:true}).click();await email.getByText('✓ Email đã xác minh',{exact:true}).waitFor();
  for(const name of [/Thanh toán, sắp hết gói/,/Kết quả nghiên cứu/,/Bản tin thu thập/])await email.getByRole('checkbox',{name}).check();
  await email.getByRole('button',{name:'Lưu tùy chọn',exact:true}).click();await page.getByText('Đã lưu tùy chọn nhận email.',{exact:true}).waitFor();assert.equal(saved,1);
  await email.getByRole('button',{name:'Lịch sử email',exact:true}).click();await email.getByText(mail.subject,{exact:true}).waitFor();assert.equal(await email.locator('script').count(),0);
  fs.mkdirSync('artifacts/ui-check/business-email',{recursive:true});await email.screenshot({path:'artifacts/ui-check/business-email/account-light.png'});
  await page.goto('http://127.0.0.1:5188/admin/operations');
  const ops=page.locator('#business-operations');await ops.getByRole('heading',{name:/Hiệu quả 30 ngày gần nhất/}).waitFor();
  await ops.getByRole('button',{name:'Tính kịch bản',exact:true}).click();await ops.getByText('64.45% biên đóng góp · Chưa đạt mục tiêu',{exact:true}).waitFor();assert.equal(calculated,1);
  await page.evaluate(()=>document.documentElement.dataset.theme='dark');await ops.screenshot({path:'artifacts/ui-check/business-email/operations-dark.png'});
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.querySelector('#bt-admin-sidebar').getBoundingClientRect().right<=1);
  await ops.scrollIntoViewIfNeeded();await page.screenshot({path:'artifacts/ui-check/business-email/operations-mobile.png'});
  await page.goto('http://127.0.0.1:5188/admin/email');
  const outbox=page.locator('#admin-email-outbox');await outbox.getByText(mail.subject,{exact:true}).waitFor();assert.equal(await outbox.locator('script').count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);assert.deepEqual(errors,[]);
  console.log('PASS email unavailable/verification/opt-in/history escaping, admin metrics/calculator/outbox, CSRF, dark/mobile');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
