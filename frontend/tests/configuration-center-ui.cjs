const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../public'),out=path.resolve(__dirname,'../../artifacts/ui-check/configuration-center');
const field=(key,label,type,value,rest={})=>({key,label,type,value,...rest});
const baseline={groups:[{kind:'providers',title:'Kết nối & xử lý AI',description:'Áp dụng cho tác vụ mới',status:'Available',applyMode:'NextOperation',revision:4,hash:'hash-four',fields:[
 field('enabled','Bật AI','boolean',true),field('extractionProvider','Nhà cung cấp','select','OpenAI',{options:[{value:'OpenAI',label:'OpenAI'},{value:'Gemini',label:'Gemini'}]}),
 field('extractionModel','Mô hình','text','test-model'),field('extractionApiKey','Khóa API phân tích','secret',true),
 field('maxOutputTokens','Token tối đa','number',1500,{min:500,max:8000}),field('jevMinConfidence','Ngưỡng tin cậy','number',0.8,{min:0,max:1})],history:[{revision:4,state:'Published',hash:'hash-four',createdUtc:'2026-11-09T10:00:00Z'}]},
 {kind:'graph',title:'Đồ thị',description:'Giới hạn điểm',status:'Available',applyMode:'NextOperation',revision:1,hash:'graph',fields:[field('maxPrimaryNodes','Số điểm','number',80,{min:10,max:160})],history:[]}]};
