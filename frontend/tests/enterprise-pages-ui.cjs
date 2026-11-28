// Full surface audit with explicit synthetic fixtures. No live SQL, source or AI actions.
const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const assets=path.resolve(__dirname,'../public'),out=path.resolve(__dirname,'../../artifacts/ui-check/enterprise-pages');
const id='11111111-1111-1111-1111-111111111111',brandId='22222222-2222-2222-2222-222222222222',topicId='33333333-3333-3333-3333-333333333333';
const postId='youtube:v_abcdefghijk',stamp='2026-11-07T08:00:00Z';
const post={id:postId,postId,kind:'Post',source:'youtube',title:'[MÔ PHỎNG] Phản hồi trải nghiệm dịch vụ với tên dài để kiểm tra giao diện',body:'Nội dung mô phỏng dùng cho kiểm tra bố cục và ngữ cảnh. Đây không phải phản hồi về một thương hiệu thực.',community:'Kênh mô phỏng',permalink:'https://www.youtube.com/watch?v=abcdefghijk',createdUtc:stamp,retrievedUtc:stamp,sourceScore:0,score:0,reportedComments:2,availableComments:2,metrics:{comments:2},availability:'Available'};
const topic={id:topicId,name:'[MÔ PHỎNG] Theo dõi phản hồi dịch vụ',focus:'Thương hiệu mô phỏng',question:'Phản hồi công khai về trải nghiệm dịch vụ?',mode:'feedback',revision:1,savedAnswers:0,createdUtc:stamp,updatedUtc:stamp};
const brand={id:brandId,name:'[MÔ PHỎNG] Thương hiệu dịch vụ',kind:'Business',website:'https://example.test',description:'Hồ sơ mô phỏng phục vụ kiểm tra UI.',revision:1,openCases:0};
async function audit(page){return page.evaluate(()=>{
 const canvas=document.createElement('canvas');
 const context=canvas.getContext('2d',{willReadFrequently:true});
 const rgb=s=>{
  if (s.startsWith('rgb')) return (s.match(/[\d.]+/g)||[]).map(Number);
  context.clearRect(0,0,1,1);
  context.fillStyle=s;
  context.fillRect(0,0,1,1);
  const [r,g,b,a]=context.getImageData(0,0,1,1).data;
  return [r,g,b,a/255];
 },luminance=c=>c.slice(0,3).map(v=>v/255<=.04045?v/255/12.92:((v/255+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
 const contrast=[],targets=[],small=[];
 for(const e of document.querySelectorAll('#main .page-view:not([hidden]) *,#workspace-context-nav a')){
  const box=e.getBoundingClientRect(),style=getComputedStyle(e);
  if(!box.width||!box.height||style.visibility!=='visible'||e.closest('[hidden]'))continue;
  if(e.matches('button,select,input:not([type=hidden]):not([type=checkbox]):not([type=radio]),textarea,summary,a[href]')&&!e.disabled)targets.push({id:e.id,tag:e.tagName,text:(e.textContent||e.getAttribute('aria-label')||'').trim().slice(0,55),height:+box.height.toFixed(1)});
  if(e.closest('button:disabled')||e.matches('input,textarea,option')||e.closest('svg,canvas,.wm-skeleton,[aria-hidden=true]')||![...e.childNodes].some(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim()))continue;
  const chain=[];for(let p=e;p;p=p.parentElement)chain.unshift(p);
  const bg=chain.reduce((base,p)=>{const c=rgb(getComputedStyle(p).backgroundColor),a=c[3]??1;return base.map((v,i)=>v*(1-a)+c[i]*a);},[255,255,255]);
  const c=rgb(style.color),fg=bg.map((v,i)=>v*(1-(c[3]??1))+c[i]*(c[3]??1));const lum=[luminance(fg),luminance(bg)].sort((a,b)=>a-b);
  const minimum=parseFloat(style.fontSize)>=24||(parseFloat(style.fontSize)>=18.66&&+style.fontWeight>=700)?3:4.5;
  const sample={text:e.textContent.trim().slice(0,100),selector:(e.id?'#'+e.id:e.className||e.tagName),ratio:+((lum[1]+.05)/(lum[0]+.05)).toFixed(2),minimum,font:style.fontSize};
  if(sample.ratio+.005<minimum)contrast.push(sample);if(parseFloat(style.fontSize)<11)small.push(sample);
 }
 const mobileTargets=innerWidth<=640?targets.filter(t=>t.height<43.99&&!(document.body.dataset.workspaceRoute==='brands'&&t.tag==='A'&&t.text.startsWith('https://'))):[];
 return {mobileTargets,width:innerWidth,route:document.body.dataset.workspaceRoute,theme:document.documentElement.dataset.theme,overflow:document.documentElement.scrollWidth>innerWidth+1,contrast,targets,small};
});}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const server=http.createServer(async(req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;const file=path.resolve(assets,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(assets+path.sep)){res.writeHead(403).end();return;}try{const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.ttf':'font/ttf'};res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true});let page;
 const errors=[],writes=[],measurements=[],checks=[];let role='Admin';
 try{
  page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;let json=[];
   if(req.method()!=='GET')writes.push({method:req.method(),path:p});
   if(p==='/api/account/me')json={enabled:true,user:role==='Guest'?null:{id,name:'[MÔ PHỎNG] UI reviewer',email:'reviewer@example.test',role},entitlement:{plan:'Mô phỏng',used:0,limit:10,end:'2026-12-01T00:00:00Z'}};
   else if(p==='/api/account/csrf')json={token:'synthetic-only'};
   else if(p==='/api/billing/subscription')json={current:{plan:'Mô phỏng',used:0,limit:10,end:'2026-12-01T00:00:00Z'},remaining:10,upcomingCount:0,upcoming:[]};
   else if(p==='/api/billing/plans')json={plans:[],proposals:[{id:'55555555-5555-5555-5555-555555555555',name:'Đề xuất mô phỏng',description:'Dành cho thử nghiệm giao diện, chưa mở bán.',priceVnd:299000,durationDays:30,searchLimit:100}],checkoutEnabled:false,paymentReady:false,freeSearchLimit:10};
   else if(p==='/api/status')json={sources:['youtube','tiktok','facebook'].map(id=>({id,enabled:true})),intelligence:{configured:false},contentStorage:{autoExpireContent:true,redditRetentionHours:24,otherSourcesRetentionHours:24}};
   else if(p==='/api/collection/status')json={state:'Disabled',backlog:0,due:0,lastCheckUtc:null};
   else if(p==='/api/search'){
    json={items:[{...post,commentCount:2}],total:1};
   }
   else if(p==='/api/research/communities')json={items:[{source:'youtube',community:'Kênh mô phỏng',observedPosts:1}]};
   else if(p==='/api/research/audiences')json=[{id:'44444444-4444-4444-4444-444444444444',name:'[MÔ PHỎNG] Nhóm phản hồi dịch vụ',members:[{source:'youtube',community:'Kênh mô phỏng'}]}];
   else if(p==='/api/account/research-topics')json=[topic];
   else if(p==='/api/account/research-topics/'+topicId)json={topic,entries:[]};
   else if(p==='/api/research/history')json={items:[],total:0,nextOffset:null};
   else if(p==='/api/crm/brands')json=[brand];
   else if(p==='/api/crm/cases')json={items:[],total:0,offset:0,limit:25,summary:{openCases:0,overdueActions:0,resolvedCases:0,totalBrands:1,asOfDate:'2026-11-07',timeZone:'Asia/Ho_Chi_Minh'}};
   else if(p==='/api/research/live/capabilities')json={enabled:true,platforms:['facebook','threads','tiktok','youtube','reddit'].map(id=>({id,enabled:id!=='reddit',sorts:id==='youtube'?['relevance','popular']:['relevance'],timeRanges:id==='youtube'?['all','week']:['all'],setup:id==='youtube'?'AnonymousUnverified':'SessionMissing'}))};
   else if(p.endsWith('/review'))json={rows:[],total:0,counts:{included:0,needsReview:0,stale:0,excluded:0},availableComments:1};
   else if(p.endsWith('/comments'))json={post,comments:[{comment:{id:'youtube:c_demo',postId,parentId:postId,kind:'Comment',source:'youtube',body:'[MÔ PHỎNG] Cần thêm thông tin về quy trình hỗ trợ.',author:'Tác giả mô phỏng',score:0,depth:1}}],offset:0,totalComments:1,nextOffset:null,metrics:{comments:1,rootComments:1,replyComments:0,knownParticipants:1,unknownParentComments:0,unknownAuthorComments:0}};
   else if(p.endsWith('/intelligence'))json={status:'NotAnalyzed',problems:[],run:null};
   else if(p.endsWith('/problem-graph'))json={nodes:[],edges:[]};
   else if(p.endsWith('/comment-quality'))json={observed:1,concreteCandidates:0,contextMissing:0,repeatedComments:0,items:[],nextOffset:null,snapshot:'synthetic'};
   else if(p==='/api/admin/overview')json={customers:1,activeSubscriptions:0,collectedVnd:0,pendingOrders:0,collectedThisMonthVnd:0,paymentsToReview:0,searchesThisMonth:0,crawlBacklog:0,paymentConfigured:false,checkoutEnabled:false,registrationEnabled:false};
   else if(p==='/api/admin/users')json={items:[{id,name:'[MÔ PHỎNG] UI reviewer',email:'reviewer@example.test',role:'Admin',disabled:false}],total:1};
   else if(p==='/api/admin/orders'||p==='/api/admin/payments')json={items:[],total:0};
   else if(p==='/api/admin/data-recovery')json={asOfUtc:stamp,missingText:0,bySource:[],snapshots:[],roots:[],history:[]};
   else if(p==='/api/admin/analytics/studio')json={asOfUtc:stamp,days:30,timezone:'Asia/Ho_Chi_Minh',storedPosts:1,storedComments:1,unavailable:0,daily:[],sources:[],answerStates:[],cachedAnswers:0,quality:{eligible:0,rated:0,useful:0,partial:0,notUseful:0,responsePercent:null,usefulPercent:null},ai:{totalCalls:0,sampledCalls:0,truncated:false,knownCostCalls:0,unknownCostCalls:0,estimatedVnd:null,inputTokens:0,outputTokens:0,usageKnownCalls:0,p50Ms:null,p95Ms:null,kinds:[],states:[]},crawlStates:[],filters:[],newMembers:0,collectedVnd:0,discountVnd:0,paidOrders:0,activePaidAccounts:0,paymentsToReview:0,publishedPlans:0,paymentConfigured:false,checkoutEnabled:false,emailReady:false,jobsEnabled:false};
   else if(p==='/api/admin/business/provider-calls')json={items:[],total:0,nextOffset:null};
   else if(p==='/api/account/notifications')json={email:'reviewer@example.test',available:false,verified:true,billing:false,research:false,collectionDigest:false,canReceiveCollection:false};
   await route.fulfill({json});
  });
  const base='http://127.0.0.1:'+server.address().port;
  await page.goto(base+'/#brands');await page.waitForFunction(()=>businessReady&&window.BrandTrackerCrm);await page.locator('.crm-brand-card').waitFor();
  const routes=['brands','crm','research','collect','collected','conversations','explore','problems','graph','sources','audiences','thread','account','pricing','admin'];
  for(const width of [1440,768,390])for(const theme of ['light','dark'])for(const name of routes){
   await page.setViewportSize({width,height:1000});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
   if(name==='thread')await page.evaluate(postId=>openThread(postId),postId);else await page.evaluate(name=>showPage(name),name);
   if(name==='research')await page.locator('.topic-choice').waitFor();
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   measurements.push({...await audit(page),kind:'route'});
   if(width===1440&&theme==='light'&&['audiences','sources','account','admin','conversations','research'].includes(name)||width===390&&theme==='dark'&&['audiences','sources','account','admin','thread','collect'].includes(name))await page.screenshot({path:path.join(out,`${name}-${width}-${theme}.png`),fullPage:true});
  }
  checks.push('15 routes ×3 widths ×2 themes; old and new surfaces use the same navigation and data modules');
  for(const width of [1440,390])for(const theme of ['light','dark'])for(const tab of ['customers','plans','orders','payments','audit']){
   await page.setViewportSize({width,height:1000});await page.evaluate(({theme,tab})=>{document.documentElement.dataset.theme=theme;showPage('admin');adminPanel(tab);},{theme,tab});
   measurements.push({...await audit(page),kind:'admin-'+tab});
  }
  for(const width of [1440,768,390])for(const theme of ['light','dark'])for(const result of ['running','cache','failed']){
   await page.setViewportSize({width,height:1000});await page.evaluate(({theme,result})=>{
    document.documentElement.dataset.theme=theme;showPage('problems');
    document.getElementById('discovery-results').replaceChildren();
    window.__surfaceProcessing=ProcessingStudio.create(document.getElementById('discovery-results'),{title:'[MÔ PHỎNG] Đang đối chiếu bằng chứng',question:'Tín hiệu phản hồi dịch vụ trong dữ liệu thử?'});
    __surfaceProcessing.update({state:'Running',stage:'verification',title:'[MÔ PHỎNG] Kiểm chứng nguồn',processed:2,selected:3,calls:1,embeddings:1,tokens:120,items:[{id:'fixture-comment',kind:'Comment',source:'youtube',state:'Processing',text:'[MÔ PHỎNG] Nguồn phản hồi có dấu tiếng Việt và tên dài để kiểm tra hiển thị.'}]});
    if(result!=='running')__surfaceProcessing.finish({cached:result==='cache',failed:result==='failed'});
   },{theme,result});
   measurements.push({...await audit(page),kind:'processing-'+result});
   if(width===1440&&theme==='light'&&result==='running'||width===390&&theme==='dark'&&result==='running')await page.screenshot({path:path.join(out,`processing-${width}-${theme}.png`),fullPage:true});
   await page.evaluate(()=>__surfaceProcessing.dispose());
  }
  checks.push('18 observed-processing presentation states: running/cache/failed, three widths and two themes; no provider call');
  role='Guest';await page.goto(base+'/#account');await page.locator('#login-form').waitFor();
  for(const width of [1440,390])for(const theme of ['light','dark']){await page.setViewportSize({width,height:1000});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);measurements.push({...await audit(page),kind:'guest'});}
  checks.push('Admin subtabs and unauthenticated account forms remain reachable; no write action submitted');
  assert.deepEqual(errors,[],'No runtime errors in all audited routes');assert.deepEqual(writes,[],'Read-only audit cannot change source, billing or business data');
  const failures=measurements.filter(x=>x.overflow||x.contrast.length||x.small.length||x.mobileTargets.length);
  await fs.writeFile(path.join(out,'verdict.json'),JSON.stringify({verdict:failures.length?'FAIL':'PASS',checks,errors,writes,measurements,failures:failures.map(x=>({route:x.route,kind:x.kind,width:x.width,theme:x.theme,overflow:x.overflow,contrast:x.contrast,small:x.small,mobileTargets:x.mobileTargets}))},null,2));
  assert.deepEqual(failures.map(x=>({route:x.route,kind:x.kind,width:x.width,theme:x.theme,overflow:x.overflow,contrast:x.contrast,small:x.small,mobileTargets:x.mobileTargets.slice(0,4)})),[],'Measured contrast or page overflow failures');
  console.log('PASS enterprise page audit:',measurements.length,'route/theme/viewport/admin/guest states, no writes or runtime errors');
 }catch(error){if(page)await page.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({error:error.stack,checks,errors,writes,measurements},null,2));throw error;}
 finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
