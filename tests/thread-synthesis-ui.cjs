const {chromium}=require('../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const page=await browser.newPage(),requests=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
 let release;const gate=new Promise(resolve=>release=resolve);
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let json=[];
  if(path==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(path==='/api/status')json={sources:[],intelligence:{configured:true}};
  else if(path==='/api/account/csrf')json={token:'test'};
  else if(path==='/api/search')json={items:[],total:0};
  else if(path==='/api/research/communities')json={items:[]};
  else if(path==='/api/research/answers'){
   requests.push(route.request().postDataJSON());if(requests.length===1)await gate;
   json={status:'limited',overview:'Khó khăn đối soát đơn giữa nhiều kênh.',replayed:requests.length===2,
    coverage:{sampledComments:12,availableComments:80},usage:{calls:3},dataGaps:['Chỉ một hội thoại được khảo sát.'],
    findings:[{title:'Đối soát thủ công',observation:'Người viết tự khai mất ba giờ.',inference:'Quy trình có bước thủ công.',hypothesis:'Thử đối soát tự động.',validationStep:'Phỏng vấn người bán.',
     evidence:[{quote:'Tôi mất 3 giờ',postId:'hackernews:p',contentId:'c'}],counterEvidence:[{quote:'Bên tôi không bị',postId:'hackernews:p',contentId:'d'}]}]};
  }
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/');
 await page.evaluate(()=>{currentThreadId='hackernews:p';showPage('thread');mountThreadSynthesis($('comment-quality'),'hackernews:p',()=>currentThreadId==='hackernews:p');});
 await page.getByRole('button',{name:'Tổng hợp bài này',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.thread-synthesis input')===null&&document.querySelector('.thread-synthesis textarea').disabled);
 assert.equal(await page.getByRole('button',{name:'Tổng hợp bài này',exact:true}).isDisabled(),true);
 release();await page.getByRole('heading',{name:'Khó khăn đối soát đơn giữa nhiều kênh.'}).waitFor();
 assert.equal(requests.length,1);assert.deepEqual(requests[0].question.postIds,['hackernews:p']);
 assert.equal(requests[0].question.mode,'general');assert.match(await page.locator('.thread-synthesis').innerText(),/12\/80/);
 assert.match(await page.locator('.thread-synthesis').innerText(),/Giả thuyết cần kiểm chứng/);
 await page.getByText('Phản biện · 1',{exact:true}).click();assert.equal(await page.getByText('Bên tôi không bị',{exact:true}).isVisible(),true);
 await page.getByRole('button',{name:'Xem lại lượt này',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.thread-synthesis [role=status]').textContent.includes('không trừ lượt mới'));
 assert.equal(requests[1].requestKey,requests[0].requestKey);
 await page.getByRole('button',{name:'Tạo lượt mới',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('.thread-synthesis textarea').disabled);
 assert.notEqual(requests[2].requestKey,requests[1].requestKey);assert.deepEqual(errors,[]);
 console.log('PASS single-post scope, busy guard, grounded finding sections, counterevidence, idempotent replay and explicit new run');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
