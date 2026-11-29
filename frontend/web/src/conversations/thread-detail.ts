/* Reading tools use text nodes only; source text is never interpreted as HTML. */
function appendReadableText(host, text, className, limit = 800) {
  const body = el('p', text, className); body.dataset.originalText = text; host.append(body);
  if (text.length > limit || text.split('\n').length > 6) {
    body.classList.add('is-clamped');
    const toggle = el('button', 'Đọc đầy đủ', 'read-more'); toggle.type = 'button'; toggle.setAttribute('aria-expanded', 'false');
    toggle.onclick = () => {
      const expanded = body.classList.toggle('is-expanded');
      body.classList.toggle('is-clamped', !expanded);
      toggle.textContent = expanded ? 'Thu gọn' : 'Đọc đầy đủ';
      toggle.setAttribute('aria-expanded', String(expanded));
    };
    host.append(toggle);
  }
  return body;
}

function makeThreadKiSymbol(name, paths = 2, tone = 'primary', size = 'symbol-35px') {
  const sym = el('span', null, `symbol ${size} flex-shrink-0`);
  sym.setAttribute('aria-hidden', 'true');
  const lbl = el('span', null, `symbol-label bg-light-${tone} text-${tone}`);
  const ic = el('i', null, `ki-duotone ki-${name} fs-4 text-${tone}`);
  for (let i = 1; i <= paths; i++) ic.append(el('span', null, `path${i}`));
  lbl.append(ic); sym.append(lbl); return sym;
}

