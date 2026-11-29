/* Studio presentation layer. No API calls or persisted research data. */
(() => {
  const icons = {
    compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5Z"/>',
    layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
    message:'<path d="M20 14a3 3 0 0 1-3 3H9l-5 4V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3Z"/><path d="M8 8h8M8 12h5"/>',
    network:'<circle cx="12" cy="12" r="3"/><circle cx="5" cy="4" r="2"/><circle cx="20" cy="6" r="2"/><circle cx="5" cy="20" r="2"/><path d="m6 6 4 4m4 0 4-3M7 18l3-4m4 0 6 6"/>',
    users:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2"/>',
    database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
    grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    sidebar:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>'
  };
  document.querySelectorAll('[data-icon]').forEach(node => {
    node.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[node.dataset.icon] || icons.grid}</svg>`);
    if (node.matches('a')) node.title = node.textContent.trim();
  });
  document.querySelectorAll('.header-actions a').forEach(node => { node.title = node.textContent.trim(); });
  const sidebar = document.getElementById('studio-sidebar');
  const toggle = document.getElementById('studio-toggle');
  const backdrop = document.getElementById('studio-backdrop');
  const mobile = matchMedia('(max-width: 760px)');
  let collapsed = false;
  try { collapsed = localStorage.getItem('problemradar-sidebar') === 'collapsed'; } catch {}
  const updateSidebar = () => {
    const open = mobile.matches ? document.body.classList.contains('studio-menu-open') : !collapsed;
    document.body.classList.toggle('studio-collapsed', !mobile.matches && collapsed);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Thu gọn điều hướng' : 'Mở điều hướng');
    backdrop.hidden = !mobile.matches || !open;
    sidebar.inert = mobile.matches && !open;
  };
  toggle.onclick = () => {
    if (mobile.matches) document.body.classList.toggle('studio-menu-open');
    else { collapsed = !collapsed; try { localStorage.setItem('problemradar-sidebar', collapsed ? 'collapsed' : 'expanded'); } catch {} }
    updateSidebar();
  };
  backdrop.onclick = () => { document.body.classList.remove('studio-menu-open'); updateSidebar(); toggle.focus(); };
  mobile.addEventListener('change', updateSidebar);
  updateSidebar();
  const names = {crm:'CRM thương hiệu',research:'Nghiên cứu chủ đề',explore:'Khám phá',problems:'Vấn đề',conversations:'Hội thoại',thread:'Chi tiết hội thoại',graph:'Đồ thị',audiences:'Nhóm nghiên cứu',sources:'Nguồn dữ liệu',account:'Tài khoản',pricing:'Gói dịch vụ',admin:'Quản trị'};
  window.updateStudioRoute = name => {
    document.getElementById('studio-route-title').textContent = names[name] || 'Khám phá';
    document.body.dataset.studioPage = name;
    document.body.classList.remove('studio-menu-open');
    updateSidebar();
    updateInspectorRole();
  };
  document.querySelector('#quick-search kbd').textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';

  // Keep the complete source card in a contextual inspector, preserving original handlers.
  const inspector = document.getElementById('studio-inspector');
  const overlay = matchMedia('(max-width: 960px)');
  const updateInspectorRole = () => {
    const isAnalysisSurface = document.body.dataset.studioPage === 'explore' || document.body.dataset.studioPage === 'problems';
    const modal = overlay.matches && !inspector.hidden && isAnalysisSurface;
    if (modal) { inspector.setAttribute('role', 'dialog'); inspector.setAttribute('aria-modal', 'true'); }
    else { inspector.removeAttribute('role'); inspector.removeAttribute('aria-modal'); }
    document.body.classList.toggle('studio-inspecting', modal);
    document.querySelector('.studio-toolbar').inert = modal;
    document.querySelector('.results-layout>div').inert = modal;
    document.querySelectorAll('#main>section:not([data-page="problems"])').forEach(node => { node.inert = modal; });
    if (modal) sidebar.inert = true; else updateSidebar();
  };
  overlay.addEventListener('change', updateInspectorRole);
  updateInspectorRole();
  let selectedButton;
  const closeInspector = (restoreFocus = true) => {
    inspector.hidden = true;
    updateInspectorRole();
    selectedButton?.setAttribute('aria-expanded', 'false');
    selectedButton?.closest('.problem-card')?.classList.remove('is-selected');
    if (restoreFocus && selectedButton?.isConnected) selectedButton.focus();
    selectedButton = null;
  };
  window.studioInspectProblem = (problem, card, button) => {
    closeInspector(false);
    selectedButton = button;
    card.classList.add('is-selected'); button.setAttribute('aria-expanded', 'true');
    document.getElementById('studio-inspector-content').replaceChildren(problemElement(problem));
    inspector.hidden = false;
    updateInspectorRole();
    document.getElementById('studio-inspector-title').focus({preventScroll:true});
  };
  document.getElementById('studio-inspector-close').onclick = () => closeInspector();
  new MutationObserver(() => closeInspector(false)).observe(document.getElementById('discovery-results'), {childList:true});
  document.addEventListener('keydown', event => {
    const focusScope = document.body.classList.contains('studio-menu-open') ? sidebar
      : !inspector.hidden && overlay.matches && (document.body.dataset.studioPage === 'explore' || document.body.dataset.studioPage === 'problems') ? inspector : null;
    if (event.key === 'Tab' && focusScope) {
      const targets = [...focusScope.querySelectorAll('a[href], button:not(:disabled), summary, input:not(:disabled), select:not(:disabled)')].filter(node => node.getClientRects().length);
      const first = targets[0], last = targets.at(-1);
      if (event.shiftKey && (document.activeElement === first || !targets.includes(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !focusScope.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
    }
    if (event.key === 'Escape') {
      if (document.body.classList.contains('studio-menu-open')) backdrop.click();
      else if (!inspector.hidden) closeInspector();
    }
  });

  const filterForm = document.getElementById('discovery-form');
  const filterSummary = document.getElementById('studio-active-filters');
  const updateFilters = () => {
    filterSummary.replaceChildren();
    document.querySelectorAll('#discovery-filters input, #discovery-filters select').forEach(control => {
      if (!control.value) return;
      const label = control.closest('label')?.firstChild.textContent.trim() || 'Bộ lọc';
      const value = control.tagName === 'SELECT' ? control.selectedOptions[0].textContent : control.value;
      const chip = document.createElement('button');
      chip.type = 'button'; chip.className = 'studio-filter-chip';
      chip.textContent = `${label}: ${value} ×`; chip.setAttribute('aria-label', `Bỏ bộ lọc ${label}: ${value}`);
      chip.onclick = () => { control.value = ''; control.dispatchEvent(new Event('change', {bubbles:true})); };
      filterSummary.append(chip);
    });
  };
  filterForm.addEventListener('change', updateFilters);
  filterForm.addEventListener('input', updateFilters);
  document.getElementById('reset-discovery-filters').addEventListener('click', () => queueMicrotask(updateFilters));
  updateFilters();

  // Expose graph filters on demand at narrow widths without changing graph state.
  new MutationObserver(() => {
    const filters = document.querySelector('#problem-graph .network-filters');
    if (!filters || filters.querySelector('.studio-graph-toggle')) return;
    const trigger = document.createElement('button');
    trigger.type = 'button'; trigger.className = 'studio-graph-toggle secondary';
    trigger.textContent = 'Bộ lọc & lớp hiển thị';
    trigger.setAttribute('aria-expanded', 'false');
    trigger.onclick = () => {
      const expanded = filters.classList.toggle('studio-graph-expanded');
      trigger.setAttribute('aria-expanded', String(expanded));
      trigger.textContent = expanded ? 'Thu gọn bộ lọc' : 'Bộ lọc & lớp hiển thị';
    };
    filters.prepend(trigger);
  }).observe(document.getElementById('problem-graph'), {childList:true});
})();
