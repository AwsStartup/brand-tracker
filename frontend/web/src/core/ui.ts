/* Navigation and presentation; clean History API URLs + legacy #hash compatibility. */
let activePage = 'explore', returnPage = 'conversations';
const validPages = new Set(BrandTrackerRoutes.routes);

function formatTargetUrl(route) {
  if (location.protocol === 'file:') return '#' + route.route;
  if (route.page === 'thread' && currentThreadId) return '/threads/' + encodeURIComponent(currentThreadId);
  return route.path || ('/' + route.route);
}

function syncInlineResultsVisibility() {
  const inlineZone = document.getElementById('bt-inline-results-zone');
  if (!inlineZone) return;
  const mode = document.body.dataset.workspaceMode;
  if (activePage !== 'explore') {
    inlineZone.hidden = true;
    return;
  }
  if (mode === 'analysis') {
    inlineZone.hidden = inlineZone.dataset.hasAnalysisResult !== 'true';
  } else if (mode === 'collect') {
    inlineZone.hidden = inlineZone.dataset.hasLiveResult !== 'true';
  } else {
    inlineZone.hidden = true;
  }
}

window.showInlineAnalysisResults = (visible = true) => {
  const inlineZone = document.getElementById('bt-inline-results-zone');
  if (!inlineZone) return;
  inlineZone.dataset.hasAnalysisResult = visible ? 'true' : 'false';
  syncInlineResultsVisibility();
};

window.showInlineLiveResults = (visible = true) => {
  const inlineZone = document.getElementById('bt-inline-results-zone');
  if (!inlineZone) return;
  inlineZone.dataset.hasLiveResult = visible ? 'true' : 'false';
  syncInlineResultsVisibility();
};

window.addEventListener('brandtracker:session-changed', () => {
  const inlineZone = document.getElementById('bt-inline-results-zone');
  if (inlineZone) {
    inlineZone.dataset.hasAnalysisResult = 'false';
    inlineZone.dataset.hasLiveResult = 'false';
    syncInlineResultsVisibility();
  }
});

const ADMIN_SUBPAGES = new Set([
  'overview', 'customers', 'plans', 'orders', 'payments', 'audit',
  'operations', 'system-config', 'collection', 'measurement', 'ai-calls', 'email', 'widgets',
]);

function ensureLegacyAdminBridge() {
  if (typeof window === 'undefined' || window.__btAdminStandalone) return;
  if (document.querySelector('script[data-bt-legacy-admin-bridge]')) return;
  const s = document.createElement('script');
  s.src = '/admin/runtime/legacy-hash-bridge.js?v=20261129-modular1';
  s.dataset.btLegacyAdminBridge = '1';
  document.head.appendChild(s);
}
window.ensureLegacyAdminBridge = ensureLegacyAdminBridge;
if (!window.BrandTrackerAdmin) {
  window.BrandTrackerAdmin = Object.freeze({
    navigate(sub: string) {
      if (!ADMIN_SUBPAGES.has(sub) || window.businessSession?.user?.role !== 'Admin') return false;
      ensureLegacyAdminBridge();
      showPage(sub === 'overview' ? 'admin' : 'admin/' + sub);
      return true;
    },
  });
}

function adminPanel(name: string) {
  if (window.adminPanel && window.adminPanel !== adminPanel) {
    window.adminPanel(name);
    return;
  }
  if (window.BrandTrackerAdmin?.navigate(name)) return;
  window.__btPendingAdminTab = name;
  document.querySelectorAll('[data-admin-panel]').forEach((n) => { n.hidden = n.dataset.adminPanel !== name; });
  document.querySelectorAll('[data-admin-tab]').forEach((n) => { n.setAttribute('aria-pressed', String(n.dataset.adminTab === name)); });
}

