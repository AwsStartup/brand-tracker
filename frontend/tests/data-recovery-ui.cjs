const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],writes=[],keys=[];let reads=0,failed=false,restored=false;
 page.on('pageerror',e=>{errors.push(e.message);console.error('Page error:',e.message)});const snapshot='TopProblemRecoveryAudit_11111111111111111111111111111111';
 const report=()=>({asOfUtc:'2026-10-11T00:00:00Z',missingText:restored?90:100,bySource:[{source:'hackernews',count:restored?90:100}],snapshots:[{database:snapshot,eligible:restored?0:10}],roots:[{postId:'hackernews:t3_101',source:'hackernews',title:'<img src=x onerror=alert(1)>',missing:90,canRecrawl:true},{postId:null,source:'threads',missing:10,canRecrawl:false,reason:'Không còn bài gốc trong kho'}],history:restored?[{id:1,createdUtc:'2026-10-11T00:00:00Z',restored:10,skipped:0,remaining:0}]:[]});
 await page.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,method=req.method();let json=[];
  if(method!=='GET'){writes.push(path);assert.equal(req.headers()['x-csrf-token'],'csrf-test');}
  if(path==='/api/account/me')json={enabled:true,user:{id:'admin',name:'Admin',role:'Admin',email:'admin@example.test'}};
  else if(path==='/api/account/csrf')json={token:'csrf-test'};
  else if(path==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(path==='/api/search')json={items:[],total:0};
  else if(path==='/api/research/communities')json={items:[]};
  else if(path==='/api/billing/plans')json={plans:[],proposals:[],freeSearchLimit:5,checkoutEnabled:false};
  else if(path==='/api/admin/overview')json={customers:2,activeSubscriptions:0,collectedVnd:0,pendingOrders:0,collectedThisMonthVnd:0,paymentsToReview:0,searchesThisMonth:0,crawlBacklog:0};
  else if(['/api/admin/users','/api/admin/orders','/api/admin/payments'].includes(path))json={items:[],total:0};
  else if(path==='/api/collection/status')json={jobsEnabled:false,schedulerOnline:false};
  else if(path==='/api/admin/data-recovery'){reads++;json=report();}
  else if(path==='/api/admin/data-recovery/apply'){
   const body=req.postDataJSON();keys.push(body.requestKey);assert.equal(body.snapshot,snapshot);assert.equal(body.limit,100);
   if(!failed){failed=true;return route.fulfill({status:503,json:{title:'Kết nối gián đoạn'}});}restored=true;json={snapshot,restored:10,skipped:0,remaining:0,auditId:1,replayed:true};
  }else if(path==='/api/threads/hackernews%3At3_101/refresh'||path==='/api/threads/hackernews:t3_101/refresh'){
   const body=req.postDataJSON();assert.equal(body.maxNewComments,50);assert.equal(body.maxRequests,10);json={id:'run-test',replayed:false};
  }else if(path==='/api/runs/run-test/resume'){const body=req.postDataJSON();assert.equal(body.maxRequests,20);assert.equal(body.maxComments,70);json={id:'run-test'};}
  else if(path==='/api/runs/run-test')json={state:'Partial',errorCode:'RequestBudget',requestCount:10,maxComments:70,maxRequests:10};
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#account');await page.waitForFunction(()=>typeof businessReady!=='undefined'&&businessReady);await page.evaluate(()=>showPage('sources'));
 const panel=page.locator('#data-recovery');await panel.waitFor();assert.equal(reads,0);await panel.locator(':scope > summary').click();await panel.getByText('10 nội dung khớp và đủ điều kiện',{exact:true}).waitFor();
 assert.equal(await panel.locator('img').count(),0);assert.equal(await panel.getByRole('button',{name:'Crawl lại bài',exact:true}).nth(1).isDisabled(),true);
 await panel.getByRole('button',{name:'Khôi phục tối đa 100 nội dung',exact:true}).click();await panel.getByText('Kết nối gián đoạn',{exact:false}).waitFor();
 await panel.getByRole('button',{name:'Khôi phục tối đa 100 nội dung',exact:true}).click();await panel.getByText('Đã ghi đợt này trước đó',{exact:false}).waitFor();assert.equal(keys[0],keys[1]);
 assert.equal(await panel.getByRole('button',{name:'Khôi phục tối đa 100 nội dung',exact:true}).isDisabled(),true);
 await panel.getByRole('button',{name:'Crawl lại bài',exact:true}).first().click();await panel.getByText('Partial · RequestBudget',{exact:false}).waitFor();
 await panel.getByRole('button',{name:'Xem trạng thái',exact:true}).first().click();await panel.getByRole('button',{name:'Tiếp tục · thêm 10 request',exact:true}).first().click();await panel.getByText('Đã tiếp tục cùng cursor',{exact:false}).waitFor();await panel.getByText('20 đợt khôi phục gần nhất',{exact:true}).click();await panel.getByText('Receipt 1',{exact:false}).waitFor();
 fs.mkdirSync('artifacts/ui-check/data-recovery',{recursive:true});await panel.screenshot({path:'artifacts/ui-check/data-recovery/light.png'});
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');await panel.screenshot({path:'artifacts/ui-check/data-recovery/dark.png'});
 await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.querySelector('#studio-sidebar').getBoundingClientRect().right<=1);await panel.scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:'artifacts/ui-check/data-recovery/mobile.png'});
 assert.deepEqual(errors,[]);assert.ok(writes.every(p=>p==='/api/admin/data-recovery/apply'||p.includes('/refresh')||p.includes('/resume')));console.log('PASS lazy recovery, escaped metadata, guarded roots, stable retry key, replay, bounded recrawl/resume/status/history, CSRF, theme/mobile, no AI writes');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
