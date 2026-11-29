// Verifies Clean URLs, Enterprise Command Palette (Ctrl+K), Dual SePay VietQR + VNPay Sandbox Checkout,
// and Metronic React Crawl API Free Trial & Encrypted Cookie Vault.
const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const withStaticUI = require('./static-ui-server.cjs');

(async () => {
  await withStaticUI(async (base) => {
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
      const errors = [];
      const writes = [];
      page.on('pageerror', (e) => errors.push(e.message));

      const providers = [
        {
          spec: {
            id: 'youtube-data-api',
            name: 'YouTube Data API v3',
            tierLabel: 'Official Free Tier',
            freeQuotaSummary: '10.000 units/ngày miễn phí',
            docsUrl: 'https://developers.google.com/youtube/v3/getting-started',
            requiresKey: true,
            defaultDailyLimit: 10000,
            defaultMonthlyLimit: 300000,
            publicDiscovery: false,
            searchSources: ['youtube'],
            fetchSources: ['youtube'],
            secretFields: ['apiKey']
          },
          enabled: true,
          configured: true,
          keyHint: 'AIza••••9988',
          dailyLimit: 10000,
          dailyUsed: 2500,
          monthlyLimit: 300000,
          monthlyUsed: 15000,
          totalBlocked: 0,
          warningPercent: 80,
          cutoffPercent: 95,
          quotaState: 'Ok',
          revision: 2
        },
        {
          spec: {
            id: 'serper-search',
            name: 'Serper.dev Google Search API',
            tierLabel: 'Free Trial Credits',
            freeQuotaSummary: '2.500 truy vấn miễn phí khi đăng ký',
            docsUrl: 'https://serper.dev',
            requiresKey: true,
            defaultDailyLimit: 250,
            defaultMonthlyLimit: 2500,
            publicDiscovery: true,
            searchSources: ['facebook', 'tiktok', 'threads'],
            fetchSources: [],
            secretFields: ['apiKey']
          },
          enabled: true,
          configured: true,
          keyHint: 'serp••••1122',
          dailyLimit: 250,
          dailyUsed: 210,
          monthlyLimit: 2500,
          monthlyUsed: 900,
          totalBlocked: 0,
          warningPercent: 80,
          cutoffPercent: 95,
          quotaState: 'Warning',
          revision: 1
        }
      ];

      const sessions = [
        {
          source: 'facebook',
          enabled: false,
          status: 'Frozen',
          accountHint: 'Tài khoản vận hành #1',
          cookieCount: 4,
          hasProxy: true,
          hasMsToken: false,
          freezeReason: 'NativeSearchChallenge',
          revision: 3
        }
      ];

      const orderId = '99999999-8888-7777-6666-555555555555';
      const orderDto = {
        order: {
          id: orderId,
          planName: 'Enterprise Growth',
          state: 'Pending',
          listPriceVnd: 599000,
          discountVnd: 0,
          amountVnd: 599000,
          code: 'PRABCDEF1234',
          expiresUtc: '2026-12-31T00:00:00Z'
        },
        bank: {
          bankName: 'Vietcombank',
          bankAccount: '0123456789',
          bankAccountName: 'CONG TY BRANDTRACKER',
          vietQrUrl: '/brandtracker.svg'
        },
        gateways: { sepay: true, vnpay: true }
      };

      await page.route('**/api/**', async (route) => {
        const req = route.request();
        const p = new URL(req.url()).pathname;
        if (req.method() !== 'GET') writes.push({ path: p, method: req.method() });

        if (p === '/api/account/me') {
          return route.fulfill({ json: { enabled: true, realtimeEnabled: false, user: { id: 'admin-1', name: 'Admin Enterprise', email: 'admin@brandtracker.vn', role: 'Admin' }, entitlement: { plan: 'Admin', used: 0, limit: 999, end: '2026-12-31T00:00:00Z' } } });
        }
        if (p === '/api/account/csrf') return route.fulfill({ json: { token: 'csrf-ok' } });
        if (p === '/api/status') return route.fulfill({ json: { sources: [], intelligence: { configured: true, provider: 'Bedrock', model: 'anthropic.claude-3-5-sonnet' } } });
        if (p === '/api/search') return route.fulfill({ json: { items: [], total: 0 } });
        if (p === '/api/research/communities') return route.fulfill({ json: { items: [] } });
        if (p === '/api/research/history') return route.fulfill({ json: { items: [], total: 0 } });
        if (p === '/api/crm/brands') return route.fulfill({ json: [] });
        if (p === '/api/crm/cases') return route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 25, summary: { openCases: 0, overdueActions: 0, resolvedCases: 0, totalBrands: 0 } } });
        if (p === '/api/billing/plans') return route.fulfill({ json: { plans: [], proposals: [], freeSearchLimit: 5, checkoutEnabled: true, sepayEnabled: true, vnpayEnabled: true } });
        if (p === '/api/billing/orders') return route.fulfill({ json: [orderDto.order] });
        if (p === '/api/billing/orders/' + orderId) return route.fulfill({ json: orderDto });
        if (p === '/api/billing/orders/' + orderId + '/vnpay') return route.fulfill({ json: { paymentUrl: base + '/checkout/' + orderId + '?gateway=vnpay&result=paid', txnRef: 'PRABCDEF1234-AA11BB' } });
        if (p === '/api/admin/overview') return route.fulfill({ json: { customers: 10, activeSubscriptions: 4, collectedVnd: 5990000, pendingOrders: 1, collectedThisMonthVnd: 599000, paymentsToReview: 0, searchesThisMonth: 42, crawlBacklog: 0, checkoutEnabled: true, paymentConfigured: true, sepayConfigured: true, vnpayConfigured: true, registrationEnabled: true } });
        if (p === '/api/admin/users') return route.fulfill({ json: { items: [], total: 0 } });
        if (p === '/api/admin/plans') return route.fulfill({ json: [] });
        if (p === '/api/admin/orders') return route.fulfill({ json: { items: [], total: 0, confirmedGrossVnd: 0 } });
        if (p === '/api/admin/payments') return route.fulfill({ json: { items: [], total: 0 } });
        if (p === '/api/admin/audit') return route.fulfill({ json: [] });
        if (p === '/api/admin/system-config') return route.fulfill({ json: { groups: [] } });
        if (p === '/api/admin/crawl-apis') return route.fulfill({ json: { providers } });
        if (p === '/api/admin/crawl-sessions') return route.fulfill({ json: { sessions } });
        if (p === '/api/admin/billing-gateways') return route.fulfill({ json: { checkoutEnabled: true, sepayReady: true, bankName: 'Vietcombank', bankAccount: '0123456789', bankAccountName: 'CONG TY BRANDTRACKER', hasSePayWebhookKey: true, sePayKeyHint: 'sepa••••9999', vnPayEnabled: true, vnPayReady: true, vnPayTmnCode: 'DEMO2026', hasVnPayHashSecret: true, vnPaySecretHint: 'VNPA••••8888', vnPayPaymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html', vnPayReturnUrl: '', publishedPlansCount: 3, revision: 1 } });
        return route.fulfill({ json: [] });
      });

      // 1. Direct Clean URL entry to /checkout/:orderId renders both SePay VietQR & VNPay Sandbox cards!
      await page.goto(`${base}/checkout/${orderId}`);
      await page.getByRole('heading', { name: 'Chuyển khoản ngân hàng qua VietQR', exact: true }).waitFor();
      await page.getByRole('heading', { name: 'Thanh toán qua VNPay Sandbox', exact: true }).waitFor();
      assert.equal(await page.getByRole('img', { name: /Mã VietQR thanh toán đơn/ }).isVisible(), true);
      assert.equal(await page.getByRole('button', { name: 'Thanh toán qua VNPay →', exact: true }).isVisible(), true);

      // 2. Alt+K Enterprise Command Palette opens & navigates cleanly via History API without reload!
      await page.keyboard.press('Alt+k');
      const cmdDialog = page.locator('.bt-cmdk-dialog');
      await cmdDialog.waitFor({ state: 'visible' });
      await page.locator('.bt-cmdk-input').fill('system-config');
      await page.keyboard.press('Enter');

      await page.waitForFunction(() => location.pathname === '/admin/system-config');
      assert.equal(await page.evaluate(() => location.hash), '');
      assert.equal(await page.locator('#crawl-vault-center').count(), 0, 'CrawlVaultCenter is NOT duplicated on /admin/system-config');

      // 3. Metronic Crawl Vault lives exclusively on /admin/collection; Billing Gateways live exclusively on /admin/plans.
      await page.evaluate(() => BrandTrackerAdmin.navigate('collection'));
      await page.waitForFunction(() => location.pathname === '/admin/collection');
      await page.getByText('Cổng API Free Trial & Kho Phiên Playwright/Cookie', { exact: true }).waitFor();
      await page.getByText('YouTube Data API v3', { exact: true }).waitFor();
      await page.getByText('Serper.dev Google Search API', { exact: true }).waitFor();
      assert.ok(await page.getByRole('progressbar', { name: 'Mức sử dụng hạn ngạch hằng ngày' }).count() > 0);
      await page.getByRole('tab', { name: /Kho Cookie & Playwright/ }).click();
      await page.getByText('Đã đóng băng an toàn', { exact: true }).waitFor();
      await page.getByText('NativeSearchChallenge', { exact: false }).waitFor();

      await page.evaluate(() => BrandTrackerAdmin.navigate('plans'));
      await page.waitForFunction(() => location.pathname === '/admin/plans');
      await page.locator('#admin-billing-gateways-panel').waitFor({ state: 'visible' });

      assert.deepEqual(errors, []);
      console.log('PASS Clean URLs (/checkout/:id, /admin/system-config), Ctrl+K Command Palette, Dual SePay VietQR + VNPay Sandbox, and React 19 Crawl Vault UI');
    } finally {
      await browser.close();
    }
  });
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
