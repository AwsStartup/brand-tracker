/* Aggregate-only studio dashboard. No AI, provider, source or payment mutation. */
(()=>{
 const labels={Complete:'Hoàn tất',Failed:'Thất bại',Running:'Đang chạy',Stale:'Hết hiệu lực',Queued:'Trong hàng đợi',Partial:'Một phần',Cancelled:'Đã hủy',Keep:'Giữ',Review:'Cần xem lại',Reject:'Loại khỏi mẫu',Generation:'Tạo nội dung',Embedding:'Embedding',EmbeddingCache:'Cache embedding',ResponseReceived:'Đã nhận JSON',Started:'Chưa có phản hồi',CacheHit:'Cache cục bộ',TransportUnknown:'Lỗi kết nối',HttpRejected:'HTTP từ chối',InvalidResponse:'JSON lỗi',Expired:'Hết hạn',ExpiredByClock:'Đã qua thời hạn sử dụng',Deleted:'Nguồn đã xóa',Removed:'Nguồn đã gỡ',Suppressed:'Ẩn khỏi catalog'};
 const fmt=v=>v==null?'Chưa xác định':Number(v).toLocaleString('vi-VN');
 const compact=v=>new Intl.NumberFormat('vi-VN',{notation:'compact',maximumFractionDigits:1}).format(v);
 let root,admin,output,status,days,refresh,view=null,loadedAt=0,ticket=0,chartLibrary=null,raf=0;const charts=[];
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function active(){return admin&&!admin.hidden&&!root?.closest('[hidden]')&&(!document.body.dataset.workspaceRoute||document.body.dataset.workspaceRoute==='admin')&&window.businessSession?.user?.role==='Admin';}
 function dispose(){for(const c of charts)c.dispose();charts.length=0;}
 function library(){
  if(window.echarts)return Promise.resolve();
  if(chartLibrary)return chartLibrary;
  chartLibrary=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/vendor/echarts.v6.1.0.min.js';script.onload=()=>window.echarts?resolve():reject(Error('Không khởi tạo được biểu đồ.'));script.onerror=()=>{script.remove();chartLibrary=null;reject(Error('Không tải được thư viện biểu đồ.'));};document.head.append(script);});return chartLibrary;
 }
 function mount(){
  if(root)return;admin=document.querySelector('[data-page="admin"]');if(!admin)return;
  root=el('section',null,'studio-analytics');root.id='studio-analytics';root.setAttribute('aria-label','Dashboard phân tích hệ thống');
  const head=el('div',null,'analytics-toolbar'),title=el('div');title.append(el('h2','Tổng quan hệ thống'),el('p','Dữ liệu, nghiên cứu và kinh doanh · giờ Việt Nam','hint'));
  const controls=el('div',null,'analytics-controls');days=el('select');days.setAttribute('aria-label','Khoảng thời gian dashboard');
  for(const d of [7,30,90])days.append(new Option(`${d} ngày`,String(d)));days.value='30';refresh=el('button','Cập nhật số liệu','secondary');refresh.type='button';
  controls.append(days,refresh);head.append(title,controls);status=el('p',null,'analytics-status hint');status.setAttribute('role','status');output=el('div');root.append(head,status,output);
  document.getElementById('admin-readiness').before(root);const divider=el('div',null,'analytics-management-heading');divider.append(el('h2','Quản lý tài khoản & giao dịch','analytics-management-title'),document.getElementById('admin-refresh'));document.getElementById('business-kpis').before(divider);
  refresh.onclick=()=>load(true);days.onchange=()=>load(true);new ResizeObserver(scheduleResize).observe(root);
 }
 function scheduleResize(){if(raf)return;raf=requestAnimationFrame(()=>{raf=0;if(active())for(const c of charts)c.resize();});}
 async function load(force=false){
  if(!active())return;
  if(!force&&view&&view.days===Number(days.value)&&Date.now()-loadedAt<30000){if(!charts.length){render();try{await library();if(active())renderCharts();}catch(e){status.textContent+=' · '+e.message;}}scheduleResize();return;}
  const id=++ticket;refresh.disabled=true;root.setAttribute('aria-busy','true');dispose();output.replaceChildren();status.textContent='Đang tổng hợp số liệu đã lưu…';
  try{
   const data=await api('/api/admin/analytics/studio?days='+days.value);if(id!==ticket||!active())return;
   if(!Array.isArray(data.daily)||!Array.isArray(data.sources))throw Error('Không đọc được dữ liệu dashboard. Bấm cập nhật để thử lại.');
   view=data;loadedAt=Date.now();render();
   try{await library();if(id===ticket&&active())renderCharts();}catch(e){if(id===ticket)status.textContent+=' · '+e.message+' Bảng số liệu vẫn dùng được.';}
  }catch(e){if(id===ticket&&active()){view=null;status.textContent=e.message;}}
  finally{if(id===ticket){refresh.disabled=false;root.removeAttribute('aria-busy');}}
 }
 function kpi(parent,label,value,note){const card=el('article',null,'analytics-kpi');card.append(el('span',label),el('strong',value),el('small',note));parent.append(card);}
 function table(parent,headers,rows){
  const disclosure=el('details',null,'analytics-data');disclosure.append(el('summary','Xem bảng số liệu'));const wrap=el('div',null,'analytics-table-wrap'),table=el('table'),thead=el('thead'),head=el('tr');
  for(const h of headers){const th=el('th',h);th.scope='col';head.append(th);}thead.append(head);table.append(thead);const tbody=el('tbody');
  for(const row of (Array.isArray(rows)?rows:[])){const cells=Array.isArray(row)?row:Object.values(row||{});const tr=el('tr');for(const cell of cells)tr.append(el('td',String(cell??'Chưa có')));tbody.append(tr);}table.append(tbody);wrap.append(table);disclosure.append(wrap);parent.append(disclosure);
 }
 function card(grid,id,title,note,headers,rows,nonempty){
  const section=el('article',null,'analytics-card');section.append(el('h3',title),el('p',note,'hint'));
  const chart=el('div',null,'analytics-chart');chart.id='analytics-'+id;chart.dataset.chart=id;chart.setAttribute('role','img');chart.setAttribute('aria-label',title+'; bảng số liệu ở bên dưới.');
  if(!nonempty){chart.dataset.empty='true';chart.append(el('p','Chưa có dữ liệu trong khoảng này.','analytics-empty'));}section.append(chart);table(section,headers,rows);grid.append(section);
 }
 function render(){
  dispose();output.replaceChildren();const d=view,ai=d.ai;const date=new Date(d.asOfUtc.endsWith('Z')?d.asOfUtc:d.asOfUtc+'Z');
  status.textContent=`${date.toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})} · ${d.days} ngày lịch, gồm hôm nay${ai.truncated?' · Usage/chi phí lấy mẫu 10.000 call mới nhất':''}`;
  const kpis=el('div',null,'analytics-kpis');
  kpi(kpis,'Nội dung đang dùng',fmt(d.storedPosts+d.storedComments),`${fmt(d.storedPosts)} bài · ${fmt(d.storedComments)} comment`);
  kpi(kpis,'Lượt tổng hợp',fmt(d.answerStates.reduce((n,r)=>n+r.count,0)),`${fmt(d.cachedAnswers)} lượt dùng cache`);
  kpi(kpis,'Hữu ích / đã đánh giá',d.quality.usefulPercent==null?'Chưa có mẫu':fmt(d.quality.usefulPercent)+'%',`${fmt(d.quality.rated)}/${fmt(d.quality.eligible)} kết quả có đánh giá`);
  kpi(kpis,'Tiền gói đã xác nhận',fmt(d.collectedVnd)+' ₫',`${fmt(d.paidOrders)} đơn · chưa trừ hoàn tiền`);
  kpi(kpis,'Chi phí AI đã biết',ai.estimatedVnd==null?'Chưa xác định':fmt(ai.estimatedVnd)+' ₫',`${fmt(ai.knownCostCalls)}/${fmt(ai.sampledCalls)} call có ước tính`);
  kpi(kpis,'Tài khoản có gói',fmt(d.activePaidAccounts),`${fmt(d.newMembers)} thành viên mới trong kỳ`);output.append(kpis);
  const readiness=el('div',null,'analytics-readiness');
  for(const [label,ok]of [['Thanh toán cấu hình',d.paymentConfigured],['Mở bán',d.checkoutEnabled],['Email cấu hình',d.emailReady],['Lịch nền cấu hình',d.jobsEnabled]]){const badge=el('span',`${ok?'●':'○'} ${label}`,ok?'ready':'pending');readiness.append(badge);}output.append(readiness);
  const grid=el('div',null,'analytics-grid');output.append(grid);
  card(grid,'volume','Dữ liệu trong kho','Theo lần cập nhật gần nhất của nội dung còn dùng được; không phải số mới thu thập mỗi ngày.', ['Ngày','Bài viết','Comment'],d.daily.map(r=>[r.date,fmt(r.posts),fmt(r.comments)]),d.daily.some(r=>r.posts+r.comments));
  card(grid,'answers','Hoạt động nghiên cứu','Tổng lượt gồm cache. Cache và thất bại là các phần của tổng, không cộng ba đường.', ['Ngày','Tổng lượt','Cache','Thất bại'],d.daily.map(r=>[r.date,fmt(r.answers),fmt(r.cached),fmt(r.failed)]),d.daily.some(r=>r.answers));
  card(grid,'revenue','Tiền gói đã xác nhận','Theo ngày PaidUtc; gồm đơn đã thu hồi quyền sau thanh toán. Chưa đối soát hoàn tiền, MRR hoặc lợi nhuận.', ['Ngày','VND','Đơn đã xác nhận'],d.daily.map(r=>[r.date,fmt(r.collectedVnd),fmt(r.paidOrders)]),d.paidOrders>0);
  card(grid,'sources','Phân bố nguồn dữ liệu','Toàn kho đang dùng, độc lập khoảng thời gian. Reply dựa trên liên kết cha đã lưu.', ['Nguồn','Bài','Comment','Reply','Có score'],d.sources.map(r=>[r.source,fmt(r.posts),fmt(r.comments),fmt(r.replies),fmt(r.scoreKnown)]),d.sources.length>0);
  card(grid,'states','Trạng thái tổng hợp','Trạng thái receipt hiện tại của lượt được tạo trong kỳ; hoàn tất không xác nhận độ chính xác.', ['Trạng thái','Lượt'],d.answerStates.map(r=>[labels[r.name]||r.name,fmt(r.count)]),d.answerStates.length>0);
  const q=d.quality;card(grid,'quality','Kết quả có giúp ích?','Phản hồi khách trên lượt gốc hoàn tất; chưa có đánh giá giữ riêng. Không phải điểm accuracy.', ['Đánh giá','Kết quả'],[['Hữu ích',q.useful],['Một phần',q.partial],['Chưa hữu ích',q.notUseful],['Chưa đánh giá',q.eligible-q.rated]],q.eligible>0);
  const telemetry=el('section',null,'analytics-telemetry');telemetry.append(el('h3','Coverage & vận hành'));
  const stats=el('div',null,'analytics-telemetry-grid');
  for(const [label,value]of [['Call AI trong kỳ',fmt(ai.totalCalls)],['Call có usage / mẫu',`${fmt(ai.usageKnownCalls)} / ${fmt(ai.sampledCalls)}`],['Token input đã ghi',fmt(ai.inputTokens)],['Token output đã ghi',fmt(ai.outputTokens)],['HTTP p50 / p95',`${fmt(ai.p50Ms)} / ${fmt(ai.p95Ms)} ms`],['Call thiếu chi phí / mẫu',fmt(ai.unknownCostCalls)],['Nội dung không dùng được',fmt(d.unavailable)],['Thanh toán cần đối soát',fmt(d.paymentsToReview)]]){const item=el('div');item.append(el('span',label),el('strong',value));stats.append(item);}telemetry.append(stats);
  const detail=el('details');detail.append(el('summary','Trạng thái nguồn, filter và call AI'));
  for(const [label,rows]of [['Thu thập trong kỳ',d.crawlStates],['Nội dung không dùng được · trạng thái đã lưu',d.availabilityStates||[]],['Filter comment toàn kho',d.filters],['Loại call AI',ai.kinds],['Trạng thái call AI',ai.states]]){detail.append(el('h4',label),el('p',rows.length?rows.map(r=>`${labels[r.name]||r.name}: ${fmt(r.count)}`).join(' · '):'Chưa có dữ liệu.','hint'));}telemetry.append(detail);
  telemetry.append(el('p','Chi phí và token chỉ thuộc nhật ký luồng tổng hợp mới, tối đa 10.000 call. Chi phí dùng giá cấu hình, chưa gồm browser/nguồn, giá ưu đãi cache provider hoặc hóa đơn. p50/p95 chỉ đo HTTP có JSON trong mẫu. Cấu hình bật không chứng minh dịch vụ bên ngoài đã hoạt động.','hint'));
  const links=el('div',null,'analytics-links');
  for(const [name,page]of [['Nhật ký AI','ai-calls'],['Đánh giá & chi phí','measurement'],['Mô phỏng giá gói','operations'],['Email','email']]){const button=el('button',name,'secondary');button.type='button';button.onclick=()=>showPage('admin/'+page);links.append(button);}
  const recovery=el('button','Khôi phục dữ liệu','secondary');recovery.type='button';recovery.onclick=()=>{showPage('sources');const panel=document.getElementById('data-recovery');if(panel){panel.open=true;panel.scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'start'});}};links.append(recovery);
  telemetry.append(links);output.append(telemetry);
 }
 function renderCharts(){
  if(!window.echarts||!active()||!view)return;dispose();const d=view,style=getComputedStyle(root);
  const token=(name,fallback)=>style.getPropertyValue(name).trim()||fallback;
  const text=token('--bt-text-primary','#262631'),muted=token('--bt-text-muted','#64646b'),line=token('--bt-surface-border','#e5e5ea'),surface=token('--bt-surface-panel','#ffffff');
  const colors=[token('--bt-accent-text','#2775d7'),token('--bt-inference','#7965cb'),token('--bt-status-success','#199b87'),token('--bt-status-warning','#ba7a19'),token('--bt-status-danger','#c8597b'),muted];
  const dates=d.daily.map(r=>r.date.slice(8)+'/'+r.date.slice(5,7));
  const axis={axisLine:{lineStyle:{color:line}},axisTick:{show:false},axisLabel:{color:muted,fontSize:11},splitLine:{lineStyle:{color:line,type:'dashed'}}};
  function draw(id,option){const node=document.getElementById('analytics-'+id);if(!node||node.dataset.empty)return;const chart=echarts.init(node,null,{renderer:'svg'});charts.push(chart);
   chart.setOption({color:colors,backgroundColor:'transparent',textStyle:{fontFamily:'Inter,system-ui,sans-serif',color:text},animation:!reduced.matches,animationDuration:220,animationDurationUpdate:160,
    aria:{enabled:true,decal:{show:true}},legend:{bottom:0,textStyle:{color:muted,fontSize:12}},grid:{left:12,right:14,top:16,bottom:50,containLabel:true},...option,
    tooltip:{trigger:'axis',renderMode:'richText',confine:true,backgroundColor:surface,borderColor:line,textStyle:{color:text},...option.tooltip}});
  }
  const cartesian={xAxis:{type:'category',data:dates,...axis},yAxis:{type:'value',min:0,minInterval:1,...axis}};
  const zoom=d.days>30?[{type:'inside',start:65,end:100},{type:'slider',height:12,bottom:26,start:65,end:100,showDetail:false,borderColor:line}]:[];
  draw('volume',{...cartesian,dataZoom:zoom,series:[{name:'Comment',type:'bar',stack:'content',barMaxWidth:18,itemStyle:{borderRadius:[3,3,0,0]},data:d.daily.map(r=>r.comments)},{name:'Bài viết',type:'bar',stack:'content',data:d.daily.map(r=>r.posts)}]});
  draw('answers',{...cartesian,dataZoom:zoom,series:[['Tổng lượt','answers',colors[0]],['Cache','cached',colors[1]],['Thất bại','failed',colors[4]]].map(([name,key,color])=>({name,type:'line',symbol:'circle',symbolSize:5,smooth:false,lineStyle:{width:2,color},itemStyle:{color},data:d.daily.map(r=>r[key])}))});
  draw('revenue',{...cartesian,yAxis:{...cartesian.yAxis,axisLabel:{color:muted,formatter:compact}},dataZoom:zoom,series:[{name:'VND đã xác nhận',type:'line',showSymbol:false,lineStyle:{width:2},areaStyle:{opacity:.08},data:d.daily.map(r=>r.collectedVnd)}]});
  draw('sources',{xAxis:{type:'value',minInterval:1,...axis},yAxis:{type:'category',inverse:true,data:d.sources.map(r=>r.source),...axis},series:[{name:'Comment',type:'bar',stack:'source',barMaxWidth:22,data:d.sources.map(r=>r.comments)},{name:'Bài viết',type:'bar',stack:'source',data:d.sources.map(r=>r.posts)}]});
  draw('states',{tooltip:{trigger:'item',renderMode:'richText',confine:true},series:[{name:'Lượt tổng hợp',type:'pie',radius:['45%','70%'],center:['50%','45%'],label:{show:false},itemStyle:{borderRadius:3},data:d.answerStates.map(r=>({name:labels[r.name]||r.name,value:r.count,itemStyle:{color:r.name==='Complete'?colors[2]:r.name==='Failed'?colors[4]:r.name==='Running'?colors[0]:colors[5]}}))}]});
  const q=d.quality;draw('quality',{color:[colors[2],colors[3],colors[4],colors[5]],tooltip:{trigger:'item',renderMode:'richText',confine:true},series:[{name:'Phản hồi khách',type:'pie',radius:['45%','70%'],center:['50%','45%'],label:{show:false},itemStyle:{borderRadius:3},data:[{name:'Hữu ích',value:q.useful},{name:'Một phần',value:q.partial},{name:'Chưa hữu ích',value:q.notUseful},{name:'Chưa đánh giá',value:q.eligible-q.rated}]}]});scheduleResize();
 }
 let wasActive=false;
 new MutationObserver(()=>{mount();if(!root)return;const visible=active();if(visible&&!wasActive){wasActive=true;load();}else if(!visible&&wasActive){wasActive=false;++ticket;refresh.disabled=false;root.removeAttribute('aria-busy');dispose();}}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-studio-page']});
 new MutationObserver(()=>{if(active())renderCharts();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 reduced.addEventListener('change',()=>{if(active())renderCharts();});window.addEventListener('pagehide',()=>{++ticket;dispose();});mount();
})();
