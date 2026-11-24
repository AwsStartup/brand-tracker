/**
 * BrandTracker UI — Collection Workspace & Result Views
 * Twenty CRM inspired compact utility presentation
 * Strictly Vanilla DOM/JS — No frameworks, dependencies, network, or storage
 */
(function(window) {
  'use strict';

  // Allowlisted social domains for validated secure links
  var ALLOWED_DOMAINS = [
    'youtube.com',
    'youtu.be',
    'facebook.com',
    'threads.com',
    'threads.net',
    'tiktok.com',
    'reddit.com'
  ];

  function isAllowedSocialUrl(urlStr) {
    if (!urlStr || typeof urlStr !== 'string') return false;
    var trimmed = urlStr.trim();
    if (!trimmed.toLowerCase().startsWith('https://')) return false;
    try {
      var parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') return false;
      if (parsed.username || parsed.password) return false;
      if (parsed.port !== '') return false;
      var hostname = parsed.hostname.toLowerCase();
      for (var i = 0; i < ALLOWED_DOMAINS.length; i++) {
        var domain = ALLOWED_DOMAINS[i];
        if (hostname === domain || hostname.endsWith('.' + domain)) {
          return true;
        }
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  function createSafeLinkOrText(url, labelText) {
    var text = (labelText !== undefined && labelText !== null && labelText !== '') ? String(labelText) : (url || '');
    if (isAllowedSocialUrl(url)) {
      var a = document.createElement('a');
      a.className = 'bt-safe-link';
      a.href = url.trim();
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = text;
      return a;
    }
    var span = document.createElement('span');
    span.className = 'bt-plain-text-link';
    span.textContent = text;
    return span;
  }

  function isRunningState(state) {
    if (!state) return false;
    var s = String(state).toLowerCase().trim();
    return s === 'running' || s === 'queued' || s === 'dang_chay' || s === 'dang_cho' || s === 'đang chạy' || s === 'đang chờ' || s === 'cho';
  }

  function matchesSearch(text, query) {
    if (!query) return true;
    if (!text) return false;
    return String(text).toLocaleLowerCase('vi-VN').indexOf(query.toLocaleLowerCase('vi-VN')) !== -1;
  }

  // =========================================================================
  // C01, C02: WorkspaceView
  // =========================================================================
  var CollectionWorkspaceView = {
    create: function() {
      var root = document.createElement('div');
      root.className = 'bt-collection-workspace';

      var header = document.createElement('header');
      header.className = 'bt-workspace-header';

      var title = document.createElement('h2');
      title.className = 'bt-workspace-title';
      title.textContent = 'Tìm kiếm theo thương hiệu';

      var subtext = document.createElement('p');
      subtext.className = 'bt-workspace-subtext';
      subtext.textContent = 'Theo dõi bài viết và phản hồi từ các nền tảng đã chọn';

      header.appendChild(title);
      header.appendChild(subtext);
      root.appendChild(header);

      var actionsSlotEl = document.createElement('div');
      actionsSlotEl.className = 'bt-collection-actions';
      root.appendChild(actionsSlotEl);

      var layout = document.createElement('div');
      layout.className = 'bt-workspace-layout';

      var mainCol = document.createElement('div');
      mainCol.className = 'bt-workspace-main';

      function createSlotSection(slotKey, headingText, sectionClass) {
        var section = document.createElement('section');
        section.className = 'bt-workspace-section ' + (sectionClass || '');
        section.setAttribute('data-slot', slotKey);

        var secHeader = document.createElement('div');
        secHeader.className = 'bt-section-header';

        var heading = document.createElement('h2');
        heading.className = 'bt-section-heading';
        heading.textContent = headingText;

        secHeader.appendChild(heading);
        section.appendChild(secHeader);

        var slotEl = document.createElement('div');
        slotEl.className = 'bt-slot-container bt-slot-' + slotKey;
        section.appendChild(slotEl);

        return { section: section, slot: slotEl };
      }

      var scopeSlotDef = createSlotSection('scope', 'Phạm vi thương hiệu', 'bt-section-scope');
      var querySlotDef = createSlotSection('query', 'Cấu hình truy vấn', 'bt-section-query');
      var sourcesSlotDef = createSlotSection('sources', 'Nguồn dữ liệu và nền tảng', 'bt-section-sources');
      var limitsSlotDef = createSlotSection('limits', 'Giới hạn thu thập', 'bt-section-limits');
      var advancedSlotDef = createSlotSection('advanced', 'Cài đặt nâng cao', 'bt-section-advanced');

      var footerSec = document.createElement('div');
      footerSec.className = 'bt-workspace-footer';
      var footerSlotEl = document.createElement('div');
      footerSlotEl.className = 'bt-slot-container bt-slot-footer';
      footerSec.appendChild(footerSlotEl);

      mainCol.appendChild(scopeSlotDef.section);
      mainCol.appendChild(querySlotDef.section);
      mainCol.appendChild(sourcesSlotDef.section);
      mainCol.appendChild(limitsSlotDef.section);
      mainCol.appendChild(advancedSlotDef.section);
      mainCol.appendChild(footerSec);

      var sidebarCol = document.createElement('aside');
      sidebarCol.className = 'bt-workspace-sidebar';

      var sidebarCard = document.createElement('div');
      sidebarCard.className = 'bt-sidebar-card';

      var sidebarHeading = document.createElement('h2');
      sidebarHeading.className = 'bt-sidebar-heading';
      sidebarHeading.textContent = 'Tổng quan phạm vi';

      var summaryList = document.createElement('div');
      summaryList.className = 'bt-sidebar-summary-list';

      function createSummaryRow(labelText) {
        var row = document.createElement('div');
        row.className = 'bt-summary-row';

        var lbl = document.createElement('span');
        lbl.className = 'bt-summary-label';
        lbl.textContent = labelText;

        var val = document.createElement('span');
        val.className = 'bt-summary-val';
        val.textContent = '—';

        row.appendChild(lbl);
        row.appendChild(val);
        return { row: row, val: val };
      }

      var identityRow = createSummaryRow('Định danh thương hiệu');
      var platformsRow = createSummaryRow('Nền tảng hoạt động');
      var resultsRow = createSummaryRow('Kết quả mỗi nguồn');
      var postsRow = createSummaryRow('Bài viết mỗi nguồn');
      var statusRow = createSummaryRow('Trạng thái thiết lập');

      summaryList.appendChild(identityRow.row);
      summaryList.appendChild(platformsRow.row);
      summaryList.appendChild(resultsRow.row);
      summaryList.appendChild(postsRow.row);
      summaryList.appendChild(statusRow.row);

      var platformsChipList = document.createElement('div');
      platformsChipList.className = 'bt-sidebar-platforms-chips';
      summaryList.appendChild(platformsChipList);

      sidebarCard.appendChild(sidebarHeading);
      sidebarCard.appendChild(summaryList);
      sidebarCol.appendChild(sidebarCard);

      layout.appendChild(mainCol);
      layout.appendChild(sidebarCol);
      root.appendChild(layout);

      var slots = {
        actions: actionsSlotEl,
        scope: scopeSlotDef.slot,
        query: querySlotDef.slot,
        sources: sourcesSlotDef.slot,
        limits: limitsSlotDef.slot,
        advanced: advancedSlotDef.slot,
        footer: footerSlotEl
      };

      function update(model) {
        model = model || {};
        identityRow.val.textContent = model.identityLabel || 'Chưa chọn';

        while (platformsChipList.firstChild) {
          platformsChipList.removeChild(platformsChipList.firstChild);
        }

        var platCount = 0;
        if (Array.isArray(model.platforms)) {
          platCount = model.platforms.length;
          for (var i = 0; i < model.platforms.length; i++) {
            var p = model.platforms[i];
            var chip = document.createElement('span');
            chip.className = 'bt-platform-chip';
            chip.textContent = typeof p === 'string' ? p : (p.name || p.id || 'Nguồn');
            platformsChipList.appendChild(chip);
          }
        } else if (typeof model.platforms === 'number') {
          platCount = model.platforms;
        }
        platformsRow.val.textContent = String(platCount);

        resultsRow.val.textContent = model.resultsPerPlatform != null ? String(model.resultsPerPlatform) : '0';
        postsRow.val.textContent = model.postsPerPlatform != null ? String(model.postsPerPlatform) : '0';

        if (model.busy) {
          statusRow.val.textContent = 'Đang xử lý';
          statusRow.val.className = 'bt-summary-val bt-status-busy';
        } else {
          statusRow.val.textContent = model.statusLabel || 'Chưa sẵn sàng';
          statusRow.val.className = 'bt-summary-val ' + (model.ready ? 'bt-status-ready' : 'bt-status-pending');
        }
      }

      function dispose() {
        if (root.parentNode) {
          root.parentNode.removeChild(root);
        }
      }

      return {
        element: root,
        slots: slots,
        update: update,
        dispose: dispose
      };
    }
  };

  // =========================================================================
  // C03 - C09: ResultView
  // =========================================================================
  var CollectionResultView = {
    create: function(callbacks) {
      callbacks = callbacks || {};
      var onCancel = callbacks.onCancel;
      var onOpenThread = callbacks.onOpenThread;
      var onOpenComment = callbacks.onOpenComment;

      var currentModel = null;
      var currentFilterPlatform = '';
      var currentSearchQuery = '';
      var lastRenderSignature = '';
      var disposed = false;
      var platformOpenStates = {};
      var lastAnnouncedState = null;
      var isCancelling = false;

      var root = document.createElement('div');
      root.className = 'bt-collection-result';
      root.setAttribute('data-state', 'idle');

      var srStatus = document.createElement('div');
      srStatus.className = 'bt-sr-only';
      srStatus.setAttribute('role', 'status');
      srStatus.setAttribute('aria-live', 'polite');
      root.appendChild(srStatus);

      var errorAlert = document.createElement('div');
      errorAlert.className = 'bt-error-alert';
      errorAlert.setAttribute('role', 'alert');
      errorAlert.hidden = true;
      root.appendChild(errorAlert);

      var header = document.createElement('div');
      header.className = 'bt-result-header';

      var headerLeft = document.createElement('div');
      headerLeft.className = 'bt-header-left';

      var resultTitle = document.createElement('h2');
      resultTitle.className = 'bt-result-title';
      headerLeft.appendChild(resultTitle);
      var stateBadge = document.createElement('span');
      stateBadge.className = 'bt-state-badge bt-state-idle';
      stateBadge.textContent = 'Khởi tạo';
      headerLeft.appendChild(stateBadge);

      var contextMeta = document.createElement('div');
      contextMeta.className = 'bt-header-meta';
      headerLeft.appendChild(contextMeta);
      header.appendChild(headerLeft);

      var headerRight = document.createElement('div');
      headerRight.className = 'bt-header-right';

      var cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'bt-btn bt-cancel-btn';
      cancelBtn.textContent = 'Dừng tìm kiếm';
      cancelBtn.hidden = true;
      headerRight.appendChild(cancelBtn);
      header.appendChild(headerRight);
      root.appendChild(header);

      var progressWrapper = document.createElement('div');
      progressWrapper.className = 'live-progress';
      progressWrapper.setAttribute('role', 'progressbar');
      progressWrapper.setAttribute('aria-label', 'Tiến độ thu thập dữ liệu');
      progressWrapper.setAttribute('aria-valuemin', '0');
      progressWrapper.setAttribute('aria-valuemax', '100');

      var progressFill = document.createElement('div');
      progressFill.className = 'live-progress-fill';
      progressWrapper.appendChild(progressFill);
      root.appendChild(progressWrapper);

      var metricsBar = document.createElement('div');
      metricsBar.className = 'bt-metrics-bar';

      function createMetricItem(labelText) {
        var card = document.createElement('div');
        card.className = 'bt-metric-card';

        var lbl = document.createElement('span');
        lbl.className = 'bt-metric-label';
        lbl.textContent = labelText;

        var val = document.createElement('span');
        val.className = 'bt-metric-value';
        val.textContent = '0';

        card.appendChild(lbl);
        card.appendChild(val);
        return { card: card, val: val };
      }

      var metricPlatforms = createMetricItem('Nền tảng');
      var metricFound = createMetricItem('Tìm thấy');
      var metricCollected = createMetricItem('Đã thu thập');
      var metricEvidence = createMetricItem('Bằng chứng');

      metricsBar.appendChild(metricPlatforms.card);
      metricsBar.appendChild(metricFound.card);
      metricsBar.appendChild(metricCollected.card);
      metricsBar.appendChild(metricEvidence.card);
      root.appendChild(metricsBar);

      var controlsBar = document.createElement('div');
      controlsBar.className = 'bt-result-controls';

      var filterGroup = document.createElement('div');
      filterGroup.className = 'bt-control-group bt-filter-group';

      var filterLabel = document.createElement('label');
      filterLabel.htmlFor = 'bt-source-filter-select';
      filterLabel.className = 'bt-control-label';
      filterLabel.textContent = 'Lọc kết quả theo nền tảng';

      var filterSelect = document.createElement('select');
      filterSelect.id = 'bt-source-filter-select';
      filterSelect.className = 'bt-select bt-filter-select';

      var allOption = document.createElement('option');
      allOption.value = '';
      allOption.textContent = 'Tất cả nền tảng';
      filterSelect.appendChild(allOption);

      filterGroup.appendChild(filterLabel);
      filterGroup.appendChild(filterSelect);
      controlsBar.appendChild(filterGroup);

      var searchGroup = document.createElement('div');
      searchGroup.className = 'bt-control-group bt-search-group';

      var searchLabel = document.createElement('label');
      searchLabel.htmlFor = 'bt-source-search-input';
      searchLabel.className = 'bt-control-label';
      searchLabel.textContent = 'Tìm trong kết quả đã tải';

      var searchInput = document.createElement('input');
      searchInput.type = 'search';
      searchInput.id = 'bt-source-search-input';
      searchInput.className = 'bt-input bt-search-input';
      searchInput.placeholder = 'Nhập từ khóa tìm kiếm';

      searchGroup.appendChild(searchLabel);
      searchGroup.appendChild(searchInput);
      controlsBar.appendChild(searchGroup);
      root.appendChild(controlsBar);

      var dynamicContainer = document.createElement('div');
      dynamicContainer.className = 'bt-dynamic-container';
      root.appendChild(dynamicContainer);

      filterSelect.addEventListener('change', function() {
        currentFilterPlatform = filterSelect.value;
        renderDynamic();
      });

      searchInput.addEventListener('input', function() {
        currentSearchQuery = searchInput.value;
        renderDynamic();
      });

      cancelBtn.addEventListener('click', function(e) {
        e.preventDefault();
        if (isCancelling) return;
        if (typeof onCancel !== 'function') return;
        isCancelling = true;
        cancelBtn.disabled = true;
        var prevText = cancelBtn.textContent;
        cancelBtn.textContent = 'Đang gửi yêu cầu dừng';

        Promise.resolve()
          .then(function() {
            return onCancel(currentModel.id);
          })
          .then(function() {
            isCancelling = false;
          })
          .catch(function() {
            isCancelling = false;
            cancelBtn.disabled = false;
            cancelBtn.textContent = prevText;
          });
      });

      dynamicContainer.addEventListener('click', function(e) {
        var threadBtn = e.target.closest('.bt-thread-trigger');
        if (threadBtn) {
          var postId = threadBtn.getAttribute('data-post-id');
          if (postId && typeof onOpenThread === 'function') {
            onOpenThread(postId);
          }
          return;
        }

        var commentBtn = e.target.closest('.bt-comment-trigger');
        if (commentBtn) {
          var cPostId = commentBtn.getAttribute('data-post-id');
          var commentId = commentBtn.getAttribute('data-comment-id');
          if (cPostId && commentId && typeof onOpenComment === 'function') {
            onOpenComment(cPostId, commentId);
          }
        }
      });

      function renderDynamic() {
        if (disposed) return;
        var signature = JSON.stringify([currentModel && currentModel.platforms, currentModel && currentModel.evidence, currentFilterPlatform, currentSearchQuery]);
        if (signature === lastRenderSignature) return;
        lastRenderSignature = signature;
        while (dynamicContainer.firstChild) {
          dynamicContainer.removeChild(dynamicContainer.firstChild);
        }

        if (!currentModel) return;

        var platforms = Array.isArray(currentModel.platforms) ? currentModel.platforms : [];
        var evidence = Array.isArray(currentModel.evidence) ? currentModel.evidence : [];

        var platformsContainer = document.createElement('div');
        platformsContainer.className = 'bt-platforms-list';

        var visibleHitsCount = 0;
        var renderedPlatformsCount = 0;

        for (var pIdx = 0; pIdx < platforms.length; pIdx++) {
          var plat = platforms[pIdx];
          if (currentFilterPlatform !== '' && plat.id !== currentFilterPlatform) {
            continue;
          }

          var searchObj = plat.search || {};
          var hits = Array.isArray(searchObj.hits) ? searchObj.hits : [];

          var filteredHits = [];
          for (var hIdx = 0; hIdx < hits.length; hIdx++) {
            var hit = hits[hIdx];
            if (!currentSearchQuery ||
                matchesSearch(hit.title, currentSearchQuery) ||
                matchesSearch(hit.snippet, currentSearchQuery) ||
                matchesSearch(hit.url, currentSearchQuery) ||
                matchesSearch(hit.positionLabel, currentSearchQuery) ||
                matchesSearch(hit.methodLabel, currentSearchQuery)) {
              filteredHits.push(hit);
            }
          }

          if (currentSearchQuery && filteredHits.length === 0) {
            continue;
          }

          renderedPlatformsCount++;
          visibleHitsCount += filteredHits.length;

          var detailsEl = document.createElement('details');
          detailsEl.className = hits.length ? 'live-native-results' : 'bt-source-status';
          detailsEl.setAttribute('data-platform-id', plat.id || '');

          if (platformOpenStates[plat.id] !== undefined) {
            detailsEl.open = platformOpenStates[plat.id];
          } else {
            detailsEl.open = true;
          }

          (function(pId, dEl) {
            dEl.addEventListener('toggle', function() {
              platformOpenStates[pId] = dEl.open;
            });
          })(plat.id, detailsEl);

          var summaryEl = document.createElement('summary');
          summaryEl.className = 'live-native-summary';

          var summaryMain = document.createElement('div');
          summaryMain.className = 'bt-summary-main';

          var platName = document.createElement('span');
          platName.className = 'bt-platform-title';
          platName.textContent = plat.name || plat.id || 'Nền tảng';
          summaryMain.appendChild(platName);

          var platBadge = document.createElement('span');
          platBadge.className = 'bt-badge bt-badge-state';
          platBadge.textContent = plat.stateLabel || plat.state || 'Sẵn sàng';
          summaryMain.appendChild(platBadge);

          if (plat.detail) {
            var platDetail = document.createElement('span');
            platDetail.className = 'bt-platform-detail';
            platDetail.textContent = plat.detail;
            summaryMain.appendChild(platDetail);
          }
          summaryEl.appendChild(summaryMain);

          var summaryBadges = document.createElement('div');
          summaryBadges.className = 'bt-summary-counts';

          var foundBadge = document.createElement('span');
          foundBadge.className = 'bt-count-tag bt-tag-found';
          foundBadge.textContent = 'Tìm thấy ' + (plat.found != null ? plat.found : '0');
          summaryBadges.appendChild(foundBadge);

          var collectedBadge = document.createElement('span');
          collectedBadge.className = 'bt-count-tag bt-tag-collected';
          collectedBadge.textContent = 'Đã thu thập ' + (plat.collected != null ? plat.collected : '0');
          summaryBadges.appendChild(collectedBadge);

          summaryEl.appendChild(summaryBadges);
          detailsEl.appendChild(summaryEl);

          var detailsBody = document.createElement('div');
          detailsBody.className = 'bt-native-body';

          var diagList = document.createElement('div');
          diagList.className = 'bt-diagnostics-grid';

          function addDiagTag(labelTxt, valTxt) {
            if (!valTxt) return;
            var item = document.createElement('div');
            item.className = 'bt-diag-item';

            var dl = document.createElement('span');
            dl.className = 'bt-diag-lbl';
            dl.textContent = labelTxt;

            var dv = document.createElement('span');
            dv.className = 'bt-diag-val';
            dv.textContent = valTxt;

            item.appendChild(dl);
            item.appendChild(dv);
            diagList.appendChild(item);
          }

          addDiagTag('Từ khóa', searchObj.query);
          addDiagTag('Xếp hạng', searchObj.rankingLabel);
          addDiagTag('Thời gian', searchObj.timeLabel);
          addDiagTag('Đã tìm lúc', searchObj.observedLabel);
          addDiagTag('Ngữ cảnh phiên', searchObj.authLabel);
          addDiagTag('Kết quả một phần', searchObj.limitation);

          if (searchObj.searchUrl) {
            var searchUrlItem = document.createElement('div');
            searchUrlItem.className = 'bt-diag-item';

            var sul = document.createElement('span');
            sul.className = 'bt-diag-lbl';
            sul.textContent = 'Trang tìm kiếm';

            var suv = document.createElement('span');
            suv.className = 'bt-diag-val';
            suv.appendChild(createSafeLinkOrText(searchObj.searchUrl, 'Xem trang tìm kiếm'));

            searchUrlItem.appendChild(sul);
            searchUrlItem.appendChild(suv);
            diagList.appendChild(searchUrlItem);
          }

          if (diagList.childNodes.length > 0) {
            detailsBody.appendChild(diagList);
          }

          var hitsList = document.createElement('ol');
          hitsList.className = 'bt-hits-list';

          for (var h = 0; h < filteredHits.length; h++) {
            var hitItem = filteredHits[h];
            var card = document.createElement('li');
            card.className = 'bt-hit-card';

            var cardHeader = document.createElement('div');
            cardHeader.className = 'bt-hit-header';

            var rankBlock = document.createElement('div');
            rankBlock.className = 'bt-hit-rank-block';

            var posTag = document.createElement('span');
            posTag.className = 'bt-hit-tag bt-tag-position';
            posTag.textContent = hitItem.positionLabel || ('Vị trí ' + (hitItem.rank != null ? hitItem.rank : '—'));
            rankBlock.appendChild(posTag);

            if (hitItem.rank != null) {
              var rankTag = document.createElement('span');
              rankTag.className = 'bt-hit-tag bt-tag-rank';
              rankTag.textContent = 'Trong tập đã nhận ' + hitItem.rank;
              rankBlock.appendChild(rankTag);
            }
            cardHeader.appendChild(rankBlock);

            var loadedTag = document.createElement('span');
            loadedTag.className = 'bt-loaded-badge ' + (hitItem.loaded ? 'bt-loaded-true' : 'bt-loaded-false');
            loadedTag.textContent = hitItem.loaded ? 'Đã tải bài trong lượt tìm này' : 'Kết quả tìm kiếm · chưa xác minh nội dung';
            cardHeader.appendChild(loadedTag);
            card.appendChild(cardHeader);

            var cardTitle = document.createElement('h3');
            cardTitle.className = 'bt-hit-title';
            cardTitle.appendChild(createSafeLinkOrText(hitItem.url, hitItem.title || hitItem.url || 'Kết quả không có tiêu đề'));
            card.appendChild(cardTitle);

            if (hitItem.snippet) {
              var snippetP = document.createElement('p');
              snippetP.className = 'bt-hit-snippet';
              snippetP.textContent = hitItem.snippet;
              card.appendChild(snippetP);
            }

            var cardFooter = document.createElement('div');
            cardFooter.className = 'bt-hit-footer';

            function addHitMeta(metaClass, metaVal) {
              if (!metaVal) return;
              var mt = document.createElement('span');
              mt.className = 'bt-hit-tag ' + metaClass;
              mt.textContent = metaVal;
              cardFooter.appendChild(mt);
            }

            addHitMeta('bt-tag-method', hitItem.methodLabel);
            addHitMeta('bt-tag-score', hitItem.scoreLabel ? ('Điểm ' + hitItem.scoreLabel) : '');
            addHitMeta('bt-tag-comments', hitItem.commentsLabel);
            addHitMeta('bt-tag-date', hitItem.dateLabel);

            if (cardFooter.childNodes.length > 0) {
              card.appendChild(cardFooter);
            }

            hitsList.appendChild(card);
          }

          detailsBody.appendChild(hitsList);
          detailsEl.appendChild(detailsBody);
          platformsContainer.appendChild(detailsEl);
        }

        dynamicContainer.appendChild(platformsContainer);

        var evidenceSec = document.createElement('section');
        evidenceSec.className = evidence.length ? 'live-evidence' : 'bt-empty-evidence';

        var evidenceHeading = document.createElement('h2');
        evidenceHeading.className = 'bt-evidence-heading';
        evidenceHeading.textContent = 'Bằng chứng và trích dẫn';
        evidenceSec.appendChild(evidenceHeading);

        var evidenceList = document.createElement('div');
        evidenceList.className = 'bt-evidence-list';

        var renderedEvidenceCount = 0;

        for (var eIdx = 0; eIdx < evidence.length; eIdx++) {
          var evItem = evidence[eIdx];
          var post = evItem.post || {};
          var comments = Array.isArray(evItem.comments) ? evItem.comments : [];

          var matchesEv = !currentSearchQuery ||
            matchesSearch(post.title, currentSearchQuery) ||
            matchesSearch(post.body, currentSearchQuery) ||
            matchesSearch(post.source, currentSearchQuery);

          if (!matchesEv) {
            for (var cIdx = 0; cIdx < comments.length; cIdx++) {
              if (matchesSearch(comments[cIdx].body, currentSearchQuery)) {
                matchesEv = true;
                break;
              }
            }
          }

          if (!matchesEv) continue;
          renderedEvidenceCount++;

          var evCard = document.createElement('article');
          evCard.className = 'bt-evidence-card';
          evCard.setAttribute('data-ordinal', String(eIdx + 1));

          var evCardHeader = document.createElement('div');
          evCardHeader.className = 'bt-evidence-header';

          var evMetaLeft = document.createElement('div');
          evMetaLeft.className = 'bt-ev-meta-left';

          var sourceTag = document.createElement('span');
          sourceTag.className = 'bt-evidence-source-tag';
          sourceTag.textContent = post.source || 'Nguồn dữ liệu';
          evMetaLeft.appendChild(sourceTag);

          if (post.permalink) {
            var linkEl = createSafeLinkOrText(post.permalink, 'Xem liên kết gốc');
            evMetaLeft.appendChild(linkEl);
          }
          evCardHeader.appendChild(evMetaLeft);

          if (post.id) {
            var openThreadBtn = document.createElement('button');
            openThreadBtn.type = 'button';
            openThreadBtn.className = 'bt-btn bt-btn-outline bt-thread-trigger';
            openThreadBtn.setAttribute('data-post-id', post.id);
            openThreadBtn.textContent = 'Xem bài viết';
            evCardHeader.appendChild(openThreadBtn);
          }
          evCard.appendChild(evCardHeader);

          if (post.title) {
            var evTitle = document.createElement('h3');
            evTitle.className = 'bt-evidence-title';
            evTitle.textContent = post.title;
            evCard.appendChild(evTitle);
          }

          if (post.body) {
            var bodyText = String(post.body);
            if (bodyText.length > 220) {
              var excerptContainer = document.createElement('div');
              excerptContainer.className = 'bt-body-bounded';

              var previewP = document.createElement('p');
              previewP.className = 'bt-evidence-excerpt';
              previewP.textContent = bodyText.slice(0, 200) + '...';
              excerptContainer.appendChild(previewP);

              var expDetails = document.createElement('details');
              expDetails.className = 'bt-excerpt-details';

              var expSummary = document.createElement('summary');
              expSummary.className = 'bt-excerpt-summary';
              expSummary.textContent = 'Xem toàn bộ nội dung';
              expDetails.appendChild(expSummary);

              var fullP = document.createElement('p');
              fullP.className = 'bt-evidence-full';
              fullP.textContent = bodyText;
              expDetails.appendChild(fullP);

              excerptContainer.appendChild(expDetails);
              evCard.appendChild(excerptContainer);
            } else {
              var simpleBody = document.createElement('p');
              simpleBody.className = 'bt-evidence-body';
              simpleBody.textContent = bodyText;
              evCard.appendChild(simpleBody);
            }
          }

          if (comments.length > 0) {
            var commentsWrapper = document.createElement('div');
            commentsWrapper.className = 'bt-comments-wrapper';

            for (var cm = 0; cm < comments.length; cm++) {
              var commentObj = comments[cm];
              var quoteEl = document.createElement('blockquote');
              quoteEl.className = 'bt-comment-quote';

              var commentBody = document.createElement('p');
              commentBody.className = 'bt-comment-body';
              commentBody.textContent = commentObj.body || '';
              quoteEl.appendChild(commentBody);

              if (post.id && commentObj.id) {
                var quoteFooter = document.createElement('div');
                quoteFooter.className = 'bt-comment-footer';

                var contextBtn = document.createElement('button');
                contextBtn.type = 'button';
                contextBtn.className = 'bt-btn bt-btn-subtle bt-comment-trigger';
                contextBtn.setAttribute('data-post-id', post.id);
                contextBtn.setAttribute('data-comment-id', commentObj.id);
                contextBtn.textContent = 'Xem ngữ cảnh';

                quoteFooter.appendChild(contextBtn);
                quoteEl.appendChild(quoteFooter);
              }

              commentsWrapper.appendChild(quoteEl);
            }
            evCard.appendChild(commentsWrapper);
          }

          evidenceList.appendChild(evCard);
        }

        evidenceSec.appendChild(evidenceList);
        dynamicContainer.appendChild(evidenceSec);

        if (renderedPlatformsCount === 0 && renderedEvidenceCount === 0) {
          var emptyBox = document.createElement('div');
          emptyBox.className = 'bt-empty-state';
          emptyBox.setAttribute('role', 'status');

          var emptyIcon = document.createElement('div');
          emptyIcon.className = 'bt-empty-shape';
          emptyBox.appendChild(emptyIcon);

          var emptyP = document.createElement('p');
          emptyP.className = 'bt-empty-text';
          emptyP.textContent = 'Không tìm thấy kết quả phù hợp';
          emptyBox.appendChild(emptyP);

          dynamicContainer.appendChild(emptyBox);
        }
      }

      function update(model) {
        if (disposed) return;
        currentModel = model || {};

        var isSearchActive = (document.activeElement === searchInput);
        var caretStart = isSearchActive ? searchInput.selectionStart : null;
        var caretEnd = isSearchActive ? searchInput.selectionEnd : null;

        var stateKey = currentModel.state || 'idle';
        root.setAttribute('data-state', String(stateKey).toLowerCase());
        resultTitle.textContent = 'Tìm trực tiếp · ' + (currentModel.stateLabel || stateKey);

        stateBadge.className = 'bt-state-badge bt-state-' + String(stateKey).toLowerCase();
        stateBadge.textContent = currentModel.stateLabel || currentModel.state || 'Khởi tạo';

        if (stateKey !== lastAnnouncedState) {
          lastAnnouncedState = stateKey;
          srStatus.textContent = 'Trạng thái ' + (currentModel.stateLabel || currentModel.state || 'Khởi tạo');
        }

        while (contextMeta.firstChild) {
          contextMeta.removeChild(contextMeta.firstChild);
        }

        if (currentModel.coverage) {
          var covTag = document.createElement('span');
          covTag.className = 'bt-meta-tag';
          covTag.textContent = currentModel.coverage;
          contextMeta.appendChild(covTag);
        }

        if (currentModel.error) {
          errorAlert.textContent = currentModel.error;
          errorAlert.hidden = false;
        } else {
          errorAlert.textContent = '';
          errorAlert.hidden = true;
        }

        if (isRunningState(stateKey)) {
          cancelBtn.hidden = false;
          if (!isCancelling) {
            cancelBtn.disabled = false;
            cancelBtn.textContent = 'Dừng tìm kiếm';
          }
        } else {
          cancelBtn.hidden = true;
        }

        var platforms = Array.isArray(currentModel.platforms) ? currentModel.platforms : [];
        var evidence = Array.isArray(currentModel.evidence) ? currentModel.evidence : [];

        var totalFound = 0;
        var totalCollected = 0;
        for (var i = 0; i < platforms.length; i++) {
          if (platforms[i].found != null) totalFound += Number(platforms[i].found) || 0;
          if (platforms[i].collected != null) totalCollected += Number(platforms[i].collected) || 0;
        }

        metricPlatforms.val.textContent = String(platforms.length);
        metricFound.val.textContent = String(totalFound);
        metricCollected.val.textContent = String(totalCollected);
        metricEvidence.val.textContent = String(evidence.length);

        var savedFilter = currentFilterPlatform;
        while (filterSelect.firstChild) {
          filterSelect.removeChild(filterSelect.firstChild);
        }

        var optAll = document.createElement('option');
        optAll.value = '';
        optAll.textContent = 'Tất cả nền tảng';
        filterSelect.appendChild(optAll);

        var hasSaved = (savedFilter === '');
        for (var p = 0; p < platforms.length; p++) {
          var pl = platforms[p];
          if (!pl.id) continue;
          var opt = document.createElement('option');
          opt.value = pl.id;
          opt.textContent = pl.name || pl.id;
          if (pl.id === savedFilter) hasSaved = true;
          filterSelect.appendChild(opt);
        }

        currentFilterPlatform = hasSaved ? savedFilter : '';
        filterSelect.value = currentFilterPlatform;

        renderDynamic();

        if (isSearchActive) {
          searchInput.focus();
          if (caretStart !== null && caretEnd !== null) {
            try {
              searchInput.setSelectionRange(caretStart, caretEnd);
            } catch (err) {}
          }
        }
      }

      function dispose() {
        disposed = true;
        currentModel = null;
        if (root.parentNode) {
          root.parentNode.removeChild(root);
        }
      }

      return {
        element: root,
        update: update,
        dispose: dispose
      };
    }
  };

  window.CollectionWorkspaceView = CollectionWorkspaceView;
  window.CollectionResultView = CollectionResultView;

})(typeof window !== 'undefined' ? window : this);
