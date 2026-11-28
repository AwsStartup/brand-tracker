/* Reading tools use text nodes only; source text is never interpreted as HTML. */
function appendReadableText(host,text,className,limit=800){
  const body=el('p',text,className);body.dataset.originalText=text;host.append(body);
  if(text.length>limit||text.split('\n').length>8){
    body.classList.add('is-clamped');
    const toggle=el('button','Đọc đầy đủ','read-more');toggle.type='button';toggle.setAttribute('aria-expanded','false');
    toggle.onclick=()=>{const expanded=body.classList.toggle('is-expanded');body.classList.toggle('is-clamped',!expanded);toggle.textContent=expanded?'Thu gọn':'Đọc đầy đủ';toggle.setAttribute('aria-expanded',String(expanded));};
    host.append(toggle);
  }
  return body;
}

function makeThreadKiSymbol(name,paths=2,tone='primary',size='symbol-35px'){
  const sym=el('span',null,`symbol ${size} flex-shrink-0`);
  sym.setAttribute('aria-hidden','true');
  const lbl=el('span',null,`symbol-label bg-light-${tone} text-${tone}`);
  const ic=el('i',null,`ki-duotone ki-${name} fs-4 text-${tone}`);
  for(let i=1;i<=paths;i++)ic.append(el('span',null,`path${i}`));
  lbl.append(ic);sym.append(lbl);return sym;
}

function renderThreadOverview(data,id){
  const p=data.post,m=data.metrics,host=$('thread-body');host.replaceChildren();
  const title=p.title||((p.body||'').slice(0,140))||'Bài viết chưa có nội dung gốc';
  const titleEl=$('thread-title');
  titleEl.textContent=title.length>140?title.slice(0,140).trimEnd()+'…':title;
  titleEl.title=title;
  const symSlot=$('bt-cw-source-symbol');
  if(symSlot&&window.BrandTrackerMetronic?.makeSourceSymbol){
    symSlot.replaceChildren(window.BrandTrackerMetronic.makeSourceSymbol(p.source,'symbol-45px'));
  }

  /* Metronic Feeds Widget 2 Post Header (Author Avatar + Platform/Community Badges + Permalink CTA) */
  const feedHead=el('div',null,'bt-thread-feed-head d-flex flex-wrap align-items-center justify-content-between gap-3 pb-3 mb-3 border-bottom');
  const author=p.engagement?.authorName||p.author;
  const monogram=(String(author||p.community||p.source||'B').replace(/^@/,'').match(/[\p{L}\p{N}]/u)?.[0]||'B').toLocaleUpperCase('vi');
  const authorRow=el('div',null,'d-flex align-items-center gap-3 min-w-0');
  const avatar=el('span',null,'symbol symbol-40px symbol-circle flex-shrink-0');
  avatar.setAttribute('aria-hidden','true');
  avatar.append(el('span',monogram,'symbol-label bg-light-primary text-primary fw-bolder fs-6'));
  const metaCol=el('div',null,'min-w-0');
  const meta=el('div',null,'thread-post-meta d-flex flex-wrap align-items-center gap-2');
  const srcLabel=p.source==='fixture'?'MÔ PHỎNG':p.source?.toUpperCase();
  if(srcLabel)meta.append(el('span',srcLabel,'badge badge-light-primary fw-bold'));
  if(author)meta.append(el('strong',author,'fs-6 fw-bold'));
  if(p.community)meta.append(el('span',p.community,'badge badge-light fw-semibold'));
  if(p.topic)meta.append(el('span',p.topic,'badge badge-light-info fw-semibold'));
  const dates=el('div',null,'thread-post-dates text-muted fs-8 d-flex flex-wrap gap-3 mt-1');
  for(const [label,value]of [['Đăng',p.createdUtc],['Thu thập',p.retrievedUtc],['Quan sát nguồn',p.sourceObservedUtc]]){
    if(value&&(label!=='Quan sát nguồn'||value!==p.retrievedUtc))dates.append(el('span',label+': '+conversationDate(value,true)));
  }
  metaCol.append(meta,dates);
  authorRow.append(avatar,metaCol);
  feedHead.append(authorRow);
  if(p.permalink){
    const origLink=sourceLink(p.permalink,'Mở bài gốc ↗');
    origLink.classList.add('btn','btn-sm','bt-btn-soft-primary','fw-bold');
    feedHead.append(origLink);
  }
  host.append(feedHead);

  if(p.body!=null&&p.body!=='')appendReadableText(host,p.body,'thread-original-text',1200);
  else host.append(el('p',p.availability&&p.availability!=='Available'?'Nội dung bài không còn khả dụng.':'Nguồn chưa cung cấp nội dung bài gốc. Bình luận bên dưới là phần đã thu thập được.','thread-content-missing'));

  if(p.engagement)host.append(renderEngagement(p.engagement,{details:true,postId:id,contentId:p.id}));
  else if(p.sourceScore!=null||p.reportedComments!=null){
    const metrics={};if(p.sourceScore!=null)metrics[p.source==='facebook'?'reactions':['youtube','tiktok','threads'].includes(p.source)?'likes':'score']={count:p.sourceScore};
    if(p.reportedComments!=null)metrics.comments={count:p.reportedComments};
    host.append(renderEngagement({metrics,reactions:[]},{details:true,postId:id,contentId:p.id}));
  }

  $('thread-coverage').textContent=`${conversationNumber(data.totalComments??m.comments)} bình luận trong kho${p.reportedComments!=null?' / '+conversationNumber(p.reportedComments)+' nguồn báo':''}${data.truncated?' · trình đọc giới hạn 5.000 bình luận':''}`;
  const metrics=$('metrics');metrics.replaceChildren();
  const metricSpecs=[
    ['Bình luận',m.comments,'messages',5,'primary'],
    ['Tác giả đã biết',m.knownParticipants,'profile-user',4,'info'],
    ['Trả lời',m.replies,'arrow-right-left',2,'success'],
    ['Chưa rõ cha',m.unresolvedParents,'question-2',3,'warning']
  ];
  for(const [name,value,icName,icPaths,tone]of metricSpecs){
    if(value==null)continue;
    const metric=el('div',null,'metric bt-thread-stat-card border border-dashed rounded p-3 d-flex align-items-center justify-content-between gap-2');
    const txtWrap=el('div');
    const valNode=el('strong',conversationNumber(value),'d-block fs-4 fw-bolder lh-1 mb-1');
    txtWrap.append(valNode,el('span',name,'text-muted fs-8 fw-semibold d-block'));
    metric.append(txtWrap,makeThreadKiSymbol(icName,icPaths,tone,'symbol-30px'));
    metrics.append(metric);
    window.BrandTrackerMetronic?.animateCountUp?.(valNode,value,conversationNumber(value));
  }

  const opsWrap=el('div',null,'bt-thread-ops-row d-grid gap-2 pt-3 mt-3 border-top');
  const details=el('details',null,'thread-collection-details');details.append(el('summary','Thông số & tình trạng thu thập'));
  const content=el('div');details.append(content);opsWrap.append(details);
  window.mountThreadRefresh?.(opsWrap,p,id);
  host.append(opsWrap);
  let loaded=false,loading=false;
  const load=async()=>{
    if(loading||loaded)return;loading=true;content.textContent='Đang tải thông số…';content.setAttribute('aria-busy','true');
    try{
      const statistics=await api('/api/threads/'+encodeURIComponent(id)+'/statistics');
      if(!details.isConnected)return;
      content.replaceChildren(conversationStatistics(statistics));loaded=true;
    }catch(e){
      if(!details.isConnected)return;const retry=el('button','Thử tải thông số lại','secondary');retry.type='button';retry.onclick=load;
      const error=el('p',e.message,'comment-error');error.setAttribute('role','alert');content.replaceChildren(error,retry);
    }finally{loading=false;content.removeAttribute('aria-busy');}
  };
  details.addEventListener('toggle',()=>{if(details.open)load();});
}

