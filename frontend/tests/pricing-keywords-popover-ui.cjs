// Pricing keywords + Metronic native (i) popover E2E & visual verification (Light, Dark, Mobile).
const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');

const assets = path.resolve(__dirname, '../public');
const out = path.resolve(__dirname, '../../artifacts/ui-check/pricing-keywords');

const plansPayload = {
  plans: [
    {
      id: '1a72fbf9-6921-43a4-86cd-9c50ba39b4fb',
      name: 'Founder',
      description: 'Đào sâu nhiều giả thuyết, đối chiếu nhu cầu và feedback trong một chu kỳ nghiên cứu.',
      priceVnd: 399000,
      durationDays: 30,
      searchLimit: 100,
      published: true,
      recommended: true,
      planTier: 'Personal',
      includedSeats: 1,
      maxSeats: 1,
      extraSeatPriceVnd: 0
    },
    {
      id: '939ce9bd-c782-4a55-855e-7e3ff399e004',
      name: 'Business Team',
      description: 'Không gian cộng tác từ 5 thành viên (hỗ trợ mua thêm ghế), dùng chung hạn mức nghiên cứu, phân quyền RBAC theo module và điều phối công việc trên Kanban nhóm.',
      priceVnd: 1990000,
      durationDays: 30,
      searchLimit: 500,
      published: true,
      planTier: 'Business',
      includedSeats: 5,
      maxSeats: 50,
      extraSeatPriceVnd: 99000
    }
  ],
  freeSearchLimit: 5,
  checkoutEnabled: true,
  sepayEnabled: true,
  vnpayEnabled: true,
  proposals: []
};

