/* Navigation and presentation; data operations live in app.js / intelligence.js. */
let activePage = 'explore', returnPage = 'conversations';
const validPages = new Set(['explore', 'problems', 'conversations', 'sources', 'thread', 'graph', 'audiences','account','pricing','admin']);
function showPage(name, updateHash = true) {
  if (!validPages.has(name)) name = 'explore';
  const session=window.businessSession;
  if(session?.enabled && ((!session.user && !['account','pricing'].includes(name)) || (session.user?.role!=='Admin' && ['admin','sources'].includes(name))))name='account';
  if (name === 'thread' && !currentThreadId) name = 'conversations';
  if (activePage !== 'thread' && name === 'thread') returnPage = activePage;
  activePage = name;
  document.querySelectorAll('.page-view').forEach(node => node.hidden = node.dataset.page !== name);
  $('discovery').hidden = !['explore', 'problems'].includes(name);
  $('discovery').classList.toggle('compact', name === 'problems');
  document.querySelector('.results-heading').hidden = name !== 'problems';
  document.querySelectorAll('[data-route]').forEach(link => {
    if (link.dataset.route === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (updateHash && location.hash !== '#' + name) history.pushState(null, '', '#' + name);
  document.title = `ProblemRadar · ${{explore:'Khám phá vấn đề',problems:'Vấn đề & bằng chứng',conversations:'Hội thoại',sources:'Nguồn dữ liệu',audiences:'Nhóm nghiên cứu',graph:'Đồ thị bằng chứng',thread:'Chi tiết hội thoại',account:'Tài khoản',pricing:'Gói dịch vụ',admin:'Quản trị kinh doanh'}[name]}`;
  window.scrollTo({top: 0, behavior: 'instant'});
  if(typeof businessPageChanged==='function')businessPageChanged(name);
}
document.addEventListener('click', event => {
  const button = event.target.closest('[data-nav]');
  if (button) showPage(button.dataset.nav);
});
function syncRoute() { if (!location.hash.startsWith('#comment-')) showPage(location.hash.slice(1), false); }
window.addEventListener('hashchange', syncRoute);
window.addEventListener('popstate', syncRoute);
$('close-thread').onclick = () => { clearTimeout(analysisTimer); showPage(returnPage === 'thread' ? 'conversations' : returnPage); };
function focusDiscovery() { showPage('explore'); $('discovery-query').focus(); }
$('quick-search').onclick = focusDiscovery;
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); focusDiscovery(); } });
function toggleFilters(force) {
  const open = typeof force === 'boolean' ? force : $('discovery-filters').hidden;
  $('discovery-filters').hidden = !open; $('toggle-filters').setAttribute('aria-expanded', String(open));
}
$('toggle-filters').onclick = () => toggleFilters();
$('reset-discovery-filters').onclick = () => {
  document.querySelectorAll('#discovery-filters input, #discovery-filters select').forEach(input => input.value = '');
  $('discovery-source').value = ''; $('discovery-audience').value = ''; $('discovery-intent').value = '';
};
$('aside-filter').onclick = () => { toggleFilters(true); $('discovery-category').focus(); };
document.querySelectorAll('[data-prompt]').forEach(button => button.onclick = () => {
  $('discovery-query').value = button.dataset.prompt; $('discovery-form').requestSubmit();
});
function renderHomeRecent(items) {
  const area = $('home-recent'); if (!area) return; area.replaceChildren();
  const posts = [...new Map(items.filter(x => x.postId && x.contextAvailable).map(x => [x.postId, x])).values()].slice(0, 4);
  for (const item of posts) {
    const card = el('article', null, 'recent-card'), top = el('div', null, 'card-top');
    top.append(el('span', item.source === 'fixture' ? 'DỮ LIỆU MÔ PHỎNG' : item.source.toUpperCase(), 'source-badge'), el('span', item.community || 'Hội thoại', 'hint'));
    const button = el('button', 'Mở hội thoại →', 'text-button'); button.onclick = () => perform(() => openThread(item.postId));
    const bottom = el('div', null, 'card-bottom'); bottom.append(el('span', 'Nội dung đã thu thập', 'hint'), button);
    card.append(top, el('h3', item.title || 'Hội thoại chưa có tiêu đề'), el('p', item.snippet || 'Mở hội thoại để đọc nội dung và các phản hồi.', 'recent-excerpt'), bottom); area.append(card);
  }
  if (!posts.length) {
    const empty = el('div', null, 'empty'); empty.append(el('h3', 'Không gian nghiên cứu đang chờ dữ liệu'), el('p', 'Thêm một bài viết Reddit hoặc video YouTube để bắt đầu.'));
    const button = el('button', 'Thêm nguồn dữ liệu →'); button.dataset.nav = 'sources'; empty.append(button); area.append(empty);
  }
}
function updateDiscoverySummary(result) {
  $('found-count').textContent = result.items.length; $('indexed-count').textContent = result.indexedMentions;
  $('vector-count').textContent = result.vectorMentions; $('discovery-title').textContent = result.interpretedQuery?.query || $('discovery-query').value;
}
function renderDiscoveryOverview(overview) {
  const section = $('discovery-overview'); section.replaceChildren(); section.hidden = !overview?.mentions;
  if (!overview?.mentions) return;
  section.append(el('div', 'GÓC NHÌN TRONG KẾT QUẢ', 'eyebrow'),
    el('h2', `${overview.mentions} ý kiến từ ${overview.conversations} hội thoại`),
    el('p', 'Chỉ thống kê các kết quả đang trả về, không đại diện cho toàn bộ thị trường. Nhãn AI chưa được người đánh giá xác nhận.', 'hint'));
  const labels = {ReportsProblem:'Nêu vấn đề / nhu cầu',Agrees:'Đồng tình',Contradicts:'Phản biện',SuggestsSolution:'Đề xuất giải pháp',Asks:'Đặt câu hỏi',Unknown:'Chưa rõ',Need:'Nhu cầu',Solution:'Giải pháp',Impact:'Ảnh hưởng',Entity:'Đối tượng',Cost:'Chi phí',Performance:'Hiệu năng',Reliability:'Độ ổn định',Availability:'Khả năng tiếp cận',Privacy:'Quyền riêng tư',UX:'Trải nghiệm',Safety:'An toàn',Workflow:'Quy trình',Other:'Khác'};
  for (const [title, facets] of [['Góc nhìn', overview.stances], ['Nhóm vấn đề', overview.categories], ['Chủ đề', overview.topics], ['Thông tin được nhắc đến', overview.claimKinds]]) {
    if (!facets?.length) continue;
    const row = el('div', null, 'overview-row'); row.append(el('strong', title));
    const badges = el('div', null, 'tags'); facets.forEach(f => badges.append(el('span', `${labels[f.value] || f.value} · ${f.count}`, 'tag')));
    row.append(badges); section.append(row);
  }
  if (!overview.stances.some(s => s.value === 'Contradicts')) section.append(el('p', 'Chưa thấy ý kiến phản biện trong các kết quả này; điều đó không có nghĩa mọi người đều đồng ý.', 'hint'));
}
showPage(location.hash.slice(1) || 'explore', false);

