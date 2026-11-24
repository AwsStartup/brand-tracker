const {chromium}=require('../../tools/native-search/node_modules/playwright');const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],answers=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const brand='00000000-0000-0000-0000-000000000001',snapshot='00000000-0000-0000-0000-000000000002';
 const post={id:'p',source:'youtube',title:'MÔ PHỎNG · Phản hồi AWS',body:'Cần cải thiện hỗ trợ.',availability:'Available',createdUtc:'2026-11-01T00:00:00Z'},metrics={comments:1,knownParticipants:1,replies:0,unresolvedParents:0};
 let row={id:'c',author:'Khách hàng',text:'Hỗ trợ chậm, hệ thống ổn.',revision:0,sourceRevision:'A'.repeat(64),decision:'NeedsReview',relevance:'Uncertain',sentiment:'Unknown',intent:'Unknown',aspect:'',tags:[],note:'',origin:'source',stale:false};
 await page.route('**/api/**',async route=>{const req=route.request(),url=new URL(req.url()),p=url.pathname;let json=[];
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/status')json={sources:[],intelligence:{configured:true}};
  else if(p==='/api/account/csrf')json={token:'fixture'};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/crm/brands')json=[{id:brand,name:'AWS'}];
  else if(p==='/api/threads/p/comments')json={post,metrics,comments:[{comment:{id:'c',body:row.text,author:row.author,parentId:'p',parentState:'RootPost'}}],offset:0,totalComments:1,nextOffset:null};
  else if(p.endsWith('/intelligence'))json={status:'NotAnalyzed',problems:[]};
  else if(p.endsWith('/problem-graph'))json={nodes:[],edges:[]};
  else if(p.endsWith('/comment-quality'))json={concreteCandidates:1,observed:1,contextMissing:0,repeatedComments:0,items:[]};
  else if(p==='/api/threads/p/review'){
   if(req.method()==='PUT'){const input=req.postDataJSON();writes.push(input);row={...row,...input.changes[0],revision:row.revision+1,origin:'human'};json={replayed:false};}
   else json={rows:[row],total:1,counts:{included:row.decision==='Include'?1:0,excluded:0,needsReview:row.decision==='Include'?0:1,stale:0}};
  }
  else if(p==='/api/threads/p/review/preview')json={hash:'preview',anchors:1,policyHash:'policy',items:[{contentId:'p',contextOnly:true},{contentId:'c',contextOnly:false}],context:[{id:'p',kind:'Post',text:'Bài viết gốc',contextOnly:true}]};
  else if(p==='/api/threads/p/review/snapshots'){assert.deepEqual(req.postDataJSON().approvedContextIds,['p']);json={id:snapshot,anchors:1,expiresUtc:'2026-12-01T00:00:00Z'};}
  else if(p==='/api/research/answers'){answers.push(req.postDataJSON());json={status:'insufficient',overview:'Chưa đủ bằng chứng.',coverage:{sampledComments:1,availableComments:1},usage:{calls:0},findings:[],dataGaps:[]};}
  await route.fulfill({json});
 });
 await page.goto(process.env.BRANDTRACKER_TEST_BASE||'http://127.0.0.1:5190');await page.waitForFunction(()=>window.ThreadEvidenceWorkspace&&window.FeedbackReviewView);
 await page.waitForFunction(()=>window.businessSession?.enabled===false);
 await page.evaluate(()=>{window.businessSession={enabled:true,user:{role:'Member'}};return openThread('p');});
 const thread=page.locator('#thread');await thread.getByRole('tab',{name:'Phân tích',exact:true}).click();assert.equal(await thread.getByRole('button',{name:'Tổng hợp bài này',exact:true}).isDisabled(),true);assert.equal(answers.length,0);
 await thread.getByRole('tab',{name:'Sàng lọc',exact:true}).click();await page.getByRole('combobox',{name:'Quyết định kiểm duyệt cho hàng c',exact:true}).selectOption('Include');await page.locator('#bt-row-rel-c').selectOption('Relevant');await page.getByRole('button',{name:'Lưu thay đổi cho phản hồi mã c',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.bt-feedback-review')?.textContent.includes('1 / Tổng số 1'));
 await page.locator('.bt-feedback-review button').filter({hasText:/Chốt|Tạo.*snapshot|Tạo.*bản/}).first().click();await page.locator('.bt-review-confirmation').getByText('Xác nhận phạm vi trước khi gửi AI',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Chốt bằng chứng đã xác nhận',exact:true}).isDisabled(),true);await page.locator('.bt-review-confirmation summary').click();await page.locator('.bt-review-confirmation input[type=checkbox]').check();await page.getByRole('button',{name:'Chốt bằng chứng đã xác nhận',exact:true}).click();
 await thread.getByRole('tab',{name:'Phân tích',exact:true}).click();const submit=thread.getByRole('button',{name:'Tổng hợp bài này',exact:true});await submit.waitFor();await page.waitForFunction(()=>!document.querySelector('#thread-reviewed-synthesis button[type=submit]').disabled);await submit.click();await page.waitForFunction(()=>document.querySelector('.thread-synthesis-result')?.textContent.includes('Chưa đủ bằng chứng'));
 assert.equal(writes.length,1);assert.equal(answers.length,1);assert.equal(answers[0].question.reviewSnapshotId,snapshot);assert.equal(answers[0].question.focus,'AWS');assert.deepEqual(answers[0].question.postIds,['p']);assert.deepEqual(errors,[]);
 console.log('PASS review flow: brand annotation, explicit context approval, AI gated until snapshot, exact server snapshot/focus/post submitted once');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
