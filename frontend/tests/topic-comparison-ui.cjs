const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1440,height:1050},reducedMotion:'reduce'}),errors=[],writes=[],reads=[];page.on('pageerror',e=>errors.push(e.message));
 const tid='11111111-1111-1111-1111-111111111111',ids=Array.from({length:6},(_,i)=>`22222222-2222-2222-2222-${String(i+1).padStart(12,'0')}`);
 const topic={id:tid,name:'Vận hành cửa hàng nhỏ',question:'Cửa hàng nhỏ gặp khó khăn gì?',mode:'startup',focus:'Bán lẻ',revision:1,savedAnswers:6};
 const cite=i=>({contentId:'fixture:'+i,postId:'fixture:post',source:'reddit-archive',field:'body',quote:'Dẫn chứng thử nghiệm '+i+': chủ cửa hàng mô tả khó khăn khi đối soát đơn.',publishedUtc:'2026-10-08T12:00:00Z'});
 const answers=Object.fromEntries(ids.map((id,i)=>[id,{id,status:'limited',overview:'Tổng quan thử nghiệm',asOfUtc:`2026-10-${String(i+5).padStart(2,'0')}T03:00:00Z`,plan:{scope:{q:topic.question,mode:'startup',focus:i===1?'Thương mại điện tử':'Bán lẻ'}},coverage:{selectedPosts:1,sampledComments:30,availableComments:30,catalogPosts:1,availablePosts:1},findings:[{title:'Đối soát đơn',observation:'Thông tin phân tán',evidence:i===0?Array.from({length:30},(_,n)=>cite(n)):[cite(0),cite(30)],counterEvidence:i===1?[{...cite(0),quote:'Một đoạn trích khác của cùng nội dung.'}]:[]}]}]));
 const entries=ids.map(id=>({id,question:topic.question,state:'Complete',createdUtc:answers[id].asOfUtc,canOpen:true}));
 let stale=false,hold=false,release;let held;
 await page.route('**/api/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname;let json;
  if(req.method()!=='GET')writes.push(p);
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/account/research-topics')json=[topic];
  else if(p==='/api/account/research-topics/'+tid)json={topic,entries};
  else if(p.startsWith('/api/research/answers/')){const id=p.split('/').pop();reads.push(id);if(hold&&id===ids[0]){held?.();await new Promise(resolve=>release=resolve);}if(stale&&id===ids[1])return route.fulfill({status:409,json:{detail:'Bằng chứng đã thay đổi'}});json=answers[id];}
  else if(req.method()==='GET')json=[];else throw Error('Unexpected write '+p);
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#research');await page.getByRole('heading',{name:'Tổng quan thử nghiệm',exact:true}).waitFor();
 await page.getByRole('tab',{name:'So sánh',exact:true}).click();const panel=page.locator('#topic-panel-compare'),checks=panel.getByRole('checkbox'),run=panel.getByRole('button',{name:'So sánh đã chọn',exact:true});
 assert.equal(await run.isDisabled(),true);await checks.nth(0).check();assert.equal(await run.isDisabled(),true);await checks.nth(1).check();
 for(let i=2;i<5;i++)await checks.nth(i).check();assert.equal(await checks.nth(5).isDisabled(),true);for(let i=2;i<5;i++)await checks.nth(i).uncheck();assert.equal(await checks.nth(5).isDisabled(),false);
 await run.click();await panel.getByText('Đã đối chiếu 2 kết quả · không có lượt AI mới',{exact:true}).waitFor();
 assert.deepEqual(await panel.locator('.topic-kpi strong').allTextContents(),['31','1','1','2']);assert.equal(await panel.locator('.topic-compare-evidence .topic-citation').count(),25);
 await panel.getByRole('button',{name:'Xem thêm 25 nội dung',exact:true}).click();assert.equal(await panel.locator('.topic-compare-evidence .topic-citation').count(),31);
 await panel.getByLabel('Lọc bằng chứng so sánh').selectOption('shared');assert.equal(await panel.locator('.topic-compare-evidence .topic-citation').count(),1);
 await panel.getByText('Được dùng ở cả vai trò bằng chứng và phản chứng; cần đối chiếu ngữ cảnh.',{exact:true}).waitFor();
 await panel.getByRole('button',{name:'Đối chiếu trích dẫn',exact:true}).click();await page.getByRole('dialog').getByText(cite(0).quote,{exact:true}).waitFor();await page.getByRole('dialog').getByRole('button',{name:'Trái chiều',exact:true}).click();await page.getByRole('dialog').getByText('Một đoạn trích khác của cùng nội dung.',{exact:true}).waitFor();await page.keyboard.press('Escape');
 await panel.getByText(/Khác câu hỏi hoặc phạm vi/).waitFor();fs.mkdirSync('artifacts/ui-check/topic-comparison',{recursive:true});
 await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'artifacts/ui-check/topic-comparison/light.png',fullPage:true});await page.evaluate(()=>document.documentElement.dataset.theme='dark');await page.screenshot({path:'artifacts/ui-check/topic-comparison/dark.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'artifacts/ui-check/topic-comparison/mobile.png',fullPage:true});await page.setViewportSize({width:1440,height:1050});
 stale=true;await run.click();await panel.getByText(/Không thể công bố so sánh/).waitFor();assert.equal(await panel.locator('.topic-comparison-output>*').count(),0);stale=false;
 // Changing selection while the first read is pending must discard the old response.
 hold=true;let started=new Promise(resolve=>held=resolve);await run.click();await started;await checks.nth(1).uncheck();hold=false;let response=page.waitForResponse(r=>r.url().endsWith('/api/research/answers/'+ids[0]));release();await response;await page.waitForFunction(()=>document.querySelector('#topic-panel-compare .topic-status').textContent==='Đã chọn 1/5 kết quả');assert.equal(await panel.locator('.topic-comparison-output>*').count(),0);
 // Leaving the workspace stops subsequent reads and prevents publication into a hidden panel.
 await checks.nth(1).check();hold=true;started=new Promise(resolve=>held=resolve);await run.click();await started;const before=reads.filter(id=>id===ids[1]).length;await page.locator('[data-route=explore]').click();hold=false;response=page.waitForResponse(r=>r.url().endsWith('/api/research/answers/'+ids[0]));release();await response;
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(reads.filter(id=>id===ids[1]).length,before);assert.equal(await panel.locator('.topic-comparison-output>*').count(),0);
 await page.locator('[data-route=research]').click();await page.getByRole('heading',{name:'Tổng quan thử nghiệm',exact:true,includeHidden:true}).waitFor({state:'attached'});await page.getByRole('tab',{name:'So sánh',exact:true}).click();assert.equal(await run.isDisabled(),true);
 await page.getByRole('tab',{name:'So sánh',exact:true}).focus();await page.keyboard.press('Home');assert.equal(await page.getByRole('tab',{name:'Tổng quan',exact:true}).getAttribute('aria-selected'),'true');
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log('PASS comparison: selection cap, dedup, scope warning, pagination, evidence dialog, stale rejection, selection/navigation races, keyboard, mobile/dark, zero writes');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
