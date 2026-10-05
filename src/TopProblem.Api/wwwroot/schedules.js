let scheduleLoadVersion = 0;
const scheduleTime = value => value ? new Date(value.endsWith('Z') ? value : value + 'Z').toLocaleString('vi-VN') : 'Chưa chạy';
const checkLabels={Checking:'Đang kiểm tra nguồn',Complete:'Đã kiểm tra',Failed:'Chưa lấy được danh sách',BacklogFull:'Chờ hàng đợi bớt đầy',Interrupted:'Lượt kiểm tra bị gián đoạn',Paused:'Đã tạm dừng'};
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
    card.append(el('p',`${s.source==='hackernews'?'Hacker News':'r/'+s.community} · ${s.sort.toUpperCase()} · mỗi ${s.intervalMinutes/60} giờ · tối đa ${s.maxPosts} bài mới/lượt`));
    card.append(el('p',`${s.maxComments} bình luận, ${s.maxRequests} lượt tải tối đa/bài. ${s.enabled?'Lần kiểm tra kế tiếp: '+scheduleTime(s.nextRunUtc):'Không tự lấy thêm bài mới.'}`,'hint'));
    card.append(el('p',c?`${checkLabels[c.state] || c.state} · ${scheduleTime(c.startedUtc)} · thấy ${c.found} bài, bỏ ${c.skippedExisting} bài đã có, đưa ${c.queued} bài vào hàng đợi.${c.errorCode?' '+(friendlyErrors[c.errorCode] || c.errorCode):''}`:'Đang chờ lần kiểm tra đầu tiên. Bộ lập lịch kiểm tra mỗi phút.','hint'));
    const actions=el('div',null,'audience-actions');const toggle=el('button',s.enabled?'Tắt lịch':'Bật lại lịch','secondary');
    toggle.setAttribute('aria-label',`${s.enabled?'Tắt':'Bật lại'} lịch ${s.name}`);
    toggle.onclick=()=>perform(async()=>{toggle.disabled=true;try{await api('/api/collection/schedules/'+s.id+'/enabled','POST',{enabled:!s.enabled});await loadSchedules();}finally{toggle.disabled=false;}});
    const history=el('button','Xem lịch sử','secondary'),historyArea=el('div',null,'schedule-history');historyArea.hidden=true;
    history.onclick=()=>perform(async()=>{
      if(!historyArea.hidden){historyArea.hidden=true;return;}
      const checks=await api('/api/collection/schedules/'+s.id+'/checks');historyArea.replaceChildren();
      checks.forEach(r=>historyArea.append(el('p',`${scheduleTime(r.startedUtc)} · ${checkLabels[r.state] || r.state} · ${r.queued} bài vào hàng đợi${r.errorCode?' · '+(friendlyErrors[r.errorCode] || r.errorCode):''}`,'hint')));
      if(!checks.length)historyArea.append(el('p','Chưa có lượt chạy.','hint'));historyArea.hidden=false;
    });actions.append(toggle,history);card.append(actions,historyArea);list.append(card);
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
