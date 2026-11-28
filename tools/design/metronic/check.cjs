// Exercises the build and routing without claiming a live Figma import.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('../../native-search/node_modules/playwright');
const out=path.resolve(__dirname,'../../../artifacts/metronic-design');
async function check() {
  const browser=await chromium.launch({channel:'msedge'});
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  let frames=0;
  try {
    await page.goto(pathToFileURL(path.join(out,'index.html')).href);
    const keys=await page.locator('#route option').evaluateAll(list=>list.map(node=>node.value));
    for(const size of ['desktop','mobile']){
      await page.setViewportSize({width:size==='mobile'?390:1440,height:1040});
      await page.selectOption('#size',size);
      for(const key of keys){
        await page.selectOption('#route',key);frames++;
        const invalid=await page.evaluate(()=>{
          const v=layout(route.value,size.value==='mobile');
          return v.items.filter(n=>n.x<0||n.y<0||n.x+n.w>v.width+.01||n.y+n.h>v.height+.01||(n.link&&!screens[n.link])).map(n=>n.name);
        });assert.deepEqual(invalid,[]);
        if(key===(size==='desktop'?'advanced':'basic'))await page.locator('#screen').screenshot({path:path.join(out,size+'.png')});
      }
    }
    await page.selectOption('#route','basic');await page.getByRole('button',{name:'Nâng cao',exact:true}).click();
    assert.equal(await page.locator('#route').inputValue(),'advanced');
    await page.getByRole('button',{name:'Thư viện widget'}).click();assert.equal(await page.locator('article').count(),175);assert.deepEqual(errors,[]);
  } finally {await browser.close();}
  let seq=0,reactions=0,images=0;
  function node(){
    return {id:String(++seq),children:[],appendChild(x){this.children.push(x)},resize(w,h){assert(w>0&&h>0)},createInstance:node,
      async setReactionsAsync(arr){assert(arr[0].actions[0].destinationId);reactions++}};
  }
  const root=node(), initial=node();root.appendChild(initial);let finish;
  const done=new Promise(resolve=>{finish=resolve;});
  const figma={root,currentPage:initial,loadAllPagesAsync:async()=>{},loadFontAsync:async()=>{},createFrame:node,createComponent:node,createText:node,createRectangle:node,
    createPage(){const p=node();root.appendChild(p);return p;},variables:{createVariableCollection:()=>({defaultModeId:'base'}),createVariable:()=>({setValueForMode(){}}),setBoundVariableForPaint:p=>p},
    setCurrentPageAsync:async()=>{},base64Decode:s=>Buffer.from(s,'base64'),createImage(buffer){assert.equal(buffer.readUInt32BE(),0x89504e47);return {hash:String(++images)};},
    viewport:{scrollAndZoomIntoView(){}},closePlugin:finish};
  vm.runInNewContext(fs.readFileSync(path.join(out,'figma/code.js'),'utf8'),{figma});
  const receipt=await done;assert.match(receipt,/50 màn hình/);assert.equal(images,175);assert.equal(root.children.length,3);
  assert.equal(root.children[1].children.length,frames);assert(reactions>500);
  console.log(JSON.stringify({browserFrames:frames,widgetPreviews:images,pluginSimulation:receipt,actualCloudImport:false}));
}
check().catch(error=>{console.error(error);process.exitCode=1});
