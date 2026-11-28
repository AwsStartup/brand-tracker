const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../public'),out=path.resolve(__dirname,'../../artifacts/ui-check/quality-comparison');
const weights={specificityWeight:10,experienceWeight:10,reasoningWeight:10,actionabilityWeight:7.5,contextWeight:10,engagementWeight:5,seedBonus:8,duplicatePenalty:65,branchPenalty:12,authorPenalty:8};
const labels=['Mức độ cụ thể','Trải nghiệm cá nhân','Lập luận','Khả năng hành động','Đầy đủ ngữ cảnh','Tương tác trong bài','Điểm cộng liên quan','Giảm lặp nội dung','Đa dạng nhánh','Đa dạng tác giả'];
const model={groups:[{kind:'quality',title:'Trọng số đánh giá bình luận',description:'Quy tắc hỗ trợ chọn bằng chứng, chưa được kiểm định',status:'Available',applyMode:'NextOperation',revision:3,hash:'current',fields:Object.entries(weights).map(([key,value],i)=>({key,label:labels[i],type:'number',value,min:0,max:i===7?100:i===5?10:30,step:0.5})),history:[]}]};
(async()=>{
 const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/test')return res.end(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/admin/workspace.css"><link rel="stylesheet" href="/admin/admin.css"><style>body{margin:0}.bt-admin-shell{display:block;padding:16px;min-width:0}</style></head><body data-workspace-route="admin/system-config"><main class="bt-admin-shell" data-theme="light"><section data-page="admin"></section></main><script>window.businessSession={user:{id:'admin-1',role:'Admin'}};window.api=async(p,method='GET',body)=>{const r=await fetch(p,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const v=await r.json();if(!r.ok)throw Error(v.title||'Chưa tải được');return v;};</script><script src="/admin/admin.js"></script><script src="/system-config-controller.js"></script></body></html>`);
  const file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
  fs.readFile(file,(e,b)=>{if(e)return res.writeHead(404).end();res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/plain');res.end(b);});
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
  let fail=false,hold=null,release=null;
  await page.route('**/api/**',async route=>{
   const req=route.request();if(req.method()==='GET')return route.fulfill({json:model});
   const body=req.postDataJSON();writes.push({path:new URL(req.url()).pathname,body});assert.equal(writes.at(-1).path,'/api/admin/quality-policy/preview');
   if(hold){const wait=hold;hold=null;await wait;}
   if(fail)return route.fulfill({status:409,json:{title:'Chính sách đã thay đổi, hãy tải lại'}});
   return route.fulfill({json:{revision:3,currentHash:'current',candidateHash:'candidate',observed:body.samples.length,selectedBefore:1,selectedAfter:1,entered:1,left:1,status:'heuristic-unvalidated',rows:body.samples.map((s,i)=>({id:s.id,text:s.text,beforePriority:10+i,afterPriority:20+i,beforeRank:i+1,afterRank:i+1,beforeSelected:i===0,afterSelected:i===1,roles:['pain-candidate','agreement-context-required'],contextComplete:i===0}))}});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/test');const panel=page.locator('#system-config'),preview=panel.locator('.bt-quality-comparison');
  await panel.getByLabel('Khả năng hành động',{exact:true}).fill('8.5');
  await panel.getByRole('tab',{name:'So sánh mẫu',exact:true}).click();assert.equal(writes.length,0);assert.equal(await panel.locator('details').count(),0);
  const title=preview.getByLabel('Bối cảnh bài viết',{exact:true}),samples=preview.getByLabel('Bình luận mẫu (mỗi dòng một bình luận)',{exact:true});
  const submit=preview.getByRole('button',{name:'Xem so sánh',exact:true});
  await title.fill('AWS test');await samples.fill('Tôi mất 3 giờ vì lỗi AWS\n<img src=x onerror=alert(1)>');await submit.click();
  await preview.getByRole('table').waitFor();assert.equal(writes.length,1);assert.equal(writes[0].body.values.actionabilityWeight,8.5);assert.equal(writes[0].body.expectedRevision,3);
  assert.ok(writes[0].body.samples.every(s=>s.likes===null&&s.author===null));assert.equal(await preview.locator('img').count(),0);assert.match(await preview.innerText(),/<img src=x/);assert.doesNotMatch(await preview.innerText(),/pain-candidate|agreement-context-required/);
  await preview.getByRole('tab',{name:'Kết quả',exact:true}).focus();await page.keyboard.press('ArrowLeft');assert.equal(await preview.getByRole('tab',{name:'Mẫu thử',exact:true}).getAttribute('aria-selected'),'true');
  await title.fill('AWS changed');assert.equal(await preview.getByRole('tab',{name:'Kết quả',exact:true}).isDisabled(),true);
  fail=true;await submit.click();await preview.getByRole('alert').waitFor();assert.equal(await title.inputValue(),'AWS changed');fail=false;await submit.click();await preview.getByRole('table').waitFor();
  // Policy edits invalidate a completed result and retain the supplied sample text across parent tabs.
  await panel.getByRole('tab',{name:'Chấm điểm',exact:true}).click();await panel.getByLabel('Mức độ cụ thể',{exact:true}).fill('12.5');
  await panel.getByRole('tab',{name:'So sánh mẫu',exact:true}).click();assert.equal(await samples.inputValue(),'Tôi mất 3 giờ vì lỗi AWS\n<img src=x onerror=alert(1)>');assert.equal(await preview.getByRole('tab',{name:'Kết quả',exact:true}).isDisabled(),true);
  hold=new Promise(r=>release=r);await submit.click();await page.waitForFunction(()=>document.querySelector('.bt-quality-comparison [role=status]')?.textContent);
  await panel.getByRole('tab',{name:'Chấm điểm',exact:true}).click();await panel.getByLabel('Mức độ cụ thể',{exact:true}).fill('13');
  release();await panel.getByRole('tab',{name:'So sánh mẫu',exact:true}).click();await page.waitForTimeout(80);assert.equal(await preview.getByRole('tab',{name:'Kết quả',exact:true}).isDisabled(),true);
  // A route exit disposes the sample buffer before its request finishes.
  hold=new Promise(r=>release=r);await submit.click();await page.waitForTimeout(30);
  await page.evaluate(()=>{document.body.dataset.workspaceRoute='brands';window.dispatchEvent(new Event('brandtracker:page'));});await panel.waitFor({state:'detached'});release();
  await page.evaluate(()=>{document.body.dataset.workspaceRoute='admin/system-config';window.dispatchEvent(new Event('brandtracker:page'));});await panel.getByRole('tab',{name:'So sánh mẫu',exact:true}).click();assert.equal(await samples.inputValue(),'');
  await preview.getByRole('button',{name:'Nạp mẫu minh họa',exact:true}).click();assert.match(await title.inputValue(),/Mẫu minh họa/);await submit.click();await preview.getByRole('table').waitFor();
  fs.mkdirSync(out,{recursive:true});
  for(const theme of ['light','dark'])for(const width of [1440,768,390]){
   await page.setViewportSize({width,height:1000});await page.evaluate(t=>{document.documentElement.dataset.theme=t;document.querySelector('.bt-admin-shell').dataset.theme=t;},theme);await page.waitForTimeout(40);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,theme+'/'+width);
   const colors=await preview.evaluate(n=>({text:getComputedStyle(n.querySelector('.bt-qc-context-missing')).color,bg:getComputedStyle(n.closest('.bt-panel')).backgroundColor}));
   const lum=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(v=>+v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
   assert.ok((Math.max(lum(colors.text),lum(colors.bg))+.05)/(Math.min(lum(colors.text),lum(colors.bg))+.05)>=4.5,theme+' context flag contrast');
   if(width===390)assert.ok((await preview.getByRole('tab',{name:'Mẫu thử',exact:true}).boundingBox()).height>=44);
   await page.screenshot({path:path.join(out,theme+'-'+width+'.png'),fullPage:true});
  }
  await page.evaluate(()=>{window.businessSession={user:{id:'member',role:'Member'}};window.dispatchEvent(new Event('brandtracker:page'));});await panel.waitFor({state:'detached'});
  assert.deepEqual(errors,[]);console.log('PASS quality comparison: half-step weights, explicit CPU preview payload, safe rows, role labels, stale policy/route invalidation, preserved inputs, retry, keyboard and six responsive themes');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
