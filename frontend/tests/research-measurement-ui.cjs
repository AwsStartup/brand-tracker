const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const original='11111111-1111-1111-1111-111111111111',cache='22222222-2222-2222-2222-222222222222';let feedback=null,fail=false;
 const answer={id:original,status:'limited',overview:'[Mô phỏng] Chọn vấn đề từ bằng chứng hội thoại',plan:{scope:{mode:'startup'}},coverage:{selectedPosts:1,sampledComments:2,availableComments:5,catalogPosts:1,availablePosts:1},findings:[],dataGaps:[],usage:{calls:0,inputTokens:0,outputTokens:0},asOfUtc:'2026-10-11T00:00:00Z',replayed:true,cache:{hit:true,historical:true}};
 await page.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,method=req.method();let json=[];
  if(method!=='GET'){writes.push({path,method});assert.equal(req.headers()['x-csrf-token'],'csrf-test');}
  if(path==='/api/account/me')json={enabled:true,user:{id:'admin',name:'Admin',email:'admin@example.test',role:'Admin'}};
  else if(path==='/api/account/csrf')json={token:'csrf-test'};
  else if(path==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(path==='/api/search')json={items:[],total:0};
  else if(path==='/api/research/communities')json={items:[]};
  else if(path==='/api/billing/plans')json={plans:[],proposals:[],freeSearchLimit:5,checkoutEnabled:false};
  else if(path==='/api/admin/overview')json={customers:2,activeSubscriptions:0,collectedVnd:0,pendingOrders:0,collectedThisMonthVnd:0,paymentsToReview:0,searchesThisMonth:0,crawlBacklog:0};
  else if(['/api/admin/users','/api/admin/orders','/api/admin/payments'].includes(path))json={items:[],total:0};
  else if(path.startsWith('/api/account/research-feedback/')){
   if(method==='PUT'){if(fail)return route.fulfill({status:409,json:{title:'Bằng chứng đã thay đổi; cần nghiên cứu lại.'}});feedback=req.postDataJSON();return route.fulfill({status:204});}
   if(method==='DELETE'){feedback=null;return route.fulfill({status:204});}json={runId:original,...feedback};
  }else if(path==='/api/admin/business/research-metrics')json={sampledRuns:3,truncated:false,limit:10000,configuredRateEstimateVnd:60,unknownCostRuns:1,inputTokens:30,outputTokens:15,incompleteRuns:1,cacheRuns:1,refundedRuns:1,
   quality:{eligibleAnswers:2,ratedAnswers:1,usefulAnswers:0,partialAnswers:1,notUsefulAnswers:0,responsePercent:50,usefulAmongRatedPercent:0,excludedRatings:1,reasons:[{reason:'MissingContext',count:1}]},
   items:[{id:original,provider:'OpenAI',model:'<img src=x onerror=alert(1)>',createdUtc:'2026-10-11T00:00:00Z',rateVersion:'test-v1',estimate:{status:'Estimated',estimatedAiVnd:60}},{id:cache,createdUtc:'2026-10-11T00:00:00Z',refunded:true,estimate:{status:'UsageIncomplete',estimatedAiVnd:null}}]};
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#account');await page.waitForFunction(()=>typeof businessReady!=='undefined'&&businessReady);
 await page.evaluate(answer=>{showPage('problems');window.renderResearchAnswer(answer);},answer);
 const panel=page.locator('.research-feedback');await panel.locator('summary').click();await panel.getByLabel('Mức hữu ích',{exact:true}).selectOption('Useful');
 await panel.getByLabel('Lý do · tùy chọn',{exact:true}).selectOption('Relevant');await panel.getByRole('button',{name:'Lưu đánh giá',exact:true}).click();await panel.getByText('Đã lưu đánh giá.',{exact:false}).waitFor();assert.deepEqual(feedback,{rating:'Useful',reason:'Relevant'});
 await page.evaluate(answer=>window.renderResearchAnswer({...answer,id:'22222222-2222-2222-2222-222222222222'}),answer);
 await panel.locator('summary').click();await page.waitForFunction(()=>document.querySelector('.feedback-form select')?.value==='Useful');
 fail=true;await panel.getByLabel('Mức hữu ích',{exact:true}).selectOption('Partial');await panel.getByRole('button',{name:'Lưu đánh giá',exact:true}).click();await panel.getByText('Bằng chứng đã thay đổi; cần nghiên cứu lại.',{exact:true}).waitFor();assert.equal(feedback.rating,'Useful');
 fail=false;await panel.getByRole('button',{name:'Lưu đánh giá',exact:true}).click();await panel.getByText('Đã lưu đánh giá.',{exact:false}).waitFor();assert.equal(feedback.rating,'Partial');
 fs.mkdirSync('artifacts/ui-check/research-measurement',{recursive:true});await panel.screenshot({path:'artifacts/ui-check/research-measurement/feedback.png'});
 await panel.getByRole('button',{name:'Gỡ đánh giá',exact:true}).click();await panel.getByText('Đã gỡ đánh giá.',{exact:true}).waitFor();assert.equal(feedback,null);
 assert.ok(writes.every(r=>r.path.startsWith('/api/account/research-feedback/')),'Feedback never calls paid research');
 await page.evaluate(()=>showPage('admin'));const metrics=page.locator('#research-measurement');await metrics.locator('summary').click();await metrics.getByText('Theo dõi nghiên cứu trong 30 ngày',{exact:true}).waitFor();
 await metrics.getByText('30 lượt mới nhất · đối chiếu chi phí',{exact:true}).click();await metrics.getByText('OpenAI / <img src=x onerror=alert(1)>',{exact:true}).waitFor();assert.equal(await metrics.locator('img').count(),0);
 assert.match(await metrics.innerText(),/không phải độ chính xác AI/);assert.match(await metrics.innerText(),/Usage chưa đầy đủ · Chưa xác định/);
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');await metrics.screenshot({path:'artifacts/ui-check/research-measurement/metrics-dark.png'});
 await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.querySelector('#studio-sidebar').getBoundingClientRect().right<=1);
 await metrics.scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:'artifacts/ui-check/research-measurement/metrics-mobile.png'});
 assert.deepEqual(errors,[]);console.log('PASS feedback save/cache/edit/remove/stale error, no AI writes, CSRF, cost unknowns, escaped ledger, dark/mobile');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
