const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1360,height:960}}),errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));
  const post={id:'hackernews:p',postId:'hackernews:p',kind:'Post',source:'hackernews',title:'[MÔ PHỎNG] Trở ngại thanh toán AWS',body:'Người dùng chia sẻ trải nghiệm và cách xử lý.',availability:'Available'};
  const metrics={comments:51,knownParticipants:30,replies:20,unresolvedParents:0};
  await page.route('**/api/**',async route=>{
   const url=new URL(route.request().url()),path=url.pathname;let json=[];
   if(path==='/api/account/me')return route.fulfill({status:503,json:{}});
   if(path==='/api/account/csrf')json={token:'test'};
   else if(path==='/api/status')json={sources:[{id:'hackernews',enabled:true}],intelligence:{configured:false}};
   else if(path==='/api/search')json={items:[],total:0};
   else if(path.endsWith('/comments'))json={post,metrics,comments:[],offset:0,totalComments:0,nextOffset:null};
   else if(path.endsWith('/intelligence'))json={status:'NotAnalyzed',problems:[]};
   else if(path.endsWith('/problem-graph'))json={nodes:[],edges:[]};
   else if(path.endsWith('/comment-quality')){
    const offset=Number(url.searchParams.get('offset'));requests.push(offset);
    json={postId:post.id,version:'comment-quality-v1',snapshot:'snapshot-1',observed:51,assessable:51,concreteCandidates:12,contextMissing:2,repeatedComments:3,nextOffset:offset?null:50,
     items:Array.from({length:offset?1:50},(_,i)=>({preview:'Tôi mất 3 giờ vì lỗi thanh toán. <img src=x onerror=alert(1)>',assessment:{contentId:'c'+(offset+i),priority:80,value:'Candidate',sentiment:'Unknown',roles:['experience-candidate','counterpoint-candidate'],specificity:2,experience:2,reasoning:2,actionability:1,contextComplete:true,engagementCount:0,replyCount:2,reasons:['first-person-context','cost-or-time-detail']}}))};
   } else if(path==='/api/research/communities')json={items:[]};
   await route.fulfill({json});
  });
  await page.goto('http://127.0.0.1:5188/');await page.evaluate(()=>openThread('hackernews:p'));
  await page.getByRole('heading',{name:'Giá trị thông tin trong bình luận'}).waitFor();
  assert.deepEqual(requests,[0]);assert.match(await page.locator('#comment-quality').innerText(),/12\/51/);
  await page.locator('#comment-quality>details>summary').click();
  assert.equal(await page.locator('.quality-comment').count(),50);
  await page.locator('.quality-comment>summary').first().click();
  assert.match(await page.locator('.quality-comment').first().innerText(),/Trải nghiệm 2\/2/);
  assert.equal(await page.locator('#comment-quality img').count(),0);
  await page.getByRole('button',{name:'Xem thêm 50 comment',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('.quality-comment').length===51);
  assert.deepEqual(requests,[0,50]);assert.equal(await page.getByRole('button',{name:'Xem thêm 50 comment',exact:true}).isVisible(),false);
  fs.mkdirSync('artifacts/ui-check/comment-quality',{recursive:true});
  await page.locator('#comment-quality').scrollIntoViewIfNeeded();await page.screenshot({path:'artifacts/ui-check/comment-quality/desktop.png'});
  await page.locator('#theme-toggle').click();await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'artifacts/ui-check/comment-quality/mobile-dark.png'});
  assert.deepEqual(errors,[]);console.log('PASS quality summary, dimension details, safe text, lazy 50-row paging, dark theme and mobile overflow');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
