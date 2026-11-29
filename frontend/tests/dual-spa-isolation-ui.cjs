// Verifies strict physical & runtime Dual-SPA isolation between Standalone Admin (/admin/*) and Web Product (/*).
const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const analytics = require('./fixtures/admin-analytics.cjs');

const BASE = process.env.BRANDTRACKER_URL || 'http://127.0.0.1:5188';

(async () => {
  // Warm up server readiness
  for (let i = 0; i < 20; i++) {
    try {
      const r = await fetch(BASE + '/health/ready');
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }

  // 1. Raw HTTP HTML verification: /admin and /admin/system-config serve standalone admin/index.html, while / and /brands serve Web index.html
  const [adminRootHtml, adminSubHtml, webRootHtml, webBrandsHtml] = await Promise.all([
    fetch(BASE + '/admin').then((r) => { assert.equal(r.status, 200); return r.text(); }),
    fetch(BASE + '/admin/system-config').then((r) => { assert.equal(r.status, 200); return r.text(); }),
    fetch(BASE + '/').then((r) => { assert.equal(r.status, 200); return r.text(); }),
    fetch(BASE + '/brands').then((r) => { assert.equal(r.status, 200); return r.text(); }),
  ]);

  assert.match(adminRootHtml, /\/admin\/runtime\/admin-standalone\.js/, '/admin must serve standalone admin/index.html');
  assert.equal(adminRootHtml, adminSubHtml, '/admin/system-config must serve the exact standalone admin/index.html');
  assert.doesNotMatch(adminRootHtml, /demo10-shell\.js|style\.bundle\.css/, 'admin/index.html must contain zero Web User shell or Bootstrap CSS');

  assert.match(webRootHtml, /\/web\/shell\/demo10-shell\.js/, '/ must serve modular Web Product index.html');
  assert.equal(webRootHtml, webBrandsHtml, '/brands must serve Web Product index.html');
  assert.doesNotMatch(webRootHtml, /admin-workspace\.js|\/admin\/admin\.(js|css)/, 'Web index.html must contain zero Admin scripts or stylesheets');

  // 2. Live Browser E2E: Zero Web-User flash on F5 reload of /admin & /admin/* + cross-app navigation
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    let role = 'Admin';
    await page.route('**/api/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const p = url.pathname;
      if (p === '/api/events/stream') return route.abort();
      let json = [];
      if (p === '/api/account/me') {
        json = {
          enabled: true,
          realtimeEnabled: false,
          user: role === 'Guest' ? null : { id: 'admin-1', name: 'Quản trị Độc lập', email: 'admin@brandtracker.local', role },
          entitlement: { plan: 'Admin', used: 0, limit: 999, end: '2026-12-31T00:00:00Z' },
        };
      } else if (p === '/api/account/csrf') json = { token: 'csrf-isolated' };
      else if (p === '/api/status') json = { sources: [{ id: 'youtube', enabled: true }, { id: 'reddit-archive', enabled: true }], intelligence: { configured: true } };
      else if (p === '/api/runs') json = [];
      else if (p === '/api/collection/schedules') json = [];
      else if (p === '/api/collection/status') json = { state: 'Ready', backlog: 0, due: 0, lastCheckUtc: null };
      else if (p === '/api/admin/collection/health') json = { serverUtc: '2026-11-29T00:00:00Z', policyRevision: 1, rows: [] };
      else if (p === '/api/admin/crawl-apis') json = {
        providers: [{
          spec: { id: 'youtube-data-api', name: 'YouTube Data API v3', tierLabel: 'Official Free Tier', freeQuotaSummary: '10.000 units/ngày', docsUrl: 'https://developers.google.com/youtube/v3', requiresKey: true, defaultDailyLimit: 10000, defaultMonthlyLimit: 300000, publicDiscovery: false, searchSources: ['youtube'], fetchSources: ['youtube'], secretFields: ['apiKey'] },
          enabled: true, configured: true, keyHint: 'AIza••••1234', dailyLimit: 10000, dailyUsed: 200, monthlyLimit: 300000, monthlyUsed: 1500, totalBlocked: 0, warningPercent: 80, cutoffPercent: 95, quotaState: 'Ok', revision: 1,
        }],
      };
      else if (p === '/api/admin/crawl-sessions') json = { sessions: [] };
      else if (p === '/api/admin/data-recovery') json = { asOfUtc: '2026-11-29T00:00:00Z', missingText: 0, bySource: [], snapshots: [], roots: [], history: [] };
      else if (p === '/api/admin/overview') json = { customers: 5, activeSubscriptions: 3, collectedVnd: 1500000, pendingOrders: 1, collectedThisMonthVnd: 500000, paymentsToReview: 0, searchesThisMonth: 42, crawlBacklog: 0, sepayConfigured: true, vnpayConfigured: true, checkoutEnabled: true, registrationEnabled: true };
      else if (p === '/api/admin/users') json = { items: [{ id: 'admin-1', name: 'Quản trị Độc lập', email: 'admin@brandtracker.local', role: 'Admin', disabled: false }], total: 1 };
      else if (p === '/api/admin/plans') json = [{ id: 'p1', name: 'Gói Pro', description: 'Mô tả', priceVnd: 399000, durationDays: 30, searchLimit: 100, published: true }];
      else if (p === '/api/admin/discounts') json = [];
      else if (p === '/api/admin/billing-gateways') json = { checkoutEnabled: true, bankName: 'MBBank', bankAccount: '0123456789', bankAccountName: 'BRANDTRACKER', hasSePayWebhookKey: true, sePayReady: true, vnPayEnabled: false, vnPayReady: false, revision: 2, publishedPlansCount: 1 };
      else if (p === '/api/admin/orders') json = { items: [], total: 0, confirmedGrossVnd: 1500000 };
      else if (p === '/api/admin/payments') json = { items: [], total: 0 };
      else if (p === '/api/admin/audit') json = [];
      else if (p === '/api/admin/analytics/studio') json = analytics();
      else if (p === '/api/admin/system-config') json = { groups: [{ kind: 'providers', title: 'Nhà cung cấp AI', description: 'Cấu hình LLM & Embedding', applyMode: 'NextOperation', status: 'Available', revision: 1, hash: 'h1', fields: [], history: [] }] };
      else if (p === '/api/search') json = { items: [], total: 0 };
      else if (p === '/api/research/communities') json = { items: [] };
      else if (p === '/api/billing/plans') json = { plans: [], proposals: [], freeSearchLimit: 5, checkoutEnabled: true };
      else if (p === '/api/crm/brands') json = [];
      else if (p === '/api/crm/cases') json = { items: [], total: 0, offset: 0, limit: 25, summary: { openCases: 0, overdueActions: 0, resolvedCases: 0, totalBrands: 0 } };
      return route.fulfill({ json });
    });

    // Open /admin directly and inspect DOM at domcontentloaded (simulating F5 first frame)
    await page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' });
    const firstFrame = await page.evaluate(() => ({
      bg: getComputedStyle(document.body).backgroundColor,
      hasWebHeader: !!document.getElementById('kt_header'),
      hasWebSidebar: !!document.getElementById('studio-sidebar'),
      hasStandaloneFlag: window.__btAdminStandalone === true,
    }));
    assert.equal(firstFrame.bg, 'rgb(19, 20, 28)', 'First paint on /admin must be Obsidian #13141c');
    assert.equal(firstFrame.hasWebHeader, false, '/admin must NEVER contain Web #kt_header');
    assert.equal(firstFrame.hasWebSidebar, false, '/admin must NEVER contain Web #studio-sidebar');
    assert.equal(firstFrame.hasStandaloneFlag, true);

    await page.locator('[data-admin-shell]').waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelectorAll('#business-kpis > article').length === 8);

    // Navigate to /admin/system-config and press F5 (reload)
    await page.evaluate(() => window.BrandTrackerAdmin.navigate('system-config'));
    assert.equal(new URL(page.url()).pathname, '/admin/system-config');
    await page.locator('#system-config').waitFor({ state: 'visible' });

    await page.reload({ waitUntil: 'domcontentloaded' });
    const reloadFrame = await page.evaluate(() => ({
      bg: getComputedStyle(document.body).backgroundColor,
      hasWebHeader: !!document.getElementById('kt_header'),
      hasWebSidebar: !!document.getElementById('studio-sidebar'),
    }));
    assert.equal(reloadFrame.bg, 'rgb(19, 20, 28)', 'F5 reload on /admin/system-config must stay Obsidian #13141c with zero Web flash');
    assert.equal(reloadFrame.hasWebHeader, false);
    assert.equal(reloadFrame.hasWebSidebar, false);
    await page.locator('#system-config').waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-admin-shell]').getAttribute('data-admin-active-page'), 'system-config');

    // Navigate to /admin/collection and verify SourceHealthTable + CrawlVaultCenter mount cleanly in standalone Admin
    await page.evaluate(() => window.BrandTrackerAdmin.navigate('collection'));
    await page.locator('#crawl-vault-center').waitFor({ state: 'visible' });
    await page.locator('.bt-source-health').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.bt-source-health img').count(), 0, 'zero <img> inside .bt-source-health');

    // Click Web Workspace exit from Admin -> loads Web Product (/brands)
    await Promise.all([
      page.waitForURL((u) => u.pathname === '/brands'),
      page.locator('#bt-admin-sidebar').getByRole('button', { name: /Mở Workspace|Về không gian thương hiệu/i }).first().click(),
    ]);
    await page.locator('#kt_header').waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => !!window.__btAdminStandalone), false, '/brands must run Web Product index.html');
    assert.equal(await page.locator('[data-admin-shell]').count(), 0, 'Web Product must not mount Admin shell');

    // Click Admin link (#admin-nav) from Web Product -> navigates cleanly back to standalone /admin
    await Promise.all([
      page.waitForURL((u) => u.pathname === '/admin'),
      page.evaluate(() => document.getElementById('admin-nav').click()),
    ]);
    await page.locator('[data-admin-shell]').waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => !!document.getElementById('kt_header')), false, 'Back on /admin: zero Web #kt_header');

    // Non-Admin user visiting /admin directly is redirected to /dashboard
    role = 'Member';
    await page.goto(BASE + '/admin', { waitUntil: 'load' });
    await page.waitForURL((u) => u.pathname === '/dashboard');

    assert.deepEqual(errors, [], 'Zero runtime page errors across standalone Admin & Web transitions');
    console.log('PASS Dual-SPA Isolation: /admin & /admin/* serve standalone admin/index.html, 0ms Web flash on F5, clean Web<->Admin navigation, non-Admin guard.');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
