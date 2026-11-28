const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
async function run(base){
 const b=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});
 try{
  const p=await b.newPage({viewport:{width:1200,height:1000}}),errors=[],requests=[];let fail=true;
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/api/**',async r=>{const u=new URL(r.request().url()),path=u.pathname;if(path==='/api/account/me')return r.fulfill({status:503,json:{}});
   if(path.endsWith('/engagement')){requests.push(u);if(fail){fail=false;return r.fulfill({status:503,json:{title:'Mất kết nối lịch sử'}});}const offset=Number(u.searchParams.get('offset'));return r.fulfill({json:{items:Array.from({length:offset?2:20},(_,i)=>({id:offset+i,observedUtc:'2026-10-08T00:00:00Z',engagement:{metrics:{shares:{count:offset+i},views:{display:'1.2K'}},reactions:[{type:'LOVE',value:{count:3}}]}})),nextOffset:offset?null:20}});}
   return r.fulfill({json:path==='/api/status'?{sources:[],intelligence:{configured:false}}:path==='/api/search'?{items:[],total:0}:path==='/api/research/communities'?{items:[]}:[]});
  });
  await p.goto(base+'/#conversations');
  await p.evaluate(()=>{currentThreadId='post';showPage('thread');$('thread-title').textContent='[MÔ PHỎNG] Lịch sử tương tác';$('thread-body').replaceChildren(renderEngagement({metrics:{shares:{count:0}},reactions:[],contentStatus:'OriginalTextRetained',originalTextObservedUtc:'2026-10-07T00:00:00Z'},{details:true,postId:'post',contentId:'post'}));});
  assert.equal(requests.length,0);
  await p.locator('#thread-body .bt-eng-detail-btn').click();
  const modal=p.locator('#bt-engagement-detail-modal[open]');await modal.waitFor();
  assert.equal(requests.length,0,'opening detail modal does not eagerly fetch engagement history');
  await modal.locator('.engagement-history>summary').click();
  await modal.getByText('Mất kết nối lịch sử',{exact:true}).waitFor();
  await modal.getByRole('button',{name:'Thử tải lịch sử lại'}).click();
  await modal.locator('.engagement-observation').nth(19).waitFor();
  assert.equal(await modal.locator('.engagement-observation').count(),20);
  await modal.locator('.engagement-history button').click();
  await modal.locator('.engagement-observation').nth(21).waitFor();
  assert.equal(await modal.locator('.engagement-history button').isVisible(),false);
  assert.equal(requests[2].searchParams.get('offset'),'20');
  assert.equal(requests[2].searchParams.get('contentId'),'post');
  assert.equal(requests[2].pathname,'/api/threads/post/engagement');
  assert.match(await p.locator('#thread-body').innerText(),/giữ từ lần thu thập trước/);
  assert.match(await modal.locator('.engagement-observation').first().locator('.engagement-metrics').innerText(),/0 Chia sẻ\s*1.2K Lượt xem/);
  await modal.locator('.engagement-history>summary').click();
  await modal.locator('.engagement-history>summary').click();
  assert.equal(requests.length,3);
  await modal.getByRole('button',{name:'Đóng chi tiết tương tác'}).click();
  await p.locator('#theme-toggle').click();await p.setViewportSize({width:390,height:844});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  fs.mkdirSync('artifacts/ui-check/engagement',{recursive:true});
  await p.screenshot({path:'artifacts/ui-check/engagement/history-mobile.png',animations:'disabled'});
  assert.deepEqual(errors,[]);
  console.log('PASS modal engagement history lazy load, retry, 20+2 paging, explicit content scope, retained text timestamp, theme and mobile');
 }finally{await b.close();}
}
const base=process.env.BRANDTRACKER_TEST_BASE;
(base?run(base):require('./static-ui-server.cjs')(run)).catch(e=>{console.error(e);process.exitCode=1;});
