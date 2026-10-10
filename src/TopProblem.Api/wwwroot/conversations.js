/* Article-first library and genuinely paged, score-ranked comment branches. */
window.ThreadReader = {
  fetch(id, offset=0, focus) {
    const query=new URLSearchParams({offset,pageSize:50});if(focus)query.set('focus',focus);
    return api('/api/threads/'+encodeURIComponent(id)+'/comments?'+query);
  },
  mount(host,id,initial) {
    let version=0,disposed=false,next=null,loaded=0,start=0;
    const seen=new Set(),list=el('div',null,'comment-tree'),footer=el('div',null,'comment-pagination');
    const status=el('p',null,'hint'),more=el('button','Xem thêm 50 bình luận','secondary'),error=el('p',null,'comment-error');
    status.setAttribute('role','status');error.setAttribute('role','alert');more.type='button';
    const tools=createCommentTools(list);
    footer.append(status,more,error);host.replaceChildren(tools.element,list,footer);
    const jump=async parent=>{
      const existing=[...list.children].find(n=>n.dataset.commentId===parent);
      if(existing){existing.focus({preventScroll:true});existing.scrollIntoView({block:'center',behavior:'instant'});return;}
      await load(0,parent,true);
    };
    const append=data=>{
      start=loaded?start:(data.offset||0);
      for(const item of data.comments){
        const c=item.comment||item;if(seen.has(c.id))continue;seen.add(c.id);loaded++;
        const depth=item.displayDepth??Math.max(0,(c.depth||1)-1);
        const node=el('article',null,'comment');node.id=(host.id==='thread-comments'?'comment-':'library-comment-')+c.id;node.dataset.commentId=c.id;node.tabIndex=-1;
        node.style.setProperty('--comment-depth',Math.min(depth,6));node.dataset.depth=depth;
        const meta=el('div',null,'comment-meta');meta.append(el('strong',c.engagement?.authorName||c.author||'Không rõ tác giả'));
        if(!c.engagement&&c.score!=null)meta.append(el('span',`↑ ${c.score.toLocaleString('vi-VN')}`, 'comment-score'));
        else if(!c.engagement&&c.youTube?.likes)meta.append(el('span',c.youTube.likes+' lượt thích','comment-score'));
        if(c.createdUtc){const date=el('time',conversationDate(c.createdUtc));date.title=conversationDate(c.createdUtc,true);meta.append(date);}
        if(c.permalink){const link=sourceLink(c.permalink,'Nguồn ↗');link.classList.add('comment-source');meta.append(link);}
        node.append(meta);
        if(c.parentId&&c.parentId!==id){
          const parent=el('button',`↳ Trả lời ${item.parentAuthor||'bình luận cha'}`,'comment-parent');parent.type='button';
          if(c.parentState==='Missing'){parent.disabled=true;parent.textContent='↳ Bình luận cha chưa được thu thập';}
          else parent.onclick=()=>perform(()=>jump(c.parentId));node.append(parent);
        }
        if(depth>6)node.append(el('span',`Nhánh cấp ${depth+1}`,'hint'));
        appendReadableText(node,c.body??'[Nội dung không còn khả dụng]','comment-body',600);
        if(c.engagement)node.append(renderEngagement(c.engagement,{details:true,postId:id,contentId:c.id}));
        list.append(node);
      }
      next=data.nextOffset??null;more.hidden=next===null;more.disabled=false;
      status.textContent=loaded?`Đang hiển thị ${start+1}–${start+loaded} / ${data.totalComments??data.metrics?.comments??loaded} bình luận${data.truncated?' · phạm vi tối đa 5.000 bình luận đã tải':''}`:'Chưa có bình luận được thu thập.';
      tools.update();
    };
    const load=async(offset,focus,replace=false)=>{
      const ticket=++version;more.disabled=true;error.textContent='';host.setAttribute('aria-busy','true');
      try{
        const data=await this.fetch(id,offset,focus);
        if(disposed||ticket!==version||!host.isConnected)return;
        if(replace){list.replaceChildren();seen.clear();loaded=0;}
        append(data);
        if(focus){const target=[...list.children].find(n=>n.dataset.commentId===focus);target?.focus({preventScroll:true});target?.scrollIntoView({block:'center',behavior:'instant'});}
      }catch(e){if(!disposed&&ticket===version){error.textContent=e.message;more.disabled=false;}}
      finally{if(!disposed&&ticket===version)host.removeAttribute('aria-busy');}
    };
    more.onclick=()=>load(next);append(initial);
    return {dispose(){disposed=true;version++;},focus(commentId){return jump(commentId);}};
  }
};