function createCommentTools(list){
  const element=el('div',null,'comment-tools card card-flush mb-3'),bodyWrap=el('div',null,'card-body py-2 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2');
  const label=el('label',null,'bt-comment-search-label d-flex align-items-center gap-2 flex-grow-1 mb-0');
  const searchSym=makeThreadKiSymbol('magnifier',2,'primary','symbol-30px');
  const lblTxt=el('span','Tìm bình luận','fw-bold fs-8 text-nowrap');
  const input=el('input');
  input.type='search';input.maxLength=120;input.className='form-control form-control-sm form-control-solid flex-grow-1';input.placeholder='Nhập từ hoặc cụm từ để highlight…';input.setAttribute('aria-label','Tìm trong bình luận đã tải');
  label.append(searchSym,lblTxt,input);
  const status=el('span',null,'comment-match-status badge badge-light fw-semibold');status.setAttribute('role','status');
  const prev=el('button','↑','secondary bt-compact-btn'),next=el('button','↓','secondary bt-compact-btn'),clear=el('button','Xóa','secondary bt-compact-btn');
  for(const [button,title]of [[prev,'Kết quả trước'],[next,'Kết quả sau'],[clear,'Xóa highlight']]){button.type='button';button.setAttribute('aria-label',title);}
  const actions=el('div',null,'comment-find-actions d-flex align-items-center gap-1');actions.append(status,prev,next,clear);
  bodyWrap.append(label,actions);element.append(bodyWrap);
  let matches=[],current=-1;
  const select=delta=>{
    if(!matches.length)return;
    matches[current]?.classList.remove('is-current');current=current<0?(delta<0?matches.length-1:0):(current+delta+matches.length)%matches.length;
    const mark=matches[current];mark.classList.add('is-current');mark.closest('.comment').focus({preventScroll:true});mark.scrollIntoView({block:'center',behavior:'instant'});
    status.textContent=`${current+1} / ${matches.length} vị trí · ${list.children.length} bình luận đã tải`;
  };
  const update=()=>{
    const query=input.value.trim().toLocaleLowerCase('vi-VN');matches=[];current=-1;
    for(const body of list.querySelectorAll('.comment-body')){
      const text=body.dataset.originalText;body.replaceChildren();
      if(!query){body.textContent=text;body.classList.remove('has-highlights');continue;}
      const normalized=text.toLocaleLowerCase('vi-VN');let start=0,index;
      while((index=normalized.indexOf(query,start))>=0){
        body.append(document.createTextNode(text.slice(start,index)));const mark=el('mark',text.slice(index,index+query.length));body.append(mark);matches.push(mark);start=index+query.length;
      }
      body.append(document.createTextNode(text.slice(start)));body.classList.toggle('has-highlights',body.querySelector('mark')!==null);
    }
    prev.disabled=next.disabled=matches.length===0;clear.hidden=!query;
    status.textContent=query?`${matches.length} vị trí · ${list.children.length} bình luận đã tải`:`${list.children.length} bình luận đã tải`;
  };
  input.oninput=update;input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();select(e.shiftKey?-1:1);}if(e.key==='Escape'){input.value='';update();}};
  prev.onclick=()=>select(-1);next.onclick=()=>select(1);clear.onclick=()=>{input.value='';update();input.focus();};
  update();return {element,update};
}

$('conversation-sort').onchange=()=>{page=1;perform(search);};
