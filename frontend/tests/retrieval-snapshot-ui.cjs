const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1366,height:900}}),requests=[],errors=[];
 const id='11111111-1111-1111-1111-111111111111';let stale=false;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',route=>{
  const request=route.request(),p=new URL(request.url()).pathname;requests.push({p,method:request.method()});let json=[];
  if(p==='/api/account/me')json={enabled:true,user:{id:'22222222-2222-2222-2222-222222222222',name:'[MÔ PHỎNG] Snapshot reviewer',email:'snapshot@example.test',role:'Member'},entitlement:{plan:'[MÔ PHỎNG]',used:0,limit:10,end:'2026-12-01T00:00:00Z'}};
  else if(p==='/api/billing/subscription')json={current:{plan:'[MÔ PHỎNG]',used:0,limit:10,end:'2026-12-01T00:00:00Z'},remaining:10,upcomingCount:0,upcoming:[]};
  else if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
  else if(p==='/api/research/history')json={items:[{kind:'answers',id,question:'Feedback cửa hàng',state:'Complete',createdUtc:'2026-10-12T00:00:00Z',calls:2,embeddings:0,inputTokens:20,outputTokens:4,cached:false,canOpen:true}],total:1,nextOffset:null};
  else if(p==='/api/account/research-traces/'+id+'/evaluation'){
   if(stale)return route.fulfill({status:409,json:{title:'Nguồn đã thay đổi; không xuất bộ đánh giá cũ.'}});
   json={schema_version:1,kind:'retrieval-evaluation-export',labeling_status:'pending-human-review',original_run_id:id,
    context:[{id:'c',text:'K mất tiền nhưng tốn 2h. <img src=x onerror=alert(1)>',parent_id:'p'}]};
  }
  return route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#explore');await page.waitForFunction(()=>businessReady&&window.businessSession?.user?.role==='Member');
 await page.locator('#research-history>summary').click();
 const extra=page.getByRole('button',{name:'Xuất dữ liệu nghiên cứu',exact:true}),source=page.getByRole('button',{name:'Bộ nguồn đánh giá',exact:true});
 await extra.waitFor();assert.equal(await source.isVisible(),false);
 await extra.click();await source.waitFor();await page.waitForFunction(()=>document.querySelector('.research-history-extra').getAttribute('aria-expanded')==='true');assert.equal(await extra.getAttribute('aria-expanded'),'true');
 await page.keyboard.press('Escape');await source.waitFor({state:'hidden'});
 await extra.click();const downloaded=page.waitForEvent('download');await source.click();const file=await downloaded;
 assert.equal(file.suggestedFilename(),'brandtracker-evaluation-'+id+'.json');
 const data=JSON.parse(fs.readFileSync(await file.path(),'utf8'));assert.equal(data.labeling_status,'pending-human-review');
 assert.match(data.context[0].text,/K mất tiền/);assert.equal(await page.locator('.research-history-list img').count(),0);
 assert.match(await page.locator('#research-history>p').innerText(),/file chứa văn bản/);
 stale=true;await extra.click();await source.click();await page.getByText('Nguồn đã thay đổi; không xuất bộ đánh giá cũ.',{exact:true}).waitFor();
 await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>document.querySelector('#studio-sidebar').getBoundingClientRect().right<=0);
 await extra.click();await source.waitFor();const box=await page.locator('.research-history-export-menu').boundingBox();
 assert.ok(box.x>=0&&box.x+box.width<=390);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 assert.equal(requests.filter(r=>r.method==='POST').length,0);assert.deepEqual(errors,[]);
 console.log('PASS source snapshot download, pending labels, compact export popup, Escape, stale error, mobile and no paid actions');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
