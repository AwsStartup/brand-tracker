const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict');const fs=require('node:fs');
fs.mkdirSync('artifacts/ui-check/research',{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1050}});const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));
 let resultMode='ready';
 await page.route('**/api/**',async route=>{
  const p=new URL(route.request().url()).pathname;let json;
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/config/public'||p==='/api/features'||p==='/api/feature-catalog')return route.fulfill({json:{}});
  if(p==='/api/status')json={sources:[{id:'reddit',enabled:true}],intelligence:{configured:false}};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(['/api/research/audiences','/api/collection/schedules','/api/schedules','/api/runs'].includes(p))json=[];
  else if(p==='/api/research/plan'){
   const q=route.request().postDataJSON();json={status:q.q==='Vấn đề của thương hiệu?'?'needs_scope':'ready',scope:q,message:'Chọn rõ đối tượng để theo dõi.',suggestions:[{label:'FPT Internet',query:'FPT Internet gặp khó khăn gì?',focus:'FPT Internet'}]};
  }else if(p==='/api/research/answers'){
   const body=route.request().postDataJSON();requests.push(body);
   if(resultMode==='failure')return route.fulfill({status:409,json:{title:'Lượt này đã dừng. Hãy tạo lượt mới.'}});
   if(resultMode==='slow')await new Promise(r=>setTimeout(r,350));
   const evidence={contentId:'c1',postId:'p1',quote:'[MÔ PHỎNG] Tôi phải chép đơn từ tin nhắn sang sổ.',field:'body',source:'reddit',publishedUtc:'2026-10-01T00:00:00Z'};
   json={id:'r1',status:resultMode==='empty'?'insufficient':'limited',overview:resultMode==='empty'?'Chưa đủ bằng chứng phù hợp.':'[MÔ PHỎNG] Khó khăn nằm ở việc phối hợp khi trạng thái đơn hàng thay đổi.',plan:{scope:body.question},findings:resultMode==='empty'?[]:[{title:'<img src=x onerror=alert(1)> Chia sẻ trạng thái đơn hàng',observation:'Người viết phản ánh nhập lại đơn và bỏ sót thay đổi.',inference:'Khó khăn có thể nằm ở phối hợp giữa các nhân viên.',hypothesis:'Thử luồng xác nhận thay đổi đơn đơn giản.',validationStep:'Đo số đơn bị bỏ sót trong thử nghiệm.',conversations:2,evidence:[evidence],counterEvidence:[{...evidence,quote:'[MÔ PHỎNG] Bên tôi dùng biểu mẫu chung là đủ.'}]}],coverage:{selectedPosts:2,sampledComments:20,availableComments:80,catalogPosts:4,availablePosts:4},dataGaps:['Chưa đọc đầy đủ các nhánh hội thoại.'],usage:{calls:3,inputTokens:1000,outputTokens:200,incomplete:false},replayed:requests.length>1};
  }else if(p.endsWith('/comments'))json={post:{id:'p1',title:'[MÔ PHỎNG] Bài gốc',body:'Nội dung gốc',source:'reddit'},comments:[{comment:{id:'c1',body:'Tôi phải chép đơn từ tin nhắn sang sổ.',parentId:'p1',author:'demo',signals:[],score:3},displayDepth:0}],offset:0,nextOffset:null,totalComments:1,metrics:{comments:1},truncated:false};
  else if(p.endsWith('/intelligence'))json={status:'NotAnalyzed',problems:[]};
  else if(p.endsWith('/comment-quality'))json={postId:'p1',version:'comment-quality-v2-vi-social',snapshot:'fixture',observed:1,assessable:1,concreteCandidates:0,contextMissing:0,repeatedComments:0,items:[],nextOffset:null};
  else if(p.endsWith('/problem-graph'))json={nodes:[],edges:[]};
  else if(p==='/api/research/progress')return route.fulfill({status:404,json:{title:'Receipt pending'}});
  else throw Error('Unexpected API '+p);
  if(p==='/api/research/answers') {
   json.coverage.retrieval={mode:resultMode==='empty'?'lexical-corpus-with-recency':'hybrid-corpus-rrf',semanticPosts:2,degradedReason:resultMode==='empty'?'NoEmbeddingsInScope':null};
   json.usage.embeddingRequests=resultMode==='empty'?0:1;
  }
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#explore');await page.locator('.research-modes').waitFor();
 const ids=await page.locator('[id]').evaluateAll(nodes=>nodes.map(n=>n.id));assert.equal(ids.length,new Set(ids).size);
 assert.equal(await page.locator('#toggle-filters').isVisible(),false);assert.equal(await page.locator('.suggestions').isVisible(),false);
 await page.locator('#research-focus').fill('FPT Internet');await page.locator('#discovery-query').fill('Vấn đề của thương hiệu?');await page.locator('#discovery-submit').click();
 await page.locator('.research-choices').waitFor();assert.equal(requests.length,0,'scope guidance is free');
 await page.locator('.research-choices button').click();await page.locator('.research-finding').waitFor();
 assert.equal(requests[0].question.mode,'feedback');assert.equal(requests[0].question.focus,'FPT Internet');
 assert.equal(await page.locator('#discovery-results img').count(),0,'model output is text, never HTML');
 assert.match(await page.locator('.research-finding').innerText(),/Bằng chứng[\s\S]*Suy luận[\s\S]*Giải pháp đề xuất/);
 assert.match(await page.locator('.research-retrieval').innerText(),/kết hợp nội dung gốc và vector/);
 await page.locator('.research-usage summary').click();
 assert.match(await page.locator('.research-usage').innerText(),/1\/1 yêu cầu embedding/);
 await page.locator('.research-usage summary').click();
 await page.getByRole('button',{name:'Đối chiếu 1 dẫn chứng · 1 trái chiều',exact:true}).click();await page.keyboard.press('Escape');
 if(await page.locator('html').getAttribute('data-theme')!=='dark')await page.locator('#theme-toggle').click();
 await page.waitForTimeout(300);
 await page.screenshot({path:'artifacts/ui-check/research/answer-dark.png',fullPage:true});await page.keyboard.press('Escape');
 await page.locator('#discovery-submit').click();await page.locator('.research-usage').waitFor();assert.equal(requests[1].requestKey,requests[0].requestKey);
 await page.reload();await page.locator('#discovery-query').fill(requests[0].question.q);await page.locator('#research-focus').fill('FPT Internet');
 await page.locator('#discovery-submit').click();await page.locator('.research-finding').waitFor();assert.equal(requests[2].requestKey,requests[0].requestKey,'refresh retains request identity');
 await page.getByRole('button',{name:'Đối chiếu 1 dẫn chứng · 1 trái chiều',exact:true}).click();await page.getByRole('button',{name:'Mở hội thoại'}).first().click();
 await page.waitForFunction(()=>document.querySelector('#thread-title').textContent.includes('Bài gốc'));assert.match(await page.locator('#thread-title').innerText(),/Bài gốc/);
 await page.locator('[data-route="explore"]').click();
 await page.locator('#research-focus').fill('AWS');await page.locator('#discovery-query').fill('Feedback AWS');await page.locator('#discovery-submit').click();await page.locator('.research-finding').waitFor();
 assert.equal(requests.at(-1).question.mode,'feedback');assert.notEqual(requests.at(-1).requestKey,requests[0].requestKey);
 resultMode='empty';await page.locator('#discovery-query').fill('Feedback thiếu dữ liệu');await page.locator('#discovery-submit').click();await page.getByText('Chưa đủ bằng chứng phù hợp.',{exact:true}).waitFor();assert.equal(await page.locator('.research-finding').count(),0);
 assert.match(await page.locator('.research-retrieval').innerText(),/Chưa có vector phù hợp/);
 resultMode='failure';await page.locator('#discovery-query').fill('Feedback lỗi');await page.locator('#discovery-submit').click();await page.getByRole('button',{name:'Tạo lượt mới',exact:true}).waitFor();const oldKey=requests.at(-1).requestKey;
 // Browsers may block storage: starting an explicitly new run must still use a new in-memory key.
 await page.evaluate(()=>{
  const set=Storage.prototype.setItem,remove=Storage.prototype.removeItem;
  window.restoreResearchStorage=()=>{Storage.prototype.setItem=set;Storage.prototype.removeItem=remove;};
  Storage.prototype.setItem=Storage.prototype.removeItem=()=>{throw new DOMException('Blocked','SecurityError');};
 });
 resultMode='ready';await page.getByRole('button',{name:'Tạo lượt mới',exact:true}).click();await page.locator('.research-finding').waitFor();assert.notEqual(requests.at(-1).requestKey,oldKey);
 await page.evaluate(()=>window.restoreResearchStorage());
 for(const width of [390,768,1440]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);}
 resultMode='slow';await page.locator('#discovery-query').fill('Feedback đang xử lý');await page.locator('#discovery-submit').click();
 assert.equal(await page.locator('#research-focus').isDisabled(),true);assert.equal(await page.locator('#discovery-query').isDisabled(),true);
 await page.locator('.research-finding').waitFor();assert.equal(await page.locator('#research-focus').isEnabled(),true);
 if(await page.locator('html').getAttribute('data-theme')!=='light')await page.locator('#theme-toggle').click();
 await page.waitForTimeout(300);
 await page.screenshot({path:'artifacts/ui-check/research/answer-light.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);await page.screenshot({path:'artifacts/ui-check/research/answer-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);console.log('PASS: guided brand scope, feedback-only, citations, safe rendering, replay after refresh, empty/error recovery, themes and responsive layout.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