function renderEvidenceGraph(graph, postId) {
  const root = $('problem-graph'), nodes = new Map(graph.nodes.map(n => [n.id, n]));
  root.replaceChildren();
  const problems = graph.nodes.filter(n => n.kind === 'Problem'); if (!problems.length) return;
  const labels = {Problem:'Vấn đề',Evidence:'Bằng chứng',Need:'Nhu cầu',Solution:'Giải pháp',Impact:'Ảnh hưởng',Entity:'Đối tượng'};
  const relations = {DISCUSSES:'được trích dẫn từ',CONTRADICTS:'có ý kiến phản biện',REQUIRES:'nêu nhu cầu',ATTEMPTED_SOLUTION:'đề xuất giải pháp',MENTIONS:'đề cập'};
  const toolbar = el('div', null, 'graph-toolbar'), label = el('label', 'Chọn vấn đề');
  const select = el('select'); select.setAttribute('aria-label','Chọn vấn đề trong đồ thị');
  problems.forEach((p, i) => { const o = el('option', `${i + 1}. ${p.label.slice(0, 90)}`); o.value=p.id; select.append(o); });
  label.append(select); toolbar.append(label);
  const layout = el('div', null, 'graph-layout'), viewport = el('div', null, 'graph-viewport'), side = el('aside', null, 'graph-detail');
  viewport.tabIndex = 0; viewport.setAttribute('aria-label','Sơ đồ bằng chứng, có thể cuộn để xem');
  const stage = el('div', null, 'graph-stage'); viewport.append(stage); layout.append(viewport,side); root.append(toolbar,layout);
  let zoom = 1;
  for (const [title, delta] of [['Thu nhỏ',-.15],['Phóng to',.15],['Đặt lại',0]]) {
    const b=el('button',delta===0?'↺':delta>0?'＋':'−','secondary'); b.setAttribute('aria-label',title);
    b.onclick=()=>{zoom=delta===0?1:Math.max(.55,Math.min(1.6,zoom+delta));stage.style.zoom=zoom;};toolbar.append(b);
  }
  function detail(node, related) {
    side.replaceChildren(el('span',labels[node.kind] || node.kind,'source-badge'),el('h3',node.label));
    if (node.kind === 'Evidence') {
      side.append(el('p','Đoạn lời gốc đã được đối chiếu với nội dung lưu trong hội thoại.'));
      const button=el('button','Mở ngữ cảnh →');button.onclick=()=>perform(()=>openThread(postId,node.id));side.append(button);
    } else {
      side.append(el('p','Nhãn do AI tạo. Đọc bằng chứng và ý kiến phản biện trước khi rút ra kết luận.'));
    }
    if (related) {
      side.append(el('h3',`${related.length} liên kết bằng chứng`));
      related.forEach(({node:n,edge})=>{const b=el('button',`${labels[n.kind] || n.kind} · ${n.label}`,'graph-related');b.onclick=()=>detail(n);b.title=relations[edge.type] || edge.type;side.append(b);});
    }
  }
  function draw() {
    stage.replaceChildren();const problem=nodes.get(select.value);
    const connected=graph.edges.filter(e=>e.from===problem.id||e.to===problem.id).map(edge=>({edge,node:nodes.get(edge.from===problem.id?edge.to:edge.from)})).filter(x=>x.node);
    const related=[...new Map(connected.map(x=>[x.node.id,x])).values()];
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 780 650');svg.setAttribute('aria-hidden','true');stage.append(svg);
    function nodeButton(n,x,y,center=false) {
      const b=el('button',null,'graph-node'+(center?' graph-center':''));b.dataset.kind=n.kind;b.style.left=x+'px';b.style.top=y+'px';
      b.append(el('span',labels[n.kind] || n.kind),el('strong',n.label));b.title=n.label;b.onclick=()=>detail(n,center?related:null);stage.append(b);
    }
    related.slice(0,8).forEach(({node:n},i)=>{
      const angle=-Math.PI/2+i*2*Math.PI/Math.min(related.length,8),x=390+275*Math.cos(angle),y=325+230*Math.sin(angle);
      const line=document.createElementNS(svg.namespaceURI,'line');for(const [key,value] of Object.entries({x1:390,y1:325,x2:x,y2:y}))line.setAttribute(key,value);svg.append(line);nodeButton(n,x,y);
    });
    nodeButton(problem,390,325,true);detail(problem,related);
    if(related.length>8) side.prepend(el('p','Sơ đồ hiển thị 8 nhánh đầu; danh sách bên dưới chứa toàn bộ liên kết.','hint'));
  }
  select.onchange=draw;draw();
}
