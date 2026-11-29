const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
function fixture(days=30,empty=false){return {asOfUtc:'2026-10-11T00:00:00Z',days,timezone:'Asia/Ho_Chi_Minh',storedPosts:empty?0:45,storedComments:empty?0:3200,unavailable:12,
 daily:Array.from({length:days},(_,i)=>({date:new Date(Date.UTC(2026,9,12-days+i)).toISOString().slice(0,10),posts:empty?0:2+i%3,comments:empty?0:40+i%7*14,answers:empty?0:8+i%5,cached:empty?0:3,failed:empty?0:i%3,collectedVnd:empty?0:i%5===0?299000:0,paidOrders:empty?0:i%5===0?1:0})),
 sources:empty?[]:[{source:'reddit-archive',posts:25,comments:1800,replies:500,scoreKnown:1700},{source:'youtube',posts:12,comments:800,replies:160,scoreKnown:740},{source:'facebook',posts:8,comments:600,replies:100,scoreKnown:500}],
 answerStates:empty?[]:[{name:'Complete',count:90},{name:'Failed',count:4},{name:'Running',count:2}],cachedAnswers:empty?0:24,
 quality:empty?{eligible:0,rated:0,useful:0,partial:0,notUseful:0,responsePercent:null,usefulPercent:null}:{eligible:60,rated:20,useful:13,partial:5,notUseful:2,responsePercent:33.3,usefulPercent:65},
 ai:{totalCalls:empty?0:120,sampledCalls:empty?0:120,truncated:false,knownCostCalls:empty?0:80,unknownCostCalls:empty?0:40,estimatedVnd:null,inputTokens:58000,outputTokens:3400,usageKnownCalls:empty?0:100,p50Ms:empty?null:1400,p95Ms:empty?null:4500,kinds:[{name:'Generation',count:90},{name:'EmbeddingCache',count:30}],states:[{name:'ResponseReceived',count:90},{name:'CacheHit',count:30}]},
 crawlStates:[{name:'Partial',count:3}],filters:[{name:'Keep',count:3100},{name:'Review',count:100}],newMembers:empty?0:12,collectedVnd:empty?0:1794000,discountVnd:0,paidOrders:empty?0:6,activePaidAccounts:empty?0:8,paymentsToReview:2,publishedPlans:2,paymentConfigured:true,checkoutEnabled:false,emailReady:false,jobsEnabled:true};}
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],reads=[],writes=[];let mode='normal';page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;let json=[];if(req.method()!=='GET')writes.push(path);
  if(path==='/api/account/me')json={enabled:true,user:{id:'admin',name:'Admin',email:'admin@example.test',role:'Admin'}};
  else if(path==='/api/account/csrf')json={token:'csrf-test'};
  else if(path==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(path==='/api/search')json={items:[],total:0};
  else if(path==='/api/research/communities')json={items:[]};
  else if(path==='/api/billing/plans')json={plans:[],proposals:[],freeSearchLimit:5,checkoutEnabled:false};
  else if(path==='/api/admin/data-recovery')json={asOfUtc:'2026-10-11T00:00:00Z',missingText:0,bySource:[],snapshots:[],roots:[],history:[]};
  else if(path==='/api/admin/overview')json={customers:2,activeSubscriptions:0,collectedVnd:0,pendingOrders:0,collectedThisMonthVnd:0,paymentsToReview:0,searchesThisMonth:0,crawlBacklog:0};
  else if(['/api/admin/users','/api/admin/orders','/api/admin/payments'].includes(path))json={items:[],total:0};
  else if(path==='/api/admin/analytics/studio'){
   const days=Number(url.searchParams.get('days'));reads.push(days);
   if(mode==='error')return route.fulfill({status:503,json:{title:'Dữ liệu đang bảo trì. Hãy thử lại.'}});
   if(mode==='race'&&days===7)await new Promise(resolve=>setTimeout(resolve,250));
   json=fixture(days,mode==='empty');if(mode==='unsafe')json.sources[0].source='<img src=x onerror=alert(1)>';
  }
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#account');await page.waitForFunction(()=>typeof businessReady!=='undefined'&&businessReady);assert.equal(reads.length,0);assert.equal(await page.locator('script[src*="echarts.v"]').count(),0);
 await page.evaluate(()=>showPage('admin'));const root=page.locator('#studio-analytics');await root.locator('.analytics-chart svg').first().waitFor();assert.equal(await root.locator('.analytics-chart svg').count(),6);
 assert.match(await root.innerText(),/65%/);assert.match(await root.innerText(),/Chi phí AI đã biết\s+Chưa xác định/i);
 const tables=root.locator('.analytics-data');await tables.first().locator('summary').click();assert.equal(await tables.first().locator('tbody tr').count(),30);await tables.first().locator('summary').click();
 const getOption=()=>page.evaluate(()=>echarts.getInstanceByDom(document.getElementById('analytics-volume')).getOption());assert.equal((await getOption()).tooltip[0].renderMode,'richText');
 fs.mkdirSync('artifacts/ui-check/studio-analytics',{recursive:true});await page.waitForTimeout(600);await page.screenshot({path:'artifacts/ui-check/studio-analytics/desktop-light.png'});
 const count=reads.length;await page.evaluate(()=>showPage('account'));assert.equal(await page.evaluate(()=>echarts.getInstanceByDom(document.getElementById('analytics-volume'))==null),true);
 await page.evaluate(()=>showPage('admin'));await root.locator('.analytics-chart svg').first().waitFor();assert.equal(reads.length,count);assert.equal(await root.locator('.analytics-chart svg').count(),6);
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');await page.waitForFunction(()=>{const expected=getComputedStyle(document.body).getPropertyValue('--text').trim();return !!expected&&echarts.getInstanceByDom(document.getElementById('analytics-volume')).getOption().textStyle.color===expected;});await page.waitForTimeout(600);await page.screenshot({path:'artifacts/ui-check/studio-analytics/desktop-dark.png'});
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>echarts.getInstanceByDom(document.getElementById('analytics-volume')).getOption().animation===false);
 await root.getByLabel('Khoảng thời gian dashboard',{exact:true}).selectOption('90');await page.waitForFunction(()=>document.querySelector('#studio-analytics .analytics-status').textContent.includes('90 ngày lịch'));await root.locator('.analytics-chart svg').first().waitFor();assert.equal((await getOption()).dataZoom.length,2);
 mode='race';await root.getByLabel('Khoảng thời gian dashboard',{exact:true}).selectOption('7');await root.getByLabel('Khoảng thời gian dashboard',{exact:true}).selectOption('30');await page.waitForTimeout(400);assert.match(await root.locator('.analytics-status').innerText(),/30 ngày lịch/);assert.equal((await getOption()).xAxis[0].data.length,30);
 mode='unsafe';await root.getByRole('button',{name:'Cập nhật số liệu',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#studio-analytics .analytics-status').textContent.includes('ngày lịch'));await root.locator('.analytics-data').nth(3).locator('summary').click();await root.getByRole('cell',{name:'<img src=x onerror=alert(1)>',exact:true}).waitFor();assert.equal(await root.locator('img').count(),0);
 await root.locator('.analytics-data').nth(3).locator('summary').click();await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>{const sb=document.querySelector('#bt-admin-sidebar')||document.querySelector('#studio-sidebar');return !sb||sb.getBoundingClientRect().right<=1;});await root.scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:'artifacts/ui-check/studio-analytics/mobile-dark.png'});
 mode='empty';await root.getByRole('button',{name:'Cập nhật số liệu',exact:true}).click();await root.getByText('Chưa có mẫu',{exact:true}).waitFor();assert.equal(await root.locator('.analytics-empty').count(),6);assert.equal(await root.locator('.analytics-chart svg').count(),0);
 mode='error';await root.getByRole('button',{name:'Cập nhật số liệu',exact:true}).click();await root.getByText('Dữ liệu đang bảo trì. Hãy thử lại.',{exact:true}).waitFor();assert.equal(await root.locator('.analytics-kpi').count(),0);
 assert.equal(await page.locator('script[src*="echarts.v"]').count(),1);
 mode='normal';await page.route('**/vendor/echarts.v6.1.0.min.js',route=>route.abort());await page.reload();await page.waitForFunction(()=>typeof businessReady!=='undefined'&&businessReady);await page.evaluate(()=>showPage('admin'));
 await page.waitForFunction(()=>document.querySelector('#studio-analytics .analytics-status')?.textContent.includes('Không tải được thư viện'));assert.equal(await root.locator('.analytics-data').count(),6);assert.equal(await root.locator('.analytics-kpi').count(),6);
 await root.getByRole('button',{name:'Khôi phục dữ liệu',exact:true}).click();await page.locator('#data-recovery').getByText('Không có nhóm Expired thiếu body.',{exact:true}).waitFor();assert.equal(await page.locator('#data-recovery').evaluate(e=>e.open),true);
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);console.log('PASS six charts, real tables, date windows, missing data, request race, lifecycle/cache, theme/motion/mobile, escape, library fallback, recovery navigation, no AI/payment writes');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
