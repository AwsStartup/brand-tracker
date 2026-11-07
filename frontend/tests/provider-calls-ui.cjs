const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],reads=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));const run='11111111-1111-1111-1111-111111111111';
 const row={runId:run,provider:'OpenAI',model:'<img src=x onerror=alert(1)>',kind:'Generation',state:'TransportUnknown',startedUtc:'2026-10-11T00:00:00Z',operation:'research_selection',inputTokens:null,outputTokens:null,estimatedVnd:null,requestId:'req_safe'};
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;let json=[];if(req.method()!=='GET')writes.push(path);
  if(path==='/api/account/me')json={enabled:true,user:{id:'admin',name:'Admin',email:'admin@example.test',role:'Admin'}};
  else if(path==='/api/account/csrf')json={token:'csrf-test'};
  else if(path==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(path==='/api/search')json={items:[],total:0};
  else if(path==='/api/research/communities')json={items:[]};
  else if(path==='/api/billing/plans')json={plans:[],proposals:[],freeSearchLimit:5,checkoutEnabled:false};
  else if(path==='/api/admin/overview')json={customers:2,activeSubscriptions:0,collectedVnd:0,pendingOrders:0,collectedThisMonthVnd:0,paymentsToReview:0,searchesThisMonth:0,crawlBacklog:0};
  else if(['/api/admin/users','/api/admin/orders','/api/admin/payments'].includes(path))json={items:[],total:0};
  else if(path==='/api/admin/business/provider-calls'){
   reads.push(Object.fromEntries(url.searchParams));const kind=url.searchParams.get('kind'),offset=Number(url.searchParams.get('offset'));
   json=kind==='Embedding'?{total:0,nextOffset:null,items:[]}:offset===25?{total:26,nextOffset:null,items:[{...row,kind:'EmbeddingCache',state:'CacheHit',inputTokens:0,outputTokens:0,totalTokens:0,estimatedVnd:0}]}:{total:26,nextOffset:25,items:[row]};
  }
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#account');await page.waitForFunction(()=>typeof businessReady!=='undefined'&&businessReady);
 await page.evaluate(()=>showPage('admin'));const panel=page.locator('#provider-calls');await panel.waitFor();assert.equal(reads.length,0);
 await panel.locator(':scope > summary').click();await panel.getByText('Chi phí chưa xác định',{exact:true}).waitFor();
 await panel.locator('.provider-call-row > summary').click();await panel.getByText('req_safe',{exact:true}).waitFor();
 assert.equal(await panel.locator('img').count(),0);assert.match(await panel.innerText(),/Input\nChưa có/);
 fs.mkdirSync('artifacts/ui-check/provider-calls',{recursive:true});await panel.screenshot({path:'artifacts/ui-check/provider-calls/light.png'});
 await panel.getByRole('button',{name:'Xem cùng lượt',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#provider-calls [role=status]').textContent.includes('Trang 1'));
 assert.equal(reads.at(-1).runId,run);
 await panel.getByRole('button',{name:'Trang sau',exact:true}).click();await panel.getByText('0 ₫ ước tính',{exact:true}).waitFor();assert.equal(reads.at(-1).offset,'25');
 assert.equal(await panel.getByRole('button',{name:'Trang sau',exact:true}).isDisabled(),true);
 await panel.getByRole('button',{name:'Trang trước',exact:true}).click();await panel.getByText('Chi phí chưa xác định',{exact:true}).waitFor();
 await panel.getByLabel('Loại lời gọi',{exact:true}).selectOption('Embedding');await panel.getByRole('button',{name:'Lọc nhật ký',exact:true}).click();await panel.getByText('Chưa có bản ghi phù hợp.',{exact:false}).waitFor();assert.equal(reads.at(-1).kind,'Embedding');
 await panel.getByLabel('Loại lời gọi',{exact:true}).selectOption('all');await panel.getByLabel('Mã lượt nghiên cứu',{exact:true}).fill('');await panel.getByRole('button',{name:'Lọc nhật ký',exact:true}).click();await panel.getByText('Chi phí chưa xác định',{exact:true}).waitFor();await panel.locator('.provider-call-row > summary').click();
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');await panel.screenshot({path:'artifacts/ui-check/provider-calls/dark.png'});
 await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.querySelector('#studio-sidebar').getBoundingClientRect().right<=1);
 await panel.scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:'artifacts/ui-check/provider-calls/mobile.png'});
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);console.log('PASS journal lazy read, unknown usage, cache zero, escaped metadata, filters, pagination, dark/mobile, no AI writes');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
