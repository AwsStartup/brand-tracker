const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const post={id:'facebook:t3_123',source:'facebook',title:'[MÔ PHỎNG] Người dùng phản hồi về chi phí công cụ làm việc',body:'Nội dung nguyên văn của bài viết.\nCông cụ có thể tốt hơn ở điểm nào?',author:'45',community:'Nhóm nghiên cứu',topic:'Công nghệ',permalink:'https://www.facebook.com/123',createdUtc:'2026-10-07T09:00:00Z',retrievedUtc:'2026-10-08T09:00:00Z',availability:'Available',reportedComments:90,engagement:{authorName:'Tác giả bài viết',metrics:{reactions:{count:1205},shares:{count:8},comments:{count:90}},reactions:[{type:'LOVE',value:{count:20}}]}};
const metrics={comments:51,knownParticipants:30,replies:20,unresolvedParents:0};
const comments=Array.from({length:51},(_,i)=>({displayDepth:i%3===1?1:0,parentAuthor:'Người đọc',comment:{id:'c'+i,parentId:i%3===1?'c'+(i-1):post.id,parentState:i%3===1?'Resolved':'RootPost',author:'Người đọc '+i,createdUtc:'2026-10-08T01:00:00Z',body:i===0?'Dòng dài để kiểm tra thu gọn. '.repeat(45)+'TỪ KHÓA <img src=x onerror=alert(1)>':'Bình luận '+i+' về từ khóa và trải nghiệm thực tế.',permalink:'https://www.facebook.com/123?comment_id='+i,engagement:{metrics:{reactions:{count:51-i}},reactions:[]}}}));
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],sorts=[],submissions=[];let stats=0;
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
 await page.route('**/api/**',async r=>{
  const url=new URL(r.request().url()),path=url.pathname;let json;
  if(path==='/api/account/me')return r.fulfill({status:503,json:{}});
  if(path==='/api/account/csrf')json={token:'test-csrf'};
  else if(path==='/api/status')json={sources:[{id:'facebook',enabled:true}],intelligence:{configured:false}};
  else if(path==='/api/search'){sorts.push(url.searchParams.get('sort'));json={items:[{...post,postId:post.id,commentCount:51,sourceScore:1205,contextAvailable:true}],total:1};}
  else if(path==='/api/sources/facebook/threads/batch'){submissions.push(r.request().postDataJSON());json={runIds:['run'],submitted:1};}
  else if(path==='/api/runs/run')json={id:'run',source:'facebook',postId:post.id,state:'Partial',observedComments:51,requestCount:3,errorCode:'FacebookRepliesUnverified'};
  else if(path.endsWith('/comments')){const offset=Number(url.searchParams.get('offset'));json={post,metrics,comments:comments.slice(offset,offset+50),offset,totalComments:51,nextOffset:offset?null:50};}
  else if(path.endsWith('/statistics')){stats++;json={post:{...post,sourceScore:1205},metrics:{...metrics,rootComments:31,replyComments:20,unknownParentComments:0,unknownAuthorComments:0,scoredComments:51,topCommentScore:51,averageCommentScore:26},collection:{state:'Partial',requestCount:3,maxRequests:6,maxComments:60,errorCode:'FacebookRepliesUnverified'}};}
  else if(path.endsWith('/intelligence'))json={status:'NotAnalyzed',problems:[]};
  else if(path.endsWith('/problem-graph'))json={nodes:[],edges:[]};
  else if(path==='/api/research/communities')json={items:[]};else json=[];
  await r.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#sources');
 await page.locator('#crawl-source').selectOption('facebook');assert.equal(await page.locator('#crawl-button').isEnabled(),true);
 await page.locator('#url').fill('https://www.facebook.com/123');await page.locator('#crawl-button').click();
 await page.waitForFunction(()=>document.querySelector('#run')?.textContent.includes('Partial'));
 assert.equal(submissions.length,1);assert.deepEqual(submissions[0].urls,['https://www.facebook.com/123']);
 await page.evaluate(()=>showPage('conversations'));await page.locator('#conversation-sort').selectOption('collected');
 await page.waitForFunction(()=>document.querySelector('.conversation-key-metric:last-child span')?.textContent==='Thu thập');assert.equal(sorts.at(-1),'collected');
 await page.locator('#conversation-sort').selectOption('newest');await page.waitForFunction(()=>document.querySelector('.conversation-key-metric:last-child span')?.textContent==='Ngày đăng');assert.equal(sorts.at(-1),'newest');
 await page.evaluate(()=>openThread('facebook:t3_123'));await page.locator('#comment-c49').waitFor();
 assert.equal(stats,0,'detail statistics are lazy');assert.ok(await page.evaluate(()=>scrollY<5));
 assert.match(await page.locator('#thread-body').innerText(),/Tác giả bài viết/);assert.match(await page.locator('#thread-body').innerText(),/Thu thập:/);
 assert.equal(await page.locator('#thread-body a[href="https://www.facebook.com/123"]').count(),1);
 assert.equal(await page.locator('#comment-c0 .comment-body').evaluate(e=>e.classList.contains('is-clamped')),true);
 await page.locator('#comment-c0 .read-more').click();assert.equal(await page.locator('#comment-c0 .read-more').getAttribute('aria-expanded'),'true');
 await page.locator('#comment-c0 .read-more').click();
 const search=page.getByRole('searchbox',{name:'Tìm trong bình luận đã tải'});await search.fill('từ khóa');
 assert.equal(await page.locator('.comment-body mark').count(),50);assert.equal(await page.locator('.comment-body img').count(),0);
 assert.equal(await page.locator('#comment-c0 .comment-body').evaluate(e=>getComputedStyle(e).display),'block','highlight reveals matches past collapsed preview');
 await page.getByRole('button',{name:'Kết quả sau',exact:true}).click();assert.equal(await page.locator('.comment-body mark.is-current').count(),1);
 await page.getByRole('button',{name:'Xem thêm 50 bình luận',exact:true}).click();await page.locator('#comment-c50').waitFor();assert.equal(await page.locator('.comment-body mark').count(),51);
 await page.getByRole('button',{name:'Xóa highlight'}).click();assert.equal(await page.locator('.comment-body mark').count(),0);
 await page.locator('.thread-collection-details>summary').click();await page.locator('.thread-collection-details .conversation-statistics').waitFor();assert.equal(stats,1);
 assert.match(await page.locator('.thread-collection-details').innerText(),/Thu thập một phần/);
 await page.locator('.thread-collection-details>summary').click();await search.fill('từ khóa');await page.evaluate(()=>scrollTo(0,0));
 fs.mkdirSync('artifacts/ui-check/thread-detail',{recursive:true});await page.screenshot({path:'artifacts/ui-check/thread-detail/desktop-light.png'});
 await page.locator('#theme-toggle').click();await page.screenshot({path:'artifacts/ui-check/thread-detail/desktop-dark.png'});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:'artifacts/ui-check/thread-detail/mobile-dark.png'});
 await page.locator('#comment-c0').scrollIntoViewIfNeeded();await page.screenshot({path:'artifacts/ui-check/thread-detail/comments-mobile.png'});
 assert.deepEqual(errors,[]);console.log('PASS Facebook source submission, server sort, full post metadata, lazy coverage, compact expandable comments, safe highlight, highlight paging, theme and mobile');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
