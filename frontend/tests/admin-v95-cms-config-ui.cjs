const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const analytics = require('./fixtures/admin-analytics.cjs');

const publicRoot = path.resolve(__dirname, '../public');
const out = path.resolve(__dirname, '../../artifacts/ui-check/admin-v95-demo10');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

(async () => {
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(publicRoot, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(publicRoot + path.sep)) {
      res.writeHead(404).end();
      return;
    }
    fs.readFile(file, (error, data) => {
      if (error) {
        if (!path.extname(name) && !name.startsWith('/api/') && !name.startsWith('/health/')) {
          fs.readFile(path.join(publicRoot, 'index.html'), (e2, html) => {
            if (e2) { res.writeHead(404).end(); return; }
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(html);
          });
          return;
        }
        res.writeHead(404).end();
        return;
      }
      res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
      res.end(data);
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const errors = [];
    const writes = [];
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => errors.push(e.message));

    const publicConfig = {
      identity: {
        brandName: 'BrandTracker',
        brandTagline: 'Theo dõi vấn đề & đề xuất cải thiện thương hiệu có bằng chứng',
        announcementEnabled: false,
        announcementTone: 'primary',
        announcementText: 'Ra mắt gói Business đa ghế',
        announcementCtaLabel: 'Bảng giá',
        announcementCtaUrl: '/pricing',
        supportEmail: 'support@brandtracker.vn',
        copyrightText: '© 2026 BrandTracker'
      },
      landing: {
        heroBadge: 'BRAND ISSUE TRACKING & EVIDENCE-LINKED CRM',
        heroTitle: 'Theo dõi Vấn đề Thương hiệu & Đề xuất Giải pháp',
        heroAccent: 'Dựa Trên Bằng Chứng Gốc',
        heroSubtitle: 'Thu gom phản hồi công khai và điều phối CRM.',
        primaryCtaLabel: 'Bắt đầu miễn phí',
        secondaryCtaLabel: 'Đăng nhập hệ thống',
        workflowTitle: '4 Bước Từ Nhận Diện Đến Giải Quyết Vấn Đề',
        step1Title: 'Nhận diện thương hiệu',
        step1Desc: 'Thiết lập hồ sơ nhận diện.',
        step2Title: 'Thu gom tự động / thủ công',
        step2Desc: 'Cài lịch định kỳ hoặc nhập URL.',
        step3Title: 'Phân tích & Bằng chứng',
        step3Desc: 'Đối chiếu trích dẫn gốc.',
        step4Title: 'Xử lý trên CRM riêng tư',
        step4Desc: 'Điều phối Kanban & lịch.',
        ctaBannerTitle: 'Bắt đầu bảo vệ uy tín thương hiệu!',
        ctaBannerSubtitle: 'Khởi tạo miễn phí trong 30 giây.'
      },
      pricingAuth: {
        pricingBadge: 'BẢNG SO SÁNH TÍNH NĂNG & HẠN MỨC',
        pricingHeadline: 'Chọn gói phù hợp với quy mô theo dõi thương hiệu',
        pricingCycleNote: 'Không tự động gia hạn'
      },
      commercial: {
        registrationEnabled: true,
        freeSearchLimit: 5,
        orderExpiryHours: 24,
        defaultBusinessSeats: 5,
        defaultBusinessMaxSeats: 50,
        defaultExtraSeatPriceVnd: 99000
      },
      workspaceLimits: {
        maxBrandsPerWorkspace: 100,
        maxCasesPerWorkspace: 2000,
        maxActionsPerCase: 50,
        defaultDashboardDays: '14',
        defaultWorkspaceMode: 'basic'
      }
    };

    const billingGateways = {
      checkoutEnabled: true,
      sePayReady: true,
      bankName: 'MBBank',
      bankAccount: '0888999777',
      bankAccountName: 'CONG TY BRANDTRACKER',
      hasSePayWebhookKey: true,
      sePayKeyHint: 'sepa••••99',
      vnPayEnabled: true,
      vnPayReady: true,
      vnPayTmnCode: 'BTVNPAY1',
      hasVnPayHashSecret: true,
      vnPaySecretHint: 'vnpa••••88',
      vnPayPaymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
      vnPayReturnUrl: '',
      publishedPlansCount: 2,
      revision: 3
    };

    const siteSettingsModel = {
      groups: [
        {
          kind: 'site-identity',
          title: 'Thương hiệu & Thanh thông báo',
          description: 'Quản lý tên hệ thống và thanh thông báo nổi toàn trang.',
          applyMode: 'Immediate',
          status: 'Available',
          revision: 1,
          hash: 'hash-id-1',
          fields: [
            { key: 'brandName', label: 'Tên hệ thống', type: 'text', value: publicConfig.identity.brandName },
            { key: 'announcementEnabled', label: 'Bật thanh thông báo toàn hệ thống', type: 'boolean', value: publicConfig.identity.announcementEnabled },
            {
              key: 'announcementTone',
              label: 'Sắc thái thông báo',
              type: 'select',
              value: 'success',
              options: [
                { value: 'primary', label: 'Xanh tiêu chuẩn (Primary)' },
                { value: 'success', label: 'Xanh lá tích cực (Success)' }
              ]
            },
            { key: 'announcementText', label: 'Nội dung thông báo', type: 'textarea', value: publicConfig.identity.announcementText },
            { key: 'announcementCtaLabel', label: 'Nhãn nút trên thông báo', type: 'text', value: 'Xem gói Business' },
            { key: 'announcementCtaUrl', label: 'Đường dẫn nút thông báo', type: 'text', value: '/pricing' }
          ],
          history: [{ revision: 1, state: 'Published', hash: 'hash-id-1', createdUtc: '2026-11-27T12:00:00Z' }]
        },
        {
          kind: 'landing-content',
          title: 'Nội dung Trang chủ (CMS)',
          description: 'Chỉnh sửa tiêu đề Hero và quy trình trên Trang chủ.',
          applyMode: 'Immediate',
          status: 'Available',
          revision: 2,
          hash: 'hash-ld-2',
          fields: [
            { key: 'heroBadge', label: 'Nhãn huy hiệu Hero', type: 'text', value: publicConfig.landing.heroBadge },
            { key: 'heroTitle', label: 'Tiêu đề chính Trang chủ', type: 'text', value: publicConfig.landing.heroTitle },
            { key: 'heroAccent', label: 'Cụm tiêu đề nhấn màu', type: 'text', value: publicConfig.landing.heroAccent },
            { key: 'heroSubtitle', label: 'Mô tả dẫn nhập Hero', type: 'textarea', value: publicConfig.landing.heroSubtitle }
          ],
          history: []
        },
        {
          kind: 'commercial-policy',
          title: 'Chính sách Thương mại & Đăng ký',
          description: 'Điều chỉnh mở/đóng đăng ký mới và hạn mức miễn phí.',
          applyMode: 'Immediate',
          status: 'Available',
          revision: 1,
          hash: 'hash-cm-1',
          fields: [
            { key: 'registrationEnabled', label: 'Cho phép đăng ký tài khoản mới', type: 'boolean', value: true },
            { key: 'freeSearchLimit', label: 'Hạn mức lượt miễn phí / tháng UTC', type: 'number', min: 0, max: 1000, value: 5 }
          ],
          history: []
        }
      ]
    };

    const sysConfigModel = {
      groups: [
        {
          kind: 'graph',
          title: 'Đồ thị bằng chứng',
          description: 'Giới hạn điểm hiển thị trên đồ thị.',
          applyMode: 'NextOperation',
          status: 'Available',
          revision: 4,
          hash: 'hash-g-4',
          fields: [{ key: 'maxPrimaryNodes', label: 'Số điểm chính mặc định', type: 'number', min: 10, max: 160, value: 80 }],
          history: []
        }
      ]
    };

    await page.route('**/api/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const p = url.pathname;
      if (req.method() !== 'GET') {
        writes.push({ path: p, method: req.method(), body: req.postData() ? req.postDataJSON() : null });
      }

      if (p === '/api/config/public') return route.fulfill({ json: publicConfig });
      if (p === '/api/account/me') {
        return route.fulfill({
          json: {
            enabled: true,
            user: { id: 'admin-1', name: 'Minh Quân Admin', email: 'admin@brandtracker.vn', role: 'Admin' },
            entitlement: { plan: 'Admin', used: 0, limit: 999, end: '2026-12-31T00:00:00Z' },
            activeWorkspace: { id: 'ws-1', name: 'BrandTracker HQ', role: 'Owner', isOwner: true, permissions: [] },
            workspaces: []
          }
        });
      }
      if (p === '/api/account/csrf') return route.fulfill({ json: { token: 'csrf-v95' } });
      if (p === '/api/status') return route.fulfill({ json: { sources: [], intelligence: { configured: true } } });
      if (p === '/api/search') return route.fulfill({ json: { items: [], total: 0 } });
      if (p === '/api/research/communities') return route.fulfill({ json: { items: [] } });
      if (p === '/api/billing/plans') {
        return route.fulfill({
          json: {
            plans: [],
            proposals: [],
            freeSearchLimit: publicConfig.commercial.freeSearchLimit,
            checkoutEnabled: billingGateways.checkoutEnabled,
            sepayEnabled: true,
            vnpayEnabled: true
          }
        });
      }
      if (p === '/api/admin/overview') {
        return route.fulfill({
          json: {
            customers: 48,
            activeSubscriptions: 19,
            collectedVnd: 28950000,
            pendingOrders: 2,
            collectedThisMonthVnd: 9450000,
            paymentsToReview: 1,
            searchesThisMonth: 642,
            crawlBacklog: 3,
            sepayConfigured: true,
            vnpayConfigured: true,
            checkoutEnabled: billingGateways.checkoutEnabled,
            registrationEnabled: publicConfig.commercial.registrationEnabled
          }
        });
      }
      if (p === '/api/admin/users') {
        return route.fulfill({
          json: {
            total: 2,
            items: [
              { id: 'u-1', name: 'Lê Hoàng Thảo', email: 'thao@enterprise.vn', role: 'Member', disabled: false },
              { id: 'admin-1', name: 'Minh Quân Admin', email: 'admin@brandtracker.vn', role: 'Admin', disabled: false }
            ]
          }
        });
      }
      if (p === '/api/admin/plans') {
        return route.fulfill({
          json: [
            { id: 'p-1', name: 'Gói Chuyên Nghiệp', description: 'Theo dõi đa kênh', priceVnd: 399000, durationDays: 30, searchLimit: 120, published: true, planTier: 'Personal', includedSeats: 1, maxSeats: 1, extraSeatPriceVnd: 0 },
            { id: 'p-2', name: 'Business Team 5 Ghế', description: 'Dùng chung quota & RBAC Kanban', priceVnd: 990000, durationDays: 30, searchLimit: 400, published: true, planTier: 'Business', includedSeats: 5, maxSeats: 50, extraSeatPriceVnd: 99000 }
          ]
        });
      }
      if (p === '/api/admin/billing-gateways') {
        if (req.method() === 'PUT') {
          const b = req.postDataJSON();
          Object.assign(billingGateways, {
            checkoutEnabled: b.checkoutEnabled,
            bankName: b.bankName,
            bankAccount: b.bankAccount,
            bankAccountName: b.bankAccountName,
            vnPayEnabled: b.vnPayEnabled,
            vnPayTmnCode: b.vnPayTmnCode
          });
          billingGateways.revision++;
        }
        return route.fulfill({ json: billingGateways });
      }
      if (p === '/api/admin/orders') return route.fulfill({ json: { items: [], total: 0, confirmedGrossVnd: 28950000 } });
      if (p === '/api/admin/payments') return route.fulfill({ json: { items: [], total: 0 } });
      if (p === '/api/admin/audit') return route.fulfill({ json: [] });
      if (p === '/api/admin/discounts') return route.fulfill({ json: [] });
      if (p === '/api/admin/analytics/studio') return route.fulfill({ json: analytics() });
      if (p === '/api/admin/system-config') return route.fulfill({ json: sysConfigModel });
      if (p === '/api/admin/site-settings') return route.fulfill({ json: siteSettingsModel });
      if (p === '/api/admin/site-settings/site-identity/publish') {
        const vals = req.postDataJSON().values;
        Object.assign(publicConfig.identity, vals);
        siteSettingsModel.groups[0].revision++;
        siteSettingsModel.groups[0].fields.forEach((f) => {
          if (f.key in vals) f.value = vals[f.key];
        });
        return route.fulfill({ json: { revision: siteSettingsModel.groups[0].revision, state: 'Published' } });
      }
      if (p === '/api/admin/site-settings/landing-content/publish') {
        const vals = req.postDataJSON().values;
        Object.assign(publicConfig.landing, vals);
        siteSettingsModel.groups[1].revision++;
        siteSettingsModel.groups[1].fields.forEach((f) => {
          if (f.key in vals) f.value = vals[f.key];
        });
        return route.fulfill({ json: { revision: siteSettingsModel.groups[1].revision, state: 'Published' } });
      }
      return route.fulfill({ json: [] });
    });

    const base = 'http://127.0.0.1:' + server.address().port;
    fs.mkdirSync(out, { recursive: true });

    // 1. Verify Metronic v9.5.0 Tailwind Demo 10 Shell (#13141c dark sidebar + rounded inset frame)
    await page.goto(base + '/admin');
    await page.waitForFunction(() => document.querySelector('[data-page="admin"]')?.dataset.adminReady === 'true');
    const shell = page.locator('[data-admin-shell]');
    await shell.waitFor();
    assert.equal(await shell.evaluate((el) => el.classList.contains('bt-v95-demo10')), true);

    const sidebarBg = await page.locator('#bt-admin-sidebar').evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.equal(sidebarBg, 'rgb(19, 20, 28)', 'Admin sidebar must use Metronic v9.5.0 Demo 10 #13141c obsidian surface');
    assert.equal(await page.locator('#kt_header').isVisible(), false, 'Web Product v8 header must stay hidden inside Admin');
    assert.equal(await page.locator('#studio-sidebar').isVisible(), false, 'Web Product v8 sidebar must stay hidden inside Admin');

    await page.locator('#studio-analytics .analytics-chart svg').first().waitFor();
    await page.screenshot({ path: path.join(out, '01-overview-light.png') });

    // Dark mode check on Overview
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
      document.documentElement.dataset.bsTheme = 'dark';
    });
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(out, '02-overview-dark.png') });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
      document.documentElement.dataset.bsTheme = 'light';
    });

    // 2. Customers screen with CSS monogram avatars (0 <img> inside #admin-users)
    await page.evaluate(() => BrandTrackerAdmin.navigate('customers'));
    await page.locator('#admin-users .bt-v95-user-monogram').first().waitFor();
    assert.equal(await page.locator('#admin-users img').count(), 0);
    await page.screenshot({ path: path.join(out, '03-customers-light.png') });

    // 3. Plans + Interactive VietQR SePay & VNPay Gateway Configuration
    await page.evaluate(() => BrandTrackerAdmin.navigate('plans'));
    const gwForm = page.locator('#billing-gateways-form');
    await gwForm.waitFor({ state: 'visible' });
    assert.equal(await gwForm.locator('[name="bankName"]').inputValue(), 'MBBank');
    await gwForm.locator('[name="bankName"]').fill('Vietcombank Enterprise');
    await gwForm.getByRole('button', { name: 'Lưu cổng thanh toán' }).click();
    await page.waitForFunction(() => document.getElementById('billing-gateways-summary')?.textContent.includes('Phiên bản #4'));
    assert.equal(writes.some((w) => w.path === '/api/admin/billing-gateways' && w.body.bankName === 'Vietcombank Enterprise'), true);
    await page.screenshot({ path: path.join(out, '04-plans-gateways-light.png') });

    // 4. Sidebar Quick Shortcut -> System Config & Site Content CMS -> Live Hydration on Web Product!
    await page.locator('.bt-v95-quick-cta').click();
    const configRoot = page.locator('#system-config');
    await configRoot.locator('#bt-tab-site-identity[aria-selected="true"]').waitFor();
    await configRoot.getByLabel('Tên hệ thống').fill('BrandTracker Cloud');
    await configRoot.getByLabel('Bật thanh thông báo toàn hệ thống').click();
    await configRoot.getByLabel('Nội dung thông báo').fill('Thông báo từ Admin CMS: Đã kích hoạt gói Business 10 ghế!');
    await configRoot.getByRole('button', { name: 'Xuất bản', exact: true }).click();
    await configRoot.getByRole('dialog').getByRole('button', { name: 'Xác nhận xuất bản', exact: true }).click();
    await configRoot.getByText('Đã xuất bản. Đã áp dụng trực tiếp lên toàn hệ thống.').waitFor();
    await page.screenshot({ path: path.join(out, '05-system-cms-light.png') });

    // Also edit Landing Hero Title in landing-content group
    await configRoot.locator('#bt-tab-landing-content').click();
    await configRoot.getByLabel('Tiêu đề chính Trang chủ').fill('Quản Trị Rủi Ro Thương Hiệu Toàn Diện');
    await configRoot.getByRole('button', { name: 'Xuất bản', exact: true }).click();
    await configRoot.getByRole('dialog').getByRole('button', { name: 'Xác nhận xuất bản', exact: true }).click();
    await configRoot.getByText('Đã xuất bản. Đã áp dụng trực tiếp lên toàn hệ thống.').waitFor();

    // Mobile 390x844 check on Admin
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'No mobile horizontal overflow');
    await page.screenshot({ path: path.join(out, '06-admin-mobile-390.png') });
    await page.setViewportSize({ width: 1440, height: 1000 });

    // 5. Switch to Web Product Workspace (/brands) + Guest Landing (/landing) and verify strict template separation + live CMS updates!
    await page.evaluate(() => showPage('brands'));
    await page.locator('#kt_header').waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => document.body.classList.contains('bt-admin-active')), false);
    const banner = page.locator('#bt-global-announcement-banner');
    await banner.waitFor({ state: 'visible' });
    assert.match(await banner.innerText(), /Thông báo từ Admin CMS: Đã kích hoạt gói Business 10 ghế!/);
    assert.equal(await page.locator('#kt_header .metronic-brand span').innerText(), 'BrandTracker Cloud');

    // Open guest session on /landing to verify published Landing Hero Title & Brand Name
    const guestPage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    await guestPage.route('**/api/**', async (route) => {
      const p = new URL(route.request().url()).pathname;
      if (p === '/api/config/public') return route.fulfill({ json: publicConfig });
      if (p === '/api/account/me') return route.fulfill({ json: { enabled: true, user: null } });
      if (p === '/api/billing/plans') return route.fulfill({ json: { plans: [], proposals: [], freeSearchLimit: 5, checkoutEnabled: true } });
      return route.fulfill({ json: [] });
    });
    await guestPage.goto(base + '/landing');
    await guestPage.locator('#demo10-landing-page').waitFor({ state: 'visible' });
    assert.match(await guestPage.locator('#bt-landing-home h1').innerText(), /Quản Trị Rủi Ro Thương Hiệu Toàn Diện/);
    assert.equal(await guestPage.locator('#bt-landing-home .bt-landing-header a[href="/landing"] span').innerText(), 'BrandTracker Cloud');
    await guestPage.screenshot({ path: path.join(out, '07-web-landing-cms-synced.png') });
    await guestPage.close();

    assert.deepEqual(errors, []);
    console.log('PASS Metronic v9.5.0 Demo 10 Admin Portal + Billing Gateways + Dynamic Site Content CMS & Strict Dual-Template Isolation');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