function renderThreadOverview(data, id) {
  const p = data.post, m = data.metrics, host = $('thread-body'); host.replaceChildren();
  const title = p.title || ((p.body || '').slice(0, 140)) || 'Bài viết chưa có nội dung gốc';
  const titleEl = $('thread-title');
  titleEl.textContent = title.length > 140 ? title.slice(0, 140).trimEnd() + '…' : title;
  titleEl.title = title;
  const symSlot = $('bt-cw-source-symbol');
  if (symSlot && window.BrandTrackerMetronic?.makeSourceSymbol) {
    symSlot.replaceChildren(window.BrandTrackerMetronic.makeSourceSymbol(p.source, 'symbol-40px'));
  }

  /* Compact Metronic Post Header (Author Avatar + Platform/Community Badges + Permalink CTA) */
  const feedHead = el('div', null, 'bt-thread-feed-head d-flex flex-wrap align-items-center justify-content-between gap-2 pb-3 mb-3 border-bottom');
  const author = p.engagement?.authorName || p.author;
  const monogram = (String(author || p.community || p.source || 'B').replace(/^@/, '').match(/[\p{L}\p{N}]/u)?.[0] || 'B').toLocaleUpperCase('vi');
  const authorRow = el('div', null, 'd-flex align-items-center gap-3 min-w-0 flex-grow-1');
  const avatar = el('span', null, 'symbol symbol-35px symbol-circle flex-shrink-0');
  avatar.setAttribute('aria-hidden', 'true');
  avatar.append(el('span', monogram, 'symbol-label bg-light-primary text-primary fw-bolder fs-7'));
  const metaCol = el('div', null, 'min-w-0');
  const meta = el('div', null, 'thread-post-meta d-flex flex-wrap align-items-center gap-2');
  const srcLabel = p.source === 'fixture' ? 'MÔ PHỎNG' : p.source?.toUpperCase();
  if (srcLabel) meta.append(el('span', srcLabel, 'badge badge-light-primary fw-bold'));
  if (author) meta.append(el('strong', author, 'fs-6 fw-bold'));
  if (p.community) meta.append(el('span', p.community, 'badge badge-light fw-semibold'));
  if (p.topic && p.topic !== p.community) meta.append(el('span', p.topic, 'badge badge-light-info fw-semibold'));
  const dates = el('div', null, 'thread-post-dates text-muted fs-8 d-flex flex-wrap gap-3 mt-1');
  for (const [label, value] of [['Đăng', p.createdUtc], ['Thu thập', p.retrievedUtc], ['Quan sát nguồn', p.sourceObservedUtc]]) {
    if (value && (label !== 'Quan sát nguồn' || value !== p.retrievedUtc)) dates.append(el('span', label + ': ' + conversationDate(value, true)));
  }
  metaCol.append(meta, dates);
  authorRow.append(avatar, metaCol);
  feedHead.append(authorRow);
  if (p.permalink) {
    const origLink = sourceLink(p.permalink, 'Mở bài gốc ↗');
    origLink.classList.add('btn', 'btn-sm', 'bt-btn-soft-primary', 'fw-bold', 'flex-shrink-0');
    feedHead.append(origLink);
  }
  host.append(feedHead);

  /* Compact Horizontal 2-Zone Post Row: Post Excerpt (Left) + Key Metric Widgets & Detail Modal (Right) */
  const postGrid = el('div', null, 'bt-thread-post-grid');
  const postBodyCol = el('div', null, 'bt-thread-post-body-col');
  if (p.body != null && p.body !== '') {
    appendReadableText(postBodyCol, p.body, 'thread-original-text', 380);
  } else {
    postBodyCol.append(el('p', p.availability && p.availability !== 'Available'
      ? 'Nội dung bài không còn khả dụng.'
      : 'Nguồn chưa cung cấp nội dung bài gốc. Bình luận bên dưới là phần đã thu thập được.', 'thread-content-missing'));
  }

  let postEngagement = p.engagement || null;
  if (!postEngagement && (p.sourceScore != null || p.reportedComments != null)) {
    const postMetrics: Record<string, any> = {};
    if (p.sourceScore != null) postMetrics[p.source === 'facebook' ? 'reactions' : ['youtube', 'tiktok', 'threads'].includes(p.source) ? 'likes' : 'score'] = { count: p.sourceScore };
    if (p.reportedComments != null) postMetrics.comments = { count: p.reportedComments };
    postEngagement = { authorName: author, observedUtc: p.sourceObservedUtc || p.retrievedUtc, metrics: postMetrics, reactions: [] };
  }
  postGrid.append(postBodyCol);
  if (postEngagement) {
    const engCol = el('div', null, 'bt-thread-post-eng-col');
    engCol.append(renderEngagement(postEngagement, {
      details: true,
      layout: 'side-widgets',
      postId: id,
      contentId: p.id,
      previewText: title,
      authorFallback: author,
      maxWidgets: 4
    }));
    postGrid.append(engCol);
  }
  host.append(postGrid);

  /* Sticky Right Sidebar KPIs */
  $('thread-coverage').textContent = `${conversationNumber(data.totalComments ?? m.comments)} bình luận trong kho${p.reportedComments != null ? ' / ' + conversationNumber(p.reportedComments) + ' nguồn báo' : ''}${data.truncated ? ' · giới hạn 5.000 bình luận' : ''}`;
  const metrics = $('metrics'); metrics.replaceChildren();
  const metricSpecs = [
    ['Bình luận', m.comments, 'messages', 5, 'primary'],
    ['Tác giả đã biết', m.knownParticipants, 'profile-user', 4, 'info'],
    ['Trả lời', m.replies, 'arrow-right-left', 2, 'success'],
    ['Chưa rõ cha', m.unresolvedParents, 'question-2', 3, 'warning']
  ];
  for (const [name, value, icName, icPaths, tone] of metricSpecs) {
    if (value == null) continue;
    const metric = el('div', null, 'metric bt-thread-stat-card border border-dashed rounded p-2 d-flex align-items-center justify-content-between gap-2');
    const txtWrap = el('div', null, 'min-w-0');
    const valNode = el('strong', conversationNumber(value), 'd-block fs-4 fw-bolder lh-1 mb-1');
    txtWrap.append(valNode, el('span', name, 'text-muted fs-8 fw-semibold d-block'));
    metric.append(txtWrap, makeThreadKiSymbol(icName, icPaths, tone, 'symbol-28px'));
    metrics.append(metric);
    window.BrandTrackerMetronic?.animateCountUp?.(valNode, value, conversationNumber(value));
  }

  /* Compact Bottom Utility Strip: Lazy Collection Statistics & Explicit Refresh */
  const opsWrap = el('div', null, 'bt-thread-ops-row pt-2 mt-2 border-top');
  const details = el('details', null, 'thread-collection-details');
  details.append(el('summary', 'Thông số & tình trạng thu thập'));
  const content = el('div', null, 'bt-thread-collection-body');
  details.append(content);
  opsWrap.append(details);
  window.mountThreadRefresh?.(opsWrap, p, id);
  host.append(opsWrap);

  let loaded = false, loading = false, statsCache = null;
  const loadStats = async (targetContainer) => {
    const dest = targetContainer || content;
    if (statsCache) {
      dest.replaceChildren(conversationStatistics(statsCache));
      return statsCache;
    }
    if (loading) return null;
    loading = true;
    dest.textContent = 'Đang tải thông số…';
    dest.setAttribute('aria-busy', 'true');
    try {
      const statistics = await api('/api/threads/' + encodeURIComponent(id) + '/statistics');
      statsCache = statistics;
      loaded = true;
      if (details.isConnected) content.replaceChildren(conversationStatistics(statistics));
      if (targetContainer && targetContainer !== content && targetContainer.isConnected) {
        targetContainer.replaceChildren(conversationStatistics(statistics));
      }
      return statistics;
    } catch (e) {
      if (dest.isConnected) {
        const retry = el('button', 'Thử tải thông số lại', 'secondary bt-compact-btn');
        retry.type = 'button';
        retry.onclick = () => loadStats(dest);
        const error = el('p', e.message, 'comment-error');
        error.setAttribute('role', 'alert');
        dest.replaceChildren(error, retry);
      }
      return null;
    } finally {
      loading = false;
      dest.removeAttribute('aria-busy');
    }
  };

  details.addEventListener('toggle', () => { if (details.open && !loaded) loadStats(content); });
  window.__btCurrentThreadStats = { id, load: loadStats, hasLoaded: () => loaded };
}

