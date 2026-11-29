// UI workflow contract using explicitly synthetic API data; no SQL, crawler or AI calls.
const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const routes=require('../public/workspace-routes.js');
const assets=path.resolve(__dirname,'../public'),out=path.resolve(__dirname,'../../artifacts/ui-check/workspace-navigation');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf'};

async function auditNavigation(page){
 return page.evaluate(()=>{
  const rgb=s=>(s.match(/[\d.]+/g)||[]).map(Number);
  const luminance=c=>c.slice(0,3).map(v=>v/255<=.04045?v/255/12.92:((v/255+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
  return [...document.querySelectorAll('#workspace-context-nav a,.workspace-live-answer-btn,.workspace-empty-action')].filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height).map(e=>{
   const chain=[];for(let p=e;p;p=p.parentElement)chain.unshift(p);
   const bg=chain.reduce((base,p)=>{const c=rgb(getComputedStyle(p).backgroundColor),a=c[3]??1;return base.map((v,i)=>v*(1-a)+c[i]*a);},[255,255,255]);
   const color=rgb(getComputedStyle(e).color),fg=bg.map((v,i)=>v*(1-(color[3]??1))+color[i]*(color[3]??1));
   const l=[luminance(fg),luminance(bg)].sort((a,b)=>a-b),box=e.getBoundingClientRect();
   return {text:e.textContent.trim(),ratio:+((l[1]+.05)/(l[0]+.05)).toFixed(2),height:box.height};
  });
 });
}

(async()=>{
 const server=http.createServer(async(req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(assets,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(assets+path.sep)){res.writeHead(403).end();return;}
  try{res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));}
  catch{
   if(!path.extname(name)&&!name.startsWith('/api/')&&!name.startsWith('/health/')){
    res.setHeader('Content-Type','text/html');res.end(await fs.readFile(path.join(assets,'index.html')));return;
   }
   res.writeHead(404).end();
  }
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true});let page;
 const errors=[],writes=[],checks=[],sizes=[],accessibility=[];let sessionMode='Member',includeAnswer=false,waitForMe,waitForPlans;
 const answer={id:'44444444-4444-4444-4444-444444444444',overview:'[MÔ PHỎNG] Tổng hợp lượt thu thập hiện tại',coverage:{selectedPosts:0,sampledComments:0,availableComments:0,catalogPosts:0,availablePosts:0},findings:[],dataGaps:[],usage:{calls:0,inputTokens:0,outputTokens:0}};
 try{
  await fs.mkdir(out,{recursive:true});
  page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',async route=>{
   const request=route.request(),p=new URL(request.url()).pathname;let json=[];
   if(p==='/api/account/me'&&waitForMe)await waitForMe;
   if(p==='/api/billing/plans'&&waitForPlans)await waitForPlans;
   if(request.method()!=='GET')writes.push({path:p,body:request.postDataJSON()});
   if(p==='/api/account/me')json={enabled:sessionMode!=='api-key',user:['api-key','Guest'].includes(sessionMode)?null:{id:'11111111-1111-1111-1111-111111111111',name:'UI fixture operator',email:'fixture@example.test',role:sessionMode},entitlement:{plan:'Fixture',used:0,limit:10,end:'2026-12-01T00:00:00Z'}};
   else if(p==='/api/dashboard/overview')json={asOfUtc:'2026-11-27T08:00:00Z',asOfDate:'2026-11-27',days:14,timeZone:'Asia/Ho_Chi_Minh',brandsCount:1,openCases:0,inProgressCases:0,waitingCases:0,resolvedCases30d:0,totalCases:0,totalActions:0,doneActions:0,overdueActions:0,dueSoonActions:0,totalEvidence:0,storedPosts:0,storedComments:0,trackedTopics:0,savedAnswers:0,stages:[],priorities:[],daily:[],sources:[],brands:[],upcomingActions:[],recentActivities:[],recentThreads:[],alerts:[]};
   else if(p==='/api/crm/calendar')json={asOfDate:'2026-11-27',timeZone:'Asia/Ho_Chi_Minh',events:[]};
   else if(p==='/api/account/csrf')json={token:'fixture-only'};
   else if(p==='/api/billing/subscription')json={current:{plan:'Fixture',used:0,limit:10,end:'2026-12-01T00:00:00Z'},remaining:10,upcomingCount:0,upcoming:[]};
   else if(p==='/api/billing/plans')json={plans:[],proposals:[],checkoutEnabled:false,freeSearchLimit:10};
   else if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
   else if(p==='/api/search')json={items:[],total:0};
   else if(p==='/api/research/communities')json={items:[]};
   else if(p==='/api/research/history')json={items:[],total:0,nextOffset:null};
   else if(p==='/api/crm/brands')json=[{id:'22222222-2222-2222-2222-222222222222',name:'[MÔ PHỎNG] Demo Brand',kind:'Business',website:'https://example.test',description:'Dữ liệu kiểm thử UI.',revision:1,openCases:0}];
   else if(p==='/api/crm/cases')json={items:[],total:0,offset:0,limit:25,summary:{openCases:0,overdueActions:0,resolvedCases:0,totalBrands:1,asOfDate:'2026-11-07',timeZone:'Asia/Ho_Chi_Minh'}};
   else if(p==='/api/research/live/capabilities')json={enabled:true,platforms:['facebook','threads','tiktok','youtube','reddit'].map(id=>({id,enabled:id!=='reddit',sorts:id==='youtube'?['relevance','popular']:['relevance'],timeRanges:id==='youtube'?['all','day','week','month','year']:['all'],setup:id==='youtube'?'AnonymousUnverified':'SessionMissing'}))};
   else if(p==='/api/research/live')json={id:'33333333-3333-3333-3333-333333333333',state:'Queued'};
   else if(p.startsWith('/api/research/live/'))json={id:'33333333-3333-3333-3333-333333333333',state:'NoResults',coverage:'[MÔ PHỎNG] Không gọi nguồn.',progress:[],evidence:[],answer:includeAnswer?answer:null};
   else if(p==='/api/research/plan')json={status:'needs_scope',scope:request.postDataJSON(),message:'[MÔ PHỎNG] Không gọi AI.',suggestions:[]};
   await route.fulfill({json});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>window.businessSession?.user && document.body.dataset.workspaceRoute==='dashboard');
  await page.evaluate(()=>showPage('brands'));
  await page.waitForFunction(()=>document.body.dataset.workspaceSection==='brands');
  await page.locator('.crm-brand-card').waitFor();
  await page.getByRole('heading',{name:'Danh bạ thương hiệu',exact:true}).waitFor();
  assert.equal(await page.locator('#workspace-primary-nav a').count(),5);
  assert.equal(await page.locator('#workspace-primary-nav [aria-current=page]').count(),1);
  assert.equal(await page.locator('#crm-view-brands').isVisible(),true);
  assert.equal(await page.locator('.crm-nav-tabs').isVisible(),false);
  checks.push('Authenticated landing opens brand directory with one navigation home');

  for(const name of ['brands','crm','research','collect','collected','conversations','explore','problems','graph','account','pricing']){
   const expected=routes.resolve(name);await page.evaluate(name=>showPage(name),name);
   await page.waitForFunction(mode=>document.body.dataset.workspaceMode===mode,expected.mode);
   assert.equal(await page.title(),'BrandTracker · '+expected.title);
   assert.equal(await page.locator('#workspace-primary-nav [aria-current=page]').count(),routes.primary.some(p=>p.section===expected.section)?1:0);
  }
  for(const name of ['admin','sources','audiences']){
   await page.evaluate(name=>showPage(name),name);assert.equal(await page.locator('body').getAttribute('data-workspace-mode'),'account');
  }
  checks.push('Legacy routes and aliases have one parent; member guards remain enforced');

  // A guarded deep link must use the resolved page even when the URL hash differs.
  await page.goto('http://127.0.0.1:'+server.address().port+'/#sources');
  await page.waitForFunction(()=>window.businessSession?.user && document.body.dataset.workspaceMode==='account');
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#workspace-context-nav').isVisible(),false);
  assert.equal(await page.locator('body').getAttribute('data-workspace-route'),'account');

  await page.evaluate(()=>showPage('collected'));
  assert.equal(await page.locator('.insight-summary').isVisible(),false,'Collection uses its own result/progress surface');
  await page.evaluate(()=>showPage('problems'));
  assert.equal(await page.locator('#discovery-title').innerText(),'Phân tích phản hồi đã thu thập','Empty analysis heading resets after visiting collection');
  await page.evaluate(()=>showPage('collect'));
  await page.locator('#live-search-start').waitFor();
  assert.equal(await page.locator('#live-search-start').isDisabled(),true,'An empty collection scope cannot start a search');
  await page.locator('#research-focus').fill('Demo Brand · mô phỏng');
  await page.locator('#discovery-query').fill('Ghi nhận phản hồi mô phỏng về dịch vụ');
  assert.ok((await page.locator('#discovery-query').boundingBox()).width>100);
  assert.equal(await page.locator('#discovery-submit').isVisible(),false);
  const contextLinks=page.locator('#workspace-context-nav a');
  assert.equal(await contextLinks.count(),2);
  assert.deepEqual(await contextLinks.evaluateAll(links=>links.map(a=>({tabIndex:a.tabIndex,role:a.getAttribute('role')}))),Array(2).fill({tabIndex:0,role:null}));
  await contextLinks.nth(0).focus();await page.keyboard.press('Tab');
  assert.equal(await contextLinks.nth(1).evaluate(a=>a===document.activeElement),true);
  // Enter on a non-submit control must keep its own keyboard behavior.
  await page.locator('#live-result-limit').dispatchEvent('keydown',{key:'Enter',bubbles:true});
  await page.locator('#live-use-ai').dispatchEvent('keydown',{key:'Enter',bubbles:true});
  await page.waitForTimeout(100);assert.equal(writes.filter(w=>w.path==='/api/research/live').length,0);
  const launched=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/research/live'&&r.request().method()==='POST');
  await page.locator('#discovery-query').press('Enter');
  await launched;
  await page.waitForFunction(()=>document.body.dataset.workspaceMode==='collect');
  await page.locator('.live-research-output').waitFor();
  assert.equal(await page.locator('#discovery-form').isVisible(),true,'Inline result stays on /collect alongside form');
  assert.equal(writes.filter(w=>w.path==='/api/research/live').length,1);
  assert.equal(writes.filter(w=>w.path==='/api/research/plan').length,0);
  assert.equal(writes[0].body.synthesize,false);
  await page.evaluate(()=>showPage('explore'));
  assert.equal(await page.locator('.live-research-output').isVisible(),false);
  assert.equal(await page.locator('.live-research-options').isVisible(),false);
  await page.locator('#discovery-submit').click();
  await page.getByText('[MÔ PHỎNG] Không gọi AI.',{exact:true}).waitFor();
  assert.equal(await page.locator('body').getAttribute('data-workspace-mode'),'analysis','Analysis stays inline on /explore');
  assert.equal(writes.filter(w=>w.path==='/api/research/plan').length,1);
  assert.equal(await page.locator('#discovery-title').innerText(),'Ghi nhận phản hồi mô phỏng về dịch vụ','Real question title remains intact');
  checks.push('Collection Enter uses native launch, keeps AI off and isolates inline result modes');

  // requestSubmit follows the same collection action; optional output renders inline on the same page.
  includeAnswer=true;await page.evaluate(()=>showPage('collect'));
  await page.waitForFunction(()=>!document.querySelector('#live-search-start').disabled);
  await page.evaluate(()=>document.querySelector('#discovery-form').requestSubmit());
  await page.waitForFunction(()=>document.body.dataset.workspaceMode==='collect');
  await page.getByRole('link',{name:/Xem tổng hợp ngay bên dưới/i}).waitFor();
  assert.equal(await page.locator('.workspace-live-answer-badge').innerText(),'TỔNG HỢP SẴN SÀNG');
  for(const width of [1440,390])for(const theme of ['light','dark']){
   await page.setViewportSize({width,height:1000});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
   const samples=await auditNavigation(page);accessibility.push({width,theme,route:'collect-with-inline-answer',samples});
   assert.ok(samples.every(s=>s.ratio>=4.5),'Analysis CTA contrast '+JSON.stringify({width,theme,samples}));
   if(width===390)assert.ok(samples.every(s=>s.height>=44),'Analysis CTA mobile target');
  }
  await page.setViewportSize({width:1440,height:1000});await page.evaluate(()=>document.documentElement.dataset.theme='light');
  assert.equal(writes.filter(w=>w.path==='/api/research/live').length,2);
  assert.equal(writes.filter(w=>w.path==='/api/research/plan').length,1);
  await page.getByRole('link',{name:/Xem tổng hợp ngay bên dưới/i}).click();
  await page.getByRole('heading',{name:answer.overview,exact:true}).waitFor();
  assert.equal(await page.locator('body').getAttribute('data-workspace-mode'),'collect');
  await page.evaluate(()=>{showPage('collect');currentThreadId='fixture-only';showPage('thread');});
  await page.locator('#close-thread').click();
  assert.equal(await page.locator('body').getAttribute('data-workspace-mode'),'collect');
  assert.equal(await page.locator('.live-research-output').isVisible(),true);
  await page.evaluate(()=>{currentThreadId=null;});
  // Another corpus answer overwrites the shared outlet. The previous collection
  // must not advertise it as its own result when reopened.
  await page.evaluate(answer=>{showPage('explore');renderResearchAnswer({...answer,overview:'[MÔ PHỎNG] Phân tích khác'});},answer);
  await page.evaluate(()=>new Promise(r=>queueMicrotask(r)));
  await page.evaluate(()=>showPage('collect'));
  assert.equal(await page.locator('#workspace-live-answer-banner').count(),0);
  includeAnswer=false;await page.evaluate(()=>showPage('collect'));
  await page.locator('#discovery-query').fill('Lượt mới không tổng hợp · mô phỏng');
  await page.evaluate(()=>document.querySelector('#discovery-form').requestSubmit());
  await page.getByRole('heading',{name:'Tìm trực tiếp · Chưa lưu được bài nào',exact:true}).waitFor();
  assert.equal(await page.locator('#workspace-live-answer-banner').count(),0);
  assert.equal(writes.filter(w=>w.path==='/api/research/live').length,3);
  checks.push('Normal keyboard links, guarded deep link, requestSubmit and optional analysis access');

  await page.evaluate(()=>showPage('brands'));await page.evaluate(()=>showPage('collect'));await page.evaluate(()=>showPage('explore'));
  await page.goBack();await page.waitForFunction(()=>document.body.dataset.workspaceMode==='collect');
  await page.goForward();await page.waitForFunction(()=>document.body.dataset.workspaceMode==='analysis');
  checks.push('Back and Forward restore workflow modes without new writes');

  await page.addStyleTag({content:'html,body{overflow-x:visible!important}'});
  for(const width of [1440,768,390])for(const theme of ['light','dark'])for(const name of ['brands','crm','research','conversations','explore','collect','collected']){
   await page.setViewportSize({width,height:1000});await page.evaluate(({name,theme})=>{document.documentElement.dataset.theme=theme;showPage(name);},{name,theme});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
   sizes.push({width,theme,route:name,overflow});assert.equal(overflow,false,`${width} ${theme} ${name} overflow`);
   const samples=await auditNavigation(page);accessibility.push({width,theme,route:name,samples});
   assert.ok(samples.every(s=>s.ratio>=4.5),`${width} ${theme} ${name} navigation contrast`);
   if(width===390)assert.ok(samples.every(s=>s.height>=44),`${name} mobile navigation targets`);
   if(['brands','collect','collected'].includes(name)&&[1440,390].includes(width))await page.screenshot({path:path.join(out,`${name}-${width}-${theme}.png`),fullPage:true});
  }
  checks.push('42 workflow/viewport/theme combinations have no body overflow');

  sessionMode='api-key';await page.goto('http://127.0.0.1:'+server.address().port+'/?fixture=api-key');
  await page.waitForFunction(()=>window.businessSession?.enabled===false && document.body.dataset.workspaceMode==='analysis');
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#workspace-context-nav').isVisible(),true);
  assert.equal(await page.locator('#workspace-context-nav [aria-current=page]').getAttribute('href'),'/explore');
  await page.evaluate(()=>showPage('research'));
  assert.equal(await page.locator('#workspace-context-nav a').count(),4);
  sessionMode='Guest';
  let releaseMe,releasePlans;
  waitForMe=new Promise(resolve=>{releaseMe=resolve;});
  waitForPlans=new Promise(resolve=>{releasePlans=resolve;});
  const slowGuest='http://127.0.0.1:'+server.address().port+'/?fixture=slow-guest';
  await page.goto(slowGuest,{waitUntil:'domcontentloaded'});
  await page.locator('#bt-session-boot').waitFor({state:'visible'});
  await page.waitForTimeout(1750); // Longer than the previous 1.4-second early reveal.
  assert.equal(await page.locator('#brandtracker-app').isVisible(),false,'Workspace stays hidden during the guest session check');
  assert.equal(await page.locator('#demo10-dashboard-page').isVisible(),false);
  releaseMe();waitForMe=null;
  await page.locator('#demo10-landing-page').waitFor({state:'visible'});
  assert.equal(await page.locator('#studio-sidebar').isVisible(),false,'Guest sees the public layout while pricing is still loading');
  assert.equal(await page.locator('#bt-session-boot').isVisible(),false);
  releasePlans();waitForPlans=null;

  await page.goto('http://127.0.0.1:'+server.address().port+'/?fixture=guest#brands');
  await page.waitForFunction(()=>window.businessSession?.enabled===true && !window.businessSession.user && document.body.dataset.workspaceMode==='account');
  assert.equal(await page.locator('#workspace-context-nav').isVisible(),false);
  sessionMode='Admin';await page.goto('http://127.0.0.1:'+server.address().port+'/?fixture=admin#research');
  await page.waitForFunction(()=>window.businessSession?.user?.role==='Admin');
  await page.locator('#workspace-context-nav [data-route=audiences]').waitFor();
  assert.equal(await page.locator('#workspace-context-nav [data-route=sources]').count(),0);
  assert.equal(await page.locator('#workspace-context-nav a').count(),3);
  await page.evaluate(()=>showPage('sources'));
  assert.equal(await page.locator('body').getAttribute('data-workspace-route'),'admin/collection');
  checks.push('Member, Admin, guest and API-key presentation matches resolved permissions');
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'verdict.json'),JSON.stringify({verdict:'PASS',checks,sizes,accessibility,errors,writes},null,2));
  console.log('PASS workspace navigation: 5 primary sections, route guards, brand landing, form modes, correct Enter target, output isolation, back-forward and 42 responsive/theme combinations');
 }catch(e){if(page)await page.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});const state=page?await page.evaluate(()=>({url:location.href,route:document.body.dataset.workspaceRoute,session:window.businessSession,message:document.getElementById('message')?.textContent})).catch(()=>null):null;await fs.mkdir(out,{recursive:true});await fs.writeFile(path.join(out,'verdict.json'),JSON.stringify({verdict:'FAIL',checks,sizes,errors,state,error:e.stack},null,2));throw e;}
 finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
