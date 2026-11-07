/* Account-owned topic notebooks. Reading dashboards never submits AI requests. */
(()=>{
 const root=document.querySelector('[data-page="research"]');
 root.classList.add('monitor-workspace');
 root.dataset.state='empty';
 root.setAttribute('aria-busy','false');
 let topics=[],selected=null,entries=[],answer=null,tab='overview',epoch=0,loaded=false,chart=null,chartPromise=null,lastAnswer=null;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),fmt=n=>Number(n||0).toLocaleString('vi-VN');
 const date=v=>v?new Date(v.endsWith('Z')?v:v+'Z').toLocaleString('vi-VN'):'—';
 const button=(text,action,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.onclick=action;return b;};
 const head=el('div',null,'topic-page-head');
 const heading=el('div');
 heading.append(el('div','THEO DÕI THƯƠNG HIỆU','eyebrow'),el('h1','Chủ đề theo dõi'),el('p','Theo dõi câu hỏi của thương hiệu, đối chiếu kết quả và chuẩn bị bước tiếp theo.','topic-subtitle'));
 const pageActions=el('div',null,'topic-page-actions');
 pageActions.append(button('Cập nhật chủ đề',()=>load()));
 head.append(heading,pageActions);
 const shell=el('div',null,'topic-shell'),rail=el('aside',null,'topic-rail'),railHead=el('div',null,'topic-rail-head');
 railHead.append(el('h2','Chủ đề của bạn'),button('+ Tạo chủ đề',()=>edit()));
 const searchLabel=el('label','Tìm chủ đề','topic-search');
 const topicSearch=el('input');
 topicSearch.type='search';topicSearch.placeholder='Tên, thương hiệu hoặc câu hỏi';topicSearch.maxLength=500;
 searchLabel.append(topicSearch);
 const listCount=el('p',null,'topic-list-count');listCount.setAttribute('role','status');
 const list=el('div',null,'topic-list');list.setAttribute('aria-label','Chủ đề nghiên cứu');
 rail.append(railHead,searchLabel,listCount,list);
 topicSearch.addEventListener('input',()=>renderList());
 const main=el('div',null,'topic-main'),toolbar=el('div',null,'topic-toolbar'),title=el('div',null,'topic-title'),actions=el('div',null,'topic-actions');toolbar.append(title,actions);
 const notice=el('p',null,'topic-status');notice.setAttribute('role','status');
 const context=el('dl',null,'topic-context');
 const resultBar=el('div',null,'topic-result-bar');
 const resultLabel=el('label','Kết quả đang xem'),resultPicker=el('select');
 resultPicker.id='topic-result-picker';resultPicker.setAttribute('aria-label','Kết quả đang xem');resultLabel.append(resultPicker);
 const resultState=el('span',null,'topic-result-state');
 resultBar.append(resultLabel,resultState);resultBar.hidden=true;
 resultPicker.addEventListener('change',()=>{if(resultPicker.value)readAnswer(resultPicker.value);});
 const loadingHost=el('div',null,'topic-loading');
 const retry=button('Thử tải lại',()=>retryWork?.(),'secondary topic-retry');retry.hidden=true;
 const tabs=el('div',null,'topic-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Góc nhìn nghiên cứu');
 const panels={};for(const [id,label]of [['overview','Tổng quan'],['findings','Phát hiện'],['evidence','Bằng chứng'],['history','Lịch sử'],['compare','So sánh'],['watch','Theo dõi']]){
  const b=button(label,()=>switchTab(id));b.id='topic-tab-'+id;b.dataset.tab=id;b.setAttribute('role','tab');b.setAttribute('aria-controls','topic-panel-'+id);tabs.append(b);
  const panel=el('section',null,'topic-panel');panel.id='topic-panel-'+id;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',b.id);panel.tabIndex=0;panels[id]=panel;
 }
 tabs.onkeydown=e=>{const items=[...tabs.children],i=items.indexOf(document.activeElement);if(i<0)return;let next;if(e.key==='ArrowRight')next=(i+1)%items.length;if(e.key==='ArrowLeft')next=(i+items.length-1)%items.length;if(e.key==='Home')next=0;if(e.key==='End')next=items.length-1;if(next!==undefined){e.preventDefault();items[next].focus();switchTab(items[next].dataset.tab);}};
 main.append(toolbar,context,resultBar,notice,retry,loadingHost,tabs,...Object.values(panels));shell.append(rail,main);root.append(head,shell);
 const dialog=el('dialog',null,'topic-dialog monitor-dialog');document.body.append(dialog);let returnFocus,dialogVersion=0;
 function close(){dialog.close();}
 function modal(heading){++dialogVersion;returnFocus=document.activeElement;dialog.replaceChildren();const top=el('div',null,'topic-dialog-head'),h=el('h2',heading);h.id='topic-dialog-title';dialog.setAttribute('aria-labelledby',h.id);top.append(h,button('Đóng',close));dialog.append(top);dialog.showModal();return dialog;}
 dialog.addEventListener('close',()=>{
  if(!dialog.open&&document.activeElement===document.body&&returnFocus?.isConnected&&returnFocus.getClientRects().length)returnFocus.focus();
 });
 let operation=null,retryWork=null,currentActor=actor(),wasActive=false;
 function actor(){return window.businessSession?.user?.id||null;}
 function current(ticket,owner){return ticket===epoch&&!root.hidden&&owner===actor();}
 function beginLoading(text){
  operation?.dispose();
  notice.textContent=text;notice.dataset.tone='info';retry.hidden=true;retryWork=null;
  root.dataset.state='loading';root.setAttribute('aria-busy','true');
  for(const control of actions.querySelectorAll('button'))control.disabled=true;
  resultPicker.disabled=true;
  operation=window.BrandTrackerMotion?.begin(loadingHost,{title:text,description:'Đọc dữ liệu đã lưu của tài khoản.',kind:'monitor'})||null;
  return operation;
 }
 function endLoading(session){
  session?.dispose();
  if(operation!==session)return;
  operation=null;root.setAttribute('aria-busy','false');
  if(root.dataset.state!=='error')root.dataset.state=selected?'ready':'empty';
  for(const control of actions.querySelectorAll('button'))control.disabled=false;
  resultPicker.disabled=false;
 }
 function error(e,work){
  notice.textContent=e.message||String(e);notice.dataset.tone='error';root.dataset.state='error';
  retryWork=work||null;retry.hidden=!work;
 }
 function clearPrivateView(){
  ++epoch;operation?.dispose();operation=null;dispose();
  if(dialog.open)dialog.close();
  topics=[];selected=null;entries=[];answer=null;lastAnswer=null;loaded=false;
  topicSearch.value='';panels.watch.replaceChildren();panels.watch.dataset.watchKey='';
  root.setAttribute('aria-busy','false');root.dataset.state='empty';
  retry.hidden=true;retryWork=null;renderList();render();
 }
 function syncPage(){
  const owner=actor(),changedOwner=owner!==currentActor;
  if(changedOwner){currentActor=owner;clearPrivateView();}
  if(root.hidden){
   if(wasActive){
    ++epoch;operation?.dispose();operation=null;dispose();
    root.setAttribute('aria-busy','false');
    if(dialog.open)dialog.close();
   }
   wasActive=false;
   return;
  }
  if(!wasActive||changedOwner){wasActive=true;load();}
 }
 window.addEventListener('brandtracker:page',syncPage);
 function dispose(){chart?.dispose();chart=null;}
 function switchTab(id){tab=id;for(const b of tabs.children){const on=b.dataset.tab===id;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;}for(const [key,p]of Object.entries(panels))p.hidden=key!==id;if(id==='overview')draw();else dispose();if(id==='watch')window.renderTopicWatch?.(panels.watch,selected);}
 function renderList(){
  const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
  const query=normalize(topicSearch.value.trim());
  const visible=topics.filter(topic=>normalize([topic.name,topic.focus,topic.question].join(' ')).includes(query));
  list.replaceChildren();
  listCount.textContent=query?`${visible.length} / ${topics.length} chủ đề`:`${topics.length} chủ đề`;
  for(const topic of visible){
   const choice=button('',()=>open(topic.id),'topic-choice');
   choice.setAttribute('aria-pressed',String(topic.id===selected?.id));
   choice.append(el('span',topic.mode==='feedback'?'THƯƠNG HIỆU':'DỮ LIỆU CŨ','topic-kind'),el('strong',topic.name),el('small',`${topic.savedAnswers} kết quả đã lưu`));
   list.append(choice);
  }
  if(!visible.length)list.append(el('p',query?'Không tìm thấy chủ đề phù hợp. Thử tên hoặc từ khóa khác.':'Tạo chủ đề đầu tiên để bắt đầu theo dõi.','hint'));
 }
 async function load(){
  const ticket=++epoch,owner=actor(),session=beginLoading('Đang tải chủ đề…');
  try{
   const data=await api('/api/account/research-topics');
   if(!current(ticket,owner))return;
   topics=data;loaded=true;renderList();
   if(topics.length)await open(selected?.id&&topics.some(topic=>topic.id===selected.id)?selected.id:topics[0].id);
   else{selected=null;answer=null;entries=[];render();}
  }catch(e){if(current(ticket,owner)){loaded=false;error(e,load);}}
  finally{endLoading(session);}
 }
 async function open(id){
  const ticket=++epoch,owner=actor();
  selected=topics.find(topic=>topic.id===id)||null;answer=null;entries=[];dispose();
  panels.watch.replaceChildren();panels.watch.dataset.watchKey='';
  renderList();render();
  const session=beginLoading('Đang mở chủ đề…');
  try{
   const data=await api('/api/account/research-topics/'+id);
   if(!current(ticket,owner))return;
   selected=data.topic;entries=data.entries;renderList();render();
   const latest=entries.find(entry=>entry.canOpen);
   if(latest)await readAnswer(latest.id,ticket);
  }catch(e){if(current(ticket,owner))error(e,()=>open(id));}
  finally{endLoading(session);}
 }
 async function readAnswer(id,ticket=++epoch){
  const owner=actor();answer=null;dispose();render();
  resultPicker.value=id;
  const session=beginLoading('Đang kiểm tra bằng chứng của kết quả đã lưu…');
  try{
   const data=await api('/api/research/answers/'+id);
   if(!current(ticket,owner))return;
   answer=data;render();
  }catch(e){
   if(current(ticket,owner)){
    answer=null;render();
    error(Error(e.message+' Chọn kết quả khác trong Lịch sử hoặc chuẩn bị câu hỏi mới.'),()=>readAnswer(id));
   }
  }finally{endLoading(session);}
 }
 function prepare(){if(!selected)return;if(selected.mode!=='feedback'||!selected.focus?.trim()){edit(selected);return;}showPage('explore');$('research-focus').value=selected.focus;$('discovery-query').value=selected.question;for(const id of ['discovery-source','discovery-from','discovery-to'])if($(id))$(id).value='';$('discovery-query').focus();$('discovery-status').textContent='Câu hỏi từ chủ đề “'+selected.name+'”. Kiểm tra phạm vi rồi bấm Khám phá để chạy.';}
 function render(){
  dispose();
  title.replaceChildren(el('span',selected?(selected.mode==='feedback'?'CHỦ ĐỀ THƯƠNG HIỆU':'CHỦ ĐỀ CŨ · CẦN CẬP NHẬT'):'BẮT ĐẦU THEO DÕI','topic-kind'),el('h2',selected?.name||'Tạo chủ đề đầu tiên'));
  context.replaceChildren();context.hidden=!selected;
  if(selected){
   for(const [label,value] of [['Đối tượng thương hiệu',selected.focus||'Cần bổ sung đối tượng'],['Câu hỏi theo dõi',selected.question]]){
    const fact=el('div');fact.append(el('dt',label),el('dd',value));context.append(fact);
   }
  }
  const readable=entries.filter(entry=>entry.canOpen);
  resultBar.hidden=readable.length===0;resultPicker.replaceChildren(new Option('Chọn kết quả đã lưu',''));
  for(const entry of readable)resultPicker.append(new Option(date(entry.createdUtc)+' · '+entry.question,entry.id));
  resultPicker.value=answer?.id||'';
  resultState.textContent=answer?({complete:'Đã có kết quả',limited:'Phạm vi giới hạn',insufficient:'Thiếu bằng chứng'}[answer.status]||'Kết quả đã lưu'):'Chưa chọn kết quả';
  resultState.dataset.state=answer?.status||'empty';
  notice.dataset.tone='info';retry.hidden=true;
  actions.replaceChildren();if(selected)actions.append(button('Sửa chủ đề',()=>edit(selected)),button('Thêm kết quả',chooseAnswer),button('Nghiên cứu tiếp',prepare,'topic-primary'));
  notice.textContent=answer?`Kết quả ngày ${date(answer.asOfUtc)} · Xem lại không gọi AI · Số liệu thuộc kết quả đang chọn, không phải toàn bộ chủ đề.`:selected?'Chọn kết quả đã lưu để xem dữ liệu. Mở dashboard không dùng lượt AI.':'Chủ đề được lưu riêng theo tài khoản.';
  Object.entries(panels).forEach(([key,p])=>{if(key!=='watch')p.replaceChildren();});
  if(!answer){const empty=el('div',null,'topic-empty');empty.append(el('div','◎','topic-empty-icon'),el('h3',selected?'Chưa chọn kết quả nghiên cứu':'Một chủ đề. Nhiều góc nhìn.'),el('p',selected?'Thêm kết quả từ lịch sử hoặc chuẩn bị câu hỏi để nghiên cứu.':'Bắt đầu với một thương hiệu, doanh nghiệp hoặc cá nhân có thương hiệu cần theo dõi.'));empty.append(button(selected?'Thêm kết quả đã lưu':'Tạo chủ đề',selected?chooseAnswer:()=>edit(),'topic-primary'));panels.overview.append(empty);for(const key of ['findings','evidence'])panels[key].append(el('p','Chọn một kết quả còn hiệu lực để xem nội dung.','topic-empty'));}
  else renderAnswer();
  window.renderTopicComparison?.(panels.compare,entries,selected);
  const history=panels.history;history.append(el('p','Chọn một phiên bản để xem. Các kết quả được giữ riêng, chưa tự tổng hợp thành kết luận chung.','hint'));
  for(const entry of entries){const row=el('article',null,'topic-history-row'),body=el('div');body.append(el('h3',entry.question),el('small',`${date(entry.createdUtc)} · ${entry.state==='Complete'?'Đã lưu':entry.state}`));const b=button(answer?.id===entry.id?'Đang xem':'Mở dashboard',()=>readAnswer(entry.id));b.disabled=!entry.canOpen;row.append(body,b);history.append(row);}if(!entries.length)history.append(el('p','Chưa có kết quả trong chủ đề.','topic-empty'));switchTab(tab);
 }
 function renderAnswer(){const c=answer.coverage,findings=answer.findings||[],citations=findings.flatMap(f=>[...(f.evidence||[]),...(f.counterEvidence||[])]),unique=new Set(citations.map(x=>x.contentId));
  const kpis=el('div',null,'topic-kpis');for(const [label,value,tone]of [['Phát hiện',findings.length,'violet'],['Nội dung dẫn chứng',unique.size,'blue'],['Bài được chọn',c.selectedPosts,'teal'],['Bình luận được đọc',c.sampledComments,'amber']]){const card=el('div',null,'topic-kpi '+tone);card.append(el('span',label),el('strong',fmt(value)));kpis.append(card);}panels.overview.append(kpis);
  const summary=el('article',null,'topic-summary');summary.append(el('span','GÓC NHÌN TỔNG QUAN','topic-kind'),el('h3',answer.overview));panels.overview.append(summary);
  const grid=el('div',null,'topic-chart-grid'),dist=el('article',null,'topic-card'),coverage=el('article',null,'topic-card');dist.append(el('h3','Nguồn của bằng chứng'));
  const chartNode=el('div',null,'topic-source-chart');chartNode.id='topic-source-chart';chartNode.setAttribute('aria-label','Phân bố nội dung được trích dẫn theo nguồn');dist.append(chartNode);
  const sources=new Map();for(const item of citations){if(!sources.has(item.source))sources.set(item.source,new Set());sources.get(item.source).add(item.contentId);}const data=[...sources].map(([name,ids])=>({name,value:ids.size}));chartNode.dataset.values=JSON.stringify(data);
  const legend=el('div',null,'topic-source-legend');data.forEach((r,i)=>{const item=el('div');item.style.setProperty('--swatch',['#7662e8','#2889da','#16a89b','#d9922d','#dd6589'][i%5]);item.append(el('span',r.name),el('strong',fmt(r.value)));legend.append(item);});dist.append(legend);
  coverage.append(el('h3','Độ phủ kết quả'));for(const [label,n,d]of [['Bài được khảo sát',c.catalogPosts,c.availablePosts],['Bình luận được đọc',c.sampledComments,c.availableComments]]){const row=el('div',null,'topic-coverage');row.append(el('span',label),el('strong',`${fmt(n)} / ${fmt(d)}`));const meter=el('div',null,'topic-meter'),fill=el('span');fill.style.width=(d>0?Math.min(100,100*n/d):0)+'%';meter.append(fill);coverage.append(row,meter);}coverage.append(el('p','Mẫu hội thoại đã thu thập; không đại diện toàn thị trường. Chưa đo cảm xúc hoặc bot nếu không có nhãn đã kiểm chứng.','hint'));grid.append(dist,coverage);panels.overview.append(grid);
  const gaps=el('article',null,'topic-card');gaps.append(el('h3','Hướng cần đào sâu'));for(const g of answer.dataGaps||[])gaps.append(el('p',g));if(!answer.dataGaps?.length)gaps.append(el('p','Chưa có hướng bổ sung được ghi trong kết quả này.','hint'));panels.overview.append(gaps);
  if(answer.topicSynthesis?.answerIds?.length){const basis=el('article',null,'topic-card');basis.append(el('h3','Kết quả nguồn của bản tổng hợp'),el('p','Mở từng kết quả để đối chiếu. Hệ thống kiểm tra lại hiệu lực bằng chứng khi đọc.','hint'));const sourceActions=el('div',null,'topic-actions');answer.topicSynthesis.answerIds.forEach((id,i)=>sourceActions.append(button('Kết quả nguồn '+(i+1),()=>readAnswer(id))));if(entries.some(e=>e.id===answer.id)){const download=button('Xuất bộ đánh giá',()=>exportEvaluation(download));download.title='Tải JSON gồm kết quả và ngữ cảnh nguồn để đánh giá; không gọi AI.';sourceActions.append(download);}basis.append(sourceActions);panels.overview.append(basis);}
  findings.forEach((f,i)=>{const card=el('article',null,'topic-finding');card.append(el('span',String(i+1).padStart(2,'0'),'topic-index'),el('h3',f.title));for(const [label,text,tone]of [['Quan sát',f.observation,'blue'],['Suy luận',f.inference,'violet'],['Giải pháp đề xuất',f.hypothesis,'amber'],['Kiểm chứng tiếp',f.validationStep,'teal']])if(text){const p=el('div',null,'topic-claim '+tone);p.append(el('span',label),el('p',text));card.append(p);}card.append(button(`Xem ${(f.evidence||[]).length} dẫn chứng · ${(f.counterEvidence||[]).length} phản chứng`,()=>inspect(f)));panels.findings.append(card);
   for(const [items,counter]of [[f.evidence||[],false],[f.counterEvidence||[],true]])for(const cite of items){const row=citation(cite,counter);row.prepend(el('h3',f.title));panels.evidence.append(row);}});
  if(!findings.length){panels.findings.append(el('p','Kết quả chưa có phát hiện đủ căn cứ.','topic-empty'));panels.evidence.append(el('p','Chưa có trích dẫn trong kết quả này.','topic-empty'));}
 }
 function citation(c,counter){const row=el('article',null,'topic-citation'+(counter?' counter':''));row.append(el('span',counter?'GÓC NHÌN TRÁI CHIỀU':'BẰNG CHỨNG','topic-kind'),el('blockquote',c.quote),el('small',`${c.source} · ${c.publishedUtc?date(c.publishedUtc):'Chưa có ngày đăng'}`),button('Mở hội thoại',()=>{if(dialog.open)close();perform(()=>openThread(c.postId,c.contentId));}));return row;}
 function inspect(f){const box=modal(f.title);const nav=el('div',null,'topic-actions'),body=el('div');function select(counter){body.replaceChildren();nav.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(Boolean(i)===counter)));for(const c of (counter?f.counterEvidence:f.evidence)||[])body.append(citation(c,counter));if(!body.children.length)body.append(el('p','Không có trích dẫn thuộc nhóm này.'));}nav.append(button('Bằng chứng',()=>select(false)),button('Trái chiều',()=>select(true)));box.append(nav,body);select(false);}
 function edit(topic){
  const box=modal(topic?'Chỉnh sửa chủ đề':'Tạo chủ đề nghiên cứu');
  const version=dialogVersion,owner=actor(),form=el('form',null,'topic-form'),fields={};
  const active=()=>dialog.open&&version===dialogVersion&&owner===actor()&&!root.hidden;
  for(const [key,label,max] of [['name','Tên chủ đề',120],['question','Câu hỏi trọng tâm',500],['focus','Thương hiệu / doanh nghiệp / cá nhân có thương hiệu',120]]){
   const labelNode=el('label',label),input=el(key==='question'?'textarea':'input');
   input.name=key;input.maxLength=max;input.required=true;input.value=topic?.[key]||'';
   labelNode.append(input);form.append(labelNode);fields[key]=input;
  }
  const label=el('label','Mục tiêu'),mode=el('select');
  mode.setAttribute('aria-label','Mục tiêu');mode.append(new Option('Theo dõi vấn đề thương hiệu','feedback'));mode.value='feedback';
  label.append(mode);form.append(label);
  const status=el('p');status.setAttribute('role','status');
  const submit=el('button','Lưu chủ đề','topic-primary');submit.type='submit';form.append(status,submit);box.append(form);
  const id=topic?.id||crypto.randomUUID();
  form.onsubmit=async event=>{
   event.preventDefault();if(submit.disabled)return;submit.disabled=true;
   try{
    const saved=await api('/api/account/research-topics/'+id,'PUT',{name:fields.name.value,question:fields.question.value,focus:fields.focus.value,mode:mode.value,revision:topic?.revision||0});
    if(!active())return;
    close();topics=topics.filter(item=>item.id!==id);topics.unshift(saved);await open(id);
   }catch(error){if(active())status.textContent=error.message;}
   finally{submit.disabled=false;}
  };
 }
 async function chooseAnswer(){
  if(!selected)return;
  const topicId=selected.id,box=modal('Thêm kết quả vào chủ đề'),version=dialogVersion,owner=actor();
  const body=el('div'),status=el('p',null,'hint'),more=button('Xem thêm',()=>page(next));
  const active=()=>dialog.open&&version===dialogVersion&&owner===actor()&&!root.hidden;
  status.setAttribute('role','status');box.append(el('p','Chọn kết quả từ lịch sử của bạn. Thêm và xem lại không gọi AI.','hint'),status,body,more);
  let next=0,loading=false;
  async function page(offset){
   if(loading||offset===null)return;
   loading=true;more.disabled=true;
   try{
    const data=await api('/api/research/history?kind=answers&offset='+offset);
    if(!active())return;
    for(const item of data.items){
     const row=el('div',null,'topic-history-row');
     const add=button('Thêm',async()=>{
      if(add.disabled||!active())return;add.disabled=true;
      try{
       await api('/api/account/research-topics/'+topicId+'/answers','POST',{runId:item.id});
       if(!active())return;
       close();await load();
       if(owner===actor()&&!root.hidden)await open(topicId);
      }catch(error){if(active()){status.textContent=error.message;add.disabled=false;}}
     });
     add.disabled=!item.canOpen;row.append(el('span',item.question),add);body.append(row);
    }
    next=data.nextOffset;more.hidden=next===null;status.textContent=data.total?`${data.total} lượt trong lịch sử`:'Chưa có kết quả. Hãy nghiên cứu một câu hỏi trước.';
   }catch(error){if(active())status.textContent=error.message;}
   finally{loading=false;more.disabled=false;}
  }
  await page(0);
 }
 async function draw(){dispose();if(tab!=='overview'||root.hidden||!answer)return;const node=$('topic-source-chart');if(!node)return;const values=JSON.parse(node.dataset.values||'[]');if(!values.length){node.textContent='Chưa có bằng chứng được trích dẫn.';return;}const ticket=epoch;try{if(!window.echarts){chartPromise??=new Promise((resolve,reject)=>{const s=el('script');s.src='/vendor/echarts.v6.1.0.min.js';s.onload=resolve;s.onerror=()=>{chartPromise=null;s.remove();reject(Error('Biểu đồ chưa tải được; xem số liệu bên dưới.'));};document.head.append(s);});await chartPromise;}if(ticket!==epoch||root.hidden||tab!=='overview'||!node.isConnected||!window.echarts)return;dispose();chart=echarts.init(node);chart.setOption({animation:!reduced.matches,color:['#7662e8','#2889da','#16a89b','#d9922d','#dd6589'],series:[{type:'pie',radius:['56%','84%'],label:{show:false},data:values,itemStyle:{borderRadius:5}}]});}catch(e){if(node.isConnected)node.textContent=e.message;}}
 new ResizeObserver(()=>chart?.resize()).observe(main);reduced.addEventListener('change',draw);
 new MutationObserver(syncPage).observe(root,{attributes:true,attributeFilter:['hidden']});
 window.addEventListener('pagehide',dispose);
 window.addEventListener('research-answer-rendered',e=>{lastAnswer=e.detail;const area=$('discovery-results');if(!lastAnswer?.id||!window.businessSession?.user)return;const b=button('Lưu vào chủ đề nghiên cứu',async()=>{showPage('research');await load();const box=modal('Lưu kết quả vào chủ đề'),status=el('p');box.append(status);if(!topics.length){box.append(el('p','Tạo chủ đề trước, sau đó thêm kết quả từ Lịch sử.'),button('Tạo chủ đề',()=>{close();edit();}));return;}for(const t of topics)box.append(button(t.name,async()=>{try{await api('/api/account/research-topics/'+t.id+'/answers','POST',{runId:e.detail.id});close();await load();await open(t.id);}catch(err){status.textContent=err.message;}}));},'topic-primary');area.prepend(b);});
 async function exportEvaluation(b){
  const ticket=epoch,topicId=selected.id,answerId=answer.id;b.disabled=true;notice.textContent='Đang kiểm tra nguồn và chuẩn bị bộ đánh giá…';
  try{const data=await api(`/api/account/research-topics/${topicId}/answers/${answerId}/evaluation`);if(ticket!==epoch||root.hidden)return;
   const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='topic-evaluation-'+answerId+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   notice.textContent='Đã tải bộ đánh giá kèm nội dung nguồn. Nhãn chấm điểm đang để trống; không dùng thêm lượt AI.';
  }catch(e){if(ticket===epoch)error(e);}finally{b.disabled=false;}
 }
 window.inspectResearchFinding=inspect;
 window.addEventListener('topic-synthesis-saved',async e=>{if(root.hidden||selected?.id!==e.detail.topicId)return;await load();await readAnswer(e.detail.answerId);switchTab('overview');});
 render();syncPage();
})();
