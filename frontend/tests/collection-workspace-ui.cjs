const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const A='11111111-1111-1111-1111-111111111111',B='22222222-2222-2222-2222-222222222222';
const video='https://www.youtube.com/watch?v=abcdefghijk',tiktok='https://www.tiktok.com/@fixture/video/1234567890123456';
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1050}}),errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
 let cancelled=false,running=false,failSubmit=false,draft=false,sourcePause=null;
 const result=()=>({id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',state:cancelled?'Cancelled':running?'Running':'Partial',coverage:'Dữ liệu mô phỏng để kiểm thử giao diện.',evidence:[{post:{id:'youtube:v_abcdefghijk',title:'Bài đã tải',body:'Bằng chứng gốc',source:'youtube',permalink:video},comments:[{id:'c1',body:'Mẫu <img src=x onerror=alert(1)> phản hồi'}]}],progress:[
  {source:'youtube',state:'Collected',found:1,collected:1,collectedUrls:[video],search:{urls:[video],query:'AWS cloud',ranking:'platform-relevance',timeRange:'week',contextMode:'anonymous',observedUtc:'2026-11-08T08:00:00Z',hits:[{url:video,title:'Chi phí AWS',snippet:'Phản hồi về chi phí',nativePosition:4,observationBatch:2,positionScope:'visible-organic-links',observationMethod:'dom',score:0}]}},
  {source:'tiktok',state:'Partial',found:1,collected:0,detail:'NativeSearchChallenge',search:{urls:[tiktok],query:'AWS',contextMode:'saved-session',limitation:'NativeSearchChallenge',hits:[{url:tiktok,title:'Mẫu TikTok <img>',snippet:'Hỗ trợ',reportedComments:0}]}}
 ]});
 await page.route('**/api/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname;let json=[];
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/status')json={sources:[{id:'youtube',enabled:true}],intelligence:{configured:false}};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
  else if(p==='/api/research/live/capabilities'){if(sourcePause){sourcePause.requested();await sourcePause.wait;}json={enabled:true,platforms:['facebook','tiktok','youtube','threads','reddit'].map(id=>({id,enabled:['facebook','tiktok','youtube'].includes(id),sorts:id==='youtube'?['relevance','popular']:['relevance'],timeRanges:id==='youtube'?['all','week']:['all'],setup:'AnonymousUnverified'}))};}
  else if(p==='/api/crm/brands')json=[{id:A,name:'AWS <img>'},{id:B,name:'FPT Software'}];
  else if(p.endsWith('/identity')){if(p.includes(B))await new Promise(resolve=>setTimeout(resolve,250));json={brandId:p.includes(B)?B:A,revision:1,definition:{canonicalName:p.includes(B)?'FPT Software':'AWS',reviewStatus:draft?'Draft':'Approved'}};}
  else if(p.endsWith('/identity/queries'))json={brandId:p.includes(B)?B:A,profileRevision:1,reviewStatus:'Approved',queries:[{platform:'facebook',query:p.includes(B)?'FPT Software':'AWS cloud'},{platform:'facebook',query:'Amazon Web Services'}]};
  else if(p==='/api/research/live'&&req.method()==='POST'){requests.push(req.postDataJSON());if(failSubmit){failSubmit=false;return route.fulfill({status:503,json:{title:'Mất xác nhận thử nghiệm'}});}json={id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',state:'Queued'};}
  else if(p.endsWith('/cancel')){cancelled=true;json={};}
  else if(p.startsWith('/api/research/live/'))json=result();
  return route.fulfill({json});
 });
 await page.goto(process.env.BRANDTRACKER_TEST_BASE||'http://127.0.0.1:5191');
 await page.waitForFunction(()=>window.businessSession?.enabled===false&&document.body.dataset.workspaceRoute==='explore');
 await page.evaluate(()=>{window.businessSession={enabled:true,user:{id:'owner-a',role:'BusinessUser'}};showPage('collect');});
 await page.locator('#collection-brand option').filter({hasText:'AWS <img>'}).waitFor({state:'attached'});
 await page.locator('.live-platforms input[value=tiktok]').uncheck();
 await page.getByRole('button',{name:'Chọn tất cả',exact:true}).click();
 assert.equal(await page.locator('.live-platforms input:checked:not(:disabled)').count(),3);
 assert.equal(await page.locator('.bt-summary-row').filter({hasText:'Nền tảng hoạt động'}).locator('.bt-summary-val').innerText(),'3');
 const setup=page.locator('.bt-summary-row').filter({hasText:'Trạng thái thiết lập'}).locator('.bt-summary-val');
 assert.equal(await setup.innerText(),'Nhập tên thương hiệu');
 await page.locator('#collection-brand').selectOption(A);
 await page.locator('#collection-brand-query option').filter({hasText:'AWS cloud'}).waitFor({state:'attached'});
 assert.equal(await page.locator('#research-focus').inputValue(),'AWS');assert.equal(await page.locator('#live-search-query').isDisabled(),true);
 assert.equal(await setup.innerText(),'Nhập câu hỏi thu thập');
 await page.locator('#collection-brand-query').selectOption('1');await page.locator('#discovery-query').fill('Khách hàng phản hồi gì về AWS?');
 assert.equal(await setup.innerText(),'Sẵn sàng');
 const topLaunch=page.locator('#live-search-start-top');
 assert.equal(await topLaunch.count(),1,'Approved profiles need a search action beside the first fields, not only below the long form');
 assert.equal(await topLaunch.isEnabled(),true);
 let releaseSources;sourcePause={wait:new Promise(resolve=>{releaseSources=resolve;})};
 const sourceRequested=new Promise(resolve=>{sourcePause.requested=resolve;});
 await page.getByRole('button',{name:'Cập nhật trạng thái nguồn',exact:true}).click();await sourceRequested;
 assert.equal(await topLaunch.isDisabled(),true);assert.equal(await page.locator('#live-search-start').isDisabled(),true);
 assert.match(await page.locator('#live-search-status-top').innerText(),/Đang kiểm tra nguồn/);
 sourcePause=null;releaseSources();await page.waitForFunction(()=>!document.querySelector('#live-search-start-top').disabled);
 assert.equal(await topLaunch.evaluate(el=>{const box=el.getBoundingClientRect();return box.top>=0&&box.bottom<=innerHeight;}),true,'Search action is visible after selecting an approved profile');
 await page.locator('.bt-section-limits').scrollIntoViewIfNeeded();
 assert.equal(await topLaunch.evaluate(el=>{const box=el.getBoundingClientRect();return box.top>=0&&box.bottom<=innerHeight;}),true,'Search action remains visible while configuring sources');
 await page.locator('#live-time-youtube').selectOption('week');
 await topLaunch.click();await page.locator('.live-native-results').first().waitFor();
 assert.deepEqual(requests[0].identity,{brandId:A,profileRevision:1,queryIndex:1});assert.equal(requests[0].focus,undefined);assert.equal(requests[0].searchQuery,undefined);assert.deepEqual(requests[0].seedUrls,[]);
 assert.equal(await page.locator('.bt-collection-result img').count(),0);assert.match(await page.locator('.bt-collection-result').innerText(),/Vị trí 4 · lô 2/);assert.match(await page.locator('.bt-collection-result').innerText(),/Chưa ghi vị trí quan sát/);
 const filter=page.getByLabel('Lọc kết quả theo nền tảng',{exact:true}),search=page.getByLabel('Tìm trong kết quả đã tải',{exact:true});
 await filter.selectOption('youtube');assert.equal(await page.locator('.live-native-results').count(),1);await search.fill('không có');assert.equal(await page.locator('.live-native-results li').count(),0);await search.fill('chi phí');assert.equal(await page.locator('.live-native-results li').count(),1);
 await page.locator('.live-native-results>summary').click();await search.focus();await page.evaluate(()=>openLiveResearchHistory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'));await page.waitForTimeout(150);
 assert.equal(await search.inputValue(),'chi phí');assert.equal(await page.locator('.live-native-results').getAttribute('open'),null);
 await search.fill('');await filter.selectOption('');
 fs.mkdirSync('artifacts/ui-check/collection-workspace',{recursive:true});await page.screenshot({path:'artifacts/ui-check/collection-workspace/results-desktop.png',fullPage:true});
 await page.evaluate(()=>showPage('collect'));await page.locator('#collection-brand').selectOption(B);await page.locator('#collection-brand').selectOption(A);await page.waitForTimeout(350);assert.equal(await page.locator('#research-focus').inputValue(),'AWS','late profile response cannot replace selected brand');
 draft=true;await page.getByRole('button',{name:'Tải lại hồ sơ',exact:true}).click();await page.waitForTimeout(100);assert.equal(await setup.innerText(),'Hồ sơ chưa sẵn sàng');const before=requests.length,draftFocus=await page.locator('#research-focus').inputValue();assert.equal(await page.locator('#live-search-start').isDisabled(),true);assert.match(await page.locator('#live-search-feedback').innerText(),/Hồ sơ chưa được lưu và duyệt/);assert.equal(requests.length,before,'draft profile blocks collection');await page.getByRole('button',{name:'Tìm bằng tên thương hiệu',exact:true}).click();assert.equal(await page.locator('#research-focus').inputValue(),draftFocus);draft=false;
 await page.locator('#collection-brand').selectOption('');await page.locator('#research-focus').fill('FPT Software');assert.equal(await page.locator('#live-search-query').isEnabled(),true);
 assert.equal(await page.locator('.bt-summary-row').filter({hasText:'Định danh thương hiệu'}).locator('.bt-summary-val').innerText(),'FPT Software');assert.equal(await setup.innerText(),'Sẵn sàng');
 failSubmit=true;await page.locator('#live-search-start').click();await page.getByText('Mất xác nhận thử nghiệm',{exact:true}).waitFor();await page.evaluate(()=>showPage('collect'));running=true;await page.locator('#live-search-start').click();await page.getByRole('button',{name:'Dừng tìm kiếm',exact:true}).click();await page.waitForTimeout(100);assert.equal(cancelled,true);assert.equal(requests.at(-1).requestKey,requests.at(-2).requestKey);
 await page.evaluate(()=>showPage('collect'));await page.screenshot({path:'artifacts/ui-check/collection-workspace/composer-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.dataset.theme='dark');await page.emulateMedia({reducedMotion:'reduce'});const sizes=await page.locator('.bt-collection-workspace button,.bt-collection-workspace select,.bt-collection-workspace input:not([type=checkbox])').evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length).map(n=>n.getBoundingClientRect().height));assert.ok(Math.min(...sizes)>=44,JSON.stringify(sizes));await page.screenshot({path:'artifacts/ui-check/collection-workspace/composer-mobile-dark.png',fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.evaluate(()=>{window.businessSession={enabled:true,user:{id:'owner-b'}};showPage('collect');});assert.equal(await page.locator('#research-focus').inputValue(),'');assert.equal(await page.locator('.live-research-output').isVisible(),false);
 assert.deepEqual(errors,[]);console.log('PASS collection workspace: approved snapshot selection, draft/race/account guards, provenance, filters and poll state, source safety, manual mode, retry/cancel, desktop/mobile/dark');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
