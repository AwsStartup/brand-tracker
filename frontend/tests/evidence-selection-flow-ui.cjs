const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const brand='00000000-0000-0000-0000-000000000001',otherBrand='00000000-0000-0000-0000-000000000003',snapshot='00000000-0000-0000-0000-000000000002';
const post={id:'p',source:'youtube',title:'MÔ PHỎNG · AWS hỗ trợ',body:'Bài gốc để xác nhận ngữ cảnh.',availability:'Available',createdUtc:'2026-11-01T00:00:00Z'};
const rows=Array.from({length:60},(_,i)=>({id:'c'+i,author:'Khách mô phỏng '+i,text:'Phản hồi mô phỏng '+i+' <img src=x onerror=alert(1)>',revision:0,sourceRevision:'A'.repeat(64),decision:i===0?'Include':'NeedsReview',relevance:i===0?'Relevant':'Uncertain',sentiment:'Unknown',intent:'Unknown',aspect:'',tags:[],note:'',origin:'source',stale:false}));
const n=(id,kind,contentId,postId,label)=>({id,kind,contentId,postId,label,source:'youtube',strength:40,topics:[],categories:[],audiences:[],stances:[],sentiments:[],signals:[],reasons:[],contextComplete:true});
const nodes=[n('p','Post','p','p',post.title),n('c55','Comment','c55','p','Đã chọn 55'),n('c56','Comment','c56','p','Đã chọn 56'),n('problem55','Problem','c55','p','Vấn đề cùng phản hồi 55'),n('q','Post','q','q','Bài mô phỏng khác'),n('q1','Comment','q1','q','Phản hồi khác bài')];
const graph={nodes,edges:[{from:'c55',to:'p',type:'REPLIES_TO',evidence:[]},{from:'c56',to:'p',type:'REPLIES_TO',evidence:[]},{from:'problem55',to:'c55',type:'SUPPORTED_BY',evidence:[]},{from:'q1',to:'q',type:'REPLIES_TO',evidence:[]}],status:'NotAnalyzed',shownComments:3,availableComments:3,shownProblems:1,availableProblems:1,truncated:false};