(async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/test')return res.end(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/admin/admin.css"><style>body{margin:0}.bt-admin-shell{display:block;padding:16px;min-width:0}</style></head><body data-workspace-route="admin/system-config"><main class="bt-admin-shell" data-theme="light"><section data-page="admin"></section></main><script>window.businessSession={user:{id:'admin-1',role:'Admin'}};window.api=async(p,method='GET',body)=>{const r=await fetch(p,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const v=await r.json();if(!r.ok)throw Error(v.title||'Chưa tải được');return v;};</script><script src="/admin/admin.js"></script><script src="/system-config-controller.js"></script></body></html>`);
  const file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
  fs.readFile(file,(e,b)=>{if(e)return res.writeHead(404).end();res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/plain');res.end(b);});
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
  let model=structuredClone(baseline),fail=false,hold=null,release=null;
  await page.route('**/api/**',async route=>{
   const req=route.request(),isRead=req.method()==='GET',captured=structuredClone(model);
   if(isRead&&hold){const wait=hold;hold=null;await wait;}
   if(isRead)return route.fulfill({json:captured});
   writes.push({path:new URL(req.url()).pathname,body:req.postDataJSON()});
   if(fail)return route.fulfill({status:409,json:{title:'synthetic-secret-reflected failure'}});
   if(req.url().endsWith('/publish')){model.groups[0].revision++;model.groups[0].fields.find(f=>f.key==='maxOutputTokens').value=req.postDataJSON().values.maxOutputTokens;}
   return route.fulfill({json:{revision:model.groups[0].revision,state:'Published'}});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/test');
  const panel=page.locator('#system-config'),token=panel.getByLabel('Token tối đa',{exact:true}),secret=panel.locator('input[type=password]');
  await secret.waitFor();assert.equal(writes.length,0);assert.equal(await panel.locator('details').count(),0);
  await panel.getByLabel('Thay khóa',{exact:true}).check();await secret.fill('synthetic-secret-reflected');
  await panel.getByRole('tab',{name:'Ngân sách',exact:true}).click();await token.fill('1800');await panel.getByRole('tab',{name:'Phân loại',exact:true}).click();await panel.getByLabel('Ngưỡng tin cậy',{exact:true}).fill('0.75');
  const publish=panel.getByRole('button',{name:'Xuất bản',exact:true});await publish.click();
  const dialog=panel.getByRole('dialog');await dialog.waitFor();assert.doesNotMatch(await dialog.innerText(),/synthetic-secret-reflected/);
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  await publish.click();fail=true;await dialog.getByRole('button',{name:'Xác nhận xuất bản',exact:true}).click();
  await panel.getByRole('alert').first().waitFor();await panel.getByRole('tab',{name:'Ngân sách',exact:true}).click();assert.equal(await token.inputValue(),'1800');await panel.getByRole('tab',{name:'Phân tích',exact:true}).click();assert.equal(await secret.inputValue(),'synthetic-secret-reflected');
  assert.doesNotMatch(await panel.innerText(),/synthetic-secret-reflected/);
  fail=false;await publish.click();await dialog.getByRole('button',{name:'Xác nhận xuất bản',exact:true}).click();
  await panel.getByText('Đã xuất bản. Áp dụng cho tác vụ mới.',{exact:true}).waitFor();
  assert.equal(await secret.inputValue(),'');assert.equal(writes.at(-1).path,'/api/admin/intelligence-config/publish');
  assert.equal(writes.at(-1).body.expectedRevision,4);assert.equal(writes.at(-1).body.values.jevMinConfidence,0.75);
  await panel.getByRole('tab',{name:'Lịch sử',exact:true}).click();await panel.getByRole('button',{name:/Hoàn tác/}).click();
  await dialog.getByRole('button',{name:'Xác nhận hoàn tác',exact:true}).click();
  await panel.getByText('Đã xuất bản phiên bản hoàn tác.',{exact:true}).waitFor();assert.equal(writes.at(-1).body.targetRevision,4);
  await panel.getByRole('tab',{name:'Phân tích',exact:true}).click();
  await page.locator('#bt-tab-providers').focus();await page.keyboard.press('ArrowDown');assert.equal(await page.locator('#bt-tab-graph').getAttribute('aria-selected'),'true');
  await page.locator('#bt-tab-providers').click();await secret.waitFor();
  // A completion from the former route must not replace newer settings.
  hold=new Promise(r=>release=r);await panel.getByRole('button',{name:/Làm mới/}).click();
  await page.evaluate(()=>{document.body.dataset.workspaceRoute='brands';window.dispatchEvent(new Event('brandtracker:page'));});await panel.waitFor({state:'detached'});
  model.groups[0].fields.find(f=>f.key==='maxOutputTokens').value=2200;
  await page.evaluate(()=>{document.body.dataset.workspaceRoute='admin/system-config';window.dispatchEvent(new Event('brandtracker:page'));});
  await secret.waitFor();await panel.getByRole('tab',{name:'Ngân sách',exact:true}).click();await token.waitFor();assert.equal(await token.inputValue(),'2200');release();await page.waitForTimeout(80);assert.equal(await token.inputValue(),'2200');
  // Changing actor removes the prior form and password buffer while the new response is pending.
  await panel.getByRole('tab',{name:'Phân tích',exact:true}).click();await panel.getByLabel('Thay khóa',{exact:true}).check();await secret.fill('actor-one-secret');
  hold=new Promise(r=>release=r);await page.evaluate(()=>{window.businessSession={user:{id:'admin-2',role:'Admin'}};window.dispatchEvent(new Event('brandtracker:page'));});
  await page.waitForTimeout(50);assert.equal(await secret.count(),0);release();await secret.waitFor();assert.equal(await secret.inputValue(),'');
  fs.mkdirSync(out,{recursive:true});
  for(const theme of ['light','dark'])for(const width of [1440,768,390]){
   await page.setViewportSize({width,height:1000});await page.evaluate(t=>{document.documentElement.dataset.theme=t;document.querySelector('.bt-admin-shell').dataset.theme=t;},theme);await page.waitForTimeout(50);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,theme+'/'+width);
   const colors=await panel.locator('[data-badge-size]').first().evaluate(n=>({text:getComputedStyle(n).color,bg:getComputedStyle(n).backgroundColor}));
   const lum=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(v=>+v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
   assert.ok((Math.max(lum(colors.text),lum(colors.bg))+.05)/(Math.min(lum(colors.text),lum(colors.bg))+.05)>=4.5,theme+' badge contrast');
   if(width===390)assert.ok((await publish.boundingBox()).height>=44);
   await page.screenshot({path:path.join(out,theme+'-'+width+'.png'),fullPage:true});
  }
  await page.evaluate(()=>{window.businessSession={user:{id:'member',role:'Member'}};window.dispatchEvent(new Event('brandtracker:page'));});await panel.waitFor({state:'detached'});
  assert.deepEqual(errors,[]);console.log('PASS configuration center: secret masking, reviewed publish, conflict retention, rollback, keyboard tabs, actor/route fencing and six theme/size checks');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
