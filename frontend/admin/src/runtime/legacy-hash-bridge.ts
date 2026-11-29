/* On-demand bridge ONLY for legacy /#admin hash test harnesses mounted inside Web index.html. */
(() => {
  const v = '20261129-modular1';
  const scripts = [
    '/admin/runtime/admin-records.js?v=' + v,
    '/admin/runtime/business-operations.js?v=' + v,
    '/admin/runtime/research-measurement.js?v=' + v,
    '/admin/runtime/provider-calls.js?v=' + v,
    '/admin/runtime/studio-analytics.js?v=' + v,
    '/admin/runtime/data-recovery.js?v=' + v,
    '/admin/runtime/admin-workspace.js?v=' + v,
    '/admin/runtime/system-config-view.js?v=' + v,
    '/admin/runtime/system-config-controller.js?v=' + v,
    '/admin/runtime/recovery-operations-controller.js?v=' + v,
    '/admin/runtime/crawl-vault-controller.js?v=' + v,
  ];
  const styles = [
    '/studio-analytics.css?v=' + v,
    '/data-recovery.css?v=' + v,
    '/system-config-view.css?v=' + v,
    '/admin-integration.css?v=' + v,
  ];

  function loadStyle(href: string): Promise<void> {
    const base = href.split('?')[0];
    if (document.querySelector(`link[href^="${base}"]`)) return Promise.resolve();
    return new Promise((resolve) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = () => resolve();
      link.onerror = () => resolve();
      document.head.appendChild(link);
    });
  }

  function loadScript(src: string): Promise<void> {
    const base = src.split('?')[0];
    if (document.querySelector(`script[src^="${base}"]`)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Failed to load ' + base));
      document.head.appendChild(s);
    });
  }

  async function ensureAdminFragment() {
    if (document.querySelector('[data-page="admin"]')) return;
    const res = await fetch('/business-fragment.html?v=' + v, { cache: 'no-cache' });
    if (!res.ok) throw Error('Chưa tải được giao diện quản trị.');
    const wrap = document.createElement('div');
    wrap.innerHTML = await res.text();
    const section = wrap.querySelector('[data-page="admin"]') as HTMLElement | null;
    if (section) {
      section.hidden = document.body.dataset.workspaceSection !== 'admin';
      document.getElementById('main')?.appendChild(section);
    }
  }

  if (!window.__btLegacyAdminBridgePromise) {
    window.__btLegacyAdminBridgePromise = (async () => {
      await ensureAdminFragment();
      await Promise.all(styles.map(loadStyle));
      for (const src of scripts) {
        await loadScript(src);
      }
      window.setupAdminRecords?.();
      if (window.__btPendingAdminTab) {
        const pending = window.__btPendingAdminTab;
        delete window.__btPendingAdminTab;
        window.adminPanel?.(pending);
      }
      const route = window.BrandTrackerRoutes?.resolve(document.body.dataset.workspaceRoute || 'admin');
      if (route?.page === 'admin') {
        const root = document.querySelector<HTMLElement>('[data-page="admin"]');
        if (root) root.hidden = false;
        window.dispatchEvent(new CustomEvent('brandtracker:page', { detail: { name: 'admin', ...route } }));
      }
    })();
  }
})();
