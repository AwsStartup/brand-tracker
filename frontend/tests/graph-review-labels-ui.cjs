const {chromium}=require('../../tools/native-search/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const A='00000000-0000-0000-0000-000000000001',B='00000000-0000-0000-0000-000000000002';
const node=(id,kind,postId,label)=>({id,kind,postId,contentId:id,label:label||id,source:'youtube',sourceScore:1,strength:40,topics:[],categories:[],audiences:[],stances:[],sentiments:['Positive'],signals:[],reasons:[],contextComplete:true});
const nodes=[node('p','Post','p','MÔ PHỎNG · AWS'),...Array.from({length:61},(_,i)=>node('c'+i,'Comment','p','Phản hồi mô phỏng '+i)),node('q','Post','q'),node('q0','Comment','q'),node('q1','Comment','q'),{...node('hypothesis','Problem','p'),contentId:'c0'}];
const graph={nodes,edges:nodes.filter(n=>n.kind==='Comment').map(n=>({from:n.id,to:n.postId,type:'REPLIES_TO',evidence:[]})),status:'NotAnalyzed',shownComments:63,availableComments:63,shownProblems:1,availableProblems:1,truncated:false,graphType:'multi-post-network',scope:{conversations:2}};
const review=(brand,id)=>{
 if(!['c0','c1','c60','q0'].includes(id))return null;
 return {decision:id==='q0'?'Exclude':'Include',relevance:id==='q0'?'Irrelevant':'Relevant',sentiment:id==='c60'?'Unknown':brand===A?'Negative':'Positive',intent:'Complaint',aspect:'Hỗ trợ',tags:[id==='c1'?'OLD ONLY':brand===A?'AWS ONLY <img src=x onerror=alert(1)>':'FPT ONLY'],stale:id==='c1',revision:1,sourceRevision:'A'.repeat(64)};
};
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[],labelRequests=[],writes=[],answers=[],reads=[];page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
 let holdA=false,held=false,releaseA,wrongScope=false,failLabels=false,failBrands=false;
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;let json=[];
  if(path==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(path==='/api/status')json={sources:[],intelligence:{configured:true}};
  else if(path==='/api/config/evidence')json={graph:{defaultDimension:'2d',maxPrimaryNodes:160,motion:'reduced'}};
  else if(path==='/api/account/csrf')json={token:'fixture'};
  else if(path==='/api/search')json={items:[],total:0};
  else if(path==='/api/crm/brands'){if(failBrands){failBrands=false;return route.fulfill({status:503,json:{title:'Chưa tải thương hiệu'}});}json=[{id:A,name:'AWS mô phỏng'},{id:B,name:'FPT mô phỏng'}];}
  else if(path.endsWith('/review/labels')){
   const input=req.postDataJSON(),postId=decodeURIComponent(path.split('/')[3]);labelRequests.push({postId,...input});
   if(failLabels&&postId==='q')return route.fulfill({status:503,json:{title:'Lỗi nguồn mô phỏng'}});
   json={brandId:wrongScope?A:input.brandId,postId,rows:input.contentIds.map(id=>({id,postId,review:review(input.brandId,id)}))};
   if(holdA&&input.brandId===A&&postId==='p'){holdA=false;held=true;await new Promise(resolve=>releaseA=resolve);}
  }
  else if(path.endsWith('/review')){
   if(req.method()!=='GET'){writes.push(req.postDataJSON());throw Error('Không được ghi annotation khi lọc/ghim.');}
   const ids=url.searchParams.getAll('contentId'),brandId=url.searchParams.get('brandId');reads.push({ids,brandId});
   json={selectionIds:ids,availableComments:61,total:ids.length,rows:ids.map(id=>({id,author:'Người đọc mô phỏng',text:'Lời gốc '+id,...review(brandId,id),origin:'human'})),counts:{included:ids.length,excluded:0,needsReview:0,stale:0}};
  }
  else if(path.endsWith('/comments'))json={post:{id:'p',source:'youtube',title:'MÔ PHỎNG · Hội thoại',body:'Lời gốc',availability:'Available'},metrics:{comments:61,knownParticipants:61,replies:0,unresolvedParents:0},comments:[],offset:0,totalComments:0,nextOffset:null};
  else if(path.endsWith('/intelligence'))json={status:'NotAnalyzed',problems:[]};
  else if(path.endsWith('/problem-graph'))json={nodes:[],edges:[]};
  else if(path.endsWith('/comment-quality'))json={concreteCandidates:0,observed:0,contextMissing:0,repeatedComments:0,items:[]};
  else if(path==='/api/research/answers'){answers.push(req.postDataJSON());json={status:'insufficient',overview:'Chưa đủ bằng chứng.',coverage:{sampledComments:1,availableComments:63},usage:{calls:0},findings:[],dataGaps:[]};}
  await route.fulfill({json});
 });
 await page.goto(process.env.BRANDTRACKER_TEST_BASE||'http://127.0.0.1:5191');await page.waitForFunction(()=>window.GraphReviewController);
 const render=()=>page.evaluate(g=>{businessSession={enabled:true,user:{id:'actor',role:'Member'}};showPage('graph');$('graph-empty').hidden=true;renderEvidenceGraph(g,null);},graph);
 await render();const panel=page.locator('.bt-graph-review'),brand=panel.getByLabel('Thương hiệu',{exact:true});
 await page.waitForFunction(()=>document.querySelector('#bt-gr-brand-select')?.options.length===3);assert.equal(await brand.inputValue(),'');assert.equal(labelRequests.length,0);
 const ready=()=>page.waitForFunction(()=>document.querySelector('.bt-graph-review__status')?.textContent==='Đã sẵn sàng');
 await brand.selectOption(A);await ready();assert.equal(labelRequests.length,2);assert.equal(labelRequests[0].contentIds.length+labelRequests[1].contentIds.length,63);assert.equal(writes.length,0);
 assert.equal(await panel.locator('img').count(),0);assert.equal(await panel.getByLabel('Thẻ duyệt',{exact:true}).locator('option').filter({hasText:'OLD ONLY'}).count(),0);
 await page.getByLabel('Màu điểm theo',{exact:true}).selectOption('review');assert.match(await page.locator('.network-legend').textContent(),/Người duyệt · tiêu cực/);assert.match(await page.locator('.network-legend').textContent(),/nguồn đã đổi/);
 await panel.getByLabel('Sắc thái duyệt',{exact:true}).selectOption('Unknown');assert.match(await page.locator('.network-summary').textContent(),/^1\/1 điểm khớp/);assert.match(await page.locator('.network-picks').textContent(),/60/);
 await panel.getByRole('button',{name:'Bỏ lọc nhãn',exact:true}).click();await panel.getByLabel('Trạng thái duyệt',{exact:true}).selectOption('stale');assert.match(await page.locator('.network-summary').textContent(),/^1\/1 điểm khớp/);
 await panel.getByRole('button',{name:'Bỏ lọc nhãn',exact:true}).click();await panel.getByLabel('Trạng thái duyệt',{exact:true}).selectOption('unreviewed');assert.match(await page.locator('.network-summary').textContent(),/^59\/59 điểm khớp/);await panel.getByRole('button',{name:'Bỏ lọc nhãn',exact:true}).click();
 const dir='artifacts/ui-check/graph-reviews';fs.mkdirSync(dir,{recursive:true});await page.screenshot({path:dir+'/desktop.png'});

 await brand.selectOption(B);await ready();holdA=true;held=false;await brand.selectOption(A);
 for(let i=0;!held&&i<100;i++)await page.waitForTimeout(25);assert.equal(held,true);assert.equal(await brand.isDisabled(),false);assert.equal(await panel.getByLabel('Sắc thái duyệt',{exact:true}).isDisabled(),true);
 await brand.selectOption(B);await ready();const oldResponse=page.waitForResponse(r=>r.url().endsWith('/review/labels')&&r.request().postDataJSON().brandId===A);releaseA();await oldResponse;await page.waitForTimeout(80);
 assert.equal(await brand.inputValue(),B);assert.equal(await panel.getByLabel('Thẻ duyệt',{exact:true}).locator('option').filter({hasText:/AWS ONLY/}).count(),0);assert.match(await panel.getByLabel('Thẻ duyệt',{exact:true}).innerText(),/FPT ONLY/);
 wrongScope=true;await panel.getByRole('button',{name:'Tải lại nhãn đã lưu',exact:true}).click();await panel.getByRole('alert').waitFor();assert.equal(await panel.getByLabel('Sắc thái duyệt',{exact:true}).isDisabled(),true);assert.doesNotMatch(await page.locator('.network-legend').textContent(),/Người duyệt · tích cực/);
 wrongScope=false;await panel.getByRole('button',{name:'Tải lại nhãn đã lưu',exact:true}).click();await ready();
 failLabels=true;await panel.getByRole('button',{name:'Tải lại nhãn đã lưu',exact:true}).click();await panel.getByRole('alert').waitFor();assert.equal(await panel.getByLabel('Thẻ duyệt',{exact:true}).locator('option').count(),1);failLabels=false;await panel.getByRole('button',{name:'Tải lại nhãn đã lưu',exact:true}).click();await ready();

 await page.getByRole('button',{name:'Phòng lab',exact:true}).click();const lab=page.locator('.bt-graph-lab');await lab.getByRole('tab',{name:'Phân tích',exact:true}).click();
 await page.evaluate(A=>{window.savedSnapshot=ThreadEvidenceWorkspace.snapshot;ThreadEvidenceWorkspace.snapshot=()=>({id:'old-snapshot',brandId:A,brandName:'AWS mô phỏng',anchors:1,expiresUtc:'2026-12-01T00:00:00Z'});window.dispatchEvent(new Event('brandtracker:review-changed'));},A);
 const aiSubmit=lab.locator('.bt-lab-ai button[type=submit]');assert.equal(await aiSubmit.isDisabled(),true);
 await lab.locator('.bt-lab-ai form').evaluate(e=>e.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));assert.equal(answers.length,0);
 await page.evaluate(()=>ThreadEvidenceWorkspace.snapshot=window.savedSnapshot);
 await lab.getByRole('button',{name:'Sàng lọc và chốt bằng chứng',exact:true}).click();
 await page.waitForFunction(()=>ThreadEvidenceWorkspace.reviewState('p')?.brandId);assert.equal(await page.locator('#bt-brand-select').inputValue(),B);
 await render();await page.waitForFunction(()=>document.querySelector('#bt-gr-brand-select')?.options.length===3);await brand.selectOption(B);await ready();await page.getByRole('button',{name:'Phòng lab',exact:true}).click();await lab.getByRole('tab',{name:'Phân tích',exact:true}).click();
 await page.evaluate(B=>{ThreadEvidenceWorkspace.snapshot=()=>({id:'matching-snapshot',brandId:B,brandName:'FPT mô phỏng',anchors:1,expiresUtc:'2026-12-01T00:00:00Z'});window.dispatchEvent(new Event('brandtracker:review-changed'));},B);
 assert.equal(await aiSubmit.isDisabled(),false);await aiSubmit.click();await lab.locator('.thread-synthesis-result h3').waitFor();assert.equal(answers[0].question.reviewSnapshotId,'matching-snapshot');assert.equal(answers[0].question.focus,'FPT mô phỏng');
 await page.evaluate(()=>ThreadEvidenceWorkspace.snapshot=window.savedSnapshot);
 await lab.getByRole('tab',{name:'Khám phá',exact:true}).click();await lab.locator('.bt-lab-tree details').evaluateAll(items=>items.forEach(e=>e.open=true));await lab.getByRole('button',{name:'Bình luận / reply · Phản hồi mô phỏng 60',exact:true}).click();await lab.getByRole('button',{name:'Ghim đối chiếu',exact:true}).click();await lab.getByRole('button',{name:'Sàng lọc 1 phản hồi đã ghim · bài 1',exact:true}).click();
 await page.waitForFunction(()=>ThreadEvidenceWorkspace.reviewState('p')?.rows.length===1);assert.equal(reads.at(-1).brandId,B);assert.deepEqual(reads.at(-1).ids,['c60']);assert.equal(await page.locator('#bt-brand-select').inputValue(),B);assert.equal(writes.length,0);

 // New graph has no inherited metadata; a failed brand list can be retried without reload.
 failBrands=true;await render();await panel.getByRole('alert').waitFor();assert.equal(await panel.getByRole('button',{name:'Tải lại nhãn đã lưu',exact:true}).isDisabled(),false);await panel.getByRole('button',{name:'Tải lại nhãn đã lưu',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#bt-gr-brand-select')?.options.length===3);
 holdA=true;held=false;await brand.selectOption(A);for(let i=0;!held&&i<100;i++)await page.waitForTimeout(25);assert.equal(held,true);await render();releaseA();await page.waitForTimeout(100);assert.equal(await brand.inputValue(),'');
 holdA=true;held=false;await brand.selectOption(A);for(let i=0;!held&&i<100;i++)await page.waitForTimeout(25);assert.equal(held,true);
 await page.evaluate(()=>businessSession.user.id='another-actor');const accountResponse=page.waitForResponse(r=>r.url().endsWith('/review/labels')&&r.request().postDataJSON().brandId===A);releaseA();await accountResponse;
 await page.waitForFunction(()=>document.querySelector('#bt-gr-brand-select')?.disabled);assert.equal(await brand.inputValue(),'');assert.equal(await panel.getByLabel('Thẻ duyệt',{exact:true}).locator('option').count(),1);
 await render();await page.waitForFunction(()=>document.querySelector('#bt-gr-brand-select')?.options.length===3);await brand.selectOption(A);await ready();
 // An account change after successful loading also invalidates the old panel on interaction.
 await page.evaluate(()=>businessSession.user.id='another-actor');await panel.getByLabel('Sắc thái duyệt',{exact:true}).selectOption('Negative');assert.equal(await brand.isDisabled(),true);assert.doesNotMatch(await page.locator('.network-legend').textContent(),/Người duyệt · tiêu cực/);
 await render();await page.waitForFunction(()=>document.querySelector('#bt-gr-brand-select')?.options.length===3);await brand.selectOption(A);await ready();
 const contrasts=[];
 for(const theme of ['light','dark']){
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  await page.waitForFunction(theme=>getComputedStyle(document.querySelector('.bt-graph-review')).backgroundColor===(theme==='dark'?'rgb(19, 23, 34)':'rgb(255, 255, 255)'),theme);
  contrasts.push(await panel.evaluate(root=>{
   const luminance=color=>{const v=color.match(/[\d.]+/g).slice(0,3).map(Number).map(c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});return .2126*v[0]+.7152*v[1]+.0722*v[2];};
   const background=luminance(getComputedStyle(root).backgroundColor),text=luminance(getComputedStyle(root.querySelector('.bt-graph-review__note')).color);return (Math.max(background,text)+.05)/(Math.min(background,text)+.05);
  }));
 }
 assert.ok(contrasts.every(r=>r>=4.5),JSON.stringify(contrasts));
await page.waitForFunction(()=>getComputedStyle(document.querySelector('.bt-graph-review')).backgroundColor==='rgb(19, 23, 34)');
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:/^Bộ lọc/}).first().click();await panel.scrollIntoViewIfNeeded();await brand.focus();await page.keyboard.press('Tab');
 const size=await panel.evaluate(e=>({scroll:e.scrollWidth,client:e.clientWidth,bg:getComputedStyle(e).backgroundColor}));assert.ok(size.scroll<=size.client+1,JSON.stringify(size));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:dir+'/mobile-dark.png'});
 assert.deepEqual(errors,[]);assert.equal(writes.length,0);console.log('PASS persisted graph review: direct multi-post >50, distinct human colors/status/Unknown, stale tags excluded, brand race, atomic errors/retry, exact brand handoff, cross-brand snapshot blocked, matching AI scope, dispose, safe text, mobile/dark. '+JSON.stringify(size));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
