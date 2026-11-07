const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const page=await browser.newPage(),errors=[];let writes=0;page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let json=[];
  if(route.request().method()==='POST')writes++;
  if(path==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(path==='/api/status')json={sources:[],intelligence:{configured:true}};
  else if(path==='/api/search')json={items:[],total:0};
  else if(path==='/api/research/communities')json={items:[]};
  else if(path.endsWith('/intelligence'))json={status:'Complete',problems:[],run:{id:'reuse-test',observed:12,eligible:12,selected:12,processed:12,reused:11,rejected:0,providerCalls:1,embeddingCalls:1,inputTokens:80,outputTokens:30}};
  else if(path.endsWith('/problem-graph'))json={nodes:[],edges:[]};
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/');
 await page.evaluate(async()=>{window.loadCommentQuality=()=>{};currentThreadId='hackernews:p';showPage('thread');await loadIntelligence(currentThreadId);});
 assert.match(await page.locator('#analysis-metrics').textContent(),/Tái sử dụng/);
 const metric=page.locator('#analysis-metrics .metric').filter({hasText:'Tái sử dụng'});
 assert.equal(await metric.locator('strong').textContent(),'11');
 assert.match(await page.locator('#analysis-metrics').textContent(),/không gọi lại AI hoặc embedding/);
 assert.match(await page.locator('#analysis-metrics').textContent(),/Kết luận toàn bài vẫn cần tổng hợp lại/);
 assert.equal(writes,0);assert.deepEqual(errors,[]);
 console.log('PASS extraction cache count and cost explanation, no automatic analysis requests.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
