// Comprehensive Metronic Demo 10 E2E UI verification:
// Guest Auth -> Login -> Demo 10 Dashboard (Mixed/Trends/Timeline/Todo/Tables/ApexCharts/FullCalendar) -> Launcher -> 175-Widget Library.
const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const withStaticUI = require('./static-ui-server.cjs');
const auditCrm = require('./crm-accessibility.cjs');

async function auditIdentityDialog(page) {
  return page.locator('#brand-identity-dialog').evaluate((root) => {
    const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
    const lum = (c) => c.slice(0, 3).map((v) => v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const samples = [], failures = [], targets = [];
    for (const e of root.querySelectorAll('*')) {
      const style = getComputedStyle(e), box = e.getBoundingClientRect();
      if (!box.width || !box.height || style.visibility !== 'visible' || e.closest('[hidden]')) continue;
      if (e.matches('button,select,input[type=text],input[type=url],input[type=number],textarea') && !e.disabled) {
        targets.push({ tag: e.tagName, id: e.id, className: e.className, height: box.height });
      }
      if (e.closest('button:disabled') || e.tagName === 'OPTION' || e.closest('svg') || e.matches('input,textarea')) continue;
      if (![...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) continue;
      const chain = [];
      for (let p = e; p; p = p.parentElement) chain.unshift(p);
      const bg = chain.reduce((base, p) => {
        const c = rgb(getComputedStyle(p).backgroundColor), a = c[3] ?? 1;
        return base.map((v, i) => v * (1 - a) + c[i] * a);
      }, [255, 255, 255]);
      const color = rgb(style.color), fg = bg.map((v, i) => v * (1 - (color[3] ?? 1)) + color[i] * (color[3] ?? 1)), l = [lum(fg), lum(bg)].sort((a, b) => a - b);
      const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && +style.fontWeight >= 700);
      const s = { text: e.textContent.trim().slice(0, 85), ratio: +((l[1] + 0.05) / (l[0] + 0.05)).toFixed(2), minimum: large ? 3 : 4.5 };
      samples.push(s);
      if (s.ratio + 0.005 < s.minimum) failures.push(s);
    }
    return { width: innerWidth, theme: document.documentElement.dataset.theme, samples, failures, targets };
  });
}

const outDir = path.resolve(__dirname, '../../artifacts/ui-check/demo10-complete');

(async () => {
  await fs.mkdir(outDir, { recursive: true });
  await withStaticUI(async (base) => {
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1050 }, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));

      let signedIn = false;
      const brandId = '22222222-2222-2222-2222-222222222222';
      const caseId = '33333333-3333-3333-3333-333333333333';

      await page.route('**/api/**', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        const p = url.pathname;
        let json = [];

        if (p === '/api/account/csrf') json = { token: 'demo10-csrf' };
        else if (p === '/api/account/login' && req.method() === 'POST') {
          signedIn = true;
          json = { id: '11111111-1111-1111-1111-111111111111', email: 'admin@brandtracker.local', name: 'Quản trị BrandTracker', role: 'Admin' };
        } else if (p === '/api/account/me') {
          json = {
            enabled: true,
            user: signedIn ? { id: '11111111-1111-1111-1111-111111111111', email: 'admin@brandtracker.local', name: 'Quản trị BrandTracker', role: 'Admin' } : null,
            entitlement: { plan: 'Enterprise Pilot', used: 2, limit: 100, end: '2026-12-31T00:00:00Z' }
          };
        } else if (p === '/api/billing/plans') {
          const mockPlans = [
            { id: 'aaaa1111-1111-1111-1111-111111111111', name: 'Business Pro', description: 'Theo dõi đa kênh & phân tích chuyên sâu cho doanh nghiệp.', priceVnd: 399000, durationDays: 30, searchLimit: 120, recommended: true },
            { id: 'bbbb2222-2222-2222-2222-222222222222', name: 'Scale 90 Ngày', description: 'Gói dài hạn cho đội ngũ truyền thông & CSKH.', priceVnd: 990000, durationDays: 90, searchLimit: 400, recommended: false }
          ];
          json = { plans: mockPlans, proposals: mockPlans, freeSearchLimit: 10, checkoutEnabled: true, sepayEnabled: true };
        }
        else if (p === '/api/billing/orders') json = [];
        else if (p === '/api/status') json = { sources: [{ id: 'youtube', enabled: true }, { id: 'facebook', enabled: true }], intelligence: { configured: false } };
        else if (p === '/api/runs') json = [];
        else if (p === '/api/collection/schedules') json = [];
        else if (p === '/api/collection/status') json = { state: 'Ready', backlog: 0, due: 0 };
        else if (p === '/api/research/communities') json = { items: [] };
        else if (p === '/api/research/history') json = { items: [], total: 0 };
        else if (p === '/api/dashboard/overview') {
          json = {
            asOfUtc: '2026-11-27T08:00:00Z',
            asOfDate: '2026-11-27',
            days: 14,
            timeZone: 'Asia/Ho_Chi_Minh',
            brandsCount: 2,
            openCases: 3,
            inProgressCases: 2,
            waitingCases: 1,
            resolvedCases30d: 4,
            totalCases: 7,
            totalActions: 6,
            doneActions: 4,
            overdueActions: 1,
            dueSoonActions: 2,
            totalEvidence: 9,
            storedPosts: 12,
            storedComments: 84,
            trackedTopics: 3,
            savedAnswers: 5,
            stages: [{ name: 'New', count: 1 }, { name: 'InProgress', count: 2 }, { name: 'Waiting', count: 0 }, { name: 'Resolved', count: 4 }],
            priorities: [{ name: 'High', count: 2 }, { name: 'Critical', count: 1 }],
            daily: Array.from({ length: 14 }, (_, i) => ({
              date: `2026-11-${String(14 + i).padStart(2, '0')}`,
              posts: (i % 3) + 1,
              comments: (i * 2) + 4,
              casesCreated: i % 2,
              casesResolved: (i + 1) % 2,
              answers: 1
            })),
            sources: [
              { source: 'youtube', posts: 6, comments: 48, lastRetrievedUtc: '2026-11-27T07:00:00Z' },
              { source: 'facebook', posts: 4, comments: 24, lastRetrievedUtc: '2026-11-27T06:00:00Z' },
              { source: 'tiktok', posts: 2, comments: 12, lastRetrievedUtc: '2026-11-27T05:00:00Z' }
            ],
            brands: [
              { id: brandId, name: 'FPT Internet (Mô phỏng)', kind: 'Business', website: 'https://fpt.vn', openCases: 2, resolvedCases: 3, totalCases: 5, totalActions: 4, doneActions: 3, progressPercent: 75, updatedUtc: '2026-11-27T07:30:00Z' },
              { id: '99999999-9999-9999-9999-999999999999', name: 'Mộc Coffee', kind: 'Product', website: 'https://moccoffee.example', openCases: 1, resolvedCases: 1, totalCases: 2, totalActions: 2, doneActions: 1, progressPercent: 50, updatedUtc: '2026-11-27T06:30:00Z' }
            ],
            upcomingActions: [
              { id: '77777777-7777-7777-7777-777777777777', caseId, caseTitle: 'Rớt kết nối băng thông tối', brandId, brandName: 'FPT Internet (Mô phỏng)', priority: 'Critical', title: 'Kiểm tra định tuyến trạm khu vực Q7', status: 'InProgress', dueDate: '2026-11-25', isOverdue: true }
            ],
            recentActivities: [
              { id: '88888888-8888-8888-8888-888888888888', caseId, caseTitle: 'Rớt kết nối băng thông tối', brandName: 'FPT Internet (Mô phỏng)', kind: 'EvidenceAdded', summary: 'Đính kèm 4 bình luận từ YouTube', createdUtc: '2026-11-27T07:15:00Z' }
            ],
            recentThreads: [
              { id: 'youtube:v_demo10', source: 'youtube', community: 'Tech Review VN', title: 'Đánh giá thực tế đường truyền quang tháng 11', commentCount: 28, retrievedUtc: '2026-11-27T07:00:00Z' }
            ],
            alerts: [
              { kind: 'overdue_actions', tone: 'danger', title: '1 hành động đã quá hạn', detail: 'Mở CRM để xử lý ngay.', targetRoute: '/crm' }
            ]
          };
        } else if (p === '/api/crm/brands') {
          json = [
            { id: brandId, name: 'FPT Internet (Mô phỏng)', kind: 'Business', website: 'https://fpt.vn', description: 'Dự án theo dõi chất lượng đường truyền quang và phản hồi CSKH.', revision: 1, openCases: 2 },
            { id: '99999999-9999-9999-9999-999999999999', name: 'Mộc Coffee', kind: 'Product', website: 'https://moccoffee.example', description: 'Chuỗi sản phẩm cà phê rang xay nguyên chất.', revision: 1, openCases: 0 }
          ];
        } else if (p === '/api/crm/cases') {
          json = { items: [], total: 2, offset: 0, limit: 25, summary: { openCases: 2, overdueActions: 1, resolvedCases: 4, totalBrands: 2, asOfDate: '2026-11-27', timeZone: 'Asia/Ho_Chi_Minh' } };
        } else if (p === `/api/crm/brands/${brandId}/identity`) {
          json = {
            brandId,
            revision: 2,
            definition: {
              canonicalName: 'FPT Internet',
              canonicalRequiresContext: false,
              reviewStatus: 'Approved',
              aliases: [
                { value: 'FPT Telecom', kind: 'Alias', requiresContext: false, status: 'Approved' },
                { value: 'Mạng FPT', kind: 'Product', requiresContext: true, status: 'Approved' }
              ],
              contextTerms: ['cáp quang', 'modem', 'băng thông'],
              exclusions: ['cổ phiếu FPT'],
              domains: ['fpt.vn', 'hi.fpt.vn']
            }
          };
        } else if (p === `/api/crm/brands/${brandId}/identity/history`) {
          json = [
            { revision: 2, reviewStatus: 'Approved', createdUtc: '2026-11-27T07:30:00Z', actorName: 'Quản trị BrandTracker' },
            { revision: 1, reviewStatus: 'Draft', createdUtc: '2026-11-26T09:15:00Z', actorName: 'Quản trị BrandTracker' }
          ];
        } else if (p === `/api/crm/brands/${brandId}/identity/queries`) {
          json = {
            queries: [
              { platform: 'facebook', origin: 'CanonicalName', sourceEnabled: true, query: '"FPT Internet" OR "FPT Telecom" -("cổ phiếu FPT")', setup: 'NativeBrowser', sort: 'relevance', timeRange: 'all' },
              { platform: 'youtube', origin: 'Product', sourceEnabled: true, query: '"Mạng FPT" (cáp quang OR modem OR "băng thông")', setup: 'YouTubeApi', sort: 'relevance', timeRange: 'all' }
            ],
            omittedSeeds: 0,
            warnings: []
          };
        } else if (p === `/api/crm/brands/${brandId}/identity/preview`) {
          json = {
            decision: {
              status: 'Related',
              inherited: false,
              multipleTargets: false,
              reasons: [{ code: 'CanonicalMatched', message: 'Khớp trực tiếp tên chuẩn FPT Internet.' }],
              matches: [{ value: 'FPT Internet', kind: 'CanonicalName', origin: 'text' }],
              contextMatches: ['cáp quang'],
              exclusionMatches: []
            },
            warnings: []
          };
        } else if (p === '/api/crm/calendar') {
          json = {
            asOfDate: '2026-11-27',
            timeZone: 'Asia/Ho_Chi_Minh',
            events: [
              { id: 'action:777', kind: 'action', caseId, actionId: '77777777-7777-7777-7777-777777777777', brandId, brandName: 'FPT Internet (Mô phỏng)', title: 'Kiểm tra định tuyến trạm khu vực Q7', stageOrStatus: 'InProgress', priority: 'Critical', date: '2026-11-25', isOverdue: true, description: 'Đối chiếu log suy hao quang.' }
            ]
          };
        } else if (p === '/api/admin/overview') {
          json = { customers: 2, activeSubscriptions: 1, collectedVnd: 299000, pendingOrders: 0, collectedThisMonthVnd: 299000, paymentsToReview: 0, searchesThisMonth: 5, crawlBacklog: 0, checkoutEnabled: false, paymentConfigured: false, registrationEnabled: true };
        } else if (p === '/api/admin/users' || p === '/api/admin/orders' || p === '/api/admin/payments') {
          json = { items: [], total: 0, confirmedGrossVnd: 0 };
        } else if (p === '/api/account/research-topics') {
          json = [
            { id: 't1', name: 'Chất lượng đường truyền FPT Internet Q7', focus: 'FPT Internet', question: 'Khách hàng phản ánh vấn đề gì về băng thông buổi tối và cách khắc phục?', mode: 'feedback', savedAnswers: 2, revision: 1 },
            { id: 't2', name: 'Phản hồi hương vị Mộc Coffee', focus: 'Mộc Coffee', question: 'Người dùng đánh giá sao về độ rang xay và đóng gói?', mode: 'feedback', savedAnswers: 1, revision: 1 }
          ];
        } else if (p === '/api/account/research-topics/t1') {
          json = {
            topic: { id: 't1', name: 'Chất lượng đường truyền FPT Internet Q7', focus: 'FPT Internet', question: 'Khách hàng phản ánh vấn đề gì về băng thông buổi tối và cách khắc phục?', mode: 'feedback', savedAnswers: 2, revision: 1 },
            entries: [
              { id: 'ans1', question: 'Khách hàng phản ánh vấn đề gì về băng thông buổi tối?', createdUtc: '2026-11-27T07:00:00Z', state: 'Complete', canOpen: true }
            ]
          };
        } else if (p === '/api/research/answers/ans1') {
          json = {
            id: 'ans1',
            status: 'complete',
            asOfUtc: '2026-11-27T07:00:00Z',
            overview: '[MÔ PHỎNG] Phản ánh tập trung vào độ trễ khung giờ 20h–22h và thời gian hẹn kỹ thuật viên.',
            coverage: { selectedPosts: 3, sampledComments: 28, availableComments: 40, catalogPosts: 6, availablePosts: 8 },
            findings: [
              {
                title: 'Suy hao băng thông giờ cao điểm tối',
                observation: 'Người dùng ghi nhận tốc độ quốc tế giảm từ 20h30 tại khu dân cư mới.',
                inference: 'Có dấu hiệu nghẽn tập trung tại trạm chia quang khu vực.',
                hypothesis: 'Cân bằng tải lại splitter và thông báo lịch bảo trì chủ động qua ứng dụng.',
                validationStep: 'Theo dõi tỷ lệ bình luận phàn nàn sau 7 ngày điều chỉnh.',
                evidence: [{ contentId: 'c1', postId: 'youtube:v_demo10', quote: '[MÔ PHỎNG] Tối tầm 9h xem livestream hay bị đứng hình.', source: 'youtube', publishedUtc: '2026-11-26T14:00:00Z' }],
                counterEvidence: [{ contentId: 'c2', postId: 'youtube:v_demo10', quote: '[MÔ PHỎNG] Ban ngày làm việc từ xa tốc độ rất ổn định.', source: 'youtube', publishedUtc: '2026-11-26T15:00:00Z' }]
              }
            ],
            dataGaps: ['Cần bổ sung thêm hội thoại từ các hội nhóm khu vực phía Bắc.']
          };
        } else if (p === '/api/search') {
          json = {
            total: 2,
            items: [
              { id: 'youtube:v_demo10', postId: 'youtube:v_demo10', kind: 'Post', source: 'youtube', community: 'Tech Review VN', title: '[MÔ PHỎNG] Đánh giá thực tế đường truyền quang tháng 11', snippet: 'Tổng hợp trải nghiệm tốc độ tối và hỗ trợ kỹ thuật.', commentCount: 28, sourceScore: 145, createdUtc: '2026-11-26T10:00:00Z', retrievedUtc: '2026-11-27T07:00:00Z' },
              { id: 'facebook:p_coffee', postId: 'facebook:p_coffee', kind: 'Post', source: 'facebook', community: 'Cộng đồng Cà phê Đặc sản', title: '[MÔ PHỎNG] Cảm nhận dòng hạt rang mộc đóng túi zip van 1 chiều', snippet: 'Thảo luận về hương thơm và bảo quản sau khi mở túi.', commentCount: 19, sourceScore: 86, createdUtc: '2026-11-25T09:00:00Z', retrievedUtc: '2026-11-27T06:30:00Z' }
            ]
          };
        } else if (p === '/api/research/live/capabilities') {
          json = {
            enabled: true,
            platforms: ['facebook', 'tiktok', 'youtube', 'threads', 'reddit'].map((id) => ({
              id,
              enabled: ['facebook', 'tiktok', 'youtube'].includes(id),
              sorts: ['relevance'],
              timeRanges: ['all', 'week'],
              setup: 'AnonymousUnverified'
            }))
          };
        }

        await route.fulfill({ json });
      });

      // 1. Guest at '/' lands on Demo 10 Public Landing Page (demo10/dist/landing.html)
      await page.goto(base + '/');
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'landing' && document.body.classList.contains('bt-public-fullbleed'));
      await page.locator('#demo10-landing-page .bt-landing-hero-surface').waitFor();
      assert.match(await page.locator('#demo10-landing-page').innerText(), /Theo dõi Vấn đề Thương hiệu/);
      await page.screenshot({ path: path.join(outDir, '00-landing-guest-light.png'), fullPage: true });

      // 1b. Navigate from Landing to Corporate Sign-Up (/sign-up) & Sign-In (/sign-in)
      await page.locator('#demo10-landing-page a[data-nav="sign-up"]').first().click();
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'account' && !document.getElementById('bt-auth-signup-pane').hidden);
      await page.locator('#register-form').waitFor();
      await page.screenshot({ path: path.join(outDir, '01a-corporate-signup-light.png'), fullPage: true });

      await page.locator('[data-auth-switch="signin"]').click();
      await page.waitForFunction(() => !document.getElementById('bt-auth-signin-pane').hidden);
      await page.locator('#login-form').waitFor();
      await page.locator('.bt-d10-auth-hero').waitFor();
      await page.screenshot({ path: path.join(outDir, '01-auth-guest-light.png'), fullPage: true });

      // 2. Sign in -> lands directly on Demo 10 Default Dashboard (/dashboard)
      await page.locator('#login-form input[name="email"]').fill('admin@brandtracker.local');
      await page.locator('#login-form input[name="password"]').fill('BrandTracker@2026!');
      await page.locator('#login-form button[type="submit"]').click();

      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'dashboard' && !document.body.classList.contains('bt-public-fullbleed'));
      await page.locator('#bt_mixed_widget_12_chart svg').waitFor();
      await page.locator('#bt_mixed_widget_5_chart svg').waitFor();
      await page.locator('#kt_calendar_widget_1 .fc-view-harness').waitFor();
      assert.match(await page.locator('#demo10-dashboard-page').innerText(), /Tiến độ xử lý thương hiệu/);
      assert.match(await page.locator('#demo10-dashboard-page').innerText(), /FPT Internet/);
      await page.screenshot({ path: path.join(outDir, '02-dashboard-desktop-light.png'), fullPage: true });

      // 2b. Switch across all 4 Demo 10 Dashboard Perspectives (Executive, Website Analytics Research, Marketing/Social, Projects)
      await page.locator('[data-dash-tab="research"]').click();
      await page.locator('#bt_wa_chart_27 svg').waitFor();
      await page.locator('#bt_wa_chart_28 svg').waitFor();
      await page.screenshot({ path: path.join(outDir, '02a-dashboard-research-analytics.png'), fullPage: true });

      await page.locator('[data-dash-tab="marketing"]').click();
      await page.locator('#bt_mkt_chart_1 svg').waitFor();
      await page.screenshot({ path: path.join(outDir, '02a2-dashboard-marketing-social.png'), fullPage: true });

      await page.locator('[data-dash-tab="projects"]').click();
      await page.locator('[data-proj-day]').first().waitFor();
      await page.screenshot({ path: path.join(outDir, '02a3-dashboard-projects-crm.png'), fullPage: true });

      await page.locator('[data-dash-tab="executive"]').click();
      await page.locator('#bt_mixed_widget_12_chart svg').waitFor();

      // 2c. Signed-in Account Overview (/account -> account/overview.html)
      await page.evaluate(() => window.showPage('account'));
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'account');
      await page.locator('#kt_profile_details_view').waitFor();
      assert.match(await page.locator('#demo10-account-page').innerText(), /Chi tiết hồ sơ tài khoản/);
      await page.screenshot({ path: path.join(outDir, '02c-account-overview-light.png'), fullPage: true });

      // 2d. Authenticated user visiting '/' or '/landing' redirects to '/dashboard'
      await page.evaluate(() => window.showPage('landing'));
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'dashboard');

      // 2e. Pricing Table screen (pages/pricing/table.html #kt_pricing)
      await page.evaluate(() => window.showPage('pricing'));
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'pricing');
      await page.locator('#kt_pricing').waitFor();
      await page.screenshot({ path: path.join(outDir, '02b-pricing-table-light.png'), fullPage: true });

      // Return to Dashboard before Dark/Mobile checks
      await page.evaluate(() => window.showPage('dashboard'));
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'dashboard');

      // Dark mode Dashboard + Mobile Dashboard
      await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(outDir, '03-dashboard-desktop-dark.png'), fullPage: true });

      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(100);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'No horizontal overflow on mobile Dashboard');
      await page.screenshot({ path: path.join(outDir, '04-dashboard-mobile-dark.png'), fullPage: true });

      // 3. Brand Portfolio List (/brands -> pages/user-profile/projects.html & apps/projects/list.html)
      //    + Brand Setup Detail (#brand-identity-dialog -> apps/projects/project.html & apps/projects/*)
      await page.setViewportSize({ width: 1440, height: 1050 });
      await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; window.showPage('brands'); });
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'brands');
      await page.getByRole('heading', { name: 'Danh bạ thương hiệu', exact: true }).waitFor();
      await page.locator('.crm-brand-card').first().waitFor();
      assert.equal(await page.locator('.crm-brand-card').count(), 2);

      // Verify segment tabs & live search toolbar on /brands
      await page.locator('[data-brand-segment="Product"]').click();
      assert.equal(await page.locator('.crm-brand-card').count(), 1);
      assert.match(await page.locator('.crm-brand-card').first().innerText(), /Mộc Coffee/);
      await page.locator('[data-brand-segment="all"]').click();
      assert.equal(await page.locator('.crm-brand-card').count(), 2);

      await page.locator('#crm-brands-search-input').fill('FPT');
      assert.equal(await page.locator('.crm-brand-card').count(), 1);
      await page.locator('#crm-brands-search-input').fill('');
      assert.equal(await page.locator('.crm-brand-card').count(), 2);
      await page.screenshot({ path: path.join(outDir, '04a-brands-projects-list-light.png'), fullPage: true });

      // Accessibility, contrast (>= 4.5:1) & 44px mobile touch-target audit across 1440 / 768 / 390 & light / dark on /brands
      for (const width of [1440, 768, 390]) {
        await page.setViewportSize({ width, height: 900 });
        for (const theme of ['light', 'dark']) {
          await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
          const brandsOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
          assert.equal(brandsOverflow, false, `/brands overflow at ${width}px ${theme}`);
          const brandsAudit = await auditCrm(page);
          assert.deepEqual(brandsAudit.failures, [], `/brands contrast at ${width}px ${theme}: ${JSON.stringify(brandsAudit.failures)}`);
          if (width === 390) {
            const small = brandsAudit.targets.filter((t) => t.width < 44 || t.height < 44);
            assert.deepEqual(small, [], `/brands <44px targets at 390px ${theme}: ${JSON.stringify(small)}`);
          }
        }
      }

      await page.setViewportSize({ width: 1440, height: 1050 });
      await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
      await page.getByRole('button', { name: 'Nhận diện thương hiệu: FPT Internet (Mô phỏng)', exact: true }).click();
      await page.locator('#brand-identity-dialog #bi-canonical-name').waitFor();
      assert.equal(await page.locator('#brand-identity-dialog img').count(), 0, 'Zero img elements inside #brand-identity-dialog');
      assert.match(await page.locator('#brand-identity-dialog').innerText(), /Mức độ hoàn thiện nhận diện/);
      await page.screenshot({ path: path.join(outDir, '04b-brand-setup-project-detail-light.png'), fullPage: true });

      // Populate Preview, Queries (targets.html) & History (activity.html) tabs
      await page.locator('#bi-tab-btn-preview').click();
      await page.locator('#bi-prev-text').fill('Mạng FPT Internet cáp quang khu vực Q7 tối qua bị rớt gói.');
      await page.locator('#bi-execute-preview-btn').click();
      await page.locator('.bi-preview-result').waitFor();
      assert.equal(await page.locator('#brand-identity-dialog img').count(), 0);

      await page.locator('#bi-tab-btn-queries').click();
      await page.locator('#bi-execute-queries-btn').click();
      await page.locator('.bi-query-card').first().waitFor();

      await page.locator('#bi-tab-btn-history').click();
      await page.locator('.bi-activity-timeline').waitFor();
      await page.locator('.bi-history-table').waitFor();
      await page.screenshot({ path: path.join(outDir, '04c-brand-setup-activity-history.png'), fullPage: true });

      await page.locator('#bi-tab-btn-profile').click();
      await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
      await page.screenshot({ path: path.join(outDir, '04d-brand-setup-project-detail-dark.png'), fullPage: true });

      // Full 24-state Accessibility, Contrast & 44px Mobile Target Audit on #brand-identity-dialog
      const dialog = page.locator('#brand-identity-dialog');
      for (const width of [1440, 768, 390]) {
        await page.setViewportSize({ width, height: 1000 });
        for (const theme of ['light', 'dark']) {
          await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
          for (const tabName of ['profile', 'preview', 'queries', 'history']) {
            await page.locator(`#bi-tab-btn-${tabName}`).click();
            if (tabName === 'queries' && !(await page.locator('.bi-query-card').count())) {
              await page.locator('#bi-execute-queries-btn').click();
              await page.locator('.bi-query-card').first().waitFor();
            }
            if (tabName === 'preview' && !(await page.locator('.bi-preview-result').count())) {
              await page.locator('#bi-prev-text').fill('Mạng FPT Internet cáp quang Q7.');
              await page.locator('#bi-execute-preview-btn').click();
              await page.locator('.bi-preview-result').waitFor();
            }
            if (tabName === 'history') await page.locator('.bi-history-table').waitFor();
            const box = await dialog.boundingBox();
            const overflow = await dialog.evaluate((e) => e.scrollWidth > e.clientWidth + 1);
            assert.ok(box.x >= -1 && box.x + box.width <= width + 1, `${tabName} dialog within ${width}px viewport`);
            assert.equal(overflow, false, `${tabName} dialog overflow at ${width}px ${theme}`);
            const dialogAudit = await auditIdentityDialog(page);
            assert.deepEqual(dialogAudit.failures, [], `Identity dialog contrast at ${width}px ${theme} ${tabName}: ${JSON.stringify(dialogAudit.failures)}`);
            if (width === 390) {
              const small = dialogAudit.targets.filter((t) => t.height < 44);
              assert.deepEqual(small, [], `Identity dialog <44px targets at 390px ${theme} ${tabName}: ${JSON.stringify(small)}`);
            }
          }
        }
      }

      await page.setViewportSize({ width: 1440, height: 1050 });
      await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
      await page.locator('#bi-dialog-close-btn').click();
      await page.locator('#brand-identity-dialog').waitFor({ state: 'hidden' });

      // 3b. /research (Campaigns + Project Monitor Detail), /conversations (Feeds Hub), /explore & /collect
      await page.evaluate(() => window.showPage('research'));
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'research');
      await page.locator('.bt-topic-project-navbar').waitFor();
      await page.locator('.topic-choice').first().waitFor();
      await page.locator('.topic-kpis .topic-kpi').first().waitFor();
      await page.screenshot({ path: path.join(outDir, '07a-research-campaigns-projects-light.png'), fullPage: true });

      await page.evaluate(() => window.showPage('conversations'));
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'conversations');
      await page.locator('.bt-conv-hub-card').waitFor();
      await page.locator('.conversation-card').first().waitFor();
      await page.screenshot({ path: path.join(outDir, '07b-conversations-feeds-hub-light.png'), fullPage: true });

      await page.evaluate(() => window.showPage('explore'));
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'explore');
      await page.locator('.bt-explore-hero-card').waitFor();
      await page.screenshot({ path: path.join(outDir, '07c-explore-analysis-studio-light.png'), fullPage: true });

      await page.evaluate(() => window.showPage('collect'));
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'collect');
      await page.locator('.bt-collection-workspace').waitFor();
      await page.screenshot({ path: path.join(outDir, '07d-collect-live-composer-light.png'), fullPage: true });

      // 3c. Launcher Page (/launcher)
      await page.locator('a[data-nav="launcher"]').first().click();
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'launcher');
      await page.getByRole('heading', { name: 'Trung tâm khởi chạy BrandTracker', exact: true }).waitFor();
      await page.screenshot({ path: path.join(outDir, '05-launcher-desktop-light.png'), fullPage: true });

      // 4. Admin 175-Widget Demo 10 Library (/admin/widgets)
      await page.evaluate(() => window.showPage('admin/widgets'));
      await page.locator('#bt-widget-search').waitFor();
      await page.getByText(/Thư viện toàn bộ 175 Widget gốc của Demo 10/).waitFor();
      assert.equal(await page.locator('#bt-widget-grid article').count(), 18);
      await page.screenshot({ path: path.join(outDir, '06-admin-175-widgets-light.png'), fullPage: true });

      await page.locator('#bt-widget-search').fill('M001');
      await page.waitForTimeout(80);
      assert.equal(await page.locator('#bt-widget-grid article').count(), 1);
      assert.match(await page.locator('#bt-widget-grid').innerText(), /Calendar Widget 1/);

      assert.deepEqual(errors, []);
      console.log('PASS Demo 10 Complete Flow: Corporate Auth -> Dashboard (ApexCharts + FullCalendar + KPIs + Timeline) -> Launcher -> Admin 175-Widget Showcase (Light/Dark, Desktop/Mobile)');
    } finally {
      await browser.close();
    }
  });
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
