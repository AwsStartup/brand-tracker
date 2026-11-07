/* Draft editing remains free. Activation is a separate, explicit subscription action. */
(()=>{
 const names={facebook:'Facebook',threads:'Threads',tiktok:'TikTok',youtube:'YouTube',reddit:'Reddit'};
 const setups={Disabled:'Chưa bật',ScriptMissing:'Thiếu công cụ tìm kiếm',SessionMissing:'Chưa có phiên truy cập',SessionPresentUnverified:'Có phiên · chưa xác minh',AnonymousUnverified:'Truy cập công khai · chưa xác minh',ApiConfiguredUnverified:'Đã cấu hình API · chưa xác minh'};
 const button=(label,action)=>{const b=el('button',label,'secondary');b.type='button';b.onclick=action;return b;},num=v=>Number(v).toLocaleString('vi-VN');
 window.renderTopicWatch=async(panel,topic)=>{
  if(!topic){panel.replaceChildren(el('p','Tạo hoặc chọn chủ đề trước khi lập kế hoạch theo dõi.','topic-empty'));panel.dataset.watchKey='';return;}
  const key=topic.id+':'+topic.revision;if(panel.dataset.watchKey===key&&panel.children.length)return;panel.dataset.watchKey=key;
  const shell=el('div',null,'topic-watch'),header=el('article',null,'topic-card'),status=el('p',null,'topic-status');status.setAttribute('role','status');
  const follow=el('div',null,'topic-follow');
  header.append(el('span','BẢN NHÁP CẤU HÌNH','topic-kind'),el('h3','Từ khóa và phạm vi theo dõi'),el('p','Lưu nháp không tự bật hoặc thay đổi lịch đang chạy. Sau khi lưu, chọn bật theo dõi hoặc áp dụng bản nháp ở phía trên.','hint'));shell.append(follow,header,status);panel.replaceChildren(shell);window.mountTopicFollow?.(follow,topic);
  const active=()=>panel.firstChild===shell&&panel.dataset.watchKey===key;
  const path='/api/account/research-topics/'+topic.id+'/watch-draft';status.textContent='Đang tải bản nháp và cấu hình nguồn…';
  try{const data=await api(path);if(!active())return;let revision=data.draft?.revision||0;const plan=data.draft?.plan;
   status.textContent=data.draft?.scopeChanged?'Chủ đề đã đổi phạm vi từ lần lưu trước. Kiểm tra lại từ khóa và nguồn, rồi lưu bản nháp mới.':plan?'Đã mở bản nháp. Trạng thái lịch hiển thị phía trên.':'Chưa có bản nháp. Chọn từ khóa cụ thể để theo dõi.';
   const form=el('form',null,'topic-watch-form'),fields=el('fieldset'),grid=el('div',null,'topic-watch-grid'),preview=el('div',null,'topic-watch-preview');
   fields.append(el('legend','Phạm vi dự kiến'));const label=el('label','Từ khóa tìm trên nền tảng'),query=el('input');query.name='query';query.maxLength=250;query.minLength=2;query.required=true;query.placeholder='Ví dụ: phí giao hàng, quản lý đơn';query.value=plan?.query||topic.focus||'';label.append(query);fields.append(label);
   const sources=el('fieldset',null,'topic-watch-sources');sources.append(el('legend','Nền tảng'));const choices=[];
   for(const p of data.platforms||[]){const l=el('label',null,'topic-watch-source'),check=el('input'),text=el('span');check.type='checkbox';check.value=p.id;check.checked=plan?plan.platforms.includes(p.id):p.id==='youtube';check.setAttribute('aria-label',names[p.id]||p.id);text.append(el('strong',names[p.id]||p.id),el('small',setups[p.setup]||'Chưa xác minh'));l.append(check,text);choices.push(check);sources.append(l);}fields.append(sources);
   function select(label,options,value,name){const l=el('label',label),s=el('select');s.name=name;for(const [v,t]of options)s.append(new Option(t,String(v)));s.value=String(value);l.append(s);grid.append(l);return s;}
   const interval=select('Chu kỳ dự kiến',[[1,'Mỗi giờ'],[6,'Mỗi 6 giờ'],[24,'Mỗi ngày (24 giờ)']],plan?.intervalHours||24,'intervalHours');
   const posts=select('Bài mỗi nền tảng / chu kỳ',[[1,'Tối đa 1 bài'],[2,'Tối đa 2 bài']],plan?.postsPerPlatform||1,'postsPerPlatform');
   const budgetLabel=el('label','Trần lượt dự kiến / 30 ngày'),budget=el('input');budget.type='number';budget.name='credits';budget.min='1';budget.max='3000';budget.step='1';budget.required=true;budget.value=String(plan?.creditsPer30Days||30);budgetLabel.append(budget);grid.append(budgetLabel);
   const ai=select('Sau khi có dữ liệu',[[0,'Chỉ thu thập'],[1,'Dự trù thêm lượt AI tổng hợp']],plan?.includeAi?1:0,'includeAi');fields.append(grid);
   fields.append(el('p','Dự toán dùng tìm kiếm gốc theo độ liên quan, mọi thời gian. Mỗi bài dự trù tối đa 50 bình luận và 6 lượt tải; không cam kết thu được đủ.','hint'));
   const actions=el('div',null,'topic-actions'),run=button('Xem dự toán',()=>submit(false)),save=button('Lưu bản nháp',()=>submit(true)),reload=button('Tải lại bản nháp',()=>{panel.dataset.watchKey='';window.renderTopicWatch(panel,topic);});save.className='topic-primary';actions.append(run,save,reload);form.append(fields,actions);shell.append(form,preview);form.onsubmit=e=>{e.preventDefault();submit(false);};form.oninput=()=>preview.replaceChildren();
   async function submit(persist){if(!form.reportValidity())return;const platforms=choices.filter(c=>c.checked).map(c=>c.value);if(!platforms.length){status.textContent='Chọn ít nhất một nền tảng.';return;}
    const input={topicRevision:topic.revision,revision,plan:{query:query.value,platforms,intervalHours:Number(interval.value),postsPerPlatform:Number(posts.value),creditsPer30Days:Number(budget.value),includeAi:ai.value==='1'}};
    fields.disabled=true;run.disabled=save.disabled=reload.disabled=true;status.textContent=persist?'Đang lưu bản nháp…':'Đang tính phạm vi và ngân sách…';
    try{const result=await api(path+(persist?'':'/preview'),persist?'PUT':'POST',input);if(!active())return;
     if(persist){revision=result.revision;status.textContent='Đã lưu bản nháp riêng cho chủ đề. Chưa kích hoạt lịch; không dùng lượt AI.';}
     else{preview.replaceChildren();const kpis=el('div',null,'topic-kpis');for(const [label,value,tone]of [['Chu kỳ / 30 ngày',result.scheduledCycles30Days,'blue'],['Chu kỳ trong ngân sách',result.budgetedCycles30Days,'violet'],['Trần lượt dự toán',result.creditCeiling30Days,'amber'],['Giới hạn bài có thể tải',result.maxPosts30Days,'teal']]){const c=el('article',null,'topic-kpi '+tone);c.append(el('span',label),el('strong',num(value)));kpis.append(c);}preview.append(kpis);
      const card=el('article',null,'topic-card');card.append(el('h3','Phạm vi và giới hạn'),el('p',`${result.creditsPerCycle} lượt / chu kỳ dự kiến · tài khoản còn ${num(result.currentCreditsRemaining)} lượt ở kỳ hiện tại.`),el('p','Kỳ hiện tại kết thúc: '+new Date(result.currentPeriodEndsUtc.endsWith('Z')?result.currentPeriodEndsUtc:result.currentPeriodEndsUtc+'Z').toLocaleString('vi-VN'),'hint'));
      for(const p of result.platforms||[])card.append(el('p',(names[p.id]||p.id)+' · '+(setups[p.setup]||'Chưa xác minh'),'hint'));for(const warning of result.warnings||[])card.append(el('p',warning,'hint'));preview.append(card);status.textContent='Dự toán chưa giữ ngân sách hoặc tạo lịch chạy.';}
    }catch(e){if(active())status.textContent=e.message;}finally{if(active()){fields.disabled=false;run.disabled=save.disabled=reload.disabled=false;}}
   }
  }catch(e){if(active()){status.textContent=e.message;shell.append(button('Thử tải lại',()=>{panel.dataset.watchKey='';window.renderTopicWatch(panel,topic);}));}}
 };
})();
