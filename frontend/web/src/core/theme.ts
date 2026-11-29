/* Run before styles to avoid a flash of the wrong theme; syncs both BrandTracker data-theme and Bootstrap 5 Demo 10 data-bs-theme. */
(() => {
  const key = 'problemradar.theme', bsKey = 'data-bs-theme', root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  let saved, syncing = false;
  try { saved = localStorage.getItem(key) || localStorage.getItem(bsKey); } catch {}

  const syncDom = (theme) => {
    if (syncing) return;
    syncing = true;
    try {
      if (root.dataset.theme !== theme) root.dataset.theme = theme;
      if (root.getAttribute('data-bs-theme') !== theme) root.setAttribute('data-bs-theme', theme);
      root.classList.toggle('dark', theme === 'dark');
      root.style.colorScheme = theme;
      const button = document.getElementById('theme-toggle');
      if (button) {
        button.innerHTML = theme === 'dark'
          ? '<i class="ki-duotone ki-sun fs-2 text-white" aria-hidden="true"><span class="path1"></span><span class="path2"></span><span class="path3"></span><span class="path4"></span><span class="path5"></span><span class="path6"></span><span class="path7"></span><span class="path8"></span><span class="path9"></span><span class="path10"></span></i>'
          : '<i class="ki-duotone ki-moon fs-2 text-white" aria-hidden="true"><span class="path1"></span><span class="path2"></span></i>';
        button.title = button.ariaLabel = theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';
        button.setAttribute('aria-pressed', String(theme === 'dark'));
      }
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#151521' : '#130061');
    } finally {
      syncing = false;
    }
  };

  const apply = (value, notify = true) => {
    const theme = ['dark', 'light'].includes(value) ? value : (system.matches ? 'dark' : 'light');
    syncDom(theme);
    if (notify) window.dispatchEvent(new Event('studio-theme-change'));
  };

  apply(saved, false);

  // Zero-flash boot surface detection for F5 reloads (prevents Web shell flash on /admin and premature unauth layout shift)
  try {
    if (location.protocol !== 'file:' && location.pathname !== '/test') {
      const p = location.pathname || '/';
      const h = location.hash || '';
      const isLegacyHashAdmin = /^#\/?admin(\/|$)/i.test(h);
      const isPublicEntry =
        /^\/(landing|pricing|sign-in|sign-up|account|checkout)(\/|$)/i.test(p) ||
        /^#\/?(landing|pricing|sign-in|sign-up|account|checkout)(\/|$)/i.test(h);
      if (isLegacyHashAdmin) {
        root.dataset.btBootSurface = 'admin';
      } else if (isPublicEntry) {
        root.dataset.btBootSurface = 'public';
      } else {
        root.dataset.btBootSurface = 'workspace';
        root.dataset.btBootPending = 'true';
        setTimeout(() => {
          root.removeAttribute('data-bt-boot-pending');
        }, 1400);
      }
    }
  } catch {}

  // Keep Bootstrap Demo 10 data-bs-theme synchronized even when scripts/tests mutate root.dataset.theme directly.
  new MutationObserver(() => {
    if (syncing) return;
    const current = root.dataset.theme === 'dark' ? 'dark' : 'light';
    syncDom(current);
    window.dispatchEvent(new Event('studio-theme-change'));
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  const bindToggle = () => {
    apply(saved, false);
    const btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.onclick = () => {
        saved = root.dataset.theme === 'dark' ? 'light' : 'dark';
        try {
          localStorage.setItem(key, saved);
          localStorage.setItem(bsKey, saved);
        } catch {}
        apply(saved, true);
      };
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindToggle);
  else bindToggle();

  system.addEventListener('change', () => { if (!saved) apply(undefined, true); });
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === bsKey) {
      saved = event.newValue;
      apply(saved, true);
    }
  });
})();
