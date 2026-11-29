/* Standalone Metronic v9.5.0 Admin Portal runtime — zero Web User DOM/CSS/JS dependencies. */
const $ = (id: string) => document.getElementById(id) as any;
let key = '', csrfToken: string | null = null, runTimer: any = null, queueTimer: any = null;
let discoveryCursor: string | null = null, discoveryScope = '', sourceStatus: any = null;
let activePage = 'admin', page = 1, businessReady = false;

const money = (v: number) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(v);
const businessDate = (v: any) => v ? new Date(String(v).endsWith('Z') ? v : v + 'Z').toLocaleString('vi-VN') : '—';
const el = (tag: string, text: any = null, cls: string | null = null): any => {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};

const friendlyErrors: Record<string, string> = {
  GatewayDiscoveryOnly: 'Kết quả tìm kiếm bổ sung; nội dung và bình luận cần được thu thập để đối chiếu.',
  GatewayQuotaExhausted: 'Đã chạm ngưỡng bảo vệ hạn mức API Free Trial (95%); hệ thống đã tự chuyển sang cổng dự phòng để không phát sinh phí.',
  NativeSearchChallenge: 'Nền tảng yêu cầu xác minh (CAPTCHA); hệ thống đã tự ngắt và đóng băng phiên an toàn để bảo vệ tài khoản.',
  NativeSearchLoginRequired: 'Nền tảng yêu cầu đăng nhập; quản trị viên có thể cấu hình API Free Trial hoặc nhập phiên Cookie mới.',
  GatewayCommentsUnavailable: 'Đã lưu thông tin bài; nguồn bổ sung chưa cung cấp bình luận.',
  GatewayCoverageUnverified: 'Đã lưu phần dữ liệu nhận được; chưa xác nhận đủ hội thoại.',
  GatewayUnavailable: 'Nguồn bổ sung hiện chưa khả dụng. Tiến độ đã được giữ.',
  GatewayCircuitOpen: 'Nguồn bổ sung đang tạm nghỉ sau lỗi; có thể thử lại sau.',
  GatewayTransportFailure: 'Chưa kết nối được nguồn bổ sung.',
  GatewayTimeout: 'Nguồn bổ sung phản hồi quá thời gian chờ.',
  GatewayNotInstalled: 'Nguồn bổ sung chưa sẵn sàng trên server.',
  GatewayInvalidPayload: 'Dữ liệu từ nguồn bổ sung chưa hợp lệ; đã dừng nhập để kiểm tra.',
  GatewayPayloadTooLarge: 'Phản hồi từ nguồn bổ sung vượt giới hạn xử lý.',
  GatewayUnsupportedScope: 'Nguồn bổ sung chưa hỗ trợ bộ lọc hoặc thao tác đã chọn.',
  NativeSessionInvalid: 'Phiên truy cập trên server không hợp lệ. Quản trị viên cần tạo lại phiên.',
  NativeSessionExpired: 'Phiên truy cập đã hết hiệu lực. Quản trị viên cần đăng nhập lại trên nền tảng.',
  NativeSessionHostMismatch: 'URL không thuộc phạm vi phiên của nền tảng; đã dừng tải.',
  SourceAccessDenied: 'Nguồn từ chối truy cập. Job đã dừng và giữ tiến độ.',
  SourceRateLimited: 'Nguồn yêu cầu giảm tốc độ. Tiến độ đã được lưu; hãy tiếp tục sau.',
  ArchivePostNotFound: 'Chưa tìm thấy bài viết trong archive. Thử bài cũ hơn hoặc nguồn Reddit live.',
  ArchiveItemsMissing: 'Một số comment chưa có trong archive; dữ liệu hiện có đã được lưu.',
  YouTubeCommentsUnavailable: 'Chưa truy cập được comment: có thể bị tắt, cần consent hoặc trang đã thay đổi. Đã lưu thông tin video.',
  YouTubeLayoutChanged: 'YouTube trả cấu trúc khác dự kiến; job dừng để tránh báo lấy đủ sai.',
  YouTubeVideoUnavailable: 'Không truy cập được thông tin video công khai.',
  TikTokCommentsUnavailable: 'TikTok chưa trả comment công khai: có thể bị giới hạn truy cập, video không khả dụng hoặc comment bị tắt.',
  TikTokLayoutChanged: 'Cấu trúc dữ liệu TikTok đã thay đổi. Job dừng để tránh báo hoàn tất sai.',
  TikTokCursorStalled: 'Phân trang TikTok không tiến triển. Tiến độ đã lưu; có thể thử tiếp tục sau.',
  ThreadsSessionUnavailable: 'Chưa lấy được phiên truy cập Threads công khai. Hãy thử tiếp tục sau.',
  FacebookLoginRequired: 'Facebook yêu cầu đăng nhập để đọc link này. Chưa lấy được dữ liệu công khai.',
  SourceDisabled: 'Nguồn chưa được bật trên server.',
  PublicJsonAccessDenied: 'Reddit từ chối truy cập Public JSON (401/403). Job đã dừng.',
  UnexpectedSourcePayload: 'Nguồn không trả về JSON mong đợi. Phần chưa tải vẫn được giữ để kiểm tra hoặc tiếp tục.',
  SourceTransportFailure: 'Không kết nối được nguồn hoặc kết nối hết thời gian chờ.',
  RedditAccessNotConfigured: 'Chưa bật nguồn Reddit hoặc cấu hình chế độ truy cập chưa đủ.',
};

