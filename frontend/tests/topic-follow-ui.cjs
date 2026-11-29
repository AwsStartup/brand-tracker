const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1440,height:1050},reducedMotion:'reduce'}),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const id='11111111-1111-1111-1111-111111111111',run='22222222-2222-2222-2222-222222222222';
 const topic={id,name:'FPT Internet',question:'Người dùng FPT gặp khó khăn gì?',mode:'feedback',focus:'FPT',revision:1,savedAnswers:0};
 const plan={query:'FPT lỗi mạng',platforms:['youtube'],intervalHours:6,creditsPer30Days:30,postsPerPlatform:1,includeAi:false},path='/api/account/research-topics/'+id;
 const offlineMessage='Chưa thấy worker đang nhận lịch hoặc lượt thu thập.';
 let follow=null,cycles=[],unread=0,conflict=false,emailReady=false,jobsEnabled=false;
 await page.route('**/api/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname;let json;
  if(req.method()!=='GET')writes.push({p,body:req.postDataJSON()});
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/account/csrf')json={token:'fixture'};
  else if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/account/research-topics')json=[topic];
  else if(p===path)json={topic,entries:[]};
  else if(p===path+'/watch-draft'){
   if(req.method()==='PUT'){const input=req.postDataJSON();json={...input,revision:(input.revision||0)+1,scopeChanged:false};}
   else json={state:'DraftOnly',draft:{plan,revision:1,topicRevision:1,scopeChanged:false},platforms:[{id:'youtube',enabled:true,setup:'AnonymousUnverified'}]};
  }
  else if(p===path+'/follow'){
   if(req.method()==='PUT'){
    if(conflict)return route.fulfill({status:409,json:{error:'Trạng thái theo dõi đã đổi. Tải lại trước khi cập nhật.'}});
    const v=req.postDataJSON();follow={topicId:id,revision:(follow?.revision||0)+1,enabled:v.enabled,emailEnabled:v.emailEnabled,planJson:JSON.stringify(plan),status:v.enabled?'Active':'Paused',nextRunUtc:'2026-10-12T03:00:00Z'};return route.fulfill({status:204});
   }
   json={follow,rollingCredits:cycles.length,unread,cycles,jobsEnabled,emailAvailable:true,emailReady,
    scheduler:jobsEnabled?{state:'Ready'}:{state:'WorkerOffline',message:offlineMessage}};
  }
  else if(p===path+'/follow/'+run+'/read'){unread=0;cycles[0].readUtc=new Date().toISOString();return route.fulfill({status:204});}
  else if(req.method()==='GET')json=[];else throw Error('Unexpected write '+p);
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/research');
 await page.getByRole('tab',{name:'Cài đặt',exact:true}).click();const panel=page.locator('#topic-panel-watch');await panel.locator('.topic-follow-state').getByText('Đang tắt',{exact:true}).waitFor();assert.equal(writes.length,0);
 assert.equal(await panel.getByLabel('Nhận email hằng ngày',{exact:true}).count(),0);
 await panel.getByText(offlineMessage,{exact:true}).waitFor();
 assert.equal(await panel.getByLabel('Bật theo dõi tự động',{exact:true}).isDisabled(),true);
 jobsEnabled=true;
 await panel.getByRole('button',{name:'Cập nhật thông báo',exact:true}).click();
 await panel.getByText(offlineMessage,{exact:true}).waitFor({state:'hidden'});
 await panel.locator('#topic-watch-published-window').selectOption('this-week');
 await panel.locator('#topic-watch-result-order').selectOption('comments');
 await panel.locator('[name=postsPerPlatform]').selectOption('5');
 await panel.getByLabel('Bật theo dõi tự động',{exact:true}).check();
 await panel.locator('.topic-follow-state').getByText('Đang bật',{exact:true}).waitFor();assert.equal(writes.filter(w=>w.p===path+'/follow').length,1);assert.equal(writes.find(w=>w.p===path+'/follow').body.emailEnabled,false);
 const savedPlan=writes.find(w=>w.p===path+'/watch-draft').body.plan;
 assert.equal(savedPlan.publishedWindow,'this-week');assert.equal(savedPlan.engagementPriority,'comments');assert.equal(savedPlan.postsPerPlatform,5);
 cycles=[{runId:run,state:'Partial',createdUtc:'2026-10-11T09:00:00Z',completedUtc:'2026-10-11T09:05:00Z',newPosts:1,changedPosts:1,
  sources:[{source:'facebook',found:2,collected:0,detail:'PublicationDateUnavailable'}],
  posts:[{id:'youtube:v_fixture',title:'Phản hồi về chất lượng kết nối',source:'youtube'}]}];unread=1;
 await panel.getByRole('button',{name:'Cập nhật thông báo',exact:true}).click();await panel.getByRole('heading',{name:'Thông báo & lịch chạy · 1 chưa đọc',exact:true}).waitFor();assert.equal(await panel.locator('.topic-follow-event.unread').count(),1);
 await panel.getByText('Chi tiết theo nguồn',{exact:true}).click();
 await panel.getByText('Facebook · 2 liên kết · 0 bài đã lưu · Nguồn không cung cấp ngày đăng để đối chiếu.',{exact:true}).waitFor();
 fs.mkdirSync('artifacts/ui-check/topic-follow',{recursive:true});await panel.locator('.topic-follow').screenshot({path:'artifacts/ui-check/topic-follow/light.png',animations:'disabled'});
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');await panel.locator('.topic-follow').screenshot({path:'artifacts/ui-check/topic-follow/dark.png',animations:'disabled'});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await panel.locator('.topic-follow').screenshot({path:'artifacts/ui-check/topic-follow/mobile.png',animations:'disabled'});await page.setViewportSize({width:1440,height:1050});
 await panel.getByRole('button',{name:'Đánh dấu đã đọc',exact:true}).click();await panel.getByRole('heading',{name:'Thông báo & lịch chạy · 0 chưa đọc',exact:true}).waitFor();
 await panel.getByLabel('Tắt theo dõi tự động',{exact:true}).uncheck();await panel.locator('.topic-follow-state').getByText('Đang tắt',{exact:true}).waitFor();assert.equal(follow.emailEnabled,false);
 emailReady=true;conflict=true;
 await panel.getByLabel('Bật theo dõi tự động',{exact:true}).check();
 await panel.getByText('Trạng thái theo dõi đã đổi. Tải lại trước khi cập nhật.',{exact:true}).waitFor();assert.equal(follow.enabled,false);
 assert.deepEqual(errors,[]);
 console.log('PASS follow UI: 1-click toggle switch, direct save+activate, notifications, read, disable, conflict handling, light/dark/mobile');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
