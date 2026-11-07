/* Search native platform interfaces on demand; normal corpus research stays fast. */
(()=>{
 const form=$('discovery-form'),panel=el('details',null,'live-research-options');
 panel.append(el('summary','Nâng cao · Tìm trực tiếp trên mạng xã hội'));
 const help=el('p','Tìm bằng chức năng tìm kiếm của từng nền tảng, sau đó tải bài và bình luận. Có thể mất vài phút; một số nguồn cần phiên đăng nhập trên server.','hint');
 const platforms=el('div',null,'live-platforms');const names={facebook:'Facebook',threads:'Threads',tiktok:'TikTok',youtube:'YouTube',reddit:'Reddit'};
 const sortInputs={},timeInputs={},setupHints={},sortLabels={relevance:'Liên quan · nền tảng xếp hạng',recent:'Mới nhất',top:'Top · điểm Reddit',popular:'Phổ biến · YouTube'};
 const timeLabels={all:'Không giới hạn thời gian',hour:'Giờ gần đây',day:'Ngày gần đây',week:'Tuần gần đây',month:'Tháng gần đây',year:'Năm gần đây'};
 for(const [id,name]of Object.entries(names)){
  const choice=el('div',null,'live-platform-choice'),label=el('label'),input=el('input');input.type='checkbox';input.value=id;input.checked=true;label.append(input,el('span',name));
  const sort=el('select');sort.id='live-sort-'+id;sort.setAttribute('aria-label','Thứ tự tìm trên '+name);sort.hidden=true;sortInputs[id]=sort;
  const time=el('select');time.id='live-time-'+id;time.setAttribute('aria-label','Thời gian bài đăng trên '+name);time.hidden=true;timeInputs[id]=time;
  const setup=el('small',null,'hint');setup.hidden=true;setupHints[id]=setup;choice.append(label,sort,time,setup);platforms.append(choice);
 }
 const controls=el('div',null,'live-options-row'),all=el('button','Chọn tất cả','secondary');all.type='button';all.onclick=()=>platforms.querySelectorAll('input:not(:disabled)').forEach(i=>i.checked=true);
 const keywordLabel=el('label','Từ khóa tìm trên nền tảng'),keyword=el('input');keyword.id='live-search-query';keyword.type='text';keyword.maxLength=650;keyword.placeholder='Để trống: dùng nguyên câu hỏi ở trên';keywordLabel.append(keyword);
 const resultLabel=el('label','Kết quả mỗi nền tảng'),resultLimit=el('select');resultLimit.id='live-result-limit';for(const value of [5,10,20]){const option=el('option',String(value));option.value=value;option.selected=value===10;resultLimit.append(option);}resultLabel.append(resultLimit);
 const countLabel=el('label','Bài tải bình luận mỗi nền tảng'),count=el('select');count.id='live-post-limit';for(const value of [1,2]){const option=el('option',String(value));option.value=value;count.append(option);}countLabel.append(count);
 const aiLabel=el('label',null,'live-ai-option'),ai=el('input');ai.type='checkbox';ai.id='live-use-ai';aiLabel.append(ai,el('span','AI tổng hợp câu trả lời (+1 lượt)'));controls.append(all,countLabel,aiLabel);
 const extra=el('details');extra.append(el('summary','Bổ sung URL bài viết (tùy chọn)'));const urls=el('textarea');urls.rows=3;urls.placeholder='Mỗi dòng một URL bài viết trên nền tảng đã chọn';urls.setAttribute('aria-label','URL bổ sung');extra.append(urls,el('small','URL bổ sung được ưu tiên và không qua bộ lọc thời gian của search.','hint'));
 const info=el('p','1 lượt tìm trực tiếp · tối đa 50 bình luận/bài · không tìm được bài khả dụng sẽ hoàn lượt. Bật AI sẽ dùng thêm tối đa 1 lượt nghiên cứu.','hint');
 const launch=el('button','Tìm trực tiếp trên nền tảng','primary');launch.type='button';launch.id='live-search-start';
 controls.prepend(resultLabel);panel.append(help,keywordLabel,platforms,controls,extra,info,launch);form.append(panel);
 const output=el('section',null,'live-research-output');output.hidden=true;$('discovery-results').after(output);
 const motionHost=el('div',null,'live-processing-host');output.before(motionHost);let motion=null;
 let timer=null,busy=false,current=null,signature='',requestKey='',configured=false,terminal=false,viewVersion=0;
 const storageKey=()=> 'problemradar.live.'+(window.businessSession?.user?.id||'local');
 const labels={Stopped:'Đã dừng',Waiting:'Chờ',Searching:'Đang tìm trên nền tảng',Collecting:'Đang tải bình luận',Collected:'Đã thu thập',Partial:'Một phần',Unavailable:'Chưa có dữ liệu',Queued:'Đang chờ',Running:'Đang thực hiện',Complete:'Hoàn tất phạm vi',NoResults:'Chưa tìm được bài khả dụng',Failed:'Chưa hoàn tất',Cancelled:'Đã dừng',Expired:'Kết quả hết hiệu lực'};
 const reasons={BrandScopeRequired:'Lượt cũ thiếu đối tượng thương hiệu đã dừng và hoàn lượt thu thập.',NativeSearchPageUnavailable:'Trang tìm kiếm chưa khả dụng cho phiên này.',NativeSearchPlatformError:'Nền tảng báo lỗi khi tìm kiếm.',AiSynthesisRunning:'Đang tổng hợp AI từ các bài vừa thu thập.',NativeBrowserNotInstalled:'Server chưa cài trình duyệt tìm kiếm.',NativeSearchLoginRequired:'Nền tảng yêu cầu đăng nhập.',NativeSearchChallenge:'Nền tảng yêu cầu xác minh. Đã dừng.',NativeSearchAccessDenied:'Nền tảng từ chối truy cập.',NativeSearchTimeout:'Nền tảng phản hồi quá lâu.',NativeSearchUnavailable:'Chưa truy cập được tìm kiếm.',NativeSearchNoVisibleResults:'Chưa thấy kết quả bài viết trên trang tìm kiếm.',NoSupportedPostUrls:'Có kết quả nhưng URL chưa được bộ thu thập hỗ trợ.',SourceDisabled:'Nguồn chưa bật.',CommentBudget:'Đạt giới hạn 50 bình luận.',RequestBudget:'Đạt giới hạn lượt tải.',LiveResearchTimeLimit:'Đạt giới hạn thời gian.',LiveResearchInterrupted:'Lượt tìm bị gián đoạn; tạo lượt mới để tiếp tục.',AiSynthesisUnavailable:'AI chưa tổng hợp được; bằng chứng vẫn có bên dưới.', 'AiUnavailable:402':'Đã có bằng chứng; không đủ lượt để tổng hợp AI.'};
 Object.assign(reasons,{NativeSessionInvalid:'Phiên trên server không hợp lệ; quản trị viên cần tạo lại.',NativeSessionExpired:'Phiên đã hết hiệu lực; cần đăng nhập lại trên server.',NativeSessionHostMismatch:'URL nằm ngoài phạm vi phiên của nền tảng.',SearchRateLimited:'Nền tảng đang giới hạn lượt tìm kiếm.'});
 const reason=code=>reasons[code]||friendlyErrors[code]||code;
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
  output.hidden=false;output.replaceChildren(el('h2','Tìm trực tiếp · '+(labels[result.state]||result.state)),el('p',result.coverage,'hint'));
  if(result.errorCode)output.append(el('p',reason(result.errorCode),'hint'));
  const progress=el('div',null,'live-progress');
  for(const p of result.progress||[]){const row=el('div');row.append(el('strong',names[p.source]||p.source),el('span',(labels[p.state]||p.state)+` · ${p.found} kết quả · ${p.collected} bài đã tải`));if(p.detail)row.append(el('small',reason(p.detail)));if(p.search?.searchUrl)row.append(sourceLink(p.search.searchUrl,'Kiểm tra search gốc ↗'));progress.append(row);}output.append(progress);
  for(const p of result.progress||[]){
   const search=p.search;if(!search?.urls?.length)continue;
   const list=el('details',null,'live-native-results');list.open=true;list.append(el('summary',`${names[p.source]||p.source} · ${search.urls.length} kết quả từ nền tảng`));
   if(search.query)list.append(el('p','Từ khóa: '+search.query,'hint'));
   if(search.limitation)list.append(el('p','Kết quả một phần · '+reason(search.limitation),'hint'));
   if(search.ranking)list.append(el('small','Thứ tự: '+({ 'platform-relevance':'Liên quan','platform-top':p.source==='threads'?'Top của Threads':'Top · điểm Reddit','platform-recent':'Mới nhất','platform-popular':'Phổ biến · YouTube'}[search.ranking]||search.ranking),'hint'));
   list.append(el('p','Thời gian bài đăng: '+(timeLabels[search.timeRange||'all']||search.timeRange)+' · theo bộ lọc của nền tảng','hint'));
   if(search.observedUtc)list.append(el('small','Đã tìm lúc '+new Date(search.observedUtc).toLocaleString('vi-VN'),'hint'));
   if(search.searchUrl)list.append(sourceLink(search.searchUrl,'Mở trang tìm kiếm gốc ↗'));
   const ordered=el('ol');
   for(const [i,url] of search.urls.entries()){
    const hit=search.hits?.find(h=>h.url===url),item=el('li');item.append(sourceLink(url,hit?.title||url));
    if(hit?.snippet)item.append(el('p',hit.snippet));
    const metadata=[];if(hit?.community)metadata.push('r/'+hit.community);if(hit?.score!=null)metadata.push(hit.score+(p.source==='tiktok'?' lượt thích':' điểm'));if(hit?.reportedComments!=null)metadata.push(hit.reportedComments+' bình luận');if(hit?.publishedUtc)metadata.push(new Date(hit.publishedUtc).toLocaleDateString('vi-VN'));
    if(metadata.length)item.append(el('p',metadata.join(' · '),'hint'));
    const loaded=p.collectedUrls?.includes(url)??(result.evidence||[]).some(e=>e.post.permalink===url);
    item.append(el('small',loaded?'Đã tải bài trong lượt tìm này':'Kết quả tìm kiếm · chưa xác minh nội dung','hint'));ordered.append(item);
   }list.append(ordered);output.append(list);
  }
  if(['Queued','Running'].includes(result.state)){const cancel=el('button','Dừng tìm kiếm','secondary');cancel.type='button';cancel.onclick=async()=>{cancel.disabled=true;try{await api('/api/research/live/'+result.id+'/cancel','POST',{});cancel.textContent='Đang dừng…';}catch(e){cancel.disabled=false;output.append(el('p',e.message,'comment-error'));}};output.append(cancel);}
  for(const item of result.evidence||[]){const card=el('article',null,'live-evidence'),open=el('button',item.post.title||'Bài viết','text-button');open.type='button';open.onclick=()=>perform(()=>openThread(item.post.id));card.append(el('span',names[item.post.source]||item.post.source,'hint'),open);
   if(item.post.body)card.append(el('p',item.post.body));
   if(item.post.permalink)card.append(sourceLink(item.post.permalink,'Bài viết gốc ↗'));
   for(const c of item.comments||[]){const quote=el('blockquote',c.body||'[Nội dung không khả dụng]');const read=el('button','Xem ngữ cảnh →','secondary');read.type='button';read.onclick=()=>perform(()=>openThread(item.post.id,c.id));quote.append(read);card.append(quote);}output.append(card);
  }
  if(result.answer)window.renderResearchAnswer?.(result.answer);
  window.dispatchEvent(new CustomEvent('brandtracker:live-result-rendered',{detail:{id:result.id,answer:result.answer||null}}));
 }
 async function poll(){
  if(!current)return;const ticket=viewVersion;
  try{const result=await api('/api/research/live/'+current);if(ticket!==viewVersion)return;render(result);
   busy=['Queued','Running'].includes(result.state);launch.disabled=busy;
   if(busy)timer=setTimeout(poll,2000);else{terminal=true;$('discovery-status').textContent=labels[result.state]||result.state;launch.textContent='Tạo lượt tìm trực tiếp mới';}
  }catch(e){if(ticket!==viewVersion)return;busy=false;launch.disabled=false;output.hidden=false;output.replaceChildren(el('p',e.message,'comment-error'));const retry=el('button','Kiểm tra tiến độ','secondary');retry.type='button';retry.onclick=poll;output.append(retry);}
 }
 async function capabilities(){
  if(configured)return;
  try{const result=await api('/api/research/live/capabilities');configured=true;
   const setupLabels={ApiConfigured:'API đã cấu hình',ApiNotConfigured:'API chưa cấu hình',Disabled:'Tìm trực tiếp đang tắt',ScriptMissing:'Server chưa sẵn sàng tìm trực tiếp',NodeMissing:'Server chưa sẵn sàng tìm trực tiếp',RuntimeProbeMissing:'Server cần cập nhật bộ tìm kiếm',BrowserMissing:'Server chưa cài trình duyệt tìm kiếm',BrowserLaunchFailed:'Chưa khởi chạy được trình duyệt tìm kiếm',RuntimeProbeTimeout:'Kiểm tra trình duyệt quá thời gian chờ',SessionPresentUnverified:'Có phiên · cần kiểm tra hiệu lực',SessionMissing:'Chưa có phiên · nền tảng có thể yêu cầu đăng nhập',AnonymousUnverified:'Trình duyệt sẵn sàng · đang dùng phiên ẩn danh'};
   for(const p of result.platforms){
    const input=platforms.querySelector(`input[value="${p.id}"]`);if(input&&!p.enabled){input.checked=false;input.disabled=true;input.closest('label').title='Nguồn chưa bật trên server';}
    const sort=sortInputs[p.id];if(sort){sort.replaceChildren();for(const value of p.sorts||['relevance']){const option=el('option',p.id==='threads'&&value==='relevance'?'Top · Threads':sortLabels[value]||value);option.value=value;sort.append(option);}sort.hidden=false;sort.disabled=!p.enabled||sort.options.length<2;}
    const time=timeInputs[p.id];if(time){time.replaceChildren();for(const value of p.timeRanges||['all']){const option=el('option',timeLabels[value]||value);option.value=value;time.append(option);}time.hidden=time.options.length<2;time.disabled=!p.enabled||time.options.length<2;}
    const setup=setupHints[p.id];if(setup&&p.setup){setup.textContent=setupLabels[p.setup]||p.setup;setup.hidden=false;}
   }
   if(!result.enabled){launch.disabled=true;help.textContent=result.configured===true?'Bộ tìm kiếm trực tiếp chưa sẵn sàng. Quản trị viên cần kiểm tra môi trường chạy.':'Tìm kiếm trực tiếp chưa bật trên server.';}
  }catch(e){help.textContent=e.message;}
 }
 panel.addEventListener('toggle',()=>{if(panel.open)capabilities();});
 launch.onclick=async()=>{
  if(busy)return;const q=$('discovery-query').value.trim();const selected=[...platforms.querySelectorAll('input:checked:not(:disabled)')].map(i=>i.value);
  if(!q||!$('research-focus')?.value.trim()||!selected.length){help.textContent='Nhập đối tượng thương hiệu, câu hỏi và chọn ít nhất một nền tảng đang bật.';$('research-focus')?.reportValidity();return;}
  const request={q,platforms:selected,sorts:Object.fromEntries(selected.map(id=>[id,sortInputs[id].value||'relevance'])),timeRanges:Object.fromEntries(selected.map(id=>[id,timeInputs[id].value||'all'])),synthesize:ai.checked,postsPerPlatform:Number(count.value),searchLimit:Number(resultLimit.value),searchQuery:keyword.value.trim()||null,seedUrls:urls.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),focus:$('research-focus')?.value.trim()||null};
  const next=JSON.stringify(request);if(signature!==next||!requestKey||terminal){signature=next;requestKey=crypto.randomUUID();}terminal=false;viewVersion++;
  try{sessionStorage.setItem(storageKey()+'.request',JSON.stringify({signature,requestKey}));}catch{}
  busy=true;launch.disabled=true;clearTimeout(timer);showPage('collected');$('discovery-title').textContent=q;$('discovery-results').replaceChildren();$('discovery-overview').hidden=true;$('research-brief').hidden=true;window.setDiscoveryNetworkItems?.(null);
  motion?.dispose();motion=window.ProcessingStudio?.create(motionHost,{kind:'live',question:q,title:'Đang gửi yêu cầu tìm trực tiếp',focus:true});
  output.hidden=false;output.replaceChildren(el('p','Đang tạo lượt tìm kiếm trực tiếp…','hint'));
  try{const result=await api('/api/research/live','POST',{...request,requestKey});current=result.id;try{sessionStorage.setItem(storageKey()+'.id',current);}catch{}await poll();}
  catch(e){busy=false;launch.disabled=false;motion?.finish({failed:true,title:'Chưa tạo được lượt tìm'});output.replaceChildren(el('p',e.message,'comment-error'));}
 };
 window.openNativeResearch=()=>{showPage('collect');panel.open=true;launch.focus();};
 window.openLiveResearchHistory=id=>{current=id;viewVersion++;clearTimeout(timer);showPage('collected');poll();};
 const resume=el('button','Xem lượt tìm gần nhất','secondary');resume.type='button';resume.onclick=()=>{
  let saved;try{current=sessionStorage.getItem(storageKey()+'.id');saved=JSON.parse(sessionStorage.getItem(storageKey()+'.request')||'null');}catch{}
  if(saved){signature=saved.signature;requestKey=saved.requestKey;}
  if(!current){help.textContent='Chưa có lượt tìm đã lưu trong tab này.';return;}
  viewVersion++;showPage('collected');clearTimeout(timer);poll();
 };panel.append(resume);
 form.addEventListener('submit',()=>{viewVersion++;clearTimeout(timer);motion?.dispose();motion=null;output.hidden=true;busy=false;launch.disabled=false;});
 const more=el('button','Tìm thêm trực tiếp trên mạng xã hội','secondary live-search-more');more.type='button';more.onclick=window.openNativeResearch;$('discovery-results').after(more);
})();