function showPage(name, updateUrl = true) {
  const requestedRaw = String(name || '').replace(/^(?:#\/?|\/+)/, '').replace(/\/+$/, '');
  let route = BrandTrackerRoutes.resolve(name);
  if (route.threadId && !currentThreadId) currentThreadId = route.threadId;
  name = route.page;
  const session = window.businessSession;
  if (session?.enabled && session.user && (name === 'landing' || route.authView)) {
    route = BrandTrackerRoutes.resolve('dashboard');
    name = route.page;
  } else if (session?.enabled && ((!session.user && !['account', 'pricing', 'landing'].includes(name)) || (session.user?.role !== 'Admin' && ['admin', 'sources', 'audiences'].includes(name)))) {
    route = BrandTrackerRoutes.resolve('account');
    name = route.page;
  } else if (session?.enabled && session.user?.role === 'Admin' && route.route === 'sources') {
    route = BrandTrackerRoutes.resolve('admin/collection');
    name = route.page;
  }
  if (route.page === 'thread' && !currentThreadId) route = BrandTrackerRoutes.resolve('conversations');
  name = route.page;
  if (name === 'admin') {
    ensureLegacyAdminBridge();
  }
  if (name === 'account' && !session?.user && window.BrandTrackerAuthUi?.setMode) {
    window.BrandTrackerAuthUi.setMode(route.authView || 'signin');
  }
  if (activePage !== 'thread' && name === 'thread') returnPage = document.body.dataset.workspaceRoute || activePage;
  activePage = name;
  document.body.dataset.workspaceRoute = route.route;
  document.body.dataset.workspaceSection = route.section;
  document.body.dataset.workspaceMode = route.mode;
  const crmRoot = document.getElementById('crm-workspace');
  if (crmRoot && route.crmTab) crmRoot.dataset.crmSection = route.crmTab;
  window.updateStudioRoute?.(name);
  document.getElementById('studio-route-title').textContent = route.title;
  document.querySelectorAll('.page-view').forEach(node => {
    if (node.id === 'bt-inline-results-zone') return;
    const keepInAdminCollection = route.route === 'admin/collection' && node.dataset.page === 'sources';
    node.hidden = node.dataset.page !== name && !keepInAdminCollection;
  });
  if (requestedRaw === 'problems' || requestedRaw === 'analysis/results') {
    const inlineZone = document.getElementById('bt-inline-results-zone');
    if (inlineZone) inlineZone.dataset.hasAnalysisResult = 'true';
  }
  syncInlineResultsVisibility();
  $('discovery').hidden = name !== 'explore';
  $('discovery').classList.remove('compact');
  document.querySelector('.results-heading').hidden = true;
  document.querySelectorAll('[data-route]').forEach(link => {
    const target = BrandTrackerRoutes.resolve(link.dataset.route);
    if (link.closest('#workspace-primary-nav') ? target.section === route.section : link.dataset.route === route.route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  const targetUrl = formatTargetUrl(route);
  if (location.protocol === 'file:') {
    if (updateUrl && location.hash !== targetUrl) history.pushState(null, '', targetUrl);
  } else {
    const currentUrl = location.pathname + (location.hash && !location.hash.startsWith('#comment-') && location.hash !== '#main' ? location.hash : '');
    if (updateUrl && currentUrl !== targetUrl) {
      history.pushState({ route: route.route, path: targetUrl }, '', targetUrl);
    } else if (!updateUrl && location.hash && !location.hash.startsWith('#comment-') && location.hash !== '#main') {
      // Transparently upgrade legacy /#route URLs to clean /route URLs without adding duplicate history entry
      history.replaceState({ route: route.route, path: targetUrl }, '', targetUrl + location.search);
    }
  }

  document.title = `BrandTracker · ${route.title}`;
  window.scrollTo({top: 0, behavior: 'instant'});
  if (typeof businessPageChanged === 'function') businessPageChanged(name);
  window.dispatchEvent(new CustomEvent('brandtracker:page', {detail: {name, ...route}}));
  if (route.crmTab) window.BrandTrackerCrm?.setSection(route.crmTab);
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-nav]');
  if (button) {
    event.preventDefault();
    showPage(button.dataset.nav);
  }
});

function syncRoute() {
  if (document.documentElement.dataset.btBootPending === 'true') return;
  if (location.hash.startsWith('#comment-') || location.hash === '#main') return;
  const resolved = BrandTrackerRoutes.resolveLocation(location);
  if (resolved.threadId && typeof openThread === 'function' && currentThreadId !== resolved.threadId) {
    perform(() => openThread(resolved.threadId));
    return;
  }
  showPage(resolved.path || resolved.route, false);
}
window.addEventListener('hashchange', syncRoute);
window.addEventListener('popstate', syncRoute);
$('close-thread').onclick = () => { clearTimeout(analysisTimer); currentThreadId = null; showPage(returnPage === 'thread' ? 'conversations' : returnPage); };
function focusDiscovery() { showPage('explore'); $('discovery-query').focus(); }
$('quick-search').onclick = focusDiscovery;
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); focusDiscovery(); } });
function toggleFilters(force?: boolean) {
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
function renderHomeRecent(items: any[]) {
  const area = $('home-recent'); if (!area) return; area.replaceChildren();
  const posts: any[] = [...new Map<any, any>(items.filter(x => x.postId && x.contextAvailable).map(x => [x.postId, x])).values()].slice(0, 4);
  for (const item of posts) {
    area.append(window.BrandTrackerMetronic.recentConversationCard({
      title: item.title || 'Hội thoại chưa có tiêu đề',
      source: item.source === 'fixture' ? 'DỮ LIỆU MÔ PHỎNG' : String(item.source || '').toUpperCase(),
      community: item.community || 'Hội thoại',
      snippet: item.snippet || 'Mở hội thoại để đọc nội dung và các phản hồi.',
      open: () => perform(() => openThread(item.postId))
    }));
  }
  if (!posts.length) {
    area.append(window.BrandTrackerMetronic.feedbackEmpty({
      title: 'Không gian nghiên cứu đang chờ dữ liệu',
      description: 'Thêm một bài viết Reddit hoặc video YouTube để bắt đầu.',
      home: true
    }));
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
const initialResolved = BrandTrackerRoutes.resolveLocation(location);
if (initialResolved.threadId) currentThreadId = initialResolved.threadId;
if (document.documentElement.dataset.btBootPending !== 'true')
  showPage(initialResolved.path || initialResolved.route, false);
