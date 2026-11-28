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
        const node=el('article',null,'comment bt-metronic-comment');node.id=(host.id==='thread-comments'?'comment-':'library-comment-')+c.id;node.dataset.commentId=c.id;node.tabIndex=-1;
        node.style.setProperty('--comment-depth',Math.min(depth,6));node.dataset.depth=depth;
        const authorName=c.engagement?.authorName||c.author||'Không rõ tác giả';
        const monogram=(String(authorName).replace(/^@/,'').match(/[\p{L}\p{N}]/u)?.[0]||'U').toLocaleUpperCase('vi');
        const tones=['primary','info','success','warning'];
        const tone=tones[(authorName.charCodeAt(0)||0)%tones.length];
        const avatar=el('span',null,'symbol symbol-30px symbol-circle flex-shrink-0 bt-comment-avatar');
        avatar.setAttribute('aria-hidden','true');
        const avatarLbl=el('span',monogram,`symbol-label bg-light-${tone} text-${tone} fw-bold fs-8`);
        avatar.append(avatarLbl);
        const meta=el('div',null,'comment-meta');
        meta.append(avatar,el('strong',authorName,'bt-comment-author'));
        if(!c.engagement&&c.score!=null)meta.append(el('span',`↑ ${c.score.toLocaleString('vi-VN')}`, 'comment-score badge badge-light-primary fw-bold'));
        else if(!c.engagement&&c.youTube?.likes)meta.append(el('span',c.youTube.likes+' lượt thích','comment-score badge badge-light-primary fw-bold'));
        if(c.createdUtc){const date=el('time',conversationDate(c.createdUtc),'bt-comment-time');date.title=conversationDate(c.createdUtc,true);meta.append(date);}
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
  let pageComments=0,pageScore=0;
  for(const item of items){
    if(item.commentCount!=null)pageComments+=Number(item.commentCount)||0;
    if(item.sourceScore!=null)pageScore+=Number(item.sourceScore)||0;
    const id=item.postId||item.id;
    const collected=$('conversation-sort').value==='collected'||!item.createdUtc;
    const view=window.BrandTrackerMetronic.conversationCard({
      id,
      title:item.title||'Bài viết không còn tiêu đề',
      source:item.source==='fixture'?'MÔ PHỎNG':String(item.source||'').toUpperCase(),
      community:item.community,
      topic:item.topic,
      permalink:item.permalink,
      onOpen:()=>perform(()=>openThread(id)),
      metrics:[
        {label:'Bình luận đã tải',value:conversationNumber(item.commentCount),rawValue:item.commentCount},
        {label:conversationScoreLabel(item.source),value:conversationNumber(item.sourceScore),rawValue:item.sourceScore},
        {label:collected?'Thu thập':'Ngày đăng',value:conversationDate(collected?item.retrievedUtc:item.createdUtc)}
      ]
    });
    host.append(view);
  }
  const cComments=$('bt-conv-stat-comments'),cLikes=$('bt-conv-stat-likes');
  if(cComments)window.BrandTrackerMetronic.animateCountUp?.(cComments,pageComments,conversationNumber(pageComments));
  if(cLikes)window.BrandTrackerMetronic.animateCountUp?.(cLikes,pageScore,conversationNumber(pageScore));
  if(!items.length)host.append(window.BrandTrackerMetronic.feedbackEmpty({title:'Không tìm thấy bài viết trong phạm vi đã thu thập.'}));
};
