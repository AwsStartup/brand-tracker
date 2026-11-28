// Comprehensive Playwright verification for BrandTracker Analysis & Analytics v1:
// 1. /dashboard Pre-AI Filter Funnel + Local ONNX Sentiment + live /api/status badge
// 2. /conversations Comment Quality Funnel + clauseMixed highlight + Review 1-click "Áp dụng gợi ý" (strict Unknown invariant)
// 3. /problems coverage.sentiment + ResearchPlaybook card + Honest AI 1-click CRM <dialog> handoff
// Includes WCAG AA (>= 4.5:1) Light/Dark contrast, XSS safety, and 390px/768px/1440px responsive & >= 44px touch audits.
const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const withStaticUI = require('./static-ui-server.cjs');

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
      const fs = parseFloat(style.fontSize);
      const min = fs >= 24 || (fs >= 18.66 && +style.fontWeight >= 700) ? 3 : 4.5;
      if (ratio + 0.005 < min) {
        contrastFailures.push({ text: e.textContent.trim().slice(0, 60), cls: String(e.className || '').slice(0, 50), ratio, min, color: style.color });
      }
    }
    const overflow = document.documentElement.scrollWidth > innerWidth + 1;
    const rootOverflow = root.scrollWidth > root.clientWidth + 2;
    return { overflow, rootOverflow, contrastFailures, smallTargets };
  });
}

