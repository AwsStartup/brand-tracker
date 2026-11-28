const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
async function run(base){
 const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',r=>{const p=new URL(r.request().url()).pathname;if(p==='/api/account/me')return r.fulfill({status:503,json:{}});return r.fulfill({json:p==='/api/status'?{sources:[],intelligence:{configured:false}}:p==='/api/search'?{items:[],total:0}:p==='/api/research/communities'?{items:[]}:[]});});
  await page.goto(base+'/#conversations');
  await page.evaluate(()=>{
   const info={observedUtc:'2026-10-08T00:00:00Z',metrics:{reactions:{display:'1.2K',count:null},shares:{count:0},views:{count:5000000000}},reactions:[{type:'LOVE <img src=x>',value:{count:8}},{type:'1635855486666999',value:{count:4}}],authorName:'Người đọc',creatorHeart:true};
   currentThreadId='post';showPage('thread');$('thread-title').textContent='[MÔ PHỎNG] Tương tác bài viết và reply';
   $('thread-body').replaceChildren(renderEngagement(info,{details:true}));
   ThreadReader.mount($('thread-comments'),'post',{comments:[{comment:{id:'c1',parentId:'post',parentState:'RootPost',body:'Nội dung nguyên văn\nDòng thứ hai',engagement:info},displayDepth:0}],totalComments:1,nextOffset:null});
  });
  assert.equal(await page.locator('.source-engagement img').count(),0);
  assert.match(await page.locator('#thread-body').innerText(),/1.2K Cảm xúc/);
  assert.match(await page.locator('#thread-body').innerText(),/0 Chia sẻ/);
  assert.equal(await page.locator('#comment-c1 .comment-body').evaluate(e=>getComputedStyle(e).whiteSpace),'pre-wrap');
  // Open post detail modal via button (replaces inline expandable details)
  await page.locator('#thread-body .bt-eng-detail-btn').click();
  const modal=page.locator('#bt-engagement-detail-modal[open]');await modal.waitFor();
  assert.equal(await modal.locator('img').count(),0);
  assert.match(await modal.innerText(),/Chưa có dữ liệu/);
  assert.match(await modal.innerText(),/LOVE <img src=x>/);
  assert.match(await modal.innerText(),/Được tác giả thả tim/);
  assert.match(await modal.innerText(),/Thích · 4/);
  await modal.getByRole('button',{name:'Đóng chi tiết tương tác'}).click();
  // Verify right-side widgets and detail modal on comment card
  assert.match(await page.locator('#comment-c1 .bt-comment-side').innerText(),/1.2K/);
  assert.match(await page.locator('#comment-c1 .bt-comment-side').innerText(),/LOVE <img src=x>/);
  assert.match(await page.locator('#comment-c1 .bt-comment-side').innerText(),/Được tác giả thả tim/);
  assert.match(await page.locator('#comment-c1 .bt-comment-side').innerText(),/Thích · 4/);
  await page.locator('#comment-c1 .bt-eng-detail-btn').click();
  await modal.waitFor();
  assert.match(await modal.innerText(),/5\.000\.000\.000/);
  assert.equal(await page.locator('#message').innerText(),'');
  fs.mkdirSync('artifacts/ui-check/engagement',{recursive:true});
  await page.screenshot({path:'artifacts/ui-check/engagement/light.png',animations:'disabled'});
  await modal.getByRole('button',{name:'Đóng chi tiết tương tác'}).click();
  await page.locator('#theme-toggle').click();await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'artifacts/ui-check/engagement/mobile-dark.png',fullPage:true,animations:'disabled'});
  assert.deepEqual(errors,[]);
  console.log('PASS engagement side widgets, detail modal, exact/abbreviated/unknown/zero, reactions, safe source text, theme and mobile');
 }finally{await browser.close();}
}
const base=process.env.BRANDTRACKER_TEST_BASE;
(base?run(base):require('./static-ui-server.cjs')(run)).catch(e=>{console.error(e);process.exitCode=1;});
