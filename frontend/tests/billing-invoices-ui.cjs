// Comprehensive Playwright E2E test for BrandTracker Billing, Payment & Invoice 1 + Transaction History (/billing, /invoices/:id)
const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const withStaticUI = require('./static-ui-server.cjs');

const out = path.resolve(__dirname, '../../artifacts/ui-check/billing-invoices');

async function auditRegion(page, selector) {
  return page.locator(selector).first().evaluate((root) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const rgb = (s) => {
      if (s && s.startsWith('rgb')) return (s.match(/[\d.]+/g) || []).map(Number);
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = s || '#ffffff';
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const lum = (c) => c.slice(0, 3)
      .map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
      .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);

    const contrastFailures = [];
    const smallTargets = [];
    for (const e of root.querySelectorAll('*')) {
      const box = e.getBoundingClientRect();
      const style = getComputedStyle(e);
      if (!box.width || !box.height || style.visibility !== 'visible' || e.closest('[hidden]')) continue;
      if (innerWidth <= 640 && e.matches('button,select,input:not([type=hidden]),a.btn') && !e.disabled) {
        if (box.height < 43.99) {
          smallTargets.push({ tag: e.tagName, text: (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 45), height: +box.height.toFixed(1) });
        }
      }
      if (e.closest('button:disabled') || e.matches('input,textarea,option') || e.closest('svg,canvas,[aria-hidden=true]')) continue;
      if (![...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) continue;
      const chain = [];
      for (let p = e; p; p = p.parentElement) chain.unshift(p);
      const bg = chain.reduce((base, p) => {
        const c = rgb(getComputedStyle(p).backgroundColor);
        const a = c[3] ?? 1;
        return base.map((v, i) => v * (1 - a) + c[i] * a);
      }, [255, 255, 255]);
      const fgRaw = rgb(style.color);
      const fgA = fgRaw[3] ?? 1;
      const fg = bg.map((v, i) => v * (1 - fgA) + fgRaw[i] * fgA);
      const l = [lum(fg), lum(bg)].sort((a, b) => a - b);
      const ratio = +((l[1] + 0.05) / (l[0] + 0.05)).toFixed(2);
      const fsPx = parseFloat(style.fontSize);
      const min = fsPx >= 24 || (fsPx >= 18.66 && +style.fontWeight >= 700) ? 3 : 4.5;
      if (ratio + 0.005 < min) {
        contrastFailures.push({ text: e.textContent.trim().slice(0, 60), cls: String(e.className || '').slice(0, 50), ratio, min, color: style.color, bg: `rgb(${bg.map((x) => Math.round(x)).join(',')})` });
      }
    }
    const overflow = document.documentElement.scrollWidth > innerWidth + 1;
    return { overflow, contrastFailures, smallTargets };
  });
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  await withStaticUI(async (base) => {
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));

      const orderPendingId = '11111111-1111-1111-1111-111111111111';
      const orderPaidId = '22222222-2222-2222-2222-222222222222';
      const orderExpiredId = '33333333-3333-3333-3333-333333333333';
      const fakeQr = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="168" height="168" viewBox="0 0 168 168"><rect width="168" height="168" fill="#fff"/><rect x="12" y="12" width="44" height="44" fill="#111827"/><rect x="112" y="12" width="44" height="44" fill="#111827"/><rect x="12" y="112" width="44" height="44" fill="#111827"/><rect x="70" y="70" width="28" height="28" fill="#005fb8"/></svg>');

      const orders = [
        {
          id: orderPendingId,
          code: 'BT-20261129-009',
          planName: 'Business Team 30 ngày',
          orderKind: 'Subscription',
          seatsCount: 5,
          amountVnd: 1192000,
          listPriceVnd: 1490000,
          discountVnd: 298000,
          discountCode: 'LAUNCH20',
          durationDays: 30,
          searchLimit: 400,
          state: 'Pending',
          createdUtc: '2026-11-29T01:30:00Z',
          expiresUtc: '2026-12-05T01:30:00Z',
          paidUtc: null,
          startsUtc: null,
          endsUtc: null
        },
        {
          id: orderPaidId,
          code: 'BT-20261029-004',
          planName: 'Business Pro 30 ngày',
          orderKind: 'Subscription',
          seatsCount: 1,
          amountVnd: 399000,
          listPriceVnd: 399000,
          discountVnd: 0,
          discountCode: null,
          durationDays: 30,
          searchLimit: 120,
          state: 'Paid',
          createdUtc: '2026-10-29T03:00:00Z',
          expiresUtc: '2026-10-30T03:00:00Z',
          paidUtc: '2026-10-29T03:04:12Z',
          startsUtc: '2026-10-29T03:04:12Z',
          endsUtc: '2026-11-28T03:04:12Z'
        },
        {
          id: orderExpiredId,
          code: 'BT-20260915-001',
          planName: 'Starter 30 ngày',
          orderKind: 'Subscription',
          seatsCount: 1,
          amountVnd: 199000,
          listPriceVnd: 199000,
          discountVnd: 0,
          discountCode: null,
          durationDays: 30,
          searchLimit: 40,
          state: 'Expired',
          createdUtc: '2026-09-15T06:00:00Z',
          expiresUtc: '2026-09-16T06:00:00Z',
          paidUtc: null,
          startsUtc: null,
          endsUtc: null
        }
      ];

      await page.route('**/api/**', async (route) => {
        const url = new URL(route.request().url());
        const p = decodeURIComponent(url.pathname);
        let json = [];
        if (p === '/api/account/csrf') json = { token: 'csrf-inv-1' };
        else if (p === '/api/account/me') {
          json = {
            enabled: true,
            user: { id: 'u-billing-1', name: 'Nguyễn Minh Quân', email: 'quan.nguyen@acme.vn', role: 'Member' },
            entitlement: { plan: 'Business Pro 30 ngày', used: 42, limit: 120, end: '2026-11-28T03:04:12Z' },
            activeWorkspace: { id: 'ws-1', name: 'Acme Brand Team', role: 'Owner', isOwner: true }
          };
        } else if (p === '/api/config/public') {
          json = { identity: { brandName: 'BrandTracker', supportEmail: 'billing@brandtracker.vn' } };
        } else if (p === '/api/billing/subscription') {
          json = {
            current: { plan: 'Business Pro 30 ngày', used: 42, limit: 120, start: '2026-10-29T03:04:12Z', end: '2026-11-28T03:04:12Z' },
            remaining: 78,
            upcomingCount: 0,
            upcoming: [],
            pendingOrder: orders[0]
          };
        } else if (p === '/api/billing/plans') {
          json = { plans: [], proposals: [], freeSearchLimit: 10, checkoutEnabled: true, sepayEnabled: true, vnpayEnabled: true };
        } else if (p === '/api/billing/orders') {
          json = orders;
        } else if (p.startsWith('/api/billing/orders/')) {
          const id = p.split('/').pop();
          const ord = orders.find((o) => o.id === id) || orders[0];
          json = {
            order: ord,
            bank: {
              bankName: 'MB Bank (Quân Đội)',
              bankAccount: '039988886666',
              bankAccountName: 'CONG TY BRANDTRACKER VN',
              vietQrUrl: ord.state === 'Pending' ? fakeQr : ''
            },
            gateways: { sepay: true, vnpay: true }
          };
        } else if (p === '/api/status') {
          json = { sources: [], intelligence: { configured: false } };
        } else if (p === '/api/search') {
          json = { items: [], total: 0 };
        } else if (p === '/api/research/communities') {
          json = { items: [] };
        } else if (p === '/api/crm/brands') {
          json = [];
        } else if (p === '/api/crm/cases') {
          json = { items: [], total: 0 };
        }
        await route.fulfill({ json });
      });

      // 1. Direct navigation to /billing -> loads latest pending invoice (Invoice 1 layout + QR + VNPay + History)
      await page.goto(`${base}/billing`, { waitUntil: 'networkidle' });
      const root = page.locator('#demo10-billing-page');
      await root.waitFor({ state: 'visible' });
      await root.locator('#bt-invoice-view').waitFor({ state: 'visible' });
      assert.match(await root.locator('#bt-invoice-view').innerText(), /Hóa đơn #BT-20261129-009/);
      assert.match(await root.locator('#bt-invoice-view').innerText(), /LAUNCH20/);
      assert.match(await root.locator('#bt-invoice-payment-sidebar').innerText(), /039988886666/);
      assert.equal(await root.locator('#bt-invoice-vnpay-btn').isVisible(), true);
      assert.equal(await root.locator('.bt-billing-history-table tbody tr').count(), 3);

      // Audit Light mode WCAG AA & screenshot
      const lightAudit = await auditRegion(page, '#demo10-billing-page');
      assert.equal(lightAudit.overflow, false, 'Zero overflow Light 1440');
      assert.deepEqual(lightAudit.contrastFailures, [], 'Zero WCAG AA failures Light 1440');
      await page.waitForTimeout(180);
      await page.screenshot({ path: path.join(out, 'billing-pending-light-1440.png'), fullPage: true, animations: 'disabled' });

      // 2. Click Paid order in Transaction History -> switches Invoice 1 cleanly & updates URL
      await root.locator(`tr[data-invoice-row="${orderPaidId}"]`).click();
      await page.waitForFunction(() => document.querySelector('#bt-invoice-view')?.textContent.includes('BT-20261029-004'));
      assert.match(await root.locator('#bt-invoice-view').innerText(), /Đã thanh toán/);
      assert.equal(await root.locator('#bt-invoice-vnpay-btn').count(), 0, 'Paid invoice hides pending VNPay button');
      assert.ok(page.url().includes(`/invoices/${orderPaidId}`), 'URL updated to /invoices/:id');

      // Filter chips & search input
      await root.locator('[data-billing-filter="paid"]').click();
      assert.equal(await root.locator('.bt-billing-history-table tbody tr').count(), 1);
      await root.locator('[data-billing-filter="all"]').click();
      assert.equal(await root.locator('.bt-billing-history-table tbody tr').count(), 3);
      await root.locator('#bt-billing-search-input').fill('Starter');
      assert.equal(await root.locator('.bt-billing-history-table tbody tr').count(), 1);
      await root.locator('#bt-billing-search-input').fill('');
      assert.equal(await root.locator('.bt-billing-history-table tbody tr').count(), 3);

      // 3. Dark mode 1440x1000 audit & screenshot (viewing Paid invoice)
      await page.locator('#theme-toggle').click();
      await page.waitForTimeout(100);
      const darkAudit = await auditRegion(page, '#demo10-billing-page');
      assert.equal(darkAudit.overflow, false, 'Zero overflow Dark 1440');
      assert.deepEqual(darkAudit.contrastFailures, [], 'Zero WCAG AA failures Dark 1440');
      await page.waitForTimeout(180);
      await page.screenshot({ path: path.join(out, 'billing-paid-dark-1440.png'), fullPage: true, animations: 'disabled' });

      // 4. Switch back to Light + Mobile 390x844 audit & screenshot
      await page.locator('#theme-toggle').click();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(260);
      const mobileAudit = await auditRegion(page, '#demo10-billing-page');
      assert.equal(mobileAudit.overflow, false, 'Zero overflow Mobile 390');
      assert.deepEqual(mobileAudit.smallTargets, [], 'All mobile targets >= 44px');
      await page.screenshot({ path: path.join(out, 'billing-mobile-light-390.png'), fullPage: true, animations: 'disabled' });

      // 5. Verify direct deep-link /invoices/:id load
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(`${base}/invoices/${orderPaidId}`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.querySelector('#bt-invoice-view')?.textContent.includes('BT-20261029-004'));

      assert.deepEqual(errors, [], 'Zero uncaught pageerror');
      console.log('PASS billing-invoices-ui: Invoice 1 template, pending VietQR/VNPay, paid invoice switch, history filters/search, deep-link /invoices/:id, WCAG AA light/dark & 390px mobile.');
    } finally {
      await browser.close();
    }
  });
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