async function businessCsrf(): Promise<string | null> {
  if (window.businessSession?.enabled === false) return null;
  if (!csrfToken) {
    const r = await fetch('/api/account/csrf');
    if (!r.ok) throw Error('Chưa kết nối được phiên bảo mật. Hãy tải lại trang.');
    csrfToken = (await r.json()).token;
  }
  return csrfToken;
}

async function api(path: string, method = 'GET', body?: any): Promise<any> {
  const csrf = !['GET', 'HEAD'].includes(method) ? await businessCsrf() : null;
  const response = await fetch(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      ...(key ? { 'X-Api-Key': key } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    const reason = problem.title || problem.error;
    throw Error(friendlyErrors[reason] || reason || `HTTP ${response.status}`);
  }
  const data = response.status === 204 ? null : await response.json();
  window.BrandTrackerReactive?.invalidateForMutation?.(path, method);
  return data;
}

async function perform(work: () => Promise<any> | any) {
  const msg = $('message');
  if (msg) msg.textContent = '';
  try { await work(); }
  catch (e: any) { if (msg) msg.textContent = e?.message || String(e); }
}

// Pure Metronic v9.5 Tailwind Collection UI adapter for SourceHealthView (zero <img> inside .bt-source-health)
window.BrandTrackerMetronic = Object.freeze({
  collectionAlert(message: string) {
    const alert = el('div', null, 'kt-alert kt-alert-destructive my-3');
    alert.setAttribute('role', 'alert');
    alert.append(el('span', message, 'text-xs font-medium'));
    return alert;
  },
  collectionMetrics(items: Array<{ label: string; value: string }>) {
    const wrap = el('div', null, 'contents');
    for (const item of items) {
      const card = el('div', null, 'kt-card p-3.5 flex flex-col justify-between gap-1 min-w-0');
      card.append(
        el('span', item.label, 'bt-metric-label bt-source-health__summary-title text-xs text-muted-foreground'),
        el('strong', item.value, 'bt-metric-value bt-source-health__summary-value text-lg font-bold text-mono tabular-nums'),
      );
      wrap.append(card);
    }
    return wrap;
  },
  sourceHealthTable(rows: any[]) {
    const cols = ['Nguồn', 'Trạng thái điều phối', 'Thời điểm kế tiếp', 'Ghi nhận gần nhất', 'Kết quả gần nhất'];
    const tbl = el('table', null, 'kt-table table-auto kt-table-border w-full bt-source-health__table');
    const cap = el('caption', 'Danh sách trạng thái điều phối các nguồn thu thập', 'sr-only bt-source-health__sr-only');
    const thead = el('thead'), trH = el('tr');
    for (const c of cols) { const th = el('th', c); th.scope = 'col'; trH.append(th); }
    thead.append(trH);
    const tbody = el('tbody');
    if (!rows.length) {
      const tr = el('tr', null, 'bt-source-health__empty-row');
      const td = el('td', 'Chưa ghi nhận nguồn thu thập nào trong hệ thống.', 'bt-source-health__empty-cell py-6 text-center text-xs text-muted-foreground');
      td.colSpan = cols.length; tr.append(td); tbody.append(tr);
    } else {
      const toneMap: Record<string, string> = {
        ready: 'kt-badge-success',
        cooling: 'kt-badge-warning',
        busy: 'kt-badge-primary',
        failed: 'kt-badge-destructive',
      };
      for (const row of rows) {
        const tr = el('tr', null, 'bt-source-health__row');
        const td0 = el('td', null, 'bt-source-health__cell bt-source-health__cell--source');
        td0.dataset.label = cols[0];
        const srcWrap = el('div', null, 'min-w-0');
        srcWrap.append(el('div', row.name, 'bt-source-health__source-name font-semibold text-mono text-sm'));
        if (row.source && row.source !== row.name) srcWrap.append(el('div', row.source, 'bt-source-health__source-id text-xs text-muted-foreground font-mono'));
        td0.append(srcWrap);

        const td1 = el('td', null, 'bt-source-health__cell bt-source-health__cell--state');
        td1.dataset.label = cols[1];
        const stWrap = el('div', null, 'min-w-0 grid gap-1');
        const badgeTone = toneMap[String(row.status?.state || '').toLowerCase()] || 'kt-badge-secondary';
        stWrap.append(el('span', row.status?.label || 'Chưa ghi nhận', `kt-badge kt-badge-sm kt-badge-outline ${badgeTone} ${row.status?.className || ''}`));
        if (row.reason) stWrap.append(el('div', row.reason, 'bt-source-health__cell-reason text-xs text-muted-foreground'));
        td1.append(stWrap);

        const td2 = el('td', null, 'bt-source-health__cell bt-source-health__cell--next tabular-nums text-xs');
        td2.dataset.label = cols[2]; td2.append(el('span', row.nextObservation, 'bt-source-health__cell-value'));
        const td3 = el('td', null, 'bt-source-health__cell bt-source-health__cell--observed tabular-nums text-xs');
        td3.dataset.label = cols[3]; td3.append(el('span', row.lastObserved, 'bt-source-health__cell-value'));
        const td4 = el('td', null, 'bt-source-health__cell bt-source-health__cell--outcome text-xs');
        td4.dataset.label = cols[4]; td4.append(el('span', row.outcome, 'bt-source-health__cell-value'));

        tr.append(td0, td1, td2, td3, td4);
        tbody.append(tr);
      }
    }
    tbl.append(cap, thead, tbody);
    return tbl;
  },
});

const selectedSource = () => $('crawl-source')?.value || 'auto';

function updateSource() {
  if (!$('crawl-source')) return;
  const source = selectedSource();
  const enabled = source === 'auto' ? sourceStatus?.sources?.some((s: any) => s.enabled) : sourceStatus?.sources?.find((s: any) => s.id === source)?.enabled;
  if ($('crawl-button')) $('crawl-button').disabled = !enabled || !!window.SourceCollection?.busy;
  if ($('batch-button')) $('batch-button').disabled = !enabled || !!window.SourceCollection?.busy;
  if ($('discover-button')) $('discover-button').disabled = !enabled || !['reddit', 'reddit-archive'].includes(source);
  if ($('discover-next')) $('discover-next').disabled = true;
  discoveryCursor = null; discoveryScope = '';
  if ($('discover-sort')) $('discover-sort').disabled = source !== 'reddit';
  if ($('discover-time')) $('discover-time').disabled = source !== 'reddit';
  if ($('url')) {
    $('url').placeholder = source === 'auto'
      ? 'Dán URL Facebook, Threads, TikTok, YouTube, Reddit…'
      : source === 'facebook' ? 'https://www.facebook.com/page/posts/123456789/'
      : source === 'threads' ? 'https://www.threads.com/@username/post/…'
      : source === 'tiktok' ? 'https://www.tiktok.com/@username/video/…'
      : source === 'hackernews' ? 'https://news.ycombinator.com/item?id=…'
      : source === 'youtube' ? 'https://www.youtube.com/watch?v=…'
      : 'https://www.reddit.com/comments/…/';
  }
}

async function loadSourceStatus() {
  sourceStatus = await api('/api/status');
  const st = $('status');
  if (st && sourceStatus?.sources) {
    st.textContent = `${sourceStatus.sources.filter((s: any) => s.enabled).length} nguồn đã bật`;
  }
  updateSource();
}
Object.defineProperty(globalThis, 'status', { value: loadSourceStatus, configurable: true, writable: true });

function batchUrls(): string[] {
  return ($('batch-urls')?.value || '').split(/\r?\n/).map((s: string) => s.trim()).filter((s: string) => s && !s.startsWith('#'));
}

async function openThread(id: string) {
  location.assign('/threads/' + encodeURIComponent(id));
}

async function search() {
  // No-op in standalone Admin; conversations live on Web Product (/conversations)
}

async function trackRun(id: string) {
  clearTimeout(runTimer);
  if (window.CrawlRecovery) return window.CrawlRecovery.track(id);
  const r = await api('/api/runs/' + id);
  const runEl = $('run');
  if (!runEl) return;
  runEl.replaceChildren(el('p', `${r.state} · ${r.observedComments} comments · ${r.requestCount}/${r.maxRequests} requests`));
  if (['Queued', 'Running'].includes(r.state)) {
    const cancel = el('button', 'Dừng', 'kt-btn kt-btn-xs kt-btn-outline');
    cancel.onclick = () => perform(async () => { await api(`/api/runs/${id}/cancel`, 'POST', {}); });
    runEl.append(cancel);
    runTimer = setTimeout(() => perform(() => trackRun(id)), 2000);
  }
}

async function refreshRuns() {
  clearTimeout(queueTimer);
  const runs = await api('/api/runs');
  if (window.CrawlRecovery) { window.CrawlRecovery.render(runs); return; }
  const list = $('run-list');
  if (!list) return;
  list.replaceChildren();
  if (!runs.length) list.append(el('p', 'Chưa có job thu thập.', 'text-xs text-muted-foreground'));
  for (const r of runs) {
    const row = el('div', null, 'flex items-center justify-between gap-2 py-1.5');
    row.append(el('span', `${r.source} · ${r.postExternalId} · ${r.state} · ${r.observedComments} comments`, 'text-xs text-secondary-foreground'));
    const view = el('button', 'Chi tiết', 'kt-btn kt-btn-xs kt-btn-outline');
    view.onclick = () => perform(() => trackRun(r.id));
    row.append(view); list.append(row);
  }
  if (runs.some((r: any) => ['Queued', 'Running'].includes(r.state))) queueTimer = setTimeout(() => perform(refreshRuns), 5000);
}

async function discover(next: boolean) {
  const scope = JSON.stringify([$('discover-community').value.trim(), $('discover-sort').value, $('discover-time').value]);
  const [subreddit, sort, time] = JSON.parse(scope);
  const params = new URLSearchParams({ subreddit, sort, time, limit: '25' });
  if (next && discoveryCursor && scope === discoveryScope) params.set('after', discoveryCursor);
  const archive = selectedSource() === 'reddit-archive';
  if (archive && params.has('after')) { params.set('before', params.get('after')!); params.delete('after'); }
  const data = await api((archive ? '/api/archive/discover?' : '/api/reddit/discover?') + params);
  const urls = [...new Set([...batchUrls(), ...data.posts.map((p: any) => p.url)])];
  if (urls.length > 50) throw Error('Danh sách sẽ vượt 50 URL. Gửi hoặc sửa danh sách hiện tại trước khi lấy thêm.');
  $('batch-urls').value = urls.join('\n'); discoveryCursor = data.after; discoveryScope = scope;
  $('discover-next').disabled = !data.after;
  $('discover-result').textContent = `${data.posts.length} bài từ ${selectedSource()} · ${data.requestsUsed} requests · ${urls.length} URL trong danh sách.`;
}

async function importFile(save: boolean) {
  const file = $('import-file')?.files?.[0];
  if (!file) throw Error('Chọn file NDJSON trước.');
  if (file.size > 5_000_000) throw Error('File tối đa 5 MB.');
  const result = await api('/api/imports/legacy' + (save ? '' : '/preview'), 'POST', { ndjson: await file.text(), rightsConfirmed: $('rights')?.checked });
  if ($('import-result')) $('import-result').textContent = JSON.stringify(result, null, 2);
}

function showPage(name: string, updateUrl = true) {
  const raw = String(name || '');
  if (raw.startsWith('/threads/')) {
    location.assign(raw);
    return;
  }
  let route = BrandTrackerRoutes.resolve(name);
  if (route.route === 'sources') route = BrandTrackerRoutes.resolve('admin/collection');
  if (route.page !== 'admin') {
    location.assign(route.path || ('/' + route.route));
    return;
  }

  activePage = 'admin';
  document.body.dataset.workspaceRoute = route.route;
  document.body.dataset.workspaceSection = 'admin';
  document.body.dataset.workspaceMode = 'admin';

  document.querySelectorAll<HTMLElement>('.page-view').forEach((node) => {
    const keepSources = route.route === 'admin/collection' && node.dataset.page === 'sources';
    node.hidden = node.dataset.page !== 'admin' && !keepSources;
  });

  const targetUrl = route.path || ('/' + route.route);
  const currentUrl = location.pathname + (location.hash && location.hash !== '#main' ? location.hash : '');
  if (updateUrl && currentUrl !== targetUrl) {
    history.pushState({ route: route.route, path: targetUrl }, '', targetUrl);
  } else if (!updateUrl && location.hash && location.hash !== '#main') {
    history.replaceState({ route: route.route, path: targetUrl }, '', targetUrl + location.search);
  }

  document.title = `BrandTracker Admin · ${route.title}`;
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  window.dispatchEvent(new CustomEvent('brandtracker:page', { detail: { name: 'admin', ...route } }));
}

function bindStandaloneCollectionControls() {
  if ($('crawl-source')) $('crawl-source').onchange = updateSource;
  if ($('crawl-form')) $('crawl-form').onsubmit = (e: Event) => { e.preventDefault(); perform(() => window.SourceCollection.submit('single')); };
  if ($('batch-button')) $('batch-button').onclick = () => perform(() => window.SourceCollection.submit('batch'));
  if ($('discover-button')) $('discover-button').onclick = () => perform(() => discover(false));
  if ($('discover-next')) $('discover-next').onclick = () => perform(() => discover(true));
  if ($('refresh-runs')) $('refresh-runs').onclick = () => perform(refreshRuns);
  if ($('import-preview')) $('import-preview').onclick = () => perform(() => importFile(false));
  if ($('import-save')) $('import-save').onclick = () => perform(() => importFile(true));
  if ($('demo')) $('demo').onclick = () => perform(async () => { const d = await api('/api/demo/seed', 'POST', {}); await openThread(d.postId); });
  if ($('connect')) $('connect').onclick = () => perform(async () => { key = $('api-key')?.value || ''; await loadSourceStatus(); await refreshRuns(); if (typeof loadSchedules === 'function') await loadSchedules(); });

  const modal = $('bt-sources-tools-modal') as HTMLDialogElement | null;
  $('bt-open-sources-tools-modal')?.addEventListener('click', () => { if (modal && !modal.open) modal.showModal(); });
  $('bt-close-sources-tools-modal')?.addEventListener('click', () => { if (modal?.open) modal.close(); });
  modal?.addEventListener('click', (ev) => { if (ev.target === modal) modal.close(); });
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  const navBtn = (e.target as HTMLElement)?.closest?.('[data-nav]') as HTMLElement | null;
  if (navBtn) {
    e.preventDefault();
    showPage(navBtn.dataset.nav || 'admin');
    return;
  }
  const anchor = (e.target as HTMLElement)?.closest?.('a[href]') as HTMLAnchorElement | null;
  if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
  const rawHref = anchor.getAttribute('href') || '';
  if (!rawHref.startsWith('/') || rawHref.startsWith('//') || rawHref.startsWith('/api/') || rawHref.startsWith('/health/')) return;
  if (/\.[a-z0-9]{2,5}(?:\?|$)/i.test(rawHref)) return;
  const resolved = window.BrandTrackerRoutes?.resolve(rawHref);
  if (!resolved) return;
  if (resolved.page === 'admin') {
    e.preventDefault();
    showPage(rawHref);
  }
});

