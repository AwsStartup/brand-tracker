/* Integration owns requests and lifecycle; Gemini views receive data and callbacks only. */
(() => {
  let view, review, generation=0, current=null;
  function begin(id) {
    const version=++generation; review?.dispose(); current={id,version,brandId:null,brands:[],rows:[],snapshot:null,total:0,counts:{}};
    view=ConversationWorkspaceView.mount($('thread')); view.setTab('conversation');
    view.slots.review.replaceChildren(); view.slots.properties.replaceChildren();
    let synthesis=$('thread-reviewed-synthesis');
    if(!synthesis){synthesis=el('div');synthesis.id='thread-reviewed-synthesis';view.slots.analysis.prepend(synthesis);}
    synthesis.replaceChildren();
    const alive=()=>current?.version===version&&currentThreadId===id;
    window.mountThreadSynthesis?.(synthesis,id,alive);
    const footer=el('div',null,'bt-review-pagination'),more=el('button','Xem thêm 50 phản hồi','secondary'),status=el('p',null,'hint'),confirmation=el('div',null,'bt-review-confirmation'),stale=el('div');
    more.type='button';more.hidden=true;status.setAttribute('role','status');
    function update(){if(!alive())return;review.update({...current,canSnapshot:current.counts.included>0});more.hidden=current.rows.length>=current.total;}
    function invalidate(){current.snapshot=null;confirmation.replaceChildren();window.dispatchEvent(new CustomEvent('brandtracker:review-changed',{detail:{postId:id}}));}
    async function run(action){if(!alive())return;review.setBusy(true);review.setError('');try{await action();}catch(e){if(alive())review.setError(e.message);}finally{if(alive())review.setBusy(false);}}
    async function load(append=false){
      if(!current.brandId)return;const brandId=current.brandId,offset=append?current.rows.length:0;
      const data=await api('/api/threads/'+encodeURIComponent(id)+'/review?brandId='+brandId+'&offset='+offset);
      if(!alive()||current.brandId!==brandId)return;
      current.rows=append?current.rows.concat(data.rows):data.rows;current.total=data.total;current.counts=data.counts;
      stale.replaceChildren();
      for(const row of current.rows.filter(r=>r.stale)){
        const notice=el('p',null,'hint'),ack=el('button','Đã đọc nội dung mới · duyệt lại','secondary');ack.type='button';
        notice.append(document.createTextNode((row.author||'Bình luận')+': '+row.text.slice(0,100)+' '),ack);
        ack.onclick=()=>{row.stale=false;notice.remove();update();};stale.append(notice);
      }
      update();
    }
    async function save(changes){
      if(changes.some(c=>c.stale))throw Error('Cần đọc và xác nhận nội dung mới trước khi duyệt lại.');
      await api('/api/threads/'+encodeURIComponent(id)+'/review','PUT',{brandId:current.brandId,operationKey:crypto.randomUUID(),changes:changes.map(({stale,author,text,origin,contextOnly,...c})=>c)});
      if(!alive())return;invalidate();await load();status.textContent='Đã lưu đánh giá cho thương hiệu đã chọn.';
    }
    async function preview(){
      const brandId=current.brandId,data=await api('/api/threads/'+encodeURIComponent(id)+'/review/preview?brandId='+brandId);
      if(!alive()||brandId!==current.brandId)return;
      confirmation.replaceChildren(el('h3','Xác nhận phạm vi trước khi gửi AI'),el('p',data.anchors+' bình luận được chọn. Đọc và xác nhận phần bài gốc / câu cha dưới đây; chúng chỉ làm ngữ cảnh.','hint'));
      const approvals=[];
      for(const item of data.context){const details=el('details'),summary=el('summary',item.kind==='Post'?'Bài viết gốc':'Bình luận cha'),body=el('p',item.text||'(Nguồn không có văn bản)'),label=el('label'),check=el('input');check.type='checkbox';label.append(check,document.createTextNode('Cho phép dùng nội dung này làm ngữ cảnh'));details.append(summary,body,label);confirmation.append(details);approvals.push([item.id,check]);}
      const freeze=el('button','Chốt bằng chứng đã xác nhận'),cancel=el('button','Hủy','secondary');freeze.type=cancel.type='button';freeze.disabled=approvals.length>0;
      const check=()=>freeze.disabled=approvals.some(([,box])=>!box.checked);approvals.forEach(([,box])=>box.onchange=check);
      cancel.onclick=()=>confirmation.replaceChildren();
      freeze.onclick=()=>run(async()=>{
        const result=await api('/api/threads/'+encodeURIComponent(id)+'/review/snapshots','POST',{brandId,previewHash:data.hash,approvedContextIds:approvals.map(([id])=>id)});
        if(!alive()||brandId!==current.brandId)return;current.snapshot={...result,brandId,brandName:current.brands.find(b=>b.id===brandId).name};confirmation.replaceChildren();update();status.textContent='Đã chốt bằng chứng. Mở tab Phân tích để đặt câu hỏi.';
        window.dispatchEvent(new CustomEvent('brandtracker:review-changed',{detail:{postId:id}}));
      });confirmation.append(freeze,cancel);
    }
    review=FeedbackReviewView.create({onSave:(contentId,change)=>run(()=>save([{id:contentId,...change}])),
      onBulk:(ids,change)=>run(()=>save(current.rows.filter(r=>ids.includes(r.id)).map(r=>({...r,...change,relevance:change.decision==='Include'?'Relevant':r.relevance})))),
      onSnapshot:()=>run(preview),onReload:()=>run(async()=>{invalidate();await load();}),onSelectBrand:brandId=>run(async()=>{invalidate();current.brandId=brandId;current.rows=[];await load();})});
    footer.append(status,more);view.slots.review.append(review.element,stale,footer,confirmation);more.onclick=()=>run(()=>load(true));
    run(async()=>{
      if(!window.businessSession?.enabled){status.textContent='Đăng nhập tài khoản doanh nghiệp để lưu đánh giá theo thương hiệu.';update();return;}
      const brands=await api('/api/crm/brands');if(!alive())return;current.brands=Array.isArray(brands)?brands:[];current.brandId=current.brands[0]?.id||null;
      if(current.brandId)await load();else{update();status.textContent='Tạo thương hiệu trong mục Thương hiệu trước khi sàng lọc.';}
    });
  }
  function overview(data){
    if(!view)return;const p=data.post,dl=el('dl',null,'bt-cw-properties');
    for(const [key,value]of [['Nguồn',p.source],['Tác giả',p.engagement?.authorName||p.author],['Nhóm / kênh',p.community],['Tình trạng',p.availability],['Ngày đăng',p.createdUtc],['Thu thập',p.retrievedUtc]])if(value)dl.append(el('dt',key),el('dd',String(value)));
    if(p.permalink)dl.append(el('dt','Bài viết gốc'),el('dd'));if(p.permalink)dl.lastChild.append(sourceLink(p.permalink,'Mở nguồn ↗'));view.slots.properties.replaceChildren(dl);
  }
  window.ThreadEvidenceWorkspace={begin,overview,analysisHost:()=>$('thread-reviewed-synthesis'),snapshot:id=>current?.id===id?current.snapshot:null,reviewState:id=>current?.id===id?{brandId:current.brandId,brandName:current.brands.find(b=>b.id===current.brandId)?.name,rows:current.rows}:null,selectReview:()=>view?.setTab('review')};
})();
