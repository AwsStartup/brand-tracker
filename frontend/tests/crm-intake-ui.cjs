// Synthetic API fixtures; real SQL/HTTP acceptance lives in CrmIntakeTests.
const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict');
const withUI=require('./static-ui-server.cjs');

withUI(async base=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage(),errors=[],writes=[]; page.on('pageerror',e=>errors.push(e.message));
  const brand='00000000-0000-0000-0000-000000000001',caseId='00000000-0000-0000-0000-000000000002';
  let mode='retry',previewCount=0,commitCount=0,sourceStatus='Fresh';
  const record={id:caseId,title:'Vấn đề đã có',brandId:brand,brandName:'AWS',brandKind:'Business',description:'',stage:'New',priority:'Normal',revision:1,actionCount:1,doneActions:0,evidenceCount:1};
  await page.route('**/api/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(path==='/api/account/me')return route.fulfill({status:503,json:{}});
   if(path==='/api/crm/intakes/preview'){
    previewCount++;const s=req.postDataJSON();
    return route.fulfill({json:{hash:'A'.repeat(64),brandId:brand,brandName:'AWS',postId:'p',evidence:[{contentId:'c',contentVersion:2,sourceRevision:'B'.repeat(64),reviewRevision:3,quote:'<img src=x onerror=alert(1)> Phản hồi đã duyệt',contextIncomplete:mode==='gaps',context:[],truncated:false}],duplicates:mode==='duplicate'?[{id:caseId,title:'Vấn đề đã có',matchingEvidence:1}]:[],target:s.existingCaseId?{id:s.existingCaseId,title:'Vấn đề đã có'}:null}});
   }
   if(path.startsWith('/api/crm/intakes/')){
    writes.push({path,payload:req.postDataJSON(),csrf:req.headers()['x-csrf-token']});commitCount++;
    if(mode==='retry'&&commitCount===1)return route.abort('failed');
    if(mode==='conflict')return route.fulfill({status:409,json:{title:'Nguồn đã thay đổi'}});
    return route.fulfill({json:{id:path.split('/').pop(),caseId,addedEvidence:1,replayed:commitCount>1}});
   }
   if(path==='/api/account/csrf')return route.fulfill({json:{token:'test-csrf'}});
   if(path==='/api/status')return route.fulfill({json:{sources:[],intelligence:{configured:false}}});
   if(path==='/api/search')return route.fulfill({json:{items:[],total:0}});
   if(path==='/api/crm/brands')return route.fulfill({json:[{id:brand,name:'AWS',kind:'Business',revision:1}]});
   if(path==='/api/crm/cases')return route.fulfill({json:{items:[record],total:1,summary:{openCases:1,overdueActions:0,resolvedCases:0,totalBrands:1}}});
   if(path==='/api/crm/cases/'+caseId)return route.fulfill({json:{record,brand:{id:brand,name:'AWS'},actions:[{id:caseId,title:'Đối chiếu phản hồi',status:'Todo',revision:1}],activity:[],evidence:[{id:caseId,title:'Phản hồi đã duyệt',url:'',note:'Liên kết nguồn',revision:1,source:{status:sourceStatus,contentId:sourceStatus==='Fresh'?'c':null,postId:sourceStatus==='Fresh'?'p':null,contentVersion:2,reviewRevision:3,quote:sourceStatus==='Fresh'?'Bằng chứng từ nguồn SQL':null,url:sourceStatus==='Fresh'?'https://example.com/source':null,contextIncomplete:false}}]}});
   return route.fulfill({json:[]});
  });
  await page.goto(base);await page.waitForFunction(()=>window.BrandTrackerCrmIntake&&window.businessSession?.enabled===false);
  await page.evaluate(()=>{window.businessSession={enabled:true,user:{id:'owner',role:'Member'}};window.businessCsrf=async()=> 'test-csrf';window.realCrmOpen=window.BrandTrackerCrm.openCase;window.realShowPage=window.showPage;window.BrandTrackerCrm.openCase=async id=>window.intakeOpened=id;window.showPage=()=>{};});
  const open=()=>page.evaluate(brand=>window.BrandTrackerCrmIntake.open({brandId:brand,postId:'p',contentIds:['c']}),brand);
  let dialog=page.locator('#crm-intake-dialog');
  await open();await dialog.getByLabel('Tên vấn đề',{exact:true}).fill('Cải thiện hỗ trợ');await dialog.getByRole('button',{name:'Xác nhận chuyển',exact:true}).click();
  await dialog.getByRole('status').filter({hasText:'gửi lại'}).waitFor();
  assert.equal(await dialog.getByLabel('Tên vấn đề',{exact:true}).isDisabled(),true);
  await dialog.getByRole('button',{name:'Xác nhận chuyển',exact:true}).click();await page.waitForFunction(()=>window.intakeOpened);
  assert.equal(writes.length,2);assert.deepEqual(writes[0],writes[1]);assert.equal(writes[0].csrf,'test-csrf');assert.equal(previewCount,1);

  mode='duplicate';await open();await dialog.getByLabel('Tên vấn đề',{exact:true}).fill('Vấn đề mới');
  await dialog.getByRole('button',{name:'Xác nhận chuyển',exact:true}).click();assert.equal(writes.length,2);
  await dialog.getByLabel('Chuyển vào',{exact:true}).selectOption(caseId);
  await page.waitForFunction(()=>document.querySelector('#crm-intake-dialog [role=status]')?.textContent.includes('Ghép bằng chứng'));
  assert.equal(await dialog.getByLabel('Tên vấn đề',{exact:true}).isDisabled(),true);
  await dialog.getByRole('button',{name:'Xác nhận chuyển',exact:true}).click();await dialog.waitFor({state:'detached'});
  assert.equal(writes.at(-1).payload.selection.existingCaseId,caseId);

  mode='conflict';await open();await dialog.getByLabel('Tên vấn đề',{exact:true}).fill('Conflict');
  await dialog.getByRole('button',{name:'Xác nhận chuyển',exact:true}).click();await dialog.getByRole('status').filter({hasText:'Xem trước lại'}).waitFor();
  assert.equal(await dialog.getByRole('button',{name:'Xác nhận chuyển',exact:true}).isDisabled(),true);
  await dialog.getByRole('button',{name:'Xem trước lại',exact:true}).click();await dialog.getByRole('button',{name:'Xác nhận chuyển',exact:true}).waitFor();
  await dialog.getByRole('button',{name:'Đóng',exact:true}).click();

  mode='gaps';for(const theme of ['light','dark'])for(const width of [390,1440]){
   await page.setViewportSize({width,height:900});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);await open();
   assert.equal(await dialog.locator('img').count(),0);assert.ok((await dialog.locator('blockquote').innerText()).includes('<img'));
   const box=await dialog.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1);
   await dialog.getByLabel('Tên vấn đề',{exact:true}).fill('Ngữ cảnh thiếu');const before=writes.length;
   await dialog.getByRole('button',{name:'Xác nhận chuyển',exact:true}).click();assert.equal(writes.length,before);
   await dialog.getByLabel('Tôi đã đọc và chấp nhận phần ngữ cảnh còn thiếu.',{exact:true}).check();
   await dialog.getByRole('button',{name:'Xác nhận chuyển',exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(writes.at(-1).payload.confirmContextGaps,true);
  }
  await open();await page.evaluate(()=>window.businessSession.user.id='someone-else');await dialog.waitFor({state:'detached'});

  await page.evaluate(brand=>{
   window.businessSession.user.id='owner';
   window.intakeReview=window.FeedbackReviewView.create({onCreateCase:contentIds=>{window.reviewIntakeCalled=(window.reviewIntakeCalled||0)+1;return window.BrandTrackerCrmIntake.open({brandId:brand,postId:'p',contentIds});}});
   window.intakeModel={brands:[{id:brand,name:'AWS'}],brandId:brand,rows:[{id:'c',author:'Tester',text:'Phản hồi',decision:'Include',relevance:'Relevant',revision:1,sourceRevision:'B'.repeat(64),stale:false}],total:1,counts:{included:1}};
   document.querySelector('main').append(window.intakeReview.element);window.intakeReview.update(window.intakeModel);
  },brand);
  const review=page.locator('.bt-feedback-review'),intake=review.getByRole('button',{name:'Chuyển thành vấn đề',exact:true});
  assert.equal(await intake.isDisabled(),true);await review.getByRole('checkbox').first().check();assert.equal(await intake.isDisabled(),false);
  await review.locator('textarea').first().fill('Chưa lưu');assert.equal(await intake.isDisabled(),true);
  await review.locator('textarea').first().blur();
  await page.evaluate(()=>{window.intakeModel.rows=[{...window.intakeModel.rows[0],revision:2,note:'Chưa lưu'}];window.intakeReview.update(window.intakeModel);window.intakeReview.setBusy(false);});
  assert.equal(await intake.isDisabled(),false);await intake.click();await dialog.getByRole('button',{name:'Đóng',exact:true}).waitFor();
  await dialog.getByRole('button',{name:'Đóng',exact:true}).click();
  await page.evaluate(()=>{window.intakeReview.dispose();window.BrandTrackerCrm.openCase=window.realCrmOpen;window.showPage=window.realShowPage;window.showPage('crm');window.BrandTrackerCrm.setSection('cases');});
  await page.evaluate(id=>window.BrandTrackerCrm.openCase(id),caseId);
  await page.locator('#crm-insp-tab-evidence').click();await page.getByText('Bằng chứng từ nguồn SQL',{exact:true}).waitFor();
  sourceStatus='Unavailable';await page.evaluate(id=>window.BrandTrackerCrm.openCase(id),caseId);
  assert.equal(await page.getByText('Bằng chứng từ nguồn SQL',{exact:true}).count(),0);
  await page.getByText(/Nguồn không còn khả dụng hoặc mất quyền đọc/).waitFor();
  await page.locator('#crm-insp-tab-actions').click();await page.getByText('Đối chiếu phản hồi',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS intake UI: lost ACK same receipt, CSRF, conflict refresh, duplicate merge, context consent, 4 viewport/theme layouts, XSS, actor switch, review selection/draft guard, CRM source invalidation/actions');
 }finally{await browser.close();}
}).catch(e=>{console.error(e);process.exitCode=1;});
