const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader']});try{
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<html data-theme="light"><body data-studio-page="graph"><div id="scene" class="network-canvas" style="position:relative;width:1100px;height:700px"></div></body></html>');
 for(const file of ['vendor/d3.v7.9.0.min','vendor/3d-force-graph.v1.80.2.min','graph-motion','graph-motion-3d','graph-renderer'])await page.addScriptTag({path:path.resolve('frontend/public/'+file+'.js')});
 await page.addStyleTag({path:path.resolve('frontend/public/graph-motion-3d.css')});
 await page.evaluate(()=>{window.graphLabels={Comment:'Bình luận'};window.graphTerms={};window.graphColors={Comment:'#3b82f6'};});
 await page.evaluate(()=>{
  window.fixture={nodes:Array.from({length:24},(_,i)=>({id:'n'+i,kind:'Comment',label:i===0?'<img src=x onerror=alert(1)>':'Phản hồi '+i,strength:50+i,displayColor:i%2?'#3b82f6':'#a979e8'})),edges:Array.from({length:23},(_,i)=>({from:'n'+i,to:'n'+(i+1),type:i%3?'REPLIES_TO':'CONTRADICTS',evidence:[]}))};
  window.states=[];window.scene=GraphMotion3D.create({host:document.querySelector('#scene'),onSelect:n=>scene.select(n.id),onState:s=>states.push(s),policy:{motion:'full',particles:true}});window.coords=scene.update(fixture);
 });
 await page.waitForFunction(()=>Number(document.querySelector('#scene').dataset.depthExtent)>20);
 assert.equal(await page.locator('#scene').getAttribute('data-dimension'),'3d');assert.equal(await page.locator('#scene canvas').count(),1);
 await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>new Set(coords.map(n=>Math.round(n.z))).size>5),true,'actual force data has non-coplanar Z coordinates');
 await page.evaluate(()=>scene.select('n0'));assert.equal(await page.locator('.bt-graph-3d-selection').isVisible(),true);
 assert.equal(await page.locator('#scene img').count(),0,'untrusted node label never becomes an image');
 fs.mkdirSync('artifacts/ui-check/graph-3d',{recursive:true});await page.screenshot({path:'artifacts/ui-check/graph-3d/desktop-light.png'});
 await page.evaluate(()=>scene.togglePause());assert.equal(await page.locator('#scene').getAttribute('data-motion'),'paused');
 const before=await page.evaluate(()=>coords.map(n=>[n.x,n.y,n.z]));await page.waitForTimeout(250);assert.deepEqual(await page.evaluate(()=>coords.map(n=>[n.x,n.y,n.z])),before,'paused simulation freezes all three axes');
 await page.evaluate(()=>scene.setMotionPreference('system'));await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('#scene').dataset.motion==='reduced');
 await page.evaluate(()=>{document.documentElement.dataset.theme='dark';document.body.dataset.studioPage='explore';window.dispatchEvent(new Event('brandtracker:page'));});assert.equal(await page.locator('#scene').getAttribute('data-motion'),'hidden');
 await page.evaluate(()=>{document.body.dataset.studioPage='graph';window.dispatchEvent(new Event('brandtracker:page'));});await page.screenshot({path:'artifacts/ui-check/graph-3d/desktop-dark.png'});
 await page.evaluate(()=>scene.dispose());assert.equal(await page.locator('#scene canvas').count(),0);assert.equal(await page.locator('#scene').getAttribute('data-motion'),'disposed');
 await page.evaluate(()=>{window.saved3d=window.ForceGraph3D;window.ForceGraph3D=undefined;window.fallbacks=[];window.fallback=GraphRenderer.create({host:document.querySelector('#scene'),dimension:'3d',onDimension:(d,r)=>fallbacks.push({d,r})});fallback.update(fixture);});
 assert.equal((await page.evaluate(()=>fallbacks.at(-1))).d,'2d');assert.match((await page.evaluate(()=>fallbacks.at(-1))).r,/2D/);assert.equal(await page.locator('#scene svg').count(),1);
 await page.evaluate(()=>fallback.dispose());assert.deepEqual(errors,[]);console.log('PASS real WebGL3D: depth coordinates, selection halo, safe labels, pause, system reduced motion, hidden route, disposal and automatic 2D fallback');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
