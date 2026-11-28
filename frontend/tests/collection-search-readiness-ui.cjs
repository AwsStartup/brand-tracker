// Regression: an unapproved profile must explain the blocked action beside Search,
// and an explicit switch to manual search must send a valid request without approving it.
const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const A='11111111-1111-1111-1111-111111111111',B='22222222-2222-2222-2222-222222222222';
(async()=>{
 let server,base=process.env.BRANDTRACKER_TEST_BASE;
 if(!base){
  const assets=path.resolve(__dirname,'../public');
  server=http.createServer((request,response)=>{
   const pathname=new URL(request.url,'http://localhost').pathname;
   const file=path.resolve(assets,'.'+(pathname==='/'?'/index.html':pathname));
   if(!file.startsWith(assets+path.sep))return response.writeHead(403).end();
   fs.readFile(file,(error,data)=>{
    if(error)return response.writeHead(404).end();
    response.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.ttf':'font/ttf'})[path.extname(file)]||'application/octet-stream');response.end(data);
   });
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port;
 }
 const browser=await chromium.launch({headless:true});
 try {
  const page=await browser.newPage({viewport:{width:1505,height:850}}),errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(8000);
  let failSubmit=true,lateProfile,approved=false;
  await page.route('**/api/**',async route=>{
   const request=route.request(),endpoint=new URL(request.url()).pathname;let json=[];
   if(endpoint==='/api/account/me')return route.fulfill({status:503,json:{}});
   if(endpoint==='/api/status')json={sources:[{id:'youtube',enabled:true}],intelligence:{configured:false}};
   else if(endpoint==='/api/search')json={items:[],total:0};
   else if(endpoint==='/api/research/communities')json={items:[]};
   else if(endpoint==='/api/billing/plans')json={plans:[],checkoutEnabled:false};
   else if(endpoint==='/api/research/live/capabilities')json={enabled:true,platforms:['facebook','threads','tiktok','youtube','reddit'].map(id=>({id,enabled:id==='youtube',sorts:['relevance'],timeRanges:['all'],setup:'AnonymousUnverified'}))};
   else if(endpoint==='/api/crm/brands')json=[{id:A,name:'aws'},{id:B,name:'FPT Software'}];
   else if(endpoint.endsWith('/identity')){
    if(endpoint.includes(B))await new Promise(resolve=>{lateProfile=resolve;});
    json={brandId:endpoint.includes(B)?B:A,revision:endpoint.includes(B)?1:approved?2:1,definition:{canonicalName:endpoint.includes(B)?'FPT Software':'AWS',reviewStatus:endpoint.includes(B)||approved?'Approved':'Draft'}};
   }else if(endpoint.endsWith('/identity/queries')){
    if(!endpoint.includes(A)||!approved)throw Error('A stale profile must not compile queries after switching to manual');
    json={brandId:A,profileRevision:2,reviewStatus:'Approved',queries:[{platform:'facebook',query:'Amazon Web Services'}]};
   }
   else if(endpoint==='/api/research/live'&&request.method()==='POST'){
    requests.push(request.postDataJSON());
    if(failSubmit){failSubmit=false;return route.fulfill({status:503,json:{title:'Không kết nối được nguồn thử nghiệm'}});}
    json={id:A,state:'Queued'};
   }else if(endpoint==='/api/research/live/'+A)json={id:A,state:'NoResults',coverage:'Fixture only',progress:[],evidence:[]};
   return route.fulfill({json});
  });
  await page.goto(base+'/#collect');
  await page.waitForFunction(()=>window.businessSession?.enabled===false);
  await page.evaluate(()=>{window.businessSession={enabled:true,user:{id:'readiness-owner',role:'BusinessUser'}};showPage('collect');});
  await page.locator('#collection-brand option[value="'+A+'"]').waitFor({state:'attached'});
  await page.locator('#collection-brand').selectOption(A);
  await page.locator('#discovery-query').fill('Khách hàng phản ánh vấn đề gì về AWS?');
  await page.waitForFunction(()=>[...document.querySelectorAll('.bt-summary-row')].some(row=>row.textContent.includes('Trạng thái thiết lập')&&row.querySelector('.bt-summary-val')?.textContent==='Hồ sơ chưa sẵn sàng'));
  const launch=page.locator('#live-search-start'),feedback=page.locator('#live-search-feedback');
  assert.equal(await launch.isDisabled(),true,'Search must be disabled while the selected profile is unapproved');
  await launch.scrollIntoViewIfNeeded();
  assert.match(await feedback.innerText(),/Hồ sơ chưa được lưu và duyệt/);
  assert.equal(await feedback.isVisible(),true);
  assert.equal(await feedback.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}),true,'Explanation must be visible next to the button at the bottom of the form');
  assert.equal(requests.length,0);
  await page.getByRole('button',{name:'Tìm bằng tên thương hiệu',exact:true}).click();
  assert.equal(await page.locator('#collection-brand').inputValue(),'');
  assert.equal(await page.locator('#research-focus').inputValue(),'aws');
  assert.equal(await page.locator('#research-focus').isEditable(),true);
  assert.equal(await page.locator('#live-search-query').isEnabled(),true);
  assert.equal(await launch.isEnabled(),true);
  await launch.click();await page.getByText('Không kết nối được nguồn thử nghiệm',{exact:true}).waitFor();
  assert.equal(requests[0].focus,'aws');assert.equal(requests[0].identity,undefined);
  await page.evaluate(()=>showPage('collect'));await launch.click();
  await page.getByRole('heading',{name:'Tìm trực tiếp · Chưa tìm được bài khả dụng',exact:true}).waitFor();
  assert.equal(requests[0].requestKey,requests[1].requestKey,'Transport retry retains the request key');
  await page.evaluate(()=>showPage('collect'));await page.locator('#collection-brand').selectOption(B);
  await page.waitForFunction(()=>[...document.querySelectorAll('.bt-summary-row')].some(row=>row.textContent.includes('Trạng thái thiết lập')&&row.querySelector('.bt-summary-val')?.textContent==='Đang tải hồ sơ'));
  assert.equal(await launch.isDisabled(),true);
  await page.getByRole('button',{name:'Tìm bằng tên thương hiệu',exact:true}).click();lateProfile();
  await page.waitForTimeout(150);
  assert.equal(await page.locator('#collection-brand').inputValue(),'');
  assert.equal(await page.locator('#research-focus').inputValue(),'FPT Software');
  assert.equal(await launch.isEnabled(),true,'Late profile response cannot restore the blocked selection');
  await page.locator('.live-platforms input[value=youtube]').uncheck();
  assert.equal(await launch.isDisabled(),true);assert.match(await feedback.innerText(),/Chọn ít nhất một nền tảng/);
  await page.locator('.live-platforms input[value=youtube]').check();
  await page.locator('#discovery-query').fill('');assert.equal(await launch.isDisabled(),true);assert.match(await feedback.innerText(),/Nhập câu hỏi/);
  assert.deepEqual(errors,[]);
  fs.mkdirSync('artifacts/ui-check/collection-search',{recursive:true});
  await page.locator('#discovery-query').fill('Cần đối chiếu những phản hồi nào?');
  await page.locator('#collection-brand').selectOption(A);await feedback.filter({hasText:'Hồ sơ chưa được lưu và duyệt'}).waitFor();
  await launch.scrollIntoViewIfNeeded();await page.screenshot({path:'artifacts/ui-check/collection-search/blocked-desktop.png'});
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.dataset.theme='dark');
  await launch.scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'artifacts/ui-check/collection-search/blocked-mobile-dark.png'});
  approved=true;await page.getByRole('button',{name:'Tải lại hồ sơ',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('#live-search-start-top').disabled);
  const top=page.locator('#live-search-start-top');
  await page.locator('.bt-section-sources').scrollIntoViewIfNeeded();
  assert.equal(await top.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true,'Approved profile action remains visible and clickable on mobile while scrolling the long form');
  await page.screenshot({path:'artifacts/ui-check/collection-search/approved-mobile-dark.png'});
  await top.click();await page.getByRole('heading',{name:'Tìm trực tiếp · Chưa tìm được bài khả dụng',exact:true}).waitFor();
  assert.equal(requests.length,3,'The top action submits exactly one request');
  assert.deepEqual(requests.at(-1).identity,{brandId:A,profileRevision:2,queryIndex:0});assert.equal(requests.at(-1).focus,undefined);
  assert.deepEqual(errors,[]);
  console.log('PASS search readiness: draft/manual/approved guards, sticky mobile action, snapshot submit, retry, stale profile cancellation and required scope/source validation');
 }finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
