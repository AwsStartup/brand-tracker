/* Reactive query invalidation & Server-Sent Events sync — eliminates manual F5 reloads. */
(() => {
  'use strict';

  const dirty = new Set();
  const lastFetched = new Map();
  let sse = null;
  let sseConnectedUser = null;
  let revalidating = false;

  function markFresh(scope) {
    dirty.delete(scope);
    lastFetched.set(scope, Date.now());
  }

  function flagDirty(...scopes) {
    for (const s of scopes) dirty.add(s);
  }

  function markDirty(...scopes) {
    flagDirty(...scopes);
    scheduleActiveViewRefresh();
  }

  function invalidateForMutation(path, method) {
    if (!method || ['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) return;
    const currentPage = window.BrandTrackerRoutes?.resolve(document.body.dataset.workspaceRoute || 'brands')?.page;
    const addOther = (...scopes) => {
      for (const s of scopes) {
        if (s === 'admin' && currentPage === 'admin') continue;
        if (s === 'crm' && currentPage === 'crm') continue;
        dirty.add(s);
      }
    };
    if (path.startsWith('/api/sources/') || path.startsWith('/api/runs') || path.startsWith('/api/imports/') || path === '/api/demo/seed' || path.startsWith('/api/research/live')) {
      addOther('conversations', 'status', 'runs', 'research');
    } else if (path.startsWith('/api/schedules') || path.startsWith('/api/collection/schedules')) {
      addOther('schedules', 'runs');
    } else if (path.startsWith('/api/crm/intakes')) {
      addOther('crm', 'conversations');
    } else if (path.startsWith('/api/crm/')) {
      addOther('crm');
    } else if (path.startsWith('/api/threads/') && path.includes('/review')) {
      addOther('conversations');
    } else if (path.startsWith('/api/account/research-topics')) {
      addOther('research');
    } else if (path.startsWith('/api/billing/')) {
      addOther('account', 'plans', 'orders', 'admin');
    } else if (path.startsWith('/api/admin/')) {
      addOther('admin', 'status', 'plans');
    }
  }

  async function refreshActiveRoute(routeInfo) {
    if (revalidating) return;
    const session = window.businessSession;
    if (session?.enabled && !session?.user && !['account', 'pricing', 'landing'].includes(routeInfo.page)) return;

    revalidating = true;
    try {
      const page = routeInfo.page;
      const tasks = [];

      if ((page === 'conversations' || page === 'explore') && dirty.has('conversations') && typeof window.search === 'function') {
        markFresh('conversations');
        tasks.push(window.search().catch(() => {}));
      }
      if ((page === 'explore' || page === 'sources') && dirty.has('status') && typeof window.status === 'function') {
        markFresh('status');
        tasks.push(window.status().catch(() => {}));
      }
      if (page === 'sources' && (!session?.enabled || session?.user?.role === 'Admin')) {
        if (dirty.has('runs') && typeof window.refreshRuns === 'function') {
          markFresh('runs');
          tasks.push(window.refreshRuns().catch(() => {}));
        }
        if (dirty.has('schedules') && typeof window.loadSchedules === 'function') {
          markFresh('schedules');
          tasks.push(window.loadSchedules().catch(() => {}));
        }
      }
      if (page === 'research' && dirty.has('research') && typeof window.loadResearch === 'function') {
        markFresh('research');
        tasks.push(window.loadResearch().catch(() => {}));
      }
      if (page === 'crm' && dirty.has('crm') && window.BrandTrackerCrm?.reload) {
        markFresh('crm');
        tasks.push(Promise.resolve(window.BrandTrackerCrm.reload()).catch(() => {}));
      }
      if ((page === 'dashboard' || page === 'launcher') && dirty.size > 0 && window.BrandTrackerDemo10Dashboard?.reload) {
        dirty.delete('crm');
        dirty.delete('conversations');
        tasks.push(Promise.resolve(window.BrandTrackerDemo10Dashboard.reload()).catch(() => {}));
      }
      if (page === 'admin' && session?.user?.role === 'Admin' && dirty.has('admin') && typeof window.loadAdmin === 'function') {
        markFresh('admin');
        tasks.push(window.loadAdmin().catch(() => {}));
      }
      if ((page === 'account' || page === 'pricing') && dirty.has('account') && typeof window.refreshAccount === 'function') {
        markFresh('account');
        tasks.push(window.refreshAccount().catch(() => {}));
      }
      if (page === 'pricing' && dirty.has('plans') && typeof window.loadPlans === 'function') {
        markFresh('plans');
        tasks.push(window.loadPlans().catch(() => {}));
      }
      if ((page === 'account' || page === 'pricing') && session?.user && dirty.has('orders') && typeof window.loadMyOrders === 'function') {
        markFresh('orders');
        tasks.push(window.loadMyOrders().catch(() => {}));
      }

      if (tasks.length) await Promise.all(tasks);
    } finally {
      revalidating = false;
    }
  }

  let refreshTimer = null;
  function scheduleActiveViewRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      if (!window.BrandTrackerRoutes) return;
      const current = window.BrandTrackerRoutes.resolve(document.body.dataset.workspaceRoute || 'brands');
      refreshActiveRoute(current);
    }, 60);
  }

  function syncRealtimeStream() {
    const session = window.businessSession;
    const shouldConnect = session?.realtimeEnabled === true && typeof window.EventSource === 'function';
    const userId = session?.user?.id || null;

    if (!shouldConnect) {
      if (sse) { sse.close(); sse = null; sseConnectedUser = null; }
      return;
    }
    if (sse && sseConnectedUser === userId) return;
    if (sse) { sse.close(); sse = null; }

    sseConnectedUser = userId;
    try {
      sse = new EventSource('/api/events/stream');
      sse.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload?.type === 'invalidate' && Array.isArray(payload.scopes)) {
            markDirty(...payload.scopes);
          }
        } catch { }
      };
      sse.onerror = () => {
        // Browser EventSource automatically reconnects with backoff
      };
    } catch {
      sse = null;
    }
  }

  // Intercept internal clean-URL anchor clicks for SPA navigation while keeping Ctrl/Cmd/Shift new-tab behavior
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const anchor = e.target.closest?.('a[href]');
    if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
    const rawHref = anchor.getAttribute('href') || '';
    if (!rawHref.startsWith('/') || rawHref.startsWith('//') || rawHref.startsWith('/api/') || rawHref.startsWith('/health/')) return;
    if (/\.[a-z0-9]{2,5}(?:\?|$)/i.test(rawHref)) return;

    const resolved = window.BrandTrackerRoutes?.resolve(rawHref);
    if (!resolved) return;
    e.preventDefault();
    if (resolved.threadId && typeof window.openThread === 'function') {
      window.perform ? window.perform(() => window.openThread(resolved.threadId)) : window.openThread(resolved.threadId);
      return;
    }
    window.showPage?.(rawHref);
  });

  // Automatically mark conversations dirty when a live research run finishes collecting evidence
  window.addEventListener('brandtracker:live-result-rendered', () => {
    dirty.add('conversations');
    dirty.add('status');
    dirty.add('runs');
  });

  window.addEventListener('brandtracker:page', (e) => {
    if (e.detail) refreshActiveRoute(e.detail);
  });

  window.addEventListener('brandtracker:session-changed', () => {
    syncRealtimeStream();
  });

  window.BrandTrackerReactive = Object.freeze({
    markFresh,
    markDirty,
    invalidateForMutation,
    syncRealtimeStream,
    refreshActiveRoute
  });
})();
