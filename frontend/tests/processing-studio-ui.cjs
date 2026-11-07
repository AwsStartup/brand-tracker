const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='artifacts/processing-studio-ui';fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 let release,phase=0,polls=0;const gate=new Promise(r=>release=r);
 const source='<img src=x onerror=alert(1)> Tôi mất hai giờ mỗi ngày để đối soát đơn hàng. Khách đổi số lượng nhưng các ca làm không biết. 👩🏽‍💻';
 const stages=['retrieval','selection','synthesis','verification'],titles=['Truy hồi hội thoại phù hợp','Chọn bài & sàng lọc comment','Tổng hợp từ bằng chứng','Kiểm chứng kết luận và trích dẫn'];
 const answer={id:'11111111-1111-1111-1111-111111111111',status:'limited',overview:'[MÔ PHỎNG] Bằng chứng về đối soát đơn',plan:{scope:{mode:'startup'}},coverage:{selectedPosts:1,sampledComments:2,availableComments:5,catalogPosts:1,availablePosts:1},findings:[],dataGaps:[],usage:{calls:3,inputTokens:1200,outputTokens:100},asOfUtc:new Date().toISOString(),replayed:false};
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;let json=[];if(req.method()==='POST')writes.push(p);
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/status')json={sources:[],intelligence:{configured:true}};
  else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/research/plan')json={status:'ready',scope:req.postDataJSON(),suggestions:[]};
  else if(p==='/api/research/answers'){await gate;json=answer;}
  else if(p==='/api/research/progress'){polls++;json={state:'Running',stage:stages[phase],title:titles[phase],calls:phase,embeddings:phase>0?1:0,tokens:phase*400,startedUtc:new Date().toISOString(),items:[{id:'p',kind:'Post',source:'reddit-archive',text:'[MÔ PHỎNG] Người bán hàng quản lý đơn như thế nào?',state:'Context'},{id:'c',kind:'Comment',source:'reddit-archive',text:source,state:'Context'}]};}
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#explore');await page.locator('#discovery-query').fill('Cửa hàng nhỏ gặp khó khăn gì khi đối soát đơn hàng?');await page.locator('#research-focus').fill('Cửa hàng nhỏ');
 await page.locator('#discovery-submit').click();await page.locator('.processing-studio[data-stage=retrieval]').waitFor();
 await page.waitForFunction(text=>document.querySelector('.processing-line:last-child p')?.textContent===text,source);
 assert.equal(await page.locator('.processing-studio img,.processing-studio script').count(),0);assert.equal(await page.locator('#discovery-submit').isDisabled(),true);
 const liveLoops=()=>page.evaluate(()=>gsap.globalTimeline.getChildren().filter(t=>t.repeat()===-1&&!t.paused()).length);
 assert.ok(await liveLoops()>=3,'orbit, pulse and beam are moving');assert.equal(await page.locator('.processing-studio [role=progressbar]').count(),0,'no fabricated percentage');
 const seen=polls;await page.waitForTimeout(1400);assert.equal(await page.locator('.processing-line').count(),2,'unchanged source is not replayed each poll');assert.ok(polls>seen);
 phase=1;await page.locator('.processing-studio[data-stage=selection]').waitFor();phase=2;await page.locator('.processing-studio[data-stage=synthesis]').waitFor();
 assert.match(await page.locator('.processing-stats').innerText(),/2 lượt gọi AI/);await page.screenshot({path:out+'/search-light.png'});
 await page.locator('#theme-toggle').click();await page.screenshot({path:out+'/search-dark.png'});
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('.processing-studio').dataset.motion==='paused');assert.equal(await liveLoops(),0);
 assert.equal(await page.locator('.processing-line:last-child p').textContent(),source,'reduced motion keeps full text');
 await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForFunction(()=>document.querySelector('.processing-studio').dataset.motion==='running');assert.ok(await liveLoops()>=3,'motion resumes after preference change');
 await page.evaluate(()=>showPage('conversations'));await page.waitForFunction(()=>document.querySelector('.processing-studio').dataset.motion==='paused');
 await page.waitForTimeout(200);const beforeHidden=polls;await page.waitForTimeout(1600);assert.equal(polls,beforeHidden,'offscreen polling pauses');
 await page.evaluate(()=>showPage('problems'));phase=3;await page.locator('.processing-studio[data-stage=verification]').waitFor();
 await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.querySelector('#studio-sidebar').getBoundingClientRect().right<=0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/search-mobile.png',fullPage:true});
 release();await page.getByText(answer.overview,{exact:true}).waitFor();assert.equal(await page.locator('.processing-studio').count(),0);
 assert.equal(await liveLoops(),0,'infinite tweens are disposed after response');assert.deepEqual(writes,['/api/research/plan','/api/research/answers']);
 assert.deepEqual(errors,[]);console.log('PASS real stages/source text, Unicode typing, no HTML or fake percent, no duplicate replay, pause/resume, reduced motion, cleanup, one AI submit, themes and mobile');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