(async()=>{const browser=await chromium.launch({headless:true});try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[],writes=[],previews=[],snapshots=[],answers=[],reads=[];
  page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
  let ignoreSelection=false,heldId=null,releaseHeld,heldRequested=false;
  const counts=items=>({included:items.filter(r=>r.decision==='Include'&&r.relevance==='Relevant').length,excluded:items.filter(r=>r.decision==='Exclude').length,needsReview:items.filter(r=>r.decision==='NeedsReview'||r.decision==='Include'&&r.relevance!=='Relevant').length,stale:items.filter(r=>r.stale).length});
  await page.route('**/api/**',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;let json=[];
    if(path==='/api/account/me')return route.fulfill({status:503,json:{}});
    if(path==='/api/status')json={sources:[],intelligence:{configured:true}};
    else if(path==='/api/account/csrf')json={token:'fixture'};
    else if(path==='/api/search')json={items:[],total:0};
    else if(path==='/api/crm/brands')json=[{id:brand,name:'AWS mô phỏng'},{id:otherBrand,name:'Thương hiệu mô phỏng B'}];
    else if(path.endsWith('/comments'))json={post,metrics:{comments:60,knownParticipants:60,replies:0,unresolvedParents:0},comments:rows.slice(0,50).map(r=>({comment:{id:r.id,body:r.text,author:r.author,parentId:'p',parentState:'RootPost'}})),offset:0,totalComments:60,nextOffset:50};
    else if(path.endsWith('/intelligence'))json={status:'NotAnalyzed',problems:[]};
    else if(path.endsWith('/problem-graph'))json={nodes:[],edges:[]};
    else if(path.endsWith('/comment-quality'))json={concreteCandidates:60,observed:60,contextMissing:0,repeatedComments:0,items:[]};
    else if(path==='/api/threads/p/review'){
      if(req.method()==='PUT'){
        const input=req.postDataJSON();writes.push(input);
        input.changes.forEach(change=>{const index=rows.findIndex(r=>r.id===change.id);assert.ok(index>=0);rows[index]={...rows[index],...change,revision:rows[index].revision+1,origin:'human'};});json={replayed:false};
      }else{
        const ids=url.searchParams.getAll('contentId'),scoped=ids.length>0&&!ignoreSelection;
        reads.push({ids,brandId:url.searchParams.get('brandId')});
        const items=scoped?rows.filter(r=>ids.includes(r.id)):rows,offset=Number(url.searchParams.get('offset')||0);
        json={rows:items.slice(offset,offset+50),total:items.length,availableComments:60,selectionIds:scoped?[...ids].sort():null,counts:counts(items)};
        if(ids.includes(heldId)){heldRequested=true;heldId=null;await new Promise(resolve=>releaseHeld=resolve);}
      }
    }
    else if(path==='/api/threads/p/review/preview'){
      const ids=url.searchParams.getAll('contentId');previews.push(ids);
      json={hash:'selected-preview',anchors:ids.length,items:ids.map(contentId=>({contentId,contextOnly:false})),context:[{id:'p',kind:'Post',text:post.body,contextOnly:true}]};
    }
    else if(path==='/api/threads/p/review/snapshots'){snapshots.push(req.postDataJSON());json={id:snapshot,anchors:snapshots.at(-1).anchorIds?.length||0,expiresUtc:'2026-12-01T00:00:00Z'};}
    else if(path==='/api/research/answers'){answers.push(req.postDataJSON());json={status:'insufficient',overview:'Chưa đủ bằng chứng.',coverage:{sampledComments:1,availableComments:60},usage:{calls:0},findings:[],dataGaps:[]};}
    await route.fulfill({json});
  });
  await page.goto(process.env.BRANDTRACKER_TEST_BASE||'http://127.0.0.1:5191');await page.waitForFunction(()=>window.EvidenceSelectionView&&window.ThreadEvidenceWorkspace);
  await page.evaluate(g=>{businessSession={enabled:true,user:{id:'fixture-actor',role:'Member'}};showPage('graph');$('graph-empty').hidden=true;renderEvidenceGraph(g,'p');},graph);
  await page.getByRole('button',{name:'Phòng lab',exact:true}).click();const lab=page.locator('.bt-graph-lab');
  await lab.locator('.bt-lab-tree details').evaluateAll(items=>items.forEach(e=>e.open=true));
  for(const label of [/Bình luận \/ reply · Đã chọn 55/,/Bình luận \/ reply · Đã chọn 56/,/Vấn đề AI · Vấn đề cùng phản hồi 55/,/Bình luận \/ reply · Phản hồi khác bài/]){
    await lab.getByRole('tab',{name:'Khám phá',exact:true}).click();await lab.getByRole('button',{name:label}).click();await lab.getByRole('button',{name:'Ghim đối chiếu',exact:true}).click();
  }
  assert.equal(await lab.locator('.bt-lab-pin').count(),4);
  assert.equal(await lab.getByRole('button',{name:'Sàng lọc 2 phản hồi đã ghim · bài 1',exact:true}).count(),1);
  assert.equal(await lab.getByRole('button',{name:'Sàng lọc 1 phản hồi đã ghim · bài 2',exact:true}).count(),1);
  assert.equal(writes.length,0,'Ghim không tự duyệt nhãn');
  await lab.getByRole('button',{name:'Sàng lọc 2 phản hồi đã ghim · bài 1',exact:true}).click();
  const banner=page.locator('.bt-evidence-selection'),review=page.locator('.bt-feedback-review'),thread=page.locator('#thread');
  const waitScope=async(ids)=>{
    await page.waitForFunction(ids=>{const r=ThreadEvidenceWorkspace.reviewState('p');return r?.rows.length===ids.length&&r.rows.every(row=>ids.includes(row.id))&&!document.querySelector('.bt-feedback-review .bt-busy-banner:not([hidden])');},ids);
  };
  await waitScope(['c55','c56']);assert.deepEqual(reads.at(-1).ids,['c55','c56']);assert.equal(writes.length,0);assert.match(await banner.innerText(),/Đã tải 2\/2/);
  assert.equal(await review.getByRole('button',{name:'Chốt bằng chứng đã duyệt',exact:true}).isDisabled(),true);
  assert.equal(await review.locator('#bt-row-dec-c0').count(),0,'Không nạp phản hồi đã duyệt ngoài tập');
  await banner.locator('summary').click();assert.equal(await banner.locator('li').count(),2);assert.equal(await banner.locator('img').count(),0);
  async function decide(id,decision){
    await review.getByRole('combobox',{name:'Quyết định kiểm duyệt cho hàng '+id,exact:true}).selectOption(decision);
    if(decision==='Include')await review.locator('#bt-row-rel-'+id).selectOption('Relevant');
    await review.getByRole('button',{name:'Lưu thay đổi cho phản hồi mã '+id,exact:true}).click();
    await waitScope(['c55','c56']);await page.waitForFunction(id=>ThreadEvidenceWorkspace.reviewState('p').rows.find(r=>r.id===id).decision!=='NeedsReview',id);
  }
  await decide('c55','Include');assert.equal(await review.getByRole('button',{name:'Chốt bằng chứng đã duyệt',exact:true}).isDisabled(),true);
  await decide('c56','Exclude');await review.getByRole('button',{name:'Chốt bằng chứng đã duyệt',exact:true}).click();
  await page.locator('.bt-review-confirmation h3').waitFor();assert.deepEqual(previews,[['c55']]);
  assert.equal(await page.getByRole('button',{name:'Chốt bằng chứng đã xác nhận',exact:true}).isDisabled(),true);
  await page.locator('.bt-review-confirmation summary').click();await page.locator('.bt-review-confirmation input[type=checkbox]').check();
  await page.getByRole('button',{name:'Chốt bằng chứng đã xác nhận',exact:true}).click();await page.waitForFunction(()=>ThreadEvidenceWorkspace.snapshot('p'));
  assert.deepEqual(snapshots[0].anchorIds,['c55']);assert.deepEqual(snapshots[0].approvedContextIds,['p']);assert.equal(snapshots[0].brandId,brand);
  await thread.getByRole('tab',{name:'Phân tích',exact:true}).click();const submit=thread.getByRole('button',{name:'Tổng hợp bài này',exact:true});
  await page.waitForFunction(()=>!document.querySelector('#thread-reviewed-synthesis button[type=submit]').disabled);await submit.click();
  await page.waitForFunction(()=>document.querySelector('.thread-synthesis-result')?.textContent.includes('Chưa đủ bằng chứng'));
  assert.equal(answers.length,1);assert.equal(answers[0].question.reviewSnapshotId,snapshot);assert.equal(answers[0].question.focus,'AWS mô phỏng');assert.deepEqual(answers[0].question.postIds,['p']);
  await thread.getByRole('tab',{name:'Sàng lọc',exact:true}).click();await banner.getByRole('button',{name:'Mở toàn bộ bài',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.bt-evidence-selection').hidden&&ThreadEvidenceWorkspace.reviewState('p')?.rows.length===50);
  assert.deepEqual(reads.at(-1).ids,[]);assert.equal(await page.evaluate(()=>ThreadEvidenceWorkspace.snapshot('p')),null);

  // Reload errors must disable snapshot even when old approved rows are still visible.
  await page.evaluate(()=>ThreadEvidenceWorkspace.openSelection('p',['c55']));await waitScope(['c55']);
  assert.equal(await review.getByRole('button',{name:'Chốt bằng chứng đã duyệt',exact:true}).isDisabled(),false);
  ignoreSelection=true;await review.getByRole('button',{name:'Làm mới danh sách phản hồi',exact:true}).click();await banner.getByRole('alert').waitFor();
  assert.equal(await review.getByRole('button',{name:'Chốt bằng chứng đã duyệt',exact:true}).isDisabled(),true);
  const contrasts=[];
  for(const theme of ['light','dark']){
    await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
    await page.waitForFunction(theme=>getComputedStyle(document.querySelector('.bt-evidence-selection')).backgroundColor===(theme==='dark'?'rgb(19, 23, 34)':'rgb(255, 255, 255)'),theme);
    contrasts.push(await banner.evaluate(e=>{
      const lum=color=>{const channels=color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;};
      const bg=lum(getComputedStyle(e).backgroundColor),text=lum(getComputedStyle(e.querySelector('[role=alert]')).color);return (Math.max(bg,text)+.05)/(Math.min(bg,text)+.05);
    }));
  }
  assert.ok(contrasts.every(r=>r>=4.5),JSON.stringify(contrasts));await page.evaluate(()=>document.documentElement.dataset.theme='light');
  ignoreSelection=false;await banner.getByRole('button',{name:'Tải lại tập đã chọn',exact:true}).click();await waitScope(['c55']);

  // Older scopes and brands finish after the new reader and cannot repaint it.
  heldId='c57';await page.evaluate(()=>ThreadEvidenceWorkspace.openSelection('p',['c57']));
  await page.waitForTimeout(50);assert.equal(heldRequested,true);
  await page.evaluate(()=>ThreadEvidenceWorkspace.openSelection('p',['c58']));await waitScope(['c58']);releaseHeld();
  await page.waitForResponse(r=>r.url().includes('contentId=c57'));await page.waitForTimeout(100);await waitScope(['c58']);
  assert.equal(await banner.locator('li').filter({hasText:/c57:/}).count(),0);
  await review.getByRole('combobox',{name:'Chọn thương hiệu để kiểm duyệt',exact:true}).selectOption(otherBrand);
  await page.waitForFunction(brandId=>ThreadEvidenceWorkspace.reviewState('p')?.brandId===brandId,otherBrand);await waitScope(['c58']);assert.equal(reads.at(-1).brandId,otherBrand);

  // A stale backend that ignores selection must fail closed, with an explicit retry.
  ignoreSelection=true;await page.evaluate(()=>ThreadEvidenceWorkspace.openSelection('p',['c59']));
  await banner.getByRole('alert').waitFor();assert.match(await banner.getByRole('alert').innerText(),/chưa khớp tập đã chọn/);
  assert.equal(await review.getByRole('button',{name:'Chốt bằng chứng đã duyệt',exact:true}).isDisabled(),true);
  assert.equal(await page.evaluate(()=>ThreadEvidenceWorkspace.reviewState('p').rows.length),0);assert.equal(snapshots.length,1);
  ignoreSelection=false;await banner.getByRole('button',{name:'Tải lại tập đã chọn',exact:true}).click();await waitScope(['c59']);

  // Account changes cannot reuse the in-memory snapshot or selection state.
  assert.equal(await page.evaluate(()=>{businessSession.user.id='different-actor';return ThreadEvidenceWorkspace.reviewState('p');}),null);
  await page.evaluate(()=>{businessSession.user.id='fixture-actor';});
  const dir='artifacts/evidence-selection-ui';fs.mkdirSync(dir,{recursive:true});
  await page.screenshot({path:dir+'/selected-desktop.png',fullPage:true});
  await page.evaluate(()=>document.documentElement.dataset.theme='dark');
  await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
  await banner.locator('summary').focus();await page.keyboard.press('Enter');await page.screenshot({path:dir+'/selected-mobile-dark.png',fullPage:true});
  const layout=await banner.evaluate(e=>({width:e.getBoundingClientRect().width,scroll:e.scrollWidth,client:e.clientWidth,bg:getComputedStyle(e).backgroundColor,text:getComputedStyle(e.querySelector('p')).color}));
  assert.ok(layout.scroll<=layout.client+1,JSON.stringify(layout));assert.ok(layout.width<=390);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const compact=await review.evaluate(root=>({titleBasis:getComputedStyle(root.querySelector('.bt-title-area')).flexBasis,searchBasis:getComputedStyle(root.querySelector('.bt-search-wrapper')).flexBasis,searchHeight:root.querySelector('.bt-search-wrapper').offsetHeight,minButton:Math.min(...[...root.querySelectorAll('button:not([hidden])')].filter(e=>e.offsetHeight).map(e=>e.offsetHeight))}));
  assert.equal(compact.titleBasis,'auto');assert.equal(compact.searchBasis,'auto');assert.ok(compact.searchHeight<100,JSON.stringify(compact));assert.ok(compact.minButton>=44,JSON.stringify(compact));
  assert.deepEqual(errors,[]);assert.equal(writes.length,2);console.log('PASS exact pinned selection: grouping/dedupe, >50 offset, manual decisions, exclude, context approval, snapshot/AI scope, reset, stale response, brand/account isolation, fail-closed/retry, XSS, desktop/mobile dark. '+JSON.stringify({layout,compact,errorContrast:contrasts}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
