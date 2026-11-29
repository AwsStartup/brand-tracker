const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const withStaticUI = require('./static-ui-server.cjs');

const out = path.resolve(__dirname, '../../artifacts/ui-check/simplified-controls');

(async () => {
  fs.mkdirSync(out, { recursive: true });
  await withStaticUI(async (baseUrl) => {
    const browser = await chromium.launch({ headless: true });
    try {
      // ================================================================
      // 1. WEB PRODUCT: /brands, #brand-identity-dialog, /crm, /research
      // ================================================================
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
      const errors = [];
      const writes = [];
      page.on('pageerror', (e) => { console.error('[PAGEERROR]', e.message); errors.push(e.message); });
      page.on('console', (m) => { if (m.type() === 'error') console.error('[CONSOLE]', m.text()); });
      page.on('dialog', (d) => d.accept());

      let brands = [
        { id: '11111111-1111-1111-1111-111111111111', name: 'AWS Vietnam', kind: 'Business', website: 'https://aws.amazon.com', description: 'Dịch vụ điện toán đám mây', revision: 1, openCases: 1 },
        { id: '22222222-2222-2222-2222-222222222222', name: 'FPT Telecom', kind: 'Business', website: 'https://fpt.vn', description: 'Hạ tầng Internet', revision: 1, openCases: 0 },
      ];
      let cases = [
        { id: '33333333-3333-3333-3333-333333333333', issueKey: 'AWS-1', brandId: brands[0].id, brandName: brands[0].name, brandKind: 'Business', title: 'Phản ánh cước phí EC2', description: 'Khách hỏi chi phí phát sinh', stage: 'New', priority: 'High', revision: 1, createdUtc: '2026-11-28T00:00:00Z', updatedUtc: '2026-11-28T00:00:00Z', actionCount: 0, doneActions: 0, evidenceCount: 0, commentCount: 0 },
      ];
      let identityDef = {
        canonicalName: 'AWS Vietnam',
        canonicalRequiresContext: false,
        reviewStatus: 'Approved',
        aliases: [
          { value: 'AWS', kind: 'Alias', requiresContext: true, status: 'Approved' },
          { value: 'EC2', kind: 'Product', requiresContext: true, status: 'Approved' },
        ],
        contextTerms: ['cloud', 'billing'],
        exclusions: ['game'],
        domains: ['aws.amazon.com'],
      };
      let topics = [
        { id: '44444444-4444-4444-4444-444444444444', name: 'AWS · chi phí EC2', question: 'Khách gặp vấn đề gì về chi phí?', mode: 'feedback', focus: 'AWS Vietnam', revision: 1, savedAnswers: 0 },
        { id: '55555555-5555-5555-5555-555555555555', name: 'FPT · tốc độ mạng', question: 'Khách phản ánh gì về tốc độ mạng?', mode: 'feedback', focus: 'FPT Telecom', revision: 1, savedAnswers: 0 },
      ];
      let followState = null;

      await page.route('**/api/**', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        const p = url.pathname;
        const m = req.method();
        if (m !== 'GET') writes.push({ method: m, path: p, body: req.postData() ? req.postDataJSON() : null });

        if (p === '/api/account/me') {
          return route.fulfill({ json: { enabled: true, user: { id: 'user-1', name: 'Ngọc Anh', email: 'user@brandtracker.local', role: 'Member' }, entitlement: { plan: 'Pro', used: 2, limit: 100, end: '2026-12-31T00:00:00Z' } } });
        }
        if (p === '/api/account/csrf') return route.fulfill({ json: { token: 'csrf-ok' } });
        if (p === '/api/billing/subscription') return route.fulfill({ json: { current: { plan: 'Pro', used: 2, limit: 100, end: '2026-12-31T00:00:00Z' }, remaining: 98, upcomingCount: 0, upcoming: [] } });
        if (p === '/api/billing/plans') return route.fulfill({ json: { plans: [], proposals: [], freeSearchLimit: 5, checkoutEnabled: false } });
        if (p === '/api/account/external-logins') return route.fulfill({ json: [] });
        if (p === '/api/status') return route.fulfill({ json: { sources: [], intelligence: { configured: true } } });
        if (p === '/api/config/public') return route.fulfill({ json: { featureCatalog: { revision: 1, modePolicy: { defaultMode: 'advanced', allowUserModeSwitch: true }, items: [] } } });
        if (p === '/api/crm/brands') return route.fulfill({ json: brands });
        if (p.startsWith('/api/crm/brands/') && p.endsWith('/identity')) {
          if (m === 'PUT') {
            const body = req.postDataJSON();
            identityDef = body.definition;
            return route.fulfill({ json: { id: brands[0].id, name: brands[0].name, definition: identityDef, revision: 2 } });
          }
          return route.fulfill({ json: { id: brands[0].id, name: brands[0].name, definition: identityDef, revision: 1 } });
        }
        if (p.startsWith('/api/crm/brands/') && m === 'DELETE') {
          const bid = p.split('/').pop();
          brands = brands.filter((b) => b.id !== bid);
          return route.fulfill({ status: 204 });
        }
        if (p === '/api/crm/cases') {
          return route.fulfill({ json: { items: cases, total: cases.length, summary: { openCases: cases.length, overdueActions: 0, resolvedLast30Days: 0, brandsCount: brands.length }, members: [], permissions: ['brands.identity', 'kanban.cases.manage'] } });
        }
        if (p === '/api/crm/tasks') {
          return route.fulfill({ json: { items: [], total: 0, members: [], permissions: ['brands.identity', 'kanban.cases.manage'] } });
        }
        if (p === '/api/dashboard/overview') {
          return route.fulfill({ json: { brandsCount: brands.length, openCases: cases.length, overdueActions: 0, resolvedLast30Days: 0, storedPosts: 0, storedComments: 0, recentActivities: [] } });
        }
        if (p.startsWith('/api/crm/cases/')) {
          const cid = p.split('/').pop();
          if (m === 'DELETE') {
            cases = cases.filter((c) => c.id !== cid);
            return route.fulfill({ status: 204 });
          }
          const rec = cases.find((c) => c.id === cid) || cases[0];
          return route.fulfill({ json: { record: rec, brand: brands[0], actions: [], evidence: [], activity: [] } });
        }
        if (p === '/api/account/research-topics') return route.fulfill({ json: topics });
        if (p.startsWith('/api/account/research-topics/') && m === 'DELETE') {
          const tid = p.split('/').pop();
          topics = topics.filter((t) => t.id !== tid);
          return route.fulfill({ status: 204 });
        }
        if (p.endsWith('/watch-draft')) {
          const plan = { query: 'AWS chi phí EC2', platforms: ['youtube'], intervalHours: 6, postsPerPlatform: 1, creditsPer30Days: 30, includeAi: false };
          if (m === 'PUT') return route.fulfill({ json: { revision: 2, topicRevision: 1, scopeChanged: false, plan } });
          return route.fulfill({ json: { draft: { revision: 1, topicRevision: 1, scopeChanged: false, plan }, platforms: [{ id: 'youtube', enabled: true, setup: 'AnonymousUnverified' }, { id: 'facebook', enabled: true, setup: 'SessionPresentUnverified' }] } });
        }
        if (p.endsWith('/follow')) {
          const plan = { query: 'AWS chi phí EC2', platforms: ['youtube'], intervalHours: 6, postsPerPlatform: 1, creditsPer30Days: 30, includeAi: false };
          if (m === 'PUT') {
            const v = req.postDataJSON();
            followState = { topicId: topics[0].id, revision: (followState?.revision || 0) + 1, enabled: v.enabled, emailEnabled: v.emailEnabled, status: v.enabled ? 'Active' : 'Paused', planJson: JSON.stringify(plan), nextRunUtc: '2026-11-30T06:00:00Z' };
            return route.fulfill({ status: 204 });
          }
          return route.fulfill({ json: { follow: followState, rollingCredits: 0, unread: 0, cycles: [], jobsEnabled: true, emailAvailable: true, emailReady: true } });
        }
        if (p.startsWith('/api/account/research-topics/')) {
          const tid = p.split('/').pop();
          const t = topics.find((x) => x.id === tid) || topics[0];
          return route.fulfill({ json: { topic: t, entries: [] } });
        }
        if (p === '/api/search') return route.fulfill({ json: { items: [], total: 0 } });
        return route.fulfill({ json: [] });
      });

      // Visit /brands
      await page.goto(baseUrl + '/brands');
      await page.getByRole('button', { name: 'Nhận diện thương hiệu: AWS Vietnam' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Xóa thương hiệu: FPT Telecom' }).count(), 1, 'Brand card has Delete button');
      await page.screenshot({ path: path.join(out, 'web-brands-light.png'), animations: 'disabled' });

      // Open Brand Identity Modal -> verify NO draft dropdown, NO history tab, HAS alias toggle switches
      await page.getByRole('button', { name: 'Nhận diện thương hiệu: AWS Vietnam' }).click();
      await page.locator('#bi-canonical-name').waitFor();
      assert.equal(await page.locator('#bi-review-status').count(), 0, 'No Draft/Approved dropdown');
      assert.equal(await page.locator('#bi-tab-btn-history').count(), 0, 'No History version tab');
      assert.doesNotMatch(await page.locator('#brand-identity-dialog').innerText(), /Phiên bản cấu hình|Bản nháp \(Draft\)/);
      const aliasSwitch = page.locator('#bi-alias-status-0');
      assert.equal(await aliasSwitch.isChecked(), true);
      await aliasSwitch.uncheck();
      await page.locator('#bi-save-btn').click();
      await page.locator('#bi-profile-notice').getByText(/Đã lưu cấu hình nhận diện/).waitFor();
      const idSave = writes.find((w) => w.method === 'PUT' && w.path.endsWith('/identity'));
      assert.equal(idSave.body.definition.reviewStatus, 'Approved', 'Saves directly as Approved without Draft ceremony');
      assert.equal(idSave.body.definition.aliases[0].status, 'Candidate', 'Unchecked alias switch disables alias');
      await page.screenshot({ path: path.join(out, 'web-brand-identity-light.png'), animations: 'disabled' });
      await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
      await page.screenshot({ path: path.join(out, 'web-brand-identity-dark.png'), animations: 'disabled' });
      await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
      await page.locator('#bi-dialog-close-btn').click();

      // Delete second brand from /brands
      await page.getByRole('button', { name: 'Xóa thương hiệu: FPT Telecom' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.crm-brand-card').length === 1);
      assert.ok(writes.some((w) => w.method === 'DELETE' && w.path.includes('22222222-2222-2222-2222-222222222222')));

      // Visit /crm -> open case -> verify Delete Case works
      await page.evaluate(() => showPage('crm'));
      await page.getByText('Phản ánh cước phí EC2').first().click();
      await page.locator('#crm-case-inspector').getByRole('button', { name: 'Xóa vấn đề', exact: true }).click();
      await page.waitForFunction(() => document.getElementById('crm-case-inspector')?.hidden === true);
      assert.ok(writes.some((w) => w.method === 'DELETE' && w.path.includes('33333333-3333-3333-3333-333333333333')));

      // Visit /research -> test 1-click toggle switch + Delete Topic
      await page.evaluate(() => showPage('research'));
      await page.getByRole('tab', { name: 'Cài đặt', exact: true }).click();
      const watchPanel = page.locator('#topic-panel-watch');
      await watchPanel.getByLabel('Bật theo dõi tự động', { exact: true }).waitFor();
      assert.equal(await watchPanel.getByRole('button', { name: /Lưu bản nháp|Bật theo dõi từ bản nháp/ }).count(), 0);
      await watchPanel.getByLabel('Bật theo dõi tự động', { exact: true }).check();
      await watchPanel.locator('.topic-follow-state').getByText('Đang bật', { exact: true }).waitFor();
      await page.screenshot({ path: path.join(out, 'web-research-toggle-light.png'), animations: 'disabled' });

      // Delete active topic
      await page.getByRole('button', { name: 'Xóa chủ đề', exact: true }).click();
      await page.waitForFunction(() => document.querySelectorAll('.topic-choice').length === 1);
      assert.ok(writes.some((w) => w.method === 'DELETE' && w.path.includes('44444444-4444-4444-4444-444444444444')));

      assert.deepEqual(errors, [], 'Zero pageerror on Web Product');

      // ================================================================
      // 2. ADMIN PORTAL (/admin/plans & /admin/collection): Toggle + Delete
      // ================================================================
      const adminPage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
      const adminErrors = [];
      const adminWrites = [];
      adminPage.on('pageerror', (e) => adminErrors.push(e.message));
      adminPage.on('dialog', (d) => d.accept());

      let plans = [
        { id: 'aaaa1111-1111-1111-1111-111111111111', name: 'Starter Brand', description: 'Gói cơ bản', priceVnd: 199000, durationDays: 30, searchLimit: 60, published: true, planTier: 'Personal', includedSeats: 1, maxSeats: 1, extraSeatPriceVnd: 0 },
        { id: 'bbbb2222-2222-2222-2222-222222222222', name: 'Pro Intelligence', description: 'Gói nâng cao', priceVnd: 499000, durationDays: 30, searchLimit: 250, published: false, planTier: 'Personal', includedSeats: 1, maxSeats: 1, extraSeatPriceVnd: 0 },
      ];
      let discounts = [
        { id: 'cccc3333-3333-3333-3333-333333333333', code: 'LAUNCH20', name: 'Ưu đãi ra mắt', percent: 20, maxRedemptions: 100, startsUtc: '2026-11-01T00:00:00Z', endsUtc: '2026-12-31T00:00:00Z', enabled: true, firstPurchaseOnly: true, paid: 0, reserved: 0 },
      ];

      await adminPage.route('**/api/**', async (route) => {
        const req = route.request();
        const p = new URL(req.url()).pathname;
        const m = req.method();
        if (m !== 'GET') adminWrites.push({ method: m, path: p, body: req.postData() ? req.postDataJSON() : null });

        if (p === '/api/account/me') return route.fulfill({ json: { enabled: true, user: { id: 'admin-1', name: 'Admin', email: 'admin@brandtracker.local', role: 'Admin' } } });
        if (p === '/api/account/csrf') return route.fulfill({ json: { token: 'csrf-ok' } });
        if (p === '/api/admin/overview') return route.fulfill({ json: { customers: 2, activeSubscriptions: 1, collectedVnd: 199000, pendingOrders: 0, collectedThisMonthVnd: 199000, paymentsToReview: 0, searchesThisMonth: 10, crawlBacklog: 0, checkoutEnabled: true, paymentConfigured: true, registrationEnabled: true } });
        if (p === '/api/admin/plans') return route.fulfill({ json: plans });
        if (p.startsWith('/api/admin/plans/') && p.endsWith('/state') && m === 'POST') {
          const pid = p.split('/')[4];
          const pl = plans.find((x) => x.id === pid);
          if (pl) pl.published = req.postDataJSON().published;
          return route.fulfill({ json: pl });
        }
        if (p.startsWith('/api/admin/plans/') && m === 'DELETE') {
          const pid = p.split('/')[4];
          plans = plans.filter((x) => x.id !== pid);
          return route.fulfill({ status: 204 });
        }
        if (p === '/api/admin/discounts') return route.fulfill({ json: discounts });
        if (p.startsWith('/api/admin/discounts/') && p.endsWith('/state') && m === 'POST') {
          const did = p.split('/')[4];
          const dc = discounts.find((x) => x.id === did);
          if (dc) dc.enabled = req.postDataJSON().enabled;
          return route.fulfill({ status: 204 });
        }
        if (p.startsWith('/api/admin/discounts/') && m === 'DELETE') {
          const did = p.split('/')[4];
          discounts = discounts.filter((x) => x.id !== did);
          return route.fulfill({ status: 204 });
        }
        if (p === '/api/admin/billing-gateways') return route.fulfill({ json: { checkoutEnabled: true, sePayReady: true, vnPayReady: false, publishedPlansCount: plans.filter((x) => x.published).length, revision: 1 } });
        return route.fulfill({ json: [] });
      });

      await adminPage.goto(baseUrl + '/admin/plans');
      await adminPage.locator('#admin-plans article').first().waitFor();
      assert.doesNotMatch(await adminPage.locator('#admin-plans').innerText(), /Bản nháp/);

      // Toggle Pro Intelligence ON in 1 click
      await adminPage.getByLabel('Mở bán gói Pro Intelligence', { exact: true }).check();
      await adminPage.waitForFunction(() => [...document.querySelectorAll('#admin-plans input.kt-switch')].every((i) => i.checked));
      assert.ok(adminWrites.some((w) => w.path.includes('bbbb2222') && w.path.endsWith('/state') && w.body.published === true));

      // Delete Pro Intelligence plan
      await adminPage.getByRole('button', { name: 'Xóa gói Pro Intelligence', exact: true }).click();
      await adminPage.waitForFunction(() => document.querySelectorAll('#admin-plans article').length === 1);
      assert.ok(adminWrites.some((w) => w.method === 'DELETE' && w.path.includes('bbbb2222')));

      // Toggle Discount OFF and then Delete Discount
      await adminPage.getByLabel('Tắt mã ưu đãi LAUNCH20', { exact: true }).uncheck();
      await adminPage.waitForFunction(() => document.querySelector('#admin-discounts input.kt-switch')?.checked === false);
      await adminPage.getByRole('button', { name: 'Xóa mã ưu đãi LAUNCH20', exact: true }).click();
      await adminPage.waitForFunction(() => document.querySelectorAll('#admin-discounts input.kt-switch').length === 0);
      assert.ok(adminWrites.some((w) => w.method === 'DELETE' && w.path.includes('cccc3333')));

      assert.deepEqual(adminErrors, [], 'Zero pageerror on Admin Portal');
      console.log('PASS simplified-controls-ui: Web (Brand Identity direct save + alias toggle + Brand/Case/Topic Delete + 1-click Auto-Watch switch) & Admin (Plan/Discount 1-click kt-switch + Delete, zero draft/version clutter)');
    } finally {
      await browser.close();
    }
  });
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
