(function () {
  'use strict';

  var TAB_DEFS = [
    { key: 'conversation', label: 'Hội thoại', icon: 'messages', paths: 5 },
    { key: 'review', label: 'Sàng lọc', icon: 'shield-tick', paths: 2 },
    { key: 'analysis', label: 'Phân tích', icon: 'chart-simple-2', paths: 4 },
    { key: 'properties', label: 'Thông tin', icon: 'information-2', paths: 3 }
  ];

  function createKiIcon(name, paths, extraCls) {
    var wrap = document.createElement('span');
    wrap.className = 'bt-cw-ki-wrap d-inline-flex align-items-center flex-shrink-0';
    wrap.setAttribute('aria-hidden', 'true');
    var ic = document.createElement('i');
    ic.className = 'ki-duotone ki-' + name + (extraCls ? ' ' + extraCls : '');
    for (var i = 1; i <= (paths || 2); i++) {
      var sp = document.createElement('span');
      sp.className = 'path' + i;
      ic.appendChild(sp);
    }
    wrap.appendChild(ic);
    return wrap;
  }

  function findNode(root, selector) {
    if (!root) return null;
    try {
      if (root.matches && root.matches(selector)) return root;
      return root.querySelector(selector);
    } catch (e) {
      return null;
    }
  }

  function mount(root) {
    if (!root || !(root instanceof HTMLElement)) {
      throw new Error('ConversationWorkspaceView.mount requires a valid DOM element.');
    }

    if (root.__btWorkspaceView) {
      return root.__btWorkspaceView;
    }

    root.classList.add('bt-conversation-workspace');

    // 1. Locate original nodes preserving references, IDs, and attached handlers
    var closeThread = findNode(root, '#close-thread') ||
                      findNode(root, '.close-thread') ||
                      findNode(root, 'button.close');

    var eyebrow = findNode(root, '.thread-eyebrow') ||
                  findNode(root, '.eyebrow') ||
                  findNode(root, '[data-eyebrow]') ||
                  findNode(root, '[data-role="eyebrow"]') ||
                  findNode(root, '.thread-kicker') ||
                  findNode(root, '.record-eyebrow');

    var threadTitle = findNode(root, '#thread-title');
    var graphBtn = findNode(root, 'button[data-nav="graph"]') || findNode(root, '[data-nav="graph"]');
    var exportThread = findNode(root, '#export-thread') || findNode(root, '[data-action="export-thread"]');
    var loadingMotion = findNode(root, '#thread-loading-motion');

    var threadBody = findNode(root, '#thread-body');
    var commentOrder = findNode(root, '.comment-order');
    var threadComments = findNode(root, '#thread-comments') ||
                         findNode(root, '.comment-tree') ||
                         findNode(root, '#comments');

    var threadCoverage = findNode(root, '#thread-coverage');
    var metrics = findNode(root, '#metrics');
    var commentQuality = findNode(root, '#comment-quality');

    var threadAnalysis = findNode(root, 'details.thread-analysis') ||
                         findNode(root, 'details#thread-analysis') ||
                         findNode(root, '.thread-analysis');

    // 2. Compact Record Header (Pure DOM, NO innerHTML)
    var header = document.createElement('header');
    header.className = 'bt-cw-header';

    var titleRow = document.createElement('div');
    titleRow.className = 'bt-cw-title-row';

    var sourceSymbolSlot = document.createElement('div');
    sourceSymbolSlot.id = 'bt-cw-source-symbol';
    sourceSymbolSlot.className = 'bt-cw-source-symbol flex-shrink-0';

    var titleLeftGroup = document.createElement('div');
    titleLeftGroup.className = 'd-flex align-items-center gap-3 min-w-0 flex-grow-1';
    titleLeftGroup.appendChild(sourceSymbolSlot);

    var titleWrapper = document.createElement('div');
    titleWrapper.className = 'bt-cw-title-wrapper min-w-0 flex-grow-1';
    if (eyebrow) {
      var eyebrowRow = document.createElement('div');
      eyebrowRow.className = 'bt-cw-eyebrow-row';
      eyebrowRow.appendChild(eyebrow);
      titleWrapper.appendChild(eyebrowRow);
    }
    if (threadTitle) {
      titleWrapper.appendChild(threadTitle);
    }
    titleLeftGroup.appendChild(titleWrapper);
    titleRow.appendChild(titleLeftGroup);

    var actionsWrapper = document.createElement('div');
    actionsWrapper.className = 'bt-cw-header-actions';
    var advActions = document.createElement('div');
    advActions.id = 'thread-advanced-actions';
    advActions.className = 'd-inline-flex align-items-center gap-2 flex-wrap';
    advActions.dataset.btFeature = 'thread.headerGraphAndExport';
    if (graphBtn) {
      advActions.appendChild(graphBtn);
    }
    if (exportThread) {
      advActions.appendChild(exportThread);
    }
    if (advActions.childNodes.length) {
      actionsWrapper.appendChild(advActions);
    }
    if (closeThread) {
      actionsWrapper.appendChild(closeThread);
    }
    titleRow.appendChild(actionsWrapper);
    header.appendChild(titleRow);

    // Loading motion container under header
    var loadingContainer = document.createElement('div');
    loadingContainer.className = 'bt-cw-loading-slot';
    loadingContainer.id = 'bt-cw-loading-slot';
    if (loadingMotion) {
      loadingContainer.appendChild(loadingMotion);
    }

    // Accessible Tabs navigation
    var nav = document.createElement('nav');
    nav.className = 'bt-cw-nav';
    nav.setAttribute('aria-label', 'Điều hướng không gian làm việc');

    var tablist = document.createElement('div');
    tablist.className = 'bt-cw-tablist';
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-orientation', 'horizontal');
    tablist.setAttribute('aria-label', 'Các phần của không gian làm việc');
    nav.appendChild(tablist);

    var panelsContainer = document.createElement('div');
    panelsContainer.className = 'bt-cw-panels';

    var tabButtons: Record<string, any> = {};
    var panelElements: Record<string, any> = {};
    var idPrefix = 'bt-cw-' + Math.random().toString(36).substr(2, 6);

    TAB_DEFS.forEach(function (def) {
      var tabId = idPrefix + '-tab-' + def.key;
      var panelId = idPrefix + '-panel-' + def.key;

      var tabBtn = document.createElement('button');
      tabBtn.type = 'button';
      tabBtn.className = 'bt-cw-tab';
      tabBtn.id = tabId;
      tabBtn.setAttribute('role', 'tab');
      tabBtn.setAttribute('aria-controls', panelId);
      tabBtn.setAttribute('aria-selected', 'false');
      tabBtn.setAttribute('tabindex', '-1');
      tabBtn.dataset.tabKey = def.key;
      tabBtn.appendChild(createKiIcon(def.icon, def.paths, 'fs-5 me-1'));
      tabBtn.appendChild(document.createTextNode(def.label));

      tablist.appendChild(tabBtn);
      tabButtons[def.key] = tabBtn;

      var panel = document.createElement('div');
      panel.className = 'bt-cw-panel';
      panel.id = panelId;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tabId);
      panel.setAttribute('tabindex', '0');
      panel.dataset.tabKey = def.key;
      panel.hidden = true;

      panelsContainer.appendChild(panel);
      panelElements[def.key] = panel;
    });

    // Tab 1: Conversation panel (compact 2-column: main + sticky aside)
    var convLayout = document.createElement('div');
    convLayout.className = 'bt-cw-layout';

    var convMain = document.createElement('div');
    convMain.className = 'bt-cw-main';
    var quickInsightZone = document.createElement('div');
    quickInsightZone.id = 'thread-quick-insight-zone';
    quickInsightZone.className = 'bt-thread-qi-zone';
    convMain.appendChild(quickInsightZone);
    if (threadBody) convMain.appendChild(threadBody);
    if (commentOrder) convMain.appendChild(commentOrder);
    if (threadComments) convMain.appendChild(threadComments);

    var convAside = document.createElement('aside');
    convAside.className = 'bt-cw-aside';
    convAside.setAttribute('aria-label', 'Thông số và phân tích phụ');

    // Unified compact KPI overview card in sticky aside
    var asideSummaryCard = document.createElement('div');
    asideSummaryCard.className = 'bt-cw-aside-kpi-card card card-flush';
    if (threadCoverage) asideSummaryCard.appendChild(threadCoverage);
    if (metrics) asideSummaryCard.appendChild(metrics);
    convAside.appendChild(asideSummaryCard);

    if (commentQuality) convAside.appendChild(commentQuality);

    convLayout.appendChild(convMain);
    convLayout.appendChild(convAside);
    panelElements.conversation.appendChild(convLayout);

    // Tab 2: Review panel slot
    var reviewSlot = document.createElement('div');
    reviewSlot.className = 'bt-cw-slot bt-cw-review-slot';
    panelElements.review.appendChild(reviewSlot);

    // Tab 3: Analysis panel slot
    var analysisSlot = document.createElement('div');
    analysisSlot.className = 'bt-cw-slot bt-cw-analysis-slot';
    if (threadAnalysis) {
      analysisSlot.appendChild(threadAnalysis);
    }
    panelElements.analysis.appendChild(analysisSlot);

    // Tab 4: Properties panel (compact guidance callout + rich 2-column properties slot)
    var propertiesSlot = document.createElement('div');
    propertiesSlot.className = 'bt-cw-slot bt-cw-properties-slot';

    var guidanceCard = document.createElement('section');
    guidanceCard.className = 'bt-cw-guidance-card';
    guidanceCard.setAttribute('aria-label', 'Hướng dẫn thông tin nguồn và thu thập');

    var guidanceHeadRow = document.createElement('div');
    guidanceHeadRow.className = 'd-flex align-items-center gap-3 flex-wrap';
    var guidanceSym = document.createElement('span');
    guidanceSym.className = 'symbol symbol-35px flex-shrink-0';
    guidanceSym.setAttribute('aria-hidden', 'true');
    var guidanceSymLbl = document.createElement('span');
    guidanceSymLbl.className = 'symbol-label bg-light-info text-info';
    guidanceSymLbl.appendChild(createKiIcon('information-2', 3, 'fs-3 text-info'));
    guidanceSym.appendChild(guidanceSymLbl);

    var guidanceCopy = document.createElement('div');
    guidanceCopy.className = 'min-w-0 flex-grow-1';
    var guidanceHeading = document.createElement('h3');
    guidanceHeading.className = 'bt-cw-guidance-title';
    guidanceHeading.textContent = 'Thông tin nguồn & Thu thập';
    var guidanceDesc = document.createElement('p');
    guidanceDesc.className = 'bt-cw-guidance-desc';
    guidanceDesc.textContent = 'Đối chiếu nguồn gốc, liên kết cố định, mốc thời gian quan sát và độ toàn vẹn thu thập trước khi đánh giá phản hồi.';
    guidanceCopy.appendChild(guidanceHeading);
    guidanceCopy.appendChild(guidanceDesc);
    guidanceHeadRow.appendChild(guidanceSym);
    guidanceHeadRow.appendChild(guidanceCopy);
    guidanceCard.appendChild(guidanceHeadRow);

    panelElements.properties.appendChild(guidanceCard);
    panelElements.properties.appendChild(propertiesSlot);

    // Preserve any remaining pre-existing child nodes
    var child = root.firstChild;
    while (child) {
      var next = child.nextSibling;
      if (child !== header && child !== loadingContainer && child !== nav && child !== panelsContainer) {
        convMain.appendChild(child);
      }
      child = next;
    }

    root.appendChild(header);
    root.appendChild(loadingContainer);
    root.appendChild(nav);
    root.appendChild(panelsContainer);

    // 3. Tab state management & Feature-Catalog visibility sync
    var currentTabKey = 'conversation';
    var TAB_FEATURE_MAP = {
      review: 'thread.manualReviewTab',
      analysis: 'thread.snapshotAnalysisTab',
      properties: 'thread.propertiesTab'
    };

    function getVisibleTabKeys() {
      return TAB_DEFS.map(function (def) { return def.key; }).filter(function (k) {
        return tabButtons[k] && !tabButtons[k].hidden;
      });
    }

    function syncFeatureVisibility() {
      var features = window.BrandTrackerFeatures;
      var loaded = Boolean(features && features.isLoaded && features.isLoaded());
      if (advActions) {
        advActions.hidden = loaded ? !features.isVisible('thread.headerGraphAndExport') : false;
      }
      var visibleCount = 0;
      TAB_DEFS.forEach(function (def) {
        var k = def.key;
        var featKey = TAB_FEATURE_MAP[k];
        var allowed = !loaded || !featKey ? true : features.isVisible(featKey);
        if (tabButtons[k]) {
          tabButtons[k].hidden = !allowed;
          if (allowed) visibleCount++;
        }
      });
      // Hide redundant single-tab bar when only the main Conversation tab is active in Basic mode
      nav.hidden = loaded && visibleCount <= 1;
      if (tabButtons[currentTabKey] && tabButtons[currentTabKey].hidden) {
        setTab('conversation');
      }
    }

    function setTab(key) {
      if (!tabButtons[key]) return;
      if (tabButtons[key].hidden && key !== 'conversation') {
        key = 'conversation';
      }
      currentTabKey = key;

      TAB_DEFS.forEach(function (def) {
        var k = def.key;
        var btn = tabButtons[k];
        var pnl = panelElements[k];
        var isTarget = (k === key);

        btn.setAttribute('aria-selected', isTarget ? 'true' : 'false');
        btn.setAttribute('tabindex', isTarget ? '0' : '-1');
        btn.classList.toggle('is-active', isTarget);

        pnl.hidden = !isTarget;
        if (isTarget) {
          pnl.removeAttribute('hidden');
          pnl.classList.add('is-active');
        } else {
          pnl.setAttribute('hidden', '');
          pnl.classList.remove('is-active');
        }
      });

      if (key === 'analysis' && threadAnalysis) {
        threadAnalysis.open = true;
      }

      try {
        window.dispatchEvent(new CustomEvent('brandtracker:thread-tab-change', { detail: { key: key } }));
      } catch (e) {}
    }

    // 4. Keyboard Navigation (cycles only visible tabs)
    function onTabKeyDown(e) {
      var keys = getVisibleTabKeys();
      if (!keys.length) return;
      var currentIndex = keys.indexOf(currentTabKey);
      if (currentIndex === -1) currentIndex = 0;
      var targetIndex = -1;

      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowDown':
          e.preventDefault();
          targetIndex = (currentIndex + 1) % keys.length;
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
          e.preventDefault();
          targetIndex = (currentIndex - 1 + keys.length) % keys.length;
          break;
        case 'Home':
          e.preventDefault();
          targetIndex = 0;
          break;
        case 'End':
          e.preventDefault();
          targetIndex = keys.length - 1;
          break;
        default:
          return;
      }

      if (targetIndex >= 0) {
        var nextKey = keys[targetIndex];
        setTab(nextKey);
        tabButtons[nextKey].focus();
      }
    }

    function onTabClick(e) {
      var btn = e.target.closest('.bt-cw-tab');
      if (btn && !btn.hidden && btn.dataset.tabKey) {
        setTab(btn.dataset.tabKey);
      }
    }

    function onCatalogOrModeChange() {
      syncFeatureVisibility();
    }

    tablist.addEventListener('keydown', onTabKeyDown);
    tablist.addEventListener('click', onTabClick);
    window.addEventListener('brandtracker:feature-catalog-changed', onCatalogOrModeChange);
    window.addEventListener('brandtracker:mode-change', onCatalogOrModeChange);

    syncFeatureVisibility();
    setTab('conversation');

    function dispose() {
      tablist.removeEventListener('keydown', onTabKeyDown);
      tablist.removeEventListener('click', onTabClick);
      window.removeEventListener('brandtracker:feature-catalog-changed', onCatalogOrModeChange);
      window.removeEventListener('brandtracker:mode-change', onCatalogOrModeChange);
      if (root.__btWorkspaceView === api) {
        delete root.__btWorkspaceView;
      }
      root.classList.remove('bt-conversation-workspace');
    }

    var api = {
      setTab: setTab,
      getTab: function () { return currentTabKey; },
      syncFeatureVisibility: syncFeatureVisibility,
      slots: {
        review: reviewSlot,
        analysis: analysisSlot,
        properties: propertiesSlot
      },
      dispose: dispose
    };

    root.__btWorkspaceView = api;
    return api;
  }

  window.ConversationWorkspaceView = {
    mount: mount
  };
})();
