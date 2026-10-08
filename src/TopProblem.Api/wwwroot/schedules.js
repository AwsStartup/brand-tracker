let scheduleLoadVersion = 0;
const scheduleTime = value => value ? new Date(value.endsWith('Z') ? value : value + 'Z').toLocaleString('vi-VN') : 'Chưa chạy';
const checkLabels={Checking:'Đang kiểm tra nguồn',Complete:'Đã kiểm tra',Partial:'Danh sách mới bị lỗi; vẫn kiểm tra bài đang theo dõi',Failed:'Chưa lấy được danh sách',BacklogFull:'Chờ hàng đợi bớt đầy',Interrupted:'Lượt kiểm tra bị gián đoạn',Paused:'Đã tạm dừng'};
$('schedule-source').onchange=()=>{
  const reddit=$('schedule-source').value==='reddit'; $('schedule-community').disabled=!reddit; $('schedule-community').required=reddit;
  $('schedule-sort').replaceChildren(...(reddit?[['hot','Hot · đang được chú ý'],['top','Top · trong ngày'],['new','New · mới nhất']]:[['top','Top · nổi bật'],['best','Best · được đánh giá cao'],['new','New · mới nhất']]).map(([v,t])=>new Option(t,v)));
};
async function loadSchedules(){
  const version=++scheduleLoadVersion;const rows=await api('/api/collection/schedules');if(version!==scheduleLoadVersion)return;
  const list=$('schedule-list');list.replaceChildren();
  for(const {schedule:s,lastCheck:c} of rows){
    const card=el('article',null,'schedule-card'),title=el('div',null,'section-title');
    title.append(el('h3',s.name),el('span',s.enabled?'Đang bật':'Đã tắt','pill'));card.append(title);
    card.append(el('p',`${s.source==='hackernews'?'Hacker News':'r/'+s.community} · ${s.sort.toUpperCase()} · mỗi ${s.intervalMinutes/60} giờ · tối đa ${s.maxPosts} tác vụ/lượt`));
    card.append(el('p',`Thêm tối đa ${s.maxComments} bình luận, ${s.maxRequests} lượt tải/tác vụ; cập nhật cả bài đã theo dõi. ${s.enabled?'Kiểm tra kế tiếp: '+scheduleTime(s.nextRunUtc):'Đã dừng xếp thêm tác vụ; tác vụ đã xếp hàng không tự hủy.'}`,'hint'));
    card.append(el('p',c?`${checkLabels[c.state] || c.state} · ${scheduleTime(c.startedUtc)} · ${c.monitored||0}/200 bài theo dõi · ${c.queued} tác vụ: ${Math.max(0,c.queued-(c.refreshQueued||0)-(c.continued||0)-(c.retried||0))} bài mới, ${c.refreshQueued||0} cập nhật, ${c.continued||0} tiếp tục, ${c.retried||0} thử lại.${c.blocked?' '+c.blocked+' bài cần kiểm tra thủ công.':''}${c.errorCode?' '+(friendlyErrors[c.errorCode] || c.errorCode):''}`:'Đang chờ lần kiểm tra đầu tiên. Bộ lập lịch kiểm tra mỗi phút.','hint'));
    const actions=el('div',null,'audience-actions');const toggle=el('button',s.enabled?'Tắt lịch':'Bật lại lịch','secondary');
    toggle.setAttribute('aria-label',`${s.enabled?'Tắt':'Bật lại'} lịch ${s.name}`);
    toggle.onclick=()=>perform(async()=>{toggle.disabled=true;try{await api('/api/collection/schedules/'+s.id+'/enabled','POST',{enabled:!s.enabled});await loadSchedules();}finally{toggle.disabled=false;}});
    const history=el('button','Xem lịch sử','secondary'),historyArea=el('div',null,'schedule-history');historyArea.hidden=true;
    history.onclick=()=>perform(async()=>{
      if(!historyArea.hidden){historyArea.hidden=true;return;}
      const checks=await api('/api/collection/schedules/'+s.id+'/checks');historyArea.replaceChildren();
      checks.forEach(r=>historyArea.append(el('p',`${scheduleTime(r.startedUtc)} · ${checkLabels[r.state] || r.state} · ${r.queued} tác vụ (${r.refreshQueued||0} cập nhật, ${r.continued||0} tiếp tục, ${r.retried||0} thử lại)${r.blocked?' · '+r.blocked+' bài dừng tự động':''}${r.errorCode?' · '+(friendlyErrors[r.errorCode] || r.errorCode):''}`,'hint')));
      if(!checks.length)historyArea.append(el('p','Chưa có lượt chạy.','hint'));historyArea.hidden=false;
    });
    const watched=el('button','Bài đang theo dõi','secondary'),watchArea=el('div',null,'schedule-history');watchArea.hidden=true;
    watched.onclick=()=>perform(async()=>{
      if(!watchArea.hidden){watchArea.hidden=true;return;}
      const posts=await api('/api/collection/schedules/'+s.id+'/posts');watchArea.replaceChildren();
      const reasons={ContinuationLimit:'Đã đạt giới hạn tiếp tục tự động',RetryLimit:'Đã thử lại 3 lần',MissingCheckpoint:'Thiếu checkpoint',CancelledByUser:'Người dùng đã hủy',SourceUnavailableOrSuppressed:'Nguồn không còn khả dụng hoặc đã ẩn',ManualReviewRequired:'Cần kiểm tra thủ công'};
      posts.forEach(p=>{
        const row=el('p',null,'hint');row.append(el('strong',p.externalId+' · '));
        row.append(document.createTextNode(p.stopReason?(reasons[p.stopReason]||friendlyErrors[p.stopReason]||p.stopReason):'Kiểm tra sớm nhất: '+scheduleTime(p.nextDueUtc)));
        watchArea.append(row);
      });
      watchArea.append(el('p','Tối đa 200 bài/lịch; tối đa 10 lần tiếp tục, 3 lần thử lại lỗi tạm thời. Bài dừng cần kiểm tra tại Nguồn dữ liệu; lượt crawl thủ công thành công có thể mở lại theo dõi. Không tự chạy AI.','hint'));
      watchArea.hidden=false;
    });actions.append(toggle,history,watched);card.append(actions,historyArea,watchArea);list.append(card);
  }
  if(!rows.length)list.append(el('p','Chưa có lịch tự động. Tạo một lịch và chọn nguồn muốn theo dõi.','hint'));
}
$('schedule-form').onsubmit=event=>{event.preventDefault();if($('schedule-save').disabled)return;perform(async()=>{
  $('schedule-save').disabled=true;
  try{await api('/api/collection/schedules','POST',{name:$('schedule-name').value,source:$('schedule-source').value,
    community:$('schedule-source').value==='reddit'?$('schedule-community').value.trim():null,sort:$('schedule-sort').value,
    intervalMinutes:Number($('schedule-interval').value),maxPosts:Number($('schedule-posts').value),maxComments:Number($('schedule-comments').value),maxRequests:Number($('schedule-requests').value)});
    $('schedule-name').value='';$('schedule-status').textContent='Đã bật lịch. Hội thoại sẽ được lưu tự động; chưa chạy phân tích AI.';await loadSchedules();
  }finally{$('schedule-save').disabled=false;}
});};
$('schedules-refresh').onclick=()=>perform(loadSchedules);
// Loaded for administrators after account initialization.
