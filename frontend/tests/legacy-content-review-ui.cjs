const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assets=path.resolve(__dirname,'../public'),workspace='11111111-1111-4111-8111-111111111111';
(async()=>{
 const server=http.createServer(async(req,res)=>{const target=path.resolve(assets,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!target.startsWith(assets+path.sep))return res.writeHead(403).end();try{res.setHeader('Content-Type',({'.js':'application/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.ttf':'font/ttf'})[path.extname(target)]||'application/octet-stream');res.end(await fs.readFile(target));}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true});
 const writes=[],errors=[];let imported=false,lostAck=true;
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;let json=[];
   if(p==='/api/account/me')json={enabled:true,user:{id:'fixture-admin',name:'[MÔ PHỎNG] Reviewer',email:'reviewer@example.test',role:'Admin'}};
   else if(p==='/api/account/csrf')json={token:'synthetic-csrf'};
   else if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
   else if(p==='/api/account/workspaces')json=[{id:workspace,name:'[MÔ PHỎNG] Workspace',role:'Owner'}];
   else if(p==='/api/admin/content-access/legacy-preview')json={workspaceId:workspace,eligibleRoots:imported?0:1,sources:[{source:'youtube',roots:1}],limit:500};
   else if(p==='/api/admin/content-access/legacy-import'){
    const body=req.postDataJSON();writes.push(body);assert.equal(req.headers()['x-csrf-token'],'synthetic-csrf');
    if(lostAck){lostAck=false;return route.fulfill({status:503,json:{title:'Mô phỏng mất phản hồi; thử lại cùng thao tác.'}});}
    imported=true;json={id:body.operationId,workspaceId:workspace,importedRoots:1,replayed:true};
   }else if(p==='/api/search')json={items:imported?[{id:'youtube:v_abcdefghijk',kind:'Post',source:'youtube',title:'[MÔ PHỎNG] Bài được khôi phục',snippet:'Nội dung thử nghiệm',contextAvailable:true,signals:[],retrievedUtc:'2026-11-07T00:00:00Z',commentCount:1}]:[],total:imported?1:0,page:1,pageSize:20};
   else if(p==='/api/billing/plans')json={plans:[],proposals:[],checkoutEnabled:false};
   else if(p==='/api/research/live/capabilities')json={enabled:false,configured:true,browserReady:false,runtimeStatus:'BrowserMissing',platforms:[]};
   else if(p==='/api/research/communities')json={items:[]};
   else if(['/api/admin/users','/api/admin/orders','/api/admin/payments'].includes(p))json={items:[],total:0};
   await route.fulfill({json});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/#conversations');await page.locator('#legacy-content-review').waitFor({state:'visible'});
  const reason=page.locator('#legacy-review-reason'),check=page.locator('#legacy-review-rights'),submit=page.locator('#legacy-review-submit');
  assert.equal(await submit.isDisabled(),true);await reason.fill('Tiếp nhận dữ liệu thử nghiệm có quyền xử lý');await check.check();assert.equal(await submit.isEnabled(),true);
  await page.evaluate(()=>showPage('account'));await page.evaluate(()=>showPage('conversations'));await page.waitForTimeout(150);
  assert.equal(await reason.inputValue(),'Tiếp nhận dữ liệu thử nghiệm có quyền xử lý');assert.equal(await check.isChecked(),true);assert.equal(await submit.isEnabled(),true);
  await submit.click();await page.locator('#legacy-review-status').filter({hasText:'Mô phỏng mất phản hồi'}).waitFor();assert.equal(await submit.isEnabled(),true);
  await submit.click();await page.waitForFunction(()=>document.querySelector('#legacy-review-status')?.textContent.includes('Đã tiếp nhận'));
  assert.equal(writes.length,2);assert.equal(writes[0].operationId,writes[1].operationId);assert.equal(writes[1].rightsConfirmed,true);
  await page.locator('details.conversation-card').waitFor();
  assert.equal(await page.locator('#legacy-content-review h2').textContent(),'Đã khôi phục quyền truy cập dữ liệu cũ');
  const bounds=await page.evaluate(()=>({content:document.querySelector('[data-page="conversations"]').getBoundingClientRect().left,sidebar:document.querySelector('.site-header').getBoundingClientRect().right,overflow:document.documentElement.scrollWidth-innerWidth,scrollX}));
  assert.ok(bounds.content>=bounds.sidebar,JSON.stringify(bounds));assert.ok(bounds.overflow<=1,JSON.stringify(bounds));assert.equal(bounds.scrollX,0);
  await page.locator('[data-native-search]').click();await page.waitForFunction(()=>document.body.dataset.workspaceRoute==='collect');assert.equal(await page.locator('.live-research-options').evaluate(n=>n.open),true);
  await page.evaluate(()=>{window.businessSession={enabled:true,user:{id:'fixture-member',role:'Member'}};showPage('conversations');});assert.equal(await page.locator('#legacy-content-review').count(),0);
  assert.deepEqual(errors,[]);console.log('PASS legacy recovery UI: explicit rights, preserved draft/navigation, lost-ACK same operation, reload list, source CTA, no sidebar overlap and actor cleanup.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
