const {chromium}=require('../../tools/native-search/node_modules/playwright');const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const video='https://www.tiktok.com/@fixture/video/1234567890123456';
  await page.route('**/api/**',route=>{
   const p=new URL(route.request().url()).pathname;let json={};
   if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
   else if(p==='/api/status')json={sources:[{id:'tiktok',enabled:true}],intelligence:{configured:false}};
   else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
   else if(p==='/api/search')json={items:[],total:0};
   else if(p==='/api/research/communities')json={items:[]};
   else if(['/api/research/audiences','/api/collection/schedules','/api/schedules','/api/runs'].includes(p))json=[];
   else if(p==='/api/research/live/capabilities')json={enabled:true,platforms:['facebook','threads','tiktok'].map(id=>({id,enabled:true,sorts:['relevance'],timeRanges:['all'],setup:'SessionMissing'}))};
   else if(p==='/api/research/live')json={id:'11111111-1111-1111-1111-111111111111',state:'Queued'};
   else if(p.startsWith('/api/research/live/'))json={id:'11111111-1111-1111-1111-111111111111',state:'Partial',coverage:'[MÔ PHỎNG] Chỉ kiểm tra giao diện.',evidence:[],progress:[
    {source:'tiktok',state:'Partial',found:1,collected:0,detail:'NativeSearchChallenge',search:{urls:[video],query:'FPT mất mạng',searchUrl:'https://www.tiktok.com/search/video?q=FPT',limitation:'NativeSearchChallenge',hits:[{url:video,title:'[MÔ PHỎNG] Mất mạng — phản hồi tiếng Việt',snippet:'<img src=x onerror=alert(1)> Bình luận đã quan sát',score:0,reportedComments:123,publishedUtc:'2025-10-09T08:53:20Z'}]}},
    {source:'facebook',state:'Unavailable',found:0,collected:0,detail:'NativeSessionExpired'},
    {source:'threads',state:'Unavailable',found:0,collected:0,detail:'NativeSessionInvalid'}]};
   return route.fulfill({json});
  });
  await page.goto('http://localhost:5188');await page.evaluate(()=>showPage('explore'));
  await page.locator('.live-research-options>summary').click();await page.locator('#research-focus').fill('FPT Internet');await page.locator('#discovery-query').fill('FPT mất mạng');await page.locator('#live-search-start').click();
  await page.locator('.live-native-results').waitFor();const text=await page.locator('.live-research-output').innerText();
  for(const expected of ['Mất mạng — phản hồi tiếng Việt','0 lượt thích','123 bình luận','Kết quả một phần','Phiên đã hết hiệu lực','Phiên trên server không hợp lệ'])assert.ok(text.includes(expected),expected);
  assert.equal(await page.locator('.live-native-results img').count(),0);assert.ok(text.includes('<img'));
  fs.mkdirSync('artifacts/ui-check/native-three',{recursive:true});await page.screenshot({path:'artifacts/ui-check/native-three/partial-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.waitForFunction(()=>document.getElementById('studio-sidebar').getBoundingClientRect().right<=0);
  await page.screenshot({path:'artifacts/ui-check/native-three/partial-mobile.png',fullPage:true});assert.deepEqual(errors,[]);
  console.log('PASS partial results, Vietnamese text, zero TikTok likes, comment counts, session errors, escaping and mobile width');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
