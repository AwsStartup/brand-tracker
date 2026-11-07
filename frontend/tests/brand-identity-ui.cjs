// Real SQL/browser identity workflow. Only the named disposable API from crm-browser.py is allowed.
const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const out=path.resolve(__dirname,'../../artifacts/ui-check/brand-identity');
const baseURL=process.env.BRANDTRACKER_CRM_TEST_URL;
assert.equal(process.env.BRANDTRACKER_CRM_TEST_DISPOSABLE,'1');
assert.equal(new URL(baseURL).port,'5189');assert.ok(['127.0.0.1','localhost'].includes(new URL(baseURL).hostname));
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};

async function audit(page){return page.locator('#brand-identity-dialog').evaluate(root=>{
 const rgb=s=>(s.match(/[\d.]+/g)||[]).map(Number);
 const lum=c=>c.slice(0,3).map(v=>v/255<=.04045?v/255/12.92:((v/255+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 const samples=[],failures=[],targets=[];
 for(const e of root.querySelectorAll('*')){
  const style=getComputedStyle(e),box=e.getBoundingClientRect();
  if(!box.width||!box.height||style.visibility!=='visible'||e.closest('[hidden]'))continue;
  if(e.matches('button,select,input[type=text],input[type=url],input[type=number],textarea')&&!e.disabled)targets.push({tag:e.tagName,id:e.id,height:box.height});
  if(e.closest('button:disabled')||e.tagName==='OPTION'||e.closest('svg')||e.matches('input,textarea'))continue;
  if(![...e.childNodes].some(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim()))continue;
  const chain=[];for(let p=e;p;p=p.parentElement)chain.unshift(p);
  const bg=chain.reduce((base,p)=>{const c=rgb(getComputedStyle(p).backgroundColor),a=c[3]??1;return base.map((v,i)=>v*(1-a)+c[i]*a);},[255,255,255]);
  const color=rgb(style.color),fg=bg.map((v,i)=>v*(1-(color[3]??1))+color[i]*(color[3]??1)),l=[lum(fg),lum(bg)].sort((a,b)=>a-b);
  const large=parseFloat(style.fontSize)>=24||(parseFloat(style.fontSize)>=18.66&&+style.fontWeight>=700);
  const s={text:e.textContent.trim().slice(0,85),ratio:+((l[1]+.05)/(l[0]+.05)).toFixed(2),minimum:large?3:4.5};samples.push(s);if(s.ratio+.005<s.minimum)failures.push(s);
 }
 return {width:innerWidth,theme:document.documentElement.dataset.theme,samples,failures,targets};
});}

(async()=>{
 await fs.mkdir(out,{recursive:true});const browser=await chromium.launch({headless:true});let page;
 const checks=[],errors=[],writes=[],sizes=[],audits=[],dialogs=[];let releaseSave=null,releaseRead=null,releasePreview=null,releaseExpired=null;
 try{
  const context=await browser.newContext({baseURL,viewport:{width:1440,height:1000},reducedMotion:'reduce'});
  async function csrf(ctx=context){const r=await ctx.request.get('/api/account/csrf');assert.equal(r.status(),200);return (await r.json()).token;}
  async function register(ctx){const r=await ctx.request.post('/api/account/register',{headers:{'X-CSRF-Token':await csrf(ctx)},data:{email:crypto.randomUUID()+'@example.test',name:'Identity QA · mô phỏng',password:'fixture-identity-password-123'}});assert.equal(r.status(),200);}
  async function put(url,data,ctx=context){const r=await ctx.request.put(url,{headers:{'X-CSRF-Token':await csrf(ctx)},data});assert.equal(r.status(),200,await r.text());return r.json();}
  async function get(url,ctx=context){const r=await ctx.request.get(url);assert.equal(r.status(),200);return r.json();}
  await register(context);const other=await browser.newContext({baseURL});await register(other);
  const brands=[{id:crypto.randomUUID(),name:'AWS',template:'aws',approve:['AWS']},{id:crypto.randomUUID(),name:'FPT Software',template:'fpt-software',approve:['FSoft']},{id:crypto.randomUUID(),name:'FPT University',template:'fpt-university',approve:['Đại học FPT','FPTU']}];
  for(const b of brands)await put('/api/crm/brands/'+b.id,{name:b.name,description:'[MÔ PHỎNG] Hồ sơ kiểm thử nhận diện trong database tạm.',kind:'Business',revision:0});
  page=await context.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',async d=>{dialogs.push({type:d.type(),message:d.message()});await d.accept();});
  page.on('request',r=>{if(r.url().includes('/api/')&&r.method()!=='GET')writes.push({path:new URL(r.url()).pathname,method:r.method()});});
  await page.goto('/#brands');await page.getByRole('button',{name:'Nhận diện thương hiệu: AWS',exact:true}).waitFor();
  const dialog=page.locator('#brand-identity-dialog'),aws=brands[0],root='/api/crm/brands/'+aws.id+'/identity';
  async function open(b){await page.getByRole('button',{name:'Nhận diện thương hiệu: '+b.name,exact:true}).click();await page.locator('#bi-canonical-name').waitFor();}
  async function close(){await page.locator('#bi-dialog-close-btn').click();await dialog.waitFor({state:'hidden'});}
  async function approveAlias(value){const index=await page.locator('#bi-alias-tbody tr').evaluateAll((rows,value)=>rows.findIndex(row=>row.querySelector('input[type=text]')?.value===value),value);assert.ok(index>=0,value);await page.locator('#bi-alias-tbody tr').nth(index).locator('select').nth(1).selectOption('Approved');}
  async function tab(name){await page.locator('#bi-tab-btn-'+name).click();}
  async function sample(text,status){await tab('preview');await page.locator('#bi-prev-text').fill(text);await page.locator('#bi-prev-url').fill('');await page.locator('#bi-execute-preview-btn').click();await page.locator('.bi-preview-result').waitFor();assert.match(await page.locator('.bi-preview-result').innerText(),status);}
  await open(aws);assert.equal((await get(root)).revision,0);
  assert.equal(await page.locator('#bi-canonical-name').evaluate(e=>e.labels.length),1,'Canonical name has a real associated label');
  assert.equal(await page.locator('#workspace-primary-nav a').count(),5);
  await page.locator('#bi-seed-template-select option[value=aws]').waitFor({state:'attached'});
  await page.locator('#bi-seed-template-select').selectOption('aws');await page.locator('#bi-apply-template-btn').click();
  assert.equal(await page.locator('#bi-canonical-name').inputValue(),'Amazon Web Services','Template applies its canonical identity to the draft');
  assert.equal((await get(root)).revision,0,'Applying seed only changes a draft');assert.equal(await page.locator('#bi-review-status').inputValue(),'Draft');
  await approveAlias('AWS');await page.locator('#bi-review-status').selectOption('Approved');
  let loseAck=true;await page.route('**/api/crm/brands/'+aws.id+'/identity',async route=>{
   if(route.request().method()!=='PUT'||!loseAck)return route.continue();loseAck=false;
   const res=await route.fetch();assert.equal(res.status(),200);await route.fulfill({status:503,json:{title:'[MÔ PHỎNG] Mất phản hồi sau khi SQL đã lưu.'}});
  });
  await page.locator('#bi-save-btn').click();await page.locator('#bi-profile-notice').filter({hasText:'[MÔ PHỎNG] Mất phản hồi sau khi SQL đã lưu.'}).waitFor();
  assert.equal((await get(root)).revision,1);await page.locator('#bi-save-btn').click();await page.locator('#bi-profile-notice').filter({hasText:/Lưu.*thành công|Đã lưu.*thành công/i}).waitFor();
  assert.equal((await get(root+'/history')).length,1,'Retry after lost acknowledgement appends one SQL version');
  assert.equal((await get(root)).definition.aliases.find(a=>a.value==='S3').status,'Candidate','Saving does not auto-approve aliases');
  await page.locator('#bi-context-terms').fill('cloud\nEC2\nRDS');
  assert.equal(await page.locator('#bi-save-btn').isEnabled(),true,'Save is usable for edits after a successful acknowledgement');
  await page.unroute('**/api/crm/brands/'+aws.id+'/identity');await close();
  assert.equal(await page.getByRole('button',{name:'Nhận diện thương hiệu: AWS',exact:true}).evaluate(e=>e===document.activeElement),true,'Dialog restores focus');
  checks.push('Owned profile, linked labels, seed draft, explicit review and idempotent SQL save after lost response');

  for(const b of brands.slice(1)){
   await open(b);await page.locator('#bi-seed-template-select option[value="'+b.template+'"]').waitFor({state:'attached'});await page.locator('#bi-seed-template-select').selectOption(b.template);
   assert.equal(await page.locator('#bi-seed-template-select').inputValue(),b.template);
   await page.locator('#bi-apply-template-btn').click();
   assert.equal(await page.locator('#bi-canonical-name').inputValue(),b.name,'The chosen brand template is applied');
   for(const alias of b.approve)await approveAlias(alias);
   await page.locator('#bi-review-status').selectOption('Approved');await page.locator('#bi-save-btn').click();await page.locator('#bi-profile-notice').filter({hasText:/Lưu.*thành công|Đã lưu.*thành công/i}).waitFor();
   assert.equal((await get('/api/crm/brands/'+b.id+'/identity')).revision,1);await close();
  }
  checks.push('All three real-brand identity templates persist through the UI in a disposable database');
  await open(aws);assert.equal(await page.locator('#bi-canonical-name').inputValue(),'Amazon Web Services');
  await page.locator('#bi-tab-btn-profile').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.locator('#bi-tab-btn-preview').getAttribute('aria-selected'),'true');
  await sample('Mẫu tự soạn: AWS.',/Mơ hồ|Chưa rõ|Cần thêm ngữ cảnh/);
  await sample('Mẫu tự soạn: AWS cloud.',/Liên quan/);
  await sample('Mẫu tự soạn: https://aws.amazon.com.example.test',/Không liên quan/);
  await sample('<img src=x onerror=window.__identityXss=1> AWS cloud — mẫu tự soạn.',/Liên quan/);
  assert.equal(await dialog.locator('img').count(),0);assert.equal(await page.evaluate(()=>window.__identityXss),undefined);
  await tab('queries');await page.locator('#bi-execute-queries-btn').click();await page.locator('.bi-query-card').first().waitFor();
  assert.match(await page.locator('.bi-query-list').innerText(),/AWS cloud/);assert.match(await page.locator('#bi-tab-panel-queries').innerText(),/xem trước|chưa.*thu thập/i);
  assert.equal((await get(root+'/history')).length,1,'Preview/query did not write audit or usage');
  checks.push('Explainable identity statuses, safe rendering, native keyboard tabs and non-executable neutral query preview');

  await tab('preview');await page.locator('#bi-prev-text').fill('AWS cloud · mẫu response cũ');
  const pendingPreview=deferred(),previewReady=deferred();releasePreview=pendingPreview.resolve;
  await page.route('**/api/crm/brands/'+aws.id+'/identity/preview',async route=>{const response=await route.fetch();previewReady.resolve();await pendingPreview.promise;await route.fulfill({response});});
  await page.locator('#bi-execute-preview-btn').click();await previewReady.promise;
  await tab('profile');await page.locator('#bi-context-terms').fill('cloud\nEC2');await tab('preview');releasePreview();releasePreview=null;
  await page.locator('#bi-execute-preview-btn').waitFor();await page.waitForTimeout(150);
  assert.equal(await page.locator('.bi-preview-result').count(),0,'Response from old draft is discarded');assert.equal(await page.locator('#bi-execute-preview-btn').isEnabled(),true);
  await page.unroute('**/api/crm/brands/'+aws.id+'/identity/preview');
  // Changing the sample itself while its response is pending must leave the input usable.
  const sampleReady=deferred(),sampleWait=deferred();releasePreview=sampleWait.resolve;
  await page.route('**/api/crm/brands/'+aws.id+'/identity/preview',async route=>{const response=await route.fetch();sampleReady.resolve();await sampleWait.promise;await route.fulfill({response});});
  await page.locator('#bi-execute-preview-btn').click();await sampleReady.promise;
  await page.locator('#bi-prev-text').fill('Mẫu mới chưa kiểm tra: AWS');
  assert.equal(await page.locator('#bi-execute-preview-btn').isEnabled(),true);
  assert.equal(await page.locator('#bi-prev-text').evaluate(e=>e===document.activeElement),true,'Editing preserves the active sample field');
  releasePreview();releasePreview=null;await page.waitForTimeout(150);assert.equal(await page.locator('.bi-preview-result').count(),0);
  await page.unroute('**/api/crm/brands/'+aws.id+'/identity/preview');
  await tab('queries');const queryReady=deferred(),queryWait=deferred();releasePreview=queryWait.resolve;
  await page.route('**/api/crm/brands/'+aws.id+'/identity/queries',async route=>{const response=await route.fetch();queryReady.resolve();await queryWait.promise;await route.fulfill({response});});
  await page.locator('#bi-execute-queries-btn').click();await queryReady.promise;
  await page.locator('#bi-query-budget').fill('3');await page.locator('#bi-query-budget').press('Tab');
  assert.equal(await page.locator('#bi-execute-queries-btn').isEnabled(),true);
  releasePreview();releasePreview=null;await page.waitForTimeout(150);assert.equal(await page.locator('.bi-query-card').count(),0);
  await page.unroute('**/api/crm/brands/'+aws.id+'/identity/queries');
  await tab('profile');const localDraft=await page.locator('#bi-context-terms').inputValue();
  const server=await get(root),evil='<img src=x onerror=window.__identityXss=1>';
  await put(root,{definition:{...server.definition,contextTerms:['RDS'],aliases:[...server.definition.aliases,{value:evil,kind:'Alias',status:'Candidate',requiresContext:false}]},revision:server.revision});
  await page.locator('#bi-save-btn').click();await page.locator('#bi-profile-conflict-box').waitFor();
  const comparison=page.locator('#bi-profile-conflict-box .bi-definition-comparison');assert.equal(await comparison.count(),2);
  assert.match(await comparison.nth(0).innerText(),/RDS/);assert.match(await comparison.nth(1).innerText(),/EC2/);
  assert.ok((await comparison.nth(0).innerText()).includes(evil));assert.equal(await dialog.locator('img').count(),0);
  assert.equal(await page.locator('#bi-context-terms').inputValue(),localDraft,'409 keeps the whole draft');assert.equal((await get(root)).revision,2);
  await close();await open(aws);assert.equal(await page.locator('#bi-context-terms').inputValue(),'RDS');
  assert.equal(await dialog.locator('img').count(),0,'Stored hostile text remains plain input data');
  const tooMany=Array.from({length:31},(_,i)=>'context '+i).join('\n');await page.locator('#bi-context-terms').fill(tooMany);
  const before=writes.length;await page.locator('#bi-save-btn').click();await page.waitForTimeout(100);assert.equal(writes.length,before,'Oversized lists are blocked, never sliced and saved');
  assert.equal(await page.locator('#bi-context-terms').inputValue(),tooMany);
  await tab('preview');await page.locator('#bi-prev-text').fill('AWS cloud');await page.locator('#bi-execute-preview-btn').click();await page.waitForTimeout(100);assert.equal(writes.length,before,'Preview cannot bypass draft validation');
  await tab('profile');assert.equal(await page.locator('#bi-context-terms').inputValue(),tooMany);await page.locator('#bi-context-terms').fill('cloud\nEC2');
  checks.push('Old-draft responses discarded, 409 draft recovery and oversized input preserved without silent truncation');

  for(const width of [1440,768,390])for(const theme of ['light','dark'])for(const name of ['profile','preview','queries','history']){
   await page.setViewportSize({width,height:1000});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);await tab(name);
   if(name==='queries'&&!(await page.locator('.bi-query-card').count())){await page.locator('#bi-execute-queries-btn').click();await page.locator('.bi-query-card').first().waitFor();}
   if(name==='preview'&&!(await page.locator('.bi-preview-result').count())){await page.locator('#bi-execute-preview-btn').click();await page.locator('.bi-preview-result').waitFor();}
   if(name==='history')await page.locator('.bi-history-table').waitFor();
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const box=await dialog.boundingBox(),overflow=await dialog.evaluate(e=>e.scrollWidth>e.clientWidth+1);
   assert.ok(box.x>=-1&&box.x+box.width<=width+1,`${name} dialog within viewport`);assert.equal(overflow,false,`${name} dialog overflow`);
   const result=await audit(page);audits.push({...result,tab:name});assert.deepEqual(result.failures,[],`${width} ${theme} ${name} contrast`);
   if(width===390)assert.ok(result.targets.every(t=>t.height>=44),`${name} mobile interactive targets`);
   sizes.push({width,theme,tab:name,overflow});
   if([1440,390].includes(width)&&['profile','queries'].includes(name))await page.screenshot({path:path.join(out,`${name}-${width}-${theme}.png`),fullPage:true});
  }
  checks.push('24 dialog/tab/viewport/theme combinations; measured contrast, mobile targets and no horizontal overflow');
  await page.setViewportSize({width:1440,height:1000});await tab('profile');await close();

  const pendingRead=deferred(),readReady=deferred();releaseRead=pendingRead.resolve;
  await page.route('**/api/crm/brands/'+aws.id+'/identity',async route=>{if(route.request().method()!=='GET')return route.continue();const response=await route.fetch();readReady.resolve();await pendingRead.promise;await route.fulfill({response});});
  await page.getByRole('button',{name:'Nhận diện thương hiệu: AWS',exact:true}).click();await readReady.promise;
  await page.evaluate(b=>window.BrandTrackerIdentity.open(b),brands[1]);await page.locator('#bi-canonical-name').waitFor();
  assert.equal(await page.locator('#bi-canonical-name').inputValue(),'FPT Software');releaseRead();releaseRead=null;await page.waitForTimeout(150);
  assert.equal(await page.locator('#bi-canonical-name').inputValue(),'FPT Software','Late profile cannot replace the new brand');
  await page.unroute('**/api/crm/brands/'+aws.id+'/identity');await close();await open(aws);await page.locator('#bi-context-terms').fill('cloud\nEC2');
  const pendingSave=deferred(),saveReady=deferred();releaseSave=pendingSave.resolve;
  await page.route('**/api/crm/brands/'+aws.id+'/identity',async route=>{if(route.request().method()!=='PUT')return route.continue();const response=await route.fetch();assert.equal(response.status(),200);saveReady.resolve();await pendingSave.promise;await route.fulfill({response});});
  await page.locator('#bi-save-btn').click();await saveReady.promise;
  const originalCookies=await context.cookies();
  await context.clearCookies();await context.addCookies(await other.cookies());await page.evaluate(async()=>{await refreshAccount();showPage('brands');});
  await dialog.waitFor({state:'hidden'});releaseSave();releaseSave=null;await page.waitForTimeout(150);
  assert.equal(await dialog.isVisible(),false);assert.ok(!(await dialog.textContent()).includes('Amazon Web Services'));
  assert.equal((await context.request.get(root)).status(),404,'Switched account cannot read original profile');
  checks.push('Late brand read and post-save response cannot replace or reopen another actor workspace');
  await page.unroute('**/api/crm/brands/'+aws.id+'/identity');
  const ownB={id:crypto.randomUUID(),name:'[MÔ PHỎNG] Hồ sơ riêng tài khoản B'};
  await put('/api/crm/brands/'+ownB.id,{name:ownB.name,kind:'Business',revision:0},context);
  await context.clearCookies();await context.addCookies(originalCookies);await page.evaluate(async()=>{await refreshAccount();showPage('brands');await BrandTrackerCrm.reload();});
  const expiredResponse=deferred(),expiredReady=deferred();releaseExpired=expiredResponse.resolve;
  await page.route('**/api/crm/brands/'+aws.id+'/identity',async route=>{if(route.request().method()!=='GET')return route.continue();await route.fetch();expiredReady.resolve();await expiredResponse.promise;await route.fulfill({status:401,json:{title:'[MÔ PHỎNG] Response của phiên A cũ.'}});});
  await page.getByRole('button',{name:'Nhận diện thương hiệu: AWS',exact:true}).click();await expiredReady.promise;
  await context.clearCookies();await context.addCookies(await other.cookies());await page.evaluate(async()=>{await refreshAccount();showPage('brands');await BrandTrackerCrm.reload();});
  await open(ownB);const alertsBefore=dialogs.filter(d=>d.type==='alert').length;releaseExpired();releaseExpired=null;await page.waitForTimeout(150);
  assert.equal(await dialog.isVisible(),true,'An expired response from A cannot close the new B dialog');
  assert.equal(await page.locator('#bi-canonical-name').inputValue(),ownB.name);
  assert.equal(dialogs.filter(d=>d.type==='alert').length,alertsBefore,'Old session responses do not raise an alert for the new actor');
  await page.unroute('**/api/crm/brands/'+aws.id+'/identity');
  await context.clearCookies();await tab('history');await dialog.waitFor({state:'hidden'});
  assert.ok(!(await dialog.textContent()).includes(ownB.name),'Current 401 clears private dialog data');
  checks.push('A delayed old-session 401 cannot wipe a new actor; current-session 401 clears private state');
  assert.ok(writes.every(w=>w.path.includes('/identity')),'Only identity endpoints mutated during UI workflow');assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'verdict.json'),JSON.stringify({verdict:'PASS',checks,sizes,audits,errors,writes,dialogs},null,2));
  console.log('PASS identity SQL/browser: three templates, lost-ACK idempotency, explicit review, previews, query plan, 409, raw limits, actor/brand/draft races and 24 size/theme/tab combinations');
 }catch(error){if(page)await page.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});const state=page?await page.evaluate(()=>({notice:document.getElementById('bi-profile-notice')?.textContent,canonical:document.getElementById('bi-canonical-name')?.value})).catch(()=>null):null;await fs.writeFile(path.join(out,'verdict.json'),JSON.stringify({verdict:'FAIL',checks,sizes,audits,errors,writes,state,error:error.stack},null,2));throw error;}
 finally{releaseSave?.();releaseRead?.();releasePreview?.();releaseExpired?.();await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
