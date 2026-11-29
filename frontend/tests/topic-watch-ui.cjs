const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1440,height:1050},reducedMotion:'reduce'}),errors=[],writes=[],reads=[];page.on('pageerror',e=>errors.push(e.message));
 const id='11111111-1111-1111-1111-111111111111',other='22222222-2222-2222-2222-222222222222';
 const topics=[{id,name:'Vận hành cửa hàng',question:'Cửa hàng gặp khó khăn gì?',mode:'startup',focus:'Phí giao hàng',revision:1,savedAnswers:0},{id:other,name:'Kết nối Internet',question:'Người dùng gặp khó khăn gì?',mode:'feedback',focus:'Internet',revision:1,savedAnswers:0}];
 const platforms=['facebook','threads','tiktok','youtube','reddit'].map(id=>({id,enabled:true,setup:id==='youtube'?'AnonymousUnverified':id==='reddit'?'ApiConfiguredUnverified':'PublicSearchUnverified'}));
 let draft=null,conflict=false,delayRead=false,pendingRead,releaseRead;const path='/api/account/research-topics/'+id+'/watch-draft';
 await page.route('**/api/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname;let json;
  if(req.method()!=='GET')writes.push({path:p,method:req.method(),body:req.postDataJSON()});else reads.push(p);
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/account/csrf')json={token:'fixture'};
  else if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/account/research-topics')json=topics;
  else if(p.endsWith('/watch-draft/preview'))json={state:'DraftOnly',scheduledCycles30Days:720,creditsPerCycle:2,budgetedCycles30Days:15,creditCeiling30Days:30,maxPosts30Days:60,currentCreditsRemaining:5,currentPeriodEndsUtc:'2026-11-01T00:00:00Z',platforms,warnings:['Bản nháp chưa kích hoạt lịch.','Dự toán vượt số lượt còn lại của kỳ hiện tại.']};
  else if(p.endsWith('/watch-draft')){
   if(req.method()==='PUT'){
    if(conflict)return route.fulfill({status:409,json:{error:'Bản nháp đã được sửa ở nơi khác. Tải lại trước khi lưu.'}});
    const input=req.postDataJSON();draft={...input,revision:input.revision+1,scopeChanged:false};json=draft;
   }else {json={state:'DraftOnly',draft:p===path?draft:null,platforms};if(p===path&&delayRead){pendingRead?.();await new Promise(resolve=>releaseRead=resolve);}}
  }
  else if(p.startsWith('/api/account/research-topics/'))json={topic:topics.find(t=>p.endsWith(t.id)),entries:[]};
  else if(req.method()==='GET')json=[];else throw Error('Unexpected '+p);
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#research');await page.locator('.topic-toolbar h2').getByText(topics[0].name,{exact:true}).waitFor();
 assert.equal(reads.filter(p=>p.endsWith('/watch-draft')).length,0);assert.equal(writes.length,0);
 await page.getByRole('tab',{name:'So sánh',exact:true}).focus();await page.keyboard.press('ArrowRight');
 const panel=page.locator('#topic-panel-watch');await panel.getByLabel('Từ khóa tìm trên nền tảng').waitFor();assert.equal(await page.getByRole('tab',{name:'Cài đặt',exact:true}).getAttribute('aria-selected'),'true');
 assert.equal(await panel.getByLabel('Từ khóa tìm trên nền tảng').inputValue(),'Phí giao hàng');assert.equal(writes.length,0);
 await panel.getByLabel('Từ khóa tìm trên nền tảng').fill('giao hàng chậm');await panel.getByRole('checkbox',{name:'Facebook',exact:true}).check();
 await panel.getByText(/Facebook, Threads, TikTok sẽ thử tìm công khai/).waitFor();
 await panel.getByRole('checkbox',{name:'Threads',exact:true}).check();
 await panel.getByRole('checkbox',{name:'TikTok',exact:true}).check();
 await panel.locator('#topic-watch-published-window').selectOption('last-6-months');
 await panel.locator('[name=intervalHours]').selectOption('1');await panel.locator('[name=credits]').fill('31');await panel.locator('[name=postsPerPlatform]').selectOption('2');await panel.locator('[name=includeAi]').selectOption('1');
 await page.getByRole('tab',{name:'Tổng quan',exact:true}).click();await page.getByRole('tab',{name:'Cài đặt',exact:true}).click();assert.equal(await panel.getByLabel('Từ khóa tìm trên nền tảng').inputValue(),'giao hàng chậm');assert.equal(reads.filter(p=>p===path).length,1);
 await panel.getByRole('button',{name:'Xem dự toán',exact:true}).click();await panel.getByText('Dự toán phạm vi theo cài đặt hiện tại.',{exact:true}).waitFor();
 assert.deepEqual(await panel.locator('.topic-kpi strong').allTextContents(),['720','15','30','60']);assert.equal(writes.length,1);assert.equal(writes[0].body.revision,0);
 fs.mkdirSync('artifacts/ui-check/topic-watch',{recursive:true});await page.screenshot({path:'artifacts/ui-check/topic-watch/light.png',fullPage:true,animations:'disabled'});
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');await page.screenshot({path:'artifacts/ui-check/topic-watch/dark.png',fullPage:true,animations:'disabled'});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.ok((await panel.locator('.bt-watch-pill').evaluateAll(pills=>pills.map(pill=>pill.getBoundingClientRect().height))).every(height=>height>=44));
 await page.screenshot({path:'artifacts/ui-check/topic-watch/mobile.png',fullPage:true,animations:'disabled'});await page.setViewportSize({width:1440,height:1050});
 await panel.getByRole('button',{name:'Lưu cấu hình',exact:true}).click();await panel.getByText('Đã lưu cấu hình quét tự động.',{exact:true}).waitFor();assert.equal(draft.revision,1);assert.deepEqual(draft.plan.platforms,['facebook','threads','tiktok','youtube']);assert.equal(draft.plan.publishedWindow,'last-6-months');
 await panel.getByLabel('Từ khóa tìm trên nền tảng').fill('bản sửa chưa lưu');assert.equal(await panel.locator('.topic-kpi').count(),0);
 conflict=true;await panel.getByRole('button',{name:'Lưu cấu hình',exact:true}).click();await panel.getByText('Bản nháp đã được sửa ở nơi khác. Tải lại trước khi lưu.',{exact:true}).waitFor();assert.equal(await panel.getByLabel('Từ khóa tìm trên nền tảng').inputValue(),'bản sửa chưa lưu');assert.equal(writes.at(-1).body.revision,1);
 draft.scopeChanged=true;await panel.getByRole('button',{name:'Làm mới cấu hình',exact:true}).click();await panel.getByText(/Phạm vi chủ đề vừa thay đổi/).waitFor();assert.equal(await panel.getByLabel('Từ khóa tìm trên nền tảng').inputValue(),'giao hàng chậm');
 delayRead=true;const requested=new Promise(resolve=>pendingRead=resolve);await panel.getByRole('button',{name:'Làm mới cấu hình',exact:true}).click();await requested;
 await page.locator('.topic-choice').filter({hasText:topics[1].name}).click();await panel.getByLabel('Từ khóa tìm trên nền tảng').waitFor();assert.equal(await panel.getByLabel('Từ khóa tìm trên nền tảng').inputValue(),'Internet');releaseRead();
 await page.waitForResponse(r=>new URL(r.url()).pathname===path);assert.equal(await panel.getByLabel('Từ khóa tìm trên nền tảng').inputValue(),'Internet');
 assert.equal(writes.length,3);assert.ok(writes.every(w=>w.path.startsWith(path)));assert.deepEqual(errors,[]);
 console.log('PASS watch UI: lazy read, keyboard tab, preserve edits, explicit preview/save, revision conflict, scope notice, stale response, dark/mobile, no automatic paid work');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
