const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('../../tools/native-search/node_modules/playwright');
const {canonical,rankedHits,readCards,readTikTokSearchPayload}=require('../../tools/native-search/providers.cjs');
const {loadSession,saveSession}=require('../../tools/native-search/session-state.cjs');
const {search,pageLimitation}=require('../../tools/native-search/search.cjs');
(async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'problemradar-native-test-'));
 const cookie=(name,domain,expires=-1)=>({name,value:'fixture',domain,path:'/',expires,httpOnly:true,secure:true,sameSite:'Lax'});
 try{
  const file=path.join(directory,'threads.json');
  fs.writeFileSync(file,JSON.stringify({cookies:[cookie('sessionid','.threads.com'),cookie('foreign','.facebook.com')],origins:[{origin:'https://www.threads.com',localStorage:[]},{origin:'https://evil.test',localStorage:[]}],userAgent:'FixtureBrowser/1.0'}));
  const state=loadSession('threads',file);assert.equal(state.storageState.cookies.length,1);assert.equal(state.storageState.origins.length,1);
  fs.writeFileSync(file,JSON.stringify({cookies:[cookie('sessionid','.threads.com',1)],origins:[]}));assert.equal(loadSession('threads',file).limitation,'NativeSessionExpired');
  fs.writeFileSync(file,'invalid');assert.equal(loadSession('threads',file).limitation,'NativeSessionInvalid');
  await assert.rejects(()=>saveSession('threads',{storageState:async()=>({cookies:[],origins:[]})},directory),/NativeSessionLoginIncomplete/);
  assert.equal(fs.readFileSync(file,'utf8'),'invalid','Incomplete login must preserve saved state');
  await saveSession('threads',{storageState:async()=>({cookies:[cookie('sessionid','.threads.com')],origins:[]}),pages:()=>[{evaluate:async()=> 'FixtureBrowser/1.0'}]},directory);
  assert.equal(loadSession('threads',file).storageState.cookies[0].name,'sessionid');assert.equal(fs.readdirSync(directory).some(f=>f.endsWith('.tmp')),false);
 }finally{fs.rmSync(directory,{recursive:true,force:true});}
 assert.equal(canonical('tiktok','https://www.tiktok.com:8443/@test/video/123'),null);
 assert.equal(canonical('threads','https://threads.com/@test/post/AAABk/extra'),null);
 assert.equal(canonical('facebook','https://www.facebook.com/groups/123/posts/456/?comment_id=789'),null);
 assert.equal(rankedHits('threads',[{url:'https://threads.net/t/AAABk'},{url:'https://threads.com/@test/post/AAABk'}],20).length,1);
 const url='https://www.tiktok.com/api/search/item/full/?keyword=FPT';
 const hits=rankedHits('tiktok',readTikTokSearchPayload({status_code:0,item_list:[{id:'1234567890123456',author:{uniqueId:'test'},desc:'Mất mạng',stats:{diggCount:0,commentCount:123},createTime:1760000000}]},url,'FPT'),20);
 assert.equal(hits[0].score,0);assert.equal(hits[0].reportedComments,123);assert.equal(hits[0].publishedUtc,'2025-10-09T08:53:20.000Z');
 assert.equal(readTikTokSearchPayload({status_code:8,item_list:[{}]},url,'FPT').length,0);
 assert.equal(pageLimitation({url:'https://www.threads.com/search?q=FPT',text:'My app says Something went wrong. Log in to see details',hits:1}),null);
 assert.equal(pageLimitation({url:'https://www.threads.com/login',hits:1}),'NativeSearchLoginRequired');
 assert.equal(pageLimitation({url:'https://www.tiktok.com/search/video',challenge:true,hits:1}),'NativeSearchChallenge');
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage();
  await page.setContent(`<main role="main"><article role="article"><a href="https://www.facebook.com/groups/123/posts/456/">2 giờ</a><div data-ad-preview="message">FPT mất mạng cần hỗ trợ</div></article><article role="article"><a href="https://www.facebook.com/test/posts/789/">Bài quảng cáo</a><a>Được tài trợ</a></article></main>`);
  const fb=rankedHits('facebook',await page.evaluate(readCards,'facebook'),20);assert.equal(fb.length,1);assert.equal(fb[0].title,'FPT mất mạng cần hỗ trợ');
  await page.setContent('<main role="main"><article><p>Phí mạng tăng</p><a href="https://www.threads.com/t/AAABk">2h</a><time datetime="2025-10-09T08:53:20Z"></time></article></main>');
  const threads=rankedHits('threads',await page.evaluate(readCards,'threads'),20);assert.equal(threads.length,1);assert.match(threads[0].title,/Phí mạng tăng/);assert.ok(threads[0].publishedUtc);
 }finally{await browser.close();}
 // Exercise the real search loop in Edge against intercepted platform pages. No external traffic.
 const launch=chromium.launch.bind(chromium);
 chromium.launch=async options=>{
  const b=await launch(options),newContext=b.newContext.bind(b);
  b.newContext=async opts=>{
   const context=await newContext(opts);
   await context.route('**/*',route=>route.fulfill({contentType:'text/html',body:`<main><article><p>Something went wrong khi dùng app FPT</p><a href="https://www.threads.com/@test/post/AAABk">2h</a></article></main><script>setTimeout(()=>{const p=document.createElement('input');p.type='password';document.body.append(p)},2200)</script>`}));return context;
  };return b;
 };
 try{
  const partial=await search({source:'threads',question:'FPT',limit:3,channel:'msedge'});
  assert.equal(partial.urls.length,1);assert.equal(partial.limitation,'NativeSearchLoginRequired');assert.equal(partial.query,'FPT');assert.ok(partial.searchUrl);assert.ok(partial.observedUtc);
 }finally{chromium.launch=launch;}
 console.log('PASS Facebook organic message/group scope, Threads aliases and content, TikTok exact metadata, session isolation/expiry/atomic save, partial results and login-text regression');
})().catch(error=>{console.error(error);process.exitCode=1;});
