const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[],requests=[];
 const id='11111111-1111-1111-1111-111111111111';let traceMode='ok';
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{
  const request=route.request(),p=new URL(request.url()).pathname;requests.push({method:request.method(),p});let json=[];
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
  else if(p==='/api/research/history')json={items:[{kind:'answers',id,question:'Đối soát đơn hàng <img src=x onerror=alert(1)>',state:'Failed',createdUtc:'2026-10-12T00:00:00Z',calls:2,embeddings:0,inputTokens:20,outputTokens:4,cached:false,canOpen:false}],total:1,nextOffset:null};
  else if(p==='/api/account/research-traces/'+id){
   if(traceMode==='stale')return route.fulfill({status:409,json:{title:'Nội dung đã thay đổi; không xuất trace cũ.'}});
   if(traceMode==='old')return route.fulfill({status:404,json:{title:'Lượt này chưa có trace truy hồi.'}});
   json={schemaVersion:1,kind:'research-retrieval-trace',originalRunId:id,executionState:'Failed',labelingStatus:'pending-human-review',trace:{stage:'SamplePacked',posts:[],comments:[],packed:[]}};
  }
  return route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#explore');
 await page.evaluate(()=>{window.businessSession={enabled:true,user:{role:'Member'}};});
 await page.locator('#research-history>summary').click();
 const trace=page.getByRole('button',{name:'Tải trace',exact:true});await trace.waitFor();
 assert.equal(await page.getByRole('button',{name:'Xem lại',exact:true}).count(),0);
 const downloadPromise=page.waitForEvent('download');await trace.click();const download=await downloadPromise;
 assert.equal(download.suggestedFilename(),'problemradar-trace-'+id+'.json');
 const data=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
 assert.equal(data.executionState,'Failed');assert.equal(data.labelingStatus,'pending-human-review');
 assert.match(await page.locator('#research-history>p').innerText(),/không gọi AI/);
 traceMode='stale';await trace.click();await page.getByText('Nội dung đã thay đổi; không xuất trace cũ.',{exact:true}).waitFor();
 assert.equal(await trace.isDisabled(),false);
 traceMode='old';await trace.click();await page.getByText('Lượt này chưa có trace truy hồi.',{exact:true}).waitFor();
 assert.equal(await page.locator('.research-history-list img').count(),0);
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>document.querySelector('#studio-sidebar').getBoundingClientRect().right<=0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 assert.equal(requests.filter(r=>r.method==='POST').length,0);
 assert.deepEqual(errors,[]);
 console.log('PASS read-only trace download, failed receipt, stale/missing errors, escaped question and mobile layout');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
