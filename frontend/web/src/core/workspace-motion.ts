/* BrandTracker Workspace Motion — UI-05 Presentation-Only Motion API
   IIFE export: window.BrandTrackerMotion = { begin, reveal, disposeAll }
   Design intent: Restrained presentation motion for observed progress and non-blocking entry transitions.
   No synthetic progress percentage, no artificial timers, no extra fetch/polling.
*/
((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrandTrackerMotion = api;
})(typeof window !== 'undefined' ? window : globalThis, () => {
  'use strict';

  const activeSessionsByHost = new Map();
  const allSessions = new Set();
  const activeReveals = new Set();

  function isReduced() {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function resolveElement(target) {
    if (!target) return null;
    if (typeof target === 'string') {
      return typeof document !== 'undefined' ? document.querySelector(target) : null;
    }
    if (typeof Element !== 'undefined' && target instanceof Element) {
      return target;
    }
    return null;
  }

  function getCurrentActor() {
    return (typeof window !== 'undefined' && window.businessSession?.user?.id) || null;
  }

  function getCurrentRoute() {
    return (typeof document !== 'undefined' && document.body.dataset.workspaceRoute) || null;
  }

  function cancelAllReveals() {
    for (const item of activeReveals) {
      if (item && typeof item.anim?.cancel === 'function') {
        item.anim.cancel();
      }
    }
    activeReveals.clear();
  }

  /**
   * begin(host, { title, description, kind })
   * Injects exactly one .wm-operation into host with indeterminate indicator and 3 skeleton lines.
   * Auto-disposes any previous session (active or finished) on the same host.
   */
  function begin(host, { title = 'Đang tải dữ liệu…', description = '', kind = 'operation' } = {}) {
    const hostEl = resolveElement(host);
    if (!hostEl || typeof document === 'undefined') {
      return { finish: () => {}, dispose: () => {} };
    }

    // Auto-dispose any prior session occupying the same host, active or terminal
    for (const s of [...allSessions]) {
      if (s.host === hostEl) {
        s.dispose();
      }
    }
    if (activeSessionsByHost.has(hostEl)) {
      activeSessionsByHost.get(hostEl).dispose();
    }
    // Idempotent DOM safeguard: remove any leftover operations
    hostEl.querySelectorAll('.wm-operation').forEach(el => el.remove());

    const sessionActor = getCurrentActor();
    const sessionRoute = getCurrentRoute();

    const root = document.createElement('div');
    root.className = 'wm-operation';
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
    root.setAttribute('aria-busy', 'true');
    root.dataset.kind = String(kind);
    root.dataset.motion = isReduced() ? 'paused' : 'running';

    const head = document.createElement('div');
    head.className = 'wm-operation-head';

    const indicator = document.createElement('div');
    indicator.className = 'wm-indicator';
    indicator.setAttribute('aria-hidden', 'true');

    const statusIcon = document.createElement('div');
    statusIcon.className = 'wm-status-icon';
    statusIcon.setAttribute('aria-hidden', 'true');

    const textWrap = document.createElement('div');
    textWrap.className = 'wm-text';

    const titleEl = document.createElement('div');
    titleEl.className = 'wm-title';
    titleEl.textContent = title;
    textWrap.appendChild(titleEl);

    if (description) {
      const descEl = document.createElement('div');
      descEl.className = 'wm-desc';
      descEl.textContent = description;
      textWrap.appendChild(descEl);
    }

    head.appendChild(indicator);
    head.appendChild(statusIcon);
    head.appendChild(textWrap);
    root.appendChild(head);

    const skeletons = document.createElement('div');
    skeletons.className = 'wm-skeletons';
    skeletons.setAttribute('aria-hidden', 'true');

    for (let i = 0; i < 3; i++) {
      const line = document.createElement('div');
      line.className = i === 2 ? 'wm-skeleton-line wm-skeleton-short' : 'wm-skeleton-line';
      skeletons.appendChild(line);
    }
    root.appendChild(skeletons);

    hostEl.appendChild(root);

    let isBusy = true;
    let isDisposed = false;
    let isVisible = true;
    let observer = null;

    function sync() {
      if (isDisposed || !isBusy) return;
      const isDocHidden = typeof document !== 'undefined' && document.hidden;
      const running = isVisible && !isDocHidden && !isReduced();
      root.dataset.motion = running ? 'running' : 'paused';

      const animTargets = root.querySelectorAll('.wm-indicator, .wm-skeleton-line');
      animTargets.forEach(node => {
        const anims = node.getAnimations ? node.getAnimations() : [];
        anims.forEach(a => {
          if (running) {
            if (a.playState === 'paused') {
              a.play();
            }
          } else {
            if (a.playState === 'running') {
              a.pause();
            }
          }
        });
      });
    }

    if (typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(entries => {
        if (!entries[0]) return;
        isVisible = entries[0].isIntersecting;
        sync();
      });
      observer.observe(root);
    }

    // Immediately sync in case document is already hidden on creation
    sync();

    function finish({ state = 'complete', title: finalTitle }: Record<string, any> = {}) {
      if (isDisposed) return;
      isBusy = false;

      const validStates = ['complete', 'error', 'cancelled'];
      const resolvedState = validStates.includes(state) ? state : 'complete';

      root.setAttribute('aria-busy', 'false');
      root.dataset.motion = 'paused';
      root.dataset.state = resolvedState;

      if (observer) {
        observer.disconnect();
        observer = null;
      }

      // Remove skeleton nodes completely
      if (skeletons.parentNode) {
        skeletons.remove();
      }

      // Cancel indicator animations without recreating or re-pausing
      root.querySelectorAll('.wm-indicator').forEach(node => {
        const anims = node.getAnimations ? node.getAnimations() : [];
        anims.forEach(a => {
          a.cancel();
        });
      });

      if (resolvedState === 'complete') {
        statusIcon.textContent = '✓';
      } else if (resolvedState === 'error') {
        statusIcon.textContent = '✕';
      } else if (resolvedState === 'cancelled') {
        statusIcon.textContent = '–';
      }

      if (finalTitle) {
        titleEl.textContent = finalTitle;
      }
      // Note: activeSessionsByHost retains this host until dispose() so subsequent begin() disposes this session
    }

    function dispose() {
      if (isDisposed) return;
      isDisposed = true;
      isBusy = false;

      if (observer) {
        observer.disconnect();
        observer = null;
      }

      root.querySelectorAll('.wm-indicator, .wm-skeleton-line').forEach(node => {
        const anims = node.getAnimations ? node.getAnimations() : [];
        anims.forEach(a => {
          a.cancel();
        });
      });

      if (root.parentNode) {
        root.remove();
      }

      if (activeSessionsByHost.get(hostEl) === session) {
        activeSessionsByHost.delete(hostEl);
      }
      allSessions.delete(session);
    }

    const session = {
      root,
      host: hostEl,
      actor: sessionActor,
      route: sessionRoute,
      finish,
      dispose,
      sync,
      get disposed() {
        return isDisposed;
      },
      get busy() {
        return isBusy;
      }
    };

    activeSessionsByHost.set(hostEl, session);
    allSessions.add(session);

    return { finish, dispose };
  }

  /**
   * reveal(target)
   * Non-blocking entry transition: 180–220ms (200ms), translation <= 4px (4px).
   * Uses managed WAAPI handles. Cancelling preserves visible content without hiding.
   */
  function reveal(target) {
    const el = resolveElement(target);
    if (!el || el.hidden) return;

    if (isReduced()) {
      return;
    }

    if (typeof el.animate === 'function') {
      // Cancel previous reveal on same element
      for (const item of activeReveals) {
        if (item.el === el) {
          item.anim.cancel();
          activeReveals.delete(item);
        }
      }

      const anim = el.animate(
        [
          { transform: 'translateY(4px)', opacity: 0.92 },
          { transform: 'translateY(0)', opacity: 1 }
        ],
        {
          duration: 200,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          fill: 'none'
        }
      );

      const handle = { el, anim };
      activeReveals.add(handle);

      const cleanup = () => {
        activeReveals.delete(handle);
      };
      anim.onfinish = cleanup;
      anim.oncancel = cleanup;
    }
  }

  /**
   * disposeAll()
   * Cleans up all active/terminal sessions, observers, reveal animations, and injected DOM.
   */
  function disposeAll() {
    cancelAllReveals();
    for (const session of [...allSessions]) {
      session.dispose();
    }
    activeSessionsByHost.clear();
    allSessions.clear();
  }

  // Lifecycle listeners
  if (typeof window !== 'undefined') {
    // Page navigation listener: dispose sessions with changed route/actor or in hidden views
    window.addEventListener('brandtracker:page', event => {
      cancelAllReveals();

      const currentActor = getCurrentActor();
      const currentRoute = event.detail?.route || event.detail?.name || getCurrentRoute();

      for (const session of [...allSessions]) {
        // Actor transition comparison: member->null, null->member, or memberA->memberB
        const isStaleActor = session.actor !== currentActor;
        const isStaleRoute = session.route && currentRoute && session.route !== currentRoute;
        const isDisconnected = !session.root.isConnected;
        const isHiddenPage = Boolean(session.root.closest('.page-view[hidden]'));

        if (isStaleActor || isStaleRoute || isDisconnected || isHiddenPage) {
          session.dispose();
        }
      }

      // Reveal existing header in the newly active page view (header only, not whole page)
      const pageName = event.detail?.name || event.detail?.page;
      if (pageName && typeof document !== 'undefined') {
        const pageView = document.querySelector(
          `.page-view[data-page="${pageName}"]:not([hidden])`
        );
        if (pageView) {
          const header = pageView.querySelector('.page-heading, .hero, .business-heading');
          if (header) {
            reveal(header);
          }
        }
      }
    });

    // Visibility listener: pause animations when backgrounded
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          cancelAllReveals();
        }
        for (const session of allSessions) {
          session.sync();
        }
      });
    }

    // Reduced motion listener: cancel ongoing reveals and sync sessions
    if (typeof window.matchMedia === 'function') {
      const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (typeof motionQuery.addEventListener === 'function') {
        motionQuery.addEventListener('change', () => {
          if (isReduced()) {
            cancelAllReveals();
          }
          for (const session of allSessions) {
            session.sync();
          }
        });
      }
    }
  }

  return Object.freeze({
    begin,
    reveal,
    disposeAll
  });
});
