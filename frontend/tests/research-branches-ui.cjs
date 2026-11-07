const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 const answer={status:'limited',overview:'Đối soát hóa đơn còn thủ công; một nhóm đã giảm khó khăn bằng cảnh báo ngân sách.',
  plan:{scope:{mode:'feedback'}},coverage:{selectedPosts:1,catalogPosts:1,availablePosts:1,sampledComments:18,availableComments:94,
   branches:{inspectedComments:94,inspectedBranches:12,sampledBranches:3,unresolvedComments:2,incompleteSampledComments:1,linkedReplies:4,scanLimited:false,
    samples:[{postId:'hackernews:p',rootId:'root1',inspectedComments:31,sampledComments:9,rootIncluded:true},
     {postId:'hackernews:p',rootId:'root2',inspectedComments:22,sampledComments:5,rootIncluded:true},
     {postId:'hackernews:p',rootId:'root3',inspectedComments:13,sampledComments:3,rootIncluded:false}]}},
  usage:{calls:3,inputTokens:4200,outputTokens:450},dataGaps:['Cần kiểm chứng với người dùng độc lập.'],
  findings:[{title:'Đối soát hóa đơn AWS',observation:'Người viết báo phải đối soát thủ công; người khác nói cảnh báo ngân sách đã giúp họ.',
   inference:'Có thể cần phối hợp theo dõi chi phí với đối soát.',hypothesis:'Thử một luồng cảnh báo và đối soát chung.',validationStep:'Phỏng vấn người trực tiếp xử lý hóa đơn.',
   conversations:1,basis:{supportingComments:2,counterComments:1,citedComments:3,citedPosts:0,branches:1,knownAuthorHandles:1,unknownAuthorComments:1,repeatedTextComments:1,incompleteContextComments:1},
   evidence:[{postId:'hackernews:p',contentId:'c1',quote:'Tôi mất hai giờ đối soát hóa đơn.',source:'hackernews'}],
   counterEvidence:[{postId:'hackernews:p',contentId:'c2',quote:'Bên tôi dùng cảnh báo là ổn.',source:'hackernews'}]}]};
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let json=[];
  if(path==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(path==='/api/status')json={sources:[],intelligence:{configured:true}};
  else if(path==='/api/account/csrf')json={token:'fixture'};
  else if(path==='/api/search')json={items:[],total:0};
  else if(path==='/api/research/communities')json={items:[]};
  else if(path==='/api/research/answers'){requests.push(route.request().postDataJSON());json=answer;}
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/');
 await page.evaluate(()=>{currentThreadId='hackernews:p';showPage('thread');mountThreadSynthesis($('comment-quality'),'hackernews:p',()=>true);});
 await page.getByRole('button',{name:'Tổng hợp bài này',exact:true}).click();
 await page.getByText('Ngữ cảnh theo nhánh · 3/12 nhánh đã khảo sát',{exact:true}).click();
 await page.getByText('Cơ sở kết luận · 3 comment · 1 nhánh',{exact:true}).click();
 const panel=page.locator('.thread-synthesis');
 assert.match(await panel.innerText(),/1 comment trích dẫn lặp lời/);
 assert.match(await panel.innerText(),/1 tài khoản có định danh/);
 assert.equal(await panel.getByRole('button',{name:'Nhánh 1',exact:true}).count(),1);
 await page.evaluate(()=>{window.branchOpened=[];openThread=async(postId,contentId)=>window.branchOpened.push({postId,contentId});});
 await panel.getByRole('button',{name:'Nhánh 1',exact:true}).click();
 assert.deepEqual(await page.evaluate(()=>window.branchOpened),[{postId:'hackernews:p',contentId:'root1'}]);
 await panel.scrollIntoViewIfNeeded();await page.screenshot({path:'artifacts/research-branches-light.png',fullPage:true});
 await page.evaluate(answer=>{showPage('problems');renderResearchAnswer(answer);},answer);
 await page.locator('#discovery-results .research-branch-coverage summary').click();
 assert.equal(await page.locator('#discovery-results .research-finding-basis').count(),1);
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');
 await page.screenshot({path:'artifacts/research-branches-dark.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>{const nav=document.querySelector('.site-header').getBoundingClientRect();return nav.right<=1;});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true);
 await page.screenshot({path:'artifacts/research-branches-mobile.png',fullPage:true});
 await page.evaluate(()=>{const c=renderResearchBranchCoverage({}),f=renderResearchFindingBasis({});if(c!==null||f!==null)throw Error('legacy contract');});
 assert.deepEqual(errors,[]);assert.equal(requests.length,1);
 console.log('PASS branch coverage, unique-comment basis, unknown authors, duplicate warnings, root navigation, both research surfaces, light/dark/mobile, legacy response. Paid AI calls: 0.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