(async () => {
  await fs.mkdir(out, { recursive: true });
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const rel = pathname === '/' || !path.extname(pathname) ? '/index.html' : pathname;
    const file = path.resolve(assets, '.' + rel);
    if (!file.startsWith(assets + path.sep)) { res.writeHead(403).end(); return; }
    try {
      const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.png': 'image/png' };
      res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
      res.end(await fs.readFile(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  const errors = [];

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/**', async (route) => {
      const p = new URL(route.request().url()).pathname;
      if (p === '/api/auth/session') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ enabled: true, user: { id: 'u-1', name: 'Test User', email: 'user@brandtracker.local', role: 'BusinessUser' }, entitlement: { plan: 'Free', used: 1, limit: 5 } }) });
      }
      if (p === '/api/billing/plans') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(plansPayload) });
      }
      if (p === '/api/billing/orders' || p === '/api/crm/brands' || p === '/api/workspaces') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
      }
      if (p === '/api/config/public') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
    });

    await page.goto(origin + '/pricing', { waitUntil: 'networkidle' });
    await page.locator('#plans table.bt-d10-pricing-table tbody tr').first().waitFor();

    // 1. Assert simplified keywords are rendered and old verbose jargon labels are gone
    const tableText = await page.locator('#plans').innerText();
    for (const kw of ['Thành viên', 'Lượt phân tích', 'Phân quyền nhóm', 'Bảng công việc', 'Lọc thương hiệu', '2 chế độ xem', 'Xem lại miễn phí', 'Ghế lẻ & Ưu đãi']) {
      assert.ok(tableText.includes(kw), `Expected pricing keyword "${kw}" in table`);
    }
    for (const verbose of [
      'Phân quyền chi tiết RBAC theo module',
      'Bảng Kanban 2 chế độ (Vấn đề & Đầu việc',
      'Thiết lập nhận diện thương hiệu & từ khóa loại trừ',
      'Chế độ kép Người thường & Chuyên gia',
      'Đọc lại lịch sử báo cáo & tìm từ khóa Hội thoại không trừ lượt',
      'Mua thêm ghế lẻ trả trước theo ngày còn lại'
    ]) {
      assert.ok(!tableText.includes(verbose), `Verbose label should be removed from table text: "${verbose}"`);
    }
    assert.ok(tableText.includes('Làm việc nhóm'), 'Long Business Team description should be summarized cleanly');
    assert.ok(tableText.includes('Đào sâu nhiều giả thuyết'), 'Founder description should cut cleanly at clause boundary');
    assert.ok(tableText.includes('5 thành viên'), 'Business Team seats should stay concise');
    assert.ok(tableText.includes('5 lượt / tháng'), 'Free quota should omit raw UTC text from visible label');

    // Screenshot 1: Clean Light Pricing Table
    await page.screenshot({ path: path.join(out, '01-pricing-light.png'), fullPage: false });

    // 2. Test keyboard Tab / focus opening popover on "Phân quyền nhóm"
    const rbacTrigger = page.locator('[aria-label="Giải thích Phân quyền nhóm"]');
    await rbacTrigger.waitFor();
    await rbacTrigger.focus();
    const openPopover = page.locator('body > .popover.show .popover-body');
    await openPopover.waitFor({ state: 'visible' });
    const rbacPopText = await openPopover.innerText();
    assert.ok(rbacPopText.includes('RBAC') && rbacPopText.includes('Kanban'), `Expected detailed RBAC explanation in popover, got: ${rbacPopText}`);
    await page.screenshot({ path: path.join(out, '02-pricing-light-popover-tab.png'), fullPage: false });

    // Escape closes popover
    await page.keyboard.press('Escape');
    await openPopover.waitFor({ state: 'hidden' });

    // 3. Test click opening popover on Business Team summarized description & Free UTC quota
    const bizDescTrigger = page.locator('[aria-label="Xem mô tả gói Business Team"]');
    await bizDescTrigger.click();
    await openPopover.waitFor({ state: 'visible' });
    assert.ok((await openPopover.innerText()).includes('phân quyền RBAC theo module'), 'Full DB description should appear in popover');
    await bizDescTrigger.click();
    await openPopover.waitFor({ state: 'hidden' });

    const freeQuotaTrigger = page.locator('[aria-label="Chi tiết lượt gói Free"]');
    await freeQuotaTrigger.click();
    await openPopover.waitFor({ state: 'visible' });
    assert.ok((await openPopover.innerText()).includes('UTC'), 'UTC explanation should appear in Free quota popover');
    await page.keyboard.press('Escape');
    await openPopover.waitFor({ state: 'hidden' });

    // 4. Switch to Dark mode and capture with popover open on "Bảng công việc"
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
      document.documentElement.setAttribute('data-bs-theme', 'dark');
    });
    const kanbanTrigger = page.locator('[aria-label="Giải thích Bảng công việc"]');
    await kanbanTrigger.click();
    await openPopover.waitFor({ state: 'visible' });
    assert.ok((await openPopover.innerText()).includes('Kanban'), 'Kanban details should show on click in Dark mode');
    await page.screenshot({ path: path.join(out, '03-pricing-dark-popover-click.png'), fullPage: false });
    await page.keyboard.press('Escape');

    // 5. Mobile viewport (390x844 Light): verify click/tap opens unclipped popover & no page overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
      document.documentElement.setAttribute('data-bs-theme', 'light');
    });
    await page.locator('[aria-label="Giải thích 2 chế độ xem"]').scrollIntoViewIfNeeded();
    await page.locator('[aria-label="Giải thích 2 chế độ xem"]').click();
    await openPopover.waitFor({ state: 'visible' });
    const popBox = await page.locator('body > .popover.show').boundingBox();
    assert.ok(popBox && popBox.x >= 0 && popBox.x + popBox.width <= 391, `Mobile popover should stay inside viewport, got ${JSON.stringify(popBox)}`);
    const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert.equal(pageOverflow, false, 'Mobile /pricing should have no document-level horizontal overflow');
    await page.screenshot({ path: path.join(out, '04-pricing-mobile-popover.png'), fullPage: false });

    assert.deepEqual(errors, [], `Unexpected page errors: ${errors.join('; ')}`);
    console.log('Pricing keywords + native (i) popover E2E passed (Light, Dark, Mobile, Tab/Escape/Click).');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
