const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const tid='11111111-1111-1111-1111-111111111111',aid='22222222-2222-2222-2222-222222222222',sid='33333333-3333-3333-3333-333333333333';
 const topic={id:tid,name:'Cửa hàng nhỏ',question:'Khó khăn khi quản lý đơn?',mode:'startup',revision:1,savedAnswers:2};
 const answer={id:aid,status:'limited',overview:'Nhập đơn còn thủ công',findings:[],coverage:{selectedPosts:2,sampledComments:30},dataGaps:[],asOfUtc:'2026-10-11T00:00:00Z',topicSynthesis:{answerIds:[sid],fingerprint:'fixture'}};
 const bundle={schema_version:1,kind:'topic-evaluation-export',cases:[{answerable:null}],pairs:[{synthesis:answer}]};
 let state='ready',exportCalls=0,release;const path='/api/account/research-topics/'+tid;
 await page.route('**/api/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname;let json;
  if(req.method()!=='GET')writes.push(p);
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/account/research-topics')json=[topic];
  else if(p===path)json={topic,entries:[aid,sid].map(id=>({id,question:topic.question,state:'Complete',createdUtc:answer.asOfUtc,canOpen:true}))};
  else if(p.startsWith('/api/research/answers/'))json={...answer,id:p.split('/').pop(),topicSynthesis:p.endsWith(aid)?answer.topicSynthesis:null};
  else if(p===path+'/answers/'+aid+'/evaluation'){
   exportCalls++;if(state==='stale')return route.fulfill({status:409,json:{error:'Ngữ cảnh đã thay đổi; không thể xuất.'}});
   if(state==='delay')await new Promise(resolve=>release=resolve);json=bundle;
  }else json=[];
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#research');const download=page.getByRole('button',{name:'Xuất bộ đánh giá',exact:true});await download.waitFor();assert.equal(exportCalls,0);
 const pending=page.waitForEvent('download');await download.click();const file=await pending;
 assert.equal(file.suggestedFilename(),'topic-evaluation-'+aid+'.json');assert.deepEqual(JSON.parse(fs.readFileSync(await file.path(),'utf8')),bundle);
 await page.getByText(/Đã tải bộ đánh giá kèm nội dung nguồn/).waitFor();assert.equal(exportCalls,1);
 state='stale';await download.click();await page.getByText('Ngữ cảnh đã thay đổi; không thể xuất.',{exact:true}).waitFor();assert.equal(await download.isEnabled(),true);
 for(const theme of ['dark','light']){await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
 fs.mkdirSync('artifacts/ui-check/topic-evaluation',{recursive:true});await download.scrollIntoViewIfNeeded();await page.screenshot({path:'artifacts/ui-check/topic-evaluation/mobile.png',animations:'disabled'});
 state='delay';let downloads=0;page.on('download',()=>downloads++);await download.click();await page.waitForFunction(()=>document.querySelector('.topic-status').textContent.includes('Đang kiểm tra nguồn'));
 await page.getByRole('button',{name:'Kết quả nguồn 1',exact:true}).click();await page.waitForFunction(()=>!Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Xuất bộ đánh giá'));release();
 await page.waitForResponse(r=>r.url().endsWith('/evaluation'));await page.evaluate(()=>new Promise(requestAnimationFrame));assert.equal(downloads,0);
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 console.log('PASS export UI: explicit download, exact snapshot, stale error, no paid writes, mobile themes, stale selection cancels download');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
