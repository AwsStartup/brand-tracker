// Comprehensive Playwright E2E verification for Post Issue Diagnostics, 3-Horizon Practical Playbooks & Corpus Issue Radar:
// 1. /explore #research-issue-radar (4 KPIs, interactive 5-aspect ABSA filter, 3-horizon Playbook, Hotspot Posts, 1-click 0-token CRM handoff)
// 2. /conversations post-level issueHint & workaround badges with zero comment/statistics pre-fetches
// 3. /threads/:id #thread-sentiment-pulse (Root-post issue extraction, counter-evidence, user workarounds, XSS safety) + 1-click Comment Signal Filter Chips
// 4. Light/Dark WCAG AA (>= 4.5:1) contrast audit + Mobile 390x844 zero overflow & >= 44px touch targets
const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const withStaticUI = require('./static-ui-server.cjs');

const out = path.resolve(__dirname, '../../artifacts/ui-check/post-issue-remediation-radar');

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
      if (e.closest('details:not([open])') && !e.closest('summary')) continue;
      const box = e.getBoundingClientRect();
      const style = getComputedStyle(e);
      if (!box.width || !box.height || style.visibility !== 'visible' || e.closest('[hidden]')) continue;
      if (innerWidth <= 640 && e.matches('button,select,input:not([type=hidden]):not([type=checkbox]):not([type=radio]),textarea,summary,a[href]') && !e.disabled) {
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
        contrastFailures.push({ text: e.textContent.trim().slice(0, 60), cls: String(e.className || '').slice(0, 50), ratio, min, color: style.color });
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
      const crmWrites = [];
      const commentFetches = [];
      page.on('pageerror', (e) => errors.push(e.message));

      const brandId = '44444444-5555-6666-7777-888888888888';
      const postId = 'reddit:t3_fpt_billing_lag';

      const billingIssue = {
        issueKey: 'payment-refund-billing',
        title: 'Lỗi thanh toán, trừ tiền sai lệch hoặc chậm hoàn tiền sau hủy/lỗi đơn',
        impactArea: 'Pricing',
        areaLabel: 'Giá & Thanh toán · Chính sách',
        subAspect: 'Thanh toán, Đối soát & Hoàn tiền',
        suggestedPriority: 'High',
        suggestedOwnerRole: 'Tài chính – Đối soát & CSKH',
        urgencyReason: 'Nêu trực tiếp từ bài đăng gốc · 3 tài khoản độc lập phản ánh · Đề cập thiệt hại thời gian / chi phí cụ thể',
        riskSignals: ['Nêu trực tiếp từ bài đăng gốc', '3 tài khoản độc lập phản ánh', 'Đề cập thiệt hại thời gian / chi phí cụ thể'],
        postCount: 2,
        evidenceCount: 4,
        uniqueAuthors: 3,
        includesRootPost: true,
        observation: 'Ghi nhận 4 phản ánh (3 tài khoản trên 2 bài thảo luận) liên quan đến thanh toán, đối soát & hoàn tiền.',
        inference: 'Độ trễ đối soát tự động giữa cổng thanh toán/ngân hàng với hệ thống đơn hàng và thiếu thông báo trạng thái hoàn tiền từng chặng.',
        hypothesis: 'Đối soát ưu tiên các giao dịch treo/lỗi hoàn tiền và gửi mã tra soát trong 24–48h; đồng thời tự động hóa webhook đối soát hoàn tiền.',
        validationStep: 'Giảm phản ánh hoàn tiền quá hạn trong kho hội thoại mới và 100% hồ sơ thanh toán trên CRM có kết quả đối soát.',
        evidence: [
          {
            contentId: postId,
            postId,
            source: 'reddit',
            author: 'khach_hcm',
            isRootPost: true,
            quote: 'Thanh toán cước bị trừ tiền 2 lần 450k mà 10 ngày chưa thấy hoàn tiền <img src=x onerror=alert(1)>',
            permalink: 'https://www.reddit.com/r/vietnam/comments/fpt_bill',
            publishedUtc: '2026-11-28T02:00:00Z'
          }
        ],
        counterEvidence: [
          {
            contentId: 'reddit:t1_pos_1',
            postId,
            source: 'reddit',
            author: 'khach_hn',
            isRootPost: false,
            quote: 'Mình thanh toán qua ví tự động đối soát nhận hóa đơn ngay rất tốt.',
            publishedUtc: '2026-11-28T03:00:00Z'
          }
        ],
        workarounds: [
          {
            contentId: 'reddit:t1_wk_1',
            postId,
            source: 'reddit',
            author: 'kinh_nghiem_it',
            quote: 'Mình đã thử gửi ảnh sao kê ngân hàng vào mục tra soát trong app thì 24 giờ sau được hoàn lại.',
            publishedUtc: '2026-11-28T03:30:00Z'
          }
        ],
        playbook: {
          impactArea: 'Pricing',
          suggestedPriority: 'High',
          suggestedOwnerRole: 'Tài chính – Đối soát & CSKH',
          rootCauseHypothesis: 'Độ trễ đối soát tự động giữa cổng thanh toán và hệ thống đơn hàng.',
          negativeEvidenceCount: 4,
          counterOrPositiveCount: 1,
          actions: [
            {
              title: 'Đối soát ưu tiên các giao dịch treo/lỗi hoàn tiền và gửi mã tra soát trong 24–48h',
              notes: '[Ngắn hạn 24–48h] Xác minh giao dịch trừ tiền 2 lần và báo mốc giờ nhận tiền.',
              suggestedRole: 'Tài chính – Đối soát & CSKH',
              verificationMetric: '100% giao dịch treo được thông báo mã tra soát trong 24h.'
            },
            {
              title: 'Tự động hóa webhook đối soát hoàn tiền và hiển thị tiến độ hoàn tiền trực tiếp',
              notes: '[Khắc phục nguyên nhân gốc] Gửi thông báo tự động ở từng bước hoàn tiền.',
              suggestedRole: 'Thương mại & Chính sách giá',
              verificationMetric: 'Giảm 50% khiếu nại hoàn tiền quá hạn sau 14 ngày.'
            },
            {
              title: 'Theo dõi số ca khiếu nại chậm hoàn tiền / lỗi thanh toán trong 14 ngày tới',
              notes: '[Đo lường kiểm chứng] Đối chiếu chu kỳ thu thập tiếp theo trên BrandTracker.',
              suggestedRole: 'Phân tích thương hiệu & CSKH',
              verificationMetric: 'Giảm phản ánh tiêu cực nhóm Giá & Thanh toán trên BrandTracker.'
            }
          ]
        },
        hotspotPostIds: [postId]
      };

      const supportIssue = {
        ...billingIssue,
        issueKey: 'support-unreachable',
        title: 'Khó liên hệ tổng đài CSKH, máy bận hoặc phản hồi khiếu nại chậm',
        impactArea: 'CustomerSupport',
        areaLabel: 'Chăm sóc khách hàng & Bảo hành',
        subAspect: 'Tổng đài & Tốc độ phản hồi CSKH',
        suggestedOwnerRole: 'Chăm sóc khách hàng (CSKH)',
        includesRootPost: false,
        evidence: [
          {
            contentId: 'reddit:t1_pain_1',
            postId,
            source: 'reddit',
            author: 'user_q1',
            isRootPost: false,
            quote: 'Dịch vụ quá tệ, modem bị hư, mình không thể đăng nhập và gọi tổng đài báo bận suốt 30 phút.',
            publishedUtc: '2026-11-28T02:30:00Z'
          }
        ],
        playbook: {
          ...billingIssue.playbook,
          impactArea: 'CustomerSupport',
          suggestedOwnerRole: 'Chăm sóc khách hàng (CSKH)'
        }
      };

      const featureCatalog = {
        revision: 1,
        hash: 'fc-radar-1',
        modePolicy: { defaultMode: 'basic', allowUserModeSwitch: true },
        sections: [{ key: 'conversation', title: 'Hội thoại', order: 1 }, { key: 'analysis', title: 'Phân tích', order: 2 }],
        items: [
          { key: 'nav.dashboard', section: 'navigation', title: 'Tổng quan', tier: 'core', enabled: true, order: 10, coreLocked: true },
          { key: 'nav.brands', section: 'navigation', title: 'Thương hiệu', tier: 'core', enabled: true, order: 20, coreLocked: true },
          { key: 'nav.collect', section: 'navigation', title: 'Thu thập', tier: 'core', enabled: true, order: 30, coreLocked: true },
          { key: 'nav.conversations', section: 'navigation', title: 'Hội thoại', tier: 'core', enabled: true, order: 40, coreLocked: true },
          { key: 'nav.analysis', section: 'navigation', title: 'Phân tích', tier: 'core', enabled: true, order: 50, coreLocked: true },
          { key: 'nav.crm', section: 'navigation', title: 'CRM', tier: 'core', enabled: true, order: 60, coreLocked: true },
          { key: 'thread.quickAiInsight', section: 'conversation', title: '1-Click AI', tier: 'core', enabled: true, order: 110, coreLocked: false },
          { key: 'thread.sentimentPulse', section: 'conversation', title: 'Chẩn đoán cục bộ', tier: 'core', enabled: true, order: 120, coreLocked: false },
          { key: 'analysis.oneClickBrandInsight', section: 'analysis', title: '1-Click Brand AI', tier: 'core', enabled: true, order: 180, coreLocked: false },
          { key: 'analysis.problemLocationAndPlaybook', section: 'analysis', title: 'Playbook CRM', tier: 'core', enabled: true, order: 190, coreLocked: false },
          { key: 'analysis.scopeDateSourceFilters', section: 'analysis', title: 'Bộ lọc nâng cao', tier: 'advanced', enabled: true, order: 200, coreLocked: false }
        ],
        summary: { total: 11, coreCount: 10, advancedCount: 1, disabledCount: 0, visibleInBasicCount: 10, visibleInAdvancedCount: 11 }
      };

      await page.route('**/api/**', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        const p = decodeURIComponent(url.pathname);
        let json = [];

        if (p === '/api/account/csrf') json = { token: 'csrf-radar-e2e' };
        else if (p === '/api/account/me') {
          json = {
            enabled: true,
            user: { id: 'user-radar-1', name: 'Quản lý Thương hiệu', email: 'pm@brandtracker.local', role: 'Member' },
            entitlement: { plan: 'Business Pro', used: 1, limit: 100, end: '2026-12-31T00:00:00Z' }
          };
        } else if (p === '/api/config/public') {
          json = { identity: { brandName: 'BrandTracker' }, featureCatalog };
        } else if (p === '/api/feature-catalog') {
          json = featureCatalog;
        } else if (p === '/api/status') {
          json = { sources: [{ id: 'reddit', enabled: true }], intelligence: { configured: false }, externalAiEnabled: false };
        } else if (p === '/api/billing/plans') {
          json = { plans: [], proposals: [], checkoutEnabled: false, freeSearchLimit: 10 };
        } else if (p === '/api/billing/subscription') {
          json = { current: { plan: 'Business Pro', used: 1, limit: 100, end: '2026-12-31T00:00:00Z' }, remaining: 99, upcomingCount: 0, upcoming: [] };
        } else if (p === '/api/billing/orders') {
          json = [];
        } else if (p === '/api/crm/brands') {
          json = [{ id: brandId, name: 'FPT Internet', kind: 'Business', website: 'https://fpt.vn', revision: 1, openCases: 0 }];
        } else if (p === '/api/crm/cases') {
          json = { items: [], total: 0, offset: 0, limit: 25, summary: { openCases: 1, overdueActions: 0, resolvedCases: 0, totalBrands: 1 } };
        } else if (p.startsWith('/api/crm/cases/') && req.method() === 'PUT') {
          crmWrites.push({ path: p, payload: req.postDataJSON(), csrf: req.headers()['x-csrf-token'] });
          json = { id: p.split('/').pop(), revision: 1 };
        } else if (p.startsWith('/api/crm/cases/') && req.method() === 'GET') {
          const cid = p.split('/').pop();
          json = { record: { id: cid, brandId, brandName: 'FPT Internet', title: billingIssue.title, stage: 'New', priority: 'High', revision: 1 }, brand: { id: brandId, name: 'FPT Internet' }, actions: [], evidence: [], activity: [] };
        } else if (p === '/api/insights/issue-radar') {
          json = {
            aiReady: false,
            asOfUtc: '2026-11-28T05:00:00Z',
            target: { focus: 'FPT Internet', resolutionSource: 'selected-brand', brandId, brandName: 'FPT Internet' },
            summary: {
              analyzedPosts: 5,
              postsWithIssues: 3,
              analyzedComments: 64,
              skippedNoise: 8,
              negativeOrMixedComments: 27,
              detectedIssueClusters: 2,
              workaroundComments: 4,
              counterpointComments: 6
            },
            aspectMatrix: [
              { impactArea: 'Pricing', areaLabel: 'Giá, Thanh toán & Chính sách', suggestedOwnerRole: 'Thương mại & Chính sách giá', negativeCount: 9, mixedCount: 2, positiveCount: 2, painCount: 11, sharePercent: 55, postCount: 2 },
              { impactArea: 'CustomerSupport', areaLabel: 'Chăm sóc khách hàng & Bảo hành', suggestedOwnerRole: 'Chăm sóc khách hàng (CSKH)', negativeCount: 6, mixedCount: 1, positiveCount: 2, painCount: 7, sharePercent: 35, postCount: 2 }
            ],
            issues: [billingIssue, supportIssue],
            hotspotPosts: [
              {
                postId,
                title: 'Cảnh báo thanh toán cước FPT Internet bị trừ tiền 2 lần chưa hoàn',
                source: 'reddit',
                community: 'r/vietnam',
                commentCount: 18,
                painSignalCount: 6,
                primaryArea: 'Pricing',
                primaryAreaLabel: 'Giá, Thanh toán & Chính sách',
                topIssueTitle: billingIssue.title,
                suggestedPriority: 'High',
                retrievedUtc: '2026-11-28T04:30:00Z'
              }
            ]
          };
        } else if (p === '/api/search') {
          json = {
            total: 1,
            items: [
              {
                id: postId,
                postId,
                kind: 'Post',
                source: 'reddit',
                community: 'r/vietnam',
                title: 'Cảnh báo thanh toán cước FPT Internet bị trừ tiền 2 lần chưa hoàn',
                commentCount: 18,
                sourceScore: 74,
                createdUtc: '2026-11-28T02:00:00Z',
                retrievedUtc: '2026-11-28T04:30:00Z',
                contextAvailable: true,
                issueHint: {
                  primaryArea: 'Pricing',
                  areaLabel: 'Giá & Thanh toán · Chính sách',
                  subAspect: 'Thanh toán, Đối soát & Hoàn tiền',
                  issueTitle: billingIssue.title,
                  painSignalCount: 6,
                  workaroundCount: 2,
                  suggestedPriority: 'High'
                }
              }
            ]
          };
        } else if (p === `/api/threads/${postId}/comments`) {
          commentFetches.push(p);
          json = {
            post: {
              id: postId,
              source: 'reddit',
              community: 'r/vietnam',
              author: 'khach_hcm',
              title: 'Cảnh báo thanh toán cước FPT Internet bị trừ tiền 2 lần chưa hoàn',
              body: 'Mình thanh toán cước tháng bị trừ tiền 2 lần 450k mà 10 ngày chưa thấy hoàn tiền.',
              createdUtc: '2026-11-28T02:00:00Z',
              retrievedUtc: '2026-11-28T04:30:00Z',
              availability: 'Available'
            },
            metrics: { comments: 4, knownParticipants: 4, replies: 0, unresolvedParents: 0 },
            comments: [
              {
                comment: {
                  id: 'reddit:t1_pain_1',
                  parentId: postId,
                  parentState: 'RootPost',
                  author: 'user_q1',
                  body: 'Dịch vụ quá tệ, modem bị hư, mình không thể đăng nhập.',
                  signals: []
                },
                displayDepth: 0
              },
              {
                comment: {
                  id: 'reddit:t1_wk_1',
                  parentId: postId,
                  parentState: 'RootPost',
                  author: 'kinh_nghiem_it',
                  body: 'Mình đã thử góp ý và đề xuất đổi sang cổng thanh toán ví khác, chờ 10 giờ tốn chi phí quá.',
                  signals: []
                },
                displayDepth: 0
              },
              {
                comment: {
                  id: 'reddit:t1_negated_praise_1',
                  parentId: postId,
                  parentState: 'RootPost',
                  author: 'happy_fixed',
                  body: 'Mình dùng bản mới không còn bị lỗi hay chậm như trước nữa, rất hài lòng!',
                  signals: ['PROBLEM_CANDIDATE']
                },
                displayDepth: 0
              },
              {
                comment: {
                  id: 'reddit:t1_q_1',
                  parentId: postId,
                  parentState: 'RootPost',
                  author: 'new_member',
                  body: 'Cho mình hỏi mục tra soát có bị lỗi kết nối không ạ?',
                  signals: []
                },
                displayDepth: 0
              }
            ],
            offset: 0,
            totalComments: 4,
            nextOffset: null
          };
        } else if (p === `/api/threads/${postId}/latest-insight`) {
          json = {
            postId,
            postTitle: 'Cảnh báo thanh toán cước FPT Internet bị trừ tiền 2 lần chưa hoàn',
            source: 'reddit',
            isSyntheticFixture: false,
            aiReady: false,
            target: { focus: 'FPT Internet', resolutionSource: 'matched-post-brand', brandId, brandName: 'FPT Internet' },
            localSpotlight: {
              sourceKind: 'local-pre-ai-0-token',
              label: 'Điểm nóng phản ánh từ phễu lọc cục bộ (xem ngay · 0 token)',
              observedComments: 5,
              keptComments: 4,
              skippedNoise: 0,
              brandExcluded: 1,
              localSentimentScored: 4,
              negativeCount: 2,
              mixedCount: 0,
              positiveCount: 1,
              neutralCount: 1,
              painCandidateCount: 2,
              postHasIssueSignal: true,
              postImpactArea: 'Pricing',
              postAreaLabel: 'Giá, Thanh toán & Chính sách',
              aspectBreakdown: [
                { impactArea: 'Pricing', areaLabel: 'Giá, Thanh toán & Chính sách', suggestedOwnerRole: 'Thương mại & Chính sách giá', negativeCount: 2, mixedCount: 0, positiveCount: 1, painCount: 2, sharePercent: 67 },
                { impactArea: 'CustomerSupport', areaLabel: 'Chăm sóc khách hàng & Bảo hành', suggestedOwnerRole: 'Chăm sóc khách hàng (CSKH)', negativeCount: 1, mixedCount: 0, positiveCount: 0, painCount: 1, sharePercent: 33 }
              ],
              detectedIssues: [billingIssue, supportIssue],
              workarounds: billingIssue.workarounds,
              suspectedAreas: [{ impactArea: 'Pricing', areaLabel: 'Giá, Thanh toán & Chính sách', suggestedOwnerRole: 'Thương mại & Chính sách giá', commentCount: 2 }],
              topSignals: []
            },
            latestAiAnswer: null
          };
        } else if (p.endsWith('/comment-quality')) {
          json = { observed: 3, concreteCandidates: 2, contextMissing: 0, repeatedComments: 0, items: [], nextOffset: null };
        } else if (p.endsWith('/intelligence')) {
          json = { status: 'NotAnalyzed', problems: [] };
        } else if (p.endsWith('/problem-graph')) {
          json = { nodes: [], edges: [] };
        } else if (p === '/api/research/communities') {
          json = { items: [] };
        }

        await route.fulfill({ json });
      });

      // 1. /explore — Verify 0-token Corpus Issue Radar + Zero Border Soup + Aspect Filter + 3-Horizon Playbook
      await page.goto(base + '/#explore');
      const radar = page.locator('#research-issue-radar');
      await radar.waitFor({ state: 'visible' });
      assert.equal(await page.locator('#discovery #research-issue-radar').count(), 0, 'Radar mounted as direct Level-1 Canvas card, never nested inside #discovery');
      assert.equal(await page.locator('#discovery').isVisible(), false, 'Empty #discovery shell hidden in Basic mode');
      assert.equal(await radar.locator('.ki-shield-search .path3').count(), 1, 'ki-shield-search renders all 3 glyph paths');
      await radar.getByText('Lỗi thanh toán, trừ tiền sai lệch hoặc chậm hoàn tiền sau hủy/lỗi đơn').waitFor();
      assert.equal(await radar.locator('.bt-qi-finding-card').count(), 2, 'Both extracted issue clusters rendered');
      assert.equal(await radar.locator('.bt-qi-finding-card img').count(), 0, 'XSS payload in quote never parsed as HTML');

      // Click CustomerSupport aspect tile to filter issues down to 1, then reset
      await radar.locator('button.bt-aspect-tile', { hasText: 'Chăm sóc khách hàng & Bảo hành' }).click();
      assert.equal(await radar.locator('.bt-qi-finding-card').count(), 1, 'Aspect tile filters issues');
      await radar.getByRole('button', { name: 'Hiện tất cả khâu', exact: true }).click();
      assert.equal(await radar.locator('.bt-qi-finding-card').count(), 2, 'Reset restores all issues');

      // Contrast audit Light mode on #research-issue-radar
      const lightRadarAudit = await auditRegion(page, '#research-issue-radar');
      assert.equal(lightRadarAudit.overflow, false);
      assert.deepEqual(lightRadarAudit.contrastFailures, [], 'Light mode WCAG AA contrast on #research-issue-radar');
      await page.screenshot({ path: path.join(out, 'explore-radar-light.png'), fullPage: true });

      // 1b. Open "Xem chi tiết" modal on first finding card -> verify full playbook, quote XSS safety & WCAG AA contrast
      await radar.locator('.bt-qi-finding-card').first().getByRole('button', { name: 'Xem chi tiết' }).click();
      const detailModal = page.locator('#bt-finding-detail-modal[open]');
      await detailModal.waitFor();
      assert.equal(await detailModal.locator('img').count(), 0, 'XSS payload in quote inside detail modal never parsed as HTML');
      assert.match(await detailModal.innerText(), /Kế hoạch hành động đề xuất/);
      assert.match(await detailModal.innerText(), /Ý kiến trái chiều \/ Điểm cộng đối chứng/);
      const detailModalAudit = await auditRegion(page, '#bt-finding-detail-modal');
      assert.deepEqual(detailModalAudit.contrastFailures, [], 'Light mode WCAG AA contrast on finding detail modal');
      await page.screenshot({ path: path.join(out, 'explore-finding-detail-modal.png') });
      await detailModal.getByRole('button', { name: 'Đóng', exact: true }).click();
      await detailModal.waitFor({ state: 'hidden' });

      // 1c. Open "Chi tiết số liệu" modal -> verify secondary KPIs & hotspot posts
      await radar.locator('#bt-radar-details-btn').click();
      const metricsModal = page.locator('#bt-radar-metrics-modal[open]');
      await metricsModal.waitFor();
      assert.match(await metricsModal.innerText(), /Bài viết tập trung nhiều phản ánh nhất/);
      const metricsModalAudit = await auditRegion(page, '#bt-radar-metrics-modal');
      assert.deepEqual(metricsModalAudit.contrastFailures, [], 'Light mode WCAG AA contrast on radar metrics modal');
      await page.screenshot({ path: path.join(out, 'explore-metrics-modal.png') });
      await metricsModal.getByRole('button', { name: 'Đóng', exact: true }).first().click();
      await metricsModal.waitFor({ state: 'hidden' });

      // 2. 1-Click 0-Token CRM Handoff from Radar Issue Card (even when external AI is disabled!)
      await radar.locator('.bt-qi-finding-card').first().getByRole('button', { name: 'Chuyển vào CRM', exact: true }).click();
      const crmModal = page.locator('#bt-playbook-crm-modal[open]');
      await crmModal.waitFor();
      assert.match(await crmModal.innerText(), /Nguyên tắc Honest AI/);
      await crmModal.getByRole('button', { name: 'Xác nhận tạo hồ sơ CRM →', exact: true }).click();
      await page.waitForFunction(() => document.body.dataset.workspaceRoute === 'crm');
      assert.equal(crmWrites.length, 5, '1 CRM case + 3 horizon actions + 1 verbatim evidence created');
      assert.ok(crmWrites.every((w) => w.csrf === 'csrf-radar-e2e'), 'All CRM writes include CSRF token');

      // 3. /conversations — Verify post-level issueHint & workaround badges with zero comment pre-fetches
      await page.evaluate(() => showPage('conversations'));
      await page.locator('.conversation-card .bt-conv-issue-badge').waitFor();
      assert.equal(commentFetches.length, 0, 'Listing conversations must not pre-fetch thread comments');
      assert.match(await page.locator('.conversation-card').innerText(), /Giá & Thanh toán · Chính sách · 6 phản ánh/);
      assert.match(await page.locator('.conversation-card').innerText(), /2 góp ý giải pháp/);

      // 4. Open Thread (#thread) — Verify Post & Comment Diagnostics + Unicode JS Comment Signal Filter Chips
      await page.getByRole('button', { name: 'Mở bài viết & bình luận →', exact: true }).click();
      const pulse = page.locator('#thread-sentiment-pulse');
      await pulse.waitFor({ state: 'visible' });
      assert.match(await pulse.innerText(), /Bài gốc nêu vấn đề/);
      assert.match(await pulse.innerText(), /Loại 1 ngoài thương hiệu/);
      assert.match(await pulse.innerText(), /Nêu từ bài đăng gốc/);
      assert.match(await pulse.innerText(), /Cách xử lý \/ Góp ý người dùng đã thử/);
      assert.match(await pulse.innerText(), /Ý kiến trái chiều \/ Điểm cộng đối chứng/);

      // Test Unicode Vietnamese JS Signal Filter Chips (without precomputed backend c.signals) + Negated Praise Guard
      assert.equal(await page.locator('#thread-comments .comment').count(), 4);
      assert.equal(await page.locator('#comment-reddit\\:t1_negated_praise_1').innerText().then((t) => /Nêu vấn đề/.test(t)), false, 'Compound negated praise never gets Nêu vấn đề badge');
      assert.equal(await page.locator('#comment-reddit\\:t1_q_1').innerText().then((t) => /Nêu vấn đề/.test(t)), false, 'Pure inquiry question never gets Nêu vấn đề badge');

      await page.locator('.bt-comment-sig-chip[data-signal-filter="solution"]').click();
      assert.equal(await page.locator('#thread-comments .comment').count(), 1, 'Unicode solution regex matches đã thử / góp ý / đề xuất / đổi sang');
      assert.match(await page.locator('#thread-comments .comment').first().innerText(), /kinh_nghiem_it/);

      await page.locator('.bt-comment-sig-chip[data-signal-filter="impact"]').click();
      assert.equal(await page.locator('#thread-comments .comment').count(), 1, 'Unicode impact regex matches 10 giờ / chi phí');

      await page.locator('.bt-comment-sig-chip[data-signal-filter="pain"]').click();
      assert.equal(await page.locator('#thread-comments .comment').count(), 1, 'Unicode pain regex matches tệ/hư/không thể without false positives on negated praise or pure question');
      assert.match(await page.locator('#thread-comments .comment').first().innerText(), /user_q1/);

      // Activate solution filter, expand secondary issue <details> in #thread-sentiment-pulse, and click "Đọc ngữ cảnh gốc →" directly!
      await page.locator('.bt-comment-sig-chip[data-signal-filter="solution"]').click();
      assert.equal(await page.locator('#thread-comments .comment').count(), 1);
      await pulse.locator('details.bt-qi-more-issues > summary').click();
      await pulse.locator('details.bt-qi-more-issues').getByRole('button', { name: 'Đọc ngữ cảnh gốc →', exact: true }).click();
      await page.locator('#comment-reddit\\:t1_pain_1').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#thread-comments .comment').count(), 4, 'Clicking quote jump directly resets signal filter and shows target comment');

      // 5. Dark Mode + Mobile 390x844 Contrast & >= 44px Hit Target Audit
      await page.locator('#theme-toggle').click();
      const darkPulseAudit = await auditRegion(page, '#thread-sentiment-pulse');
      assert.deepEqual(darkPulseAudit.contrastFailures, [], 'Dark mode WCAG AA contrast on #thread-sentiment-pulse');

      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(80);
      const mobileThreadAudit = await auditRegion(page, '#thread-sentiment-pulse');
      assert.equal(mobileThreadAudit.overflow, false, 'Zero horizontal overflow on 390px mobile #thread');
      assert.deepEqual(mobileThreadAudit.smallTargets, [], 'All mobile controls >= 44px on #thread-sentiment-pulse');
      await page.screenshot({ path: path.join(out, 'thread-diagnostics-mobile-dark.png') });

      await page.evaluate(() => showPage('explore'));
      await radar.waitFor({ state: 'visible' });
      const mobileRadarAudit = await auditRegion(page, '#research-issue-radar');
      assert.equal(mobileRadarAudit.overflow, false, 'Zero horizontal overflow on 390px mobile #explore');
      assert.deepEqual(mobileRadarAudit.smallTargets, [], 'All mobile controls >= 44px on #research-issue-radar');
      await page.screenshot({ path: path.join(out, 'explore-radar-mobile-dark.png'), fullPage: true });

      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.waitForTimeout(80);
      const darkRadarAudit = await auditRegion(page, '#research-issue-radar');
      assert.deepEqual(darkRadarAudit.contrastFailures, [], 'Dark mode WCAG AA contrast on #research-issue-radar');
      await page.screenshot({ path: path.join(out, 'explore-radar-dark.png'), fullPage: true });

      assert.deepEqual(errors, [], 'Zero uncaught page errors');
      console.log('PASS post-issue-remediation-radar-ui: corpus ABSA radar, root-post & comment issue extraction, 3-horizon playbooks, 0-token CRM handoff, signal filter chips, WCAG AA light/dark & 390px mobile.');
    } finally {
      await browser.close();
    }
  });
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
