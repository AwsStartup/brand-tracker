const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const analytics = require('./fixtures/admin-analytics.cjs');

const publicRoot = path.resolve(__dirname, '../public');
const out = path.resolve(__dirname, '../../artifacts/ui-check/bedrock-pipeline-oauth');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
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
            if (e2) {
              res.writeHead(404).end();
              return;
            }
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
    const base = 'http://127.0.0.1:' + server.address().port;
    fs.mkdirSync(out, { recursive: true });
    const errors = [];
    const writes = [];

    let oauthProvidersPublic = {
      enabled: true,
      registrationEnabled: true,
      google: { enabled: true, label: 'Google' },
      github: { enabled: true, label: 'GitHub' },
    };
    let externalLogins = [
      {
        provider: 'google',
        email: 'minh.anh@brand.vn',
        displayName: 'Nguyễn Minh Anh',
        avatarUrl: null,
        createdUtc: '2026-11-28T04:00:00Z',
        lastLoginUtc: '2026-11-28T04:10:00Z',
      },
    ];
    let oauthGatewayState = {
      publicBaseUrl: '',
      googleEnabled: false,
      googleReady: false,
      googleClientId: '',
      hasGoogleClientSecret: false,
      googleSecretHint: null,
      googleCallbackUrl: base + '/api/account/oauth/google/callback',
      gitHubEnabled: false,
      gitHubReady: false,
      gitHubClientId: '',
      hasGitHubClientSecret: false,
      gitHubSecretHint: null,
      gitHubCallbackUrl: base + '/api/account/oauth/github/callback',
      revision: 1,
    };

    const bedrockCatalog = {
      defaultRegion: 'ap-southeast-1',
      regions: [
        { id: 'ap-southeast-1', label: 'Asia Pacific (Singapore) — Khuyến nghị cho Việt Nam' },
        { id: 'us-east-1', label: 'US East (N. Virginia)' },
      ],
      authModes: [
        {
          id: 'iam',
          label: 'IAM Role tự động (ECS Task Role / Instance Profile)',
          secretFormat: 'Để trống hoặc đặt chế độ IAM Role',
        },
        {
          id: 'sigv4-keys',
          label: 'AWS Access Key tường minh (SigV4)',
          secretFormat: 'AKIA...:SecretAccessKey',
        },
        {
          id: 'bearer',
          label: 'Amazon Bedrock API Key (Bearer Token)',
          secretFormat: 'Chuỗi Bedrock API Key',
        },
      ],
      extractionModels: [
        {
          id: 'global.anthropic.claude-sonnet-4-6',
          family: 'Anthropic Claude',
          label: 'Claude Sonnet 4.6 (Global Cross-Region Profile)',
          supportsCaching: true,
          structuredMode: 'tool-strict',
        },
        {
          id: 'apac.amazon.nova-pro-v1:0',
          family: 'Amazon Nova',
          label: 'Amazon Nova Pro (APAC Profile)',
          supportsCaching: true,
          structuredMode: 'tool-any',
        },
      ],
      embeddingModels: [
        {
          id: 'cohere.embed-multilingual-v3',
          label: 'Cohere Embed Multilingual v3 (1024 chiều)',
          dimensions: [1024],
        },
        {
          id: 'global.cohere.embed-v4:0',
          label: 'Cohere Embed v4 (Global — 256 / 512 / 1024 / 1536 chiều)',
          dimensions: [1536, 1024, 512, 256],
        },
      ],
    };

    const sysConfigModel = {
      groups: [
        {
          kind: 'providers',
          title: 'Kết nối & xử lý AI (OpenAI / Gemini / AWS Bedrock)',
          description: 'Hỗ trợ Amazon Bedrock Converse, Guardrails & Prompt Caching.',
          applyMode: 'NextOperation',
          status: 'Available',
          revision: 3,
          hash: 'hash-ai-3',
          fields: [
            { key: 'enabled', label: 'Bật phân tích bằng AI', type: 'boolean', value: true },
            {
              key: 'extractionProvider',
              label: 'Nhà cung cấp phân tích',
              type: 'select',
              value: 'OpenAI',
              options: [
                { value: 'OpenAI', label: 'OpenAI' },
                { value: 'Gemini', label: 'Google Gemini' },
                { value: 'Bedrock', label: 'Amazon Bedrock (Converse & Titan/Cohere)' },
              ],
            },
            { key: 'extractionModel', label: 'Mô hình / Inference Profile phân tích', type: 'text', value: 'gpt-4o-mini' },
            { key: 'extractionRegion', label: 'AWS Region phân tích (Bedrock)', type: 'text', value: '' },
            { key: 'extractionApiKey', label: 'Khóa API / AWS Credentials phân tích', type: 'secret', value: true },
            {
              key: 'embeddingProvider',
              label: 'Nhà cung cấp vector',
              type: 'select',
              value: 'OpenAI',
              options: [
                { value: 'OpenAI', label: 'OpenAI' },
                { value: 'Gemini', label: 'Google Gemini' },
                { value: 'Bedrock', label: 'Amazon Bedrock (Converse & Titan/Cohere)' },
              ],
            },
            { key: 'embeddingModel', label: 'Mô hình vector', type: 'text', value: '' },
            { key: 'embeddingRegion', label: 'AWS Region vector (Bedrock)', type: 'text', value: '' },
            { key: 'embeddingApiKey', label: 'Khóa API / AWS Credentials vector', type: 'secret', value: false },
            {
              key: 'embeddingDimensions',
              label: 'Số chiều vector (Embedding Dimensions)',
              type: 'select',
              value: 0,
              options: [
                { value: 0, label: 'Mặc định của mô hình' },
                { value: 3072, label: '3072 chiều (OpenAI 3-Large / Gemini Embedding 001 tối đa)' },
                { value: 1536, label: '1536 chiều (OpenAI 3-Small chuẩn / Gemini rút gọn)' },
                { value: 1024, label: '1024 chiều (Bedrock Titan v2 / Cohere v3 / OpenAI)' },
                { value: 768, label: '768 chiều (Google Gemini chuẩn / OpenAI rút gọn)' },
                { value: 512, label: '512 chiều (Titan v2 / OpenAI / Gemini cân bằng)' },
                { value: 256, label: '256 chiều (Tiết kiệm bộ nhớ tối đa)' },
              ],
            },
            {
              key: 'bedrockStructuredMode',
              label: 'Chế độ ép JSON trên Bedrock Converse',
              type: 'select',
              value: 'auto',
              options: [
                { value: 'auto', label: 'Tự động' },
                { value: 'tool-strict', label: 'Tool Strict (Claude)' },
                { value: 'tool-any', label: 'Tool Any (Nova)' },
                { value: 'json-schema', label: 'JSON Schema' },
              ],
            },
            { key: 'bedrockPromptCaching', label: 'Bật Bedrock Prompt Caching', type: 'boolean', value: false },
            { key: 'bedrockGuardrailId', label: 'Amazon Bedrock Guardrail ID / ARN', type: 'text', value: '' },
            { key: 'bedrockGuardrailVersion', label: 'Phiên bản Bedrock Guardrail', type: 'text', value: '' },
            { key: 'maxContextChars', label: 'Ký tự ngữ cảnh tối đa', type: 'number', value: 12000, min: 2000, max: 24000 },
            { key: 'maxOutputTokens', label: 'Token trả lời tối đa', type: 'number', value: 2000, min: 500, max: 8000 },
            { key: 'timeoutSeconds', label: 'Thời gian chờ AI (giây)', type: 'number', value: 45, min: 5, max: 180 },
            { key: 'jevEnabled', label: 'Dùng bộ phân loại TypeSafe', type: 'boolean', value: false },
            { key: 'jevModel', label: 'Mô hình TypeSafe', type: 'text', value: '' },
            { key: 'jevMinConfidence', label: 'Ngưỡng tin cậy TypeSafe', type: 'number', value: 0.7, min: 0, max: 1 },
            { key: 'jevApiKey', label: 'Khóa API TypeSafe', type: 'secret', value: false },
          ],
          history: [{ revision: 3, state: 'Published', hash: 'hash-ai-3', createdUtc: '2026-11-28T03:00:00Z' }],
        },
      ],
    };

    const pipelineConfigModel = {
      group: {
        kind: 'pipeline',
        title: 'Phễu lọc đa tầng Pre-AI & Xử lý Insight',
        description: 'Điều chỉnh đầy đủ 5 tầng lọc trước khi gọi AI.',
        applyMode: 'NextOperation',
        status: 'Available',
        revision: 2,
        hash: 'hash-pipe-2',
        fields: [
          { key: 'filterPlaceholders', label: 'Tầng 1 · Lọc bình luận chấm hóng / xin giá', type: 'boolean', value: true },
          { key: 'filterGiveawaySpam', label: 'Tầng 1 · Lọc bình luận minigame / câu tương tác', type: 'boolean', value: true },
          { key: 'filterAffiliatePromo', label: 'Tầng 1 · Lọc link tiếp thị liên kết', type: 'boolean', value: true },
          { key: 'minMeaningfulChars', label: 'Tầng 1 · Số ký tự chữ/số tối thiểu', type: 'number', value: 6, min: 1, max: 80 },
          { key: 'enforceApprovedBrandProfile', label: 'Tầng 2 · Lọc sai đối tượng theo Hồ sơ Thương hiệu', type: 'boolean', value: true },
          { key: 'retainAmbiguousBrandMentions', label: 'Tầng 2 · Giữ bình luận trùng tên mơ hồ', type: 'boolean', value: true },
          { key: 'semanticDedupeEnabled', label: 'Tầng 3 · Gom nhóm bình luận gần trùng ngữ nghĩa (E5)', type: 'boolean', value: true },
          { key: 'semanticDedupeCosineThreshold', label: 'Tầng 3 · Ngưỡng tương đồng Cosine gom trùng', type: 'number', value: 0.93, min: 0, max: 1, step: 0.01 },
          { key: 'localSentimentEnabled', label: 'Tầng 4 · Bật mô hình cảm xúc ONNX INT8 cục bộ', type: 'boolean', value: true },
          { key: 'polarityDeadzoneMargin', label: 'Tầng 4 · Biên độ vùng đệm trung tính', type: 'number', value: 0.12, min: 0, max: 1, step: 0.01 },
          { key: 'minPolarizedConfidence', label: 'Tầng 4 · Ngưỡng tự tin tối thiểu chốt cực tính', type: 'number', value: 0.55, min: 0, max: 1, step: 0.01 },
          { key: 'clauseMixedSplittingEnabled', label: 'Tầng 4 · Tách mệnh đề đối lập', type: 'boolean', value: true },
          { key: 'negativePriorityBoost', label: 'Tầng 4 · Điểm cộng ưu tiên Tiêu cực', type: 'number', value: 12, min: 0, max: 25 },
          { key: 'clauseMixedPriorityBoost', label: 'Tầng 4 · Điểm cộng ưu tiên Khen chê đan xen', type: 'number', value: 16, min: 0, max: 30 },
          { key: 'skipPurePraiseInExtraction', label: 'Tầng 4 · Tiết kiệm chi phí AI: Bỏ qua câu thuần khen', type: 'boolean', value: true },
          { key: 'praiseSkipMinConfidence', label: 'Tầng 4 · Ngưỡng tự tin tối thiểu bỏ qua thuần khen', type: 'number', value: 0.8, min: 0, max: 1, step: 0.01 },
          { key: 'maxCandidatePosts', label: 'Tầng 5 · Số bài thảo luận tối đa', type: 'number', value: 5, min: 1, max: 8 },
          { key: 'maxSampledComments', label: 'Tầng 5 · Ngân sách bình luận mẫu đưa vào AI', type: 'number', value: 45, min: 10, max: 120 },
          { key: 'verifyCitationsStrict', label: 'Tầng 5 · Kiểm chứng chéo trích dẫn nguyên văn', type: 'boolean', value: true },
          { key: 'generatePlaybooks', label: 'Tầng 5 · Tự động sinh Playbook giải pháp', type: 'boolean', value: true },
          { key: 'maxPlaybookActionsPerFinding', label: 'Tầng 5 · Số hành động gợi ý tối đa', type: 'number', value: 3, min: 1, max: 5 },
        ],
        history: [{ revision: 2, state: 'Published', hash: 'hash-pipe-2', createdUtc: '2026-11-28T03:15:00Z' }],
      },
      policy: {},
      runtime: {
        localSentiment: { ready: true, configured: true, state: 'Ready', model: 'xlmr-vi-sentiment-int8.onnx' },
        localSemantic: { ready: true, configured: true, state: 'Ready', model: 'intfloat/multilingual-e5-small' },
      },
    };

    // =========================================================================
    // PART 1: Web Product OAuth (/sign-in, /sign-up, ?oauthError, /account)
    // =========================================================================
    const guestPage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    guestPage.on('pageerror', (e) => errors.push('guest: ' + e.message));
    await guestPage.route('**/api/**', async (route) => {
      const p = new URL(route.request().url()).pathname;
      if (p === '/api/config/public') return route.fulfill({ json: { oauth: oauthProvidersPublic } });
      if (p === '/api/account/oauth/providers') return route.fulfill({ json: oauthProvidersPublic });
      if (p === '/api/account/me') return route.fulfill({ json: { enabled: true, user: null } });
      if (p === '/api/billing/plans') return route.fulfill({ json: { plans: [], proposals: [], freeSearchLimit: 5, checkoutEnabled: false } });
      return route.fulfill({ json: [] });
    });

    // 1A. Visit /sign-in?oauthError=already_linked_elsewhere
    await guestPage.goto(base + '/sign-in?oauthError=already_linked_elsewhere');
    await guestPage.locator('#bt-signin-oauth-providers a[data-oauth-provider="google"]').waitFor({ state: 'visible' });
    const errBanner = guestPage.locator('#bt-auth-oauth-banner [role="alert"]');
    await errBanner.waitFor({ state: 'visible' });
    assert.match(await errBanner.innerText(), /đã được liên kết với một người dùng khác/);
    assert.equal(new URL(guestPage.url()).searchParams.has('oauthError'), false, 'oauthError must be stripped from URL');

    const googleHref = await guestPage.locator('#bt-signin-oauth-providers a[data-oauth-provider="google"]').getAttribute('href');
    const githubHref = await guestPage.locator('#bt-signin-oauth-providers a[data-oauth-provider="github"]').getAttribute('href');
    assert.equal(googleHref, '/api/account/oauth/google/start?returnUrl=%2Fdashboard');
    assert.equal(githubHref, '/api/account/oauth/github/start?returnUrl=%2Fdashboard');

    // Verify brand logo SVGs loaded properly (naturalWidth > 0)
    const imgsLoaded = await guestPage.locator('#bt-signin-oauth-providers img').evaluateAll((imgs) =>
      imgs.length === 2 && imgs.every((img) => img.complete && img.naturalWidth > 0),
    );
    assert.equal(imgsLoaded, true, 'Google & GitHub SVGs must load cleanly');
    await guestPage.screenshot({ path: path.join(out, '01-web-signin-oauth-light.png') });

    // Switch to Sign-Up pane & confirm buttons are present
    await guestPage.locator('[data-auth-switch="signup"]').click();
    await guestPage.locator('#bt-signup-oauth-providers a[data-oauth-provider="github"]').waitFor({ state: 'visible' });
    await guestPage.screenshot({ path: path.join(out, '02-web-signup-oauth-light.png') });
    await guestPage.close();

    // 1B. Signed-in /account?oauthLinked=google -> success banner, linked list, unlink DELETE with CSRF
    const memberPage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    memberPage.on('pageerror', (e) => errors.push('member: ' + e.message));
    await memberPage.route('**/api/**', async (route) => {
      const req = route.request();
      const p = new URL(req.url()).pathname;
      if (req.method() !== 'GET') {
        writes.push({ path: p, method: req.method(), csrf: req.headers()['x-csrf-token'], body: req.postData() ? req.postDataJSON() : null });
      }
      if (p === '/api/config/public') return route.fulfill({ json: { oauth: oauthProvidersPublic } });
      if (p === '/api/account/oauth/providers') return route.fulfill({ json: oauthProvidersPublic });
      if (p === '/api/account/me') {
        return route.fulfill({
          json: {
            enabled: true,
            user: { id: 'member-1', name: 'Nguyễn Minh Anh', email: 'minh.anh@brand.vn', role: 'Member' },
            entitlement: { plan: 'Free', used: 1, limit: 5, end: '2026-12-31T00:00:00Z' },
            activeWorkspace: { id: 'ws-m1', name: 'Brand Workspace', role: 'Owner', isOwner: true, permissions: [] },
            workspaces: [],
          },
        });
      }
      if (p === '/api/account/csrf') return route.fulfill({ json: { token: 'csrf-member-oauth' } });
      if (p === '/api/billing/subscription') {
        return route.fulfill({
          json: { current: { plan: 'Free', used: 1, limit: 5, end: '2026-12-31T00:00:00Z' }, remaining: 4, upcomingCount: 0, upcoming: [] },
        });
      }
      if (p === '/api/billing/plans') return route.fulfill({ json: { plans: [], proposals: [], freeSearchLimit: 5, checkoutEnabled: false } });
      if (p === '/api/billing/orders') return route.fulfill({ json: [] });
      if (p === '/api/status') return route.fulfill({ json: { sources: [] } });
      if (p === '/api/search') return route.fulfill({ json: { items: [], total: 0 } });
      if (p === '/api/research/communities') return route.fulfill({ json: { items: [] } });
      if (p === '/api/account/external-logins') return route.fulfill({ json: { items: externalLogins } });
      if (p === '/api/account/external-logins/google' && req.method() === 'DELETE') {
        externalLogins = externalLogins.filter((x) => x.provider !== 'google');
        return route.fulfill({ status: 204, body: '' });
      }
      return route.fulfill({ json: [] });
    });

    await memberPage.goto(base + '/account?oauthLinked=google');
    const linkedBanner = memberPage.locator('#bt-signed-oauth-banner [role="status"]');
    await linkedBanner.waitFor({ state: 'visible' });
    assert.match(await linkedBanner.innerText(), /Đã liên kết tài khoản Google thành công/);
    assert.equal(new URL(memberPage.url()).searchParams.has('oauthLinked'), false, 'oauthLinked must be stripped from URL');

    const connCard = memberPage.locator('#bt-connected-accounts-card');
    await connCard.getByText('minh.anh@brand.vn').waitFor({ state: 'visible' });
    await connCard.locator('button[data-oauth-link="github"]').waitFor({ state: 'visible' });
    await memberPage.screenshot({ path: path.join(out, '03-web-account-connected-oauth.png') });

    await connCard.locator('button[data-oauth-unlink="google"]').click();
    await connCard.getByText('Đã gỡ liên kết tài khoản Google.').waitFor({ state: 'visible' });
    const unlinkWrite = writes.find((w) => w.path === '/api/account/external-logins/google' && w.method === 'DELETE');
    assert.ok(unlinkWrite, 'DELETE /api/account/external-logins/google must be called');
    assert.equal(unlinkWrite.csrf, 'csrf-member-oauth', 'DELETE must send X-CSRF-Token');
    await memberPage.close();

    // =========================================================================
    // PART 2: Admin Portal (/admin/system-config) — Bedrock, 5-Layer Pipeline & OAuth Gateways
    // =========================================================================
    const adminPage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    adminPage.on('pageerror', (e) => errors.push('admin: ' + e.message));

    await adminPage.route('**/api/**', async (route) => {
      const req = route.request();
      const p = new URL(req.url()).pathname;
      if (req.method() !== 'GET') {
        writes.push({ path: p, method: req.method(), body: req.postData() ? req.postDataJSON() : null });
      }
      if (p === '/api/config/public') return route.fulfill({ json: { oauth: oauthProvidersPublic } });
      if (p === '/api/account/me') {
        return route.fulfill({
          json: {
            enabled: true,
            user: { id: 'admin-1', name: 'Quản trị viên', email: 'admin@brandtracker.vn', role: 'Admin' },
            entitlement: { plan: 'Admin', used: 0, limit: 999, end: '2026-12-31T00:00:00Z' },
            activeWorkspace: { id: 'ws-a1', name: 'HQ', role: 'Owner', isOwner: true, permissions: [] },
            workspaces: [],
          },
        });
      }
      if (p === '/api/account/csrf') return route.fulfill({ json: { token: 'csrf-admin' } });
      if (p === '/api/status') return route.fulfill({ json: { sources: [] } });
      if (p === '/api/search') return route.fulfill({ json: { items: [], total: 0 } });
      if (p === '/api/research/communities') return route.fulfill({ json: { items: [] } });
      if (p === '/api/billing/plans') return route.fulfill({ json: { plans: [], proposals: [], freeSearchLimit: 5, checkoutEnabled: false } });
      if (p === '/api/admin/overview') {
        return route.fulfill({
          json: {
            customers: 12,
            activeSubscriptions: 4,
            collectedVnd: 12000000,
            pendingOrders: 0,
            collectedThisMonthVnd: 3000000,
            paymentsToReview: 0,
            searchesThisMonth: 120,
            crawlBacklog: 0,
            sepayConfigured: true,
            vnpayConfigured: false,
            checkoutEnabled: true,
            registrationEnabled: true,
          },
        });
      }
      if (p === '/api/admin/analytics/studio') return route.fulfill({ json: analytics() });
      if (p === '/api/admin/system-config') return route.fulfill({ json: sysConfigModel });
      if (p === '/api/admin/site-settings') return route.fulfill({ json: { groups: [] } });
      if (p === '/api/admin/bedrock/catalog') return route.fulfill({ json: bedrockCatalog });
      if (p === '/api/admin/pipeline-config') return route.fulfill({ json: pipelineConfigModel });
      if (p === '/api/admin/oauth-gateways') {
        if (req.method() === 'PUT') {
          const b = req.postDataJSON();
          oauthGatewayState = {
            ...oauthGatewayState,
            publicBaseUrl: b.publicBaseUrl || '',
            googleEnabled: Boolean(b.googleEnabled),
            googleReady: Boolean(b.googleEnabled && b.googleClientId && (b.googleClientSecret || oauthGatewayState.hasGoogleClientSecret)),
            googleClientId: b.googleClientId || '',
            hasGoogleClientSecret: b.clearGoogleClientSecret ? false : Boolean(b.googleClientSecret || oauthGatewayState.hasGoogleClientSecret),
            googleSecretHint: b.googleClientSecret ? 'GOCS••••5678' : oauthGatewayState.googleSecretHint,
            gitHubEnabled: Boolean(b.gitHubEnabled),
            gitHubReady: Boolean(b.gitHubEnabled && b.gitHubClientId && (b.gitHubClientSecret || oauthGatewayState.hasGitHubClientSecret)),
            gitHubClientId: b.gitHubClientId || '',
            hasGitHubClientSecret: b.clearGitHubClientSecret ? false : Boolean(b.gitHubClientSecret || oauthGatewayState.hasGitHubClientSecret),
            gitHubSecretHint: b.gitHubClientSecret ? 'ghs_••••9999' : oauthGatewayState.gitHubSecretHint,
            revision: oauthGatewayState.revision + 1,
          };
        }
        return route.fulfill({ json: oauthGatewayState });
      }
      if (p === '/api/admin/intelligence-config/probe' && req.method() === 'POST') {
        const body = req.postDataJSON();
        const extProv = body.values.extractionProvider;
        const embProv = body.values.embeddingProvider;
        const dims = Number(body.values.embeddingDimensions) || 1024;
        return route.fulfill({
          json: {
            extraction: {
              ok: true,
              provider: extProv,
              model: body.values.extractionModel,
              region: extProv === 'Bedrock' ? (body.values.extractionRegion || 'ap-southeast-1') : null,
              authMode: extProv === 'Bedrock' ? 'iam-or-ambient' : extProv === 'Gemini' ? 'gemini-api-key' : 'openai-api-key',
              latencyMs: 520,
              selectedCount: 1,
            },
            embedding: {
              ok: true,
              provider: embProv,
              model: body.values.embeddingModel,
              region: embProv === 'Bedrock' ? (body.values.embeddingRegion || 'ap-southeast-1') : null,
              authMode: embProv === 'Bedrock' ? 'iam-or-ambient' : embProv === 'Gemini' ? 'gemini-api-key' : 'openai-api-key',
              dimensions: dims,
              latencyMs: 185,
            },
          },
        });
      }
      if (p === '/api/admin/pipeline-config/preview' && req.method() === 'POST') {
        const body = req.postDataJSON();
        return route.fulfill({
          json: {
            summary: {
              totalSamples: body.samples.length,
              passedLayer1Hygiene: 3,
              filteredNoise: body.samples.length - 3,
              scoredByLocalOnnx: 3,
              selectedForAi: 2,
              skippedPurePraise: 1,
            },
            items: [
              {
                id: 's1',
                preview: 'chấm hóng .',
                layer1Decision: 'SkipAnalysis',
                layer1Reasons: ['placeholder'],
                sentiment: 'Skipped',
                binaryPolarity: null,
                confidence: null,
                clauseMixed: false,
                needsReview: false,
                priority: 0,
                selectedForSynthesis: false,
                skippedPaidExtraction: false,
              },
              {
                id: 's3',
                preview: 'Đóng gói đẹp nhưng giao hàng trễ 5 ngày, gọi hotline không ai bắt máy.',
                layer1Decision: 'Keep',
                layer1Reasons: [],
                sentiment: 'Mixed',
                binaryPolarity: 'Negative',
                confidence: 0.91,
                clauseMixed: true,
                needsReview: false,
                priority: 86,
                selectedForSynthesis: true,
                skippedPaidExtraction: false,
              },
              {
                id: 's4',
                preview: 'Sản phẩm tuyệt vời, rất hài lòng, sẽ tiếp tục ủng hộ!',
                layer1Decision: 'Keep',
                layer1Reasons: [],
                sentiment: 'Positive',
                binaryPolarity: 'Positive',
                confidence: 0.96,
                clauseMixed: false,
                needsReview: false,
                priority: 22,
                selectedForSynthesis: false,
                skippedPaidExtraction: true,
              },
            ],
          },
        });
      }
      if (p === '/api/admin/pipeline-config/publish' && req.method() === 'POST') {
        pipelineConfigModel.group.revision++;
        return route.fulfill({ json: { revision: pipelineConfigModel.group.revision, state: 'Published' } });
      }
      return route.fulfill({ json: [] });
    });

    await adminPage.goto(base + '/admin/system-config');
    const cfg = adminPage.locator('#system-config');
    await cfg.locator('#bt-tab-providers').waitFor({ state: 'visible' });
    assert.equal(await cfg.locator('details').count(), 0, 'ConfigurationCenter must keep zero <details> elements');

    // 2A-1. OpenAI & Google Gemini Web Platform Multi-Model Catalog + Direct API Key + 1-Click Shared Key Copy
    await cfg.getByLabel('Nhà cung cấp phân tích', { exact: true }).selectOption('Gemini');
    await cfg.getByLabel('Mô hình / Inference Profile phân tích', { exact: true }).selectOption('gemini-2.5-pro');
    const extKeyInput = cfg.locator('input[type="password"]');
    assert.equal(await extKeyInput.isDisabled(), false, 'Unconfigured Gemini Web Platform API key input must be unlocked immediately');
    await extKeyInput.fill('AIzaSySyntheticGeminiKey12345');

    await cfg.getByRole('tab', { name: 'Vector', exact: true }).click();
    await cfg.getByLabel('Nhà cung cấp vector', { exact: true }).selectOption('Gemini');
    await cfg.getByLabel('Mô hình vector', { exact: true }).selectOption('gemini-embedding-001');
    await cfg.getByLabel('Số chiều vector (Embedding Dimensions)', { exact: true }).selectOption('768');
    await cfg.getByRole('button', { name: 'Dùng chung khóa vừa nhập ở tab Phân tích', exact: true }).click();
    await cfg.getByRole('button', { name: 'Kiểm tra kết nối trực tiếp', exact: true }).click();
    await cfg.getByText('Google AI Studio API Key').first().waitFor({ state: 'visible' });
    await cfg.getByText('768d').first().waitFor({ state: 'visible' });
    const geminiProbe = writes.findLast((w) => w.path === '/api/admin/intelligence-config/probe');
    assert.equal(geminiProbe.body.values.extractionProvider, 'Gemini');
    assert.equal(geminiProbe.body.values.extractionModel, 'gemini-2.5-pro');
    assert.equal(geminiProbe.body.values.extractionApiKey, 'AIzaSySyntheticGeminiKey12345');
    assert.equal(geminiProbe.body.values.embeddingProvider, 'Gemini');
    assert.equal(geminiProbe.body.values.embeddingModel, 'gemini-embedding-001');
    assert.equal(geminiProbe.body.values.embeddingApiKey, 'AIzaSySyntheticGeminiKey12345');
    assert.equal(geminiProbe.body.values.embeddingDimensions, 768);

    // Also verify OpenAI Web Platform model catalog selection (preserves stored key until 'Thay khóa' is chosen)
    await cfg.getByRole('tab', { name: 'Phân tích', exact: true }).click();
    await cfg.getByLabel('Nhà cung cấp phân tích', { exact: true }).selectOption('OpenAI');
    await cfg.getByLabel('Mô hình / Inference Profile phân tích', { exact: true }).selectOption('gpt-4.1');
    await cfg.getByLabel('Thay khóa', { exact: true }).check();
    await cfg.locator('input[type="password"]').fill('sk-proj-synthetic-openai-key-999');

    // 2A-2. Amazon Bedrock Single-Form Integrated Selection + Vector + Live Probe (zero duplicate catalog strip)
    await cfg.getByLabel('Nhà cung cấp phân tích', { exact: true }).selectOption('Bedrock');
    await cfg.getByLabel('Mô hình / Inference Profile phân tích', { exact: true }).selectOption('global.anthropic.claude-sonnet-4-6');
    await cfg.getByLabel('IAM Role / AWS Profile', { exact: true }).waitFor({ state: 'visible' });
    await cfg.getByRole('tab', { name: 'Vector', exact: true }).click();
    await cfg.getByLabel('Nhà cung cấp vector', { exact: true }).selectOption('Bedrock');
    await cfg.getByLabel('Mô hình vector', { exact: true }).selectOption('global.cohere.embed-v4:0');
    await cfg.getByLabel('Số chiều vector (Embedding Dimensions)', { exact: true }).selectOption('512');
    await cfg.getByRole('button', { name: 'Kiểm tra kết nối trực tiếp', exact: true }).click();
    await cfg.getByText('520 ms').waitFor({ state: 'visible' });
    await cfg.getByText('512d').first().waitFor({ state: 'visible' });
    const bedrockProbe = writes.findLast((w) => w.path === '/api/admin/intelligence-config/probe');
    assert.equal(bedrockProbe.body.values.extractionProvider, 'Bedrock');
    assert.equal(bedrockProbe.body.values.extractionApiKeyMode, 'iam');
    assert.equal(bedrockProbe.body.values.embeddingDimensions, 512, 'embeddingDimensions must be serialized as number');
    await adminPage.screenshot({ path: path.join(out, '04-admin-bedrock-probe-light.png') });

    // 2B. 5-Layer Pre-AI Pipeline Config + Live Simulator
    await cfg.locator('#bt-tab-pipeline').click();
    await cfg.getByText('xlmr-vi-sentiment-int8.onnx').waitFor({ state: 'visible' });
    await cfg.getByRole('tab', { name: 'Tầng 4 · ONNX & LLM', exact: true }).click();
    await cfg.getByLabel(/Điểm cộng ưu tiên Tiêu cực/).waitFor({ state: 'visible' });
    await cfg.getByRole('tab', { name: 'Mô phỏng 5 tầng', exact: true }).click();
    await cfg.getByRole('button', { name: 'Chạy mô phỏng 5 tầng trực tiếp', exact: true }).click();
    await cfg.getByText('Tách mệnh đề Mixed').waitFor({ state: 'visible' });
    await cfg.getByText('Bỏ qua LLM (Thuần khen)').waitFor({ state: 'visible' });
    await adminPage.screenshot({ path: path.join(out, '05-admin-pipeline-simulator-light.png') });

    await cfg.getByRole('tab', { name: 'Tầng 1 · Nhiễu MXH', exact: true }).click();
    await cfg.getByRole('button', { name: 'Lưu cấu hình', exact: true }).click();
    await cfg.getByText('Đã lưu cấu hình. Áp dụng cho tác vụ mới.').waitFor({ state: 'visible' });
    assert.ok(writes.some((w) => w.path === '/api/admin/pipeline-config/publish'), 'Pipeline publish endpoint must be called');

    // 2C. OAuth Gateways Config (Copy Callback URL + Save Google & GitHub)
    await cfg.locator('#bt-tab-oauth-gateways').click();
    await cfg.getByLabel('Google Authorized Redirect URI (Callback URL)').waitFor({ state: 'visible' });
    await cfg.getByLabel('Google Client ID').fill('123456-test.apps.googleusercontent.com');
    await cfg.getByLabel('Google Client Secret').fill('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');
    await cfg.locator('section[aria-label="Cấu hình Google OAuth 2.0"] input[type="checkbox"].kt-switch').check();
    await cfg.getByRole('button', { name: 'Lưu cấu hình OAuth', exact: true }).click();
    await cfg.getByText(/Đã lưu cấu hình OAuth\./).waitFor({ state: 'visible' });
    const oauthWrite = writes.find((w) => w.path === '/api/admin/oauth-gateways' && w.method === 'PUT');
    assert.ok(oauthWrite && oauthWrite.body.googleEnabled === true);
    await adminPage.screenshot({ path: path.join(out, '06-admin-oauth-gateways-light.png') });

    // Dark + Mobile 390 overflow check on Admin
    for (const [theme, width] of [
      ['dark', 1440],
      ['light', 390],
    ]) {
      await adminPage.setViewportSize({ width, height: 1000 });
      await adminPage.evaluate((t) => {
        document.documentElement.dataset.theme = t;
        document.documentElement.classList.toggle('dark', t === 'dark');
      }, theme);
      await adminPage.waitForTimeout(60);
      assert.equal(
        await adminPage.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        `No overflow on ${theme}/${width}`,
      );
    }
    await adminPage.screenshot({ path: path.join(out, '07-admin-oauth-mobile-390.png') });
    await adminPage.close();

    assert.deepEqual(errors, [], 'Zero runtime errors across Web OAuth and Admin Bedrock/Pipeline/OAuth');
    console.log('PASS bedrock-pipeline-oauth-ui: Web OAuth PKCE + Account Link/Unlink + Admin Bedrock Catalog/Probe + 5-Layer Pipeline Simulator + OAuth Gateways');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
