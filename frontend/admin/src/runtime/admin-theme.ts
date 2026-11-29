/* Synchronous <head> theme & Obsidian surface initializer for standalone /admin Portal. */
(() => {
  const key = 'problemradar.theme', bsKey = 'data-bs-theme', root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  let saved: string | null = null, syncing = false;
  try { saved = localStorage.getItem(key) || localStorage.getItem(bsKey); } catch {}

  window.__btAdminStandalone = true;
  root.dataset.btBootSurface = 'admin';

  const syncDom = (theme: string) => {
    if (syncing) return;
    syncing = true;
    try {
      if (root.dataset.theme !== theme) root.dataset.theme = theme;
      if (root.getAttribute('data-bs-theme') !== theme) root.setAttribute('data-bs-theme', theme);
      root.classList.toggle('dark', theme === 'dark');
      root.style.colorScheme = theme;
      const button = document.getElementById('theme-toggle');
      if (button) {
        button.title = button.ariaLabel = theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';
        button.setAttribute('aria-pressed', String(theme === 'dark'));
      }
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#13141c');
    } finally {
      syncing = false;
    }
  };

  const apply = (value?: string | null, notify = true) => {
    const theme = value === 'dark' || value === 'light' ? value : (system.matches ? 'dark' : 'light');
    syncDom(theme);
    if (notify) window.dispatchEvent(new Event('studio-theme-change'));
  };

  apply(saved, false);

  const toggle = () => {
    saved = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(key, saved);
      localStorage.setItem(bsKey, saved);
    } catch {}
    apply(saved, true);
  };
  window.toggleAdminTheme = toggle;

  new MutationObserver(() => {
    if (syncing) return;
    const current = root.dataset.theme === 'dark' ? 'dark' : 'light';
    syncDom(current);
    window.dispatchEvent(new Event('studio-theme-change'));
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  const bindToggle = () => {
    apply(saved, false);
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.onclick = toggle;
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
