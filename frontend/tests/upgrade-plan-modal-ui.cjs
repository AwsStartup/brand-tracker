// Unified Metronic upgrade-plan modal E2E: plan switch, coupon quote, payment method (SePay VietQR & VNPay), in-modal checkout, Light/Dark/Mobile.
const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');

const assets = path.resolve(__dirname, '../public');
const out = path.resolve(__dirname, '../../artifacts/ui-check/upgrade-plan-modal');

const plans = [
  { id: '939ce9bd-c782-4a55-855e-7e3ff399e001', name: 'Explorer', description: 'Khởi đầu nhanh cho cá nhân.', priceVnd: 149000, durationDays: 30, searchLimit: 30, published: true, planTier: 'Personal', includedSeats: 1, maxSeats: 1, extraSeatPriceVnd: 0 },
  { id: '939ce9bd-c782-4a55-855e-7e3ff399e002', name: 'Founder', description: 'Phân tích sâu nhiều giả thuyết và đối chiếu bằng chứng.', priceVnd: 399000, durationDays: 30, searchLimit: 100, published: true, recommended: true, planTier: 'Personal', includedSeats: 1, maxSeats: 1, extraSeatPriceVnd: 0 },
  { id: '939ce9bd-c782-4a55-855e-7e3ff399e004', name: 'Business Team', description: 'Cộng tác đội ngũ từ 5 thành viên và phân quyền RBAC theo khu vực.', priceVnd: 1990000, durationDays: 30, searchLimit: 500, published: true, planTier: 'Business', includedSeats: 5, maxSeats: 50, extraSeatPriceVnd: 99000 }
];

