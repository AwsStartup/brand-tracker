/* Source observations, never AI scores. All source text is rendered as text. */
window.renderEngagement=function(info,{details=false,postId,contentId}={}){
 const host=el('div',null,'source-engagement');if(!info)return host;
 const labels={likes:'Lượt thích',reactions:'Cảm xúc',shares:'Chia sẻ',views:'Lượt xem',comments:'Bình luận',replies:'Trả lời',reposts:'Đăng lại',quotes:'Trích dẫn',bookmarks:'Lượt lưu',score:'Điểm nguồn',upvotes:'Upvote nguồn báo',downvotes:'Downvote nguồn báo',crossposts:'Đăng chéo',awards:'Giải thưởng',upvoteRatio:'Tỷ lệ upvote'};
 // Reaction ID mapping: https://scrapeinapp.readme.io/reference/get_api-v1-social-facebook-posts-node
 const reactionNames={'1635855486666999':'👍 Thích','1678524932434102':'❤️ Yêu thích','115940658764963':'😆 Haha','478547315650144':'😮 Wow','908563459236466':'😢 Buồn','444813342392137':'😡 Phẫn nộ','613557422527858':'🤗 Thương thương',LIKE:'👍 Thích',LOVE:'❤️ Yêu thích',HAHA:'😆 Haha',WOW:'😮 Wow',SAD:'😢 Buồn',ANGRY:'😡 Phẫn nộ',CARE:'🤗 Thương thương'};
 const value=v=>v?.count!=null?Number(v.count).toLocaleString('vi-VN'):v?.display||'Chưa có dữ liệu';
 const metrics=el('div',null,'engagement-metrics');
 for(const [key,v]of Object.entries(info.metrics||{})){const item=el('span');item.append(el('strong',value(v)),document.createTextNode(' '+(labels[key]||key)));if(v.count==null&&v.display)item.title='Số hiển thị từ nguồn; chưa có số chính xác';metrics.append(item);}host.append(metrics);
 if(info.reactions?.length){const reactions=el('div',null,'engagement-reactions');for(const r of info.reactions)reactions.append(el('span',(reactionNames[r.type]||r.type)+' · '+value(r.value)));host.append(reactions);}
 if(info.creatorHeart===true)host.append(el('span','♥ Được tác giả thả tim','creator-heart'));
 if(details){
  const more=el('details',null,'engagement-details');more.append(el('summary','Chi tiết tương tác & dữ liệu'));
  const list=el('dl');for(const key of ['likes','reactions','shares','views','comments','replies','reposts','quotes','bookmarks']){const row=el('div');row.append(el('dt',labels[key]),el('dd',value(info.metrics?.[key])));list.append(row);}more.append(list);
  if(info.authorName)more.append(el('p','Tác giả: '+info.authorName));
  if(info.observedUtc)more.append(el('p','Ghi nhận: '+conversationDate(info.observedUtc,true),'hint'));
  more.append(el('p','“Chưa có dữ liệu” nghĩa là nguồn chưa cung cấp chỉ số này. Các chỉ số không đồng nghĩa và không được cộng gộp thành lượt thích.','hint'));
  if(!info.reactions?.length&&info.metrics?.reactions)more.append(el('p','Nguồn chưa cung cấp phân bố từng loại cảm xúc.','hint'));
  if(postId&&contentId){
   const history=el('details',null,'engagement-history');history.append(el('summary','Lịch sử tương tác'));
   const list=el('div'),next=el('button','Xem thêm lịch sử','secondary'),error=el('p',null,'comment-error');next.type='button';next.hidden=true;history.append(list,next,error);let loaded=false,loading=false,offset=0;
   const load=async()=>{if(loading)return;loading=true;next.disabled=true;error.textContent='';
    try{const result=await api('/api/threads/'+encodeURIComponent(postId)+'/engagement?'+new URLSearchParams({contentId,offset}));if(!history.isConnected)return;
     for(const row of result.items||[]){const entry=el('article',null,'engagement-observation');entry.append(el('time',conversationDate(row.observedUtc,true)));
      if(row.engagement)entry.append(renderEngagement(row.engagement));else entry.append(el('p',`Điểm nguồn: ${row.score??'—'} · Bình luận nguồn báo: ${row.reportedComments??'—'} · Lần cũ chưa lưu chi tiết reaction/share/view.`,'hint'));list.append(entry);}
     if(!loaded&&!result.items?.length)list.append(el('p','Chưa có lịch sử trong thời hạn lưu dữ liệu.','hint'));loaded=true;offset=result.nextOffset;next.hidden=offset==null;next.textContent='Xem thêm lịch sử';
    }catch(e){error.textContent=e.message;next.hidden=false;next.textContent='Thử tải lịch sử lại';}finally{loading=false;next.disabled=false;}
   };history.addEventListener('toggle',()=>{if(history.open&&!loaded)load();});next.onclick=load;more.append(history);
  }
  host.append(more);
 }
 if(info.contentStatus)host.append(el('p',info.contentStatus==='OriginalTextUnavailable'?'Chưa thu thập được nội dung bài gốc.':info.contentStatus==='OriginalTextRetained'?'Nội dung bài giữ từ lần thu thập trước'+(info.originalTextObservedUtc?' ('+conversationDate(info.originalTextObservedUtc,true)+')':'')+'. Lần này nguồn chưa trả lại nội dung gốc.':info.contentStatus==='MetadataUnavailable'?'Thông số nguồn chưa đọc được.':info.contentStatus,'hint'));
 return host;
};