function createCommentTools(list: any, opts: Record<string, any> = {}) {
  const { pageSize = 15, onSearchChange = null, onPageSizeChange = null, onSignalFilterChange = null } = opts;
  const element = el('div', null, 'comment-tools bt-comments-toolbar');
  const bodyWrap = el('div', null, 'bt-comments-toolbar-inner d-flex flex-wrap align-items-center justify-content-between gap-2');

  const label = el('label', null, 'bt-comment-search-label d-flex align-items-center gap-2 flex-grow-1 mb-0');
  const searchSym = makeThreadKiSymbol('magnifier', 2, 'primary', 'symbol-30px');
  const lblTxt = el('span', 'Tìm bình luận', 'fw-bold fs-8 text-nowrap');
  const input = el('input');
  input.type = 'search';
  input.maxLength = 120;
  input.className = 'form-control form-control-sm form-control-solid flex-grow-1';
  input.placeholder = 'Tìm từ khóa hoặc tác giả trong bình luận…';
  input.setAttribute('aria-label', 'Tìm trong bình luận đã tải');
  label.append(searchSym, lblTxt, input);

  const status = el('span', null, 'comment-match-status badge badge-light fw-semibold');
  status.setAttribute('role', 'status');

  const prev = el('button', '↑', 'secondary bt-compact-btn');
  const next = el('button', '↓', 'secondary bt-compact-btn');
  const clear = el('button', 'Xóa', 'secondary bt-compact-btn');
  for (const [button, title] of [[prev, 'Kết quả trước'], [next, 'Kết quả sau'], [clear, 'Xóa highlight']]) {
    button.type = 'button';
    button.setAttribute('aria-label', title);
  }

  const sizeWrap = el('label', null, 'bt-page-size-wrap d-inline-flex align-items-center gap-1 mb-0');
  const sizeSelect = el('select', null, 'form-select form-select-sm form-select-solid bt-page-size-select');
  sizeSelect.setAttribute('aria-label', 'Số bình luận mỗi trang');
  for (const n of [10, 15, 20]) {
    const opt = el('option', `${n} / trang`);
    opt.value = String(n);
    if (n === pageSize) opt.selected = true;
    sizeSelect.append(opt);
  }
  sizeSelect.onchange = () => {
    const val = Number(sizeSelect.value) || 15;
    if (typeof onPageSizeChange === 'function') onPageSizeChange(val);
  };
  sizeWrap.append(sizeSelect);

  const actions = el('div', null, 'comment-find-actions d-flex align-items-center gap-1 flex-wrap');
  actions.append(status, prev, next, clear, sizeWrap);
  bodyWrap.append(label, actions);
  element.append(bodyWrap);

  const signalBar = el('div', null, 'bt-comment-signal-bar');
  signalBar.setAttribute('role', 'group');
  signalBar.setAttribute('aria-label', 'Lọc nhanh tín hiệu bình luận');
  signalBar.hidden = true;
  let activeSignal = 'all';
  const signalButtons = new Map();
  const SIGNAL_SPECS = [
    ['all', 'Tất cả'],
    ['pain', 'Nêu vấn đề'],
    ['solution', 'Giải pháp / Góp ý'],
    ['impact', 'Chi phí / Thời gian'],
    ['question', 'Câu hỏi']
  ];
  for (const [sigKey, sigLabel] of SIGNAL_SPECS) {
    const chip = el('button', sigLabel, 'bt-comment-sig-chip' + (sigKey === 'all' ? ' is-active' : ''));
    chip.type = 'button';
    chip.dataset.signalFilter = sigKey;
    chip.setAttribute('aria-pressed', String(sigKey === 'all'));
    chip.onclick = () => {
      if (activeSignal === sigKey) return;
      activeSignal = sigKey;
      for (const [k, b] of signalButtons) {
        b.classList.toggle('is-active', k === activeSignal);
        b.setAttribute('aria-pressed', String(k === activeSignal));
      }
      if (typeof onSignalFilterChange === 'function') onSignalFilterChange(activeSignal);
    };
    signalButtons.set(sigKey, chip);
    signalBar.append(chip);
  }
  element.append(signalBar);

  let matches = [], current = -1;

  const select = (delta) => {
    if (!matches.length) return;
    matches[current]?.classList.remove('is-current');
    current = current < 0 ? (delta < 0 ? matches.length - 1 : 0) : (current + delta + matches.length) % matches.length;
    const mark = matches[current];
    mark.classList.add('is-current');
    mark.closest('.comment')?.focus({ preventScroll: true });
    mark.scrollIntoView({ block: 'center', behavior: 'instant' });
    status.textContent = `${current + 1} / ${matches.length} vị trí`;
  };

  const applyHighlights = (meta: Record<string, any> = {}) => {
    const query = input.value.trim().toLocaleLowerCase('vi-VN');
    matches = [];
    current = -1;
    for (const body of list.querySelectorAll('.comment-body')) {
      const text = body.dataset.originalText;
      body.replaceChildren();
      if (!query) {
        body.textContent = text;
        body.classList.remove('has-highlights');
        continue;
      }
      const normalized = text.toLocaleLowerCase('vi-VN');
      let start = 0, index;
      while ((index = normalized.indexOf(query, start)) >= 0) {
        body.append(document.createTextNode(text.slice(start, index)));
        const mark = el('mark', text.slice(index, index + query.length));
        body.append(mark);
        matches.push(mark);
        start = index + query.length;
      }
      body.append(document.createTextNode(text.slice(start)));
      body.classList.toggle('has-highlights', body.querySelector('mark') !== null);
    }
    prev.disabled = next.disabled = matches.length === 0;
    clear.hidden = !query;
    const loadedCount = meta.loadedCount ?? list.querySelectorAll('.comment').length;
    const matchedCount = meta.matchedCount ?? list.querySelectorAll('.comment').length;
    if (meta.signalCounts) {
      const sc = meta.signalCounts;
      const totalTagged = (sc.pain || 0) + (sc.solution || 0) + (sc.impact || 0) + (sc.question || 0);
      signalBar.hidden = totalTagged === 0 && activeSignal === 'all';
      for (const [sigKey, sigLabel] of SIGNAL_SPECS) {
        const b = signalButtons.get(sigKey);
        if (!b) continue;
        if (sigKey === 'all') {
          b.textContent = `${sigLabel} (${loadedCount})`;
        } else {
          const cnt = sc[sigKey] || 0;
          b.textContent = `${sigLabel} (${cnt})`;
          b.hidden = cnt === 0 && activeSignal !== sigKey;
        }
      }
    }
    if (query) {
      status.textContent = `${matches.length} vị trí · ${matchedCount}/${loadedCount} bình luận`;
    } else if (activeSignal !== 'all') {
      status.textContent = `${matchedCount}/${loadedCount} bình luận theo bộ lọc`;
    } else {
      status.textContent = `${loadedCount} bình luận đã tải`;
    }
  };

  input.oninput = () => {
    if (typeof onSearchChange === 'function') {
      onSearchChange(input.value);
    } else {
      applyHighlights();
    }
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); select(e.shiftKey ? -1 : 1); }
    if (e.key === 'Escape') {
      input.value = '';
      if (typeof onSearchChange === 'function') onSearchChange('');
      else applyHighlights();
    }
  };
  prev.onclick = () => select(-1);
  next.onclick = () => select(1);
  clear.onclick = () => {
    input.value = '';
    if (typeof onSearchChange === 'function') onSearchChange('');
    else applyHighlights();
    input.focus();
  };

  applyHighlights();
  return {
    element,
    update: applyHighlights,
    clearSearch() { input.value = ''; },
    resetSignalFilter() {
      activeSignal = 'all';
      for (const [k, b] of signalButtons) {
        b.classList.toggle('is-active', k === 'all');
        b.setAttribute('aria-pressed', String(k === 'all'));
      }
    }
  };
}

$('conversation-sort').onchange = () => { page = 1; perform(search); };
