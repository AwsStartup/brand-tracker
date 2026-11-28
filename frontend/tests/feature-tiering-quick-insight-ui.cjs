// Comprehensive Playwright E2E test for Feature Tiering (Core/Advanced) + 1-Click Quick AI Insight + Admin Feature Catalog UI
const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const publicRoot = path.resolve(__dirname, '../public');
const out = path.resolve(__dirname, '../../artifacts/ui-check/feature-tiering-quick-insight');
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

function buildDefaultCatalog(revision = 1, overrides = {}) {
  const sections = [
    { key: 'navigation', title: 'Điều hướng & Không gian làm việc', description: 'Các mục điều hướng chính và chuyên sâu.', order: 1 },
    { key: 'conversation', title: 'Chi tiết bài viết & Phản hồi', description: 'Trải nghiệm 1-Click AI vs tab sàng lọc thủ công.', order: 2 },
    { key: 'analysis', title: 'Phân tích AI & Insight thương hiệu', description: '1-Click thương hiệu vs bộ lọc và thông số kỹ thuật.', order: 3 },
    { key: 'collection_brands', title: 'Cấu hình Thương hiệu & Thu thập chuyên sâu', description: 'Quy tắc loại trừ, domain, lịch tự động và nhập lô.', order: 4 }
  ];
  const baseItems = [
    { key: 'nav.dashboard', section: 'navigation', title: 'Tổng quan sức khỏe thương hiệu', description: 'Bảng điều hành.', tier: 'core', enabled: true, order: 10, coreLocked: true, routes: ['/dashboard'], surface: 'nav:dashboard' },
    { key: 'nav.brands', section: 'navigation', title: 'Hồ sơ thương hiệu', description: 'Danh sách thương hiệu.', tier: 'core', enabled: true, order: 20, coreLocked: true, routes: ['/brands'], surface: 'nav:brands' },
    { key: 'nav.collect', section: 'navigation', title: 'Thu thập phản hồi nhanh', description: 'Thu thập nhanh.', tier: 'core', enabled: true, order: 30, coreLocked: true, routes: ['/collect', '/research'], surface: 'nav:collect' },
    { key: 'nav.conversations', section: 'navigation', title: 'Danh sách bài viết & Đọc phản hồi', description: 'Kho bài viết.', tier: 'core', enabled: true, order: 40, coreLocked: true, routes: ['/conversations'], surface: 'nav:conversations' },
    { key: 'nav.analysis', section: 'navigation', title: 'Phân tích AI & Vấn đề thương hiệu', description: 'Trang phân tích.', tier: 'core', enabled: true, order: 50, coreLocked: true, routes: ['/explore'], surface: 'nav:explore' },
    { key: 'nav.crm', section: 'navigation', title: 'Bảng xử lý vấn đề CRM', description: 'Bảng Kanban CRM.', tier: 'core', enabled: true, order: 60, coreLocked: true, routes: ['/crm'], surface: 'nav:crm' },
    { key: 'nav.launcher', section: 'navigation', title: 'Trung tâm khởi chạy phụ (/launcher)', description: 'Màn hình launcher phụ.', tier: 'advanced', enabled: true, order: 70, coreLocked: false, routes: ['/launcher'], surface: 'nav:launcher' },
    { key: 'nav.collectedRaw', section: 'navigation', title: 'Tab Kết quả thu thập thô (/collected)', description: 'Kết quả thu thập thô.', tier: 'advanced', enabled: true, order: 80, coreLocked: false, routes: ['/collected'], surface: 'nav:collected' },
    { key: 'nav.evidenceGraph', section: 'navigation', title: 'Đồ thị mạng bằng chứng 2D/3D (/graph)', description: 'Đồ thị 2D/3D.', tier: 'advanced', enabled: true, order: 90, coreLocked: false, routes: ['/graph', '/problems'], surface: 'nav:graph' },
    { key: 'nav.audiencesAndSources', section: 'navigation', title: 'Nhóm cộng đồng & Trạng thái nguồn kỹ thuật', description: 'Cộng đồng và nguồn.', tier: 'advanced', enabled: true, order: 100, coreLocked: false, routes: ['/audiences', '/sources'], surface: 'nav:sources-audiences' },
    { key: 'thread.quickAiInsight', section: 'conversation', title: '1-Click AI phân tích vấn đề & gợi ý giải pháp ngay trên bài viết', description: 'Thẻ 1-Click AI trên bài viết.', tier: 'core', enabled: true, order: 110, coreLocked: false, routes: null, surface: '#thread-quick-insight' },
    { key: 'thread.sentimentPulse', section: 'conversation', title: 'Điểm nóng cảm xúc & phản ánh tiêu cực nổi bật (0 token)', description: 'Điểm nóng cục bộ.', tier: 'core', enabled: true, order: 120, coreLocked: false, routes: null, surface: '#thread-sentiment-pulse' },
    { key: 'thread.manualReviewTab', section: 'conversation', title: 'Tab Sàng lọc & duyệt nhãn thủ công', description: 'Duyệt nhãn thủ công.', tier: 'advanced', enabled: true, order: 130, coreLocked: false, routes: null, surface: 'tab:review' },
    { key: 'thread.snapshotAnalysisTab', section: 'conversation', title: 'Tab Phân tích từ Bản chốt sàng lọc', description: 'Phân tích snapshot.', tier: 'advanced', enabled: true, order: 140, coreLocked: false, routes: null, surface: 'tab:analysis' },
    { key: 'thread.propertiesTab', section: 'conversation', title: 'Tab Thông tin kỹ thuật', description: 'Thông tin kỹ thuật.', tier: 'advanced', enabled: true, order: 150, coreLocked: false, routes: null, surface: 'tab:properties' },
    { key: 'thread.qualityMatrixDetail', section: 'conversation', title: 'Bảng thang điểm quy tắc (0–100)', description: 'Ma trận điểm 0-100.', tier: 'advanced', enabled: true, order: 160, coreLocked: false, routes: null, surface: '#thread-quality' },
    { key: 'thread.headerGraphAndExport', section: 'conversation', title: 'Nút Đồ thị 2D/3D & Xuất JSON thô', description: 'Tiện ích đầu bài.', tier: 'advanced', enabled: true, order: 170, coreLocked: false, routes: null, surface: '#thread-advanced-actions' },
    { key: 'analysis.oneClickBrandInsight', section: 'analysis', title: '1-Click AI phân tích tổng thể theo Thương hiệu', description: 'Chọn thương hiệu + 1 nút.', tier: 'core', enabled: true, order: 180, coreLocked: false, routes: null, surface: '#research-quick-insight' },
    { key: 'analysis.problemLocationAndPlaybook', section: 'analysis', title: 'Hiển thị khâu phát sinh lỗi & Playbook CRM', description: 'Vấn đề ở đâu + Playbook.', tier: 'core', enabled: true, order: 190, coreLocked: false, routes: null, surface: '#research-answer-findings' },
    { key: 'analysis.scopeDateSourceFilters', section: 'analysis', title: 'Bộ lọc khoanh vùng chuyên sâu', description: 'Nguồn, cộng đồng, ngày.', tier: 'advanced', enabled: true, order: 200, coreLocked: false, routes: null, surface: '#research-advanced-filters' },
    { key: 'analysis.technicalDiagnostics', section: 'analysis', title: 'Thông số truy xuất kỹ thuật (RRF/Token/Lịch sử)', description: 'RRF, token, trace.', tier: 'advanced', enabled: true, order: 210, coreLocked: false, routes: null, surface: '#research-technical-diagnostics' },
    { key: 'brands.advancedIdentityRules', section: 'collection_brands', title: 'Quy tắc nhận diện thương hiệu chuyên sâu', description: 'Từ khóa loại trừ, domain.', tier: 'advanced', enabled: true, order: 220, coreLocked: false, routes: null, surface: '#brand-advanced-identity' },
    { key: 'collect.scheduledWatchAndBatch', section: 'collection_brands', title: 'Lịch theo dõi định kỳ & Nhập lô URL/NDJSON', description: 'Lịch tự động & batch.', tier: 'advanced', enabled: true, order: 230, coreLocked: false, routes: null, surface: '#collect-advanced-watch' }
  ];
  const items = baseItems.map((it) => ({ ...it, ...(overrides.itemsByKey?.[it.key] || {}) }));
  const modePolicy = { defaultMode: 'basic', allowUserModeSwitch: true, ...(overrides.modePolicy || {}) };
  const summary = {
    total: items.length,
    coreCount: items.filter((i) => i.tier === 'core').length,
    advancedCount: items.filter((i) => i.tier === 'advanced').length,
    disabledCount: items.filter((i) => !i.enabled).length,
    visibleInBasicCount: items.filter((i) => i.enabled && i.tier === 'core').length,
    visibleInAdvancedCount: items.filter((i) => i.enabled).length
  };
  return {
    kind: 'ui-feature-catalog',
    revision,
    hash: 'hash-rev-' + revision,
    modePolicy,
    sections,
    items,
    summary
  };
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(publicRoot, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(publicRoot + path.sep)) { res.writeHead(404).end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) {
        if (!path.extname(name) && !name.startsWith('/api/')) {
          fs.readFile(path.join(publicRoot, 'index.html'), (e2, html) => {
            if (e2) { res.writeHead(404).end(); return; }
            res.setHeader('Content-Type', 'text/html');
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
    page.setDefaultTimeout(12000);
    const errors = [];
    const apiLog = [];
    page.on('pageerror', (e) => errors.push(e.message));

    const brandId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    const postId = 'reddit:t3_vtp_quick1';
    let catalog = buildDefaultCatalog(1);
    let history = [
      { revision: 1, state: 'Published', createdUtc: '2026-11-28T03:00:00Z', actor: 'admin-1', hash: 'hash-rev-1', restoredFrom: null }
    ];
    let failNextCatalogPut = false;

    const sampleAnswer = {
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      status: 'complete',
      overview: 'Khách hàng Viettel Post phản ánh tình trạng giao hàng trễ 5 ngày và tổng đài CSKH khó liên hệ.',
      replayed: false,
      coverage: { selectedPosts: 1, sampledComments: 29, availableComments: 38, catalogPosts: 1, availablePosts: 1, retrieval: { mode: 'hybrid-corpus-index-rrf', localDocuments: 29, localAvailable: 38 } },
      usage: { calls: 2, inputTokens: 850, outputTokens: 220, incomplete: false, embeddingRequests: 1 },
      dataGaps: ['Cần đối chiếu thêm dữ liệu theo từng bưu cục khu vực.'],
      findings: [
        {
          title: 'Tổng đài CSKH quá tải khi khách tra cứu đơn trễ hạn',
          observation: 'Nhiều bình luận nêu rõ đơn bị kẹt 5 ngày chưa giao và gọi tổng đài 4 lần đều báo bận.',
          inference: 'Thiếu cơ chế thông báo chủ động khi bưu kiện chậm tiến độ khiến lượng cuộc gọi dồn lên CSKH.',
          hypothesis: 'Gửi thông báo tự động qua Zalo/SMS khi đơn trễ > 24h kèm nút yêu cầu ưu tiên xử lý.',
          validationStep: 'Đo tỷ lệ cuộc gọi gọi lại tổng đài và thời gian giải quyết đơn trễ sau 14 ngày.',
          conversations: 1,
          evidence: [{ contentId: 'reddit:t1_vtp_cskh', postId, source: 'reddit', publishedUtc: '2026-11-28T03:00:00Z', quote: 'Đơn của mình kẹt 5 ngày chưa giao, gọi tổng đài CSKH khiếu nại 4 cuộc đều báo bận.' }],
          counterEvidence: [],
          playbook: {
            impactArea: 'CustomerSupport',
            suggestedPriority: 'High',
            suggestedOwnerRole: 'Chăm sóc khách hàng (CSKH)',
            rootCauseHypothesis: 'Chưa có cảnh báo sớm đơn trễ tại bưu cục phát.',
            actions: [
              { title: 'Kích hoạt cảnh báo đơn kẹt > 48h cho tổ CSKH gọi chủ động', detail: 'Lọc danh sách đơn quá SLA mỗi sáng.', ownerRole: 'CSKH', successMetric: 'Giảm 30% khiếu nại lặp lại trong 14 ngày' }
            ]
          }
        }
      ]
    };

    const latestInsightPayload = {
      postId,
      postTitle: 'Trải nghiệm gửi hàng Viettel Post tuần này bị chậm và CSKH khó gọi',
      source: 'reddit',
      isSyntheticFixture: false,
      aiReady: true,
      target: { focus: 'Viettel Post', resolutionSource: 'matched-post-brand', brandId, brandName: 'Viettel Post' },
      localSpotlight: {
        sourceKind: 'local-pre-ai-0-token',
        label: 'Điểm nóng phản ánh từ phễu lọc cục bộ (xem ngay · 0 token)',
        observedComments: 38,
        keptComments: 29,
        skippedNoise: 9,
        localSentimentScored: 29,
        negativeCount: 14,
        mixedCount: 5,
        positiveCount: 4,
        neutralCount: 6,
        suspectedAreas: [
          { impactArea: 'CustomerSupport', areaLabel: 'Chăm sóc khách hàng & Bảo hành', suggestedOwnerRole: 'Chăm sóc khách hàng (CSKH)', commentCount: 9 },
          { impactArea: 'Operations', areaLabel: 'Vận hành & Giao nhận dịch vụ', suggestedOwnerRole: 'Vận hành dịch vụ (Operations)', commentCount: 6 }
        ],
        topSignals: [
          { contentId: 'reddit:t1_vtp_cskh', author: 'buyer_dn', sentiment: 'Negative', confidence: 0.94, priority: 78, impactArea: 'CustomerSupport', areaLabel: 'Chăm sóc khách hàng & Bảo hành', quote: 'Đơn của mình kẹt 5 ngày chưa giao, gọi tổng đài CSKH khiếu nại 4 cuộc đều báo bận...', publishedUtc: '2026-11-28T03:00:00Z' }
        ]
      },
      latestAiAnswer: null
    };

    await page.route('**/api/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const p = decodeURIComponent(url.pathname);
      apiLog.push({ method: req.method(), path: p });
      let json = [];

      if (p === '/api/account/me') {
        json = { enabled: true, user: { id: 'admin-1', name: 'Admin QC', email: 'admin@brandtracker.test', role: 'Admin' }, entitlement: { plan: 'Business', used: 2, limit: 100, end: '2026-12-31T00:00:00Z' } };
      } else if (p === '/api/account/csrf') {
        json = { token: 'csrf-ft-test' };
      } else if (p === '/api/config/public') {
        json = {
          identity: { brandName: 'BrandTracker' },
          featureCatalog: {
            revision: catalog.revision,
            hash: catalog.hash,
            modePolicy: catalog.modePolicy,
            sections: catalog.sections,
            items: catalog.items,
            summary: catalog.summary
          }
        };
      } else if (p === '/api/feature-catalog') {
        json = { ...catalog };
      } else if (p === '/api/admin/feature-catalog') {
        if (req.method() === 'GET') {
          json = { ...catalog, history };
        } else if (req.method() === 'PUT') {
          if (failNextCatalogPut) {
            failNextCatalogPut = false;
            return route.fulfill({ status: 409, json: { title: 'Danh mục phân loại tính năng đã thay đổi ở phiên khác. Hãy tải lại trước khi lưu.' } });
          }
          const body = req.postDataJSON();
          assert.equal(body.expectedRevision, catalog.revision);
          const ovMap = {};
          for (const it of body.items || []) ovMap[it.key] = { tier: it.tier, enabled: it.enabled };
          catalog = buildDefaultCatalog(catalog.revision + 1, { modePolicy: body.modePolicy, itemsByKey: ovMap });
          history.unshift({ revision: catalog.revision, state: 'Published', createdUtc: new Date().toISOString(), actor: 'admin-1', hash: catalog.hash, restoredFrom: null });
          json = { revision: catalog.revision, state: 'Published', hash: catalog.hash, modePolicy: catalog.modePolicy, items: catalog.items, summary: catalog.summary };
        }
      } else if (p === '/api/admin/feature-catalog/reset') {
        const body = req.postDataJSON();
        assert.equal(body.expectedRevision, catalog.revision);
        catalog = buildDefaultCatalog(catalog.revision + 1);
        history.unshift({ revision: catalog.revision, state: 'Published', createdUtc: new Date().toISOString(), actor: 'admin-1', hash: catalog.hash, restoredFrom: null });
        json = { revision: catalog.revision, state: 'Published', hash: catalog.hash, modePolicy: catalog.modePolicy, items: catalog.items, summary: catalog.summary };
      } else if (p === '/api/admin/feature-catalog/rollback') {
        const body = req.postDataJSON();
        assert.equal(body.expectedRevision, catalog.revision);
        catalog = buildDefaultCatalog(catalog.revision + 1);
        history.unshift({ revision: catalog.revision, state: 'Published', createdUtc: new Date().toISOString(), actor: 'admin-1', hash: catalog.hash, restoredFrom: body.targetRevision });
        json = { revision: catalog.revision, state: 'Published', hash: catalog.hash, restoredFrom: body.targetRevision, modePolicy: catalog.modePolicy, items: catalog.items, summary: catalog.summary };
      } else if (p === '/api/admin/system-config') {
        json = { groups: [{ kind: 'graph', title: 'Đồ thị', description: 'Giới hạn đồ thị', applyMode: 'NextOperation', status: 'Available', revision: 1, hash: 'h1', fields: [{ key: 'maxPrimaryNodes', label: 'Số điểm tối đa', type: 'number', min: 10, max: 160, value: 80 }], history: [] }] };
      } else if (p === '/api/status') {
        json = { sources: [{ id: 'reddit', enabled: true }], intelligence: { configured: true } };
      } else if (p === '/api/search') {
        json = { items: [{ id: postId, postId, kind: 'Post', source: 'reddit', title: latestInsightPayload.postTitle, community: 'r/vietnam', commentCount: 38, contextAvailable: true }], total: 1 };
      } else if (p === '/api/crm/brands') {
        json = [{ id: brandId, name: 'Viettel Post', kind: 'Business', website: 'https://viettelpost.com.vn', description: 'Chuyển phát nhanh', revision: 1, openCases: 1 }];
      } else if (p === '/api/crm/cases') {
        json = { items: [], total: 0, offset: 0, limit: 25, summary: { openCases: 0, overdueActions: 0, resolvedCases: 0, totalBrands: 1 } };
      } else if (p === '/api/threads/' + postId + '/comments') {
        json = {
          post: { id: postId, source: 'reddit', title: latestInsightPayload.postTitle, body: 'Mình gửi đơn 5 ngày vẫn kẹt kho.', author: 'buyer_dn', community: 'r/vietnam', createdUtc: '2026-11-28T01:00:00Z', availability: 'Available' },
          metrics: { comments: 1, knownParticipants: 1, replies: 0, unresolvedParents: 0 },
          comments: [{ comment: { id: 'reddit:t1_vtp_cskh', body: 'Đơn của mình kẹt 5 ngày chưa giao, gọi tổng đài CSKH khiếu nại 4 cuộc đều báo bận.', author: 'buyer_dn', parentId: postId, parentState: 'RootPost' }, displayDepth: 0 }],
          offset: 0, totalComments: 1, nextOffset: null
        };
      } else if (p === '/api/threads/' + postId + '/latest-insight') {
        json = latestInsightPayload;
      } else if (p === '/api/threads/' + postId + '/quick-insight') {
        json = { postId, target: latestInsightPayload.target, answer: sampleAnswer };
      } else if (p === '/api/research/quick-insight') {
        const body = req.postDataJSON();
        assert.equal(body.brandId, brandId);
        json = { target: latestInsightPayload.target, answer: sampleAnswer };
      } else if (p.endsWith('/comment-quality')) {
        json = { observed: 38, concreteCandidates: 19, contextMissing: 2, repeatedComments: 0, items: [], nextOffset: null };
      } else if (p.endsWith('/intelligence')) {
        json = { status: 'NotAnalyzed', problems: [] };
      } else if (p.endsWith('/problem-graph')) {
        json = { nodes: [], edges: [] };
      } else if (p === '/api/research/communities') {
        json = { items: [] };
      } else if (p === '/api/billing/plans') {
        json = { plans: [], proposals: [], checkoutEnabled: false, freeSearchLimit: 10 };
      } else if (p === '/api/dashboard/overview') {
        json = { brandsCount: 1, openCases: 1, inProgressCases: 0, waitingCases: 0, resolvedCases30d: 0, totalCases: 1, totalActions: 0, doneActions: 0, overdueActions: 0, dueSoonActions: 0, totalEvidence: 0, storedPosts: 1, storedComments: 38, trackedTopics: 0, savedAnswers: 0, stages: [], priorities: [], daily: [], sources: [], brands: [], upcomingActions: [], recentActivities: [], recentThreads: [], alerts: [] };
      } else if (p === '/api/crm/calendar') {
        json = { events: [] };
      } else if (p === '/api/admin/overview') {
        json = { customers: 2, activeSubscriptions: 1, collectedVnd: 0, pendingOrders: 0, collectedThisMonthVnd: 0, paymentsToReview: 0, searchesThisMonth: 0, crawlBacklog: 0, checkoutEnabled: false, paymentConfigured: false, registrationEnabled: true };
      } else if (p === '/api/admin/users') {
        json = { items: [], total: 0 };
      } else if (p === '/api/admin/orders' || p === '/api/admin/payments') {
        json = { items: [], total: 0 };
      } else if (p === '/api/admin/analytics/studio') {
        json = { days: 30, storedPosts: 1, storedComments: 38, unavailable: 0, daily: [], sources: [], answerStates: [], cachedAnswers: 0, quality: {}, ai: { kinds: [], states: [] }, crawlStates: [], filters: [] };
      }

      await route.fulfill({ json });
    });

    const base = 'http://127.0.0.1:' + server.address().port;
    await page.goto(base + '/explore');
    await page.waitForFunction(() => window.BrandTrackerFeatures?.isLoaded?.() === true);

    // --- 1. Basic Mode: Navigation & Primary 5 links ---
    assert.equal(await page.locator('#workspace-primary-nav a').count(), 5, 'Primary 5 nav links must always stay intact');
    assert.equal(await page.locator('#kt_header a[href="/launcher"]').isVisible(), false, 'Launcher hidden in basic');
    assert.equal(await page.locator('#workspace-context-nav [data-route="graph"]').count(), 0, 'Graph tab hidden in basic');
    assert.equal(await page.locator('#research-quick-insight').isVisible(), true, '1-Click Brand Quick Insight visible in basic');
    assert.equal(await page.locator('#discovery-form').isVisible(), false, 'Advanced scope form hidden in basic');
    assert.equal(await page.locator('#bt-explore-history-slot').isVisible(), false, 'Technical history hidden in basic');

    // Run 1-Click Brand Insight on /explore
    await page.locator('#bt-qi-brand-submit').click();
    await page.locator('#bt-qi-brand-result').getByText('Chăm sóc khách hàng & Bảo hành').waitFor();
    await page.locator('#bt-qi-brand-result').getByRole('button', { name: 'Chuyển vào CRM', exact: true }).waitFor();
    await page.screenshot({ path: path.join(out, 'explore-basic-quick-insight-light.png') });

    // --- 2. Basic Mode: Thread Detail (#thread) ---
    await page.evaluate((id) => openThread(id), postId);
    await page.locator('#thread-sentiment-pulse').waitFor({ state: 'visible' });
    await page.locator('#thread-quick-insight').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#thread .bt-cw-nav').isVisible(), false, 'Single-tab bar hidden in basic mode');
    assert.equal(await page.locator('#thread-advanced-actions').isVisible(), false, 'Graph/Export hidden in basic mode');
    assert.equal(await page.locator('#comment-quality').isVisible(), false, 'Rule matrix hidden in basic mode');
    assert.match(await page.locator('#thread-sentiment-pulse').innerText(), /Điểm nóng phản ánh từ phễu lọc cục bộ \(0 token\)/);
    assert.match(await page.locator('#thread-sentiment-pulse').innerText(), /Chăm sóc khách hàng & Bảo hành/);
    assert.match(await page.locator('#thread-sentiment-pulse').innerText(), /Vận hành & Giao nhận dịch vụ/);

    // Click 1-Click "Phân tích AI ngay"
    await page.locator('#bt-thread-quick-ai-btn').click();
    await page.locator('#thread-quick-insight').getByText('Tổng đài CSKH quá tải khi khách tra cứu đơn trễ hạn').waitFor();
    await page.locator('#thread-quick-insight').getByRole('button', { name: 'Chuyển vào CRM', exact: true }).waitFor();
    await page.screenshot({ path: path.join(out, 'thread-basic-quick-insight-light.png') });

    // Dark mode + Mobile 390px overflow check on Thread
    await page.locator('#theme-toggle').click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'No mobile horizontal overflow on #thread');
    await page.screenshot({ path: path.join(out, 'thread-basic-mobile-dark.png') });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator('#theme-toggle').click();

    // --- 3. Switch to Advanced Mode ---
    await page.locator('#kt_header [data-bt-mode="advanced"]').click();
    await page.waitForFunction(() => document.documentElement.dataset.metronicMode === 'advanced');
    assert.equal(await page.locator('#thread .bt-cw-nav').isVisible(), true, '4 tabs visible in advanced mode');
    assert.equal(await page.locator('#thread .bt-cw-tab:visible').count(), 4);
    assert.equal(await page.locator('#thread-advanced-actions').isVisible(), true, 'Graph/Export visible in advanced mode');
    assert.equal(await page.locator('#comment-quality').isVisible(), true, 'Rule matrix visible in advanced mode');
    assert.equal(await page.locator('#kt_header a[href="/launcher"]').isVisible(), true, 'Launcher visible in advanced mode');

    await page.evaluate(() => showPage('explore'));
    assert.equal(await page.locator('#discovery-form').isVisible(), true, 'Advanced form visible in advanced mode');
    assert.equal(await page.locator('#bt-explore-history-slot').isVisible(), true, 'History visible in advanced mode');
    assert.equal(await page.locator('#workspace-context-nav [data-route="graph"]').count(), 1, 'Graph tab visible in advanced mode');

    // --- 4. Admin Portal: Feature Tiering & Visibility (/admin/system-config) ---
    await page.evaluate(() => {
      window.__btAdminConfigKind = 'ui-feature-catalog';
      showPage('admin/system-config');
    });
    const fcPanel = page.locator('#bt-admin-feature-catalog');
    await fcPanel.waitFor({ state: 'visible' });
    assert.match(await fcPanel.innerText(), /Quản trị Phân tầng Cơ bản \/ Nâng cao/);
    assert.equal(await fcPanel.locator('tr[data-feature-key]').count(), 23, 'All 23 features rendered across 4 sections');
    assert.equal(await fcPanel.locator('tr[data-feature-key="nav.dashboard"] input.kt-switch').isDisabled(), true, 'coreLocked item switch disabled');
    assert.equal(await fcPanel.locator('tr[data-feature-key="nav.dashboard"] select').isDisabled(), true, 'coreLocked item tier select disabled');

    // Test 409 Conflict draft preservation
    failNextCatalogPut = true;
    await fcPanel.locator('tr[data-feature-key="nav.evidenceGraph"] select').selectOption('core');
    await fcPanel.locator('tr[data-feature-key="nav.launcher"] input.kt-switch').uncheck();
    await fcPanel.locator('input[id$="-allow-switch"]').uncheck();
    await fcPanel.getByRole('button', { name: 'Lưu & Xuất bản', exact: true }).first().click();
    await fcPanel.getByRole('alert').waitFor();
    assert.equal(await fcPanel.locator('tr[data-feature-key="nav.evidenceGraph"] select').inputValue(), 'core', 'Draft preserved after 409 conflict');

    // Now publish cleanly
    await fcPanel.getByRole('button', { name: 'Lưu & Xuất bản', exact: true }).first().click();
    await fcPanel.getByRole('status').getByText(/Đã xuất bản Danh mục Tính năng phiên bản #2/).waitFor();
    await page.screenshot({ path: path.join(out, 'admin-feature-catalog-desktop-light.png') });

    // Verify Admin publish immediately applied to Web Product (allowUserModeSwitch === false hides header switch & promotes graph to core!)
    await page.evaluate(() => showPage('explore'));
    await page.waitForFunction(() => document.querySelector('#kt_header .bt-header-mode-switch')?.hidden === true);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.metronicMode), 'basic', 'Mode locked to defaultMode basic');
    assert.equal(await page.locator('#workspace-context-nav [data-route="graph"]').count(), 1, 'Promoted nav.evidenceGraph now visible in basic mode!');

    // Go back to Admin -> Test Rollback & Reset
    await page.evaluate(() => {
      window.__btAdminConfigKind = 'ui-feature-catalog';
      showPage('admin/system-config');
    });
    await fcPanel.waitFor({ state: 'visible' });
    await fcPanel.getByRole('tab', { name: /Lịch sử xuất bản/ }).click();
    await fcPanel.getByRole('button', { name: 'Hoàn tác', exact: true }).first().click();
    await fcPanel.locator('dialog[open]').getByRole('button', { name: 'Xác nhận hoàn tác', exact: true }).click();
    await fcPanel.getByRole('status').getByText(/Đã hoàn tác về cấu hình phiên bản #1/).waitFor();

    await fcPanel.getByRole('button', { name: 'Khôi phục mặc định', exact: true }).first().click();
    await fcPanel.locator('dialog[open]').getByRole('button', { name: 'Xác nhận khôi phục mặc định', exact: true }).click();
    await fcPanel.getByRole('status').getByText(/Đã khôi phục mặc định 23 tính năng/).waitFor();

    // Mobile & Dark overflow check on Admin Feature Catalog
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'No mobile overflow on Admin Feature Catalog');
    await page.screenshot({ path: path.join(out, 'admin-feature-catalog-mobile-dark.png') });

    assert.deepEqual(errors, [], 'Zero pageerror across full flow');
    console.log('PASS feature-tiering & 1-click quick insight UI: basic/advanced gating, modePolicy lock, thread 0-token pulse + 1-click AI, explore 1-click brand AI, Admin 23-item CRUD/409/rollback/reset, dark & mobile.');
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