(async () => {
  await fs.mkdir(out, { recursive: true });
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const rel = pathname === '/' || !path.extname(pathname) ? '/index.html' : pathname;
    const file = path.resolve(assets, '.' + rel);
    if (!file.startsWith(assets + path.sep)) { res.writeHead(403).end(); return; }
    try {
      const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
      res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
      res.end(await fs.readFile(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  const errors = [], createdOrders = [], vnpayCalls = [];

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/**', async (route) => {
      const req = route.request();
      const p = new URL(req.url()).pathname;
      if (p === '/api/account/me') {
        return route.fulfill({ json: { enabled: true, realtimeEnabled: false, user: { id: 'u1', name: 'Nguyễn Minh', email: 'minh@brandtracker.local', role: 'Member' }, entitlement: { plan: 'Free', used: 1, limit: 5, end: '2026-12-01T00:00:00Z' } } });
      }
      if (p === '/api/account/csrf') return route.fulfill({ json: { token: 'csrf-upgrade-modal' } });
      if (p === '/api/billing/subscription') return route.fulfill({ json: { current: { plan: 'Free', used: 1, limit: 5, start: '2026-11-01T00:00:00Z', end: '2026-12-01T00:00:00Z' }, remaining: 4, upcoming: [], upcomingCount: 0 } });
      if (p === '/api/billing/plans') return route.fulfill({ json: { plans, proposals: [], freeSearchLimit: 5, checkoutEnabled: true, sepayEnabled: true, vnpayEnabled: true } });
      if (p === '/api/billing/quote' && req.method() === 'POST') {
        const body = req.postDataJSON();
        const found = plans.find((x) => x.id === body.planId) || plans[1];
        const code = (body.discountCode || '').trim().toUpperCase();
        if (code === 'BADCODE') return route.fulfill({ status: 400, json: { title: 'Mã giảm giá không hợp lệ hoặc đã hết hạn.' } });
        const discountVnd = code === 'SAVE20' ? Math.round(found.priceVnd * 0.2) : 0;
        return route.fulfill({ json: { planId: found.id, planName: found.name, listPriceVnd: found.priceVnd, discountVnd, amountVnd: found.priceVnd - discountVnd, discountCode: code === 'SAVE20' ? 'SAVE20' : null } });
      }
      if (p === '/api/billing/orders' && req.method() === 'POST') {
        const body = req.postDataJSON();
        createdOrders.push(body);
        const found = plans.find((x) => x.id === body.planId) || plans[1];
        const discountVnd = body.discountCode === 'SAVE20' ? Math.round(found.priceVnd * 0.2) : 0;
        const svgQr = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><rect width="180" height="180" fill="#fff"/><rect x="18" y="18" width="44" height="44" fill="#111"/><rect x="118" y="18" width="44" height="44" fill="#111"/><rect x="18" y="118" width="44" height="44" fill="#111"/><rect x="76" y="76" width="28" height="28" fill="#1d4ed8"/></svg>');
        return route.fulfill({
          json: {
            order: { id: 'ord-modal-1', planName: found.name, state: 'Pending', listPriceVnd: found.priceVnd, discountVnd, amountVnd: found.priceVnd - discountVnd, discountCode: body.discountCode || null, code: 'BT2026112901', expiresUtc: '2026-11-30T12:00:00Z' },
            bank: { bankName: 'MB Bank', bankAccount: '0123456789', bankAccountName: 'BRANDTRACKER JSC', vietQrUrl: svgQr },
            gateways: { sepay: true, vnpay: true }
          }
        });
      }
      if (p === '/api/billing/orders/ord-modal-1/vnpay' && req.method() === 'POST') {
        vnpayCalls.push(p);
        return route.fulfill({ json: { paymentUrl: '' } });
      }
      if (p === '/api/billing/orders') return route.fulfill({ json: [] });
      return route.fulfill({ json: {} });
    });

    await page.goto(origin + '/pricing', { waitUntil: 'networkidle' });
    // Click "Chọn gói" on Founder (second paid plan button)
    await page.locator('#plans table.bt-d10-pricing-table thead button', { hasText: 'Chọn gói' }).nth(1).click();

    const modal = page.locator('#kt_modal_upgrade_plan[open]');
    await modal.waitFor();

    // 1. Verify all 3 paid plans appear on the left, Founder selected by default
    assert.equal(await modal.locator('.bt-upgrade-plan-card').count(), 3);
    await page.waitForFunction(() => document.querySelector('#kt_modal_upgrade_plan .commercial-totals')?.textContent.includes('399.000'));

    // 2. Switch plan inside the modal to Business Team -> live perks & price update
    await modal.locator('.bt-upgrade-plan-card', { hasText: 'Business Team' }).click();
    await page.waitForFunction(() => document.querySelector('#kt_modal_upgrade_plan .commercial-totals')?.textContent.includes('1.990.000'));
    assert.ok((await modal.innerText()).includes('5 thành viên'));

    // 3. Type coupon code SAVE20 (verify focus stays on input while typing) and apply
    const codeInp = modal.locator('input[name="discountCode"]');
    await codeInp.click();
    await codeInp.type('SAVE20');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')), 'discountCode', 'Coupon input must retain focus while typing');
    await modal.getByRole('button', { name: 'Áp dụng', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#kt_modal_upgrade_plan .commercial-totals')?.textContent.includes('1.592.000'));

    // Screenshot 1: Step 1 Unified Modal Light
    await page.screenshot({ path: path.join(out, '01-upgrade-modal-step1-light.png') });

    // 4. Test switching Payment Method to VNPay -> CTA changes to "Thanh toán qua VNPay →"
    await modal.locator('.bt-pay-method-card', { hasText: 'Cổng thanh toán VNPay' }).click();
    await modal.getByRole('button', { name: 'Thanh toán qua VNPay →', exact: true }).waitFor();

    // Dark Mode Screenshot of Step 1 Modal (wait for paint/transition settle & assert dark contrast)
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
      document.documentElement.setAttribute('data-bs-theme', 'dark');
    });
    await page.waitForFunction(() => {
      const dlg = document.getElementById('kt_modal_upgrade_plan');
      const box = dlg?.querySelector('.bt-upgrade-modal-box');
      const couponLbl = dlg?.querySelector('form label');
      const couponInp = dlg?.querySelector('input[name="discountCode"]');
      return (
        box && getComputedStyle(box).backgroundColor === 'rgb(27, 29, 43)' &&
        couponLbl && getComputedStyle(couponLbl).color === 'rgb(248, 250, 252)' &&
        couponInp && getComputedStyle(couponInp).color === 'rgb(248, 250, 252)'
      );
    }, { timeout: 3000 });
    await page.screenshot({ path: path.join(out, '02-upgrade-modal-step1-dark.png') });

    // Switch back to Light & VietQR and submit order -> Step 2 Payment inside SAME modal
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
      document.documentElement.setAttribute('data-bs-theme', 'light');
    });
    await page.waitForFunction(() => {
      const box = document.querySelector('#kt_modal_upgrade_plan .bt-upgrade-modal-box');
      return box && getComputedStyle(box).backgroundColor === 'rgb(255, 255, 255)';
    }, { timeout: 3000 });
    await modal.locator('.bt-pay-method-card', { hasText: 'Chuyển khoản VietQR' }).click();
    await modal.getByRole('button', { name: 'Tạo đơn chuyển khoản', exact: true }).click();
    await modal.getByText('BT2026112901', { exact: false }).waitFor();
    assert.equal(createdOrders.length, 1);
    assert.deepEqual(createdOrders[0], { planId: plans[2].id, discountCode: 'SAVE20' });
    await page.screenshot({ path: path.join(out, '03-upgrade-modal-step2-checkout-light.png') });

    // Close modal & test Mobile viewport (390x844)
    await modal.getByRole('button', { name: 'Đóng hộp thoại' }).click();
    await modal.waitFor({ state: 'hidden' });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#plans table.bt-d10-pricing-table thead button', { hasText: 'Chọn gói' }).first().click();
    await modal.waitFor();
    await page.waitForFunction(() => document.querySelector('#kt_modal_upgrade_plan .commercial-totals')?.textContent.includes('149.000'));
    const mobOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert.equal(mobOverflow, false, 'Mobile upgrade modal must have zero document horizontal overflow');
    await page.screenshot({ path: path.join(out, '04-upgrade-modal-mobile-light.png') });

    assert.deepEqual(errors, [], `Unexpected page errors: ${errors.join('; ')}`);
    console.log('PASS upgrade-plan-modal-ui: plan picker, live coupon quote, SePay VietQR & VNPay selector, in-modal checkout, Light/Dark/Mobile.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
