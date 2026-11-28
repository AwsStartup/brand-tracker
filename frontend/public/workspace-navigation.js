/**
 * BrandTracker Workspace Navigation — Batch 03 UI Consolidation (Repair 03)
 * Implements 8 repair items:
 * 1. Header CRM: h1.crm-heading / #crm-workspace-title selector; accurate metadata subtitle (no fake keyword config UI);
 *    syncs on CRM async container injection without text mutation loops.
 * 2. Keyboard navigation: regular reachable anchors in nav (no role=tablist/tab/aria-selected/tabindex=-1);
 *    uses aria-current="page"; data-nav for primary context routes, data-route for child routes;
 *    stopPropagation prevents double showPage dispatch from document delegation while keeping Ctrl/Cmd-click.
 * 3. Authoritative route source: reads document.body.dataset.workspaceRoute before location.hash.
 * 4. Enter / submit: intercepts implicit submit strictly from text/search/url inputs; leaves checkboxes/buttons/summary
 *    alone; uses submit capture + stopImmediatePropagation for requestSubmit() without modifying form.onsubmit.
 * 5. Hidden / mode states: hides native options in analysis mode; respects hidden on live output; CSS handles mode separation
 *    without forcing hidden on outputs managed by other modules.
 * 6. Synthesized result CTA: uses the live result event and the rendered answer node to retain provenance;
 *    badge displays "AI ĐÃ TỔNG HỢP" if calls > 0, otherwise "TỔNG HỢP SẴN SÀNG"; CTA label "Xem kết quả phân tích →".
 * 7. Message and workflow clarity: distinct query placeholders/eyebrows; clean empty-collected state.
 * 8. Lifecycle & tokens: Twenty / Apple foundations, light/dark/390/768/1440, bounded observer, reduced motion.
 */
