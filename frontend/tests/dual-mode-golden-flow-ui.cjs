// End-to-end verification of Dual-Mode UI (Người thường vs Chuyên gia) and 4-Step Golden Flow
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require('../../tools/native-search/node_modules/playwright');
const withStaticUI = require('./static-ui-server.cjs');

const outDir = path.resolve(__dirname, '../../artifacts/ui-check/dual-mode-flow');

(async () => {
  await fs.mkdir(outDir, { recursive: true });
  await withStaticUI(async (base) => {
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));

      const userId = 'ae38936a-5256-4880-a4be-69879ba92f0a';
      const brandId = '22222222-2222-2222-2222-222222222222';
      await page.route('**/api/**', async (route) => {
        const p = new URL(route.request().url()).pathname;
        let json = [];
        if (p === '/api/account/me') json = { enabled: true, user: { id: userId, email: 'admin@brandtracker.local', name: 'Quản trị BrandTracker', role: 'Admin' }, entitlement: { plan: 'Pro', used: 2, limit: 100, end: '2026-12-31T00:00:00Z' } };
        else if (p === '/api/account/csrf') json = { token: 'csrf-dual-mode' };
        else if (p === '/api/dashboard/overview') json = { asOfDate: '2026-11-27', days: 14, timeZone: 'Asia/Ho_Chi_Minh', brandsCount: 1, openCases: 1, inProgressCases: 1, waitingCases: 0, resolvedCases30d: 2, totalCases: 3, totalActions: 3, doneActions: 2, overdueActions: 0, dueSoonActions: 1, totalEvidence: 4, storedPosts: 8, storedComments: 40, trackedTopics: 1, savedAnswers: 2, stages: [], priorities: [], daily: [{ date: '2026-11-27', posts: 2, comments: 10 }], sources: [{ source: 'youtube', posts: 4, comments: 20 }], brands: [{ id: brandId, name: 'FPT Internet', kind: 'Business', openCases: 1, resolvedCases: 2, totalActions: 3, doneActions: 2 }], upcomingActions: [], recentActivities: [], recentThreads: [], alerts: [] };
        else if (p === '/api/crm/calendar') json = { asOfDate: '2026-11-27', timeZone: 'Asia/Ho_Chi_Minh', events: [] };
        else if (p === '/api/crm/brands') json = [{ id: brandId, name: 'FPT Internet', kind: 'Business', website: 'https://fpt.vn', description: 'Theo dõi dịch vụ cáp quang.', revision: 1, openCases: 1 }];
        else if (p === '/api/crm/cases') json = { items: [], total: 0, offset: 0, limit: 25, summary: { openCases: 1, overdueActions: 0, resolvedCases: 2, totalBrands: 1, asOfDate: '2026-11-27', timeZone: 'Asia/Ho_Chi_Minh' } };
        else if (p === '/api/account/research-topics') json = [{ id: 'top-1', name: 'Theo dõi FPT Internet', focus: 'FPT Internet', question: 'Khách hàng phản ánh vấn đề gì?', mode: 'feedback', revision: 1, savedAnswers: 0 }];
        else if (p === '/api/account/research-topics/top-1') json = { topic: { id: 'top-1', name: 'Theo dõi FPT Internet', focus: 'FPT Internet', question: 'Khách hàng phản ánh vấn đề gì?', mode: 'feedback', revision: 1, savedAnswers: 0 }, entries: [] };
        else if (p.endsWith('/watch-draft')) json = { draft: null, platforms: [{ id: 'youtube', setup: 'AnonymousUnverified' }, { id: 'facebook', setup: 'AnonymousUnverified' }] };
        else if (p.endsWith('/follow')) json = { follow: null, cycles: [], unread: 0, rollingCredits: 0, jobsEnabled: true, emailReady: false, emailAvailable: false };
        else if (p === '/api/research/live/capabilities') json = { enabled: true, platforms: ['facebook', 'tiktok', 'youtube'].map((id) => ({ id, enabled: true, sorts: ['relevance'], timeRanges: ['all'], setup: 'AnonymousUnverified' })) };
        else if (p.endsWith('/identity')) json = { brandId, revision: 1, definition: { canonicalName: 'FPT Internet', reviewStatus: 'Approved', aliases: [] } };
        else if (p.endsWith('/identity/queries')) json = { brandId, profileRevision: 1, reviewStatus: 'Approved', queries: [{ platform: 'youtube', query: 'FPT Internet' }] };
        else if (p === '/api/status') json = { sources: [], intelligence: { configured: true } };
        else if (p === '/api/billing/subscription') json = { current: { plan: 'Pro', used: 2, limit: 100, end: '2026-12-31T00:00:00Z' }, remaining: 98, upcomingCount: 0, upcoming: [] };
        else if (p === '/api/billing/orders') json = [];
        else if (p === '/api/billing/plans') json = { plans: [], proposals: [], checkoutEnabled: false, freeSearchLimit: 10 };
        else if (p === '/api/search') json = { items: [], total: 0 };
        else if (p === '/api/research/communities') json = { items: [] };
        else if (p === '/api/research/history') json = { items: [], total: 0, nextOffset: null };
        await route.fulfill({ json });
      });

      await page.goto(base + '/');
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'dashboard' && Boolean(window.BrandTrackerCrm));
      await page.evaluate(() => window.showPage('brands'));
      await page.locator('.crm-brand-card').waitFor();

      // 1. Default mode is Basic (Cơ bản) with redundant sidebar mode picker, #bt-guided-flow & /brands top action bar removed
      assert.equal(await page.evaluate(() => document.documentElement.dataset.metronicMode), 'basic');
      assert.equal(await page.locator('#kt_header').getByRole('button', { name: 'Cơ bản', exact: true }).getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#kt_header').getByRole('button', { name: 'Nâng cao', exact: true }).getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('#studio-sidebar .bt-mode-picker').count(), 0);
      assert.equal(await page.locator('#bt-guided-flow').count(), 0);
      assert.equal(await page.locator('#crm-refresh-btn').isVisible(), false, 'Redundant Làm mới button hidden on /brands');
      assert.equal(await page.locator('#crm-new-brand-btn').isVisible(), false, 'Redundant + Thương hiệu mới button hidden on /brands');
      await page.locator('[data-bt-acc-trigger="analysis"]').click();
      assert.equal(await page.locator('#workspace-primary-nav button[data-nav="graph"]').isVisible(), false);
      await page.screenshot({ path: path.join(outDir, '01-brands-basic-mode.png'), fullPage: true });

      // 2. Switch to Advanced mode via Header "Nâng cao" button -> reveals Expert tools & persists localStorage
      await page.locator('#kt_header').getByRole('button', { name: 'Nâng cao', exact: true }).click();
      assert.equal(await page.evaluate(() => document.documentElement.dataset.metronicMode), 'advanced');
      assert.equal(await page.locator('#kt_header').getByRole('button', { name: 'Nâng cao', exact: true }).getAttribute('aria-pressed'), 'true');
      assert.equal(await page.evaluate((uid) => localStorage.getItem('brandtracker.workspace-mode.v1.' + uid), userId), 'advanced');
      assert.equal(await page.locator('#workspace-primary-nav button[data-nav="graph"]').isVisible(), true);
      await page.screenshot({ path: path.join(outDir, '02-brands-expert-mode.png'), fullPage: true });

      // 3. Switch back to Basic mode via Header "Cơ bản" -> test Golden Flow bridges!
      await page.locator('#kt_header').getByRole('button', { name: 'Cơ bản', exact: true }).click();
      assert.equal(await page.evaluate(() => document.documentElement.dataset.metronicMode), 'basic');

      // Bridge A: Brand -> Manual Collection (/collect) pre-selects FPT Internet
      await page.getByRole('button', { name: 'Thu thập ngay', exact: true }).click();
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'collect');
      await page.waitForFunction(() => document.getElementById('collection-brand')?.value === '22222222-2222-2222-2222-222222222222');

      // Bridge B: Automated Collection (/research -> Cài thu gom tự động -> opens Watch schedule panel)
      await page.locator('#workspace-primary-nav a[data-route="research"]').click();
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'research');
      await page.getByRole('button', { name: 'Cài thu gom tự động', exact: true }).waitFor();
      assert.equal(await page.locator('#topic-tab-compare').isVisible(), false, 'Compare matrix hidden in Basic mode');

      await page.getByRole('button', { name: 'Cài thu gom tự động', exact: true }).click();
      await page.locator('.topic-watch-form').waitFor();
      await page.screenshot({ path: path.join(outDir, '03-auto-watch-basic-mode.png'), fullPage: true });

      // Toggle Advanced on /research -> Compare matrix tab appears immediately without losing Watch form!
      await page.locator('#kt_header').getByRole('button', { name: 'Nâng cao', exact: true }).click();
      assert.equal(await page.locator('#topic-tab-compare').isVisible(), true, 'Compare matrix visible in Expert mode');
      assert.equal(await page.locator('.topic-watch-form').isVisible(), true, 'Watch form remains intact on mode switch');

      assert.deepEqual(errors, []);
      console.log('PASS Dual-Mode & 4-Step Golden Flow: Header/Sidebar sync, localStorage contract, Basic/Expert progressive disclosure, Brand -> Manual & Auto Watch bridges');
    } finally {
      await browser.close();
    }
  });
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
