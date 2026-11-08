// Exercises real animation frames with synthetic data; no AI calls or server writes.
const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const out='artifacts/ui-check/graph-motion';fs.mkdirSync(out,{recursive:true});
const node=(id,kind,i)=>({id,kind,label:`${kind==='Comment'?'Bình luận':kind==='Problem'?'Vấn đề':'Chủ đề'} ${i} · Độ ổn định công cụ AI`,strength:100-i%90,sourceScore:i,scoreMeaning:'Điểm nguồn',topics:['Công cụ AI'],categories:[i%2?'Workflow':'Cost'],audiences:[],stances:[],sentiments:[],signals:[],contextComplete:true,reasons:['Dữ liệu kiểm thử tổng hợp'],source:'fixture',contentId:kind==='Comment'?id:null});
const nodes=Array.from({length:200},(_,i)=>node('n'+i,i%4?'Comment':'Problem',i));
nodes.push(...Array.from({length:60},(_,i)=>node('g'+i,['Topic','Need','Solution'][i%3],i)));
const edges=[];
for(let i=0;i<200;i++){
 edges.push({from:'n'+i,to:'g'+i%60,type:'IN_TOPIC',evidence:[]});
 if(i)edges.push({from:'n'+i,to:'n'+Math.floor((i-1)/2),type:'REPLIES_TO',evidence:[]});
 if(i>3)edges.push({from:'n'+i,to:'n'+(i-3),type:i%5?'EVIDENCE_FOR':'CONTRADICTS',evidence:[{quote:'Trích dẫn mô phỏng dùng để kiểm tra hiển thị.'}]});
}
const graph={status:'Complete',nodes,edges,shownComments:150,availableComments:150,shownProblems:50,availableProblems:50};
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});
 try{
 const page=await browser.newPage({viewport:{width:1600,height:1000},reducedMotion:'reduce',...(process.env.GRAPH_RECORD?{recordVideo:{dir:out,size:{width:1600,height:1000}}}:{})});page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5188');await page.locator('#login-form').waitFor();
 await page.evaluate(graph=>{window.businessSession={enabled:false};showPage('graph');$('graph-context').textContent='DỮ LIỆU KIỂM THỬ · Công cụ AI';$('graph-empty').hidden=true;renderEvidenceGraph(graph,'fixture:motion');},graph);
 assert.equal(await page.getByLabel('Chế độ chuyển động',{exact:true}).inputValue(),'full');assert.equal(await page.locator('.network-canvas').getAttribute('data-motion'),'running','full animation overrides system reduction by default');
 await page.getByLabel('Số điểm chính tối đa',{exact:true}).selectOption('160');
 const count=await page.locator('.network-node').count();assert.ok(count>=160);
 const performanceSample=await page.evaluate(()=>new Promise(resolve=>{
   const samples=[],start=performance.now();let previous=start;const first=document.querySelector('.network-node').getAttribute('transform');
   const frame=now=>{samples.push(now-previous);previous=now;if(now-start<900)requestAnimationFrame(frame);else{samples.sort((a,b)=>a-b);resolve({frames:samples.length,p95:samples[Math.floor(samples.length*.95)],max:samples.at(-1),moved:first!==document.querySelector('.network-node').getAttribute('transform')});}};requestAnimationFrame(frame);
 }));
 assert.equal(performanceSample.moved,true,'live simulation moves nodes');
 await page.locator('.graph-pause').click();assert.equal(await page.locator('.network-canvas').getAttribute('data-motion'),'paused');
 const paused=await page.locator('.network-node').first().getAttribute('transform');await page.waitForTimeout(150);assert.equal(await page.locator('.network-node').first().getAttribute('transform'),paused,'pause freezes coordinates');
 await page.locator('.network-node').first().focus();await page.keyboard.press('Enter');assert.equal(await page.locator('.network-inspector').isVisible(),true);assert.ok(await page.locator('.network-node.is-muted').count()>0);assert.ok(Number(await page.locator('.network-canvas').getAttribute('data-highlighted-edges'))>0);
 const labelOverlap=await page.locator('.network-node-label').evaluateAll(labels=>{const boxes=labels.filter(l=>getComputedStyle(l).display!=='none').map(l=>l.getBoundingClientRect());return boxes.some((a,i)=>boxes.slice(i+1).some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top));});assert.equal(labelOverlap,false,'visible node labels do not overlap');
 await page.screenshot({path:out+'/selected-1600.png'});
 await page.getByRole('button',{name:'Đóng chi tiết nút'}).click();assert.equal(await page.locator('.network-node.is-muted').count(),0);
 const dot=page.locator('.network-dot').first();await dot.hover();const bounds=await dot.boundingBox(),beforeDrag=await page.locator('.network-node').first().getAttribute('transform');await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await page.mouse.down();await page.mouse.move(bounds.x+bounds.width/2+35,bounds.y+bounds.height/2+25,{steps:6});await page.mouse.up();assert.notEqual(await page.locator('.network-node').first().getAttribute('transform'),beforeDrag,'drag moves a paused node');
 const sameNode=await page.locator('.network-node').first().elementHandle();
 await page.locator('.graph-advanced>summary').click();await page.getByLabel('Cảm xúc',{exact:true}).selectOption('__unknown');assert.equal(await sameNode.evaluate(n=>n.isConnected),true,'keyed redraw retains node DOM');
 await page.getByRole('button',{name:'Vòng tròn',exact:true}).click();await page.locator('.graph-pause').click();assert.equal(await page.locator('.network-canvas').getAttribute('data-motion'),'running');await page.waitForTimeout(500);
 await page.locator('.graph-pause').click();await page.getByRole('button',{name:'Vừa khung',exact:true}).click();await page.waitForTimeout(650);await page.screenshot({path:out+'/radial-1600.png'});
 const zoomBefore=Number(await page.locator('.network-canvas').getAttribute('data-zoom'));await page.getByRole('button',{name:'Phóng to',exact:true}).click();await page.waitForTimeout(400);assert.ok(Number(await page.locator('.network-canvas').getAttribute('data-zoom'))>zoomBefore);
 await page.getByRole('button',{name:'Mạng lực',exact:true}).click();await page.locator('.graph-pause').click();
 await page.locator('[data-route="explore"]').click();assert.equal(await page.locator('.network-canvas').getAttribute('data-motion'),'hidden');
 const offscreen=await page.locator('.network-node').first().getAttribute('transform');await page.waitForTimeout(150);assert.equal(await page.locator('.network-node').first().getAttribute('transform'),offscreen,'hidden workspace stops simulation');
 await page.locator('[data-route="graph"]').click();assert.equal(await page.locator('.network-canvas').getAttribute('data-motion'),'running');
 await page.getByLabel('Chế độ chuyển động',{exact:true}).selectOption('system');assert.equal(await page.locator('.network-canvas').getAttribute('data-motion'),'reduced');
 await page.getByRole('button',{name:'Bật animation',exact:true}).click();assert.equal(await page.locator('.network-canvas').getAttribute('data-motion'),'running');assert.equal(await page.getByLabel('Chế độ chuyển động',{exact:true}).inputValue(),'full');
 await page.emulateMedia({reducedMotion:'no-preference'});await page.getByLabel('Chế độ chuyển động',{exact:true}).selectOption('reduced');assert.equal(await page.locator('.network-canvas').getAttribute('data-motion'),'reduced');await page.waitForTimeout(900);
 const reducedPosition=await page.locator('.network-node').first().getAttribute('transform');await page.waitForTimeout(150);assert.equal(await page.locator('.network-node').first().getAttribute('transform'),reducedPosition);
 await page.evaluate(graph=>renderEvidenceGraph(graph,'fixture:motion'),graph);assert.equal(await page.getByLabel('Chế độ chuyển động',{exact:true}).inputValue(),'reduced','explicit preference survives replacing graph');
 await page.getByRole('button',{name:'Bật animation',exact:true}).click();await page.getByLabel('Số điểm chính tối đa',{exact:true}).selectOption('160');await page.waitForTimeout(1000);
 await page.screenshot({path:out+'/workspace-1600.png'});
 await page.getByRole('button',{name:'Mở rộng đồ thị'}).click();assert.equal(await page.locator('.graph-maximized').count(),1);await page.keyboard.press('Escape');assert.equal(await page.locator('.graph-maximized').count(),0);
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);assert.equal(await page.locator('.network-filters').isVisible(),false);await page.screenshot({path:out+'/workspace-390.png'});
 await page.locator('.network-node').first().focus();await page.keyboard.press('Enter');await page.getByRole('button',{name:'Vừa khung',exact:true}).click();await page.getByRole('button',{name:'Đóng chi tiết nút',exact:true}).click();
 await page.locator('.graph-filter-toggle').click();assert.equal(await page.getByLabel('Tìm trong sơ đồ',{exact:true}).isVisible(),true);await page.keyboard.press('Escape');assert.equal(await page.locator('.network-filters').isVisible(),false);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.evaluate(()=>{$('problem-graph').replaceChildren();});await page.waitForTimeout(30);assert.equal(await page.evaluate(()=>$('problem-graph').disposeGraph),null,'removed graph disposes timers/listeners');
 assert.deepEqual(errors,[]);fs.writeFileSync(out+(process.env.GRAPH_RECORD?'/performance-recording.json':'/performance.json'),JSON.stringify({nodes:count,...performanceSample},null,2));console.log('PASS graph animation: '+JSON.stringify({nodes:count,...performanceSample})+'; full/system/reduced preferences, persistence, pause/resume, highlights, retained nodes, radial/force, zoom, hidden cleanup, mobile, maximize.');
 if(process.env.GRAPH_RECORD){const video=page.video();await page.close();await video.saveAs(out+'/interaction-demo.webm');}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
