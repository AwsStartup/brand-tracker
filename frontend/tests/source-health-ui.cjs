const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 let reads=0,fail=false,paused=true;
 const until='2026-11-09T12:34:56Z';
 await page.route('**/api/**',async route=>{const p=new URL(route.request().url()).pathname;let json=[];
 if(p==='/api/account/me'){await new Promise(resolve=>setTimeout(resolve,100));return route.fulfill({status:503,json:{}});}
 if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
 else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
 else if(p==='/api/research/communities')json={items:[]};
 else if(p==='/api/search')json={items:[],total:0};
 else if(p==='/api/admin/collection/health'){reads++;if(fail)return route.fulfill({status:503,json:{title:'Máy chủ chưa sẵn sàng'}});json={serverUtc:'2026-11-08T10:00:00Z',policyRevision:0,rows:[{source:'facebook',state:'CoolingDown',notBeforeUtc:until,reason:'RateLimited',lastOutcome:'RateLimited',lastObservedUtc:'2026-11-08T10:00:00Z',observedOperations:5,rateLimitedOperations:1,deniedOperations:0,challengeOperations:0},{source:'<img src=x>',state:'Unobserved',observedOperations:0,rateLimitedOperations:0,deniedOperations:0,challengeOperations:0}]};}
 else if(p==='/api/research/live/capabilities')json={enabled:true,platforms:['facebook','tiktok','youtube'].map(id=>({id,enabled:true,sorts:['relevance'],timeRanges:['all'],setup:'AnonymousUnverified',gate:{state:paused?'CoolingDown':'Ready',notBeforeUtc:paused?until:null,reason:'RateLimited'}}))};
 return route.fulfill({json});
 });
 await page.goto(process.env.BRANDTRACKER_TEST_BASE||'http://127.0.0.1:5191');
 await page.waitForFunction(()=>window.businessSession?.enabled===false&&document.body.dataset.workspaceRoute);
 await page.evaluate(()=>{window.businessSession={enabled:true,user:{id:'admin-a',role:'Admin'}};showPage('sources');});
 const root=page.locator('.bt-source-health');await root.waitFor();await page.getByText('Nguồn đang tạm nghỉ',{exact:true}).count();
 await page.waitForFunction(()=>document.querySelector('.bt-source-health__summary-value')?.textContent==='5');
 assert.equal(await root.locator('img').count(),0);assert.match(await root.innerText(),/<img src=x>/);assert.equal(await root.locator('.bt-source-health__summary-value').nth(2).innerText(),'0');
 const refresh=root.getByRole('button',{name:'Làm mới trạng thái',exact:true});const before=reads;await refresh.click();await page.waitForFunction(n=>document.querySelector('.bt-source-health').getAttribute('aria-busy')==='false',before);assert.equal(reads,before+1);assert.equal(await refresh.evaluate(e=>e===document.activeElement),true);
 fail=true;await refresh.click();await root.getByRole('alert').waitFor();assert.match(await root.getByRole('alert').innerText(),/Máy chủ chưa sẵn sàng/);assert.equal(await refresh.isEnabled(),true);
 await page.evaluate(()=>{const v=SourceHealthView.create();window.fixtureHealth=v;document.body.append(v.element);v.update({rows:[{source:'one',observedOperations:1},{source:'two'}]});});
 const extra=page.locator('body>.bt-source-health');assert.equal(await extra.locator('.bt-source-health__summary-value').first().innerText(),'Chưa ghi nhận');await page.evaluate(()=>{fixtureHealth.dispose();fixtureHealth.update({});});assert.equal(await extra.count(),0);
 fs.mkdirSync('artifacts/ui-check/source-health',{recursive:true});await page.screenshot({path:'artifacts/ui-check/source-health/desktop.png'});
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.dataset.theme='dark');await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.ok((await refresh.boundingBox()).height>=44);await page.screenshot({path:'artifacts/ui-check/source-health/mobile-dark.png'});
 await page.evaluate(()=>showPage('collect'));await page.locator('.bt-source-gate-hint:not([hidden])').first().waitFor();assert.match(await page.locator('.bt-source-gate-hint:not([hidden])').first().innerText(),/Có thể thử lại sau/);assert.equal(await page.locator('.live-platforms input[value=facebook]').isEnabled(),true);
 paused=false;await page.getByRole('button',{name:'Cập nhật trạng thái nguồn',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('.bt-source-gate-hint:not([hidden])'));
 await page.evaluate(()=>{window.businessSession={enabled:true,user:{id:'member-b',role:'Member'}};showPage('collect');});assert.equal(await page.locator('.bt-source-health').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS source health: operational counts and unknowns, safe text, refresh focus/errors, mobile/dark/reduced-motion, source cooldown refresh and actor isolation');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
