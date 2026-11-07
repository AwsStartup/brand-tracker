const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const out='artifacts/processing-studio-ui';fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const id='22222222-2222-2222-2222-222222222222';let phase=0,cancel=false;
 const run=()=>({id,state:phase===2?'Cancelled':'Running',postId:'hackernews:p',observed:60,eligible:40,selected:20,processed:7,reused:2,rejected:0,providerCalls:5,embeddingCalls:3,inputTokens:1000,outputTokens:100,cancelRequested:cancel});
 await page.route('**/api/**',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname;let json=[];
  if(req.method()==='POST')writes.push(p);
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/status')json={sources:[],intelligence:{configured:true,provider:'OpenAI',model:'gpt-4o-mini'}};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p.endsWith('/intelligence'))json=phase?{status:run().state,problems:[],run:run()}:{status:'NotAnalyzed',problems:[],run:null};
  else if(p.endsWith('/problem-graph'))json={nodes:[],edges:[]};
  else if(p.endsWith('/analyses')){phase=1;json={id,state:'Queued'};}
  else if(p.endsWith('/cancel')){cancel=true;json={};}
  else if(p==='/api/analyses/'+id+'/progress')json={state:run().state,postId:'hackernews:p',stage:phase===2?'failed':cancel?'stopping':'analysis',title:phase===2?'Lượt phân tích đã dừng':cancel?'Đang dừng sau phần đã xử lý':'Trích xuất giá trị trong từng comment',processed:7,selected:20,reused:2,calls:5,embeddings:3,tokens:1100,startedUtc:new Date().toISOString(),items:phase===2?[]:[{id:'c1',kind:'Comment',source:'hackernews',text:'[MÔ PHỎNG] Tôi mất ba giờ mỗi tuần vì phải nhập lại đơn vào sổ. 👩🏽‍💻',state:'Processing'}]};
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/');await page.waitForFunction(()=>sourceStatus?.intelligence?.configured);
 await page.evaluate(async()=>{window.loadCommentQuality=()=>{};currentThreadId='hackernews:p';$('thread-title').textContent='[MÔ PHỎNG] Đối soát đơn hàng';showPage('thread');document.querySelector('.thread-analysis').open=true;await loadIntelligence(currentThreadId);});
 await page.locator('#analyze-thread').click();await page.locator('.processing-studio[data-stage=analysis]').waitFor();
 await page.waitForFunction(()=>document.querySelector('.processing-line p')?.textContent.includes('👩🏽‍💻'));
 assert.match(await page.locator('.processing-stats').innerText(),/7\/20 đơn vị · 2 dùng cache · 5 lượt gọi AI · 3 embedding/);
 assert.match(await page.locator('.processing-line-meta').innerText(),/Đang phân tích/);
 await page.screenshot({path:out+'/analysis-working.png'});
 await page.locator('#cancel-analysis').click();await page.locator('.processing-studio[data-stage=stopping]').waitFor();
 assert.equal(await page.locator('.processing-studio').getAttribute('aria-busy'),'true','cancel acknowledgement does not pretend worker has stopped');
 phase=2;await page.evaluate(()=>loadIntelligence(currentThreadId));await page.locator('.processing-studio[aria-busy=false]').waitFor();
 assert.equal(await page.evaluate(()=>gsap.globalTimeline.getChildren().filter(t=>t.repeat()===-1&&!t.paused()).length),0);
 assert.equal(await page.locator('.processing-details').getAttribute('open'),null);await page.screenshot({path:out+'/analysis-cancelled.png'});
 assert.equal(writes.filter(p=>p.endsWith('/analyses')).length,1);assert.equal(writes.filter(p=>p.endsWith('/cancel')).length,1);
 await page.evaluate(()=>showPage('conversations'));await page.waitForFunction(()=>document.querySelectorAll('.processing-studio').length===0);
 assert.deepEqual(errors,[]);console.log('PASS analysis real unit text/counters, cached units, cancel acknowledged then stopped, disposed motion, one submit and one cancel');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
