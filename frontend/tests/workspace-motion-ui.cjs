// Observed search/reader state with delayed synthetic APIs; no external source or AI calls.
const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const assets=path.resolve(__dirname,'../public'),out=path.resolve(__dirname,'../../artifacts/ui-check/workspace-motion');
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const stamp='2026-11-07T08:00:00Z',postId='youtube:v_abcdefghijk';
const post={id:postId,postId,kind:'Post',source:'fixture',title:'[MÔ PHỎNG] Hội thoại mẫu',body:'Nội dung mô phỏng để kiểm tra trạng thái tải.',community:'Nhóm mô phỏng',commentCount:0,contextAvailable:true,createdUtc:stamp,sourceScore:0};
(async()=>{
 await fs.mkdir(out,{recursive:true});const server=http.createServer(async(req,res)=>{const name=new URL(req.url,'http://localhost').pathname,file=path.resolve(assets,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(assets+path.sep)){res.writeHead(403).end();return;}try{res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.ttf':'font/ttf'})[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true});let page;
 const errors=[],writes=[],checks=[],barriers=[];const pending=new Map();let readerGate=null,searchError=false,searchEmpty=false;
 try{
  page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'no-preference'});page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;let json=[];
   if(req.method()!=='GET')writes.push(p);
   if(p==='/api/account/me')json={enabled:true,user:{id:'11111111-1111-1111-1111-111111111111',name:'[MÔ PHỎNG] Motion QA',email:'motion@example.test',role:'Member'},entitlement:{plan:'Fixture',used:0,limit:10,end:'2026-12-01T00:00:00Z'}};
   else if(p==='/api/billing/subscription')json={current:{plan:'Fixture',used:0,limit:10,end:'2026-12-01T00:00:00Z'},remaining:10,upcomingCount:0,upcoming:[]};
   else if(p==='/api/billing/plans')json={plans:[],proposals:[],freeSearchLimit:10,checkoutEnabled:false};
   else if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
   else if(p==='/api/research/communities')json={items:[]};
   else if(p==='/api/search'){
    const query=u.searchParams.get('q')||'',barrier=pending.get(query);if(barrier){barrier.ready.resolve();await barrier.release.promise;}
    if(searchError)return route.fulfill({status:503,json:{title:'[MÔ PHỎNG] Tìm kiếm tạm gián đoạn.'}});
    json={items:searchEmpty?[]:[{...post,title:query?'[MÔ PHỎNG] '+query:post.title}],total:searchEmpty?0:1};
   }
   else if(p==='/api/crm/brands')json=[];
   else if(p==='/api/crm/cases')json={items:[],total:0,offset:0,limit:25,summary:{openCases:0,overdueActions:0,resolvedCases:0,totalBrands:0,asOfDate:'2026-11-07',timeZone:'Asia/Ho_Chi_Minh'}};
   else if(p.endsWith('/comments')){if(readerGate){readerGate.ready.resolve();await readerGate.release.promise;}json={post,comments:[],offset:0,totalComments:0,nextOffset:null,metrics:{comments:0}};}
   else if(p.endsWith('/intelligence'))json={status:'NotAnalyzed',problems:[],run:null};
   else if(p.endsWith('/problem-graph'))json={nodes:[],edges:[]};
   else if(p.endsWith('/comment-quality'))json={observed:0,concreteCandidates:0,contextMissing:0,repeatedComments:0,items:[],nextOffset:null,snapshot:'fixture'};
   await route.fulfill({json});
  });
  const base='http://127.0.0.1:'+server.address().port;
  await page.goto(base+'/#conversations');await page.waitForFunction(()=>businessReady&&window.BrandTrackerMotion);await page.locator('.conversation-card').waitFor();
  function hold(query){const b={ready:deferred(),release:deferred()};pending.set(query,b);barriers.push(b);return b;}
  async function search(text){await page.locator('#query').fill(text);await page.locator('#search-form').evaluate(f=>f.requestSubmit());}
  const old=hold('Kết quả cũ'),fresh=hold('Kết quả mới');await search('Kết quả cũ');await old.ready.promise;
  const motion=page.locator('#feedback-search-motion .wm-operation');await motion.waitFor();assert.equal(await motion.getAttribute('aria-busy'),'true');
  assert.equal(await motion.locator('[aria-valuenow]').count(),0,'Unknown duration has no invented percentage');assert.doesNotMatch(await motion.innerText(),/\d+\s*%/);
  assert.equal(await page.locator('#query').isEnabled(),true,'Loading animation does not block other work');
  await page.screenshot({path:path.join(out,'search-working-light.png'),fullPage:true});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>{
    const operation=document.querySelector('#feedback-search-motion .wm-operation');
    return matchMedia('(prefers-reduced-motion: reduce)').matches && operation?.dataset.motion==='paused' &&
      operation.getAnimations({subtree:true}).every(animation=>animation.playState!=='running');
  });
  assert.match(await motion.innerText(),/Đang tìm phản hồi/);await page.emulateMedia({reducedMotion:'no-preference'});
  await search('Kết quả mới');await fresh.ready.promise;assert.equal(await motion.count(),1,'One operation per host');
  old.release.resolve();await page.waitForTimeout(100);assert.equal(await motion.getAttribute('aria-busy'),'true','Old response cannot end the current operation');
  fresh.release.resolve();await page.getByRole('heading',{name:'[MÔ PHỎNG] Kết quả mới',exact:true}).waitFor();assert.equal(await motion.count(),0);
  checks.push('Observed loading, reduced motion, input remains usable, one session per host and old response isolation');
  const leaving=hold('Rời trang khi đang tải');await search('Rời trang khi đang tải');await leaving.ready.promise;await motion.waitFor();
  await page.evaluate(()=>showPage('brands'));assert.equal(await page.locator('.wm-operation').count(),0,'Route change disposes the visual session');
  leaving.release.resolve();await page.waitForTimeout(100);assert.equal(await page.locator('.wm-operation').count(),0,'Late response cannot recreate a departed session');
  await page.evaluate(()=>showPage('conversations'));searchError=true;await search('Lỗi mô phỏng');await page.getByText('[MÔ PHỎNG] Tìm kiếm tạm gián đoạn.',{exact:true}).waitFor();assert.equal(await motion.count(),0);searchError=false;
  searchEmpty=true;await search('Không có dữ liệu mô phỏng');await page.waitForFunction(()=>document.getElementById('result-count').textContent.startsWith('0 '));assert.equal(await motion.count(),0);searchEmpty=false;
  checks.push('Route disposal, late response, error and empty state all end the operation');
  readerGate={ready:deferred(),release:deferred()};barriers.push(readerGate);
  await page.evaluate(postId=>{window.__readerPromise=openThread(postId);},postId);await readerGate.ready.promise;await page.locator('#thread-loading-motion .wm-operation').waitFor();
  await page.evaluate(()=>showPage('conversations'));assert.equal(await page.locator('#thread-loading-motion .wm-operation').count(),0);readerGate.release.resolve();await page.evaluate(()=>window.__readerPromise);readerGate=null;
  checks.push('Reader loading follows its actual request and clears on navigation');
  await page.evaluate(()=>{
   const s=BrandTrackerMotion.begin(document.getElementById('feedback-search-motion'),{title:'<img src=x onerror=window.__wmXss=1>',description:'Mẫu kiểm thử an toàn'});
   window.__motionSession=s;
  });
  assert.equal(await page.locator('#feedback-search-motion img').count(),0);assert.equal(await page.evaluate(()=>window.__wmXss),undefined);
  await page.evaluate(()=>{businessSession={...businessSession,user:{...businessSession.user,id:'22222222-2222-2222-2222-222222222222'}};showPage('conversations');});
  assert.equal(await page.locator('.wm-operation').count(),0,'Actor change clears operation state');
  for(const width of [1440,768,390])for(const theme of ['light','dark']){
   await page.setViewportSize({width,height:1000});await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;window.__motionSession=BrandTrackerMotion.begin(document.getElementById('feedback-search-motion'),{title:'Đang tìm phản hồi',description:'Dữ liệu mô phỏng cho kiểm tra trạng thái tải.'});},theme);
   if(width<=760)await page.waitForFunction(()=>document.getElementById('studio-sidebar').getBoundingClientRect().right<=1);
   await page.waitForFunction(()=>!document.getAnimations().some(a=>a instanceof CSSTransition&&a.playState==='running'));
   const box=await page.locator('.wm-operation').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
   if(width===390&&theme==='dark')await page.screenshot({path:path.join(out,'search-working-mobile-dark.png'),fullPage:true});
   await page.evaluate(()=>{__motionSession.finish({state:'cancelled',title:'Đã dừng hiển thị'});});assert.equal(await page.locator('.wm-operation').getAttribute('aria-busy'),'false');
   assert.equal(await page.locator('.wm-operation').evaluate(e=>e.getAnimations({subtree:true}).filter(a=>a.playState==='running').length),0);
   await page.evaluate(()=>{__motionSession.dispose();__motionSession.dispose();BrandTrackerMotion.disposeAll();});assert.equal(await page.locator('.wm-operation').count(),0);
  }
  checks.push('Safe text rendering, actor cleanup, idempotent disposal and six responsive/theme combinations');
  // A terminal operation still occupies its host until explicitly replaced/disposed.
  await page.evaluate(()=>{window.__motionSession=BrandTrackerMotion.begin('#feedback-search-motion',{title:'Lượt cũ'});__motionSession.finish();window.__motionSession=BrandTrackerMotion.begin('#feedback-search-motion',{title:'Lượt mới'});});
  assert.equal(await motion.count(),1,'Finished session is replaced without duplicate DOM');
  await page.evaluate(()=>{businessSession={...businessSession,user:null};showPage('conversations');});
  assert.equal(await motion.count(),0,'Logout disposes the prior actor operation');
  // Observe pause/resume on the actual CSS animations, including offscreen state.
  await page.evaluate(()=>{businessSession={...businessSession,user:{id:'11111111-1111-1111-1111-111111111111',name:'[MÔ PHỎNG] Motion QA',role:'Member'}};showPage('conversations');});
  await page.setViewportSize({width:1440,height:1000});
  await page.evaluate(()=>{window.__motionSession=BrandTrackerMotion.begin('#feedback-search-motion',{title:'Kiểm tra tiếp tục'});document.getElementById('feedback-search-motion').scrollIntoView();});
  await page.waitForFunction(()=>document.querySelector('.wm-operation')?.dataset.motion==='running');
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('.wm-operation')?.dataset.motion==='paused');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(()=>document.querySelector('.wm-operation')?.getAnimations({subtree:true}).some(a=>a.playState==='running'));
  await page.evaluate(()=>document.getElementById('feedback-search-motion').style.transform='translateY(3000px)');
  await page.waitForFunction(()=>document.querySelector('.wm-operation')?.dataset.motion==='paused');
  await page.evaluate(()=>document.getElementById('feedback-search-motion').style.transform='');
  await page.waitForFunction(()=>document.querySelector('.wm-operation')?.getAnimations({subtree:true}).some(a=>a.playState==='running'));
  await page.evaluate(()=>{__motionSession.dispose();BrandTrackerMotion.reveal(document.querySelector('[data-page=conversations] .page-heading'));BrandTrackerMotion.disposeAll();});
  assert.equal(await page.locator('[data-page=conversations] .page-heading').evaluate(e=>e.getAnimations().filter(a=>a.playState==='running').length),0,'Explicit cleanup ends finite reveal animation');
  await page.evaluate(()=>BrandTrackerMotion.reveal(document.querySelector('[data-page=conversations] .page-heading')));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>{
    const heading=document.querySelector('[data-page=conversations] .page-heading');
    return matchMedia('(prefers-reduced-motion: reduce)').matches && heading &&
      heading.getAnimations().every(animation=>animation.playState!=='running');
  });
  assert.equal(await page.locator('[data-page=conversations] .page-heading').evaluate(e=>getComputedStyle(e).opacity),'1','Cancelled reveal leaves content visible');
  checks.push('Terminal replacement, logout, reduced-motion resume, offscreen resume and finite reveal cleanup');

  assert.deepEqual(errors,[]);assert.deepEqual(writes,[],'Motion cannot submit paid/source/account mutations');
  await fs.writeFile(path.join(out,'verdict.json'),JSON.stringify({verdict:'PASS',checks,errors,writes},null,2));console.log('PASS workspace motion:',checks.join('; '));
 }catch(error){if(page)await page.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});await fs.writeFile(path.join(out,'verdict.json'),JSON.stringify({verdict:'FAIL',checks,errors,writes,error:error.stack},null,2));throw error;}
 finally{barriers.forEach(b=>b.release.resolve());await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
