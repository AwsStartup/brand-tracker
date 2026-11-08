const {chromium} = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:1200,height:800}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent('<html data-theme="light"><body data-studio-page="graph"><div id="scene" class="network-canvas" style="position:relative;width:1100px;height:700px"></div></body></html>');
    for (const name of ['vendor/3d-force-graph.v1.80.2.min','graph-motion-3d']) {
      await page.addScriptTag({path:path.resolve('frontend/public/'+name+'.js')});
    }
    await page.addStyleTag({path:path.resolve('frontend/public/graph-motion-3d.css')});
    await page.evaluate(() => {
      const Original = window.ForceGraph3D;
      window.dataSets = 0;
      window.ForceGraph3D = function (...args) {
        const graph = new Original(...args);
        window.liveGraph = graph;
        const setData = graph.graphData.bind(graph);
        graph.graphData = function (value) {
          if (arguments.length) { window.dataSets++; return setData(value); }
          return setData();
        };
        return graph;
      };
      window.fixture = {
        nodes:Array.from({length:18},(_,i)=>({id:'n'+i,kind:i?'Comment':'Post',label:i?'Phản hồi '+i:'<img src=x onerror=alert(1)>',strength:70,displayColor:'#3b82f6'})),
        edges:Array.from({length:17},(_,i)=>({from:'n'+i,to:'n'+(i+1),type:'REPLIES_TO',evidence:[]})),
        recommendations:[]
      };
      window.scene = GraphMotion3D.create({host:document.querySelector('#scene'),policy:{motion:'full',particles:true}});
      window.coords = scene.update(fixture);
    });
    await page.waitForTimeout(220);
    await page.evaluate(() => { scene.select('n1'); scene.focusSelected(); });
    await page.waitForTimeout(450);
    const focus = await page.evaluate(() => liveGraph.graph2ScreenCoords(coords[1].x,coords[1].y,coords[1].z));
    assert.ok(Math.abs(focus.x-550)<8 && Math.abs(focus.y-350)<8,JSON.stringify(focus));
    assert.equal(await page.locator('#scene').getAttribute('data-motion'),'settled');
    await page.evaluate(() => scene.togglePause());
    assert.equal(await page.locator('#scene').getAttribute('data-motion'),'running','arrange resumes after a focused layout');
    await page.evaluate(() => { scene.togglePause(); scene.select('n1'); });
    const before = await page.evaluate(() => ({coords:coords.map(n=>[n.id,n.x,n.y,n.z]),sets:dataSets}));
    const update = await page.evaluate(() => {
      const next = scene.update({...fixture,nodes:fixture.nodes.map(n=>({...n,displayColor:'#ef4444'}))});
      return {sameObjects:next.every(n=>coords.includes(n)),coords:next.map(n=>[n.id,n.x,n.y,n.z]),sets:dataSets};
    });
    assert.equal(update.sameObjects,true,'presentation updates preserve live scene node identities');
    assert.deepEqual(update.coords,before.coords,'presentation updates preserve paused positions');
    assert.equal(update.sets,before.sets,'presentation updates do not rebuild graphData');
    assert.equal(await page.locator('#scene').getAttribute('data-motion'),'paused');
    assert.ok(await page.locator('.bt-graph-3d-label').count()<=8);
    assert.ok(await page.locator('.bt-graph-3d-label[data-node-id="n1"]').count()>0);
    assert.equal(await page.locator('#scene img').count(),0);
    assert.equal(await page.locator('#scene').getAttribute('data-highlighted-nodes'),'3');
    await page.evaluate(() => {
      scene.update({...fixture,nodes:fixture.nodes.filter(n=>n.id!=='n17'),edges:fixture.edges.filter(e=>e.to!=='n17')});
      scene.update(fixture);
    });
    assert.equal(await page.locator('#scene').getAttribute('data-motion'),'paused');
    await page.evaluate(() => { scene.setMotionPreference('reduced'); scene.focusSelected(); });
    assert.equal(await page.locator('#scene').getAttribute('data-motion'),'reduced');
    await page.evaluate(() => { document.body.dataset.studioPage='crm'; window.dispatchEvent(new Event('brandtracker:page')); });
    assert.equal(await page.locator('#scene').getAttribute('data-motion'),'hidden');
    await page.evaluate(() => scene.dispose());
    assert.equal(await page.locator('#scene canvas,.bt-graph-3d-labels').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS premium WebGL: stable presentation updates, retained objects/positions, bounded safe labels, actual neighbors, paused filter changes, reduced camera, hidden and disposal');
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
