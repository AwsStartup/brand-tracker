const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1050},reducedMotion:'reduce'}),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const id='11111111-1111-1111-1111-111111111111',rid='22222222-2222-2222-2222-222222222222';
 const topic={id,name:'Vận hành cửa hàng nhỏ',question:'Shop nhỏ gặp khó khăn gì khi xử lý đơn hàng?',mode:'feedback',focus:'Cửa hàng nhỏ',revision:1,savedAnswers:1};let topics=[topic],stale=false;
 const cite={contentId:'fixture:c1',postId:'fixture:p1',source:'reddit-archive',quote:'Mỗi tối tôi phải nhập lại đơn từ tin nhắn, thường sót vài đơn.',publishedUtc:'2026-10-10T12:00:00Z'};
 const answer={id:rid,status:'limited',overview:'Nhập đơn thủ công tạo khoảng trống trong đối soát bán hàng',plan:{scope:{mode:'feedback'}},coverage:{selectedPosts:3,sampledComments:42,availableComments:110,catalogPosts:8,availablePosts:25},findings:[{title:'Đơn hàng bị phân tán giữa nhiều kênh',observation:'Người bán mô tả việc nhập lại đơn và bỏ sót thông tin.',inference:'Có tín hiệu về nhu cầu hợp nhất thông tin đơn hàng.',hypothesis:'Một công cụ đối soát gọn có thể giảm thời gian; cần kiểm chứng.',validationStep:'Phỏng vấn 5 cửa hàng và đối chiếu quy trình thực tế.',evidence:[cite,{...cite,contentId:'fixture:c2',source:'youtube',quote:'Tôi cần kiểm tra lại từng tin nhắn trước khi đóng hàng.'}],counterEvidence:[{...cite,contentId:'fixture:c3',quote:'Shop tôi ít đơn nên bảng tính vẫn đủ dùng.'}]}],dataGaps:['Mẫu chưa đủ để kết luận mức sẵn sàng trả tiền.'],asOfUtc:'2026-10-11T03:00:00Z'};
 await page.route('**/api/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname;let json;
  if(req.method()!=='GET')writes.push(p);
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/account/csrf')json={token:'fixture-csrf'};
  else if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(['/api/research/audiences','/api/runs','/api/schedules'].includes(p))json=[];
  else if(p==='/api/account/research-topics')json=topics;
  else if(p.startsWith('/api/account/research-topics/')){
   if(req.method()==='PUT'){const v=req.postDataJSON();json={...v,id:p.split('/').pop(),savedAnswers:0,revision:1};topics.push(json);}
   else if(req.method()==='POST')return route.fulfill({status:204});
   else json={topic:topics.find(t=>t.id===p.split('/').pop()),entries:[{id:rid,question:topic.question,state:'Complete',createdUtc:answer.asOfUtc,canOpen:true}]};
  }
  else if(p==='/api/research/answers/'+rid){if(stale)return route.fulfill({status:409,json:{detail:'Bằng chứng đã thay đổi'}});json=answer;}
  else if(p==='/api/research/history')json={items:[{id:rid,question:'<img src=x onerror=alert(1)> Kết quả của tôi',canOpen:true}],total:1,nextOffset:null};
  else if(req.method()==='GET')json=[];else throw Error('Unexpected '+p);
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#research');await page.getByRole('heading',{name:answer.overview}).waitFor();
 assert.equal(await page.locator('.topic-kpi').count(),4);assert.equal(await page.locator('.topic-kpi strong').allTextContents().then(x=>x.join(',')),'1,3,3,42');
 assert.equal(await page.locator('[data-route=research]').getAttribute('aria-current'),'page');assert.equal(await page.title(),'BrandTracker · Theo dõi thương hiệu');
 await page.getByRole('tab',{name:'Phát hiện',exact:true}).click();await page.getByRole('button',{name:'Xem 2 dẫn chứng · 1 phản chứng'}).click();
 await page.getByRole('dialog').getByRole('button',{name:'Trái chiều',exact:true}).click();await page.getByRole('dialog').getByText('Shop tôi ít đơn nên bảng tính vẫn đủ dùng.').waitFor();
 await page.keyboard.press('Escape');assert.equal(await page.locator('dialog[open]').count(),0);
 await page.getByRole('tab',{name:'Phát hiện',exact:true}).focus();await page.keyboard.press('ArrowRight');assert.equal(await page.getByRole('tab',{name:'Bằng chứng',exact:true}).getAttribute('aria-selected'),'true');
 await page.getByRole('button',{name:'Thêm kết quả',exact:true}).click();await page.getByRole('dialog').getByText('<img src=x onerror=alert(1)> Kết quả của tôi',{exact:true}).waitFor();assert.equal(await page.locator('dialog img').count(),0);await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Nghiên cứu tiếp',exact:true}).click();assert.equal(await page.locator('#discovery-query').inputValue(),topic.question);assert.equal(writes.length,0);
 await page.locator('[data-route=research]').click();await page.getByRole('tab',{name:'Tổng quan',exact:true}).click();
 fs.mkdirSync('artifacts/ui-check/topic-studio',{recursive:true});await page.screenshot({path:'artifacts/ui-check/topic-studio/light.png',fullPage:true});
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');await page.screenshot({path:'artifacts/ui-check/topic-studio/dark.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'artifacts/ui-check/topic-studio/mobile.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1050});await page.getByRole('button',{name:'+ Tạo chủ đề',exact:true}).click();
 await page.getByLabel('Tên chủ đề',{exact:true}).fill('FPT Internet');await page.getByLabel('Câu hỏi trọng tâm',{exact:true}).fill('Người dùng gặp vấn đề gì về kết nối?');await page.getByLabel('Mục tiêu',{exact:true}).selectOption('feedback');await page.locator('dialog [name=focus]').fill('FPT Internet');await page.getByRole('button',{name:'Lưu chủ đề',exact:true}).click();await page.locator('.topic-toolbar h2').getByText('FPT Internet',{exact:true}).waitFor();
 assert.equal(writes.length,1);assert.ok(writes.every(p=>p.startsWith('/api/account/research-topics/')));
 stale=true;await page.getByRole('tab',{name:'Lịch sử',exact:true}).click();await page.getByRole('button',{name:/Đang xem|Mở dashboard/}).click();await page.locator('.topic-status').getByText(/Chọn kết quả khác/).waitFor();assert.equal(await page.locator('.topic-kpi').count(),0);
 await page.evaluate(a=>{a.usage={calls:0,inputTokens:0,outputTokens:0};window.businessSession={enabled:false,user:{id:'fixture-user',role:'Member'}};showPage('problems');window.renderResearchAnswer(a);},answer);
 await page.getByRole('button',{name:'Đối chiếu 2 dẫn chứng · 1 trái chiều',exact:true}).click();await page.getByRole('dialog').getByText(cite.quote,{exact:true}).waitFor();await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Lưu vào chủ đề nghiên cứu',exact:true}).click();await page.getByRole('dialog').getByRole('heading',{name:'Lưu kết quả vào chủ đề',exact:true}).waitFor();await page.keyboard.press('Escape');
 assert.equal(writes.length,1);
 assert.deepEqual(errors,[]);console.log('PASS topic tabs, dashboard counts, evidence modal, keyboard, create, safe text, mobile/dark, stale guard, no AI writes');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
