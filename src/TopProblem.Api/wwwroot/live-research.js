/* Search native platform interfaces on demand; normal corpus research stays fast. */
(()=>{
 const form=$('discovery-form'),panel=el('details',null,'live-research-options');
 panel.append(el('summary','Nâng cao · Tìm trực tiếp trên mạng xã hội'));
 const help=el('p','Tìm bằng chức năng tìm kiếm của từng nền tảng, sau đó tải bài và bình luận. Có thể mất vài phút; một số nguồn cần phiên đăng nhập trên server.','hint');
 const platforms=el('div',null,'live-platforms');const names={facebook:'Facebook',threads:'Threads',tiktok:'TikTok',youtube:'YouTube',reddit:'Reddit'};
 for(const [id,name]of Object.entries(names)){const label=el('label'),input=el('input');input.type='checkbox';input.value=id;input.checked=true;label.append(input,el('span',name));platforms.append(label);}
 const controls=el('div',null,'live-options-row'),all=el('button','Chọn tất cả','secondary');all.type='button';all.onclick=()=>platforms.querySelectorAll('input:not(:disabled)').forEach(i=>i.checked=true);
 const countLabel=el('label','Bài mỗi nền tảng'),count=el('select');count.id='live-post-limit';for(const value of [1,2]){const option=el('option',String(value));option.value=value;count.append(option);}countLabel.append(count);
 const aiLabel=el('label',null,'live-ai-option'),ai=el('input');ai.type='checkbox';ai.id='live-use-ai';aiLabel.append(ai,el('span','AI tổng hợp câu trả lời (+1 lượt)'));controls.append(all,countLabel,aiLabel);
 const extra=el('details');extra.append(el('summary','Bổ sung URL bài viết (tùy chọn)'));const urls=el('textarea');urls.rows=3;urls.placeholder='Mỗi dòng một URL bài viết trên nền tảng đã chọn';urls.setAttribute('aria-label','URL bổ sung');extra.append(urls);
 const info=el('p','1 lượt tìm trực tiếp · tối đa 50 bình luận/bài · không tìm được bài khả dụng sẽ hoàn lượt. Bật AI sẽ dùng thêm tối đa 1 lượt nghiên cứu.','hint');
 const launch=el('button','Tìm trực tiếp trên nền tảng','primary');launch.type='button';launch.id='live-search-start';
 panel.append(help,platforms,controls,extra,info,launch);form.append(panel);
 const output=el('section',null,'live-research-output');output.hidden=true;$('discovery-results').after(output);
 let timer=null,busy=false,current=null,signature='',requestKey='',configured=false,terminal=false,viewVersion=0;
 const storageKey=()=> 'problemradar.live.'+(window.businessSession?.user?.id||'local');
 const labels={Stopped:'Đã dừng',Waiting:'Chờ',Searching:'Đang tìm trên nền tảng',Collecting:'Đang tải bình luận',Collected:'Đã thu thập',Partial:'Một phần',Unavailable:'Chưa có dữ liệu',Queued:'Đang chờ',Running:'Đang thực hiện',Complete:'Hoàn tất phạm vi',NoResults:'Chưa tìm được bài khả dụng',Failed:'Chưa hoàn tất',Cancelled:'Đã dừng',Expired:'Kết quả hết hiệu lực'};
 const reasons={NativeSearchPageUnavailable:'Trang tìm kiếm chưa khả dụng cho phiên này.',NativeSearchPlatformError:'Nền tảng báo lỗi khi tìm kiếm.',AiSynthesisRunning:'Đang tổng hợp AI từ các bài vừa thu thập.',NativeBrowserNotInstalled:'Server chưa cài trình duyệt tìm kiếm.',NativeSearchLoginRequired:'Nền tảng yêu cầu đăng nhập.',NativeSearchChallenge:'Nền tảng yêu cầu xác minh. Đã dừng.',NativeSearchAccessDenied:'Nền tảng từ chối truy cập.',NativeSearchTimeout:'Nền tảng phản hồi quá lâu.',NativeSearchUnavailable:'Chưa truy cập được tìm kiếm.',NativeSearchNoVisibleResults:'Chưa thấy kết quả bài viết trên trang tìm kiếm.',NoSupportedPostUrls:'Có kết quả nhưng URL chưa được bộ thu thập hỗ trợ.',SourceDisabled:'Nguồn chưa bật.',CommentBudget:'Đạt giới hạn 50 bình luận.',RequestBudget:'Đạt giới hạn lượt tải.',LiveResearchTimeLimit:'Đạt giới hạn thời gian.',LiveResearchInterrupted:'Lượt tìm bị gián đoạn; tạo lượt mới để tiếp tục.',AiSynthesisUnavailable:'AI chưa tổng hợp được; bằng chứng vẫn có bên dưới.', 'AiUnavailable:402':'Đã có bằng chứng; không đủ lượt để tổng hợp AI.'};
 const reason=code=>reasons[code]||friendlyErrors[code]||code;
 function render(result){
  output.hidden=false;output.replaceChildren(el('h2','Tìm trực tiếp · '+(labels[result.state]||result.state)),el('p',result.coverage,'hint'));
  if(result.errorCode)output.append(el('p',reason(result.errorCode),'hint'));
  const progress=el('div',null,'live-progress');
  for(const p of result.progress||[]){const row=el('div');row.append(el('strong',names[p.source]||p.source),el('span',(labels[p.state]||p.state)+` · ${p.collected}/${p.found} bài`));if(p.detail)row.append(el('small',reason(p.detail)));progress.append(row);}output.append(progress);
  if(['Queued','Running'].includes(result.state)){const cancel=el('button','Dừng tìm kiếm','secondary');cancel.type='button';cancel.onclick=async()=>{cancel.disabled=true;try{await api('/api/research/live/'+result.id+'/cancel','POST',{});cancel.textContent='Đang dừng…';}catch(e){cancel.disabled=false;output.append(el('p',e.message,'comment-error'));}};output.append(cancel);}
  for(const item of result.evidence||[]){const card=el('article',null,'live-evidence'),open=el('button',item.post.title||'Bài viết','text-button');open.type='button';open.onclick=()=>perform(()=>openThread(item.post.id));card.append(el('span',names[item.post.source]||item.post.source,'hint'),open);
   if(item.post.body)card.append(el('p',item.post.body));
   if(item.post.permalink)card.append(sourceLink(item.post.permalink,'Bài viết gốc ↗'));
   for(const c of item.comments||[]){const quote=el('blockquote',c.body||'[Nội dung không khả dụng]');const read=el('button','Xem ngữ cảnh →','secondary');read.type='button';read.onclick=()=>perform(()=>openThread(item.post.id,c.id));quote.append(read);card.append(quote);}output.append(card);
  }
  if(result.answer)window.renderResearchAnswer?.(result.answer);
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
   for(const p of result.platforms){const input=platforms.querySelector(`input[value="${p.id}"]`);if(input&&!p.enabled){input.checked=false;input.disabled=true;input.closest('label').title='Nguồn chưa bật trên server';}}
   if(!result.enabled){launch.disabled=true;help.textContent='Tìm kiếm trực tiếp chưa bật trên server.';}
  }catch(e){help.textContent=e.message;}
 }
 panel.addEventListener('toggle',()=>{if(panel.open)capabilities();});
 launch.onclick=async()=>{
  if(busy)return;const q=$('discovery-query').value.trim();const selected=[...platforms.querySelectorAll('input:checked:not(:disabled)')].map(i=>i.value);
  if(!q||!selected.length){help.textContent='Nhập câu hỏi và chọn ít nhất một nền tảng đang bật.';return;}
  const request={q,platforms:selected,synthesize:ai.checked,postsPerPlatform:Number(count.value),seedUrls:urls.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),focus:$('research-focus')?.value.trim()||null};
  const next=JSON.stringify(request);if(signature!==next||!requestKey||terminal){signature=next;requestKey=crypto.randomUUID();}terminal=false;viewVersion++;
  try{sessionStorage.setItem(storageKey()+'.request',JSON.stringify({signature,requestKey}));}catch{}
  busy=true;launch.disabled=true;clearTimeout(timer);showPage('problems');$('discovery-title').textContent=q;$('discovery-results').replaceChildren();$('discovery-overview').hidden=true;$('research-brief').hidden=true;window.setDiscoveryNetworkItems?.(null);
  output.hidden=false;output.replaceChildren(el('p','Đang tạo lượt tìm kiếm trực tiếp…','hint'));
  try{const result=await api('/api/research/live','POST',{...request,requestKey});current=result.id;try{sessionStorage.setItem(storageKey()+'.id',current);}catch{}await poll();}
  catch(e){busy=false;launch.disabled=false;output.replaceChildren(el('p',e.message,'comment-error'));}
 };
 window.openNativeResearch=()=>{showPage('explore');panel.open=true;launch.focus();};
 const resume=el('button','Xem lượt tìm gần nhất','secondary');resume.type='button';resume.onclick=()=>{
  let saved;try{current=sessionStorage.getItem(storageKey()+'.id');saved=JSON.parse(sessionStorage.getItem(storageKey()+'.request')||'null');}catch{}
  if(saved){signature=saved.signature;requestKey=saved.requestKey;}
  if(!current){help.textContent='Chưa có lượt tìm đã lưu trong tab này.';return;}
  viewVersion++;showPage('problems');clearTimeout(timer);poll();
 };panel.append(resume);
 form.addEventListener('submit',()=>{viewVersion++;clearTimeout(timer);output.hidden=true;busy=false;launch.disabled=false;});
 const more=el('button','Tìm thêm trực tiếp trên mạng xã hội','secondary');more.type='button';more.onclick=window.openNativeResearch;$('discovery-results').after(more);
})();
