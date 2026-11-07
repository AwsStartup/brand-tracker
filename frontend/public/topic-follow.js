/* Explicit topic subscriptions. Reading this panel never starts collection or enables email. */
(()=>{
 const labels={Active:'Đang theo dõi',Paused:'Đã tạm dừng',ScopeChanged:'Cần kiểm tra lại phạm vi',AccountDisabled:'Tài khoản không khả dụng',SourceUnavailable:'Nguồn chưa khả dụng',BudgetWaiting:'Chờ ngân sách chủ đề',QuotaWaiting:'Chờ hạn mức tài khoản',AccountBusy:'Chờ lượt đang chạy',Queued:'Đã xếp lịch',Running:'Đang tìm',Complete:'Hoàn tất',Partial:'Có dữ liệu · chưa đầy đủ',NoResults:'Chưa thu được bài',Cancelled:'Đã dừng',Failed:'Lượt tìm bị lỗi'};
 const names={youtube:'YouTube',facebook:'Facebook',threads:'Threads',tiktok:'TikTok',reddit:'Reddit'};
 const btn=(text,action)=>{const b=el('button',text,'secondary');b.type='button';b.onclick=action;return b;};
 const date=v=>v?new Date(v.endsWith('Z')?v:v+'Z').toLocaleString('vi-VN'):'—';
 window.mountTopicFollow=(host,topic)=>{
  const path='/api/account/research-topics/'+topic.id+'/follow';let data=null,busy=false,version=0,loading=false,view={before:null,filter:'all',trail:[]};
  const alive=()=>host.isConnected&&host.closest('#topic-panel-watch');
  async function load(target=view){
   const ticket=++version;loading=true;host.setAttribute('aria-busy','true');
   const params=new URLSearchParams();if(target.before)params.set('before',target.before);if(target.filter!=='all')params.set('filter',target.filter);
   try{const value=await api(path+(params.size?'?'+params:''));if(!alive()||ticket!==version)return;data=value;view=target;render();}
   catch(e){if(alive()&&ticket===version){const select=host.querySelector('.topic-follow-filters select');if(select)select.value=view.filter;host.querySelector('.topic-follow-error')?.remove();const error=el('p',e.message,'topic-status topic-follow-error');error.setAttribute('role','alert');if(data)host.prepend(error);else host.replaceChildren(error,btn('Tải trạng thái theo dõi',()=>load(target)));}}
   finally{if(alive()&&ticket===version){loading=false;host.setAttribute('aria-busy','false');}}
  }
  function render(){
   const f=data.follow,card=el('article',null,'topic-card topic-follow-summary'),top=el('div',null,'topic-follow-heading'),status=el('span',f?(labels[f.status]||f.status):'Chưa theo dõi','topic-follow-state'+(f?.enabled?' on':''));
   top.append(el('h3','Theo dõi công ty / lĩnh vực'),status);card.append(top);
   if(f){const p=JSON.parse(f.planJson);card.append(el('p',p.query,'topic-follow-query'),el('p',`${p.platforms.map(s=>names[s]||s).join(' · ')} · mỗi ${p.intervalHours} giờ · ${p.includeAi?'có AI tổng hợp':'chỉ thu thập'}`,'hint'),el('p',`Đã phân bổ ${data.rollingCredits} / ${p.creditsPer30Days} lượt theo trần 30 ngày gần nhất. ${f.enabled?'Lần kiểm tra tiếp: '+date(f.nextRunUtc):'Không tạo thêm lượt khi tạm dừng.'}`,'hint'));}
   else card.append(el('p','Lưu từ khóa như “FPT lỗi mạng”, “chi phí phân bón” hoặc tên doanh nghiệp, rồi bật theo dõi.','hint'));
   const actions=el('div',null,'topic-actions'),apply=btn(f?.enabled?'Áp dụng bản nháp đã lưu':'Bật theo dõi từ bản nháp',review);apply.classList.add('topic-primary');actions.append(apply);
   if(f?.enabled)actions.append(btn('Tạm dừng theo dõi',async()=>{if(busy)return;busy=true;++version;loading=false;host.setAttribute('aria-busy','false');try{await api(path,'PUT',{enabled:false,emailEnabled:false,topicRevision:topic.revision,draftRevision:0,revision:f.revision});await load();}catch(e){status.textContent=e.message;}finally{busy=false;}}));
   actions.append(btn('Cập nhật thông báo',()=>load()));card.append(actions);
   card.append(el('p',!data.jobsEnabled?'Tác vụ nền đang tắt; máy chủ chưa chạy lịch.':f?.emailEnabled?(data.emailReady?'Email: bản tin ngày sau 08:00 (UTC+7), chỉ khi có thay đổi.':'Email đang ngừng: kiểm tra xác minh, tùy chọn Tài khoản và cấu hình server.'):'Thông báo trong tab này. Có thể chọn thêm email khi bật theo dõi.','hint'));
   const history=el('article',null,'topic-card topic-follow-events');history.append(el('h3',`Thông báo & lịch chạy · ${data.unread||0} chưa đọc`),el('p','Bài lần đầu thấy trong theo dõi không nhất thiết là bài mới đăng. Thay đổi dựa trên dữ liệu đã thu, tối đa 500 bình luận/bài; chưa phải kết luận xu hướng. Mỗi trang tối đa 20 lượt.','hint'));
   const filters=el('div',null,'topic-actions topic-follow-filters'),label=el('label','Lọc lịch theo dõi'),select=el('select');select.setAttribute('aria-label','Lọc lịch theo dõi');
   for(const [value,text]of [['all','Tất cả lượt'],['changes','Có thay đổi'],['unread','Chưa đọc']])select.append(new Option(text,value));select.value=view.filter;select.onchange=()=>load({before:null,filter:select.value,trail:[]});label.append(select);filters.append(label);
   if(view.before)filters.append(btn('Mới nhất',()=>load({before:null,filter:view.filter,trail:[]})),el('span','Đang xem lượt cũ · tự cập nhật tạm dừng','hint'));history.append(filters);
   for(const c of data.cycles||[]){const row=el('article',null,'topic-follow-event'+(!c.readUtc&&c.newPosts+c.changedPosts>0?' unread':''));row.append(el('strong',`${labels[c.state]||c.state} · ${c.newPosts} bài lần đầu thấy · ${c.changedPosts} hội thoại thay đổi`),el('small',date(c.createdUtc)));
    if(c.ai)row.append(el('small',c.ai.reused?`AI · dùng lại kết quả đã lưu · 0 lượt gọi AI/embedding · lượt gốc ${date(c.ai.originalRunUtc)}`:`AI · ${c.ai.providerCalls} lượt gọi · ${c.ai.embeddingRequests} embedding · ${(c.ai.inputTokens+c.ai.outputTokens).toLocaleString('vi-VN')} token`,'topic-follow-ai'));
    const links=el('div',null,'topic-actions');for(const p of c.posts||[])links.append(btn((names[p.source]||p.source)+' · '+(p.title||'Mở hội thoại'),()=>perform(()=>openThread(p.id))));
    if(c.newPosts+c.changedPosts>0&&!c.readUtc)links.append(btn('Đánh dấu đã đọc',async()=>{if(busy)return;busy=true;const ticket=++version,snapshot=view;loading=false;host.setAttribute('aria-busy','false');try{await api(path+'/'+c.runId+'/read','POST',{});if(alive()&&ticket===version)await load(snapshot);}catch(e){if(alive()&&ticket===version)status.textContent=e.message;}finally{busy=false;}}));
    if(!c.completedUtc)links.append(btn('Xem tiến trình',()=>window.openLiveResearchHistory?.(c.runId)));row.append(links);history.append(row);
   }
   if(!data.cycles?.length)history.append(el('p',view.before?'Không còn lượt phù hợp ở trang này.':view.filter!=='all'?'Không có lượt phù hợp bộ lọc.':'Chưa có lượt theo dõi. Lịch chỉ chạy sau khi bạn bấm bật.','hint'));
   const pager=el('nav',null,'topic-actions topic-follow-pager');pager.setAttribute('aria-label','Phân trang lịch theo dõi');const newer=btn('Mới hơn',()=>load({before:view.trail.at(-1),filter:view.filter,trail:view.trail.slice(0,-1)})),older=btn('Cũ hơn',()=>load({before:data.nextBefore,filter:view.filter,trail:[...view.trail,view.before]}));newer.disabled=!view.trail.length;older.disabled=!data.nextBefore;pager.append(newer,el('span',`Trang ${view.trail.length+1}`,'hint'),older);history.append(pager);
   host.replaceChildren(card,history);
  }
  async function review(){
   if(busy)return;busy=true;let dialog;
   try{
    const [draft,current]=await Promise.all([api(path.replace('/follow','/watch-draft')),api(path)]);if(!alive())return;
    if(!draft.draft||draft.draft.scopeChanged)throw Error('Lưu bản nháp đúng phạm vi chủ đề trước khi bật theo dõi.');
    const p=draft.draft.plan;dialog=el('dialog',null,'topic-dialog topic-follow-dialog');dialog.setAttribute('aria-label','Bật theo dõi chủ đề');
    const heading=el('div',null,'topic-dialog-head'),close=btn('Đóng',()=>dialog.close());heading.append(el('h2','Bật theo dõi chủ đề'),close);dialog.append(heading);
    dialog.append(el('p',p.query,'topic-follow-query'),el('p',`${p.platforms.map(s=>names[s]||s).join(' · ')} · mỗi ${p.intervalHours} giờ · tối đa ${p.postsPerPlatform} bài/nguồn/lượt.`),el('p',`Dùng bản nháp đã lưu. Trần ${p.creditsPer30Days} lượt trong 30 ngày gần nhất; mỗi chu kỳ phân bổ ${p.includeAi?2:1} lượt. ${p.includeAi?'Dữ liệu không đổi có thể dùng lại kết quả đã lưu; gọi AI mới dùng thêm 1 lượt tài khoản.':'Không gọi AI tổng hợp.'}`),el('p','Lượt thu thập dùng chung hạn mức tài khoản. Trần chủ đề vẫn tính chu kỳ thử nguồn dù lượt tài khoản được hoàn khi không thu được bài. Đọc thông báo không tốn lượt.','hint'));
    const label=el('label',null,'topic-follow-email'),email=el('input');email.type='checkbox';email.checked=!!current.follow?.emailEnabled&&current.emailReady;email.disabled=!current.emailReady;label.append(email,el('span','Nhận thêm bản tin email hằng ngày'));dialog.append(label);
    if(!current.emailReady)dialog.append(el('p',current.emailAvailable?'Xác minh email và bật “Nghiên cứu” tại Tài khoản để nhận bản tin.':'Máy chủ chưa cấu hình gửi email. Bạn vẫn nhận thông báo trong tab Theo dõi.','hint'),btn('Mở tùy chọn email',()=>{dialog.close();showPage('account');}));
    const status=el('p',null,'topic-status');status.setAttribute('role','status');const start=btn('Xác nhận bật theo dõi',async()=>{start.disabled=true;try{await api(path,'PUT',{enabled:true,emailEnabled:email.checked,topicRevision:topic.revision,draftRevision:draft.draft.revision,revision:current.follow?.revision||0});dialog.close();await load();}catch(e){status.textContent=e.message;start.disabled=false;}});start.classList.add('topic-primary');start.disabled=!current.jobsEnabled;
    if(!current.jobsEnabled)status.textContent='Máy chủ đang tắt tác vụ nền.';dialog.append(status,start);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
   }catch(e){if(alive())host.prepend(el('p',e.message,'topic-status'));}finally{busy=false;}
  }
  load();
  const timer=setInterval(()=>{if(!alive()){clearInterval(timer);return;}if(!busy&&!loading&&!view.before&&view.filter==='all'&&!host.contains(document.activeElement)&&!document.querySelector('.topic-follow-dialog[open]')&&!host.closest('#topic-panel-watch').hidden&&!host.closest('[data-page]').hidden)load();},30000);
 };
})();
