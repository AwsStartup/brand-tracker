// Legacy discovery fallback + shared studio shell regression. The default synthesized
// research flow is covered in research-answer-ui.cjs; this deliberately omits its script.
// All research responses are synthetic;
// the test neither writes server data nor invokes AI or payment endpoints.
const {chromium}=require('../../artifacts/ui-check/node_modules/playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const out=path.resolve('artifacts/ui-check/studio');fs.mkdirSync(out,{recursive:true});
const titles=['API ngừng phản hồi khi vượt giới hạn lượt gọi','Khó kiểm soát chi phí khi thử nghiệm mô hình AI','Thiếu ngữ cảnh khi công cụ xử lý tác vụ dài','Mất thời gian kiểm tra lại kết quả tự động'];
const snippets=['Tác vụ dừng giữa chừng mà không có thông báo. Tôi phải kiểm tra nhật ký và chạy lại từ đầu.','Chúng tôi cần nhìn thấy chi phí của từng tác vụ trước khi chạy, đặc biệt với những yêu cầu dài.','Sau vài bước, công cụ quên các yêu cầu ban đầu. Tôi phải bổ sung lại ngữ cảnh để tiếp tục.','Tôi vẫn đọc lại từng thay đổi trước khi sử dụng. Tự động hóa giúp nhanh hơn nhưng chưa thể bỏ qua kiểm tra.'];
const problems=titles.map((pain,i)=>({id:'p'+i,postId:'fixture:studio',source:'fixture',community:'studio-demo',category:i===1?'Cost':'Workflow',stance:'ReportsProblem',sentiment:'Negative',pain,topic:'Công cụ lập trình AI',kind:'Comment',publishedUtc:'2026-10-06T10:00:00Z',textMode:'source-excerpt',contextComplete:true,evidence:[{quote:snippets[i],contentId:'c'+i,field:'body',permalink:null}],claims:[{kind:'Need',text:'Theo dõi rõ trạng thái và tiến độ xử lý',evidence:[{quote:snippets[i],contentId:'c'+i,field:'body'}]}]}));
const items=titles.map((title,i)=>({id:'c'+i,postId:'fixture:studio',source:'fixture',community:'studio-demo',contextAvailable:true,title,snippet:snippets[i],kind:'Comment',signals:[],createdUtc:'2026-10-06T10:00:00Z'}));
const node=(id,kind,label,extra={})=>({id,kind,label,strength:40,sourceScore:3,scoreMeaning:'Điểm tương tác từ nguồn',topics:['Công cụ AI'],categories:['Workflow'],audiences:[],stances:[],sentiments:[],signals:[],contextComplete:true,reasons:['Có phản hồi trong hội thoại'],...extra});
const graph={status:'Complete',nodes:[node('post','Post','Công cụ lập trình AI'),...problems.map((p,i)=>node('n'+i,'Comment',p.pain,{contentId:'c'+i,postId:p.postId})),node('problem','Problem','Theo dõi tiến trình xử lý')],edges:[...problems.map((p,i)=>({from:'n'+i,to:'post',type:'REPLIES_TO',evidence:[]})),{from:'n0',to:'problem',type:'EVIDENCE_FOR',evidence:[{quote:snippets[0]}]}],shownComments:4,availableComments:4,shownProblems:1,availableProblems:1};
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/research-answer.js*',route=>route.fulfill({contentType:'application/javascript',body:'/* legacy fallback regression */'}));
 let searchMode='results',payload;
 await page.route('**/api/**',async route=>{
   const url=new URL(route.request().url());const p=url.pathname;let json;
   if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
   if(p==='/api/account/csrf')json={token:'ui-fixture'};
   else if(p==='/api/status')json={sources:['reddit-archive','hackernews','youtube'].map(id=>({id,enabled:true})),intelligence:{configured:false}};
   else if(p==='/api/search')json={items,total:4};
   else if(p==='/api/research/communities')json={items:[{source:'fixture',community:'studio-demo',observedPosts:4}],truncated:false};
   else if(['/api/research/audiences','/api/collection/schedules','/api/runs'].includes(p))json=[];
   else if(p==='/api/discovery/search'){
     payload=route.request().postDataJSON();
     if(searchMode==='error')return route.fulfill({status:429,json:{title:'Hết hạn mức thử nghiệm'}});
     if(searchMode==='loading')await new Promise(r=>setTimeout(r,350));
     json={items:searchMode==='empty'?[]:problems.map(problem=>({problem})),mode:'lexical-mentions',indexedMentions:4,vectorMentions:0,interpretedQuery:{query:payload.q},degradedReason:'NoEmbeddingsInScope'};
   }
   else if(p.endsWith('/intelligence'))json={status:'NotAnalyzed',problems:[],run:null};
   else if(p.endsWith('/problem-graph')||p==='/api/discovery/network')json=graph;
   else if(p.endsWith('/comments'))json={post:{id:'fixture:studio',title:'[MÔ PHỎNG] Trải nghiệm sử dụng công cụ lập trình AI',body:'Hội thoại tổng hợp dành riêng cho kiểm tra giao diện.',source:'fixture'},comments:snippets.map((body,i)=>({comment:{id:'c'+i,body,author:'demo-'+i,depth:i?2:1,parentId:i?'c0':null,parentState:'Known',signals:[]},displayDepth:i?1:0})),offset:0,nextOffset:null,totalComments:4,metrics:{comments:4},truncated:false};
   else if(p.startsWith('/api/threads/'))json={post:{title:'[MÔ PHỎNG] Trải nghiệm sử dụng công cụ lập trình AI',body:'Hội thoại tổng hợp dành riêng cho kiểm tra giao diện.',source:'fixture',topic:'Công cụ AI'},coverage:'Complete',pendingExpansions:0,metrics:{comments:4,knownParticipants:4,replies:3,maxDepth:2,unresolvedParents:0},comments:snippets.map((body,i)=>({id:'c'+i,body,author:'demo-'+i,depth:i?2:1,parentId:i?'c0':null,parentState:'Known',signals:[]}))};
   else throw Error('Unexpected request: '+p);
   await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188');
 await page.locator('.recent-card').first().waitFor();await page.evaluate(()=>document.fonts.ready);
 await page.screenshot({path:path.join(out,'discover-1440.png'),fullPage:true});
 const ids=await page.locator('[id]').evaluateAll(nodes=>nodes.map(n=>n.id));assert.equal(new Set(ids).size,ids.length,'unique DOM ids');
 await page.locator('#studio-toggle').click();assert.equal(await page.locator('#studio-toggle').getAttribute('aria-expanded'),'false');await page.locator('#studio-toggle').click();
 await page.locator('#toggle-filters').click();await page.locator('#discovery-category').selectOption('Workflow');await page.locator('#toggle-filters').click();
 assert.match(await page.locator('#studio-active-filters').innerText(),/Quy trình/);
 await page.locator('#discovery-query').fill('Khó khăn khi sử dụng công cụ lập trình AI');await page.locator('#discovery-submit').click();
 await page.locator('#discovery-results .inspect-problem').first().waitFor();assert.equal(payload.category,'Workflow');
 await page.locator('#discovery-results .inspect-problem').first().click();assert.equal(await page.locator('#studio-inspector').isVisible(),true);
 await page.screenshot({path:path.join(out,'evidence-1440.png'),fullPage:true});
 await page.locator('#studio-inspector blockquote button').first().click();await page.locator('#thread-title').waitFor();await page.locator('.network-node').first().waitFor({state:'attached'});
 assert.equal(await page.locator('#thread-comments .comment').count(),4);await page.screenshot({path:path.join(out,'thread-1440.png'),fullPage:true});
 await page.locator('[data-route="graph"]').click();
 await page.locator('.network-node[aria-label*="Khó kiểm soát"]').click();assert.match(await page.locator('.network-inspector h3').innerText(),/Khó kiểm soát/);
 await page.getByRole('button',{name:'Vừa khung',exact:true}).click();await page.screenshot({path:path.join(out,'graph-1440.png'),fullPage:true});
 await page.locator('[data-route="problems"]').click();assert.equal(await page.locator('#discovery-query').inputValue(),'Khó khăn khi sử dụng công cụ lập trình AI');assert.equal(await page.locator('#studio-inspector').isVisible(),true);
 await page.locator('#studio-inspector-close').click();assert.equal(await page.locator('#discovery-results .inspect-problem').first().getAttribute('aria-expanded'),'false');
 await page.keyboard.press('Control+k');assert.equal(await page.locator('#discovery-query').evaluate(e=>e===document.activeElement),true);
 for(const width of [1280,768,390]){
   await page.setViewportSize({width,height:900});
   for(const name of ['explore','problems','conversations','audiences','sources','graph']){
     if(width<761)await page.locator('#studio-toggle').click();
     await page.locator(`[data-route="${name}"]`).click();
     assert.equal(await page.locator('#studio-route-title').innerText(),{explore:'Khám phá',problems:'Vấn đề',conversations:'Hội thoại',audiences:'Nhóm nghiên cứu',sources:'Nguồn dữ liệu',graph:'Đồ thị'}[name]);
     const overflow=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert.ok(overflow.scroll<=overflow.width,`${name} overflow ${JSON.stringify(overflow)}`);
     if(width!==768)await page.screenshot({path:path.join(out,`${name}-${width}.png`),fullPage:true});
   }
 }
 await page.locator('.graph-filter-toggle').click();assert.equal(await page.locator('.network-filters input[type="search"]').isVisible(),true);await page.locator('.graph-filter-toggle').click();assert.equal(await page.locator('.network-filters input[type="search"]').isVisible(),false);
 await page.locator('#studio-toggle').click();await page.locator('[data-route="problems"]').click();await page.locator('#discovery-results .inspect-problem').first().click();
 await page.screenshot({path:path.join(out,'inspector-390.png'),fullPage:true});
 await page.locator('#studio-inspector-close').focus();await page.keyboard.press('Shift+Tab');assert.equal(await page.locator('#studio-inspector').evaluate(el=>el.contains(document.activeElement)),true);
 await page.keyboard.press('Escape');assert.equal(await page.locator('#studio-inspector').isVisible(),false);
 await page.locator('#studio-active-filters button').click();assert.equal(await page.locator('#discovery-category').inputValue(),'');
 searchMode='empty';await page.locator('#discovery-submit').click();await page.waitForFunction(()=>document.querySelector('#found-count').textContent==='0');assert.equal(await page.locator('#open-discovery-network').isVisible(),false);
 searchMode='error';await page.locator('#discovery-submit').click();await page.waitForFunction(()=>document.querySelector('#discovery-status').textContent.includes('Chưa hoàn tất'));assert.equal(await page.locator('#discovery-submit').isEnabled(),true);
 searchMode='loading';await page.locator('#discovery-submit').click();assert.equal(await page.locator('#discovery-submit').isDisabled(),true);await page.waitForFunction(()=>!document.querySelector('#discovery-submit').disabled);
 const publicPage=await browser.newPage({viewport:{width:1280,height:900}});publicPage.on('pageerror',e=>errors.push(e.message));await publicPage.goto('http://127.0.0.1:5188');await publicPage.locator('#login-form').waitFor();assert.equal(await publicPage.locator('#studio-route-title').innerText(),'Tài khoản');await publicPage.screenshot({path:path.join(out,'account-1280.png'),fullPage:true});
 assert.deepEqual(errors,[]);console.log('PASS studio: six routes at 390/768/1280/1440, no horizontal overflow, inspector → thread → graph → preserved search, filter chips, focus/keyboard, empty/error/loading, live unauthenticated gate, no JS errors. Screenshots: '+out);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
