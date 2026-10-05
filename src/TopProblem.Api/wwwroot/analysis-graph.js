const graphLabels={Post:'Bài viết',Comment:'Bình luận',Problem:'Vấn đề',Topic:'Chủ đề',Category:'Loại vấn đề',Audience:'Nhóm người dùng',Signal:'Dấu hiệu',Need:'Nhu cầu',Solution:'Giải pháp',Impact:'Ảnh hưởng',Entity:'Đối tượng'};
const graphRelations={REPLIES_TO:'trả lời',IN_THREAD:'thuộc hội thoại',EVIDENCE_FOR:'là bằng chứng cho',CONTRADICTS:'nêu phản biện',IN_TOPIC:'cùng chủ đề',CLASSIFIED_AS:'thuộc loại vấn đề',AFFECTS:'liên quan nhóm người dùng',REQUIRES:'nêu nhu cầu',PROPOSES:'nêu giải pháp',MENTIONS:'đề cập',HAS_SIGNAL:'có dấu hiệu theo quy tắc'};
const graphTerms={Cost:'Chi phí',Performance:'Hiệu năng',Reliability:'Độ ổn định',Availability:'Khả năng tiếp cận',Privacy:'Riêng tư',UX:'Trải nghiệm',Safety:'An toàn',Workflow:'Quy trình',Other:'Khác',ReportsProblem:'Kể vấn đề',Agrees:'Đồng tình',Contradicts:'Phản biện',SuggestsSolution:'Đề xuất giải pháp',Asks:'Hỏi',Unknown:'Chưa rõ',Negative:'Tiêu cực',Positive:'Tích cực',Neutral:'Trung tính',Mixed:'Trái chiều',QUESTION_CANDIDATE:'Có câu hỏi',PROBLEM_CANDIDATE:'Có dấu hiệu vấn đề',ATTEMPT_CANDIDATE:'Đã thử cách giải quyết',MONEY_MENTION:'Nhắc đến tiền',TIME_MENTION:'Nhắc đến thời gian',CONTEXT_REQUIRED:'Cần đọc câu cha'};
const graphColors={Post:'#172554',Comment:'#0891b2',Problem:'#6558e8',Topic:'#2563eb',Category:'#f59e0b',Audience:'#db2777',Signal:'#94a3b8',Need:'#9333ea',Solution:'#059669',Impact:'#ea580c',Entity:'#475569'};
function renderEvidenceGraph(graph,postId){
  const root=$('problem-graph');root.replaceChildren();if(!graph.nodes.length)return;
  if(typeof d3==='undefined'){root.append(el('p','Chưa tải được thư viện sơ đồ. Hãy tải lại trang.'));return;}
  const shell=el('div',null,'network-shell'),filters=el('form',null,'network-filters'),main=el('section',null,'network-main'),side=el('aside',null,'network-inspector');
  shell.append(filters,main,side);root.append(shell);filters.onsubmit=e=>e.preventDefault();
  const summary=el('p',null,'network-summary');summary.setAttribute('role','status');
  const toolbar=el('div',null,'network-toolbar'),canvas=el('div',null,'network-canvas'),suggestions=el('div',null,'network-suggestions');main.append(summary,toolbar,canvas,suggestions);
  const state={comments:true,problems:true,groups:true,signals:false,context:true,limit:80,sort:'strength',focus:null,hops:1},controls=[];
  let visible,selectedId=null,svg,zoom,scene;
  filters.append(el('div','CÁC LỚP PHÂN TÍCH','eyebrow'),el('h3','Nhìn theo góc của bạn'));
  const searchLabel=el('label','Tìm trong sơ đồ'),query=el('input');query.type='search';query.placeholder='Ví dụ: chậm, chi phí…';query.setAttribute('aria-label','Tìm trong sơ đồ');searchLabel.append(query);filters.append(searchLabel);let searchTimer;
  query.oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{state.q=query.value;state.focus=null;draw();},180);};
  function selectFilter(label,key,items){const row=el('label',label),s=el('select');s.setAttribute('aria-label',label);for(const [value,text]of items){const o=el('option',text);o.value=value;s.append(o);}s.value=state[key]||'';s.onchange=()=>{state[key]=s.value;state.focus=null;draw();};row.append(s);filters.append(row);controls.push([s,key]);}
  for(const [label,key,field]of [['Chủ đề','topic','topics'],['Loại vấn đề','category','categories'],['Nhóm người dùng','audience','audiences'],['Góc nhìn','stance','stances'],['Cảm xúc','sentiment','sentiments'],['Dấu hiệu theo quy tắc','signal','signals']]){
    const values=[...new Set(graph.nodes.flatMap(n=>n[field]||[]))].sort();
    selectFilter(label,key,[['','Tất cả'],...values.map(x=>[x,graphTerms[x]||x]),...(['stance','sentiment'].includes(key)?[['__unknown','Chưa có nhãn']]:[])]);
  }
  selectFilter('Ưu tiên hiển thị','sort',[['strength','Đáng chú ý tổng hợp'],['reactions','Điểm / lượt thích cao']]);
  selectFilter('Số điểm chính tối đa','limit',[['40','40 điểm'],['80','80 điểm'],['160','160 điểm']]);
  const minLabel=el('label','Điểm / lượt thích tối thiểu'),min=el('input');min.type='number';min.min=0;min.max=2147483647;min.value=0;min.setAttribute('aria-label','Điểm / lượt thích tối thiểu');min.onchange=()=>{state.minScore=Math.max(0,Number(min.value)||0);state.focus=null;draw();};minLabel.append(min);filters.append(minLabel);
  const layers=el('fieldset');layers.append(el('legend','Lớp hiển thị'));
  for(const [key,label]of [['comments','Bình luận & phản hồi'],['problems','Vấn đề đã trích xuất'],['groups','Chủ đề, nhu cầu & giải pháp'],['signals','Dấu hiệu theo quy tắc'],['context','Giữ bằng chứng / câu cha làm bối cảnh']]){const l=el('label',null,'network-check'),input=el('input');input.type='checkbox';input.checked=state[key];input.onchange=()=>{state[key]=input.checked;state.focus=null;draw();};l.append(input,document.createTextNode(label));layers.append(l);controls.push([input,key]);}filters.append(layers);
  function button(label,fn){const b=el('button',label,'secondary');b.type='button';b.onclick=fn;return b;}
  filters.append(button('Đặt lại bộ lọc',()=>{Object.assign(state,{q:'',topic:'',category:'',audience:'',stance:'',sentiment:'',signal:'',minScore:0,focus:null,sort:'strength',limit:80,comments:true,problems:true,groups:true,signals:false,context:true});query.value='';min.value=0;for(const [c,k]of controls)c.type==='checkbox'?c.checked=state[k]:c.value=state[k];draw();}));
  toolbar.append(button('− Thu nhỏ',()=>svg.call(zoom.scaleBy,.8)),button('＋ Phóng to',()=>svg.call(zoom.scaleBy,1.25)),button('Vừa khung',fit),button('Toàn mạng',()=>{state.focus=null;draw();}));
  const legend=el('div',null,'network-legend');for(const kind of ['Comment','Problem','Topic','Need','Solution']){const item=el('span',graphLabels[kind]);item.style.setProperty('--node-color',graphColors[kind]);legend.append(item);}main.prepend(legend);
  function detail(n){
    selectedId=n.id;side.replaceChildren(el('span',graphLabels[n.kind]||n.kind,'source-badge'),el('h3',graphTerms[n.label]||n.label));
    if(n.contextOnly)side.append(el('p','Điểm này được giữ làm bối cảnh; không thuộc kết quả khớp bộ lọc.','network-notice'));
    if(n.kind==='Comment'||n.kind==='Problem'){
      side.append(el('div',`${n.strength}/100`,'network-strength'),el('p','Mức đáng chú ý trong hội thoại này. Không phải xác suất đúng, tỷ lệ đồng ý hay tỷ lệ thành công.','hint'));
      const why=el('ul');for(const reason of n.reasons)why.append(el('li',reason));side.append(why);
      const formula=el('details');formula.append(el('summary','Cách tính mức đáng chú ý'),el('p',n.kind==='Comment'?'Tương tác: tối đa 60 điểm, giảm ảnh hưởng của số quá lớn bằng logarit. Phản hồi: tối đa 25 điểm (đủ 5 phản hồi). Dấu hiệu quy tắc: tối đa 15 điểm (đủ 3 dấu hiệu).':'Tương tác cao nhất trong bằng chứng: tối đa 40 điểm theo logarit. Số bình luận trích dẫn: tối đa 25 điểm (đủ 4). Tài khoản có tên: tối đa 20 điểm (đủ 3). Ngữ cảnh đầy đủ: 15 điểm.'),el('p','Tương tác được so với bình luận có điểm cao nhất trong phần hội thoại đã tải. Đây là công thức ưu tiên đọc, chưa được hiệu chỉnh bằng đánh giá người dùng.','hint'));side.append(formula);
      if(n.sourceScore!=null)side.append(el('p',`${n.scoreMeaning}: ${n.sourceScore}`));
      if(n.author)side.append(el('p',`Tài khoản: ${n.author}`,'hint'));
      if(n.observedUtc)side.append(el('p',`Ghi nhận: ${new Date(n.observedUtc.endsWith('Z')?n.observedUtc:n.observedUtc+'Z').toLocaleString('vi-VN')}`,'hint'));
    }
    if(n.origin==='ai-unreviewed')side.append(el('p','Diễn giải AI từ phân tích đã lưu; cần kiểm chứng bằng trích dẫn.','network-notice'));
    if(n.origin==='shared-label')side.append(el('p','Gộp theo nhãn giống nhau sau chuẩn hóa chữ và khoảng trắng. Chung nhãn không có nghĩa là cùng một vấn đề.','hint'));
    if(n.kind==='Comment'&&!n.contextComplete)side.append(el('p','Thiếu bình luận cha trong phần sơ đồ được tải.','network-notice'));
    if(n.contentId)side.append(button('Đọc trong hội thoại →',()=>perform(()=>openThread(postId,n.contentId))));
    if(n.permalink)side.append(sourceLink(n.permalink,'Xem nguồn gốc ↗'));
    const actions=el('div',null,'network-actions');for(const hops of [1,2])actions.append(button(`Xem ${hops} lớp liên kết`,()=>{state.focus=n.id;state.hops=hops;draw();}));side.append(actions);
    const links=visible.edges.filter(e=>e.from===n.id||e.to===n.id);side.append(el('h4',`${links.length} kết nối đang hiển thị`));
    for(const e of links.slice(0,30)){
      const other=visible.nodes.find(x=>x.id===(e.from===n.id?e.to:e.from));if(!other)continue;
      const row=el('div',null,'network-connection');row.append(el('small',`${e.from===n.id?'→':'←'} ${graphRelations[e.type]||e.type}`),button((graphTerms[other.label]||other.label).slice(0,170),()=>detail(other)));
      for(const quote of e.evidence.slice(0,2))row.append(el('blockquote',quote.quote));side.append(row);
    }
    if(links.length>30)side.append(el('p','Hiển thị 30 kết nối đầu trong khung chi tiết.','hint'));
    if(scene){scene.selectAll('.network-node').classed('is-selected',d=>d.id===n.id);scene.selectAll('.network-edge').classed('is-highlighted',d=>d.source.id===n.id||d.target.id===n.id);}
  }
  function fit(){if(!svg||!visible.nodes.length)return;const points=scene.selectAll('.network-node').data(),left=Math.min(...points.map(n=>n.x-n.r-70)),right=Math.max(...points.map(n=>n.x+n.r+70)),top=Math.min(...points.map(n=>n.y-n.r-20)),bottom=Math.max(...points.map(n=>n.y+n.r+35));const scale=Math.min(1.25,.88/Math.max((right-left)/1000,(bottom-top)/700));svg.call(zoom.transform,d3.zoomIdentity.translate(500,350).scale(scale).translate(-(left+right)/2,-(top+bottom)/2));}
  function draw(){
    visible=GraphLens.select(graph,state);canvas.replaceChildren();suggestions.replaceChildren();
    summary.textContent=`${visible.shown}/${visible.matched} điểm khớp bộ lọc · ${visible.nodes.length} nút, ${visible.edges.length} liên kết${state.focus?' · đang xem vùng liên quan':''}. Dữ liệu: ${graph.shownComments}/${graph.availableComments} bình luận, ${graph.shownProblems}/${graph.availableProblems} vấn đề${graph.truncated?' trong phần giới hạn được tải':''}.`;
    if(graph.status!=='Complete')summary.textContent+=' '+({NotAnalyzed:'Chưa phân tích AI: vẫn xem được tương tác, phản hồi và dấu hiệu quy tắc.',Obsolete:'Nhãn cũ không còn hợp lệ; chỉ hiển thị dữ liệu nguồn hiện có.',ScopeLimited:'Hội thoại quá lớn; chỉ tải phần có điểm nguồn cao nhất.'}[graph.status]||'Phân tích hiện có: '+graph.status+'.');
    if(visible.limited)summary.textContent+=' Tăng số điểm hoặc lọc hẹp để xem thêm.';
    if(!visible.nodes.length){canvas.append(el('p','Không có điểm nào khớp các lớp lọc này. Thử bỏ bớt điều kiện.','network-empty'));side.replaceChildren();return;}
    const data=visible.nodes.map(n=>({...n,r:n.kind==='Post'?23: n.kind==='Comment'||n.kind==='Problem'?10+Math.sqrt(n.strength)*1.4:14})),byId=new Map(data.map(n=>[n.id,n]));
    const links=visible.edges.map(e=>({...e,source:e.from,target:e.to}));
    const categories=[...new Set(data.flatMap(n=>n.categories||[]))].sort();
    function cluster(n){const key=n.kind==='Category'?n.label:n.categories?.[0],index=categories.indexOf(key);if(index<0)return {x:500,y:350};const a=-Math.PI/2+index*2*Math.PI/categories.length;return{x:500+310*Math.cos(a),y:350+230*Math.sin(a)};}
    const simulation=d3.forceSimulation(data).randomSource(d3.randomLcg(.42)).force('link',d3.forceLink(links).id(d=>d.id).distance(e=>e.type==='IN_THREAD'?180:105).strength(e=>['IN_TOPIC','AFFECTS','IN_THREAD'].includes(e.type)?.035:.2))
      .force('charge',d3.forceManyBody().strength(-185)).force('collision',d3.forceCollide(d=>d.r+25)).force('x',d3.forceX(n=>cluster(n).x).strength(.14)).force('y',d3.forceY(n=>cluster(n).y).strength(.14)).force('center',d3.forceCenter(500,350)).stop();
    for(let i=0;i<160;i++)simulation.tick();
    svg=d3.select(canvas).append('svg').attr('viewBox','0 0 1000 700').attr('aria-label','Mạng liên kết thông tin. Chọn nút để đọc bằng chứng; kéo nút để sắp xếp.');
    scene=svg.append('g');zoom=d3.zoom().scaleExtent([.15,4]).on('zoom',event=>scene.attr('transform',event.transform));svg.call(zoom).on('dblclick.zoom',null);
    const lines=scene.append('g').selectAll('line').data(links).join('line').attr('class',e=>'network-edge edge-'+e.type).attr('stroke-width',e=>e.type==='IN_THREAD'?.6:1.4);
    lines.append('title').text(e=>graphRelations[e.type]||e.type);
    const points=scene.append('g').selectAll('g').data(data).join('g').attr('class',d=>'network-node'+(d.contextOnly?' is-context':''))
      .attr('tabindex',0).attr('role','button').attr('aria-label',d=>`${graphLabels[d.kind]||d.kind}: ${d.label}`).on('click',(event,d)=>{event.stopPropagation();detail(d);})
      .on('keydown',(event,d)=>{if(['Enter',' '].includes(event.key)){event.preventDefault();detail(d);}});
    points.append('circle').attr('r',d=>d.r).attr('fill',d=>graphColors[d.kind]||'#64748b');
    points.append('text').attr('class','network-node-number').attr('text-anchor','middle').attr('dy','.35em').text(d=>d.kind==='Problem'||d.kind==='Comment'?Math.round(d.strength):'');
    const prominent=new Set(visible.recommendations.slice(0,4).map(n=>n.id));
    points.append('text').attr('class',d=>'network-node-label'+(d.kind==='Comment'&&!prominent.has(d.id)?' label-on-focus':'')).attr('text-anchor','middle').attr('y',d=>d.r+16).text(d=>{const label=graphTerms[d.label]||d.label;return label.length>24?label.slice(0,24)+'…':label;});
    points.append('title').text(d=>`${graphLabels[d.kind]||d.kind} · ${d.label}`);
    function positions(){lines.attr('x1',d=>d.source.x).attr('y1',d=>d.source.y).attr('x2',d=>d.target.x).attr('y2',d=>d.target.y);points.attr('transform',d=>`translate(${d.x},${d.y})`);}
    points.call(d3.drag().on('drag',(event,d)=>{d.x=event.x;d.y=event.y;positions();}));positions();fit();
    suggestions.append(el('h3',state.sort==='reactions'?'Tương tác nổi bật trong phần đang xem':'Nên xem trước'));
    const picks=el('div',null,'network-picks');for(const n of visible.recommendations){const b=button(`${graphLabels[n.kind]} · ${state.sort==='reactions'?(n.sourceScore??'chưa có')+' điểm nguồn':n.strength+'/100'} · ${n.label.slice(0,100)}`,()=>detail(byId.get(n.id)));picks.append(b);}suggestions.append(picks);
    const accessible=el('details',null,'network-accessible');accessible.append(el('summary','Chọn nút bằng danh sách văn bản'));for(const n of data)accessible.append(button(`${graphLabels[n.kind]||n.kind} · ${graphTerms[n.label]||n.label}`,()=>detail(n)));suggestions.append(accessible);
    detail(byId.get(selectedId)||data.find(n=>n.id===visible.recommendations[0]?.id)||data[0]);
  }
  root.append(el('p','Kích thước nút = mức đáng chú ý; màu = loại thông tin. Đường đỏ đứt = phản biện. Kéo nền để di chuyển, cuộn để phóng to; chọn nút để đọc lý do và trích dẫn. Nút mờ là bối cảnh ngoài bộ lọc.','hint'));
  draw();
}
