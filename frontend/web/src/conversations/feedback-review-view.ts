(function () {
  'use strict';

  function el(tag: string, className: any = '', text: any = null): any {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined && text !== null) {
      node.textContent = String(text);
    }
    return node;
  }

  function makeKiBadge(name, paths, tone, size) {
    var sym = el('span', 'symbol ' + (size || 'symbol-30px') + ' flex-shrink-0');
    sym.setAttribute('aria-hidden', 'true');
    var lbl = el('span', 'symbol-label bg-light-' + tone + ' text-' + tone);
    var ic = el('i', 'ki-duotone ki-' + name + ' fs-4 text-' + tone);
    for (var i = 1; i <= (paths || 2); i++) {
      ic.appendChild(el('span', 'path' + i));
    }
    lbl.appendChild(ic);
    sym.appendChild(lbl);
    return sym;
  }

  function create(callbacks) {
    callbacks = callbacks || {};
    var onSave = typeof callbacks.onSave === 'function' ? callbacks.onSave : function () {};
    var onBulk = typeof callbacks.onBulk === 'function' ? callbacks.onBulk : function () {};
    var onSnapshot = typeof callbacks.onSnapshot === 'function' ? callbacks.onSnapshot : function () {};
    var onReload = typeof callbacks.onReload === 'function' ? callbacks.onReload : function () {};
    var onSelectBrand = typeof callbacks.onSelectBrand === 'function' ? callbacks.onSelectBrand : function () {};

    var state = {
      model: {
        brands: [],
        brandId: null,
        rows: [],
        total: 0,
        counts: { included: 0, excluded: 0, needsReview: 0, stale: 0 },
        snapshot: null,
        canSnapshot: false
      },
      isBusy: false,
      errorMessage: null,
      selectedIds: new Set(),
      filterDecision: 'ALL',
      searchQuery: '',
      activeTabIndex: 0,
      pageSize: 10,
      currentPage: 1
    };

    var root = el('div', 'bt-feedback-review');
    root.id = 'bt-feedback-review-root';

    var container = el('div', 'bt-container');
    root.appendChild(container);

    // --- Header Section (Compact Metronic Tier-2 Bar) ---
    var header = el('header', 'bt-header');
    var headerMain = el('div', 'bt-header-main');
    var titleArea = el('div', 'bt-title-area');
    var headingRow = el('div', 'bt-heading-row');
    headingRow.appendChild(makeKiBadge('shield-tick', 2, 'primary', 'symbol-35px'));
    var headingCopy = el('div', 'bt-heading-copy');
    var heading = el('h2', 'bt-heading', 'Kiểm duyệt phản hồi thương hiệu');
    headingCopy.appendChild(heading);

    var introBanner = el('div', 'bt-intro-banner');
    introBanner.setAttribute('role', 'region');
    introBanner.setAttribute('aria-label', 'Nguyên tắc kiểm duyệt');
    var introBadge = el('span', 'bt-intro-badge', 'Evidence-First');
    var introText = el(
      'p',
      'bt-intro-text',
      'Gợi ý tự động chỉ mang tính sơ bộ và cần chuyên viên xác nhận. Văn bản gốc được giữ nguyên vẹn; ngữ cảnh được quản lý tách biệt.'
    );
    introBanner.appendChild(introBadge);
    introBanner.appendChild(introText);
    headingCopy.appendChild(introBanner);
    headingRow.appendChild(headingCopy);
    titleArea.appendChild(headingRow);
    headerMain.appendChild(titleArea);

    // Header Actions (Brand selector, Reload, Snapshot CTA)
    var headerActions = el('div', 'bt-header-actions');

    var brandGroup = el('div', 'bt-field-group bt-brand-group');
    var brandLabel = el('label', 'bt-field-label', 'Thương hiệu');
    brandLabel.htmlFor = 'bt-brand-select';
    var brandSelect = el('select', 'bt-select bt-brand-select');
    brandSelect.id = 'bt-brand-select';
    brandSelect.setAttribute('aria-label', 'Chọn thương hiệu để kiểm duyệt');
    brandSelect.disabled = true;
    brandGroup.appendChild(brandLabel);
    brandGroup.appendChild(brandSelect);
    headerActions.appendChild(brandGroup);

    brandSelect.addEventListener('change', function () {
      if (!state.isBusy && brandSelect.value) {
        onSelectBrand(brandSelect.value);
      }
    });

    var reloadBtn = el('button', 'bt-btn bt-btn-secondary bt-btn-reload bt-icon-action-btn');
    reloadBtn.type = 'button';
    reloadBtn.setAttribute('aria-label', 'Làm mới danh sách phản hồi');
    reloadBtn.title = 'Làm mới danh sách phản hồi';
    reloadBtn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 4v6h-6"></path><path d="M1 20v-6h6"></path><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>';
    reloadBtn.addEventListener('click', function () {
      if (!state.isBusy) {
        onReload();
      }
    });
    headerActions.appendChild(reloadBtn);

    var snapshotBtn = el('button', 'bt-btn bt-btn-primary bt-btn-snapshot', 'Chốt bằng chứng');
    snapshotBtn.type = 'button';
    snapshotBtn.setAttribute('aria-label', 'Chốt bằng chứng đã duyệt');
    snapshotBtn.disabled = true;
    snapshotBtn.addEventListener('click', function () {
      if (!state.isBusy && state.model.canSnapshot) {
        onSnapshot();
      }
    });
    headerActions.appendChild(snapshotBtn);
    headerMain.appendChild(headerActions);
    header.appendChild(headerMain);
    container.appendChild(header);

    // --- Snapshot Status Bar ---
    var snapshotBar = el('div', 'bt-snapshot-bar');
    snapshotBar.hidden = true;
    var snapshotIcon = el('span', 'bt-snapshot-icon', '●');
    snapshotIcon.setAttribute('aria-hidden', 'true');
    var snapshotDetails = el('div', 'bt-snapshot-details');
    var snapshotIdText = el('span', 'bt-snapshot-id', 'Mã snapshot: -');
    var snapshotExpiryText = el('span', 'bt-snapshot-expiry', 'Hết hạn: -');
    var snapshotNote = el(
      'span',
      'bt-snapshot-note',
      'Dữ liệu gốc được lưu giữ nguyên trạng; phiên bản phân tích được lưu trữ an toàn.'
    );
    snapshotDetails.appendChild(snapshotIdText);
    snapshotDetails.appendChild(snapshotExpiryText);
    snapshotDetails.appendChild(snapshotNote);
    snapshotBar.appendChild(snapshotIcon);
    snapshotBar.appendChild(snapshotDetails);
    container.appendChild(snapshotBar);

    // --- Busy & Error Statuses ---
    var statusContainer = el('div', 'bt-status-area');
    var busyBanner = el('div', 'bt-busy-banner', 'Đang xử lý dữ liệu...');
    busyBanner.setAttribute('role', 'status');
    busyBanner.setAttribute('aria-live', 'polite');
    busyBanner.hidden = true;
    statusContainer.appendChild(busyBanner);

    var errorBanner = el('div', 'bt-error-banner');
    errorBanner.setAttribute('role', 'alert');
    errorBanner.setAttribute('aria-live', 'assertive');
    errorBanner.hidden = true;
    var errorMsgSpan = el('span', 'bt-error-message');
    var errorRetryBtn = el('button', 'bt-btn bt-btn-secondary bt-btn-sm bt-error-retry', 'Thử lại');
    errorRetryBtn.type = 'button';
    errorRetryBtn.addEventListener('click', function () {
      onReload();
    });
    errorBanner.appendChild(errorMsgSpan);
    errorBanner.appendChild(errorRetryBtn);
    statusContainer.appendChild(errorBanner);
    container.appendChild(statusContainer);

    // --- Four Count Cards & Coverage ---
    var metricsSection = el('section', 'bt-metrics-section');
    metricsSection.setAttribute('aria-label', 'Chỉ số kiểm duyệt');

    var kpiGrid = el('div', 'bt-kpi-grid');

    function buildKpiCard(cls, label, icon, paths, tone) {
      var card = el('div', 'bt-kpi-card ' + cls);
      var txt = el('div', 'bt-kpi-copy');
      var lbl = el('span', 'bt-kpi-label', label);
      var val = el('span', 'bt-kpi-value', '0');
      txt.appendChild(lbl);
      txt.appendChild(val);
      card.appendChild(txt);
      card.appendChild(makeKiBadge(icon, paths, tone, 'symbol-30px'));
      kpiGrid.appendChild(card);
      return val;
    }

    var cardIncludedValue = buildKpiCard('bt-kpi-included', 'Bao gồm (Include)', 'check-circle', 2, 'success');
    var cardExcludedValue = buildKpiCard('bt-kpi-excluded', 'Loại trừ (Exclude)', 'cross-circle', 2, 'danger');
    var cardNeedsReviewValue = buildKpiCard('bt-kpi-review', 'Cần xem xét (NeedsReview)', 'time', 2, 'warning');
    var cardStaleValue = buildKpiCard('bt-kpi-stale', 'Lỗi thời (Stale)', 'information-2', 3, 'info');

    metricsSection.appendChild(kpiGrid);

    var coverageNote = el('div', 'bt-coverage-note', 'Độ phủ dữ liệu: Đã tải 0 / Tổng số 0 phản hồi');
    metricsSection.appendChild(coverageNote);
    container.appendChild(metricsSection);

    // --- Local Filter Toolbar & Accessible Tabs ---
    var toolbar = el('div', 'bt-toolbar');

    var tablist = el('div', 'bt-nav-tabs');
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', 'Lọc phản hồi theo trạng thái quyết định');

    var tabData = [
      { id: 'ALL', label: 'Tất cả' },
      { id: 'NeedsReview', label: 'Cần xem xét' },
      { id: 'Include', label: 'Bao gồm' },
      { id: 'Exclude', label: 'Loại trừ' }
    ];

    var tabButtons = [];
    tabData.forEach(function (tabItem, index) {
      var tab = el('button', 'bt-nav-tab', tabItem.label);
      tab.type = 'button';
      tab.id = 'bt-tab-' + tabItem.id.toLowerCase();
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
      tab.setAttribute('tabindex', index === 0 ? '0' : '-1');
      if (index === 0) {
        tab.classList.add('is-active');
      }
      tabButtons.push(tab);
      tablist.appendChild(tab);

      tab.addEventListener('click', function () {
        selectTab(index);
      });

      tab.addEventListener('keydown', function (e) {
        var newIndex = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          newIndex = (index + 1) % tabButtons.length;
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          newIndex = (index - 1 + tabButtons.length) % tabButtons.length;
        } else if (e.key === 'Home') {
          e.preventDefault();
          newIndex = 0;
        } else if (e.key === 'End') {
          e.preventDefault();
          newIndex = tabButtons.length - 1;
        }

        if (newIndex >= 0) {
          tabButtons[newIndex].focus();
          selectTab(newIndex);
        }
      });
    });
    toolbar.appendChild(tablist);

    function selectTab(index) {
      state.activeTabIndex = index;
      state.filterDecision = tabData[index].id;
      state.currentPage = 1;
      tabButtons.forEach(function (btn, i) {
        var isCurrent = i === index;
        btn.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
        btn.setAttribute('tabindex', isCurrent ? '0' : '-1');
        if (isCurrent) {
          btn.classList.add('is-active');
        } else {
          btn.classList.remove('is-active');
        }
      });
      renderRows();
    }

    var searchWrapper = el('div', 'bt-search-wrapper');
    var searchInput = el('input', 'bt-input bt-search-input');
    searchInput.type = 'search';
    searchInput.id = 'bt-search-filter';
    searchInput.placeholder = 'Tìm trong nội dung, tác giả, khía cạnh, nhãn...';
    searchInput.setAttribute('aria-label', 'Tìm kiếm trong các phản hồi đã tải');
    searchWrapper.appendChild(searchInput);
    toolbar.appendChild(searchWrapper);

    searchInput.addEventListener('input', function () {
      state.searchQuery = searchInput.value.trim().toLowerCase();
      state.currentPage = 1;
      renderRows();
    });

    container.appendChild(toolbar);

    // --- Bulk Action Bar ---
    var bulkBar = el('div', 'bt-bulk-bar');
    bulkBar.setAttribute('aria-label', 'Thao tác hàng loạt');

    var bulkStatus = el('span', 'bt-bulk-status', 'Đã chọn: 0 / 50 tối đa');
    bulkBar.appendChild(bulkStatus);

    var bulkControls = el('div', 'bt-bulk-controls');

    var selectAllBtn = el('button', 'bt-btn bt-btn-secondary bt-btn-sm', 'Chọn tất cả đã tải (tối đa 50)');
    selectAllBtn.type = 'button';
    bulkControls.appendChild(selectAllBtn);

    var clearSelectionBtn = el('button', 'bt-btn bt-btn-secondary bt-btn-sm', 'Bỏ chọn');
    clearSelectionBtn.type = 'button';
    bulkControls.appendChild(clearSelectionBtn);

    var bulkIncludeBtn = el('button', 'bt-btn bt-btn-secondary bt-btn-sm bt-bulk-btn', 'Bao gồm');
    bulkIncludeBtn.type = 'button';
    bulkIncludeBtn.disabled = true;
    bulkControls.appendChild(bulkIncludeBtn);

    var bulkExcludeBtn = el('button', 'bt-btn bt-btn-secondary bt-btn-sm bt-bulk-btn', 'Loại trừ');
    bulkExcludeBtn.type = 'button';
    bulkExcludeBtn.disabled = true;
    bulkControls.appendChild(bulkExcludeBtn);

    var bulkReviewBtn = el('button', 'bt-btn bt-btn-secondary bt-btn-sm bt-bulk-btn', 'Cần xem xét');
    bulkReviewBtn.type = 'button';
    bulkReviewBtn.disabled = true;
    bulkControls.appendChild(bulkReviewBtn);

    var intakeBtn = el('button', 'bt-btn bt-btn-secondary bt-btn-sm', 'Chuyển thành vấn đề');
    intakeBtn.type = 'button';
    intakeBtn.hidden = typeof callbacks.onCreateCase !== 'function';
    intakeBtn.disabled = true;
    intakeBtn.title = 'Chọn tối đa 20 phản hồi đã lưu nhãn Bao gồm và Phù hợp; lưu thay đổi trước khi chuyển.';
    bulkControls.appendChild(intakeBtn);
    intakeBtn.addEventListener('click', function () {
      if (!intakeBtn.disabled) callbacks.onCreateCase(Array.from(state.selectedIds));
    });

    bulkBar.appendChild(bulkControls);
    container.appendChild(bulkBar);

    selectAllBtn.addEventListener('click', function () {
      if (state.isBusy) return;
      var visibleRows = getFilteredRows();
      var limit = Math.min(50, visibleRows.length);
      state.selectedIds.clear();
      for (var i = 0; i < limit; i++) {
        state.selectedIds.add(visibleRows[i].id);
      }
      updateBulkBar();
      syncRowCheckboxes();
    });

    clearSelectionBtn.addEventListener('click', function () {
      state.selectedIds.clear();
      updateBulkBar();
      syncRowCheckboxes();
    });

    function executeBulk(decision) {
      if (state.isBusy || state.selectedIds.size === 0) return;
      var idsArray = Array.from(state.selectedIds);
      onBulk(idsArray, { decision: decision });
    }

    bulkIncludeBtn.addEventListener('click', function () { executeBulk('Include'); });
    bulkExcludeBtn.addEventListener('click', function () { executeBulk('Exclude'); });
    bulkReviewBtn.addEventListener('click', function () { executeBulk('NeedsReview'); });

    function updateBulkBar() {
      var count = state.selectedIds.size;
      bulkStatus.textContent = 'Đã chọn: ' + count + ' / 50 tối đa';
      var hasSelection = count > 0 && !state.isBusy;
      bulkIncludeBtn.disabled = !hasSelection;
      bulkExcludeBtn.disabled = !hasSelection;
      bulkReviewBtn.disabled = !hasSelection;
      intakeBtn.disabled = !hasSelection || count > 20 || Array.from(state.selectedIds).some(function (id) {
        var row = (state.model.rows || []).find(function (item) { return item.id === id; });
        return !row || row.stale || row.decision !== 'Include' || row.relevance !== 'Relevant' || !row.revision || rowViewMap?.get(id)?.card.dataset.intakeDirty === 'true';
      });
    }

    // Filter note + inline pager bar
    var filterBarRow = el('div', 'bt-filter-pager-row');
    var filterNote = el('div', 'bt-filter-note', 'Hiển thị 0 / 0 phản hồi đã tải');
    var pagerWrap = el('div', 'bt-review-pager');
    pagerWrap.hidden = true;
    var pagerPrev = el('button', 'bt-btn bt-btn-secondary bt-btn-sm', '← Trước');
    pagerPrev.type = 'button';
    pagerPrev.setAttribute('aria-label', 'Trang sàng lọc trước');
    var pagerInfo = el('span', 'bt-review-pager-info', 'Trang 1 / 1');
    var pagerNext = el('button', 'bt-btn bt-btn-secondary bt-btn-sm', 'Sau →');
    pagerNext.type = 'button';
    pagerNext.setAttribute('aria-label', 'Trang sàng lọc sau');
    pagerPrev.addEventListener('click', function () {
      if (state.currentPage > 1) { state.currentPage--; renderRows(); }
    });
    pagerNext.addEventListener('click', function () {
      var totalPages = Math.max(1, Math.ceil(getFilteredRows().length / state.pageSize));
      if (state.currentPage < totalPages) { state.currentPage++; renderRows(); }
    });
    pagerWrap.appendChild(pagerPrev);
    pagerWrap.appendChild(pagerInfo);
    pagerWrap.appendChild(pagerNext);
    filterBarRow.appendChild(filterNote);
    filterBarRow.appendChild(pagerWrap);
    container.appendChild(filterBarRow);

    // --- Rows Container ---
    var rowsFeed = el('div', 'bt-rows-feed');
    rowsFeed.setAttribute('role', 'feed');
    rowsFeed.setAttribute('aria-label', 'Danh sách phản hồi cần kiểm duyệt');

    var emptyState = el('div', 'bt-empty-state');
    emptyState.hidden = true;
    var emptyIcon = el('div', 'bt-empty-icon', '∅');
    emptyIcon.setAttribute('aria-hidden', 'true');
    var emptyMsg = el('p', 'bt-empty-text', 'Không có phản hồi nào phù hợp với điều kiện hiển thị.');
    var emptyReloadBtn = el('button', 'bt-btn bt-btn-secondary bt-btn-sm', 'Tải lại danh sách');
    emptyReloadBtn.type = 'button';
    emptyReloadBtn.addEventListener('click', function () { onReload(); });
    emptyState.appendChild(emptyIcon);
    emptyState.appendChild(emptyMsg);
    emptyState.appendChild(emptyReloadBtn);
    rowsFeed.appendChild(emptyState);

    container.appendChild(rowsFeed);

    var rowViewMap = new Map();

    function getFilteredRows() {
      var list = state.model.rows || [];
      return list.filter(function (row) {
        if (state.filterDecision !== 'ALL') {
          var rowDecision = row.decision || 'NeedsReview';
          if (rowDecision !== state.filterDecision) {
            return false;
          }
        }
        if (state.searchQuery) {
          var q = state.searchQuery;
          var inAuthor = (row.author || '').toLowerCase().indexOf(q) !== -1;
          var inText = (row.text || '').toLowerCase().indexOf(q) !== -1;
          var inAspect = (row.aspect || '').toLowerCase().indexOf(q) !== -1;
          var inNote = (row.note || '').toLowerCase().indexOf(q) !== -1;
          var tagString = Array.isArray(row.tags) ? row.tags.join(' ') : String(row.tags || '');
          var inTags = tagString.toLowerCase().indexOf(q) !== -1;
          if (!inAuthor && !inText && !inAspect && !inNote && !inTags) {
            return false;
          }
        }
        return true;
      });
    }

    function syncRowCheckboxes() {
      rowViewMap.forEach(function (view) {
        view.checkbox.checked = state.selectedIds.has(view.row.id);
      });
    }

    function renderRows() {
      var filtered = getFilteredRows();
      var loadedCount = (state.model.rows || []).length;
      var totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
      if (state.currentPage > totalPages) state.currentPage = totalPages;
      if (state.currentPage < 1) state.currentPage = 1;
      var sliceStart = (state.currentPage - 1) * state.pageSize;
      var sliceEnd = Math.min(filtered.length, sliceStart + state.pageSize);
      var visibleSlice = filtered.slice(sliceStart, sliceEnd);

      pagerWrap.hidden = totalPages <= 1;
      pagerPrev.disabled = state.currentPage <= 1;
      pagerNext.disabled = state.currentPage >= totalPages;
      pagerInfo.textContent = 'Trang ' + state.currentPage + ' / ' + totalPages;

      filterNote.textContent = filtered.length
        ? 'Hiển thị ' + (sliceStart + 1) + '–' + sliceEnd + ' / ' + filtered.length + ' phản hồi khớp (tổng đã tải ' + loadedCount + ')'
        : 'Hiển thị 0 / ' + loadedCount + ' phản hồi đã tải (theo dữ liệu cục bộ)';

      if (filtered.length === 0) {
        emptyState.hidden = false;
        if (loadedCount === 0) {
          emptyMsg.textContent = 'Chưa có phản hồi nào được tải cho thương hiệu này.';
        } else {
          emptyMsg.textContent = 'Không có phản hồi nào phù hợp với bộ lọc hiện tại.';
        }
      } else {
        emptyState.hidden = true;
      }

      var activeIds = new Set();

      visibleSlice.forEach(function (row) {
        activeIds.add(row.id);
        var existingView = rowViewMap.get(row.id);
        if (existingView) {
          existingView.update(row);
          existingView.card.hidden = false;
        } else {
          var newView = createRowView(row);
          rowViewMap.set(row.id, newView);
          rowsFeed.appendChild(newView.card);
        }
      });

      rowViewMap.forEach(function (view, id) {
        if (!activeIds.has(id)) {
          view.card.hidden = true;
        }
      });
    }

    function createRowView(initialRow) {
      var row = initialRow;
      var card = el('article', 'bt-row-card bt-row-grid-2col');
      card.id = 'bt-row-' + row.id;
      card.setAttribute('data-id', row.id);

      // Left Column: Checkbox + Author/Meta + Original Comment Text
      var leftCol = el('div', 'bt-row-left-col');
      var cardHeader = el('div', 'bt-row-header');

      var selectLabel = el('label', 'bt-checkbox-label');
      var checkbox = el('input', 'bt-checkbox');
      checkbox.type = 'checkbox';
      checkbox.checked = state.selectedIds.has(row.id);
      checkbox.setAttribute('aria-label', 'Chọn phản hồi mã ' + row.id + ' của ' + (row.author || 'người dùng'));
      selectLabel.appendChild(checkbox);
      cardHeader.appendChild(selectLabel);

      var metaColumn = el('div', 'bt-row-meta-col');
      var authorRow = el('div', 'bt-row-author-row');
      var authorName = el('strong', 'bt-row-author', row.author || 'Người dùng ẩn danh');
      authorRow.appendChild(authorName);

      var originBadge = el('span', 'bt-badge bt-badge-origin');
      if (row.origin === 'human') {
        originBadge.textContent = 'Thủ công (Human)';
        originBadge.classList.add('is-human');
      } else if (row.origin === 'rule') {
        originBadge.textContent = 'Quy tắc (Rule)';
        originBadge.classList.add('is-rule');
      } else {
        originBadge.textContent = 'Nguồn thu thập (Source)';
        originBadge.classList.add('is-source');
      }
      authorRow.appendChild(originBadge);

      if (row.contextOnly) {
        var contextBadge = el('span', 'bt-badge bt-badge-context', 'Chỉ ngữ cảnh');
        authorRow.appendChild(contextBadge);
      }

      var staleBadge = el('span', 'bt-badge bt-badge-stale', 'Lỗi thời / Cũ');
      staleBadge.hidden = !row.stale;
      authorRow.appendChild(staleBadge);

      var clauseMixedBadge = el('span', 'bt-badge bt-badge-clause-mixed', 'Khen chê đan xen · Đối lập');
      clauseMixedBadge.hidden = !row.suggestedClauseMixed;
      authorRow.appendChild(clauseMixedBadge);

      metaColumn.appendChild(authorRow);

      var revText = el('div', 'bt-row-revisions', 'Bản đánh giá: ' + (row.revision || 'Chưa lưu'));
      metaColumn.appendChild(revText);
      cardHeader.appendChild(metaColumn);
      leftCol.appendChild(cardHeader);

      var textContainer = el('div', 'bt-row-text-container');
      var textDetails = el('details', 'bt-comment-details');
      var textSummary = el('summary', 'bt-comment-summary');

      var fullCommentText = row.text || '';
      var isLong = fullCommentText.length > 140;
      var summarySnippet = isLong ? fullCommentText.slice(0, 140) + '…' : fullCommentText;
      var summaryTextSpan = el('span', 'bt-summary-snippet', summarySnippet || '(Nội dung phản hồi trống)');
      textSummary.appendChild(summaryTextSpan);

      if (isLong) {
        var expandHint = el('span', 'bt-expand-hint', ' [Xem toàn bộ nội dung]');
        textSummary.appendChild(expandHint);
      }
      textDetails.appendChild(textSummary);

      var fullTextWrapper = el('div', 'bt-comment-full-text');
      var fullTextParagraph = el('p', 'bt-full-text-paragraph', fullCommentText || '(Nội dung phản hồi trống)');
      fullTextWrapper.appendChild(fullTextParagraph);
      textDetails.appendChild(fullTextWrapper);
      textContainer.appendChild(textDetails);
      leftCol.appendChild(textContainer);

      // Local ONNX Sentiment Suggestion Bar (never auto-overwrites row.sentiment when origin === "source")
      var validSuggestedSentiments = ['Positive', 'Negative', 'Neutral', 'Mixed'];
      var sentLabelMap = { Negative: 'Tiêu cực', Positive: 'Tích cực', Mixed: 'Khen chê đan xen', Neutral: 'Trung tính' };
      var suggestBar = el('div', 'bt-ai-suggestion-bar');
      suggestBar.setAttribute('role', 'region');
      suggestBar.setAttribute('aria-label', 'Gợi ý cảm xúc ONNX cục bộ');
      var suggestInfo = el('div', 'bt-ai-suggestion-info');
      var suggestIcon = el('span', 'bt-ai-suggest-icon');
      suggestIcon.setAttribute('aria-hidden', 'true');
      var suggestKi = el('i', 'ki-duotone ki-shield-search fs-5');
      suggestKi.appendChild(el('span', 'path1'));
      suggestKi.appendChild(el('span', 'path2'));
      suggestIcon.appendChild(suggestKi);
      var suggestLabel = el('span', 'bt-ai-suggest-label', 'Gợi ý ONNX cục bộ (0 token):');
      var suggestChips = el('div', 'bt-ai-suggest-chips');
      suggestInfo.appendChild(suggestIcon);
      suggestInfo.appendChild(suggestLabel);
      suggestInfo.appendChild(suggestChips);

      var applySuggestBtn = el('button', 'bt-btn bt-btn-soft-primary bt-btn-sm bt-btn-apply-suggestion', 'Áp dụng gợi ý');
      applySuggestBtn.type = 'button';
      applySuggestBtn.setAttribute('aria-label', 'Áp dụng gợi ý sắc thái ONNX cho phản hồi mã ' + row.id);
      suggestBar.appendChild(suggestInfo);
      suggestBar.appendChild(applySuggestBtn);
      leftCol.appendChild(suggestBar);

      function renderSuggestionBar(r) {
        var hasSuggestion = Boolean(r.suggestedSentiment && r.suggestedSentiment !== 'Unknown');
        clauseMixedBadge.hidden = !r.suggestedClauseMixed;
        if (r.suggestedClauseMixed) {
          card.classList.add('is-clause-mixed');
        } else {
          card.classList.remove('is-clause-mixed');
        }
        if (!hasSuggestion) {
          suggestBar.hidden = true;
          return;
        }
        suggestBar.hidden = false;
        suggestLabel.textContent = r.origin === 'human' ? 'Tham chiếu ONNX cục bộ:' : 'Gợi ý ONNX cục bộ (0 token):';
        while (suggestChips.firstChild) suggestChips.removeChild(suggestChips.firstChild);

        var sentTone = r.suggestedSentiment === 'Negative' ? 'is-negative'
          : r.suggestedSentiment === 'Positive' ? 'is-positive'
          : r.suggestedSentiment === 'Mixed' ? 'is-mixed'
          : 'is-neutral';
        suggestChips.appendChild(el('span', 'bt-badge bt-badge-suggest ' + sentTone, sentLabelMap[r.suggestedSentiment] || r.suggestedSentiment));

        if (r.suggestedBinaryPolarity) {
          var isNegPol = r.suggestedBinaryPolarity === 'Negative';
          suggestChips.appendChild(el('span', 'bt-badge bt-badge-suggest ' + (isNegPol ? 'is-negative' : 'is-positive'), '2 cực tính: ' + (isNegPol ? 'Tiêu cực' : 'Tích cực')));
        }
        if (typeof r.suggestedConfidence === 'number') {
          suggestChips.appendChild(el('span', 'bt-badge bt-badge-confidence bt-tnum', Math.round(r.suggestedConfidence * 100) + '%'));
        }
        if (r.suggestedClauseMixed) {
          suggestChips.appendChild(el('span', 'bt-badge bt-badge-clause-mixed', 'Tách mệnh đề đối lập'));
        }
        if (r.suggestedNeedsReview && r.origin !== 'human') {
          suggestChips.appendChild(el('span', 'bt-badge bt-badge-context', 'Ưu tiên kiểm duyệt'));
        }

        var canApply = r.origin !== 'human' && validSuggestedSentiments.indexOf(r.suggestedSentiment) !== -1;
        applySuggestBtn.hidden = !canApply;
        applySuggestBtn.disabled = !canApply || Boolean(r.stale) || state.isBusy;
      }

      renderSuggestionBar(row);

      var staleNotice = el(
        'div',
        'bt-row-stale-notice',
        'Bản ghi này đã có phiên bản mới hơn trên hệ sinh thái dữ liệu. Nút Lưu bị khóa nhằm ngăn ngừa việc ghi đè sai lệch dữ liệu. Vui lòng làm mới để đồng bộ phiên bản mới nhất.'
      );
      staleNotice.setAttribute('role', 'alert');
      staleNotice.hidden = !row.stale;
      leftCol.appendChild(staleNotice);

      // Right Column: Compact Inline Edit Form
      var formGrid = el('div', 'bt-row-form');

      var fieldDecision = el('div', 'bt-form-field');
      var labelDecision = el('label', 'bt-field-label', 'Quyết định');
      labelDecision.htmlFor = 'bt-row-dec-' + row.id;
      var selectDecision = el('select', 'bt-select');
      selectDecision.id = 'bt-row-dec-' + row.id;
      selectDecision.setAttribute('aria-label', 'Quyết định kiểm duyệt cho hàng ' + row.id);
      [
        { id: 'NeedsReview', label: 'Cần xem xét' },
        { id: 'Include', label: 'Bao gồm' },
        { id: 'Exclude', label: 'Loại trừ' }
      ].forEach(function (opt) {
        var o = el('option', '', opt.label);
        o.value = opt.id;
        if ((row.decision || 'NeedsReview') === opt.id) o.selected = true;
        selectDecision.appendChild(o);
      });
      fieldDecision.appendChild(labelDecision);
      fieldDecision.appendChild(selectDecision);
      formGrid.appendChild(fieldDecision);

      var fieldRelevance = el('div', 'bt-form-field');
      var labelRelevance = el('label', 'bt-field-label', 'Độ liên quan');
      labelRelevance.htmlFor = 'bt-row-rel-' + row.id;
      var selectRelevance = el('select', 'bt-select');
      selectRelevance.id = 'bt-row-rel-' + row.id;
      selectRelevance.setAttribute('aria-label', 'Độ liên quan cho hàng ' + row.id);
      [
        { id: 'Uncertain', label: 'Chưa rõ (Uncertain)' },
        { id: 'Relevant', label: 'Liên quan (Relevant)' },
        { id: 'Irrelevant', label: 'Không liên quan (Irrelevant)' }
      ].forEach(function (opt) {
        var o = el('option', '', opt.label);
        o.value = opt.id;
        if ((row.relevance || 'Uncertain') === opt.id) o.selected = true;
        selectRelevance.appendChild(o);
      });
      fieldRelevance.appendChild(labelRelevance);
      fieldRelevance.appendChild(selectRelevance);
      formGrid.appendChild(fieldRelevance);

      var fieldSentiment = el('div', 'bt-form-field');
      var labelSentiment = el('label', 'bt-field-label', 'Sắc thái cảm xúc');
      labelSentiment.htmlFor = 'bt-row-sent-' + row.id;
      var selectSentiment = el('select', 'bt-select');
      selectSentiment.id = 'bt-row-sent-' + row.id;
      selectSentiment.setAttribute('aria-label', 'Sắc thái cảm xúc cho hàng ' + row.id);
      [
        { id: 'Unknown', label: 'Chưa xác định' },
        { id: 'Positive', label: 'Tích cực' },
        { id: 'Negative', label: 'Tiêu cực' },
        { id: 'Neutral', label: 'Trung tính' },
        { id: 'Mixed', label: 'Hỗn hợp' }
      ].forEach(function (opt) {
        var o = el('option', '', opt.label);
        o.value = opt.id;
        if ((row.sentiment || 'Unknown') === opt.id) o.selected = true;
        selectSentiment.appendChild(o);
      });
      fieldSentiment.appendChild(labelSentiment);
      fieldSentiment.appendChild(selectSentiment);
      formGrid.appendChild(fieldSentiment);

      var fieldIntent = el('div', 'bt-form-field');
      var labelIntent = el('label', 'bt-field-label', 'Ý định');
      labelIntent.htmlFor = 'bt-row-int-' + row.id;
      var selectIntent = el('select', 'bt-select');
      selectIntent.id = 'bt-row-int-' + row.id;
      selectIntent.setAttribute('aria-label', 'Ý định cho hàng ' + row.id);
      [
        { id: 'Unknown', label: 'Chưa xác định' },
        { id: 'Praise', label: 'Khen ngợi (Praise)' },
        { id: 'Complaint', label: 'Khiếu nại / Phàn nàn (Complaint)' },
        { id: 'Question', label: 'Thắc mắc / Câu hỏi (Question)' },
        { id: 'Suggestion', label: 'Đề xuất / Góp ý (Suggestion)' },
        { id: 'Warning', label: 'Cảnh báo (Warning)' }
      ].forEach(function (opt) {
        var o = el('option', '', opt.label);
        o.value = opt.id;
        if ((row.intent || 'Unknown') === opt.id) o.selected = true;
        selectIntent.appendChild(o);
      });
      fieldIntent.appendChild(labelIntent);
      fieldIntent.appendChild(selectIntent);
      formGrid.appendChild(fieldIntent);

      var fieldAspect = el('div', 'bt-form-field');
      var aspectHeader = el('div', 'bt-field-header');
      var labelAspect = el('label', 'bt-field-label', 'Khía cạnh');
      labelAspect.htmlFor = 'bt-row-asp-' + row.id;
      var counterAspect = el('span', 'bt-char-counter', (row.aspect ? row.aspect.length : 0) + '/120');
      aspectHeader.appendChild(labelAspect);
      aspectHeader.appendChild(counterAspect);
      var inputAspect = el('input', 'bt-input');
      inputAspect.type = 'text';
      inputAspect.id = 'bt-row-asp-' + row.id;
      inputAspect.maxLength = 120;
      inputAspect.value = row.aspect || '';
      inputAspect.placeholder = 'vd: Chất lượng, Giá bán...';
      inputAspect.setAttribute('aria-label', 'Khía cạnh thảo luận tối đa 120 ký tự');
      fieldAspect.appendChild(aspectHeader);
      fieldAspect.appendChild(inputAspect);
      formGrid.appendChild(fieldAspect);

      var fieldTags = el('div', 'bt-form-field');
      var tagsHeader = el('div', 'bt-field-header');
      var labelTags = el('label', 'bt-field-label', 'Thẻ gắn (Tags)');
      labelTags.htmlFor = 'bt-row-tag-' + row.id;
      var hintTags = el('span', 'bt-field-hint', '≤ 8 thẻ');
      tagsHeader.appendChild(labelTags);
      tagsHeader.appendChild(hintTags);
      var inputTags = el('input', 'bt-input');
      inputTags.type = 'text';
      inputTags.id = 'bt-row-tag-' + row.id;
      inputTags.value = Array.isArray(row.tags) ? row.tags.join(', ') : (row.tags || '');
      inputTags.placeholder = 'tag1, tag2...';
      inputTags.setAttribute('aria-label', 'Danh sách thẻ phân loại cách nhau bởi dấu phẩy');
      fieldTags.appendChild(tagsHeader);
      fieldTags.appendChild(inputTags);
      formGrid.appendChild(fieldTags);

      var fieldNote = el('div', 'bt-form-field bt-form-field-note');
      var noteHeader = el('div', 'bt-field-header');
      var labelNote = el('label', 'bt-field-label', 'Ghi chú kiểm duyệt');
      labelNote.htmlFor = 'bt-row-note-' + row.id;
      var counterNote = el('span', 'bt-char-counter', (row.note ? row.note.length : 0) + '/500');
      noteHeader.appendChild(labelNote);
      noteHeader.appendChild(counterNote);
      var textareaNote = el('textarea', 'bt-textarea');
      textareaNote.id = 'bt-row-note-' + row.id;
      textareaNote.maxLength = 500;
      textareaNote.rows = 1;
      textareaNote.value = row.note || '';
      textareaNote.placeholder = 'Căn cứ hoặc lý do điều chỉnh nhãn...';
      textareaNote.setAttribute('aria-label', 'Ghi chú kiểm duyệt tối đa 500 ký tự');
      fieldNote.appendChild(noteHeader);
      fieldNote.appendChild(textareaNote);
      formGrid.appendChild(fieldNote);

      var fieldActions = el('div', 'bt-form-field bt-row-action-area');
      var dirtyNotice = el('span', 'bt-row-dirty-note', '');
      dirtyNotice.setAttribute('role', 'status');
      dirtyNotice.hidden = true;
      var saveBtn = el('button', 'bt-btn bt-btn-primary bt-btn-save', 'Lưu thay đổi');
      saveBtn.type = 'button';
      saveBtn.setAttribute('aria-label', 'Lưu thay đổi cho phản hồi mã ' + row.id);
      saveBtn.disabled = Boolean(row.stale) || state.isBusy;
      fieldActions.appendChild(dirtyNotice);
      fieldActions.appendChild(saveBtn);
      formGrid.appendChild(fieldActions);

      card.appendChild(leftCol);
      card.appendChild(formGrid);

      function markRowDirty(reasonText) {
        card.dataset.intakeDirty = 'true';
        card.classList.add('is-dirty');
        if (reasonText) {
          dirtyNotice.textContent = reasonText;
          dirtyNotice.hidden = false;
        }
        updateBulkBar();
      }
      formGrid.addEventListener('input', function () { markRowDirty('Có thay đổi chưa lưu — bấm "Lưu thay đổi" để xác nhận.'); });
      formGrid.addEventListener('change', function () { markRowDirty('Có thay đổi chưa lưu — bấm "Lưu thay đổi" để xác nhận.'); });

      applySuggestBtn.addEventListener('click', function () {
        if (row.stale || state.isBusy || !row.suggestedSentiment || validSuggestedSentiments.indexOf(row.suggestedSentiment) === -1) {
          return;
        }
        selectSentiment.value = row.suggestedSentiment;
        markRowDirty('Đã điền gợi ý ONNX vào Sắc thái — bấm "Lưu thay đổi" để xác nhận.');
        selectSentiment.focus();
      });

      inputAspect.addEventListener('input', function () {
        counterAspect.textContent = inputAspect.value.length + '/120';
      });
      textareaNote.addEventListener('input', function () {
        counterNote.textContent = textareaNote.value.length + '/500';
      });

      checkbox.addEventListener('change', function () {
        if (checkbox.checked) {
          if (state.selectedIds.size >= 50) {
            checkbox.checked = false;
            alert('Chỉ được chọn tối đa 50 phản hồi cùng lúc.');
            return;
          }
          state.selectedIds.add(row.id);
        } else {
          state.selectedIds.delete(row.id);
        }
        updateBulkBar();
      });

      saveBtn.addEventListener('click', function () {
        if (row.stale || state.isBusy) return;
        var rawTags = inputTags.value;
        var parsedTags = rawTags
          .split(',')
          .map(function (t) { return t.trim(); })
          .filter(function (t) { return t.length > 0; })
          .slice(0, 8)
          .map(function (t) { return t.slice(0, 40); });

        var payload = {
          revision: row.revision,
          sourceRevision: row.sourceRevision,
          decision: selectDecision.value,
          relevance: selectRelevance.value,
          sentiment: selectSentiment.value,
          intent: selectIntent.value,
          aspect: inputAspect.value.slice(0, 120),
          tags: parsedTags,
          note: textareaNote.value.slice(0, 500)
        };

        onSave(row.id, payload);
      });

      return {
        card: card,
        row: row,
        checkbox: checkbox,
        saveBtn: saveBtn,
        applySuggestBtn: applySuggestBtn,
        update: function (newRow) {
          var versionChanged = newRow.revision !== row.revision || newRow.sourceRevision !== row.sourceRevision;
          if (versionChanged) {
            delete card.dataset.intakeDirty;
            card.classList.remove('is-dirty');
            dirtyNotice.hidden = true;
            dirtyNotice.textContent = '';
          }
          row = newRow;
          checkbox.checked = state.selectedIds.has(row.id);
          originBadge.className = 'bt-badge bt-badge-origin';
          if (row.origin === 'human') {
            originBadge.textContent = 'Thủ công (Human)';
            originBadge.classList.add('is-human');
          } else if (row.origin === 'rule') {
            originBadge.textContent = 'Quy tắc (Rule)';
            originBadge.classList.add('is-rule');
          } else {
            originBadge.textContent = 'Nguồn thu thập (Source)';
            originBadge.classList.add('is-source');
          }
          if (versionChanged) {
            selectDecision.value = row.decision || 'NeedsReview';
            selectRelevance.value = row.relevance || 'Uncertain';
            selectSentiment.value = row.sentiment || 'Unknown';
            selectIntent.value = row.intent || 'Unknown';
            inputAspect.value = row.aspect || '';
            counterAspect.textContent = inputAspect.value.length + '/120';
            inputTags.value = Array.isArray(row.tags) ? row.tags.join(', ') : (row.tags || '');
            textareaNote.value = row.note || '';
            counterNote.textContent = textareaNote.value.length + '/500';
          }
          staleBadge.hidden = !row.stale;
          staleNotice.hidden = !row.stale;
          saveBtn.disabled = Boolean(row.stale) || state.isBusy;
          revText.textContent = 'Bản đánh giá: ' + (row.revision || 'Chưa lưu');
          renderSuggestionBar(row);
        }
      };
    }

    function update(newModel) {
      if (!newModel) return;
      state.model = newModel;

      var validIdSet = new Set((state.model.rows || []).map(function (r) { return r.id; }));
      var prunedSelection = new Set();
      state.selectedIds.forEach(function (id) {
        if (validIdSet.has(id)) prunedSelection.add(id);
      });
      state.selectedIds = prunedSelection;

      var brands = state.model.brands || [];
      while (brandSelect.firstChild) brandSelect.removeChild(brandSelect.firstChild);
      if (brands.length === 0) {
        var emptyOpt = el('option', '', 'Chưa có thương hiệu');
        emptyOpt.value = '';
        brandSelect.appendChild(emptyOpt);
        brandSelect.disabled = true;
      } else {
        brands.forEach(function (b) {
          var opt = el('option', '', b.name);
          opt.value = b.id;
          if (b.id === state.model.brandId) opt.selected = true;
          brandSelect.appendChild(opt);
        });
        brandSelect.disabled = state.isBusy;
      }

      var counts: Record<string, any> = state.model.counts || {};
      cardIncludedValue.textContent = String(counts.included || 0);
      cardExcludedValue.textContent = String(counts.excluded || 0);
      cardNeedsReviewValue.textContent = String(counts.needsReview || 0);
      cardStaleValue.textContent = String(counts.stale || 0);

      var loadedCount = (state.model.rows || []).length;
      var totalCount = typeof state.model.total === 'number' ? state.model.total : loadedCount;
      coverageNote.textContent = 'Độ phủ dữ liệu: Đã tải ' + loadedCount + ' / Tổng số ' + totalCount + ' phản hồi';

      snapshotBtn.disabled = !state.model.canSnapshot || state.isBusy;
      if (state.model.snapshot) {
        snapshotBar.hidden = false;
        snapshotIdText.textContent = 'Đã chốt phạm vi bằng chứng';
        var expiry = state.model.snapshot.expiresUtc;
        var formattedExpiry = expiry;
        try {
          var d = new Date(expiry);
          if (!isNaN(d.getTime())) formattedExpiry = d.toLocaleString('vi-VN');
        } catch (e) {}
        snapshotExpiryText.textContent = 'Hết hạn: ' + formattedExpiry;
      } else {
        snapshotBar.hidden = true;
      }

      updateBulkBar();
      renderRows();
    }

    function setBusy(bool) {
      state.isBusy = Boolean(bool);
      busyBanner.hidden = !state.isBusy;
      reloadBtn.disabled = state.isBusy;
      snapshotBtn.disabled = !state.model.canSnapshot || state.isBusy;
      if (brandSelect.options.length > 0 && brandSelect.options[0].value !== '') {
        brandSelect.disabled = state.isBusy;
      }
      updateBulkBar();
      rowViewMap.forEach(function (view) {
        view.saveBtn.disabled = Boolean(view.row.stale) || state.isBusy;
        if (view.applySuggestBtn) {
          view.applySuggestBtn.disabled = view.applySuggestBtn.hidden || Boolean(view.row.stale) || state.isBusy;
        }
      });
    }

    function setError(message) {
      state.errorMessage = message;
      if (message) {
        errorBanner.hidden = false;
        errorMsgSpan.textContent = String(message);
      } else {
        errorBanner.hidden = true;
        errorMsgSpan.textContent = '';
      }
    }

    function dispose() {
      rowViewMap.clear();
      state.selectedIds.clear();
      if (root.parentNode) root.parentNode.removeChild(root);
    }

    return {
      element: root,
      update: update,
      setBusy: setBusy,
      setError: setError,
      dispose: dispose
    };
  }

  var FeedbackReviewView = { create: create };
  if (typeof window !== 'undefined') window.FeedbackReviewView = FeedbackReviewView;
})();
