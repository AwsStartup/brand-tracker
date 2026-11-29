// Requires tools/dev/crm-browser.py: every write is isolated from the product database.
const {chromium} = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const auditCrm = require('./crm-accessibility.cjs');

(async () => {
  assert.equal(process.env.BRANDTRACKER_CRM_TEST_DISPOSABLE, '1', 'Use python3 tools/dev/crm-browser.py');
  const baseURL = process.env.BRANDTRACKER_CRM_TEST_URL;
  assert.equal(new URL(baseURL).port, '5189');
  const out = path.resolve(__dirname, '../../artifacts/ui-check/crm-workspace'); fs.mkdirSync(out, {recursive:true});
  const browser = await chromium.launch({headless:true});
  const results = [], errors = [], unexpectedResponses = [], dialogs = [], accessibility = [];
  let page;
  try {
    const context = await browser.newContext({baseURL,viewport:{width:1440,height:1000},reducedMotion:'reduce'});
    const account = {email:`crm-${randomUUID()}@example.test`,name:'CRM QA operator',password:`Test-only-${randomUUID()}`};
    async function csrf(c = context) { return (await (await c.request.get('/api/account/csrf')).json()).token; }
    async function put(url, data) {
      const r = await context.request.put(url,{data,headers:{'X-CSRF-Token':await csrf()}});
      assert.equal(r.status(),200,`Expected successful ${url}: ${await r.text()}`); return r.json();
    }
    async function get(url) { const r=await context.request.get(url);assert.equal(r.status(),200);return r.json(); }
    const signup = await context.request.post('/api/account/register',{data:account,headers:{'X-CSRF-Token':await csrf()}});
    assert.equal(signup.status(),200);
    page = await context.newPage();page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',async d=>{dialogs.push(d.type());await d.dismiss();});
    page.on('response',r=>{if(r.url().includes('/api/crm/')&&r.status()>=500)unexpectedResponses.push(r.status());});
    await page.goto('/#brands');await page.getByRole('heading',{name:'Danh bạ thương hiệu',exact:true}).waitFor();
    await page.getByRole('heading',{name:/Chưa có thương hiệu/}).waitFor();
    assert.equal(await page.locator('#crm-workspace').getByText('Failed to bind',{exact:false}).count(),0);
    results.push({name:'Authenticated empty state with optional filters',result:'pass'});

    await page.getByRole('button',{name:/thương hiệu mới/i}).first().click();
    await page.getByRole('dialog').waitFor();
    await page.locator('#crm-b-name').fill('DemoCharge CRM · dữ liệu mô phỏng');
    await page.locator('#crm-b-website').fill('https://example.com/democharge');
    await page.locator('#crm-b-desc').fill('Hồ sơ mô phỏng, không phải một doanh nghiệp thật.');
    assert.equal(await page.locator('label[for="crm-b-name"]').count(),1,'Brand input has associated label');
    await page.locator('#crm-b-submit').click();await page.locator('#crm-brand-dialog').waitFor({state:'hidden'});
    assert.equal((await get('/api/crm/brands')).length,1,'Brand dialog closes after a confirmed SQL save');
    await page.evaluate(()=>showPage('crm'));
    await page.getByRole('button',{name:/vấn đề mới/i}).first().click();
    await page.locator('#crm-c-title').fill('Hàng chờ tại trạm sạc chưa rõ thứ tự · mô phỏng');
    await page.locator('#crm-c-desc').fill('Người vận hành ghi nhận phản hồi thử nghiệm; cần kiểm chứng bằng nguồn và hành động.');
    await page.locator('#crm-c-priority').selectOption('High');
    await page.locator('#crm-c-submit').click();await page.locator('#crm-case-dialog').waitFor({state:'hidden'});
    let rows = await get('/api/crm/cases');assert.equal(rows.total,1);const id=rows.items[0].id;
    const openCase=()=>page.getByRole('button',{name:'Mở chi tiết vấn đề: '+rows.items[0].title,exact:true});
    await openCase().click();await page.locator('#crm-inspector-title').waitFor();
    await page.getByRole('tab',{name:/^Hành động(?: \(\d+\))?$/}).click();
    await page.getByRole('button',{name:/Thêm hành động/}).click();
    await page.locator('#crm-act-title').fill('Thử bảng hiển thị thứ tự chờ');
    await page.locator('#crm-act-duedate').fill('2020-01-01');
    await page.locator('#crm-act-notes').fill('Đo phản hồi trước và sau một tuần thử nghiệm.');
    await page.locator('#crm-act-submit').click();await page.locator('#crm-action-dialog').waitFor({state:'hidden'});
    await page.getByRole('checkbox',{name:'Đánh dấu hoàn thành: Thử bảng hiển thị thứ tự chờ',exact:true}).waitFor();
    await page.getByRole('tab',{name:/^Bằng chứng(?: \(\d+\))?$/}).click();
    await page.getByRole('button',{name:/Thêm bằng chứng/}).click();
    await page.locator('#crm-ev-title').fill('<img src=x onerror=window.__crmXss=1> Nguồn mô phỏng');
    await page.locator('#crm-ev-url').fill('https://example.com/feedback');
    await page.locator('#crm-ev-note').fill('Nội dung do người dùng cung cấp; chưa phải kết luận đã xác minh.');
    await page.locator('#crm-ev-submit').click();await page.locator('#crm-evidence-dialog').waitFor({state:'hidden'});
    await page.locator('#crm-case-inspector').getByText(/Nguồn mô phỏng/).waitFor();
    assert.equal(await page.evaluate(()=>window.__crmXss),undefined);
    assert.equal(await page.locator('#crm-case-inspector img').count(),0);
    results.push({name:'Create brand/case/action/evidence through UI with safe text rendering',result:'pass'});

    await page.getByRole('tab',{name:/^Hoạt động(?: \(\d+\))?$/}).click();
    let lostAck = false; const noteIds=[];
    await page.route('**/api/crm/cases/*/notes/*',async route=>{
      noteIds.push(route.request().url().split('/').pop());
      if(!lostAck){lostAck=true;await route.fetch();await route.abort('failed');}else await route.continue();
    });
    const note='Ghi chú mô phỏng cần được lưu đúng một lần khi mất phản hồi.';
    await page.locator('#crm-note-body').fill(note);await page.getByRole('button',{name:'Lưu ghi chú',exact:true}).click();
    await page.locator('#crm-note-feedback').waitFor({state:'visible'});
    assert.equal(await page.locator('#crm-note-body').inputValue(),note);
    await page.getByRole('button',{name:'Lưu ghi chú',exact:true}).click();
    await page.locator('.crm-timeline-content').getByText(note,{exact:true}).waitFor();
    await page.unroute('**/api/crm/cases/*/notes/*');
    assert.equal(noteIds.length,2);assert.equal(noteIds[0],noteIds[1]);
    let detail=await get('/api/crm/cases/'+id);assert.equal(detail.activity.filter(a=>a.kind==='Note'&&a.summary===note).length,1);
    results.push({name:'Lost acknowledgement retry creates one SQL note/activity',result:'pass'});

    await page.locator('#crm-case-inspector').getByRole('button',{name:'Chỉnh sửa',exact:true}).click();
    assert.match(await page.locator('#crm-c-desc').inputValue(),/Người vận hành/,'Editing preserves textarea contents');
    const draft='Bản nháp tiêu đề cần giữ khi xung đột phiên bản';
    await page.locator('#crm-c-title').fill(draft);
    detail=await get('/api/crm/cases/'+id);
    await put('/api/crm/cases/'+id,{...detail.record,description:'Một phiên khác đã cập nhật mô tả.'});
    await page.locator('#crm-c-submit').click();
    await page.locator('#crm-case-dialog-error').getByText(/thay đổi|xung đột/i).first().waitFor();
    assert.equal(await page.locator('#crm-c-title').inputValue(),draft);
    await page.getByRole('button',{name:/Tải dữ liệu mới nhất|Tải phiên bản mới/i}).click();
    assert.equal(await page.locator('#crm-c-title').inputValue(),draft);
    await page.locator('#crm-c-submit').click();await page.locator('#crm-case-dialog').waitFor({state:'hidden'});
    await page.getByRole('heading',{name:draft,exact:true}).waitFor();
    results.push({name:'409 recovery preserves draft and explicitly updates expected revision',result:'pass'});

    await page.getByRole('tab',{name:/^Hành động(?: \(\d+\))?$/}).click();
    await page.getByRole('checkbox',{name:'Đánh dấu hoàn thành: Thử bảng hiển thị thứ tự chờ',exact:true}).check();
    await page.waitForFunction(()=>document.querySelector('.crm-action-item.is-done'));
    await page.locator('#crm-case-inspector').getByRole('button',{name:'Chỉnh sửa',exact:true}).click();
    await page.locator('#crm-c-stage').selectOption('Resolved');
    await page.locator('#crm-c-resolution').fill('Đã thử bảng thứ tự và ghi nhận phản hồi tích cực từ bộ dữ liệu mô phỏng.');
    await page.locator('#crm-c-submit').click();await page.locator('#crm-case-dialog').waitFor({state:'hidden'});
    await page.reload();await page.getByRole('heading',{name:draft,exact:true}).waitFor();
    detail=await get('/api/crm/cases/'+id);assert.equal(detail.record.stage,'Resolved');assert.equal(detail.actions[0].status,'Done');
    assert.ok(detail.record.resolvedUtc.endsWith('Z'));assert.ok(detail.activity.some(a=>a.kind==='CaseResolved'));
    results.push({name:'Complete action, resolve case and reload persisted SQL result/timeline',result:'pass'});

    await page.locator('#crm-case-inspector').getByRole('button',{name:/Đóng/}).click();
    for(const width of [1440,768,390])for(const theme of ['light','dark']){
      await page.setViewportSize({width,height:1000});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
      await page.evaluate(()=>{window.scrollTo(0,0);document.querySelector('.crm-table-wrapper')?.scrollTo(0,0);});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width} ${theme} list overflow`);
      await page.screenshot({path:path.join(out,`list-${width}-${theme}.png`),fullPage:true});
      await page.getByRole('button',{name:'Mở chi tiết vấn đề: '+draft,exact:true}).click();await page.locator('#crm-inspector-title').waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${width} ${theme} detail overflow`);
      const audit=await auditCrm(page); accessibility.push(audit);
      fs.writeFileSync(path.join(out,'accessibility.json'),JSON.stringify(accessibility,null,2));
      assert.deepEqual(audit.failures,[],`${width} ${theme} text contrast`);
      if(width===390)assert.ok(audit.targets.every(t=>t.width>=44 && t.height>=44),'Mobile controls have 44px hit targets');
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:path.join(out,`detail-${width}-${theme}.png`),fullPage:true});
      await page.locator('#crm-case-inspector').getByRole('button',{name:/Đóng/}).click();
    }
    await page.setViewportSize({width:1440,height:1000});
    await page.getByRole('radio',{name:/Kanban/}).click();await page.locator('.crm-board-columns').waitFor();
    assert.equal(await page.locator('.crm-board-column').count(),4);
    await page.screenshot({path:path.join(out,'board-dark.png'),fullPage:true});
    results.push({name:'Table/detail 12 size-theme combinations plus accessible board',result:'pass'});

    const secondTitle='Vấn đề thứ hai dùng kiểm tra phản hồi đến muộn';
    const secondId=randomUUID();
    await put('/api/crm/cases/'+secondId,{brandId:detail.record.brandId,title:secondTitle,stage:'New',priority:'Normal',revision:0});
    await page.getByRole('radio',{name:/Bảng/,exact:true}).click();
    await page.getByRole('button',{name:/Làm mới/}).first().click();
    await page.getByRole('button',{name:'Mở chi tiết vấn đề: '+secondTitle,exact:true}).waitFor();
    let releaseLate;
    const lateGate=new Promise(resolve=>releaseLate=resolve);
    await page.route('**/api/crm/cases/'+id,async route=>{const response=await route.fetch();await lateGate;await route.fulfill({response});});
    await page.getByRole('button',{name:'Mở chi tiết vấn đề: '+draft,exact:true}).click();
    await page.getByRole('button',{name:'Mở chi tiết vấn đề: '+secondTitle,exact:true}).click();
    await page.getByRole('heading',{name:secondTitle,exact:true}).waitFor();
    const lateResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/crm/cases/'+id);
    releaseLate();await lateResponse;
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.locator('#crm-inspector-title').innerText(),secondTitle);
    await page.unroute('**/api/crm/cases/'+id);
    results.push({name:'Late detail response cannot replace another selected record',result:'pass'});

    await page.locator('[data-route=conversations]').click();
    const other=await browser.newContext({baseURL});
    const accountB={email:`crm-b-${randomUUID()}@example.test`,name:'CRM QA account B',password:`Test-only-${randomUUID()}`};
    const signupB=await other.request.post('/api/account/register',{data:accountB,headers:{'X-CSRF-Token':await csrf(other)}});
    assert.equal(signupB.status(),200);await other.close();
    const logout=await context.request.post('/api/account/logout',{data:{},headers:{'X-CSRF-Token':await csrf()}});assert.equal(logout.status(),204);
    const loginB=await context.request.post('/api/account/login',{data:accountB,headers:{'X-CSRF-Token':await csrf()}});assert.equal(loginB.status(),200);
    let releaseB;const accountGate=new Promise(resolve=>releaseB=resolve);
    await page.route('**/api/crm/**',async route=>{await accountGate;await route.continue();});
    await page.evaluate(async()=>{await refreshAccount();showPage('crm');});
    const pendingText=await page.locator('#crm-workspace').textContent();
    assert.ok(!pendingText.includes('DemoCharge CRM')&&!pendingText.includes(secondTitle)&&!pendingText.includes(draft),'No account A records while B fetch is pending');
    releaseB();await page.getByRole('heading',{name:/Chưa có vấn đề/}).waitFor();
    assert.equal((await get('/api/crm/cases')).total,0);
    assert.ok(!(await page.locator('#crm-workspace').textContent()).includes(draft));
    await page.screenshot({path:path.join(out,'account-b-empty.png'),fullPage:true});
    await page.unroute('**/api/crm/**');
    results.push({name:'Account change clears private records before new data arrives',result:'pass'});

    assert.deepEqual(errors,[]);assert.deepEqual(unexpectedResponses,[]);assert.deepEqual(dialogs,[]);
    fs.writeFileSync(path.join(out,'verdict.json'),JSON.stringify({status:'final',verdict:'PASS',results,errors,unexpectedResponses,dialogs},null,2));
    console.log('PASS CRM real SQL/browser: complete workflow, idempotent retry, draft recovery, safe rendering, persisted timeline, responsive themes and board');
  } catch(error) {
    if(page)await page.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});
    fs.writeFileSync(path.join(out,'verdict.json'),JSON.stringify({status:'final',verdict:'FAIL',results,error:error.message,errors,unexpectedResponses,dialogs},null,2));
    throw error;
  } finally { await browser.close(); }
})().catch(error=>{console.error(error.message);process.exitCode=1;});