(() => {
  'use strict';

  let isSyncing = false;
  let formListenersBound = false;
  let lastLiveAnswer = null;
  let lastLiveAnswerNode = null;
  let observer = null;
  let debounceTimer = null;

  // Icon SVG helper for context tabs (minimal, clean line icons)
  function tabIconSvg(name) {
    const icons = {
      radar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M12 2a10 10 0 0 1 10 10"></path><path d="M12 12l5-5"></path></svg>',
      plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>',
      layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>',
      database: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path></svg>',
      users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>',
      search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>',
      file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>',
      network: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>'
    };
    return icons[name] || '';
  }

  /**
   * Item 3: Authoritative route resolution
   * document.body.dataset.workspaceRoute is authoritative (placed after auth/route guards).
   */
  function resolveCurrentRoute() {
    const authoritativeRoute = document.body.dataset.workspaceRoute;
    if (authoritativeRoute && window.BrandTrackerRoutes?.resolve) {
      return window.BrandTrackerRoutes.resolve(authoritativeRoute);
    }
    if (window.BrandTrackerRoutes?.resolve) {
      const hash = window.location.hash.replace(/^#/, '');
      return window.BrandTrackerRoutes.resolve(hash || 'brands');
    }
    const section = document.body.dataset.workspaceSection || 'brands';
    const mode = document.body.dataset.workspaceMode || 'brands';
    return {
      route: authoritativeRoute || window.location.hash.replace(/^#/, '') || 'brands',
      page: section === 'cases' || section === 'brands' ? 'crm' : 'explore',
      section,
      title: 'BrandTracker',
      mode
    };
  }

  /**
   * Item 2: Keyboard navigation & Accessible Context Navigation
   * Regular reachable <a> elements in <nav>; NO role="tablist", NO role="tab", NO aria-selected, NO tabindex="-1".
   * Primary route names (research, explore) use data-context-route to prevent collision with #workspace-primary-nav [data-route].
   * Child routes (collect, collected, graph, problems, sources, audiences) use data-route.
   * Primary context links have no data-nav, so modified clicks keep native browser behavior.
   */
  function renderContextNav(routeInfo) {
    const mount = document.getElementById('workspace-context-nav');
    if (!mount) return;

    const section = routeInfo.section;
    const currentRoute = routeInfo.route;

    // Only collection and analysis have context route groups
    if (section !== 'collection' && section !== 'analysis') {
      mount.hidden = true;
      mount.replaceChildren();
      return;
    }

    const session = window.businessSession;
    const isAdminOrNoAccount = !session?.enabled || session?.user?.role === 'Admin';
    const features = window.BrandTrackerFeatures;
    const catalogLoaded = Boolean(features?.isLoaded?.());
    const allowFeat = (key) => !catalogLoaded || features.isVisible(key);

    let tabs = [];
    if (section === 'collection') {
      tabs = [
        { route: 'research', label: 'Thu thập tự động', icon: 'radar', isPrimary: true },
        { route: 'collect', label: 'Thu thập thủ công', icon: 'plus', isPrimary: false }
      ];
      if (allowFeat('nav.collectedRaw')) {
        tabs.push({ route: 'collected', label: 'Kết quả thu thập', icon: 'layers', isPrimary: false });
      }
      if (session?.enabled === false && allowFeat('nav.audiencesAndSources')) {
        tabs.push({ route: 'sources', label: 'Kỹ thuật nguồn', icon: 'database', isPrimary: false });
      }
      if (isAdminOrNoAccount && allowFeat('nav.audiencesAndSources')) {
        tabs.push({ route: 'audiences', label: 'Nhóm cộng đồng', icon: 'users', isPrimary: false });
      }
    } else if (section === 'analysis') {
      tabs = [
        { route: 'explore', label: 'Phân tích', icon: 'search', isPrimary: true },
        { route: 'problems', label: 'Kết quả phân tích', icon: 'file', isPrimary: false }
      ];
      if (allowFeat('nav.evidenceGraph')) {
        tabs.push({ route: 'graph', label: 'Đồ thị', icon: 'network', isPrimary: false });
      }
    }

    mount.hidden = false;

    // Build or update tabs container — standard nav links container
    let inner = mount.querySelector('.workspace-context-inner');
    if (!inner) {
      inner = document.createElement('div');
      inner.className = 'workspace-context-inner';
      mount.appendChild(inner);
    }

    // Check if we can reuse existing links or rebuild
    const existingLinks = [...inner.querySelectorAll('.workspace-context-tab')];
    const existingRoutes = existingLinks.map(l => l.dataset.route || l.dataset.contextRoute).join(',');
    const targetRoutes = tabs.map(t => t.route).join(',');

    if (existingRoutes !== targetRoutes) {
      inner.replaceChildren();
      for (const tab of tabs) {
        const link = document.createElement('a');
        link.href = '/' + tab.route;
        if (tab.isPrimary) {
          link.dataset.contextRoute = tab.route;
        } else {
          link.dataset.route = tab.route;
        }
        link.className = 'workspace-context-tab';
        // Normal reachable anchor: no role="tab", no tabindex="-1"
        link.innerHTML = `${tabIconSvg(tab.icon)}<span>${tab.label}</span>`;
        link.addEventListener('click', (e) => {
          // Allow normal new-tab behavior for Ctrl/Cmd/Shift/Alt or non-left clicks
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation(); // Avoid double dispatch by document delegation in ui.js
          window.showPage?.(tab.route);
        });
        inner.appendChild(link);
      }
    }

    // Update active states
    inner.querySelectorAll('.workspace-context-tab').forEach(link => {
      const targetRoute = link.dataset.route || link.dataset.contextRoute;
      const isCurrent = targetRoute === currentRoute;
      if (isCurrent) {
        link.setAttribute('aria-current', 'page');
        link.classList.add('is-active');
      } else {
        link.removeAttribute('aria-current');
        link.classList.remove('is-active');
      }
    });
  }

  /**
   * Item 7: Workspace Headings & Help Labels
   * Clear, distinct workflow headings; preserves DOM IDs; never renders fake KPIs or unverified claims.
   */
  function syncHeadingsAndHelp(routeInfo) {
    const mode = routeInfo.mode;
    const resultsHeading = document.querySelector('#discovery .results-heading');
    if (resultsHeading) resultsHeading.textContent = mode === 'collected' ? 'Kết quả thu thập' : 'Kết quả phân tích';

    // Explore / Collect page view
    const exploreHero = document.querySelector('section.hero.page-view[data-page="explore"]');
    if (exploreHero) {
      const eyebrow = exploreHero.querySelector('.eyebrow');
      const h1 = exploreHero.querySelector('h1');
      const desc = exploreHero.querySelector('.hero-description');

      if (mode === 'collect') {
        if (eyebrow) eyebrow.textContent = 'THU THẬP PHẢN HỒI';
        if (h1) h1.textContent = 'Thu thập phản hồi thương hiệu';
        if (desc) desc.textContent = 'Tìm kiếm trực tiếp trên các nền tảng mạng xã hội, tải bài viết và phản hồi theo đối tượng thương hiệu.';
      } else if (mode === 'analysis') {
        if (eyebrow) eyebrow.textContent = 'PHÂN TÍCH PHẢN HỒI';
        if (h1) h1.textContent = 'Theo dõi vấn đề. Cải thiện thương hiệu.';
        if (desc) desc.textContent = 'Thu gom phản hồi về thương hiệu, doanh nghiệp và cá nhân có thương hiệu. Đối chiếu bằng chứng và đề xuất hướng giải quyết.';
      }
    }

    // Query input placeholder & form mode eyebrow
    const queryInput = document.getElementById('discovery-query');
    const formEyebrow = document.querySelector('#discovery-form .research-modes .eyebrow');
    if (mode === 'collect') {
      if (queryInput) queryInput.placeholder = 'Nhập từ khóa hoặc câu hỏi cần tìm kiếm trực tiếp trên mạng xã hội…';
      if (formEyebrow) formEyebrow.textContent = 'THU THẬP PHẢN HỒI TRỰC TIẾP';
    } else if (mode === 'analysis') {
      if (queryInput) queryInput.placeholder = 'Thương hiệu này đang gặp vấn đề gì và nên cải thiện như thế nào?';
      if (formEyebrow) formEyebrow.textContent = 'THEO DÕI VẤN ĐỀ THƯƠNG HIỆU';
    }

    // Problems / Collected page view
    const problemsSection = document.querySelector('section.page-view[data-page="problems"]');
    if (problemsSection) {
      const insightEyebrow = problemsSection.querySelector('.insight-summary .eyebrow');
      const resultTabsH2 = problemsSection.querySelector('.section-title.result-tabs h2');
      const placeholderTitle = document.getElementById('discovery-title');
      const hasPlaceholderTitle = placeholderTitle && ['Từ câu hỏi đến vấn đề thực tế', 'Kết quả thu thập trực tiếp', 'Phân tích phản hồi đã thu thập'].includes(placeholderTitle.textContent);

      if (mode === 'collected') {
        if (insightEyebrow) insightEyebrow.textContent = 'TIẾN ĐỘ THU THẬP';
        if (resultTabsH2) resultTabsH2.textContent = 'Kết quả thu thập';

        const titleEl = document.getElementById('discovery-title');
        if (titleEl && hasPlaceholderTitle) {
          titleEl.textContent = 'Kết quả thu thập trực tiếp';
        }
        const statusEl = document.getElementById('discovery-status');
        if (statusEl && statusEl.textContent.startsWith('Nhập câu hỏi')) {
          statusEl.textContent = 'Xem tiến độ và các bài viết, bình luận đã tải từ các nền tảng.';
        }
      } else if (mode === 'analysis-results') {
        if (hasPlaceholderTitle) placeholderTitle.textContent = 'Phân tích phản hồi đã thu thập';
        if (insightEyebrow) insightEyebrow.textContent = '✧ KHÁM PHÁ CÓ BẰNG CHỨNG';
        if (resultTabsH2) resultTabsH2.textContent = 'Kết quả phân tích';
      }
    }

    // Conversations page view
    const convSection = document.querySelector('section.page-view[data-page="conversations"]');
    if (convSection) {
      const convEyebrow = convSection.querySelector('.page-heading .eyebrow');
      const convH1 = convSection.querySelector('.page-heading h1');
      const convP = convSection.querySelector('.page-heading p');
      if (convEyebrow) convEyebrow.textContent = 'THƯ VIỆN PHẢN HỒI';
      if (convH1) convH1.textContent = 'Thư viện phản hồi';
      if (convP) convP.textContent = 'Xem danh sách bài viết và phản hồi đã thu thập. Mở bài viết để đọc chi tiết và đối chiếu.';
    }
  }

  /**
   * Item 4: Enter / Submit Form Handling
   * Intercepts implicit Enter submit strictly from text/search/url inputs;
   * does not intercept Enter on buttons, checkboxes, selects, summaries, or textareas.
   * Intercepts submit in collect mode with capture + stopImmediatePropagation without touching form.onsubmit.
   */
  function syncFormMode(routeInfo) {
    const form = document.getElementById('discovery-form');
    if (!form) return;

    const mode = routeInfo.mode;

    // Ensure polite mode hint element exists
    let hint = document.getElementById('workspace-form-mode-hint');
    if (!hint) {
      hint = document.createElement('div');
      hint.id = 'workspace-form-mode-hint';
      hint.className = 'workspace-mode-hint';
      hint.setAttribute('role', 'status');
      hint.setAttribute('aria-live', 'polite');
      form.prepend(hint);
    }

    if (mode === 'collect') {
      hint.textContent = 'Chế độ: Thu thập trực tiếp trên các nền tảng mạng xã hội';
      const liveOptions = form.querySelector('.live-research-options');
      if (liveOptions && !liveOptions.open) {
        liveOptions.open = true;
        liveOptions.dispatchEvent(new Event('toggle'));
      }
    } else if (mode === 'analysis' || mode === 'analysis-results') {
      // Item 5: hide native options in analysis mode even if open or pending
      hint.textContent = 'Chế độ: Phân tích & tổng hợp từ kho hội thoại';
      const liveOptions = form.querySelector('.live-research-options');
      if (liveOptions && liveOptions.open) {
        liveOptions.open = false;
      }
    }

    // Bind Enter capture & submit interception once with capture + stopImmediatePropagation
    if (!formListenersBound) {
      formListenersBound = true;

      // Keydown capture to intercept Enter strictly from text/search/url input fields
      form.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          const currentMode = document.body.dataset.workspaceMode;
          if (currentMode === 'collect') {
            const target = e.target;
            // Only intercept implicit submit from single-line text/search/url inputs
            const isTextInput = target && target.tagName === 'INPUT' && ['text', 'search', 'url', ''].includes((target.type || '').toLowerCase());
            if (!isTextInput) return;

            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            lastLiveAnswer = null;
            const launchBtn = document.getElementById('live-search-start');
            if (launchBtn && !launchBtn.disabled) {
              launchBtn.click();
            }
          }
        }
      }, true);

      // Submit capture to stop corpus submit handler (form.onsubmit) from running in collect mode
      form.addEventListener('submit', (e) => {
        const currentMode = document.body.dataset.workspaceMode;
        if (currentMode === 'collect') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          lastLiveAnswer = null;
          const launchBtn = document.getElementById('live-search-start');
          if (launchBtn && !launchBtn.disabled) {
            launchBtn.click();
          }
        }
      }, true);
    }
  }

  /**
   * Item 6: Show CTA banner in collected mode when AI synthesized answer is available
   * Badge displays "AI ĐÃ TỔNG HỢP" if calls > 0, otherwise "TỔNG HỢP SẴN SÀNG".
   * CTA button text: "Xem kết quả phân tích →".
   */
  function showLiveAnswerBanner(answer) {
    let banner = document.getElementById('workspace-live-answer-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'workspace-live-answer-banner';
      banner.className = 'workspace-live-answer-banner';
      banner.setAttribute('role', 'region');
      banner.setAttribute('aria-label', 'Kết quả tổng hợp từ bài viết vừa thu thập');
      banner.innerHTML = `
        <div class="workspace-live-answer-info">
          <span class="workspace-live-answer-badge"></span>
          <strong>Đã hoàn thành phân tích từ các phản hồi vừa thu thập</strong>
          <p>Bản đánh giá vấn đề và bằng chứng trích dẫn đã sẵn sàng để đối chiếu.</p>
        </div>
        <a href="/problems" data-route="problems" class="workspace-live-answer-btn">Xem kết quả phân tích →</a>
      `;
      const btn = banner.querySelector('.workspace-live-answer-btn');
      if (btn) {
        btn.addEventListener('click', (e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          window.showPage?.('problems');
        });
      }
    }
    const isAi = (answer?.usage?.calls || 0) > 0;
    const badge = banner.querySelector('.workspace-live-answer-badge');
    if (badge) {
      badge.textContent = isAi ? 'AI ĐÃ TỔNG HỢP' : 'TỔNG HỢP SẴN SÀNG';
    }
    banner.hidden = false;
    const liveOutput = document.querySelector('.live-research-output');
    if (liveOutput) {
      liveOutput.prepend(banner);
    }
  }

  /**
   * Item 5: Output Separation
   * Respects [hidden]; CSS handles mode visibility without forcing .hidden properties on external modules.
   */
  function syncOutputSeparation(routeInfo) {
    const route = routeInfo.route;
    const mode = routeInfo.mode;
    const problemsView = document.querySelector('section.page-view[data-page="problems"]');
    if (!problemsView || problemsView.hidden) return;

    let emptyPlaceholder = document.getElementById('workspace-empty-collected');
    invalidateStaleLiveAnswer();

    if (route === 'collected' || mode === 'collected') {
      if (lastLiveAnswer) {
        showLiveAnswerBanner(lastLiveAnswer);
      }
      const liveOutput = document.querySelector('.live-research-output');
      const hasLiveContent = liveOutput && liveOutput.children.length > 0;
      if (!hasLiveContent) {
        if (!emptyPlaceholder) {
          emptyPlaceholder = document.createElement('div');
          emptyPlaceholder.id = 'workspace-empty-collected';
          emptyPlaceholder.className = 'workspace-empty-collected';
          emptyPlaceholder.innerHTML = `
            <h3>Chưa có dữ liệu thu thập trực tiếp</h3>
            <p>Chưa có lượt tìm kiếm trực tiếp nào được chạy trong phiên này. Mở Thu thập mới để tìm bài viết và bình luận trên mạng xã hội.</p>
            <a href="/collect" data-route="collect" class="workspace-empty-action">Mở Thu thập mới →</a>
          `;
          const actionBtn = emptyPlaceholder.querySelector('.workspace-empty-action');
          if (actionBtn) {
            actionBtn.addEventListener('click', (e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              e.stopPropagation();
              window.showPage?.('collect');
            });
          }
          const corpusResults = document.getElementById('discovery-results');
          if (corpusResults) {
            corpusResults.before(emptyPlaceholder);
          }
        }
        emptyPlaceholder.hidden = false;
      } else if (emptyPlaceholder) {
        emptyPlaceholder.hidden = true;
      }
    } else if (route === 'problems' || mode === 'analysis-results') {
      if (emptyPlaceholder) emptyPlaceholder.hidden = true;
    }
  }

  // The shared analysis outlet can be replaced by another run. Never link that
  // unrelated answer from a previous collection's result card.
  function invalidateStaleLiveAnswer() {
    if (lastLiveAnswer && document.querySelector('#discovery-results .research-answer-lead') !== lastLiveAnswerNode) {
      lastLiveAnswer = null;
      lastLiveAnswerNode = null;
      document.getElementById('workspace-live-answer-banner')?.remove();
    }
  }

  /**
   * Item 1: CRM Presentation Specialization
   * Selector: h1.crm-heading or #crm-workspace-title.
   * Subtitle accurately describes metadata (no claim about non-existent keyword UI).
   */
  function syncCrmPresentation(routeInfo) {
    const section = routeInfo.section;
    const crmWorkspace = document.getElementById('crm-workspace');
    if (!crmWorkspace) return;

    // Item 1: actual markup is h1.crm-heading or #crm-workspace-title
    const heading = crmWorkspace.querySelector('h1.crm-heading, #crm-workspace-title, .crm-heading');
    const subtitle = crmWorkspace.querySelector('.crm-subtitle');
    const summaryStrip = document.getElementById('crm-summary-strip');
    const tabBrands = document.getElementById('crm-tab-brands');
    const tabCases = document.getElementById('crm-tab-cases');
    const viewBrands = document.getElementById('crm-view-brands');
    const viewCases = document.getElementById('crm-view-cases');

    if (section === 'brands') {
      if (heading) heading.textContent = 'Danh bạ thương hiệu';
      if (subtitle) subtitle.textContent = 'Danh bạ và hồ sơ đối tượng thương hiệu';
      if (summaryStrip) summaryStrip.hidden = true;
      if (viewBrands) viewBrands.hidden = false;
      if (viewCases) viewCases.hidden = true;
      if (tabBrands) {
        tabBrands.classList.add('is-active');
        tabBrands.setAttribute('aria-selected', 'true');
      }
      if (tabCases) {
        tabCases.classList.remove('is-active');
        tabCases.setAttribute('aria-selected', 'false');
      }
    } else if (section === 'cases') {
      if (heading) heading.textContent = 'Vấn đề & hành động';
      if (subtitle) subtitle.textContent = 'Hồ sơ và xử lý vấn đề thương hiệu';
      if (summaryStrip) summaryStrip.hidden = false;
      if (viewCases) viewCases.hidden = false;
      if (viewBrands) viewBrands.hidden = true;
      if (tabCases) {
        tabCases.classList.add('is-active');
        tabCases.setAttribute('aria-selected', 'true');
      }
      if (tabBrands) {
        tabBrands.classList.remove('is-active');
        tabBrands.setAttribute('aria-selected', 'false');
      }
    }
  }

  /**
   * Master sync function
   */
  function syncAll(providedRouteInfo) {
    if (isSyncing) return;
    isSyncing = true;
    try {
      const routeInfo = providedRouteInfo || resolveCurrentRoute();
      renderContextNav(routeInfo);
      syncHeadingsAndHelp(routeInfo);
      syncFormMode(routeInfo);
      syncOutputSeparation(routeInfo);
      syncCrmPresentation(routeInfo);
    } finally {
      isSyncing = false;
    }
  }

  function scheduleSync() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => syncAll(), 25);
  }

  /**
   * Task 8: Lifecycle & Integration
   */
  function init() {
    syncAll();

    window.addEventListener('brandtracker:page', (e) => {
      syncAll(e.detail);
    });

    window.addEventListener('brandtracker:workspace-context', () => {
      scheduleSync();
    });

    window.addEventListener('brandtracker:session-changed', () => {
      scheduleSync();
    });

    window.addEventListener('brandtracker:workspace-context', () => {
      syncAll();
    });

    window.addEventListener('brandtracker:session-changed', () => {
      syncAll();
    });

    window.addEventListener('brandtracker:workspace-context', () => {
      scheduleSync();
    });

    window.addEventListener('brandtracker:session-changed', () => {
      scheduleSync();
    });

    window.addEventListener('hashchange', () => {
      scheduleSync();
    });

    window.addEventListener('popstate', () => {
      scheduleSync();
    });

    window.addEventListener('brandtracker:feature-catalog-changed', () => {
      scheduleSync();
    });

    window.addEventListener('brandtracker:mode-change', () => {
      scheduleSync();
    });

    window.addEventListener('research-answer-rendered', invalidateStaleLiveAnswer);
    window.addEventListener('brandtracker:live-result-rendered', (e) => {
      lastLiveAnswer = e.detail.answer;
      lastLiveAnswerNode = lastLiveAnswer ? document.querySelector('#discovery-results .research-answer-lead') : null;
      const mode = document.body.dataset.workspaceMode;
      if (mode === 'collected' && lastLiveAnswer) {
        showLiveAnswerBanner(lastLiveAnswer);
      } else if (!lastLiveAnswer) {
        document.getElementById('workspace-live-answer-banner')?.remove();
      }
      syncOutputSeparation(resolveCurrentRoute());
    });

    // Item 1: Bounded MutationObserver — only triggers on structural container additions (no text loops)
    const mainEl = document.getElementById('main');
    if (mainEl && window.MutationObserver) {
      observer = new MutationObserver((mutations) => {
        if (isSyncing) return;
        let shouldSync = false;
        for (const m of mutations) {
          if (m.type === 'childList') {
            for (const node of m.addedNodes) {
              if (node.nodeType === 1) {
                const el = node;
                if (el.classList?.contains('crm-container') ||
                    el.classList?.contains('crm-header') ||
                    el.classList?.contains('live-research-options') ||
                    el.classList?.contains('live-research-output') ||
                    el.id === 'crm-workspace' ||
                    el.id === 'discovery-form' ||
                    el.querySelector?.('#discovery-form, .crm-container, .live-research-options')) {
                  shouldSync = true;
                  break;
                }
              }
            }
          }
          if (shouldSync) break;
        }
        if (shouldSync) scheduleSync();
      });

      observer.observe(mainEl, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
