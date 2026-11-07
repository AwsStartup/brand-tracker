const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[],requests=[];let fail=true,polls=0,reloads=0;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{
  const path=decodeURIComponent(new URL(route.request().url()).pathname);let json=[];
  if(path==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(path==='/api/account/csrf')json={token:'test'};
  else if(path==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(path==='/api/search')json={items:[],total:0};
  else if(path==='/api/research/communities')json={items:[]};
  else if(path.endsWith('/refresh')){requests.push(route.request().postDataJSON());if(fail){fail=false;return route.fulfill({status:503,json:{title:'Temporary failure'}});}json={id:'run-refresh'};}
  else if(path==='/api/runs/run-refresh'){polls++;json={state:polls===1?'Running':'Partial',observedComments:52,requestCount:4,maxRequests:4,errorCode:polls===1?null:'RequestBudget'};}
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/');
 await page.evaluate(()=>{
  currentThreadId='facebook:t3_123';showPage('thread');window.testReloads=0;openThread=async()=>{window.testReloads++;};
  mountThreadRefresh(document.querySelector('#thread-body'),{source:'facebook',availability:'Available'},'facebook:t3_123');
 });
 const panel=page.locator('#thread-body .thread-refresh');await panel.locator('summary').click();
 await panel.getByLabel('Comment mới tối đa').fill('25');await panel.getByLabel('Lượt tải tối đa').fill('4');
 await panel.getByRole('button',{name:'Cập nhật từ nguồn',exact:true}).click();
 await panel.getByText('Temporary failure',{exact:true}).waitFor();
 await panel.getByRole('button',{name:'Cập nhật từ nguồn',exact:true}).click();
 await panel.getByRole('button',{name:'Tải dữ liệu mới',exact:true}).waitFor();
 assert.equal(requests.length,2);assert.equal(requests[0].requestKey,requests[1].requestKey);
 assert.equal(requests[1].maxNewComments,25);assert.equal(requests[1].maxRequests,4);
 assert.equal(await page.evaluate(()=>window.testReloads),0,'poll must not replace reader');
 assert.match(await panel.innerText(),/Cập nhật một phần/);
 await panel.getByRole('button',{name:'Tải dữ liệu mới',exact:true}).click();
 assert.equal(await page.evaluate(()=>window.testReloads),1);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.evaluate(()=>{businessSession={enabled:true,user:{role:'Member'}};const h=document.createElement('div');h.id='member-refresh';document.body.append(h);mountThreadRefresh(h,{source:'facebook'},'facebook:t3_123');});
 assert.equal(await page.locator('#member-refresh .thread-refresh').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS refresh retry key, budget, progress, explicit reader reload, mobile and member visibility.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
