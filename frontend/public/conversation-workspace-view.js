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

    // Idempotent mount: return existing API instance if already mounted
    if (root.__btWorkspaceView) {
      return root.__btWorkspaceView;
    }

    // Apply module root class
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

    // 2. Build Workspace UI Containers (Pure DOM, NO innerHTML / HTML strings)
    // R01: Compact record header
    var header = document.createElement('header');
    header.className = 'bt-cw-header';

    if (eyebrow) {
      var eyebrowRow = document.createElement('div');
      eyebrowRow.className = 'bt-cw-eyebrow-row';
      eyebrowRow.appendChild(eyebrow);
      header.appendChild(eyebrowRow);
    }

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
    if (threadTitle) {
      titleWrapper.appendChild(threadTitle);
    }
    titleLeftGroup.appendChild(titleWrapper);
    titleRow.appendChild(titleLeftGroup);

    var actionsWrapper = document.createElement('div');
    actionsWrapper.className = 'bt-cw-header-actions';
    if (graphBtn) {
      actionsWrapper.appendChild(graphBtn);
    }
    if (exportThread) {
      actionsWrapper.appendChild(exportThread);
    }
    if (closeThread) {
      actionsWrapper.appendChild(closeThread);
    }
    titleRow.appendChild(actionsWrapper);
    header.appendChild(titleRow);

    // R02: Loading motion container under header
    var loadingContainer = document.createElement('div');
    loadingContainer.className = 'bt-cw-loading-slot';
    loadingContainer.id = 'bt-cw-loading-slot';
    if (loadingMotion) {
      loadingContainer.appendChild(loadingMotion);
    }

    // R03: Accessible Tabs navigation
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

    var tabButtons = {};
    var panelElements = {};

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

    // R04: Conversation panel (two columns: main + aside)
    var convLayout = document.createElement('div');
    convLayout.className = 'bt-cw-layout';

    var convMain = document.createElement('div');
    convMain.className = 'bt-cw-main';

    if (threadBody) {
      convMain.appendChild(threadBody);
    }
    if (commentOrder) {
      convMain.appendChild(commentOrder);
    }
    if (threadComments) {
      convMain.appendChild(threadComments);
    }

    var convAside = document.createElement('aside');
    convAside.className = 'bt-cw-aside';
    convAside.setAttribute('aria-label', 'Thông số và phân tích phụ');

    if (threadCoverage) {
      convAside.appendChild(threadCoverage);
    }
    if (metrics) {
      convAside.appendChild(metrics);
    }
    if (commentQuality) {
      convAside.appendChild(commentQuality);
    }

    convLayout.appendChild(convMain);
    convLayout.appendChild(convAside);
    panelElements.conversation.appendChild(convLayout);

    // R05: Review panel empty slot for controller
    var reviewSlot = document.createElement('div');
    reviewSlot.className = 'bt-cw-slot bt-cw-review-slot';
    panelElements.review.appendChild(reviewSlot);

    // R06: Analysis panel moves original details.thread-analysis intact
    var analysisSlot = document.createElement('div');
    analysisSlot.className = 'bt-cw-slot bt-cw-analysis-slot';
    if (threadAnalysis) {
      analysisSlot.appendChild(threadAnalysis);
    }
    panelElements.analysis.appendChild(analysisSlot);

    // R07: Properties panel empty slot and guidance about original source/collection
    var propertiesSlot = document.createElement('div');
    propertiesSlot.className = 'bt-cw-slot bt-cw-properties-slot';

    var guidanceCard = document.createElement('section');
    guidanceCard.className = 'bt-cw-guidance-card';
    guidanceCard.setAttribute('aria-label', 'Hướng dẫn thông tin nguồn và thu thập');

    var guidanceHeading = document.createElement('h3');
    guidanceHeading.className = 'bt-cw-guidance-title';
    guidanceHeading.textContent = 'Thông tin nguồn & Thu thập';

    var guidanceDesc = document.createElement('p');
    guidanceDesc.className = 'bt-cw-guidance-desc';
    guidanceDesc.textContent = 'Đối chiếu nguồn gốc, thời gian thu thập và tình trạng dữ liệu trước khi đánh giá phản hồi.';

    var guidanceMetaList = document.createElement('ul');
    guidanceMetaList.className = 'bt-cw-guidance-list';

    var guidanceItems = [
      'Nguồn gốc và liên kết cố định (permalink) của thảo luận.',
      'Mốc thời gian: tạo bài viết, thu thập hệ thống và quan sát nguồn.',
      'Trạng thái sẵn sàng và độ toàn vẹn của nội dung hội thoại.'
    ];
    guidanceItems.forEach(function (text) {
      var li = document.createElement('li');
      li.textContent = text;
      guidanceMetaList.appendChild(li);
    });

    var guidanceHeadRow = document.createElement('div');
    guidanceHeadRow.className = 'd-flex align-items-center gap-2 mb-2';
    var guidanceSym = document.createElement('span');
    guidanceSym.className = 'symbol symbol-35px flex-shrink-0';
    guidanceSym.setAttribute('aria-hidden', 'true');
    var guidanceSymLbl = document.createElement('span');
    guidanceSymLbl.className = 'symbol-label bg-light-info text-info';
    guidanceSymLbl.appendChild(createKiIcon('information-2', 3, 'fs-3 text-info'));
    guidanceSym.appendChild(guidanceSymLbl);
    guidanceHeadRow.appendChild(guidanceSym);
    guidanceHeadRow.appendChild(guidanceHeading);

    guidanceCard.appendChild(guidanceHeadRow);
    guidanceCard.appendChild(guidanceDesc);
    guidanceCard.appendChild(guidanceMetaList);

    panelElements.properties.appendChild(guidanceCard);
    panelElements.properties.appendChild(propertiesSlot);

    // Preserve any remaining pre-existing child nodes in root without dropping or deleting them
    var child = root.firstChild;
    while (child) {
      var next = child.nextSibling;
      if (child !== header && child !== loadingContainer && child !== nav && child !== panelsContainer) {
        convMain.appendChild(child);
      }
      child = next;
    }

    // Assemble components into root
    root.appendChild(header);
    root.appendChild(loadingContainer);
    root.appendChild(nav);
    root.appendChild(panelsContainer);

    // 3. Tab state management
    var currentTabKey = 'conversation';

    function setTab(key) {
      if (!tabButtons[key]) return;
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

      // R06: set open=true on details.thread-analysis when analysis tab selected
      if (key === 'analysis' && threadAnalysis) {
        threadAnalysis.open = true;
      }
    }

    // 4. Keyboard Navigation (Arrow keys, Home, End)
    function onTabKeyDown(e) {
      var keys = ['conversation', 'review', 'analysis', 'properties'];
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
      if (btn && btn.dataset.tabKey) {
        setTab(btn.dataset.tabKey);
      }
    }

    tablist.addEventListener('keydown', onTabKeyDown);
    tablist.addEventListener('click', onTabClick);

    // Initial default tab: conversation
    setTab('conversation');

    // 5. Dispose function (removes own event listeners, preserves all original nodes)
    function dispose() {
      tablist.removeEventListener('keydown', onTabKeyDown);
      tablist.removeEventListener('click', onTabClick);

      if (root.__btWorkspaceView === api) {
        delete root.__btWorkspaceView;
      }
      root.classList.remove('bt-conversation-workspace');
    }

    var api = {
      setTab: setTab,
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
