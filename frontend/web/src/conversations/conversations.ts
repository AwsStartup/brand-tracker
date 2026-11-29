/* Article-first library and genuinely paged, score-ranked comment branches (15/page with instant search & modal engagement). */
window.ThreadReader = {
  fetch(id: string, offset = 0, focus?: any) {
    const query = new URLSearchParams({ offset: String(offset), pageSize: '50' });
    if (focus) query.set('focus', focus);
    return api('/api/threads/' + encodeURIComponent(id) + '/comments?' + query);
  },
  mount(host, id, initial) {
    let version = 0, disposed = false, serverNext = null;
    let totalComments = initial.totalComments ?? initial.metrics?.comments ?? 0;
    let truncated = Boolean(initial.truncated);
    let baseOffset = initial.offset || 0;
    let pageSize = 15, currentPage = 1, searchQuery = '', signalFilter = 'all';
    const seen = new Set(), items = [];

    const shell = el('div', null, 'bt-comments-shell card card-flush');
    const list = el('div', null, 'comment-tree bt-comments-viewport');
    const footer = el('div', null, 'comment-pagination bt-comments-footer');
    const statusWrap = el('div', null, 'bt-comments-footer-left');
    const status = el('p', null, 'hint mb-0');
    status.setAttribute('role', 'status');
    const error = el('p', null, 'comment-error mb-0');
    error.setAttribute('role', 'alert');
    statusWrap.append(status, error);

    const navControls = el('div', null, 'bt-comments-pager');
    const prevPageBtn = el('button', '← Trang trước', 'secondary bt-compact-btn bt-pager-btn');
    prevPageBtn.type = 'button';
    prevPageBtn.setAttribute('aria-label', 'Trang bình luận trước');
    const pagePills = el('div', null, 'bt-page-pills');
    const nextPageBtn = el('button', 'Trang sau →', 'secondary bt-compact-btn bt-pager-btn');
    nextPageBtn.type = 'button';
    nextPageBtn.setAttribute('aria-label', 'Trang bình luận sau');
    const loadMoreServerBtn = el('button', 'Tải thêm 50 bình luận', 'secondary bt-compact-btn bt-pager-more');
    loadMoreServerBtn.type = 'button';
    loadMoreServerBtn.hidden = true;
    navControls.append(prevPageBtn, pagePills, nextPageBtn, loadMoreServerBtn);
    footer.append(statusWrap, navControls);

    const tools = createCommentTools(list, {
      pageSize,
      onSearchChange(q) {
        searchQuery = q;
        currentPage = 1;
        renderPage(false);
      },
      onPageSizeChange(nextSize) {
        pageSize = nextSize;
        currentPage = 1;
        renderPage(true);
      },
      onSignalFilterChange(nextSig) {
        signalFilter = nextSig || 'all';
        currentPage = 1;
        renderPage(true);
      }
    });

    shell.append(tools.element, list, footer);
    host.replaceChildren(shell);

    const normalize = (value) => String(value || '').toLocaleLowerCase('vi-VN');
    const viBound = (inner) => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${inner})(?![\\p{L}\\p{N}_])`, 'iu');
    const NEGATED_PAIN_RE = new RegExp(
      `(?<![\\p{L}\\p{N}_])(không|chưa|chẳng|chả|hết)\\s+(từng\\s+|còn\\s+|hề\\s+|thấy\\s+|bị\\s+|gặp\\s+|có\\s+)*((lỗi|vấn đề|sự cố|hỏng|hư|chậm|trễ|lag|giật|kẹt|ngâm|bận|khó khăn|mất tiền|trừ tiền|bất cập|móp méo|giao nhầm|sai mẫu|rớt mạng|mất mạng)((\\s*,\\s*|\\s+(hay|hoặc|và|lẫn)\\s+)(không\\s+|chưa\\s+)?(từng\\s+|còn\\s+|hề\\s+)?(bị\\s+|gặp\\s+|có\\s+)?(lỗi|vấn đề|sự cố|hỏng|hư|chậm|trễ|lag|giật|kẹt|ngâm|bận|khó khăn|mất tiền|trừ tiền|bất cập|móp méo|giao nhầm|sai mẫu|rớt mạng|mất mạng))*)(?![\\p{L}\\p{N}_])`,
      'giu'
    );
    const PURE_INQUIRY_RE = /(có\s+(hay\s+)?(bị|gặp|lỗi|lag|chậm|trễ|ổn|tốt)|hay\s+không|(cho\s+(mình|em|tôi)\s+hỏi|xin\s+hỏi)[^.!?\r\n]*\?)/iu;
    const ASSERTED_INCIDENT_RE = viBound('(mình|tôi|em|nhà tôi|bên mình|tài khoản mình|đơn mình|đơn của mình)\\s+(đang\\s+|vừa\\s+|đã\\s+)?(bị|gặp)|(bị|kẹt|ngâm|chậm|trễ|chờ)\\s+\\d+\\s*(ngày|giờ|tiếng|phút|lần|cuộc|tháng|tuần)');
    const PAIN_RE = viBound('lỗi|chậm|trễ|kẹt|ngâm|bận|hỏng|hư|tệ|thất vọng|bực|khó chịu|quá tải|mất tiền|trừ tiền|nuốt tiền|chưa hoàn|sai mẫu|giao nhầm|móp méo|rớt mạng|mất mạng|lag|sập|văng app|phí ẩn|giả mạo|mạo danh|khiếu nại|không thể|không được');
    const SOLUTION_RE = viBound('đã thử|đổi sang|chuyển sang|khắc phục|giải quyết|cách làm|nên dùng|góp ý|đề xuất|workaround|fixed');
    const IMPACT_RE = viBound('\\d+\\s*(k|tr|triệu|nghìn|đồng|giờ|tiếng|phút|ngày|tháng)|hoàn tiền|trừ tiền|chi phí');

    const extractCommentTags = (c) => {
      const sigs = Array.isArray(c.signals) ? c.signals : [];
      const body = String(c.body || '');
      const isMock = body.startsWith('[MÔ PHỎNG]');
      const stripped = body.replace(NEGATED_PAIN_RE, ' ');
      const pureQuestion = !isMock && PURE_INQUIRY_RE.test(stripped) && !ASSERTED_INCIDENT_RE.test(stripped);
      const pain = !isMock && !pureQuestion && (PAIN_RE.test(stripped) || (sigs.includes('PROBLEM_CANDIDATE') && stripped === body));
      const solution = sigs.includes('ATTEMPT_CANDIDATE') || (!isMock && SOLUTION_RE.test(body));
      const impact = sigs.includes('MONEY_MENTION') || sigs.includes('TIME_MENTION') || (!isMock && IMPACT_RE.test(body));
      const question = sigs.includes('QUESTION_CANDIDATE') || (!isMock && body.includes('?'));
      return { pain, solution, impact, question };
    };

    const computeSignalCounts = () => {
      const counts = { pain: 0, solution: 0, impact: 0, question: 0 };
      for (const entry of items) {
        const t = extractCommentTags(entry.comment || entry);
        if (t.pain) counts.pain++;
        if (t.solution) counts.solution++;
        if (t.impact) counts.impact++;
        if (t.question) counts.question++;
      }
      return counts;
    };

    const getFilteredItems = () => {
      const q = normalize(searchQuery).trim();
      return items.filter((entry) => {
        const c = entry.comment || entry;
        if (signalFilter !== 'all') {
          const tags = extractCommentTags(c);
          if (!tags[signalFilter]) return false;
        }
        if (!q) return true;
        const body = normalize(c.body);
        const author = normalize(c.engagement?.authorName || c.author);
        return body.includes(q) || author.includes(q);
      });
    };

    const buildCommentNode = (item) => {
      const c = item.comment || item;
      const depth = item.displayDepth ?? Math.max(0, (c.depth || 1) - 1);
      const node = el('article', null, 'comment bt-metronic-comment bt-comment-row');
      node.id = (host.id === 'thread-comments' ? 'comment-' : 'library-comment-') + c.id;
      node.dataset.commentId = c.id;
      node.tabIndex = -1;
      node.style.setProperty('--comment-depth', Math.min(depth, 6));
      node.dataset.depth = depth;

      const authorName = c.engagement?.authorName || c.author || 'Không rõ tác giả';
      const monogram = (String(authorName).replace(/^@/, '').match(/[\p{L}\p{N}]/u)?.[0] || 'U').toLocaleUpperCase('vi');
      const tones = ['primary', 'info', 'success', 'warning'];
      const tone = tones[(authorName.charCodeAt(0) || 0) % tones.length];

      // Left column: meta + reply badge + verbatim comment body
      const mainCol = el('div', null, 'bt-comment-main');
      const meta = el('div', null, 'comment-meta');
      const avatar = el('span', null, 'symbol symbol-28px symbol-circle flex-shrink-0 bt-comment-avatar');
      avatar.setAttribute('aria-hidden', 'true');
      avatar.append(el('span', monogram, `symbol-label bg-light-${tone} text-${tone} fw-bold fs-8`));
      meta.append(avatar, el('strong', authorName, 'bt-comment-author'));

      if (c.parentId && c.parentId !== id) {
        const parent = el('button', `↳ Trả lời ${item.parentAuthor || 'bình luận cha'}`, 'comment-parent');
        parent.type = 'button';
        if (c.parentState === 'Missing') {
          parent.disabled = true;
          parent.textContent = '↳ Bình luận cha chưa được thu thập';
        } else {
          parent.onclick = () => perform(() => jump(c.parentId));
        }
        meta.append(parent);
      }
      if (depth > 6) meta.append(el('span', `Nhánh cấp ${depth + 1}`, 'hint'));
      if (c.createdUtc) {
        const date = el('time', conversationDate(c.createdUtc), 'bt-comment-time');
        date.title = conversationDate(c.createdUtc, true);
        meta.append(date);
      }
      if (c.permalink) {
        const link = sourceLink(c.permalink, 'Nguồn ↗');
        link.classList.add('comment-source');
        meta.append(link);
      }
      const tags = extractCommentTags(c);
      if (tags.pain) meta.append(el('span', 'Nêu vấn đề', 'badge badge-light-danger fw-bold'));
      if (tags.solution) meta.append(el('span', 'Giải pháp / Đã thử', 'badge badge-light-success fw-semibold'));
      if (tags.impact) meta.append(el('span', 'Chi phí / Thời gian', 'badge badge-light-warning fw-semibold'));
      mainCol.append(meta);
      appendReadableText(mainCol, c.body ?? '[Nội dung không còn khả dụng]', 'comment-body', 360);

      // Right column: compact key metric widgets + Detail Modal button
      const sideCol = el('div', null, 'bt-comment-side');
      let engagementInfo = c.engagement || null;
      if (!engagementInfo) {
        const fallbackMetrics: Record<string, any> = {};
        if (c.youTube?.likes != null) fallbackMetrics.likes = { count: c.youTube.likes };
        else if (c.score != null) fallbackMetrics.score = { count: c.score };
        engagementInfo = {
          authorName: c.author || undefined,
          observedUtc: c.createdUtc || undefined,
          metrics: fallbackMetrics,
          reactions: []
        };
      }
      sideCol.append(renderEngagement(engagementInfo, {
        details: true,
        layout: 'side-widgets',
        postId: id,
        contentId: c.id,
        previewText: (c.body || '').slice(0, 140),
        authorFallback: authorName,
        maxWidgets: 3
      }));

      node.append(mainCol, sideCol);
      return node;
    };

    const renderPageButtons = (totalPages) => {
      pagePills.replaceChildren();
      if (totalPages <= 1) return;
      const pagesToShow = [];
      if (totalPages <= 5) {
        for (let i = 1; i <= totalPages; i++) pagesToShow.push(i);
      } else {
        pagesToShow.push(1);
        if (currentPage > 3) pagesToShow.push('…');
        const startP = Math.max(2, currentPage - 1);
        const endP = Math.min(totalPages - 1, currentPage + 1);
        for (let i = startP; i <= endP; i++) pagesToShow.push(i);
        if (currentPage < totalPages - 2) pagesToShow.push('…');
        pagesToShow.push(totalPages);
      }
      for (const token of pagesToShow) {
        if (token === '…') {
          pagePills.append(el('span', '…', 'bt-page-ellipsis'));
          continue;
        }
        const btn = el('button', String(token), 'bt-page-num' + (token === currentPage ? ' is-active' : ''));
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Trang ' + token);
        if (token === currentPage) btn.setAttribute('aria-current', 'page');
        btn.onclick = () => {
          if (currentPage !== token) {
            currentPage = token;
            renderPage(true);
          }
        };
        pagePills.append(btn);
      }
    };

    const renderPage = (scrollListTop = false) => {
      const filtered = getFilteredItems();
      const totalLoaded = items.length;
      const totalMatched = filtered.length;
      const totalPages = Math.max(1, Math.ceil(totalMatched / pageSize));
      if (currentPage > totalPages) currentPage = totalPages;
      if (currentPage < 1) currentPage = 1;

      const sliceStart = (currentPage - 1) * pageSize;
      const sliceEnd = Math.min(totalMatched, sliceStart + pageSize);
      const pageItems = filtered.slice(sliceStart, sliceEnd);

      list.replaceChildren();
      if (!pageItems.length) {
        const empty = el('div', null, 'bt-comments-empty text-center py-6');
        empty.append(el('p', searchQuery.trim()
          ? `Không tìm thấy bình luận nào khớp “${searchQuery.trim()}” trong ${totalLoaded} bình luận đã tải.`
          : 'Chưa có bình luận được thu thập.', 'text-muted fw-semibold mb-0'));
        list.append(empty);
      } else {
        for (const item of pageItems) {
          list.append(buildCommentNode(item));
        }
      }

      if (scrollListTop) list.scrollTop = 0;

      const hasMoreOnServer = serverNext !== null;
      prevPageBtn.disabled = currentPage <= 1;
      nextPageBtn.disabled = currentPage >= totalPages && (!hasMoreOnServer || Boolean(searchQuery.trim()));
      nextPageBtn.textContent = (currentPage >= totalPages && hasMoreOnServer && !searchQuery.trim())
        ? 'Trang sau (+tải thêm) →'
        : 'Trang sau →';
      loadMoreServerBtn.hidden = !hasMoreOnServer;
      loadMoreServerBtn.disabled = false;

      renderPageButtons(totalPages);

      const overallTotal = Math.max(totalComments, baseOffset + totalLoaded);
      if (!totalLoaded) {
        status.textContent = 'Chưa có bình luận được thu thập.';
      } else if (searchQuery.trim()) {
        status.textContent = totalMatched
          ? `Khớp ${totalMatched} / ${totalLoaded} bình luận đã tải · Trang ${currentPage}/${totalPages} (hiện ${sliceStart + 1}–${sliceEnd})`
          : `0 kết quả trong ${totalLoaded} bình luận đã tải`;
      } else {
        status.textContent = `Trang ${currentPage}/${totalPages} · Đang hiển thị ${baseOffset + sliceStart + 1}–${baseOffset + sliceEnd} / ${overallTotal} bình luận` +
          (hasMoreOnServer ? ` (đã nạp ${totalLoaded})` : '') +
          (truncated ? ' · phạm vi tối đa 5.000 bình luận đã tải' : '');
      }

      tools.update({
        loadedCount: totalLoaded,
        matchedCount: totalMatched,
        pageStart: sliceStart + 1,
        pageEnd: sliceEnd,
        signalCounts: computeSignalCounts()
      });
    };

    const ingest = (data, replace = false) => {
      if (replace) {
        items.length = 0;
        seen.clear();
        baseOffset = data.offset || 0;
        currentPage = 1;
      } else if (!items.length) {
        baseOffset = data.offset || 0;
      }
      if (data.totalComments != null) totalComments = data.totalComments;
      else if (data.metrics?.comments != null) totalComments = data.metrics.comments;
      truncated = Boolean(data.truncated);
      for (const item of data.comments || []) {
        const c = item.comment || item;
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        items.push(item);
      }
      serverNext = data.nextOffset ?? null;
    };

    const focusOnId = (targetId) => {
      if (!targetId) return false;
      let filtered = getFilteredItems();
      let idx = filtered.findIndex((entry) => (entry.comment || entry).id === targetId);
      if (idx < 0 && (searchQuery.trim() || signalFilter !== 'all')) {
        searchQuery = '';
        signalFilter = 'all';
        tools.clearSearch();
        tools.resetSignalFilter?.();
        filtered = getFilteredItems();
        idx = filtered.findIndex((entry) => (entry.comment || entry).id === targetId);
      }
      if (idx < 0) return false;
      currentPage = Math.floor(idx / pageSize) + 1;
      window.ThreadEvidenceWorkspace?.selectConversation?.();
      renderPage(false);
      const targetEl = [...list.children].find((n) => n.dataset.commentId === targetId);
      if (targetEl) {
        targetEl.focus({ preventScroll: true });
        targetEl.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
      return true;
    };

    const load = async (offset, focus, replace = false, advanceToFirstNew = false) => {
      const ticket = ++version;
      const previousLen = items.length;
      loadMoreServerBtn.disabled = true;
      nextPageBtn.disabled = true;
      error.textContent = '';
      host.setAttribute('aria-busy', 'true');
      try {
        const data = await this.fetch(id, offset, focus);
        if (disposed || ticket !== version || !host.isConnected) return;
        ingest(data, replace);
        if (focus) {
          if (!focusOnId(focus)) renderPage(true);
        } else {
          if (advanceToFirstNew && items.length > previousLen) {
            currentPage = Math.floor(previousLen / pageSize) + 1;
          }
          renderPage(true);
        }
      } catch (e) {
        if (!disposed && ticket === version) {
          error.textContent = e.message;
          loadMoreServerBtn.disabled = false;
          renderPage(false);
          error.textContent = e.message;
        }
      } finally {
        if (!disposed && ticket === version) host.removeAttribute('aria-busy');
      }
    };

    const jump = async (targetId) => {
      if (focusOnId(targetId)) return;
      await load(0, targetId, true);
    };

    prevPageBtn.onclick = () => {
      if (currentPage > 1) {
        currentPage--;
        renderPage(true);
      }
    };

    nextPageBtn.onclick = () => {
      const totalPages = Math.max(1, Math.ceil(getFilteredItems().length / pageSize));
      if (currentPage < totalPages) {
        currentPage++;
        renderPage(true);
      } else if (serverNext !== null && !searchQuery.trim()) {
        load(serverNext, null, false, true);
      }
    };

    loadMoreServerBtn.onclick = () => {
      if (serverNext !== null) load(serverNext, null, false, false);
    };

    ingest(initial, true);
    renderPage(false);

    return {
      dispose() { disposed = true; version++; },
      focus(commentId) { return jump(commentId); }
    };
  }
};

const conversationNumber = value => value == null ? '—' : Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const conversationDate = (value, full = false) => {
  if (!value) return '—';
  const date = new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : value + 'Z');
  return Number.isNaN(date.getTime()) ? '—' : full ? date.toLocaleString('vi-VN') : date.toLocaleDateString('vi-VN');
};
const conversationScoreLabel = source => source === 'facebook' ? 'Lượt cảm xúc' : ['tiktok', 'threads', 'youtube'].includes(source) ? 'Lượt thích' : 'Điểm nguồn';

function conversationStatistics(data) {
  const panel = el('div', null, 'conversation-statistics bt-stats-grid'), p = data.post, m = data.metrics, c = data.collection;
  const state = { Queued: 'Đang chờ', Running: 'Đang thu thập', Complete: 'Đã xử lý phần nguồn trả về', Partial: 'Thu thập một phần', Failed: 'Thu thập lỗi', Cancelled: 'Đã dừng' };
  const groups = [
    ['Thảo luận đã thu thập', 'messages', 5, 'primary', [
      ['Bình luận khả dụng', conversationNumber(m.comments)], ['Bình luận gốc', conversationNumber(m.rootComments)],
      ['Trả lời bình luận', conversationNumber(m.replyComments)], ['Chưa rõ bình luận cha', conversationNumber(m.unknownParentComments)],
      ['Tác giả đã biết', conversationNumber(m.knownParticipants)], ['Bình luận thiếu tác giả', conversationNumber(m.unknownAuthorComments)]
    ]],
    ['Tương tác từ nguồn', 'chart-simple-2', 4, 'info', [
      [conversationScoreLabel(p.source) + ' của bài', conversationNumber(p.sourceScore)], ['Bình luận nguồn báo', conversationNumber(p.reportedComments)],
      ['Bình luận có điểm', conversationNumber(m.scoredComments)], ['Điểm bình luận cao nhất', conversationNumber(m.topCommentScore)],
      ['Điểm bình luận trung bình', conversationNumber(m.averageCommentScore)], ['Chủ đề', p.topic || 'Chưa phân loại']
    ]],
    ['Dữ liệu & thu thập', 'cloud-download', 2, 'success', [
      ['Đăng bài', conversationDate(p.createdUtc, true)], ['Thu thập gần nhất', conversationDate(p.retrievedUtc, true)],
      ['Quan sát tại nguồn', conversationDate(p.sourceObservedUtc, true)], ['Bình luận mới nhất', conversationDate(m.lastCommentUtc, true)],
      ['Trạng thái', c ? (state[c.state] || c.state) : (p.source === 'fixture' ? 'Dữ liệu mô phỏng' : 'Chưa có lượt thu thập')],
      ...(c ? [
        ['Lượt tải / giới hạn', `${conversationNumber(c.requestCount)} / ${conversationNumber(c.maxRequests)}`],
        ['Giới hạn bình luận', conversationNumber(c.maxComments)],
        ...(c.errorCode ? [['Lý do dừng', friendlyErrors[c.errorCode] || c.errorCode]] : [])
      ] : [])
    ]]
  ];
  for (const [title, icName, icPaths, tone, rows] of groups as Array<[string, string, number, string, any[][]]>) {
    const section = el('section', null, 'bt-stats-card');
    const head = el('div', null, 'bt-stats-card-head d-flex align-items-center gap-2 mb-2');
    if (typeof makeThreadKiSymbol === 'function') {
      head.append(makeThreadKiSymbol(icName, icPaths, tone, 'symbol-28px'));
    }
    head.append(el('h4', title, 'mb-0'));
    const list = el('dl');
    for (const [label, value] of rows) {
      const row = el('div');
      row.append(el('dt', label), el('dd', value));
      list.append(row);
    }
    section.append(head, list);
    panel.append(section);
  }
  if (p.engagement) {
    panel.append(renderEngagement(p.engagement, { details: true, layout: 'inline', postId: p.id, contentId: p.id }));
  }
  return panel;
}

window.renderConversationResults = items => {
  const host = $('results'); host.replaceChildren();
  let pageComments = 0, pageScore = 0;
  for (const item of items) {
    if (item.commentCount != null) pageComments += Number(item.commentCount) || 0;
    if (item.sourceScore != null) pageScore += Number(item.sourceScore) || 0;
    const id = item.postId || item.id;
    const collected = $('conversation-sort').value === 'collected' || !item.createdUtc;
    const view = window.BrandTrackerMetronic.conversationCard({
      id,
      title: item.title || 'Bài viết không còn tiêu đề',
      source: item.source === 'fixture' ? 'MÔ PHỎNG' : String(item.source || '').toUpperCase(),
      community: item.community,
      topic: item.topic,
      permalink: item.permalink,
      issueHint: item.issueHint || null,
      onOpen: () => perform(() => openThread(id)),
      metrics: [
        { label: 'Bình luận đã tải', value: conversationNumber(item.commentCount), rawValue: item.commentCount },
        { label: conversationScoreLabel(item.source), value: conversationNumber(item.sourceScore), rawValue: item.sourceScore },
        { label: collected ? 'Thu thập' : 'Ngày đăng', value: conversationDate(collected ? item.retrievedUtc : item.createdUtc) }
      ]
    });
    host.append(view);
  }
  const cComments = $('bt-conv-stat-comments'), cLikes = $('bt-conv-stat-likes');
  if (cComments) window.BrandTrackerMetronic.animateCountUp?.(cComments, pageComments, conversationNumber(pageComments));
  if (cLikes) window.BrandTrackerMetronic.animateCountUp?.(cLikes, pageScore, conversationNumber(pageScore));
  if (!items.length) host.append(window.BrandTrackerMetronic.feedbackEmpty({ title: 'Không tìm thấy bài viết trong phạm vi đã thu thập.' }));
};
