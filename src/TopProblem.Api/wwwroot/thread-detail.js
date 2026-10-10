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

function renderThreadOverview(data,id){
  const p=data.post,m=data.metrics,host=$('thread-body');host.replaceChildren();
  const title=p.title||((p.body||'').slice(0,140))||'Bài viết chưa có nội dung gốc';
  $('thread-title').textContent=title.length>180?title.slice(0,180)+'…':title;
  const meta=el('div',null,'thread-post-meta');
  const author=p.engagement?.authorName||p.author;
  for(const value of [p.source==='fixture'?'MÔ PHỎNG':p.source?.toUpperCase(),author,p.community,p.topic])if(value)meta.append(el('span',value));
  if(p.permalink)meta.append(sourceLink(p.permalink,'Mở bài gốc ↗'));
  host.append(meta);
  const dates=el('div',null,'thread-post-dates');
  for(const [label,value]of [['Đăng',p.createdUtc],['Thu thập',p.retrievedUtc],['Quan sát nguồn',p.sourceObservedUtc]]){
    if(value&&(label!=='Quan sát nguồn'||value!==p.retrievedUtc))dates.append(el('span',label+': '+conversationDate(value,true)));
  }
  host.append(dates);
  window.mountThreadRefresh?.(host,p,id);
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
  for(const [name,value]of [['Bình luận',m.comments],['Tác giả đã biết',m.knownParticipants],['Trả lời',m.replies],['Chưa rõ cha',m.unresolvedParents]]){
    if(value==null)continue;const metric=el('div',null,'metric');metric.append(el('strong',conversationNumber(value)),el('span',name));metrics.append(metric);
  }
  const details=el('details',null,'thread-collection-details');details.append(el('summary','Thông số & tình trạng thu thập'));
  const content=el('div');details.append(content);host.append(details);let loaded=false,loading=false;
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
  const element=el('div',null,'comment-tools'),label=el('label','Tìm trong bình luận đã tải'),input=el('input');
  input.type='search';input.maxLength=120;input.placeholder='Nhập từ hoặc cụm từ để highlight';input.setAttribute('aria-label','Tìm trong bình luận đã tải');label.append(input);
  const status=el('span',null,'comment-match-status');status.setAttribute('role','status');
  const prev=el('button','↑','secondary'),next=el('button','↓','secondary'),clear=el('button','Xóa','secondary');
  for(const [button,title]of [[prev,'Kết quả trước'],[next,'Kết quả sau'],[clear,'Xóa highlight']]){button.type='button';button.setAttribute('aria-label',title);}
  const actions=el('div',null,'comment-find-actions');actions.append(status,prev,next,clear);element.append(label,actions);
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
