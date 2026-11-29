const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const analytics=require('./fixtures/admin-analytics.cjs');
const publicRoot=path.resolve(__dirname,'../public'),out=path.resolve(__dirname,'../../artifacts/ui-check/twenty-admin');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2','.ttf':'font/ttf'};

(async()=>{
 const server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(publicRoot,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(publicRoot+path.sep)){res.writeHead(404).end();return;}
  fs.readFile(file,(error,data)=>{if(error){if(!path.extname(name)&&!name.startsWith('/api/')&&!name.startsWith('/health/')){const entry=name==='/admin'||name.startsWith('/admin/')?'admin/index.html':'index.html';fs.readFile(path.join(publicRoot,entry),(e2,html)=>{if(e2){res.writeHead(404).end();return;}res.setHeader('Content-Type','text/html');res.end(html);});return;}res.writeHead(404).end();return;}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(data);});
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1050},reducedMotion:'reduce'}),errors=[],writes=[],requests=[];
  page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(new URL(r.url()).pathname));
  let role='Admin',failOverview=false,failPublish=true,failRevoke=true;
  const users=[{id:'member-1',name:'Khách hàng <img src=x>',email:'member@example.test',role:'Member',disabled:false},{id:'admin',name:'Admin QC',email:'admin@example.test',role:'Admin',disabled:false}];
  const plans=[{id:'plan-1',name:'Gói thử nghiệm',description:'Dùng cho kiểm tra giao diện',priceVnd:149000,durationDays:30,searchLimit:100,published:false}];
  const orders=[{id:'order-1',code:'BT0000000001',planName:'Gói thử nghiệm',amountVnd:149000,state:'Paid',customerName:'Khách hàng QC',customerEmail:'member@example.test',createdUtc:'2026-11-01T00:00:00Z',paidUtc:'2026-11-01T00:00:00Z',startsUtc:'2026-11-01T00:00:00Z',endsUtc:'2026-12-01T00:00:00Z'}];
  for (const [id,code] of [['order-2','PR0000000002'],['order-3','PR0000000003']]) {
   orders.push({...orders[0],id,code,state:'Pending',paidUtc:null,startsUtc:null,endsUtc:null});
  }
  const payments=[{id:101,amountVnd:149000,state:'Review',reason:'UnknownOrder',receiverVerified:true,transferType:'in',receivedUtc:'2026-11-09T00:00:00Z',accountSuffix:'1234',transferContent:'Nội dung chuyển khoản cần xác minh'}];
  const audit=[{id:'audit-1',action:'ConfigPublished',note:'Cấu hình đã cập nhật',actorId:'admin',actorName:'Admin QC',target:'graph',createdUtc:'2026-11-09T00:00:00Z'}];
  const config={groups:[{kind:'graph',title:'Đồ thị',description:'Giới hạn hiển thị Lab',applyMode:'NextOperation',status:'Available',revision:4,hash:'hash-graph',fields:[{key:'maxPrimaryNodes',label:'Số điểm tối đa',type:'number',min:10,max:160,value:80}],history:[]},{kind:'sources',title:'Nguồn truy cập',description:'Cấu hình lúc khởi động',applyMode:'Restart',status:'ReadOnly',revision:0,hash:'',fields:[{key:'enabled',label:'Trạng thái cấu hình nguồn',type:'string',value:'Read-only'}],history:[]}]};
  await page.route('**/api/**',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;let json=[];
   if(req.method()!=='GET')writes.push({path:p,method:req.method(),body:req.postData()?req.postDataJSON():null});
   if(p==='/api/account/me')json={enabled:true,user:{id:'admin',name:'Admin QC',email:'admin@example.test',role},entitlement:{plan:'Free',used:0,limit:5,end:'2026-12-01T00:00:00Z'}};
   else if(p==='/api/account/csrf')json={token:'csrf-test'};
   else if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
   else if(p==='/api/search')json={items:[],total:0};
   else if(p==='/api/research/communities')json={items:[]};
   else if(p==='/api/billing/plans')json={plans:[],proposals:[],freeSearchLimit:5,checkoutEnabled:false};
   else if(p==='/api/billing/subscription')json={current:{plan:'Free',used:0,limit:5,end:'2026-12-01T00:00:00Z'},remaining:5,upcomingCount:0,upcoming:[]};
   else if(p==='/api/admin/overview'){
    if(failOverview)return route.fulfill({status:503,json:{title:'Số liệu tạm thời chưa sẵn sàng'}});
    json={customers:2,activeSubscriptions:0,collectedVnd:149000,pendingOrders:0,collectedThisMonthVnd:149000,paymentsToReview:1,searchesThisMonth:0,crawlBacklog:0,checkoutEnabled:false,paymentConfigured:false,registrationEnabled:true};
   }else if(p==='/api/admin/users'){const q=url.searchParams.get('q')||'';const rows=users.filter(u=>(u.name+' '+u.email).toLowerCase().includes(q.toLowerCase()));json={items:rows,total:rows.length};}
   else if(p.endsWith('/usage'))json={items:[{kind:'Analysis',createdUtc:'2026-11-01T00:00:00Z',planName:'Gói thử nghiệm',refunded:true}],periods:[],total:1,pageSize:10};
   else if(p.endsWith('/grant-plan'))json={planName:'Gói thử nghiệm',startsUtc:'2026-12-01T00:00:00Z'};
   else if(p.startsWith('/api/admin/users/')){const id=p.split('/')[4],u=users.find(x=>x.id===id);assert.ok(u);if(p.endsWith('/reset'))json={token:'synthetic-recovery-code'};else{Object.assign(u,req.postDataJSON());json={id};}}
   else if(p==='/api/admin/plans'){if(req.method()==='POST'){plans.push({id:'plan-2',...req.postDataJSON()});json=plans.at(-1);}else json=plans;}
   else if(p==='/api/admin/orders')json={items:orders,total:orders.length,confirmedGrossVnd:149000};
   else if(p==='/api/admin/orders/order-2/complete'){orders[1].state='Paid';return route.fulfill({status:204});}
   else if(p==='/api/admin/orders/order-3/cancel'){orders[2].state='Cancelled';return route.fulfill({status:204});}
   else if(p.endsWith('/revoke')){if(failRevoke){failRevoke=false;return route.fulfill({status:409,json:{title:'Đơn đã thay đổi, hãy kiểm tra lại'}});}orders[0].state='Revoked';json={id:'order-1'};}
   else if(p==='/api/admin/payments')json={items:payments,total:payments.length};
   else if(p.endsWith('/preview'))json={orderCode:'BT0000000001',planName:'Gói thử nghiệm',amountVnd:149000,searchLimit:100,customer:{name:'Khách hàng QC',email:'member@example.test'},expectedStartsUtc:'2026-11-09T00:00:00Z',expectedEndsUtc:'2026-12-09T00:00:00Z'};
   else if(p.endsWith('/apply')){payments[0].state='Applied';json={id:101};}
   else if(p==='/api/admin/audit')json=audit.filter(entry=>entry.target.includes(url.searchParams.get('q')||''));
   else if(p==='/api/admin/analytics/studio')json=analytics();
   else if(p==='/api/admin/business/health')json={collectedVnd:149000,discountVnd:0,converted:1,registered:2,renewedPeriods:0,renewalEligiblePeriods:0,chargedActions:0,refundedActions:0,cachedAnswers:0,answerRuns:0,costStatus:'Chưa đủ dữ liệu chi phí',readiness:{paymentConfigured:false,checkoutEnabled:false,emailReady:false,publishedPlans:0}};
   else if(p==='/api/admin/business/research-metrics')json={configuredRateEstimateVnd:null,unknownCostRuns:0,sampledRuns:0,inputTokens:0,outputTokens:0,incompleteRuns:0,cacheRuns:0,refundedRuns:0,quality:{ratedAnswers:0,eligibleAnswers:0,usefulAmongRatedPercent:null,usefulAnswers:0,partialAnswers:0,notUsefulAnswers:0,responsePercent:null,excludedRatings:0,reasons:[]},items:[]};
   else if(p==='/api/admin/business/provider-calls')json={total:0,items:[],nextOffset:null,capped:false};
   else if(p==='/api/admin/notifications')json={ready:false,pending:0,uncertain:0,items:[]};
   else if(p==='/api/admin/system-config')json=config;
   else if(p==='/api/admin/system-config/graph/publish'){
    if(failPublish){failPublish=false;return route.fulfill({status:409,json:{title:'Cấu hình đã thay đổi, hãy tải lại'}});}
    config.groups[0].revision++;config.groups[0].fields[0].value=req.postDataJSON().values.maxPrimaryNodes;json={revision:config.groups[0].revision};
   }
   return route.fulfill({json});
  });
  const base='http://127.0.0.1:'+server.address().port;
  await page.goto(base+'/#admin');
  await page.waitForFunction(()=>document.querySelector('[data-page=admin]')?.dataset.adminReady==='true');
  const shell=page.locator('[data-admin-shell]');await shell.waitFor();
  await page.locator('#studio-analytics .analytics-chart svg').first().waitFor();
  assert.equal(await shell.locator('[data-admin-slot]').count(),13);assert.equal(await page.locator('#studio-sidebar').isVisible(),false);
  assert.equal(await page.locator('#business-kpis>*').count(),8);assert.equal(await page.locator('#studio-analytics .analytics-kpi').count(),6);assert.equal(writes.length,0,'mount must not mutate business/config or trigger providers');
  assert.equal(requests.some(p=>p.startsWith('/minia/')||p.includes('minia-admin')||p.includes('/admin/template/')),false);
  const pages=['overview','customers','plans','orders','payments','audit','operations','system-config','collection','measurement','ai-calls','email'];
  for(const id of pages){await page.evaluate(id=>BrandTrackerAdmin.navigate(id),id);await shell.locator('[data-admin-slot="'+id+'"]').waitFor({state:'visible'});assert.equal(await shell.locator('section[data-admin-page]:visible').count(),1,id+' must be a separate page');}
  assert.doesNotMatch(await shell.innerText(),/NaN|undefined|Cannot read properties/);
  for(const id of ['plans','payments','operations','system-config','measurement','ai-calls','email']){await page.evaluate(id=>BrandTrackerAdmin.navigate(id),id);await page.waitForTimeout(50);fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,id+'-desktop.png')});}
  await page.evaluate(()=>BrandTrackerAdmin.navigate('customers'));await page.locator('#admin-users table').waitFor();
  assert.equal(await page.locator('#admin-users img').count(),0);assert.match(await page.locator('#admin-users').innerText(),/<img src=x>/);
  assert.equal(await page.locator('#admin-users').getByRole('textbox',{name:/Lọc dữ liệu trong bảng/}).count(),0,'native editing tables retain their server filters');
  plans[0].published=true;
  const customer=page.locator('#admin-users details').first();
  await customer.locator('summary').click();
  await customer.getByRole('button',{name:'Lịch sử sử dụng',exact:true}).click();
  await customer.getByText('Đã hoàn lượt',{exact:true}).waitFor();
  await customer.getByRole('button',{name:'Nâng gói',exact:true}).click();
  await customer.getByLabel('Lý do cấp gói member@example.test').fill('Hỗ trợ nâng cấp khách hàng');
  page.once('dialog',dialog=>dialog.accept());
  await customer.getByRole('button',{name:'Xác nhận cấp gói',exact:true}).click();
  await customer.getByText(/Đã cấp Gói thử nghiệm/).waitFor();
  assert.equal(writes.find(w=>w.path.endsWith('/grant-plan')).body.planId,'plan-1');
  const userSwitch=page.locator('#admin-users input.kt-switch').first();await userSwitch.uncheck();
  await page.locator('#admin-users').getByText('Đã khóa',{exact:true}).waitFor();assert.deepEqual(writes.at(-1).body,{role:'Member',disabled:true});
  await page.locator('#admin-users details').first().locator('summary').click();await page.getByRole('button',{name:'Tạo mã khôi phục',exact:true}).click();await page.getByText('synthetic-recovery-code',{exact:true}).waitFor();
  await page.evaluate(()=>BrandTrackerAdmin.navigate('plans'));const form=page.locator('#plan-form');
  await form.getByLabel('Tên gói',{exact:true}).fill('Gói B2B QC');await form.getByLabel('Mô tả',{exact:true}).fill('Gói kiểm thử B2B');await form.locator('[name=priceVnd]').fill('199000');
  await page.evaluate(()=>BrandTrackerAdmin.navigate('audit'));await page.evaluate(()=>BrandTrackerAdmin.navigate('plans'));assert.equal(await form.getByLabel('Tên gói',{exact:true}).inputValue(),'Gói B2B QC','navigation preserves form state');
  await form.getByRole('button',{name:'Lưu gói',exact:true}).click();await page.locator('#admin-plans').getByText('Gói B2B QC',{exact:true}).waitFor();assert.equal(writes.find(w=>w.path==='/api/admin/plans').body.published,true);
  await page.evaluate(()=>BrandTrackerAdmin.navigate('orders'));const order=page.locator('#admin-orders details').first();await order.locator('summary').click();const note=order.getByLabel('Lý do thu hồi BT0000000001');await note.fill('Khách hàng yêu cầu ngừng quyền');await order.getByRole('button',{name:'Thu hồi quyền (không hoàn tiền)',exact:true}).click();
  await shell.getByText('Đơn đã thay đổi, hãy kiểm tra lại',{exact:true}).waitFor();assert.equal(await note.inputValue(),'Khách hàng yêu cầu ngừng quyền');assert.equal(await order.getByRole('button',{name:'Thu hồi quyền (không hoàn tiền)',exact:true}).isEnabled(),true);
  await order.locator('summary').click();
  const pending=code=>page.locator('#admin-orders tr').filter({hasText:code});
  await pending('PR0000000002').locator('summary').click();
  for(const [width,theme] of [[1440,'light'],[390,'dark']]){
   await page.setViewportSize({width,height:1000});
   await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
   const completeButton=pending('PR0000000002').getByRole('button',{name:'Hoàn thành đơn',exact:true});
   await completeButton.scrollIntoViewIfNeeded();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   if(width===390){
    const box=await completeButton.boundingBox();
    assert.ok(box.height>=44 && box.x>=0 && box.x+box.width<=width);
   }
   await page.screenshot({path:path.join(out,`orders-pending-${theme}.png`)});
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.evaluate(()=>document.documentElement.dataset.theme='light');
  await pending('PR0000000002').getByLabel('Mã giao dịch PR0000000002').fill('FT-TEST-1');
  await pending('PR0000000002').getByLabel('Ghi chú xử lý PR0000000002').fill('Đã đối chiếu sao kê ngân hàng');
  page.once('dialog',dialog=>dialog.accept());
  await pending('PR0000000002').getByRole('button',{name:'Hoàn thành đơn',exact:true}).click();
  await pending('PR0000000002').getByText('Đã thanh toán',{exact:true}).waitFor();
  assert.equal(writes.find(w=>w.path.endsWith('/complete')).body.reference,'FT-TEST-1');
  await pending('PR0000000003').locator('summary').click();
  await pending('PR0000000003').getByLabel('Ghi chú xử lý PR0000000003').fill('Khách hàng đã yêu cầu hủy');
  page.once('dialog',dialog=>dialog.accept());
  await pending('PR0000000003').getByRole('button',{name:'Hủy đơn',exact:true}).click();
  await pending('PR0000000003').getByText('Đã hủy',{exact:true}).waitFor();
  assert.equal(writes.find(w=>w.path.endsWith('/cancel')).body.note,'Khách hàng đã yêu cầu hủy');
  fs.mkdirSync(out,{recursive:true});
  await page.screenshot({path:path.join(out,'orders-desktop.png')});
  await page.evaluate(()=>BrandTrackerAdmin.navigate('payments'));const payment=page.locator('#admin-payments details').first();await payment.locator('summary').click();await payment.getByLabel('Ghi chú đối soát 101').fill('Đã kiểm tra khách hàng và giao dịch');await payment.getByLabel('Mã đơn đối soát 101').fill('BT0000000001');
  await payment.getByRole('button',{name:'Xem trước quyền sẽ cấp',exact:true}).click();await payment.getByRole('button',{name:'Xác nhận khớp tiền và cấp quyền',exact:true}).waitFor();assert.equal(writes.some(w=>w.path.endsWith('/apply')),false);
  await payment.getByRole('button',{name:'Xác nhận khớp tiền và cấp quyền',exact:true}).click();await page.locator('#admin-payments').getByText('Đã kích hoạt',{exact:true}).waitFor();assert.equal(writes.find(w=>w.path.endsWith('/apply')).body.orderCode,'BT0000000001');
  await page.evaluate(()=>BrandTrackerAdmin.navigate('system-config'));const configRoot=page.locator('#system-config');await configRoot.getByLabel('Số điểm tối đa',{exact:false}).fill('120');await configRoot.getByRole('button',{name:'Lưu cấu hình',exact:true}).click();await configRoot.getByRole('alert').waitFor();assert.equal(await configRoot.getByLabel('Số điểm tối đa',{exact:false}).inputValue(),'120');
  await configRoot.getByRole('button',{name:'Lưu cấu hình',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#system-config')?.textContent.includes('Đã lưu cấu hình.'));assert.equal(writes.find(w=>w.path.endsWith('/graph/publish')).body.expectedRevision,4);
  assert.equal(await configRoot.locator('.bt-panel').evaluate(n=>getComputedStyle(n).marginLeft),'0px','settings panel must not inherit website sidebar margin');
  await configRoot.getByRole('tab',{name:/Nguồn truy cập/}).click();assert.equal(await configRoot.getByLabel('Trạng thái cấu hình nguồn',{exact:false}).isDisabled(),true);
  await page.evaluate(()=>BrandTrackerAdmin.navigate('customers'));failOverview=true;await shell.getByRole('button',{name:'Làm mới dữ liệu trang hiện tại',exact:true}).click();await shell.getByRole('alert').first().waitFor();assert.match(await shell.getByRole('alert').first().innerText(),/Số liệu tạm thời/);failOverview=false;
  await shell.getByRole('button',{name:'Làm mới dữ liệu trang hiện tại',exact:true}).click();await shell.getByRole('alert').first().waitFor({state:'hidden'});
  fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,'customers-desktop.png')});
  await page.evaluate(()=>BrandTrackerAdmin.navigate('overview'));await page.locator('#studio-analytics .analytics-chart svg').first().waitFor();await page.screenshot({path:path.join(out,'overview-desktop.png')});
  for(const theme of ['light','dark']){await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);for(const width of [1440,768,390]){await page.setViewportSize({width,height:1000});await page.waitForTimeout(60);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,theme+'/'+width);}}
  await page.screenshot({path:path.join(out,'overview-mobile-dark.png')});
  const menu=shell.getByRole('button',{name:/Mở menu điều hướng quản trị|Mở điều hướng quản trị|Mở điều hướng/}).first();assert.ok((await menu.boundingBox()).height>=44);await menu.click();await page.keyboard.press('Escape');assert.equal(await menu.evaluate(e=>e===document.activeElement),true);
  await page.setViewportSize({width:1440,height:1050});
  const navSearch=shell.getByRole('textbox',{name:'Tìm mục điều hướng quản trị',exact:true});await navSearch.fill('doi soat');assert.equal(await shell.locator('.bt-admin-nav-link:visible').count(),1);await navSearch.fill('');
  await shell.getByRole('button',{name:/Admin QC/}).click();await page.getByText('Tài khoản & bảo mật',{exact:true}).waitFor();await page.keyboard.press('Escape');
  for(const id of ['customers','plans','ai-calls','system-config']){
   await page.goto(base+'/#admin/'+id);await page.waitForFunction(id=>document.querySelector('[data-admin-shell]')?.dataset.adminActivePage===id,id);
   assert.equal(await page.locator('[data-admin-page]:visible').count(),1);assert.equal(await page.locator('[data-admin-page="'+id+'"]').isVisible(),true);
  }
  await page.evaluate(()=>BrandTrackerAdmin.navigate('customers'));await page.evaluate(()=>BrandTrackerAdmin.navigate('plans'));await page.goBack();await page.waitForFunction(()=>document.querySelector('[data-admin-shell]')?.dataset.adminActivePage==='customers');await page.goForward();await page.waitForFunction(()=>document.querySelector('[data-admin-shell]')?.dataset.adminActivePage==='plans');
  await page.evaluate(()=>document.body.style.zoom='2');await page.setViewportSize({width:1440,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'200% zoom');await page.evaluate(()=>document.body.style.zoom='');
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>showPage('brands'));assert.ok(await page.locator('#studio-sidebar').evaluate(e=>e.getBoundingClientRect().right<=0),'mobile workspace sidebar stays outside the viewport');assert.equal(await page.evaluate(()=>document.body.classList.contains('bt-admin-active')),false);
  await page.setViewportSize({width:1440,height:1050});assert.equal(await page.locator('#studio-sidebar').isVisible(),true);
  role='Member';await page.evaluate(async()=>{await refreshAccount();showPage('brands');});assert.equal(await shell.isVisible(),false);assert.equal(await page.evaluate(()=>BrandTrackerAdmin.navigate('customers')),false);
  assert.equal(await page.locator('.business-secret').count(),0,'revoked Admin UI clears recovery credentials');
  // A previously-authorized load cannot mount its Admin shell after role revocation.
  role='Admin';let releaseBundle,blocked=false;
  await page.route('**/admin/admin.js*',async route=>{blocked=true;await new Promise(resolve=>{releaseBundle=resolve;});await route.continue();});
  await page.goto(base+'/?late-bundle=1#admin',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.businessSession?.user?.role==='Admin');
  for(let i=0;i<100&&!blocked;i++)await page.waitForTimeout(20);assert.ok(blocked);
  await page.evaluate(()=>{window.businessSession={enabled:true,user:{id:'member-late',role:'Member'}};showPage('brands');});releaseBundle();
  await page.waitForFunction(()=>!!window.BrandTrackerAdminUi);await page.waitForTimeout(80);assert.equal(await page.locator('[data-admin-shell]').count(),0);assert.equal(await page.evaluate(()=>document.body.classList.contains('bt-admin-active')),false);
  await page.unroute('**/admin/admin.js*');
  await page.goto(base+'/admin/audit');
  const auditFilter=page.locator('#audit-filter');
  await auditFilter.getByLabel('Tìm trong nhật ký').fill('graph');
  const filtered=page.waitForRequest(r=>new URL(r.url()).searchParams.get('q')==='graph');
  await auditFilter.getByRole('button',{name:'Lọc nhật ký',exact:true}).click();
  await filtered;
  await page.locator('#admin-audit').getByText('Admin QC',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);console.log('PASS Admin workspace: billing and customer controls, explicit payment preview/apply, config revisions, mobile/dark/keyboard and role isolation.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
