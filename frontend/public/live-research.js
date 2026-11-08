/* Search native platform interfaces on demand; normal corpus research stays fast. */
(()=>{
 const form=$('discovery-form'),panel=el('details',null,'live-research-options');
 form.classList.add('bt-collection-form');
 panel.append(el('summary','Nâng cao · Tìm trực tiếp trên mạng xã hội'));
 const help=el('p','Tìm bằng chức năng tìm kiếm của từng nền tảng, sau đó tải bài và bình luận. Có thể mất vài phút; một số nguồn cần phiên đăng nhập trên server.','hint');
 const platforms=el('div',null,'live-platforms');const names={facebook:'Facebook',threads:'Threads',tiktok:'TikTok',youtube:'YouTube',reddit:'Reddit'};
 const sortInputs={},timeInputs={},setupHints={},gateHints={},sortLabels={relevance:'Liên quan · nền tảng xếp hạng',recent:'Mới nhất',top:'Top · điểm Reddit',popular:'Phổ biến · YouTube'};
 const timeLabels={all:'Không giới hạn thời gian',hour:'Giờ gần đây',day:'Ngày gần đây',week:'Tuần gần đây',month:'Tháng gần đây',year:'Năm gần đây'};
 for(const [id,name]of Object.entries(names)){
  const choice=el('div',null,'live-platform-choice'),label=el('label'),input=el('input');input.type='checkbox';input.value=id;input.checked=true;label.append(input,el('span',name));
  const sort=el('select');sort.id='live-sort-'+id;sort.setAttribute('aria-label','Thứ tự tìm trên '+name);sort.hidden=true;sortInputs[id]=sort;
  const time=el('select');time.id='live-time-'+id;time.setAttribute('aria-label','Thời gian bài đăng trên '+name);time.hidden=true;timeInputs[id]=time;
  const setup=el('small',null,'hint');setup.hidden=true;setupHints[id]=setup;const gateHint=SourceGateHint.create();gateHints[id]=gateHint;choice.append(label,sort,time,setup,gateHint.element);platforms.append(choice);
 }
 const controls=el('div',null,'live-options-row'),all=el('button','Chọn tất cả','secondary');all.type='button';all.onclick=()=>{platforms.querySelectorAll('input:not(:disabled)').forEach(i=>i.checked=true);updateComposer();};
 const keywordLabel=el('label','Từ khóa tìm trên nền tảng'),keyword=el('input');keyword.id='live-search-query';keyword.type='text';keyword.maxLength=650;keyword.placeholder='Để trống: dùng nguyên câu hỏi ở trên';keywordLabel.append(keyword);
 const resultLabel=el('label','Kết quả mỗi nền tảng'),resultLimit=el('select');resultLimit.id='live-result-limit';for(const value of [5,10,20]){const option=el('option',String(value));option.value=value;option.selected=value===10;resultLimit.append(option);}resultLabel.append(resultLimit);
 const countLabel=el('label','Bài tải bình luận mỗi nền tảng'),count=el('select');count.id='live-post-limit';for(const value of [1,2]){const option=el('option',String(value));option.value=value;count.append(option);}countLabel.append(count);
 const aiLabel=el('label',null,'live-ai-option'),ai=el('input');ai.type='checkbox';ai.id='live-use-ai';aiLabel.append(ai,el('span','AI tổng hợp câu trả lời (+1 lượt)'));controls.append(all,countLabel,aiLabel);
 const extra=el('details');extra.append(el('summary','Bổ sung URL bài viết (tùy chọn)'));const urls=el('textarea');urls.rows=3;urls.placeholder='Mỗi dòng một URL bài viết trên nền tảng đã chọn';urls.setAttribute('aria-label','URL bổ sung');extra.append(urls,el('small','URL bổ sung được ưu tiên và không qua bộ lọc thời gian của search.','hint'));
 const info=el('p','1 lượt tìm trực tiếp · tối đa 50 bình luận/bài · không tìm được bài khả dụng sẽ hoàn lượt. Bật AI sẽ dùng thêm tối đa 1 lượt nghiên cứu.','hint');
 const launch=el('button','Tìm trực tiếp trên nền tảng','primary');launch.type='button';launch.id='live-search-start';
 controls.prepend(resultLabel);
 const composer=CollectionWorkspaceView.create();
 composer.slots.query.append(help,keywordLabel);
 composer.slots.sources.append(platforms);
 composer.slots.limits.append(controls);
 composer.slots.advanced.append(extra);
 composer.slots.footer.append(info,launch);
 panel.append(composer.element);form.append(panel);
 let identityLabel='Nhập tên thương hiệu',identityPhase='Manual';
 function updateComposer(){
  const selected=platforms.querySelectorAll('input:checked:not(:disabled)').length;
  const focus=$('research-focus').value.trim(),question=$('discovery-query').value.trim();
  const statusLabel=identityPhase==='Loading'?'Đang tải hồ sơ':identityPhase==='Blocked'?'Hồ sơ chưa sẵn sàng':!focus?'Nhập tên thương hiệu':!question?'Nhập câu hỏi thu thập':!selected?'Chọn nền tảng thu thập':'Sẵn sàng';
  composer.update({platforms:selected,resultsPerPlatform:Number(resultLimit.value),postsPerPlatform:Number(count.value),identityLabel:identityPhase==='Manual'?(focus||'Chưa chọn'):identityLabel,statusLabel,ready:statusLabel==='Sẵn sàng',busy});
 }

 panel.addEventListener('change',updateComposer);
 form.addEventListener('input',updateComposer);
 const output=el('section',null,'live-research-output');output.hidden=true;$('discovery-results').after(output);
 const motionHost=el('div',null,'live-processing-host');output.before(motionHost);let motion=null;
 let timer=null,busy=false,current=null,signature='',requestKey='',configured=false,terminal=false,viewVersion=0;
 const actor=()=>window.businessSession?.user?.id||'local';
 let viewActor=actor();
 const identity=CollectionIdentity.mount({host:composer.slots.scope,focus:$('research-focus'),keyword,urls,onChange:(value,phase)=>{identityLabel=value;identityPhase=phase;updateComposer();}});
 function createResultView(){return CollectionResultView.create({
  onCancel:async id=>{await api('/api/research/live/'+id+'/cancel','POST',{});if(viewActor===actor())await poll();},
  onOpenThread:id=>perform(()=>openThread(id)),
  onOpenComment:(postId,id)=>perform(()=>openThread(postId,id))
 });}
 let resultView=createResultView();
 window.addEventListener('brandtracker:page',()=>{
  if(viewActor===actor())return;
  viewActor=actor();viewVersion++;clearTimeout(timer);current=null;busy=false;signature='';requestKey='';
  motion?.dispose();motion=null;resultView.dispose();resultView=createResultView();output.replaceChildren();output.hidden=true;launch.disabled=false;
  updateComposer();
 });
 const storageKey=()=> 'problemradar.live.'+(window.businessSession?.user?.id||'local');
 const labels={Stopped:'Đã dừng',Waiting:'Chờ',Searching:'Đang tìm trên nền tảng',Collecting:'Đang tải bình luận',Collected:'Đã thu thập',Partial:'Một phần',Unavailable:'Chưa có dữ liệu',Queued:'Đang chờ',Running:'Đang thực hiện',Complete:'Hoàn tất phạm vi',NoResults:'Chưa tìm được bài khả dụng',Failed:'Chưa hoàn tất',Cancelled:'Đã dừng',Expired:'Kết quả hết hiệu lực'};
 const reasons={BrandScopeRequired:'Lượt cũ thiếu đối tượng thương hiệu đã dừng và hoàn lượt thu thập.',NativeSearchPageUnavailable:'Trang tìm kiếm chưa khả dụng cho phiên này.',NativeSearchPlatformError:'Nền tảng báo lỗi khi tìm kiếm.',AiSynthesisRunning:'Đang tổng hợp AI từ các bài vừa thu thập.',NativeBrowserNotInstalled:'Server chưa cài trình duyệt tìm kiếm.',NativeSearchLoginRequired:'Nền tảng yêu cầu đăng nhập.',NativeSearchChallenge:'Nền tảng yêu cầu xác minh. Đã dừng.',NativeSearchAccessDenied:'Nền tảng từ chối truy cập.',NativeSearchTimeout:'Nền tảng phản hồi quá lâu.',NativeSearchUnavailable:'Chưa truy cập được tìm kiếm.',NativeSearchNoVisibleResults:'Chưa thấy kết quả bài viết trên trang tìm kiếm.',NoSupportedPostUrls:'Có kết quả nhưng URL chưa được bộ thu thập hỗ trợ.',SourceDisabled:'Nguồn chưa bật.',CommentBudget:'Đạt giới hạn 50 bình luận.',RequestBudget:'Đạt giới hạn lượt tải.',LiveResearchTimeLimit:'Đạt giới hạn thời gian.',LiveResearchInterrupted:'Lượt tìm bị gián đoạn; tạo lượt mới để tiếp tục.',AiSynthesisUnavailable:'AI chưa tổng hợp được; bằng chứng vẫn có bên dưới.', 'AiUnavailable:402':'Đã có bằng chứng; không đủ lượt để tổng hợp AI.'};
 Object.assign(reasons,{NativeSessionInvalid:'Phiên trên server không hợp lệ; quản trị viên cần tạo lại.',NativeSessionExpired:'Phiên đã hết hiệu lực; cần đăng nhập lại trên server.',NativeSessionHostMismatch:'URL nằm ngoài phạm vi phiên của nền tảng.',SearchRateLimited:'Nền tảng đang giới hạn lượt tìm kiếm.'});
 const reason=code=>reasons[code]||friendlyErrors[code]||code;
 Object.assign(reasons,SourceHealthModel.labels);
 function render(result){
  const running=['Queued','Running'].includes(result.state);
  if(running&&(!motion||motion.disposed))motion=window.ProcessingStudio?.create(motionHost,{kind:'live',title:'Đang nhận tiến độ từ các nền tảng'});
  if(motion){
   const progress=result.progress||[],items=[];
   for(const p of progress)for(const hit of p.search?.hits||[])if(hit.title||hit.snippet)items.push({id:hit.url,kind:'Post',source:names[p.source]||p.source,text:[hit.title,hit.snippet].filter(Boolean).join(' · ').slice(0,240),state:'Context'});
   for(const e of result.evidence||[])for(const c of e.comments||[])if(c.body)items.push({id:c.id,kind:'Comment',source:e.post.source,text:c.body.slice(0,240),state:'Complete'});
   const title=result.errorCode==='AiSynthesisRunning'?reasons.AiSynthesisRunning:progress.some(p=>p.state==='Collecting')?'Đang tải bài viết & comment':progress.some(p=>p.state==='Searching')?'Đang tìm trực tiếp trên nền tảng':running?'Chờ cập nhật từ nền tảng':'Tiến độ · '+(labels[result.state]||result.state);
   motion.update({state:result.state,stage:running?'live':['Complete','Partial','NoResults'].includes(result.state)?'complete':'failed',title,summary:`${progress.reduce((n,p)=>n+(p.found||0),0)} kết quả · ${progress.reduce((n,p)=>n+(p.collected||0),0)} bài đã tải`,items});
  }
  output.hidden=false;
  if(!resultView.element.isConnected)output.replaceChildren(resultView.element);
  resultView.update(CollectionResultModel.from(result,{names,labels,reason,timeLabels}));
  updateComposer();
  if(result.answer)window.renderResearchAnswer?.(result.answer);
  window.dispatchEvent(new CustomEvent('brandtracker:live-result-rendered',{detail:{id:result.id,answer:result.answer||null}}));
 }
 async function poll(){
  if(!current||viewActor!==actor())return;const ticket=viewVersion,capturedActor=actor();
  try{const result=await api('/api/research/live/'+current);if(ticket!==viewVersion||capturedActor!==actor())return;render(result);
   busy=['Queued','Running'].includes(result.state);launch.disabled=busy;updateComposer();
   if(busy)timer=setTimeout(poll,2000);else{terminal=true;$('discovery-status').textContent=labels[result.state]||result.state;launch.textContent='Tạo lượt tìm trực tiếp mới';}
  }catch(e){if(ticket!==viewVersion||capturedActor!==actor())return;busy=false;launch.disabled=false;output.hidden=false;output.replaceChildren(el('p',e.message,'comment-error'));const retry=el('button','Kiểm tra tiến độ','secondary');retry.type='button';retry.onclick=poll;output.append(retry);}
 }
 async function capabilities(force=false){
  if(configured&&!force)return;
  try{const result=await api('/api/research/live/capabilities');configured=true;
   const setupLabels={ApiConfigured:'API đã cấu hình',ApiNotConfigured:'API chưa cấu hình',Disabled:'Tìm trực tiếp đang tắt',ScriptMissing:'Server chưa sẵn sàng tìm trực tiếp',NodeMissing:'Server chưa sẵn sàng tìm trực tiếp',RuntimeProbeMissing:'Server cần cập nhật bộ tìm kiếm',BrowserMissing:'Server chưa cài trình duyệt tìm kiếm',BrowserLaunchFailed:'Chưa khởi chạy được trình duyệt tìm kiếm',RuntimeProbeTimeout:'Kiểm tra trình duyệt quá thời gian chờ',SessionPresentUnverified:'Có phiên · cần kiểm tra hiệu lực',SessionMissing:'Chưa có phiên trên server · nền tảng có thể yêu cầu đăng nhập',AnonymousUnverified:'Trình duyệt sẵn sàng · đang dùng phiên ẩn danh'};
   for(const p of result.platforms){
    const input=platforms.querySelector(`input[value="${p.id}"]`);if(input){const wasDisabled=input.disabled;input.disabled=!p.enabled;if(!p.enabled)input.checked=false;else if(wasDisabled)input.checked=true;input.closest('label').title=p.enabled?'':'Nguồn chưa bật trên server';}
    const sort=sortInputs[p.id];if(sort){sort.replaceChildren();for(const value of p.sorts||['relevance']){const option=el('option',p.id==='threads'&&value==='relevance'?'Top · Threads':sortLabels[value]||value);option.value=value;sort.append(option);}sort.hidden=false;sort.disabled=!p.enabled||sort.options.length<2;}
    const time=timeInputs[p.id];if(time){time.replaceChildren();for(const value of p.timeRanges||['all']){const option=el('option',timeLabels[value]||value);option.value=value;time.append(option);}time.hidden=time.options.length<2;time.disabled=!p.enabled||time.options.length<2;}
    const setup=setupHints[p.id];if(setup&&p.setup){setup.textContent=setupLabels[p.setup]||p.setup;setup.hidden=false;}
    gateHints[p.id]?.update(SourceHealthModel.gate(p.gate));
   }
   updateComposer();
   if(!result.enabled){launch.disabled=true;help.textContent=result.configured===true?'Bộ tìm kiếm trực tiếp chưa sẵn sàng. Quản trị viên cần kiểm tra môi trường chạy.':'Tìm kiếm trực tiếp chưa bật trên server.';}
  }catch(e){help.textContent=e.message;}
 }
 panel.addEventListener('toggle',()=>{if(panel.open)capabilities();});
 const refreshSources=el('button','Cập nhật trạng thái nguồn','secondary');refreshSources.type='button';refreshSources.id='live-source-status-refresh';refreshSources.onclick=async()=>{refreshSources.disabled=true;try{await capabilities(true);}finally{refreshSources.disabled=false;}};composer.slots.sources.prepend(refreshSources);
 launch.onclick=async()=>{
  if(busy)return;
  let selection;
  try{selection=identity.selection();}catch(error){help.textContent=error.message;return;}
  const q=$('discovery-query').value.trim();const selected=[...platforms.querySelectorAll('input:checked:not(:disabled)')].map(i=>i.value);
  if(!q||!$('research-focus')?.value.trim()||!selected.length){help.textContent='Nhập đối tượng thương hiệu, câu hỏi và chọn ít nhất một nền tảng đang bật.';$('research-focus')?.reportValidity();return;}
  const request={q,platforms:selected,sorts:Object.fromEntries(selected.map(id=>[id,sortInputs[id].value||'relevance'])),timeRanges:Object.fromEntries(selected.map(id=>[id,timeInputs[id].value||'all'])),synthesize:ai.checked,postsPerPlatform:Number(count.value),searchLimit:Number(resultLimit.value),searchQuery:keyword.value.trim()||null,seedUrls:urls.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),focus:$('research-focus')?.value.trim()||null};
  if(selection){delete request.focus;delete request.searchQuery;request.seedUrls=[];request.identity=selection;}
  const capturedActor=actor();viewActor=capturedActor;
  const next=JSON.stringify(request);if(signature!==next||!requestKey||terminal){signature=next;requestKey=crypto.randomUUID();}terminal=false;viewVersion++;
  try{sessionStorage.setItem(storageKey()+'.request',JSON.stringify({signature,requestKey}));}catch{}
  busy=true;launch.disabled=true;updateComposer();clearTimeout(timer);showPage('collected');$('discovery-title').textContent=q;$('discovery-results').replaceChildren();$('discovery-overview').hidden=true;$('research-brief').hidden=true;window.setDiscoveryNetworkItems?.(null);
  motion?.dispose();motion=window.ProcessingStudio?.create(motionHost,{kind:'live',question:q,title:'Đang gửi yêu cầu tìm trực tiếp',focus:true});
  output.hidden=false;output.replaceChildren(el('p','Đang tạo lượt tìm kiếm trực tiếp…','hint'));
  try{const result=await api('/api/research/live','POST',{...request,requestKey});if(capturedActor!==actor())return;current=result.id;try{sessionStorage.setItem(storageKey()+'.id',current);}catch{}await poll();}
  catch(e){if(capturedActor!==actor())return;busy=false;launch.disabled=false;updateComposer();motion?.finish({failed:true,title:'Chưa tạo được lượt tìm'});output.replaceChildren(el('p',e.message,'comment-error'));}
 };
 window.openNativeResearch=()=>{showPage('collect');panel.open=true;launch.focus();};
 window.openLiveResearchHistory=id=>{current=id;viewVersion++;clearTimeout(timer);showPage('collected');poll();};
 const resume=el('button','Xem lượt tìm gần nhất','secondary');resume.type='button';resume.onclick=()=>{
  let saved;try{current=sessionStorage.getItem(storageKey()+'.id');saved=JSON.parse(sessionStorage.getItem(storageKey()+'.request')||'null');}catch{}
  if(saved){signature=saved.signature;requestKey=saved.requestKey;}
  if(!current){help.textContent='Chưa có lượt tìm đã lưu trong tab này.';return;}
  viewVersion++;showPage('collected');clearTimeout(timer);poll();
 };composer.slots.footer.append(resume);
 form.addEventListener('submit',()=>{viewVersion++;clearTimeout(timer);motion?.dispose();motion=null;output.hidden=true;busy=false;launch.disabled=false;});
 const more=el('button','Tìm thêm trực tiếp trên mạng xã hội','secondary live-search-more');more.type='button';more.onclick=window.openNativeResearch;$('discovery-results').after(more);
})();
