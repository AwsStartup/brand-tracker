const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],posts=[],keys=new Map();
 let responseMode='lost',hold=false,release,queueFail=false,csrfRequests=0;
 page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{
  const request=route.request(),url=new URL(request.url()),p=url.pathname;let json=[];
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/account/csrf'){csrfRequests++;json={token:'session-token'};}
  else if(p==='/api/status')json={sources:[{id:'facebook',enabled:true},{id:'threads',enabled:false}],intelligence:{configured:false}};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/sources/facebook/threads/batch'){
   const headers=request.headers(),body=request.postDataJSON(),idempotency=headers['idempotency-key'];
   assert.equal(headers['x-csrf-token'],'session-token');assert.ok(idempotency);assert.equal(body.source,'facebook');
   posts.push({key:idempotency,body});const replayed=keys.has(idempotency);if(!replayed)keys.set(idempotency,'job-'+keys.size);
   if(hold)await new Promise(resolve=>release=resolve);
   if(responseMode==='lost')return route.abort('failed');
   if(responseMode==='html')return route.fulfill({status:502,contentType:'text/html',body:'Bad gateway'});
   json={runIds:[keys.get(idempotency)],submitted:1,duplicatesRemoved:1,replayed};
  }else if(p==='/api/runs'&&queueFail)return route.fulfill({status:503,json:{title:'Queue unavailable'}});
  else if(p.startsWith('/api/runs/'))json={state:'Partial',postId:'facebook:t3_123',observedComments:2,requestCount:1};
  return route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#sources');await page.locator('#crawl-source').selectOption('facebook');
 await page.evaluate(()=>{accountState={enabled:true};csrfToken=null;});
 await page.locator('#batch-urls').fill('https://www.facebook.com/123\nhttps://www.facebook.com/page/posts/123/');
 await page.locator('#batch-button').click();await page.waitForFunction(()=>!SourceCollection.busy&&document.querySelector('#message').textContent.length>0);
 assert.equal(posts.length,1);assert.equal(keys.size,1);assert.equal(csrfRequests,1);
 responseMode='success';hold=true;const retry=page.locator('#batch-button').click();await retry;
 await page.waitForFunction(()=>SourceCollection.busy);while(!release)await new Promise(r=>setTimeout(r,10));
 assert.equal(await page.locator('#crawl-source').isDisabled(),true);assert.equal(await page.locator('#max-comments').isDisabled(),true);
 await page.evaluate(()=>{updateSource();SourceCollection.submit('single');});assert.equal(await page.locator('#batch-button').isDisabled(),true);assert.equal(posts.length,2);
 release();hold=false;await page.waitForFunction(()=>!SourceCollection.busy);
 assert.equal(posts[0].key,posts[1].key);assert.equal(keys.size,1);assert.match(await page.locator('#batch-result').innerText(),/khôi phục yêu cầu/);
 assert.equal(await page.locator('#crawl-source').isDisabled(),false);
 // A deliberate new collection after acknowledgement gets its own key.
 await page.locator('#batch-button').click();await page.waitForFunction(()=>!SourceCollection.busy);assert.notEqual(posts[1].key,posts[2].key);assert.equal(keys.size,2);
 // Invalid per-thread budgets are rejected before another request.
 await page.locator('#max-comments').fill('1.5');await page.locator('#batch-button').click();await page.getByText('Giới hạn bình luận phải là số nguyên từ 1 đến 5.000.',{exact:true}).waitFor();assert.equal(posts.length,3);
 await page.locator('#max-comments').fill('50');
 responseMode='html';await page.locator('#batch-button').click();await page.waitForFunction(()=>!SourceCollection.busy);assert.match(await page.locator('#message').innerText(),/HTTP 502/);const uncertain=posts.at(-1).key;
 responseMode='success';queueFail=true;await page.locator('#batch-button').click();await page.waitForFunction(()=>!SourceCollection.busy);assert.equal(posts.at(-1).key,uncertain);assert.match(await page.locator('#batch-result').innerText(),/Đã đưa 1 hội thoại/);assert.equal(await page.locator('#message').innerText(),'');
 // Single submission uses the same CSRF/idempotency path and retains a key on lost acknowledgement.
 queueFail=false;responseMode='lost';await page.locator('#url').fill('https://www.facebook.com/123');await page.locator('#crawl-button').click();await page.waitForFunction(()=>!SourceCollection.busy);const single=posts.at(-1).key;
 responseMode='success';await page.locator('#crawl-button').click();await page.waitForFunction(()=>!SourceCollection.busy);assert.equal(posts.at(-1).key,single);
 // A disabled source remains disabled after a completed/failed request.
 await page.locator('#crawl-source').selectOption('threads');assert.equal(await page.locator('#batch-button').isDisabled(),true);assert.equal(await page.locator('#crawl-button').isDisabled(),true);
 assert.deepEqual(errors,[]);console.log('PASS authenticated CSRF for single/bulk, retry idempotency, explicit recollection, busy lock, source snapshot, budget validation, non-JSON errors, acknowledged queue failures and disabled source');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
