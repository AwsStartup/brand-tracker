const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../public'),out=path.resolve(__dirname,'../../artifacts/ui-check/recovery-operations');
const counts={total:11,queued:1,running:1,deferred:1,due:1,expiredLease:1,unconfirmed:1,partial:1,failed:1,complete:1,cancelled:1,other:1};
const baseline={asOfUtc:'2026-11-09T10:00:00Z',policyRevision:4,policy:{maxAutomaticAttempts:0,windowMinutes:30,maintenanceBatchSize:2},totals:counts,sources:[{source:'hackernews',counts},{source:'<img src=x onerror=alert(1)>',counts:{total:0,queued:0}}]};
(async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/test')return res.end(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/admin/admin.css"><style>body{margin:0}.bt-admin-shell{display:block;padding:16px;min-width:0}#system-config{margin-top:20px}button:focus-visible{outline:2px solid blue}</style></head><body data-workspace-route="admin/system-config"><main class="bt-admin-shell" data-theme="light"><section data-page="admin"><div id="system-config"><button role="tab" id="recovery-tab">Khôi phục thu thập</button></div></section></main><script>window.businessSession={user:{id:'admin-1',role:'Admin'}};window.api=async p=>{const r=await fetch(p);const v=await r.json();if(!r.ok)throw Error(v.title||'Chưa tải được');return v;};document.getElementById('recovery-tab').onclick=()=>document.getElementById('recovery-tab').setAttribute('aria-selected','true');</script><script src="/admin/admin.js"></script><script src="/recovery-operations-controller.js"></script></body></html>`);
  const file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
  fs.readFile(file,(e,b)=>{if(e)return res.writeHead(404).end();res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/plain');res.end(b);});
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
  let value=structuredClone(baseline),fail=false,hold=null,release=null;
  await page.route('**/api/**',async route=>{requests.push(route.request());assert.equal(route.request().method(),'GET');assert.equal(new URL(route.request().url()).pathname,'/api/admin/collection/recovery');
   const json=structuredClone(value),failed=fail;if(hold){const waiting=hold;hold=null;await waiting;}
   await route.fulfill({status:failed?503:200,json:failed?{title:'Chưa đọc được số liệu SQL. Hãy thử lại.'}:json});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/test');const panel=page.locator('#recovery-operations');
  await panel.getByRole('heading',{name:'Tình trạng khôi phục thu thập',exact:true}).waitFor();
  const refresh=panel.getByRole('button',{name:'Làm mới số liệu',exact:true}),configure=panel.getByRole('button',{name:'Xem cấu hình khôi phục',exact:true});
  await panel.getByText('Tắt tự tiếp tục cho phiên mới',{exact:false}).first().waitFor();
  assert.match(await panel.innerText(),/giữ|đã chốt/);assert.match(await panel.innerText(),/09\/11\/2026/);assert.match(await panel.innerText(),/17:00/);
  assert.equal(await panel.locator('img').count(),0);assert.match(await panel.innerText(),/<img src=x/);assert.match(await panel.innerText(),/Chưa ghi nhận/);
  assert.equal(requests.length,1);await page.waitForTimeout(120);assert.equal(requests.length,1,'no background polling');
  value={...baseline,totals:{running:0},sources:[]};await refresh.click();await page.waitForTimeout(80);assert.equal(await panel.getByText('Không có phiên nào được ghi nhận',{exact:false}).count(),0,'missing total cannot be inferred as zero');
  value={...baseline,sources:[{source:'__proto__',counts}]};await refresh.click();await panel.getByText('__proto__',{exact:true}).waitFor();assert.deepEqual(errors,[]);
  value=structuredClone(baseline);await refresh.click();await panel.getByText(/17:00/).first().waitFor();
  await configure.click();assert.equal(await page.locator('#recovery-tab').getAttribute('aria-selected'),'true');assert.equal(requests.length,4);
  // A rejected refresh preserves the successful snapshot and provides retry.
  fail=true;await refresh.click();await panel.getByRole('alert').waitFor();assert.match(await panel.innerText(),/Chưa đọc được số liệu SQL/);assert.match(await panel.innerText(),/17:00/);assert.equal(await refresh.isEnabled(),true);
  fail=false;value={...baseline,asOfUtc:'2026-11-09T11:00:00Z'};await refresh.click();await panel.getByRole('alert').waitFor({state:'hidden'});await panel.getByText(/18:00/).first().waitFor();
  // Leaving the page invalidates even a response that completes after returning.
  hold=new Promise(r=>release=r);await refresh.click();await refresh.waitFor({state:'visible'});assert.equal(await refresh.isDisabled(),true);
  await page.evaluate(()=>{document.body.dataset.workspaceRoute='brands';window.dispatchEvent(new Event('brandtracker:page'));});
  value={...baseline,asOfUtc:'2026-11-09T12:00:00Z'};
  await page.evaluate(()=>{document.body.dataset.workspaceRoute='admin/system-config';window.dispatchEvent(new Event('brandtracker:page'));});
  await panel.getByText(/19:00/).first().waitFor();release();await page.waitForTimeout(100);
  assert.match(await panel.innerText(),/19:00/);assert.doesNotMatch(await panel.innerText(),/18:00/,'late prior-route response cannot overwrite the new snapshot');
  // A refresh finishing must not steal focus after the user moves to another action.
  hold=new Promise(r=>release=r);await refresh.focus();await page.keyboard.press('Enter');await configure.focus();release();await page.waitForTimeout(100);
  assert.equal(await configure.evaluate(e=>e===document.activeElement),true,'refresh must preserve a deliberate focus move');
  // Admin account switch drops the previous actor's data before the next request resolves.
  hold=new Promise(r=>release=r);await page.evaluate(()=>{window.businessSession={user:{id:'admin-2',role:'Admin'}};window.dispatchEvent(new Event('brandtracker:page'));});
  await page.waitForTimeout(50);assert.doesNotMatch(await panel.innerText(),/19:00/);release();await panel.getByText(/19:00/).first().waitFor();
  // Actual zero is preserved; missing and invalid counters stay unknown.
  value={...baseline,asOfUtc:'invalid',totals:{total:0,running:0,deferred:-1,due:1.5,expiredLease:null},sources:[]};await refresh.click();await panel.getByText('Không có phiên nào được ghi nhận',{exact:false}).first().waitFor();assert.match(await panel.innerText(),/Chưa ghi nhận/);
  fs.mkdirSync(out,{recursive:true});
  for(const theme of ['light','dark'])for(const width of [1440,768,390]){
   await page.setViewportSize({width,height:1000});await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;document.querySelector('.bt-admin-shell').dataset.theme=theme;},theme);
   await page.waitForTimeout(50);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,theme+'/'+width);
   const colors=await panel.evaluate(n=>{const badge=n.querySelector('[data-badge-size]'),s=getComputedStyle(badge);return {panel:getComputedStyle(n.querySelector(".bt-recovery-operations")).backgroundColor,text:s.color,bg:s.backgroundColor};});
   const luminance=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(v=>+v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
   const x=luminance(colors.text),y=luminance(colors.bg);assert.ok((Math.max(x,y)+.05)/(Math.min(x,y)+.05)>=4.5,theme+' badge contrast');
   assert.equal(colors.panel,theme==='light'?'rgb(255, 255, 255)':'rgb(19, 23, 34)',theme+' must apply to the panel');
   if(width===390){assert.ok((await refresh.boundingBox()).height>=44);assert.ok((await configure.boundingBox()).height>=44);}
   await page.screenshot({path:path.join(out,theme+'-'+width+'.png'),fullPage:true});
  }
  value=structuredClone(baseline);await refresh.click();await panel.getByText(/17:00/).first().waitFor();await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:path.join(out,'populated-desktop.png'),fullPage:true});
  await refresh.focus();assert.equal(await refresh.evaluate(e=>e===document.activeElement),true);await page.keyboard.press('Enter');await page.waitForFunction(()=>!document.querySelector('#recovery-operations button')?.disabled);
  await page.evaluate(()=>{window.businessSession={user:{id:'member',role:'Member'}};window.dispatchEvent(new Event('brandtracker:page'));});await panel.waitFor({state:'detached'});const previous=requests.length;await page.waitForTimeout(120);assert.equal(requests.length,previous);
  assert.deepEqual(errors,[]);console.log('Recovery operations: safe values, refresh/retry, actor/route fencing, read-only, config handoff and6responsive theme checks passed.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
