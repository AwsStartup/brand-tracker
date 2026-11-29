/* Source observations, never AI scores. All source text is rendered as text. */
(() => {
  const LABELS = {
    likes: 'Lượt thích',
    reactions: 'Cảm xúc',
    shares: 'Chia sẻ',
    views: 'Lượt xem',
    comments: 'Bình luận',
    replies: 'Trả lời',
    reposts: 'Đăng lại',
    quotes: 'Trích dẫn',
    bookmarks: 'Lượt lưu',
    score: 'Điểm nguồn',
    upvotes: 'Upvote nguồn báo',
    downvotes: 'Downvote nguồn báo',
    crossposts: 'Đăng chéo',
    awards: 'Giải thưởng',
    upvoteRatio: 'Tỷ lệ upvote'
  };

  const METRIC_META = {
    likes: { icon: 'like', paths: 2, tone: 'primary' },
    reactions: { icon: 'heart', paths: 2, tone: 'danger' },
    views: { icon: 'eye', paths: 3, tone: 'info' },
    comments: { icon: 'messages', paths: 5, tone: 'primary' },
    replies: { icon: 'arrow-right-left', paths: 2, tone: 'success' },
    shares: { icon: 'send', paths: 2, tone: 'info' },
    reposts: { icon: 'arrows-circle', paths: 2, tone: 'warning' },
    quotes: { icon: 'quote', paths: 2, tone: 'info' },
    bookmarks: { icon: 'bookmark-2', paths: 2, tone: 'warning' },
    score: { icon: 'arrow-up-right', paths: 2, tone: 'primary' },
    upvotes: { icon: 'arrow-up', paths: 2, tone: 'success' },
    downvotes: { icon: 'arrow-down', paths: 2, tone: 'danger' }
  };

  const PRIORITY_KEYS = [
    'likes', 'reactions', 'views', 'comments', 'replies',
    'shares', 'reposts', 'quotes', 'bookmarks', 'score', 'upvotes'
  ];

  const DETAIL_KEYS = [
    'likes', 'reactions', 'shares', 'views', 'comments',
    'replies', 'reposts', 'quotes', 'bookmarks'
  ];

  // Reaction ID mapping: https://scrapeinapp.readme.io/reference/get_api-v1-social-facebook-posts-node
  const REACTION_NAMES = {
    '1635855486666999': '👍 Thích',
    '1678524932434102': '❤️ Yêu thích',
    '115940658764963': '😆 Haha',
    '478547315650144': '😮 Wow',
    '908563459236466': '😢 Buồn',
    '444813342392137': '😡 Phẫn nộ',
    '613557422527858': '🤗 Thương thương',
    LIKE: '👍 Thích',
    LOVE: '❤️ Yêu thích',
    HAHA: '😆 Haha',
    WOW: '😮 Wow',
    SAD: '😢 Buồn',
    ANGRY: '😡 Phẫn nộ',
    CARE: '🤗 Thương thương'
  };

  function formatMetricValue(v) {
    if (v?.count != null) return Number(v.count).toLocaleString('vi-VN');
    if (v?.display) return String(v.display);
    return 'Chưa có dữ liệu';
  }

  function hasObservedValue(v) {
    return v != null && (v.count != null || (v.display != null && String(v.display).trim() !== ''));
  }

  function formatContentStatus(info) {
    if (!info?.contentStatus) return '';
    if (info.contentStatus === 'OriginalTextUnavailable') return 'Chưa thu thập được nội dung bài gốc.';
    if (info.contentStatus === 'OriginalTextRetained') {
      const obs = info.originalTextObservedUtc ? ' (' + conversationDate(info.originalTextObservedUtc, true) + ')' : '';
      return 'Nội dung bài giữ từ lần thu thập trước' + obs + '. Lần này nguồn chưa trả lại nội dung gốc.';
    }
    if (info.contentStatus === 'MetadataUnavailable') return 'Thông số nguồn chưa đọc được.';
    return String(info.contentStatus);
  }

  function createKiIcon(name, paths = 2, extraCls = '') {
    const ic = document.createElement('i');
    ic.className = 'ki-duotone ki-' + name + (extraCls ? ' ' + extraCls : '');
    ic.setAttribute('aria-hidden', 'true');
    for (let i = 1; i <= paths; i++) {
      const sp = document.createElement('span');
      sp.className = 'path' + i;
      ic.appendChild(sp);
    }
    return ic;
  }

  function ensureEngagementModal() {
    let dialog = document.getElementById('bt-engagement-detail-modal');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'bt-engagement-detail-modal';
    dialog.className = 'bt-eng-modal';
    dialog.setAttribute('aria-labelledby', 'bt-eng-modal-title');
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    document.body.appendChild(dialog);
    return dialog;
  }

  function openEngagementDetailModal(info: any, opts: Record<string, any> = {}) {
    const { postId, contentId, previewText = '', authorFallback = '', scopeLabel = 'Chi tiết tương tác & dữ liệu' } = opts;
    const dialog = ensureEngagementModal();
    dialog.replaceChildren();

    const box = el('div', null, 'bt-eng-modal-box card card-flush');

    // Header
    const header = el('div', null, 'card-header bt-eng-modal-head d-flex align-items-center justify-content-between gap-3');
    const headLeft = el('div', null, 'd-flex align-items-center gap-3 min-w-0');
    const sym = el('span', null, 'symbol symbol-35px flex-shrink-0');
    sym.setAttribute('aria-hidden', 'true');
    const symLbl = el('span', null, 'symbol-label bg-light-primary text-primary');
    symLbl.append(createKiIcon('chart-pie-simple', 2, 'fs-3 text-primary'));
    sym.append(symLbl);

    const headText = el('div', null, 'min-w-0');
    const titleEl = el('h3', scopeLabel, 'bt-eng-modal-title fs-5 fw-bolder mb-0');
    titleEl.id = 'bt-eng-modal-title';
    const authorText = info?.authorName || authorFallback;
    const subParts = [];
    if (authorText) subParts.push('Tác giả: ' + authorText);
    if (info?.observedUtc) subParts.push('Ghi nhận: ' + conversationDate(info.observedUtc, true));
    headText.append(titleEl);
    if (subParts.length) {
      headText.append(el('p', subParts.join(' · '), 'bt-eng-modal-sub text-muted fs-8 mb-0 mt-1'));
    }
    headLeft.append(sym, headText);

    const closeBtn = el('button', 'Đóng ×', 'secondary bt-compact-btn bt-eng-modal-close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Đóng chi tiết tương tác');
    closeBtn.onclick = () => dialog.close();
    header.append(headLeft, closeBtn);
    box.append(header);

    // Body
    const body = el('div', null, 'card-body bt-eng-modal-body');

    if (previewText) {
      const preview = el('p', previewText, 'bt-eng-modal-preview');
      body.append(preview);
    }

    // 3x3 Canonical Metrics Grid
    const dl = el('dl', null, 'bt-eng-modal-grid');
    const renderedKeys = [...DETAIL_KEYS];
    for (const extraKey of Object.keys(info?.metrics || {})) {
      if (!renderedKeys.includes(extraKey)) renderedKeys.push(extraKey);
    }
    for (const key of renderedKeys) {
      const raw = info?.metrics?.[key];
      const observed = hasObservedValue(raw);
      const cell = el('div', null, 'bt-eng-modal-cell' + (observed ? ' is-observed' : ' is-missing'));
      const meta = METRIC_META[key] || { icon: 'chart-simple-2', paths: 4, tone: 'primary' };
      const topRow = el('div', null, 'bt-eng-modal-cell-top');
      topRow.append(createKiIcon(meta.icon, meta.paths, 'fs-6 text-' + (observed ? meta.tone : 'gray-500')));
      topRow.append(el('dt', LABELS[key] || key));
      const dd = el('dd', formatMetricValue(raw));
      if (raw?.count == null && raw?.display) dd.title = 'Số hiển thị từ nguồn; chưa có số chính xác';
      cell.append(topRow, dd);
      dl.append(cell);
    }
    body.append(dl);

    // Reactions & creator heart inside modal
    if (info?.reactions?.length || info?.creatorHeart === true) {
      const rxSection = el('div', null, 'bt-eng-modal-reactions');
      if (info.reactions?.length) {
        const rxList = el('div', null, 'engagement-reactions');
        for (const r of info.reactions) {
          rxList.append(el('span', (REACTION_NAMES[r.type] || r.type) + ' · ' + formatMetricValue(r.value)));
        }
        rxSection.append(rxList);
      }
      if (info.creatorHeart === true) {
        rxSection.append(el('span', '♥ Được tác giả thả tim', 'creator-heart badge badge-light-danger fw-semibold'));
      }
      body.append(rxSection);
    }

    // Meta lines & honest disclaimer
    const metaNotes = el('div', null, 'bt-eng-modal-notes');
    if (info?.authorName) metaNotes.append(el('p', 'Tác giả: ' + info.authorName, 'bt-eng-meta-line'));
    if (info?.observedUtc) metaNotes.append(el('p', 'Ghi nhận: ' + conversationDate(info.observedUtc, true), 'hint'));
    const statusText = formatContentStatus(info);
    if (statusText) metaNotes.append(el('p', statusText, 'hint fw-semibold'));
    metaNotes.append(el('p', '“Chưa có dữ liệu” nghĩa là nguồn chưa cung cấp chỉ số này. Các chỉ số không đồng nghĩa và không được cộng gộp thành lượt thích.', 'hint'));
    if (!info?.reactions?.length && info?.metrics?.reactions) {
      metaNotes.append(el('p', 'Nguồn chưa cung cấp phân bố từng loại cảm xúc.', 'hint'));
    }
    body.append(metaNotes);

    // Lazy-loaded engagement history inside modal
    if (postId && contentId) {
      const history = el('details', null, 'engagement-history bt-eng-modal-history');
      history.append(el('summary', 'Lịch sử tương tác'));
      const historyList = el('div', null, 'bt-eng-history-list');
      const nextBtn = el('button', 'Xem thêm lịch sử', 'secondary bt-compact-btn');
      nextBtn.type = 'button';
      nextBtn.hidden = true;
      const errorEl = el('p', null, 'comment-error');
      errorEl.setAttribute('role', 'alert');
      history.append(historyList, nextBtn, errorEl);

      let loaded = false, loading = false, offset = 0;
      const loadHistory = async () => {
        if (loading) return;
        loading = true;
        nextBtn.disabled = true;
        errorEl.textContent = '';
        try {
          const result = await api('/api/threads/' + encodeURIComponent(postId) + '/engagement?' + new URLSearchParams({ contentId: String(contentId || ''), offset: String(offset) }));
          if (!history.isConnected) return;
          for (const row of result.items || []) {
            const entry = el('article', null, 'engagement-observation');
            entry.append(el('time', conversationDate(row.observedUtc, true)));
            if (row.engagement) {
              entry.append(window.renderEngagement(row.engagement, { details: false, layout: 'inline' }));
            } else {
              entry.append(el('p', `Điểm nguồn: ${row.score ?? '—'} · Bình luận nguồn báo: ${row.reportedComments ?? '—'} · Lần cũ chưa lưu chi tiết reaction/share/view.`, 'hint'));
            }
            historyList.append(entry);
          }
          if (!loaded && !result.items?.length) {
            historyList.append(el('p', 'Chưa có lịch sử trong thời hạn lưu dữ liệu.', 'hint'));
          }
          loaded = true;
          offset = result.nextOffset;
          nextBtn.hidden = offset == null;
          nextBtn.textContent = 'Xem thêm lịch sử';
        } catch (e) {
          errorEl.textContent = e.message;
          nextBtn.hidden = false;
          nextBtn.textContent = 'Thử tải lịch sử lại';
        } finally {
          loading = false;
          nextBtn.disabled = false;
        }
      };

      history.addEventListener('toggle', () => {
        if (history.open && !loaded) loadHistory();
      });
      nextBtn.onclick = loadHistory;
      body.append(history);
    }

    box.append(body);
    dialog.append(box);
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    closeBtn.focus({ preventScroll: true });
    return dialog;
  }

  window.openEngagementDetailModal = openEngagementDetailModal;

  window.renderEngagement = function (info, { details = false, postId, contentId, layout = 'inline', previewText = '', authorFallback = '', maxWidgets = 3 } = {}) {
    const isSide = layout === 'side-widgets';
    const host = el('div', null, 'source-engagement' + (isSide ? ' bt-eng-side-panel' : ' bt-eng-inline-panel'));
    if (!info) return host;

    const allEntries = Object.entries(info.metrics || {});
    let displayEntries;
    if (isSide) {
      const orderedEntries = [];
      for (const k of PRIORITY_KEYS) {
        const found = allEntries.find(([ek]) => ek === k);
        if (found && hasObservedValue(found[1])) orderedEntries.push(found);
      }
      for (const entry of allEntries) {
        if (!orderedEntries.some(([k]) => k === entry[0]) && hasObservedValue(entry[1])) {
          orderedEntries.push(entry);
        }
      }
      displayEntries = orderedEntries.slice(0, maxWidgets);
    } else {
      displayEntries = allEntries.filter(([, v]) => hasObservedValue(v));
    }
    const metricsWrap = el('div', null, 'engagement-metrics' + (isSide ? ' bt-eng-widget-strip' : ''));

    if (displayEntries.length) {
      for (const [key, v] of displayEntries) {
        const meta = METRIC_META[key] || { icon: 'chart-simple-2', paths: 4, tone: 'primary' };
        const item = el('span', null, isSide ? 'bt-eng-stat-chip' : 'bt-eng-pill');
        if (isSide) {
          const iconWrap = el('span', null, 'bt-eng-chip-icon text-' + meta.tone);
          iconWrap.append(createKiIcon(meta.icon, meta.paths, 'fs-6 text-' + meta.tone));
          const valCol = el('span', null, 'bt-eng-chip-body');
          valCol.append(el('strong', formatMetricValue(v)), el('span', LABELS[key] || key, 'bt-eng-chip-lbl'));
          item.append(iconWrap, valCol);
        } else {
          item.append(el('strong', formatMetricValue(v)), document.createTextNode(' ' + (LABELS[key] || key)));
        }
        if (v.count == null && v.display) item.title = 'Số hiển thị từ nguồn; chưa có số chính xác';
        metricsWrap.append(item);
      }
    } else if (isSide) {
      const emptyChip = el('span', null, 'bt-eng-stat-chip is-empty');
      const valCol = el('span', null, 'bt-eng-chip-body');
      valCol.append(el('strong', '—'), el('span', 'Chưa có số liệu', 'bt-eng-chip-lbl'));
      emptyChip.append(valCol);
      metricsWrap.append(emptyChip);
    }

    if (isSide) {
      const topBar = el('div', null, 'bt-eng-side-row');
      topBar.append(metricsWrap);
      if (details) {
        const btn = el('button', null, 'bt-eng-detail-btn secondary bt-compact-btn');
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Chi tiết tương tác & dữ liệu');
        btn.title = 'Xem đầy đủ thông số & lịch sử tương tác';
        btn.append(createKiIcon('chart-simple-2', 4, 'fs-6'), el('span', 'Chi tiết'));
        btn.onclick = () => openEngagementDetailModal(info, { postId, contentId, previewText, authorFallback });
        topBar.append(btn);
      }
      host.append(topBar);
    } else {
      const inlineRow = el('div', null, 'bt-eng-inline-row');
      inlineRow.append(metricsWrap);
      if (details) {
        const btn = el('button', null, 'bt-eng-detail-btn secondary bt-compact-btn');
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Chi tiết tương tác & dữ liệu');
        btn.append(createKiIcon('chart-simple-2', 4, 'fs-6'), el('span', 'Chi tiết tương tác'));
        btn.onclick = () => openEngagementDetailModal(info, { postId, contentId, previewText, authorFallback });
        inlineRow.append(btn);
      }
      host.append(inlineRow);
    }

    if (info.reactions?.length || info.creatorHeart === true) {
      const extraRow = el('div', null, 'bt-eng-extra-row');
      if (info.reactions?.length) {
        const reactions = el('div', null, 'engagement-reactions');
        for (const r of info.reactions) {
          reactions.append(el('span', (REACTION_NAMES[r.type] || r.type) + ' · ' + formatMetricValue(r.value)));
        }
        extraRow.append(reactions);
      }
      if (info.creatorHeart === true) {
        extraRow.append(el('span', '♥ Được tác giả thả tim', 'creator-heart'));
      }
      host.append(extraRow);
    }

    const statusText = formatContentStatus(info);
    if (statusText) {
      host.append(el('p', statusText, 'hint bt-eng-status-hint'));
    }

    return host;
  };
})();