(async () => {
  await withStaticUI(async (base) => {
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
      const errors = [];
      const crmWrites = [];
      const reviewWrites = [];
      page.on('pageerror', (e) => errors.push(e.message));

      const brandId = '11111111-2222-3333-4444-555555555555';
      const postId = 'youtube:v_onnx_demo1';
      let sentimentState = { configured: true, ready: true, state: 'Ready', checkedUtc: '2026-11-28T03:40:00Z', scope: 'worker-health-not-sentiment-coverage' };
      let reviewRow = {
        id: 'yt:c_mixed_1',
        author: 'khach_hang_01',
        text: 'Đóng gói kỹ nhưng sản phẩm bị lỗi nguồn ngay ngày đầu, gọi CSKH 3 lần chưa ai nghe máy.',
        revision: 0,
        sourceRevision: 'a'.repeat(64),
        stale: false,
        decision: 'NeedsReview',
        relevance: 'Uncertain',
        sentiment: 'Unknown',
        intent: 'Unknown',
        aspect: '',
        tags: [],
        note: '',
        origin: 'source',
        contextOnly: false,
        suggestedSentiment: 'Mixed',
        suggestedBinaryPolarity: 'Negative',
        suggestedConfidence: 0.991,
        suggestedClauseMixed: true,
        suggestedNeedsReview: true
      };

      await page.route('**/api/**', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        const p = decodeURIComponent(url.pathname);
        let json = [];

        if (p === '/api/account/csrf') json = { token: 'csrf-analytics-test' };
        else if (p === '/api/config/public') json = {};
        else if (p === '/api/account/me') {
          json = {
            enabled: true,
            user: { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', email: 'analyst@brandtracker.local', name: 'Chuyên viên Phân tích', role: 'Member' },
            entitlement: { plan: 'Business Pro', used: 3, limit: 120, end: '2026-12-31T00:00:00Z' }
          };
        } else if (p === '/api/status') {
          json = {
            sources: [{ id: 'youtube', enabled: true }, { id: 'facebook', enabled: true }],
            intelligence: { configured: true },
            analysisMode: 'structured-evidence-extraction',
            externalAiEnabled: true,
            localSemantic: { configured: false, ready: false, state: 'Disabled', scope: 'worker-health-not-corpus-coverage' },
            localSentiment: sentimentState
          };
        } else if (p === '/api/dashboard/overview') {
          json = {
            asOfUtc: '2026-11-28T03:40:00Z',
            asOfDate: '2026-11-28',
            days: Number(url.searchParams.get('days')) || 14,
            timeZone: 'Asia/Ho_Chi_Minh',
            brandsCount: 1,
            openCases: 2,
            inProgressCases: 1,
            waitingCases: 0,
            resolvedCases30d: 3,
            totalCases: 5,
            totalActions: 6,
            doneActions: 4,
            overdueActions: 1,
            dueSoonActions: 1,
            totalEvidence: 8,
            storedPosts: 24,
            storedComments: 680,
            trackedTopics: 2,
            savedAnswers: 4,
            sentiment: {
              scoredComments: 642,
              negative: 280,
              positive: 165,
              mixed: 74,
              neutral: 123,
              needsReview: 96,
              filteredNoiseComments: 38
            },
            stages: [{ name: 'New', count: 1 }, { name: 'InProgress', count: 1 }, { name: 'Waiting', count: 0 }, { name: 'Resolved', count: 3 }],
            daily: Array.from({ length: 7 }, (_, i) => ({ date: `2026-11-${22 + i}`, posts: 2, comments: 40, casesCreated: 1, casesResolved: 0, answers: 1 })),
            sources: [{ source: 'youtube', posts: 14, comments: 420 }, { source: 'facebook', posts: 10, comments: 260 }],
            brands: [{ id: brandId, name: 'Brand X', kind: 'Business', website: 'https://brandx.example', openCases: 2, resolvedCases: 3, totalActions: 6, doneActions: 4, progressPercent: 67 }],
            upcomingActions: [],
            recentActivities: [],
            recentThreads: [{ id: postId, source: 'youtube', community: 'Review Công Nghệ', title: 'Đánh giá giao hàng và thanh toán Brand X', commentCount: 42, retrievedUtc: '2026-11-28T03:30:00Z' }],
            alerts: []
          };
        } else if (p === '/api/crm/calendar') json = { events: [] };
        else if (p === '/api/crm/brands') json = [{ id: brandId, name: 'Brand X', kind: 'Business', revision: 1 }];
        else if (p === '/api/crm/cases') json = { items: [], total: 0, summary: { openCases: 0, overdueActions: 0, resolvedCases: 0, totalBrands: 1 } };
        else if (p.startsWith('/api/crm/cases/') && req.method() === 'PUT') {
          crmWrites.push({ path: p, payload: req.postDataJSON(), csrf: req.headers()['x-csrf-token'] });
          json = { id: p.split('/').pop(), revision: 1 };
        } else if (p.startsWith('/api/crm/cases/') && req.method() === 'GET') {
          json = { record: { id: p.split('/').pop(), brandId, brandName: 'Brand X', title: 'Chậm hoàn tiền sau khi hủy đơn lỗi', stage: 'New', priority: 'High', revision: 1 }, brand: { id: brandId, name: 'Brand X' }, actions: [], evidence: [], activity: [] };
        } else if (p === '/api/search') {
          json = { items: [{ id: postId, postId, kind: 'Post', source: 'youtube', community: 'Review Công Nghệ', title: 'Đánh giá giao hàng Brand X', commentCount: 42, sourceScore: 95, createdUtc: '2026-11-26T00:00:00Z', retrievedUtc: '2026-11-28T03:30:00Z' }], total: 1 };
        } else if (p === `/api/threads/${postId}/comments`) {
          json = {
            post: { id: postId, source: 'youtube', title: 'Đánh giá giao hàng Brand X', body: 'Phản hồi trải nghiệm.', availability: 'Available', createdUtc: '2026-11-26T00:00:00Z' },
            metrics: { comments: 42, knownParticipants: 30, replies: 8, unresolvedParents: 0 },
            comments: [{ comment: { id: 'yt:c_mixed_1', body: reviewRow.text, author: reviewRow.author, parentId: postId, depth: 1 }, displayDepth: 0 }],
            offset: 0, totalComments: 1, nextOffset: null
          };
        } else if (p === `/api/threads/${postId}/comment-quality`) {
          json = {
            postId,
            version: 'comment-quality-v2',
            snapshot: 'snap-v2',
            observed: 42,
            assessable: 35,
            contextMissing: 2,
            repeatedComments: 3,
            concreteCandidates: 18,
            localSentimentCount: 35,
            funnel: {
              observed: 42,
              skippedNoise: 5,
              contextOnly: 2,
              eligibleKeep: 35,
              semanticDuplicates: 3,
              localSentimentScored: 35,
              negative: 19,
              positive: 6,
              mixed: 5,
              neutral: 5
            },
            offset: 0,
            nextOffset: null,
            items: [
              {
                preview: '<img src=x onerror=alert(1)> Giao diện đẹp nhưng khâu giao hàng quá chậm, gọi tổng đài 3 lần không ai nghe máy.',
                assessment: {
                  contentId: 'yt:c_mixed_1',
                  postId,
                  priority: 86,
                  value: 'Candidate',
                  sentiment: 'Mixed',
                  roles: ['pain-candidate', 'experience-candidate'],
                  specificity: 3,
                  experience: 2,
                  reasoning: 1,
                  actionability: 1,
                  contextComplete: true,
                  engagementCount: 14,
                  replyCount: 2,
                  reasons: ['first-person-context', 'cost-or-time-detail', 'local-sentiment-negative', 'local-sentiment-clause-mixed'],
                  method: 'comment-quality-v2',
                  binaryPolarity: 'Negative',
                  confidence: 0.994,
                  clauseMixed: true,
                  semanticDuplicateGroup: null
                }
              }
            ]
          };
        } else if (p === `/api/threads/${postId}/review`) {
          if (req.method() === 'PUT') {
            const body = req.postDataJSON();
            reviewWrites.push(body);
            reviewRow = { ...reviewRow, ...body.changes[0], revision: reviewRow.revision + 1, origin: 'human' };
            json = { replayed: false };
          } else {
            json = {
              brandId,
              brandName: 'Brand X',
              total: 1,
              availableComments: 1,
              selectionIds: null,
              offset: 0,
              limit: 50,
              counts: { included: reviewRow.decision === 'Include' ? 1 : 0, excluded: 0, needsReview: reviewRow.decision === 'NeedsReview' ? 1 : 0, stale: 0 },
              rows: [reviewRow]
            };
          }
        } else if (p === '/api/research/plan') {
          json = { status: 'ready', scope: req.postDataJSON(), suggestions: [] };
        } else if (p === '/api/research/answers') {
          json = {
            id: '88888888-9999-4444-aaaa-bbbbbbbbbbbb',
            status: 'answered',
            overview: 'Người dùng ghi nhận tình trạng trễ giao hàng và lỗi hoàn tiền lặp lại ở nhiều hội thoại.',
            plan: { scope: req.postDataJSON().question },
            coverage: {
              availablePosts: 15, catalogPosts: 15, selectedPosts: 6, availableComments: 240, sampledComments: 48,
              sentiment: { assessedComments: 180, localModelScored: 180, negative: 92, positive: 31, mixed: 24, neutral: 33, skippedNoise: 18, brandExcluded: 7 }
            },
            findings: [
              {
                title: '<img src=x onerror=alert(1)> Chậm hoàn tiền sau khi hủy đơn lỗi',
                conversations: 4,
                observation: 'Nhiều bình luận phản ánh phải chờ hơn 10 ngày làm việc vẫn chưa nhận lại tiền hoàn.',
                inference: 'Quy trình đối soát hoàn tiền giữa cổng thanh toán và CSKH thiếu cập nhật tự động.',
                hypothesis: 'Thiết lập SLA hoàn tiền tự động trong 48 giờ và gửi thông báo trạng thái từng bước.',
                validationStep: 'Theo dõi tỷ lệ khiếu nại hoàn tiền quá hạn trong 14 ngày.',
                evidence: [
                  { contentId: 'yt:c_102', postId, source: 'youtube', permalink: 'https://www.youtube.com/watch?v=onnx_demo1', publishedUtc: '2026-11-25T08:00:00Z', quote: 'Hủy đơn do shop giao sai mẫu mà 12 ngày rồi chưa thấy hoàn tiền về thẻ.' }
                ],
                counterEvidence: [],
                playbook: {
                  impactArea: 'Pricing',
                  suggestedPriority: 'High',
                  suggestedOwnerRole: 'Tài chính & Quản lý sản phẩm',
                  actions: [
                    {
                      title: 'Thiết lập SLA hoàn tiền tự động trong 48 giờ',
                      notes: 'Đối chiếu từ 4 hội thoại (1 dẫn chứng nguyên văn).',
                      suggestedRole: 'Tài chính & Quản lý sản phẩm',
                      verificationMetric: 'Giảm tỷ lệ khiếu nại hoàn tiền quá hạn trong 14 ngày.'
                    },
                    {
                      title: 'Đo lường & kiểm chứng lại trên phản hồi thu thập mới',
                      notes: 'Chạy lại truy vấn BrandTracker sau triển khai.',
                      suggestedRole: 'Phân tích thương hiệu',
                      verificationMetric: 'Tỷ lệ bình luận tiêu cực về hoàn tiền giảm sau 2 tuần.'
                    }
                  ]
                }
              }
            ],
            dataGaps: ['Cần bổ sung thêm dữ liệu trên các kênh cộng đồng khác.'],
            usage: { calls: 2, inputTokens: 4120, outputTokens: 980, embeddingRequests: 0, incomplete: false },
            asOfUtc: '2026-11-28T03:40:00Z',
            replayed: false
          };
        } else if (p.endsWith('/intelligence')) json = { status: 'NotAnalyzed', problems: [] };
        else if (p.endsWith('/problem-graph')) json = { nodes: [], edges: [] };
        else if (p === '/api/research/communities' || p === '/api/research/history') json = { items: [], total: 0 };

        await route.fulfill({ json });
      });

      // === 1. DASHBOARD (/dashboard) ===
      await page.goto(base + '/dashboard');
      await page.waitForFunction(() => window.businessSession?.user && window.BrandTrackerDemo10Dashboard);
      await page.evaluate(() => window.showPage('dashboard'));
      await page.locator('[data-widget="pre-ai-sentiment-funnel"]').waitFor();
      const dashText = await page.locator('[data-widget="pre-ai-sentiment-funnel"]').innerText();
      assert.match(dashText, /ONNX INT8 Sẵn sàng · 0 token/);
      assert.match(dashText, /642/);
      assert.match(dashText, /280/);
      assert.match(dashText, /74/);
      assert.match(dashText, /165/);
      assert.match(dashText, /123/);
      assert.match(dashText, /96/);
      assert.match(dashText, /38/);
      assert.equal(await page.locator('[data-widget="pre-ai-sentiment-funnel"] a[href="/conversations"]').count(), 1);
      assert.equal(await page.locator('[data-widget="pre-ai-sentiment-funnel"] a[href="/problems"]').count(), 1);

      // Verify Dashboard contrast & responsive across Light/Dark & Desktop/Mobile
      for (const theme of ['light', 'dark']) {
        await page.evaluate((t) => { document.documentElement.dataset.theme = t; document.documentElement.setAttribute('data-bs-theme', t); }, theme);
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: 1000 });
          const res = await auditRegion(page, '[data-widget="pre-ai-sentiment-funnel"]');
          assert.equal(res.overflow, false, `Dashboard overflow at ${width}px ${theme}`);
          assert.deepEqual(res.contrastFailures, [], `Dashboard contrast at ${width}px ${theme}: ${JSON.stringify(res.contrastFailures)}`);
          assert.deepEqual(res.smallTargets, [], `Dashboard <44px targets at ${width}px ${theme}: ${JSON.stringify(res.smallTargets)}`);
        }
      }

      // === 2. CONVERSATIONS: COMMENT QUALITY FUNNEL + BRAND REVIEW ONNX SUGGESTION ===
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; document.documentElement.setAttribute('data-bs-theme', 'light'); });
      await page.evaluate((id) => window.openThread(id), postId);
      await page.locator('#comment-quality .bt-cq-funnel').waitFor();
      const cqText = await page.locator('#comment-quality').innerText();
      assert.match(cqText, /ONNX INT8 · 0 token/);
      assert.match(cqText, /18\/42/);
      assert.match(cqText, /Trùng ngữ nghĩa \(E5\): 3/);
      assert.equal(await page.locator('#comment-quality img').count(), 0, 'XSS safe & zero img inside #comment-quality');

      await page.locator('#comment-quality > details > summary').click();
      const mixedItem = page.locator('#comment-quality .quality-comment.is-clause-mixed').first();
      await mixedItem.waitFor();
      await mixedItem.locator('summary').click();
      const itemText = await mixedItem.innerText();
      assert.match(itemText, /Khen chê đan xen · Đối lập/);
      assert.match(itemText, /2 cực tính: Tiêu cực · 99%/);
      assert.match(itemText, /Phát hiện liên từ đối lập/);

      // Switch to Sàng lọc (Review tab)
      await page.locator('#thread').getByRole('tab', { name: 'Sàng lọc', exact: true }).click();
      const reviewRoot = page.locator('#thread .bt-feedback-review');
      await reviewRoot.locator('.bt-ai-suggestion-bar').waitFor();

      // CRITICAL INVARIANT: row.sentiment === "Unknown" when origin === "source"
      const sentSelect = reviewRoot.locator('#bt-row-sent-yt\\:c_mixed_1');
      assert.equal(await sentSelect.inputValue(), 'Unknown', 'Sentiment select MUST stay Unknown until user applies or edits');
      assert.equal(reviewWrites.length, 0, 'No automatic writes before user action');

      const suggestText = await reviewRoot.locator('.bt-ai-suggestion-bar').innerText();
      assert.match(suggestText, /Khen chê đan xen/);
      assert.match(suggestText, /2 cực tính: Tiêu cực/);
      assert.match(suggestText, /99%/);
      assert.match(suggestText, /Tách mệnh đề đối lập/);

      // Click 1-click "Áp dụng gợi ý": fills select to "Mixed", marks dirty, STILL does NOT auto-save!
      await reviewRoot.getByRole('button', { name: /Áp dụng gợi ý/ }).click();
      assert.equal(await sentSelect.inputValue(), 'Mixed', '1-click apply fills suggested sentiment into dropdown');
      assert.equal(await reviewRoot.locator('.bt-row-card').first().getAttribute('data-intake-dirty'), 'true', 'Marks row dirty');
      assert.equal(reviewWrites.length, 0, 'Applying suggestion MUST NOT auto-save');

      // Audit Review card Light/Dark & Desktop/Mobile
      for (const theme of ['light', 'dark']) {
        await page.evaluate((t) => { document.documentElement.dataset.theme = t; document.documentElement.setAttribute('data-bs-theme', t); }, theme);
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: 1000 });
          const res = await auditRegion(page, '#thread .bt-feedback-review');
          assert.equal(res.overflow, false, `Review overflow at ${width}px ${theme}`);
          assert.deepEqual(res.contrastFailures, [], `Review contrast at ${width}px ${theme}: ${JSON.stringify(res.contrastFailures)}`);
          assert.deepEqual(res.smallTargets, [], `Review <44px targets at ${width}px ${theme}: ${JSON.stringify(res.smallTargets)}`);
        }
      }

      // Now explicitly click Lưu thay đổi -> sends PUT with sentiment: "Mixed"
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; document.documentElement.setAttribute('data-bs-theme', 'light'); });
      await reviewRoot.getByRole('button', { name: 'Lưu thay đổi cho phản hồi mã yt:c_mixed_1', exact: true }).click();
      await page.waitForFunction(() => document.querySelector('#thread .bt-badge-origin.is-human') !== null);
      assert.equal(reviewWrites.length, 1);
      assert.equal(reviewWrites[0].changes[0].sentiment, 'Mixed');
      assert.equal(await reviewRoot.locator('.bt-btn-apply-suggestion').isVisible(), false, 'Apply suggestion hidden after human save');

      // === 3. PROBLEMS (/problems): SENTIMENT FUNNEL, PLAYBOOK CARD & 1-CLICK CRM <dialog> ===
      await page.evaluate(() => window.showPage('explore'));
      await page.locator('#research-focus').fill('Brand X');
      await page.locator('#discovery-query').fill('Khách hàng đang gặp lỗi gì khi thanh toán và giao hàng?');
      await page.locator('#discovery-submit').click();
      await page.locator('.bt-playbook-card').waitFor();

      assert.equal(await page.locator('#discovery-results img').count(), 0, 'Zero img / XSS safe on /problems');
      const resultsText = await page.locator('#discovery-results').innerText();
      assert.match(resultsText, /ONNX cục bộ · 0 token/);
      assert.match(resultsText, /Tiêu cực: 92/);
      assert.match(resultsText, /Khen chê đan xen: 24/);
      assert.match(resultsText, /Playbook hành động đề xuất/);
      assert.match(resultsText, /Giá & Thanh toán/);
      assert.match(resultsText, /Ưu tiên cao/);
      assert.match(resultsText, /Tài chính & Quản lý sản phẩm/);
      assert.match(resultsText, /Chỉ số kiểm chứng: Giảm tỷ lệ khiếu nại hoàn tiền quá hạn/);
      assert.match(resultsText, /cần chuyên viên xác minh thực tế trước khi triển khai hoặc lưu vào CRM/);

      // Open usage details so even expanded usage text is contrast-audited in Light & Dark
      await page.locator('.research-usage > summary').click();

      // Audit /problems Light/Dark & Desktop/Mobile
      for (const theme of ['light', 'dark']) {
        await page.evaluate((t) => {
          document.documentElement.dataset.theme = t;
          document.documentElement.setAttribute('data-bs-theme', t);
          document.documentElement.classList.toggle('dark', t === 'dark');
        }, theme);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: 1000 });
          const res = await auditRegion(page, '#discovery-results');
          assert.equal(res.overflow, false, `Problems overflow at ${width}px ${theme}`);
          assert.deepEqual(res.contrastFailures, [], `Problems contrast at ${width}px ${theme}: ${JSON.stringify(res.contrastFailures)}`);
          assert.deepEqual(res.smallTargets, [], `Problems <44px targets at ${width}px ${theme}: ${JSON.stringify(res.smallTargets)}`);
        }
      }

      // Open Playbook -> Native CRM <dialog>
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; document.documentElement.setAttribute('data-bs-theme', 'light'); });
      await page.getByRole('button', { name: 'Đưa vào xử lý vấn đề (CRM) →', exact: true }).click();
      const modal = page.locator('#bt-playbook-crm-modal');
      await modal.waitFor();
      assert.equal(crmWrites.length, 0, 'Honest AI: opening CRM dialog MUST NOT write anything automatically');
      assert.match(await modal.innerText(), /Nguyên tắc Honest AI/);
      assert.equal(await modal.locator('select').nth(1).inputValue(), 'High', 'Suggested priority pre-selected');

      // Audit open <dialog> Light/Dark & Desktop/Mobile
      for (const theme of ['light', 'dark']) {
        await page.evaluate((t) => {
          document.documentElement.dataset.theme = t;
          document.documentElement.setAttribute('data-bs-theme', t);
          document.documentElement.classList.toggle('dark', t === 'dark');
        }, theme);
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          const res = await auditRegion(page, '#bt-playbook-crm-modal .bt-auto-modal-box');
          assert.equal(res.rootOverflow, false, `Playbook modal overflow at ${width}px ${theme}`);
          assert.deepEqual(res.contrastFailures, [], `Playbook modal contrast at ${width}px ${theme}: ${JSON.stringify(res.contrastFailures)}`);
          assert.deepEqual(res.smallTargets, [], `Playbook modal <44px targets at ${width}px ${theme}: ${JSON.stringify(res.smallTargets)}`);
        }
      }

      // Uncheck 2nd action, then confirm handoff -> verifies exact PUT sequence (1 case + 1 action + 1 evidence)
      await page.setViewportSize({ width: 1440, height: 1000 });
      await modal.locator('input[type="checkbox"]').nth(1).uncheck();
      await modal.getByRole('button', { name: 'Xác nhận tạo hồ sơ CRM →', exact: true }).click();
      await modal.waitFor({ state: 'detached' });

      assert.equal(crmWrites.length, 3, 'Expected 1 case + 1 checked action + 1 evidence PUT');
      assert.match(crmWrites[0].path, /^\/api\/crm\/cases\/[0-9a-f-]+$/);
      assert.equal(crmWrites[0].payload.priority, 'High');
      assert.equal(crmWrites[0].payload.brandId, brandId);
      assert.equal(crmWrites[0].csrf, 'csrf-analytics-test');
      assert.match(crmWrites[1].path, /^\/api\/crm\/cases\/[0-9a-f-]+\/actions\/[0-9a-f-]+$/);
      assert.equal(crmWrites[1].payload.status, 'Todo');
      assert.match(crmWrites[2].path, /^\/api\/crm\/cases\/[0-9a-f-]+\/evidence\/[0-9a-f-]+$/);
      assert.match(crmWrites[2].payload.note, /12 ngày rồi chưa thấy hoàn tiền/);

      assert.deepEqual(errors, []);
      console.log('PASS analysis-sentiment-playbook-ui: Dashboard ONNX funnel, Conversations Pre-AI funnel & clauseMixed & 1-click Review suggestion (Unknown invariant), Problems Playbook & Honest AI CRM handoff, Light/Dark WCAG AA & 44px mobile targets');
    } finally {
      await browser.close();
    }
  });
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
