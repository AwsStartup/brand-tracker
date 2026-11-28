// Metronic case table and Kanban regression fixture. API writes stay in memory.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const playwright = require('../../tools/native-search/node_modules/playwright');

const root = path.resolve(__dirname, '../public');
const screenshots = path.resolve(__dirname, '../../artifacts/ui-check/metronic-kanban');
const brand = {id:'22222222-2222-2222-2222-222222222222',name:'Thương hiệu QA',kind:'Business',openCases:1};
const record = {id:'33333333-3333-3333-3333-333333333333',brandId:brand.id,brandName:brand.name,title:'Kiểm thử Kanban',stage:'New',priority:'High',actionCount:1,doneActions:0,revision:4};
const put = [];
let detailReads=0;

async function main(){
  await fs.mkdir(screenshots,{recursive:true});
  const mime = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'};
  const server = http.createServer(async (request, response) => {
    const name = new URL(request.url,'http://localhost').pathname;
    const file = path.resolve(root,'.'+(path.extname(name) ? name : '/index.html'));
    if(!file.startsWith(root+path.sep)){response.writeHead(403).end();return;}
    try{response.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');response.end(await fs.readFile(file));}
    catch{response.writeHead(404).end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const browser=await playwright.chromium.launch({headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.stack));
    await page.route('**/api/**',async route=>{
      const r=route.request(),p=new URL(r.url()).pathname;
      let json=[];
      if(p==='/api/account/me')json={enabled:true,user:{id:'11111111-1111-1111-1111-111111111111',name:'Kiểm thử',email:'qa@example.test',role:'Member'},entitlement:{plan:'Fixture',used:0,limit:10}};
      else if(p==='/api/account/csrf')json={token:'fixture-only'};
      else if(p==='/api/billing/subscription')json={current:{plan:'Fixture',used:0,limit:10},remaining:10};
      else if(p==='/api/billing/plans')json={plans:[],proposals:[],checkoutEnabled:false};
      else if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
      else if(p==='/api/search')json={items:[],total:0};
      else if(p==='/api/research/communities')json={items:[]};
      else if(p==='/api/research/history')json={items:[],total:0};
      else if(p==='/api/crm/brands')json=[brand];
      else if(p==='/api/crm/cases')json={items:[record],total:1,offset:0,limit:25,summary:{openCases:1,overdueActions:0,resolvedCases:0,totalBrands:1}};
      else if(p==='/api/crm/cases/'+record.id&&r.method()==='PUT'){
        const payload=r.postDataJSON();
        put.push(payload);
        record.stage=payload.stage;record.revision++;
        json=record;
      }
      else if(p==='/api/crm/cases/'+record.id){
        detailReads++;
        json={record,actions:[],evidence:[],activity:[]};
      }
      await route.fulfill({json});
    });
    await page.goto('http://127.0.0.1:'+server.address().port+'/crm');
    const table=page.getByRole('table',{name:'Danh sách vấn đề thương hiệu'});
    await table.waitFor();
    assert.equal(await table.getAttribute('data-slot'),'table');
    assert.equal(await table.getByRole('columnheader').count(),7);
    await Promise.all([
      page.waitForResponse(response=>{
        const url=new URL(response.url());
        return url.pathname==='/api/crm/cases'&&url.searchParams.get('sort')==='due_asc';
      }),
      page.getByLabel('Sắp xếp danh sách vấn đề').selectOption('due_asc')
    ]);
    await Promise.all([
      page.waitForResponse(response=>{
        const url=new URL(response.url());
        return url.pathname==='/api/crm/cases'&&url.searchParams.get('stage')==='New';
      }),
      page.locator('#crm-filter-stage').selectOption('New')
    ]);
    const open=table.getByRole('button',{name:'Mở chi tiết vấn đề: '+record.title});
    await open.focus();
    await open.press('Enter');
    await page.locator('#crm-inspector-title').waitFor();
    assert.equal(detailReads,1,'Keyboard activation opens the record once');
    await table.locator('tbody tr.is-selected').waitFor();
    await page.locator('#crm-case-inspector').getByRole('button',{name:/Đóng/}).click();
    await page.locator('#crm-filter-reset').click();
    await page.getByRole('radio',{name:/Kanban/}).click();
    const board=page.locator('[data-slot=kanban]');
    const handle=page.getByRole('button',{name:'Kéo vấn đề: '+record.title});
    const selector=page.getByLabel('Chuyển giai đoạn cho vấn đề: '+record.title);
    const lane=key=>page.locator('[data-slot=kanban-column][data-value='+key+']');
    await handle.waitFor();
    await page.getByRole('button',{name:'Nâng cao',exact:true}).click();
    await page.locator('.bt-case-reference').first().waitFor();
    assert.equal(await page.getByRole('button',{name:'Nâng cao',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await page.evaluate(()=>localStorage.getItem('brandtracker.workspace-mode.v1.11111111-1111-1111-1111-111111111111')),'advanced');
    await page.getByRole('button',{name:'Cơ bản',exact:true}).click();
    await page.locator('.bt-case-reference').first().waitFor({state:'hidden'});
    assert.equal(put.length,0,'Changing presentation mode must not write CRM data');
    await handle.focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(()=>document.querySelector('[data-slot=kanban]')?.dataset.dragging==='true');
    await page.keyboard.press('Escape');
    const cancelled=await board.getAttribute('data-dragging');
    assert.equal(cancelled,'false','Escape must clear drag state');
    assert.equal(put.length,0,'Escape must not write');
    await handle.scrollIntoViewIfNeeded();
    const from=await handle.boundingBox(),to=await lane('Waiting').boundingBox();
    await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
    await page.mouse.down();
    await page.mouse.move(to.x+to.width/2,to.y+100,{steps:16});
    await page.mouse.up();
    await lane('Waiting').locator('[data-case-id]').waitFor();
    assert.deepEqual(put.map(p=>[p.stage,p.revision]),[['Waiting',4]]);
    await selector.focus();
    await selector.press('End');
    await page.waitForFunction(()=>document.body.textContent.includes('Còn 1 hành động chưa hoàn thành'));
    assert.equal(await selector.inputValue(),'Waiting','Blocked resolution restores native control');
    assert.equal(put.length,1,'Blocked resolution must not write');
    const audit=require('./crm-accessibility.cjs');
    for(const width of [390,768,1440]){
      await page.setViewportSize({width,height:1000});
      for(const theme of ['light','dark']){
        await page.evaluate(value=>{
          document.documentElement.dataset.theme=value;
          document.documentElement.classList.toggle('dark',value==='dark');
        },theme);
        const report=await audit(page);
        assert.deepEqual(report.failures,[],width+' '+theme+' text contrast');
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' '+theme+' page overflow');
        if(width===390){
          assert.ok((await lane('New').boundingBox()).height<180,'Empty mobile lane should fit its content');
          for(const control of [selector,handle]){
            const rect=await control.boundingBox();
            const diagnostic=await control.evaluate(e=>[e.className,getComputedStyle(e).minWidth,getComputedStyle(e).minHeight]);
            assert.ok(rect.width>=44&&rect.height>=44,'Mobile control hit area: '+JSON.stringify({rect,diagnostic}));
          }
        }
        if(width===390||width===1440)await page.screenshot({path:path.join(screenshots,'crm-kanban-'+width+'-'+theme+'.png'),fullPage:true});
      }
    }
    assert.deepEqual(errors,[]);
    console.log('PASS Metronic CRM: semantic table, server sort/filter, keyboard row, Kanban mode/Escape/pointer/revision/guards, six viewport/theme checks, no browser errors');
  }finally{await browser.close();await new Promise(r=>server.close(r));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