function syncAdminRoute() {
  if (location.hash === '#main') return;
  const resolved = BrandTrackerRoutes.resolveLocation(location);
  showPage(resolved.path || resolved.route, false);
}
window.addEventListener('popstate', syncAdminRoute);
window.addEventListener('hashchange', syncAdminRoute);

async function bootStandaloneAdmin() {
  bindStandaloneCollectionControls();
  const me = await fetch('/api/account/me');
  if (me.status === 503) {
    location.replace('/explore');
    return;
  }
  if (!me.ok) {
    location.replace('/sign-in');
    return;
  }
  const state = await me.json();
  if (!state?.user) {
    location.replace('/sign-in');
    return;
  }
  if (state.user.role !== 'Admin') {
    location.replace('/dashboard');
    return;
  }

  window.businessSession = state;
  window.btSessionReady = true;
  window.setupAdminRecords?.();

  const initial = BrandTrackerRoutes.resolveLocation(location);
  showPage(initial.page === 'admin' ? (initial.path || initial.route) : 'admin', false);

  await Promise.allSettled([
    loadSourceStatus(),
    refreshRuns(),
    typeof loadSchedules === 'function' ? loadSchedules() : Promise.resolve(),
    typeof window.loadAdmin === 'function' ? window.loadAdmin() : Promise.resolve(),
  ]);
  businessReady = true;
  window.businessReady = true;

  if (state.realtimeEnabled === true && typeof window.EventSource === 'function') {
    try {
      const sse = new EventSource('/api/events/stream');
      sse.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload?.type === 'invalidate' && Array.isArray(payload.scopes)) {
            if (payload.scopes.includes('admin')) void window.loadAdminOverviewOnly?.().catch(() => {});
            if (payload.scopes.includes('runs')) void refreshRuns().catch(() => {});
            if (payload.scopes.includes('schedules') && typeof loadSchedules === 'function') void loadSchedules().catch(() => {});
          }
        } catch {}
      };
    } catch {}
  }
}

Object.assign(window, {
  $,
  el,
  api,
  perform,
  businessCsrf,
  money,
  businessDate,
  friendlyErrors,
  selectedSource,
  updateSource,
  batchUrls,
  openThread,
  search,
  trackRun,
  refreshRuns,
  showPage,
  BrandTrackerAdmin: Object.freeze({
    navigate(sub: string) {
      if (window.businessSession?.user?.role !== 'Admin') return false;
      showPage(sub === 'overview' ? 'admin' : 'admin/' + sub);
      return true;
    },
  }),
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { void perform(bootStandaloneAdmin); });
} else {
  void perform(bootStandaloneAdmin);
}
