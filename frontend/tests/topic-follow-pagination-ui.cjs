const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1200,height:900},reducedMotion:'reduce'}),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const id='11111111-1111-1111-1111-111111111111',other='22222222-2222-2222-2222-222222222222';
 const topics=[{id,name:'FPT',question:'Khách hàng gặp vấn đề gì?',mode:'feedback',focus:'FPT',revision:1,savedAnswers:0},{id:other,name:'Nông nghiệp',question:'Chi phí nào đang tăng?',mode:'startup',focus:'Phân bón',revision:1,savedAnswers:0}];
 const path='/api/account/research-topics/'+id+'/follow';
 const cycles=Array.from({length:45},(_,i)=>({runId:'cycle-'+i,state:'Complete',createdUtc:'2026-10-11T09:00:00Z',completedUtc:'2026-10-11T09:01:00Z',readUtc:null,newPosts:1,changedPosts:0,posts:[{id:'youtube:'+i,title:'Bài '+i,source:'youtube'}]}));
 let fail=false,failFilter=false,delay=false,release,requested;const reads=[];
 await page.route('**/api/**',async route=>{const req=route.request(),url=new URL(req.url()),p=url.pathname;let json;
  if(req.method()!=='GET')writes.push(p);
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/account/csrf')json={token:'fixture'};
  else if(p==='/api/status')json={sources:[],intelligence:{configured:false}};
  else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/account/research-topics')json=topics;
  else if(p.endsWith('/watch-draft'))json={draft:null,platforms:[]};
  else if(p.endsWith('/follow')){
   const before=url.searchParams.get('before'),filter=url.searchParams.get('filter')||'all';reads.push({p,before,filter});
   if(fail&&before||failFilter&&filter==='changes')return route.fulfill({status:503,json:{error:'Tạm lỗi tải lịch sử'}});
   const start=before?cycles.findIndex(c=>c.runId===before)+1:0;
   let remaining=p===path?cycles.slice(start):[];if(filter==='unread')remaining=remaining.filter(c=>!c.readUtc);
   json={follow:null,rollingCredits:0,unread:cycles.filter(c=>!c.readUtc).length,cycles:remaining.slice(0,20),nextBefore:remaining.length>20?remaining[19].runId:null,jobsEnabled:true,emailReady:false,emailAvailable:false};
   if(delay&&p===path&&before){requested?.();await new Promise(r=>release=r);}
  }
  else if(p.endsWith('/read')){const run=p.split('/').at(-2);cycles.find(c=>c.runId===run).readUtc=new Date().toISOString();return route.fulfill({status:204});}
  else if(p.startsWith('/api/account/research-topics/'))json={topic:topics.find(t=>p.endsWith(t.id)),entries:[]};
  else json=[];
  await route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#research');await page.locator('.topic-toolbar h2').getByText('FPT',{exact:true}).waitFor();
 await page.getByRole('tab',{name:'Theo dõi',exact:true}).click();const host=page.locator('.topic-follow');await host.getByRole('button',{name:'YouTube · Bài 0',exact:true}).waitFor();
 assert.equal(await host.locator('.topic-follow-event').count(),20);assert.equal(writes.length,0);
 failFilter=true;await host.getByLabel('Lọc lịch theo dõi',{exact:true}).selectOption('changes');await host.getByText('Tạm lỗi tải lịch sử',{exact:true}).waitFor();assert.equal(await host.getByLabel('Lọc lịch theo dõi',{exact:true}).inputValue(),'all');assert.equal(await host.locator('.topic-follow-event').count(),20);failFilter=false;
 fail=true;await host.getByRole('button',{name:'Cũ hơn',exact:true}).click();await host.getByText('Tạm lỗi tải lịch sử',{exact:true}).waitFor();assert.equal(await host.getByRole('button',{name:'YouTube · Bài 0',exact:true}).count(),1);
 fail=false;await host.getByRole('button',{name:'Cũ hơn',exact:true}).click();await host.getByRole('button',{name:'YouTube · Bài 20',exact:true}).waitFor();assert.equal(await host.locator('.topic-follow-event').count(),20);
 await host.getByRole('button',{name:'Đánh dấu đã đọc',exact:true}).first().click();await host.getByRole('heading',{name:'Thông báo & lịch chạy · 44 chưa đọc',exact:true}).waitFor();assert.equal(await host.getByRole('button',{name:'YouTube · Bài 20',exact:true}).count(),1);assert.equal(reads.at(-1).before,'cycle-19');
 await host.getByRole('button',{name:'Cũ hơn',exact:true}).click();await host.getByRole('button',{name:'YouTube · Bài 40',exact:true}).waitFor();assert.equal(await host.locator('.topic-follow-event').count(),5);assert.equal(await host.getByRole('button',{name:'Cũ hơn',exact:true}).isDisabled(),true);
 await host.getByRole('button',{name:'Mới hơn',exact:true}).click();await host.getByRole('button',{name:'YouTube · Bài 20',exact:true}).waitFor();
 await host.getByLabel('Lọc lịch theo dõi',{exact:true}).selectOption('unread');await host.getByRole('button',{name:'YouTube · Bài 0',exact:true}).waitFor();assert.equal(reads.at(-1).before,null);assert.equal(reads.at(-1).filter,'unread');
 await host.getByRole('button',{name:'Cũ hơn',exact:true}).click();await host.getByRole('button',{name:'YouTube · Bài 21',exact:true}).waitFor();
 await host.getByRole('button',{name:'Mới nhất',exact:true}).click();await host.getByRole('button',{name:'YouTube · Bài 0',exact:true}).waitFor();
 delay=true;const pending=new Promise(r=>requested=r);await host.getByRole('button',{name:'Cũ hơn',exact:true}).click();await pending;
 await page.locator('.topic-choice').filter({hasText:'Nông nghiệp'}).click();await page.locator('.topic-toolbar h2').getByText('Nông nghiệp',{exact:true}).waitFor();await host.getByText('Chưa có lượt theo dõi. Lịch chỉ chạy sau khi bạn bấm bật.',{exact:true}).waitFor();
 const response=page.waitForResponse(r=>new URL(r.url()).pathname===path);release();await response;assert.equal(await host.locator('.topic-follow-event').count(),0);
 assert.equal(writes.length,1);assert.deepEqual(errors,[]);
 console.log('PASS follow history: bounded pages, retry keeps rows, mark-read stays on page, filters, back/latest, late response after topic switch, one explicit write');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
