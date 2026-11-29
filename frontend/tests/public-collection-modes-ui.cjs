// Anonymous collection modes with an approved brand and missing native browser.
const {chromium}=require('../../tools/native-search/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const brand='11111111-1111-1111-1111-111111111111',run='22222222-2222-2222-2222-222222222222';
(async()=>{
 const assets=path.resolve(__dirname,'../public');const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname,file=path.resolve(assets,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(assets+path.sep)){res.writeHead(404).end();return;}fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage(),errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname;let json=[];
   if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
   if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
   else if(p==='/api/search')json={items:[],total:0};
   else if(p==='/api/research/communities')json={items:[]};
   else if(p==='/api/billing/plans')json={plans:[],checkoutEnabled:false};
   else if(p==='/api/crm/brands')json=[{id:brand,name:'AWS'}];
   else if(p.endsWith('/identity'))json={brandId:brand,revision:1,definition:{canonicalName:'Amazon Web Services',reviewStatus:'Approved'}};
   else if(p.endsWith('/identity/queries'))json={brandId:brand,profileRevision:1,reviewStatus:'Approved',queries:[{platform:'facebook',query:'Amazon Web Services'}]};
   else if(p==='/api/research/live/capabilities')json={enabled:false,configured:true,browserReady:false,platforms:['facebook','threads','tiktok','youtube','reddit'].map(id=>({id,enabled:false,fetchEnabled:true,publicSearchEnabled:['youtube','tiktok'].includes(id),sorts:['relevance'],timeRanges:['all'],setup:'BrowserMissing'}))};
   else if(p==='/api/research/live'&&req.method()==='POST'){requests.push(req.postDataJSON());json={id:run,state:'Queued'};}
   else if(p==='/api/research/live/'+run)json={id:run,state:'Complete',collectionMode:requests.at(-1)?.collectionMode,coverage:'Synthetic only',
    progress:requests.at(-1)?.collectionMode==='urls'?[{source:'youtube',state:'Collected',found:2,collected:2}]:[],evidence:[],answer:null};
   await route.fulfill({json});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/#collect');
  await page.waitForFunction(()=>window.businessSession?.enabled===false);
  await page.evaluate(()=>{window.businessSession={enabled:true,user:{id:'public-mode-owner',role:'BusinessUser'}};showPage('collect');});
  await page.locator('#collection-brand option[value="'+brand+'"]').waitFor({state:'attached'});await page.locator('#collection-brand').selectOption(brand);
  await page.locator('#discovery-query').fill('AWS có vấn đề gì cần xử lý?');await page.waitForFunction(()=>document.querySelector('#collection-brand-query')?.options.length===1);
  assert.equal(await page.locator('#live-collection-mode').inputValue(),'public-web','Prefer configured anonymous discovery');
  await page.locator('#live-collection-mode').selectOption('');assert.equal(await page.locator('#live-search-start').isDisabled(),true);
  await page.locator('#live-collection-mode').selectOption('urls');const urls=page.getByRole('textbox',{name:'URL bài viết'});await urls.waitFor();assert.equal(await urls.isDisabled(),false);
  await page.locator('#discovery-query').fill('');
  await urls.fill('http://www.youtube.com/watch?v=3XFODda6YXo');
  assert.equal(await page.locator('#live-search-start').isDisabled(),true);
  const values=['https://www.youtube.com/watch?v=3XFODda6YXo','https://youtu.be/jNQXAC9IVRw',
    'https://www.tiktok.com/@fixture/video/1234567890123456789','https://redd.it/test123'];
  await urls.fill(values.join('\n'));
  assert.equal(await page.locator('#live-published-window').isVisible(),false);
  await page.waitForFunction(()=>!document.querySelector('#live-search-start').disabled);await page.locator('#live-search-start').click();await page.waitForFunction(()=>document.querySelector('#discovery-status')?.textContent==='Hoàn tất');
  assert.equal(requests.length,1);assert.equal(requests[0].collectionMode,'urls');assert.equal(requests[0].identity.brandId,brand);assert.deepEqual(requests[0].seedUrls,values);assert.equal(requests[0].focus,undefined);assert.equal(requests[0].synthesize,false);assert.deepEqual([...requests[0].platforms].sort(),['reddit','tiktok','youtube']);
  assert.match(requests[0].q,/^Phản hồi về /);assert.equal(requests[0].publishedWindow,undefined);
  await page.getByRole('heading',{name:'Thu thập từ URL · Hoàn tất'}).waitFor();
  await page.evaluate(()=>showPage('collect'));await page.locator('#live-collection-mode').selectOption('public-web');
  await page.locator('#discovery-query').fill('AWS có vấn đề gì cần xử lý?');
  await page.locator('#live-published-window').selectOption('last-7-days');
  await page.waitForFunction(()=>!document.querySelector('#live-search-start').disabled);await page.locator('#live-search-start').click();await page.waitForFunction(()=>document.querySelector('#discovery-status')?.textContent==='Hoàn tất');
  assert.equal(requests[1].publishedWindow,'last-7-days');
  assert.equal(requests.length,2);assert.equal(requests[1].collectionMode,'public-web');assert.deepEqual(requests[1].seedUrls,[]);assert.deepEqual(requests[1].sorts,{});assert.notEqual(requests[1].requestKey,requests[0].requestKey);assert.deepEqual(errors,[]);
  console.log('PASS public collection modes: approved identity + URL-only without native browser; explicit public discovery; source inference, scopes and idempotency');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