const conversationNumber = value => value == null ? '—' : Number(value).toLocaleString('vi-VN', {maximumFractionDigits:1});
const conversationDate = (value, full=false) => {
  if(!value)return '—';
  const date=new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value)?value:value+'Z');
  return Number.isNaN(date.getTime())?'—':full?date.toLocaleString('vi-VN'):date.toLocaleDateString('vi-VN');
};
const conversationScoreLabel = source => source==='facebook'?'Lượt cảm xúc':['tiktok','threads','youtube'].includes(source)?'Lượt thích':'Điểm nguồn';
function conversationStatistics(data) {
  const panel=el('div',null,'conversation-statistics'),p=data.post,m=data.metrics,c=data.collection;
  const state={Queued:'Đang chờ',Running:'Đang thu thập',Complete:'Đã xử lý phần nguồn trả về',Partial:'Thu thập một phần',Failed:'Thu thập lỗi',Cancelled:'Đã dừng'};
  const groups=[
    ['Thảo luận đã thu thập',[
      ['Bình luận khả dụng',conversationNumber(m.comments)],['Bình luận gốc',conversationNumber(m.rootComments)],
      ['Trả lời bình luận',conversationNumber(m.replyComments)],['Chưa rõ bình luận cha',conversationNumber(m.unknownParentComments)],
      ['Tác giả đã biết',conversationNumber(m.knownParticipants)],['Bình luận thiếu tác giả',conversationNumber(m.unknownAuthorComments)]
    ]],
    ['Tương tác từ nguồn',[
      [conversationScoreLabel(p.source)+' của bài',conversationNumber(p.sourceScore)],['Bình luận nguồn báo',conversationNumber(p.reportedComments)],
      ['Bình luận có điểm',conversationNumber(m.scoredComments)],['Điểm bình luận cao nhất',conversationNumber(m.topCommentScore)],
      ['Điểm bình luận trung bình',conversationNumber(m.averageCommentScore)],['Chủ đề',p.topic||'Chưa phân loại']
    ]],
    ['Dữ liệu & thu thập',[
      ['Đăng bài',conversationDate(p.createdUtc,true)],['Thu thập gần nhất',conversationDate(p.retrievedUtc,true)],
      ['Quan sát tại nguồn',conversationDate(p.sourceObservedUtc,true)],['Bình luận mới nhất',conversationDate(m.lastCommentUtc,true)],
      ['Trạng thái',c?(state[c.state]||c.state):(p.source==='fixture'?'Dữ liệu mô phỏng':'Chưa có lượt thu thập')],
      ...(c?[
        ['Lượt tải / giới hạn',`${conversationNumber(c.requestCount)} / ${conversationNumber(c.maxRequests)}`],
        ['Giới hạn bình luận',conversationNumber(c.maxComments)],
        ...(c.errorCode?[['Lý do dừng',friendlyErrors[c.errorCode]||c.errorCode]]:[])
      ]:[])
    ]]
  ];
  for(const [title,rows]of groups){
    const section=el('section'),list=el('dl');section.append(el('h4',title),list);
    for(const [label,value]of rows){const row=el('div');row.append(el('dt',label),el('dd',value));list.append(row);}panel.append(section);
  }
  if(p.engagement)panel.append(renderEngagement(p.engagement,{details:true,postId:p.id,contentId:p.id}));
  return panel;
}
window.renderConversationResults = items => {
  const host=$('results');host.replaceChildren();
  for(const item of items){
    const id=item.postId||item.id,card=el('details',null,'conversation-card'),summary=el('summary');
    const heading=el('div',null,'conversation-heading'),meta=el('div',null,'meta');
    for(const value of [item.source==='fixture'?'MÔ PHỎNG':item.source.toUpperCase(),item.community])if(value)meta.append(el('span',value));
    heading.append(meta,el('h3',item.title||'Bài viết không còn tiêu đề'));
    const metrics=el('div',null,'conversation-key-metrics');
    const collected=$('conversation-sort').value==='collected'||!item.createdUtc;
    for(const [label,value]of [['Bình luận đã tải',conversationNumber(item.commentCount)],[conversationScoreLabel(item.source),conversationNumber(item.sourceScore)],[collected?'Thu thập':'Ngày đăng',conversationDate(collected?item.retrievedUtc:item.createdUtc)]]){
      const metric=el('div',null,'conversation-key-metric');metric.append(el('strong',value),el('span',label));metrics.append(metric);
    }
    summary.append(heading,metrics);card.append(summary);
    const content=el('div',null,'conversation-expanded');card.append(content);host.append(card);
    let version=0;
    const load=async()=>{
      const ticket=++version;content.setAttribute('aria-busy','true');
      const loading=el('p','Đang tải thông số…','hint');loading.setAttribute('role','status');content.replaceChildren(loading);
      try{
        const data=await api('/api/threads/'+encodeURIComponent(id)+'/statistics');
        if(ticket!==version||!card.open||!card.isConnected)return;
        const actions=el('div',null,'conversation-detail-actions');
        const open=el('button','Mở bài viết & bình luận →','secondary');open.type='button';open.onclick=()=>perform(()=>openThread(id));actions.append(open);
        if(data.post.permalink)actions.append(sourceLink(data.post.permalink,'Bài viết gốc ↗'));
        const note=el('p','Số liệu trong kho hiện tại · Điểm tương tác từ nền tảng, không phải điểm AI.','hint');
        content.replaceChildren(conversationStatistics(data),actions,note);
        window.mountThreadRefresh?.(content,data.post,id);
      }catch(e){
        if(ticket!==version||!card.open||!card.isConnected)return;
        const error=el('p',e.message,'comment-error');error.setAttribute('role','alert');
        const retry=el('button','Thử lại','secondary');retry.type='button';retry.onclick=load;content.replaceChildren(error,retry);
      }finally{if(ticket===version)content.removeAttribute('aria-busy');}
    };
    card.addEventListener('toggle',()=>{
      if(!card.open){version++;content.replaceChildren();content.removeAttribute('aria-busy');return;}
      host.querySelectorAll('details.conversation-card[open]').forEach(other=>{if(other!==card)other.open=false;});
      load();
    });
  }
  if(!items.length)host.append(el('div','Không tìm thấy bài viết trong phạm vi đã thu thập.','empty'));
};
