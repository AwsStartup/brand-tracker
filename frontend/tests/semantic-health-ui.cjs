const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  let state='Unavailable';
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',route=>{
   const p=new URL(route.request().url()).pathname;
   if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
   let json=[];
   if(p==='/api/status')json={sources:[{id:'youtube',enabled:true}],intelligence:{configured:false},localSemantic:{configured:state!=='Disabled',ready:state==='Ready',state,checkedUtc:'2026-10-12T00:00:00Z'}};
   else if(p==='/api/search')json={items:[],total:0};
   else if(p==='/api/research/communities')json={items:[]};
   else if(p==='/api/account/csrf')json={token:'fixture'};
   return route.fulfill({json});
  });
  await page.goto('http://127.0.0.1:5188/#discovery');
  await page.waitForFunction(()=>document.querySelector('.connection')?.dataset.semantic==='degraded');
  const status=page.locator('#status');
  assert.match(await status.textContent(),/chưa sẵn sàng/);
  assert.match(await status.getAttribute('title'),/không xác nhận toàn bộ kho/);
  for(const [next,label,visual] of [['Ready',/sẵn sàng/,'ready'],['Unauthorized',/lỗi xác thực/,'degraded'],['ModelMismatch',/sai phiên bản/,'degraded'],['Disabled',/chưa bật/,'disabled']]){
   state=next; await page.evaluate(()=>status());
   assert.match(await status.textContent(),label);
   assert.equal(await page.locator('.connection').getAttribute('data-semantic'),visual);
  }
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true);
  assert.deepEqual(errors,[]);
  console.log('PASS semantic ready/degraded/disabled labels, health scope, status refresh and mobile width');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
