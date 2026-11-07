const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='artifacts/topic-schedules-ui';fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 let rows=[{schedule:{id:'11111111-1111-1111-1111-111111111111',name:'Reddit bị chặn',source:'reddit',community:'startups',mode:'listing',sort:'hot',timeRange:'all',intervalMinutes:60,maxPosts:2,maxComments:20,maxRequests:30,enabled:true,nextRunUtc:'2026-10-11T00:00:00Z'},lastCheck:{state:'Failed',startedUtc:'2026-10-10T15:00:00Z',found:0,queued:0,errorCode:'PublicJsonAccessDenied'}}];
 await page.route('**/api/**',async route=>{
  const req=route.request(),u=new URL(req.url()),p=u.pathname,method=req.method();let json=[];
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
  else if(p==='/api/collection/status')json={state:'Ready',enabled:true,schedulerOnline:true,crawlerOnline:true,backlog:0,due:0,lastCheckUtc:'2026-10-10T15:00:00Z'};
  else if(p==='/api/collection/schedules'&&method==='GET')json=rows;
  else if(p==='/api/collection/schedules'&&method==='POST'){
   const body=req.postDataJSON();writes.push({method,p,body});const s={...body,id:'22222222-2222-2222-2222-222222222222',enabled:true,nextRunUtc:'2026-10-11T00:00:00Z'};
   rows.push({schedule:s,lastCheck:null});json=s;
  }else if(method==='PUT'){const body=req.postDataJSON();writes.push({method,p,body});rows[1].schedule={...rows[1].schedule,...body};return route.fulfill({status:204});}
  else if(p.endsWith('/run')){writes.push({method,p});json={state:'Queued'};}
  else if(p.endsWith('/enabled')){writes.push({method,p,body:req.postDataJSON()});rows[1].schedule.enabled=req.postDataJSON().enabled;return route.fulfill({status:204});}
  else if(p.endsWith('/checks'))json=[{state:'Failed',startedUtc:'2026-10-10T15:00:00Z',queued:0,errorCode:'NativeSearchLoginRequired'}];
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#sources');await page.getByText('Lỗi nguồn',{exact:true}).waitFor();
 assert.match(await page.locator('#schedule-engine').textContent(),/Bộ lập lịch đang hoạt động/);
 assert.match(await page.locator('#schedule-list').textContent(),/Reddit từ chối public JSON/);
 await page.locator('#schedule-form').evaluate(e=>e.closest('details').open=true);
 assert.equal(await page.locator('#schedule-mode').inputValue(),'topic');assert.equal(await page.locator('#schedule-source').inputValue(),'youtube');
 await page.locator('#schedule-source').selectOption('threads');assert.equal(await page.locator('#schedule-time option').count(),1);
 assert.deepEqual(await page.locator('#schedule-sort option').evaluateAll(xs=>xs.map(x=>x.value)),['relevance','recent']);
 await page.locator('#schedule-source').selectOption('youtube');await page.locator('#schedule-name').fill('Ý tưởng <img src=x onerror=alert(1)>');
 await page.locator('#schedule-query').fill('sinh viên IT tìm việc');await page.locator('#schedule-sort').selectOption('popular');await page.locator('#schedule-time').selectOption('day');await page.locator('#schedule-interval').selectOption('60');
 await page.locator('#schedule-save').click();await page.locator('.schedule-card').nth(1).waitFor();
 assert.equal(writes[0].body.mode,'topic');assert.equal(writes[0].body.query,'sinh viên IT tìm việc');assert.equal(writes[0].body.timeRange,'day');assert.equal(writes[0].body.intervalMinutes,60);
 assert.equal(await page.locator('#schedule-list img').count(),0);
 const card=page.locator('.schedule-card').nth(1);await card.getByRole('button',{name:'Chỉnh lịch',exact:true}).click();
 assert.equal(await page.locator('#schedule-query').isDisabled(),true);assert.equal(await page.locator('#schedule-source').isDisabled(),true);
 await page.locator('#schedule-interval').selectOption('1440');await page.locator('#schedule-save').click();await page.waitForFunction(()=>document.querySelectorAll('.schedule-card')[1]?.textContent.includes('mỗi ngày'));
 assert.equal(writes[1].method,'PUT');assert.equal(writes[1].body.intervalMinutes,1440);
 await card.getByRole('button',{name:/Chạy ngay lịch/}).click();await page.waitForFunction(()=>document.querySelector('#schedule-status').textContent.includes('Đã yêu cầu kiểm tra lịch'));
 await card.getByRole('button',{name:'Xem lịch sử',exact:true}).click();await card.getByText(/Nền tảng yêu cầu đăng nhập trên server/).waitFor();
 await card.getByRole('button',{name:'Tắt lịch '+rows[1].schedule.name,exact:true}).click();await card.getByText('Đã tắt',{exact:true}).waitFor();assert.equal(await card.getByRole('button',{name:/Chạy ngay lịch/}).isDisabled(),true);
 await page.locator('#schedule-form').evaluate(e=>e.closest('details').open=true);await page.locator('#schedule-mode').selectOption('listing');await page.locator('#schedule-source').selectOption('reddit');assert.equal(await page.locator('#schedule-community').isDisabled(),false);
 assert.equal(await page.locator('#schedule-query').isVisible(),false);
 await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await page.screenshot({path:out+'/schedules-light.png',fullPage:true});await page.locator('#theme-toggle').click();await page.screenshot({path:out+'/schedules-dark.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.querySelector('#studio-sidebar').getBoundingClientRect().right<=0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/schedules-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);console.log('PASS topic schedule, platform filters, hourly/daily cadence, edit, run now, source failure, pause, XSS, mobile and themes');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
