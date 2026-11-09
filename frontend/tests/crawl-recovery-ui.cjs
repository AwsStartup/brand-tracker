const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');

(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1512,height:1050}}),errors=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));
 const base={source:'youtube',postExternalId:'public-post',initialFetched:true,postId:'youtube:public-post',updatedUtc:'2026-11-09T08:20:30Z',maxComments:100,observedComments:20,requestCount:2,maxRequests:2,pending:3,unresolved:1,recoveryAttempts:0,maxRecoveryAttempts:3};
 const runs=[{...base,id:'run-partial',state:'Partial',errorCode:'RequestBudget'},
  {...base,id:'run-deferred',source:'facebook',postExternalId:'<img src=x onerror=alert(1)>',state:'Deferred',errorCode:'SourceCoolingDown',nextAttemptUtc:'2026-11-09T12:34:56Z',recoveryAttempts:1},
  {...base,id:'run-live',state:'Partial',isLive:true}];
 let delayDetail=null,releaseDetail=null,failResume=true,historyReads=0,failHistory=false;
 await page.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;let json=[];
  if(path==='/api/account/me'){await new Promise(resolve=>setTimeout(resolve,80));return route.fulfill({status:503,json:{}});}
  if(path==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(path==='/api/account/csrf')json={token:'test'};
  else if(path==='/api/billing/plans')json={plans:[],paymentReady:false};
  else if(path==='/api/research/communities')json={items:[]};
  else if(path==='/api/search')json={items:[],total:0};
  else if(path==='/api/admin/collection/health')json={rows:[]};
  else if(path==='/api/runs'){
   historyReads++;if(failHistory)return route.fulfill({status:503,json:{title:'Lịch sử tạm thời chưa sẵn sàng'}});json=runs;
  }else if(path.startsWith('/api/runs/')){
   const parts=path.split('/'),run=runs.find(r=>r.id===parts[3]);assert.ok(run);
   if(req.method()==='POST'){
    writes.push({id:run.id,action:parts[4],body:req.postDataJSON()});
    if(parts[4]==='resume'){
     if(failResume){failResume=false;return route.fulfill({status:503,json:{title:'Nguồn chưa sẵn sàng, hãy thử lại'}});}
     Object.assign(run,req.postDataJSON(),{state:'Running',errorCode:null});
    }else Object.assign(run,{cancelRequested:true});
    json={id:run.id};
   }else{
    if(delayDetail===run.id)await new Promise(resolve=>{releaseDetail=resolve;});
    json={...run};
   }
  }
  return route.fulfill({json});
 });
 await page.goto(process.env.BRANDTRACKER_TEST_BASE||'http://127.0.0.1:5191');
 await page.waitForFunction(()=>window.businessSession?.enabled===false&&document.body.dataset.workspaceRoute);
 await page.evaluate(()=>{window.businessSession={enabled:true,user:{id:'recovery-admin',role:'Admin'}};showPage('sources');});
 const root=page.locator('.bt-crawl-recovery'),inspector=root.locator('.bt-crawl-recovery__panel--inspector');
 await root.locator('[data-run-item]').nth(2).waitFor();
 assert.equal(await root.locator('img').count(),0);assert.match(await root.innerText(),/<img src=x/);
 assert.match(await root.locator('[data-run-item]').nth(1).innerText(),/Thử lại:.*09\/11\/2026/);
 assert.doesNotMatch(await root.innerText(),/NaN|undefined|run-partial/);
 await root.locator('[data-run-item]').first().press('Enter');
 const requests=inspector.getByLabel('Tổng ngân sách lượt tải'),comments=inspector.getByLabel('Giới hạn bình luận');
 await requests.waitFor();assert.equal(await requests.inputValue(),'2');
 await inspector.locator('[data-action=resume-run]').click();assert.equal(writes.length,0);assert.match(await inspector.locator('.bt-crawl-recovery__form-error').innerText(),/lớn hơn số lượt đã dùng/);
 await requests.fill('8');await comments.fill('150');
 // Refresh must preserve edits, the row DOM and keyboard focus.
 const rowHandle=await root.locator('[data-run-item]').first().elementHandle();
 const refresh=root.getByRole('button',{name:'Làm mới lịch sử',exact:true});
 await refresh.click();await page.waitForFunction(()=>document.querySelector('.bt-crawl-recovery').getAttribute('aria-busy')!=='true');
 assert.equal(await requests.inputValue(),'8');assert.equal(await comments.inputValue(),'150');
 assert.equal(await rowHandle.evaluate(e=>e.isConnected),true);assert.equal(await refresh.evaluate(e=>e===document.activeElement),true);
 await inspector.locator('[data-action=resume-run]').click();await root.getByRole('alert').waitFor();
 assert.match(await root.getByRole('alert').innerText(),/Nguồn chưa sẵn sàng/);
 assert.equal(await requests.inputValue(),'8');assert.equal(await inspector.locator('[data-action=resume-run]').isEnabled(),true);
 await inspector.locator('[data-action=resume-run]').click();
 await inspector.locator('[data-action=cancel-run]').waitFor();
 assert.deepEqual(writes.slice(0,2),Array(2).fill({id:'run-partial',action:'resume',body:{maxRequests:8,maxComments:150}}));
 // A slow selection must immediately remove the previous run's action controls.
 delayDetail='run-deferred';await root.locator('[data-run-item]').nth(1).click();
 await page.waitForTimeout(80);assert.equal(await inspector.locator('[data-action=cancel-run]').count(),0,'old run must not remain actionable while the next detail is loading');
 assert.ok(releaseDetail);releaseDetail();delayDetail=null;
 await inspector.locator('[data-action=cancel-run]').waitFor();
 await root.locator('[data-run-item]').first().click();
 await inspector.getByText('Đang thu thập',{exact:true}).waitFor();
 await inspector.locator('[data-action=cancel-run]').click();
 await inspector.getByText('Đã gửi yêu cầu dừng',{exact:true}).waitFor();
 assert.equal(await inspector.locator('[data-action=cancel-run]').count(),0,'pending cancellation must not be re-submitted');
 assert.equal(writes.at(-1).id,'run-partial');assert.notEqual(runs[0].state,'Cancelled');
 await root.locator('[data-run-item]').nth(2).click();
 await page.waitForFunction(()=>document.querySelector('.bt-crawl-recovery__row--selected')?.textContent.includes('YouTube'));
 await page.waitForTimeout(50);assert.equal(await inspector.locator('form').count(),0,'live child must not resume outside its parent receipt');
 // Overlapping detail responses must keep the most recent selection.
 delayDetail='run-deferred';await root.locator('[data-run-item]').nth(1).click();await page.waitForTimeout(50);
 await root.locator('[data-run-item]').nth(2).click();await page.waitForTimeout(50);releaseDetail();delayDetail=null;
 await page.waitForTimeout(50);assert.match(await inspector.innerText(),/YouTube/);
 failHistory=true;await refresh.click();await root.getByRole('alert').waitFor();assert.match(await root.getByRole('alert').innerText(),/Lịch sử tạm thời/);assert.equal(await refresh.isEnabled(),true);
 failHistory=false;await refresh.click();await page.waitForFunction(()=>document.querySelector('.bt-crawl-recovery').getAttribute('aria-busy')!=='true');
 fs.mkdirSync('artifacts/ui-check/crawl-recovery',{recursive:true});await page.screenshot({path:'artifacts/ui-check/crawl-recovery/desktop.png'});
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>document.documentElement.dataset.theme='dark');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.ok((await refresh.boundingBox()).height>=44);
 await page.screenshot({path:'artifacts/ui-check/crawl-recovery/mobile-dark.png'});
 // Actor changes invalidate late details and remove the operational panel for members.
 delayDetail='run-deferred';await root.locator('[data-run-item]').nth(1).click();await page.waitForTimeout(50);
 await page.evaluate(()=>{window.businessSession={enabled:true,user:{id:'member-new',role:'Member'}};showPage('collect');});
 releaseDetail();delayDetail=null;await page.waitForTimeout(50);assert.equal(await page.locator('.bt-crawl-recovery').count(),0);
 const stopped=historyReads;await page.waitForTimeout(4200);assert.equal(historyReads,stopped);
 assert.deepEqual(errors,[]);console.log('PASS recovery UI: explicit budget/retry, safe status/timestamps, keyed refresh/focus, slow and overlapping selections, pending cancellation, live exclusion, actor isolation, mobile/dark/reduced motion.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
