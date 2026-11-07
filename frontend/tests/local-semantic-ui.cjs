const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));let degraded=false;
 await page.route('**/api/**',async route=>{
  const p=new URL(route.request().url()).pathname;let json=[];
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/account/csrf')json={token:'test'};
  else if(p==='/api/status')json={sources:[],intelligence:{configured:true}};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/research/plan')json={status:'ready',scope:route.request().postDataJSON(),suggestions:[]};
  else if(p==='/api/research/answers')json={status:'limited',overview:'[MÔ PHỎNG] Một khó khăn cần kiểm tra',plan:{scope:route.request().postDataJSON().question},findings:[],
   coverage:{selectedPosts:1,sampledComments:24,availableComments:174,catalogPosts:10,availablePosts:10,retrieval:{mode:degraded?'lexical-corpus-with-recency':'hybrid-local-semantic-rrf',localDocuments:512,localAvailable:638,localError:degraded?'LocalSemanticTimeout':null,degradedReason:'NoEmbeddingsInScope'}},
   dataGaps:['Cửa sổ ngữ nghĩa chưa bao phủ toàn bộ kho.'],usage:{calls:2,inputTokens:100,outputTokens:50,embeddingRequests:0,incomplete:false}};
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#explore');await page.locator('#discovery-query').fill('Khó khăn tuyển dụng sinh viên IT');await page.locator('#discovery-submit').click();
 await page.locator('.research-retrieval').waitFor();assert.match(await page.locator('.research-retrieval').innerText(),/512\/638[\s\S]*chưa phải tìm ngữ nghĩa toàn kho/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 degraded=true;await page.locator('#discovery-query').fill('Khó khăn tuyển dụng sinh viên kinh tế');await page.locator('#discovery-submit').click();
 await page.getByText('Bộ tìm ngữ nghĩa cục bộ chưa hoàn tất; kết quả dùng các đường truy hồi còn hoạt động.',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);console.log('PASS local semantic coverage, explicit fallback, mobile overflow and no browser errors');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
