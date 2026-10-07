const {chromium}=require('../artifacts/ui-check/node_modules/playwright');
const assert=require('node:assert/strict');const fs=require('node:fs');
const out='artifacts/ui-check/conversations';fs.mkdirSync(out,{recursive:true});
const comments=Array.from({length:123},(_,i)=>({comment:{id:'c'+i,parentId:i===1?'c0':'post-a',parentState:i===1?'Resolved':'RootPost',depth:i===1?2:1,author:'Người đọc '+i,body:'[MÔ PHỎNG] Phản hồi '+i+' về trải nghiệm sử dụng công cụ AI. Đây là nội dung kiểm thử giao diện.',score:300-i,signals:[]},displayDepth:i===1?1:0,parentAuthor:i===1?'Người đọc 0':null}));
const items=['a','b'].map((id,i)=>({id:'post-'+id,postId:'post-'+id,kind:'Post',source:'fixture',title:'[MÔ PHỎNG] '+['Cách nhóm nghiên cứu kiểm soát chi phí công cụ AI','Trải nghiệm khi tổng hợp nhiều nguồn thông tin'][i],snippet:'Nội dung bài viết mẫu',community:'studio-demo',commentCount:123,contextAvailable:true,signals:[]}));
(async()=>{
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(12000);const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));let failMore=true,slowFirst=false;
 await page.route('**/api/**',async route=>{
  const url=new URL(route.request().url()),p=url.pathname;let json;
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/status')json={sources:[{id:'reddit',enabled:true}],intelligence:{configured:false}};
  else if(p==='/api/search'){assert.equal(url.searchParams.get('groupThreads'),'true');json={items,total:2};}
  else if(p.endsWith('/comments')){
    requests.push(url);assert.equal(url.searchParams.get('pageSize'),'50');
    let offset=Number(url.searchParams.get('offset')||0),focus=url.searchParams.get('focus');
    if(focus)offset=Math.floor(Number(focus.slice(1))/50)*50;
    if(offset===50&&failMore){failMore=false;return route.fulfill({status:503,json:{title:'Mất kết nối thử nghiệm'}});}
    if(slowFirst&&p.includes('post-a'))await new Promise(r=>setTimeout(r,250));
    json={post:{id:p.includes('post-a')?'post-a':'post-b',title:p.includes('post-a')?items[0].title:items[1].title,body:'[MÔ PHỎNG] Nội dung bài viết. Bình luận được tải theo từng đợt, giữ nguyên ngữ cảnh trả lời.',source:'fixture'},comments:comments.slice(offset,offset+50),offset,nextOffset:offset+50<123?offset+50:null,totalComments:123,metrics:{comments:123,knownParticipants:123,replies:1},truncated:false};
  }else if(p.endsWith('/intelligence'))json={status:'NotAnalyzed',problems:[]};
  else if(p.endsWith('/problem-graph'))json={nodes:[],edges:[]};
  else if(p==='/api/research/communities')json={items:[]};
  else if(['/api/research/audiences','/api/collection/schedules','/api/runs'].includes(p))json=[];
  else throw Error('Unexpected API '+p);
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#conversations');await page.locator('.conversation-card').first().waitFor();
 assert.equal(await page.locator('.conversation-card').count(),2);assert.equal(requests.length,0,'collapsed articles fetch no comments');
 await page.locator('.conversation-card summary').first().click();await page.locator('.conversation-card .comment').nth(49).waitFor();
 assert.equal(await page.locator('.conversation-card .comment').count(),50);const articleY=(await page.locator('.conversation-card summary').first().boundingBox()).y;assert.ok(articleY>=50&&articleY<200,'article header y='+articleY);
 const indent=await page.locator('.conversation-card .comment').evaluateAll(nodes=>nodes.slice(0,3).map(n=>parseFloat(getComputedStyle(n).marginLeft)));assert.ok(indent[1]>indent[0]);assert.equal(indent[2],indent[0]);
 await page.getByRole('button',{name:'Xem thêm 50 bình luận',exact:true}).click();await page.getByRole('alert').getByText('Mất kết nối thử nghiệm').waitFor();assert.equal(await page.locator('.comment').count(),50);
 await page.getByRole('button',{name:'Xem thêm 50 bình luận',exact:true}).click();await page.locator('.comment').nth(99).waitFor();assert.equal(await page.locator('.comment').count(),100);
 await page.getByRole('button',{name:'Xem thêm 50 bình luận',exact:true}).click();await page.locator('.comment').nth(122).waitFor();assert.equal(await page.locator('.comment').count(),123);assert.equal(await page.getByRole('button',{name:'Xem thêm 50 bình luận',exact:true}).isVisible(),false);
 await page.locator('.conversation-card summary').first().click();await page.locator('.conversation-card summary').first().click();await page.locator('.comment').nth(49).waitFor();assert.equal(await page.locator('.comment').count(),50);
 await page.screenshot({path:out+'/articles-light.png'});
 await page.locator('#theme-toggle').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');await page.waitForTimeout(200);await page.screenshot({path:out+'/articles-dark.png'});
 await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));await page.evaluate(()=>openThread('post-a'));assert.ok(await page.evaluate(()=>scrollY<5),'plain thread opens at top');assert.equal(await page.locator('#thread-comments .comment').count(),50);
 await page.evaluate(()=>openThread('post-a','c120'));assert.ok(await page.locator('#comment-c120').isVisible());assert.equal(await page.locator('#thread-comments .comment').count(),23,'deep link requests only its page');
 await page.locator('[data-route="conversations"]').click();slowFirst=true;await page.locator('.conversation-card summary').first().click();await page.locator('.conversation-card summary').nth(1).click();await page.waitForTimeout(350);assert.equal(await page.locator('.conversation-card[open]').count(),1);assert.equal(await page.locator('.conversation-card[open] .comment').count(),50);
 await page.reload();await page.locator('.conversation-card').first().waitFor();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
 await page.evaluate(()=>{showPage('graph');$('graph-empty').hidden=true;renderEvidenceGraph({status:'Complete',nodes:[{id:'one',kind:'Comment',label:'Dữ liệu mô phỏng',strength:50,topics:[],categories:[],audiences:[],stances:[],sentiments:[],signals:[],reasons:[],contextComplete:true}],edges:[],shownComments:1,availableComments:1,shownProblems:0,availableProblems:0},'post-a');});
 await page.locator('#theme-toggle').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'light');assert.equal(await page.locator('.graph-workspace').evaluate(n=>getComputedStyle(n).getPropertyValue('--graph-bg').trim()),'#fafbfd');await page.waitForTimeout(650);await page.screenshot({path:out+'/graph-light.png'});
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>showPage('conversations'));await page.locator('.conversation-card summary').first().click();await page.locator('.conversation-card .comment').nth(49).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/articles-mobile.png'});
 assert.deepEqual(errors,[]);console.log('PASS article grouping, lazy 50/50/23 pages, retry, branch indentation, top scroll, focused page, stale requests, persisted global theme, light graph, mobile.');
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
