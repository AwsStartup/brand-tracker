const {chromium}=require('../../tools/native-search/node_modules/playwright');const assert=require('node:assert/strict');const fs=require('node:fs');
const out='artifacts/ui-check/native-search';fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[],requests=[];let polls=0,failSubmit=true,cancelled=false;
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/api/**',async route=>{
 const p=new URL(route.request().url()).pathname;let json;
 if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
 else if(p==='/api/config/public'||p==='/api/features'||p==='/api/feature-catalog')return route.fulfill({json:{}});
 else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
 else if(p==='/api/status')json={sources:[{id:'youtube',enabled:true},{id:'facebook',enabled:true}],intelligence:{configured:false}};
 else if(p==='/api/search')json={items:[],total:0};
 else if(p==='/api/research/communities')json={items:[]};
 else if(['/api/billing/plans','/api/research/audiences','/api/collection/schedules','/api/schedules','/api/runs'].includes(p))json=[];
 else if(p==='/api/research/live/capabilities')json={enabled:true,platforms:['facebook','threads','tiktok','youtube','reddit'].map(id=>({id,enabled:id!=='reddit',sorts:id==='youtube'?['relevance','popular']:id==='threads'?['relevance','recent']:id==='reddit'?['relevance','recent','top']:['relevance'],timeRanges:id==='youtube'?['all','day','week','month','year']:id==='reddit'?['all','hour','day','week','month','year']:['all'],setup:id==='reddit'?'ApiNotConfigured':id==='youtube'?'AnonymousUnverified':'SessionMissing'}))};
 else if(p==='/api/research/live'){
  requests.push(route.request().postDataJSON());if(failSubmit){failSubmit=false;return route.fulfill({status:503,json:{title:'Thử mất kết nối'}});}polls=0;json={id:'11111111-1111-1111-1111-111111111111',state:'Queued'};
 }else if(p.endsWith('/cancel')){cancelled=true;return route.fulfill({status:204});}
 else if(p.startsWith('/api/research/live/')){polls++;json={id:'11111111-1111-1111-1111-111111111111',state:cancelled?'Cancelled':polls<2?'Running':'Partial',coverage:'Mẫu tìm trực tiếp trên nền tảng',progress:[{source:'youtube',state:'Collected',found:1,collected:1},{source:'facebook',state:'Unavailable',found:0,collected:0,detail:'NativeSearchLoginRequired'}],evidence:polls<2?[]:[{post:{id:'youtube:v_abcdefghijk',title:'[MÔ PHỎNG] Thanh toán FPT',body:'Bài tìm từ YouTube',source:'youtube',permalink:'https://www.youtube.com/watch?v=abcdefghijk'},comments:[{id:'c1',body:'<img src=x onerror=alert(1)> Tôi gặp lỗi thanh toán'}]}],answer:null};}
 else throw Error('Unexpected API '+p);
 if(json?.progress){json.progress[0].search={urls:['https://www.youtube.com/watch?v=abcdefghijk','https://www.youtube.com/watch?v=lmnopqrstuv'],query:'FPT lỗi mạng',ranking:'platform-popular',timeRange:'week',observedUtc:'2026-10-10T12:00:00Z',searchUrl:'https://www.youtube.com/results?search_query=FPT',hits:[{url:'https://www.youtube.com/watch?v=lmnopqrstuv',rank:2,title:'<img src=x onerror=alert(1)> Video thứ hai',snippet:'Mô tả nguồn',community:'Vietnam',score:-2,reportedComments:0,publishedUtc:'2026-10-01T00:00:00Z'}]};json.progress[0].found=2;json.progress[0].collectedUrls=['https://www.youtube.com/watch?v=abcdefghijk'];if(json.evidence[0])json.evidence[0].post.permalink='https://www.youtube.com/watch?v=abcdefghijk&feature=normalized';
  if(json.state==='Running')Object.assign(json.progress[0],{state:'Collecting',collected:0,collectedUrls:[],postFetched:true,attempted:1,attemptLimit:2,observedComments:7,requests:2});
 }
 await route.fulfill({json});});
 await page.goto('http://127.0.0.1:5188/#collect');await page.waitForFunction(()=>document.querySelector('.live-platforms input[value="reddit"]').disabled);
 assert.equal(await page.locator('#live-use-ai').isChecked(),false);assert.equal(await page.locator('.live-platforms input[value="reddit"]').isChecked(),false);
 assert.equal(await page.locator('#live-sort-facebook').isDisabled(),true);assert.equal(await page.locator('#live-sort-reddit').isDisabled(),true);
 assert.equal(await page.locator('#live-sort-youtube option[value="recent"]').count(),0);await page.locator('#live-sort-youtube').selectOption('popular');
 assert.equal(await page.locator('#live-time-threads').isVisible(),false);assert.equal(await page.locator('#live-time-youtube option[value="hour"]').count(),0);await page.locator('#live-time-youtube').selectOption('week');
 assert.ok((await page.locator('.live-platforms').innerText()).includes('Chưa có phiên trên server'));
 await page.locator('#research-focus').fill('FPT Internet');await page.locator('#discovery-query').fill('Khó khăn thanh toán FPT?');await page.locator('#live-search-query').fill('FPT lỗi mạng');await page.locator('#live-result-limit').selectOption('20');await page.locator('#live-search-start').click();await page.getByText('Thử mất kết nối',{exact:true}).waitFor();
 await page.evaluate(()=>showPage('collect'));await page.locator('#live-search-start').click();
 await page.locator('.live-processing-host').getByText('YouTube · Đang đọc bình luận',{exact:true}).waitFor();
 await page.locator('.live-processing-host').getByText(/7 bình luận đã đọc/).waitFor();
 await page.screenshot({path:out+'/collection-in-progress.png'});
 await page.evaluate(()=>showPage('brands'));
 const notification=page.locator('.bt-live-collection-notification');
 await notification.getByText(/Đã lưu 1 bài/).waitFor();
 await notification.getByRole('button',{name:'Xem lượt thu thập',exact:true}).click();
 await page.locator('.live-evidence').waitFor({timeout:10000});
 await page.locator('.live-collection-notice').getByText(/Đã lưu 1 bài/).waitFor();
 assert.equal(requests.length,2);assert.equal(requests[0].requestKey,requests[1].requestKey,'transport retry reuses request key');assert.equal(requests[1].synthesize,false);assert.equal(requests[1].platforms.includes('reddit'),false);
 assert.equal(await page.locator('.live-evidence img').count(),0);assert.ok((await page.locator('.live-evidence').innerText()).includes('<img'));
 assert.equal(requests[1].searchQuery,'FPT lỗi mạng');assert.equal(requests[1].searchLimit,20);assert.equal(requests[1].postsPerPlatform,1);
 assert.equal(requests[1].sorts.youtube,'popular');assert.equal(requests[1].sorts.reddit,undefined);
 assert.equal(requests[1].timeRanges.youtube,'week');assert.equal(requests[1].timeRanges.reddit,undefined);
 assert.equal(await page.locator('.live-native-results li').count(),2);assert.equal(await page.locator('.live-native-results img').count(),0);
 assert.ok((await page.locator('.live-native-results').innerText()).includes('chưa xác minh nội dung'));
 for(const text of ['Phổ biến · YouTube','r/Vietnam','-2 điểm','0 bình luận'])assert.ok((await page.locator('.live-native-results').innerText()).includes(text));
 for(const text of ['Tuần gần đây','Đã tìm lúc','Đã tải bài trong lượt tìm này'])assert.ok((await page.locator('.live-native-results').innerText()).includes(text));
 await page.screenshot({path:out+'/native-evidence.png'});
 await page.reload();await page.evaluate(()=>showPage('collect'));await page.getByRole('button',{name:'Xem lượt tìm gần nhất'}).click();await page.locator('.live-evidence').waitFor();assert.equal(requests.length,2,'resuming only polls');
 await page.evaluate(()=>showPage('collect'));await page.locator('#research-focus').fill('FPT Internet');await page.locator('#discovery-query').fill('Khó khăn thanh toán FPT?');
 await page.locator('#live-published-window').selectOption('last-year');
 await page.locator('#live-result-order').selectOption('views');
 await page.locator('#live-post-limit').selectOption('4');
 await page.locator('#live-use-ai').check();await page.locator('#live-search-start').click();await page.getByRole('button',{name:'Dừng tìm kiếm',exact:true}).click();await page.getByRole('heading',{name:'Tìm trực tiếp · Đã dừng'}).waitFor();assert.equal(requests[2].synthesize,true);assert.notEqual(requests[2].requestKey,requests[1].requestKey);
 assert.equal(requests[2].publishedWindow,'last-year');assert.equal(requests[2].engagementPriority,'views');assert.equal(requests[2].postsPerPlatform,4);
 await page.evaluate(()=>showPage('collect'));await page.locator('#theme-toggle').click();await page.screenshot({path:out+'/native-options-dark.png',animations:'disabled'});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/native-options-mobile.png',fullPage:true,animations:'disabled'});
 assert.equal(await page.locator('#message').innerText(),'');assert.deepEqual(errors,[]);console.log('PASS native platform controls, disabled sources, no AI by default, idempotent retry, progress, escaped evidence, resume, cancel, theme and mobile');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
