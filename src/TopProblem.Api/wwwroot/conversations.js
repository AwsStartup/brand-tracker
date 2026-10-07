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
    footer.append(status,more,error);host.replaceChildren(list,footer);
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
        const meta=el('div',null,'comment-meta');meta.append(el('strong',c.author||'Không rõ tác giả'));
        if(c.score!=null)meta.append(el('span',`↑ ${c.score.toLocaleString('vi-VN')}`, 'comment-score'));
        else if(c.youTube?.likes)meta.append(el('span',c.youTube.likes+' lượt thích','comment-score'));
        if(c.createdUtc)meta.append(el('time',new Date(c.createdUtc+(c.createdUtc.endsWith('Z')?'':'Z')).toLocaleDateString('vi-VN')));
        node.append(meta);
        if(c.parentId&&c.parentId!==id){
          const parent=el('button',`↳ Trả lời ${item.parentAuthor||'bình luận cha'}`,'comment-parent');parent.type='button';
          if(c.parentState==='Missing'){parent.disabled=true;parent.textContent='↳ Bình luận cha chưa được thu thập';}
          else parent.onclick=()=>perform(()=>jump(c.parentId));node.append(parent);
        }
        if(depth>6)node.append(el('span',`Nhánh cấp ${depth+1}`,'hint'));
        node.append(el('p',c.body??'[Nội dung không còn khả dụng]','comment-body'));
        if(c.permalink)node.append(sourceLink(c.permalink,'Nguồn gốc ↗'));
        list.append(node);
      }
      next=data.nextOffset??null;more.hidden=next===null;more.disabled=false;
      status.textContent=loaded?`Đang hiển thị ${start+1}–${start+loaded} / ${data.totalComments??data.metrics?.comments??loaded} bình luận${data.truncated?' · phạm vi tối đa 5.000 bình luận đã tải':''}`:'Chưa có bình luận được thu thập.';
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

window.renderConversationResults = items => {
  const host=$('results');host.querySelectorAll('details').forEach(node=>node.reader?.dispose());host.replaceChildren();
  for(const item of items){
    const card=el('details',null,'conversation-card'),summary=el('summary'),meta=el('div',null,'meta');
    for(const value of [item.source==='fixture'?'MÔ PHỎNG':item.source.toUpperCase(),item.community,item.commentCount!=null?`${item.commentCount} bình luận`:null])if(value)meta.append(el('span',value));
    summary.append(meta,el('h3',item.title||'Bài viết không còn tiêu đề'));card.append(summary);
    const content=el('div',null,'conversation-expanded');card.append(content);host.append(card);
    let version=0;
    card.addEventListener('toggle',async()=>{
      const ticket=++version;
      if(!card.open){card.reader?.dispose();card.reader=null;content.replaceChildren();return;}
      host.querySelectorAll('details.conversation-card[open]').forEach(other=>{if(other!==card)other.open=false;});
      content.replaceChildren(el('p','Đang tải bài viết…','hint'));
      try{
        const data=await ThreadReader.fetch(item.postId||item.id);
        if(ticket!==version||!card.open||!card.isConnected)return;
        const body=el('p',data.post.body||'','conversation-post-body'),actions=el('div',null,'actions');
        const open=el('button','Mở bài viết & phân tích →','secondary');open.type='button';open.onclick=()=>perform(()=>openThread(item.postId||item.id));actions.append(open);
        if(data.post.permalink)actions.append(sourceLink(data.post.permalink,'Bài viết gốc ↗'));
        const comments=el('div',null,'conversation-comments');content.replaceChildren(body,actions,el('p','Bình luận nổi bật · Điểm cao trước trong từng nhánh','comment-order'),comments);
        card.reader=ThreadReader.mount(comments,item.postId||item.id,data);
        if(document.body.dataset.studioPage==='conversations')card.scrollIntoView({block:'start',behavior:'instant'});
      }catch(e){if(ticket===version&&card.open){content.replaceChildren(el('p',e.message,'comment-error'));const retry=el('button','Thử lại','secondary');retry.onclick=()=>{card.open=false;requestAnimationFrame(()=>card.open=true);};content.append(retry);}}
    });
  }
  if(!items.length)host.append(el('div','Không tìm thấy bài viết trong phạm vi đã thu thập.','empty'));
};
