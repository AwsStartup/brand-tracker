#!/usr/bin/env node
/**
 * BrandTracker Astryx-Derived Browser UI QC Engine
 *
 * Selectively adapts Meta Astryx's real-Chromium Playwright QC gates:
 *   Gate 1 — CSS Utility & Token Reachability (from theme-var-reachability.js)
 *   Gate 2 — Frozen-Layout WCAG AA Contrast & Typography (from accessibility-audit.js)
 *   Gate 3 — Disabled Control Hover & Cursor Inertness (from disabled-hover-audit.js & disabled-cursor-audit.js)
 *   Gate 4 — Dark Surface Scrollbar Cohesion (from elevation-hierarchy.md)
 *   Gate 5 — Wide-Viewport Balance, Responsive Overflow & Hit Targets (from spatial-hierarchy.md & control-rhythm.md)
 *   Gate 6 — Modal, Dropdown & Focus Restoration (from modal-close-visibility.js)
 *   Gate 7 — Dual-Template Isolation, Asset & Data Integrity (from AGENTS.md & is-my-code-good.doc.mjs)
 *
 * Usage:
 *   node tools/qc/astryx-qc.cjs --surface admin --out artifacts/ui-check/astryx-qc/before
 *   node tools/qc/astryx-qc.cjs --surface admin --no-fail
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('../native-search/node_modules/playwright');
const analyticsFixture = require('../../frontend/tests/fixtures/admin-analytics.cjs');

const REPO_ROOT = path.resolve(__dirname, '../..');
const PUBLIC_ROOT = path.resolve(REPO_ROOT, 'frontend/public');
const ADMIN_SRC_ROOT = path.resolve(REPO_ROOT, 'frontend/admin');

const ADMIN_PAGES = [
  'overview',
  'customers',
  'plans',
  'orders',
  'payments',
  'audit',
  'operations',
  'system-config',
  'collection',
  'measurement',
  'ai-calls',
  'email',
  'widgets',
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
};

// Astryx accessibility-audit.js: freeze animations/transitions so fade-ins never distort contrast/geometry measurements.
const FREEZE_CSS = `
*, *::before, *::after {
  animation-duration: 0s !important;
  animation-delay: 0s !important;
  transition-duration: 0s !important;
  transition-delay: 0s !important;
  scroll-behavior: auto !important;
}
`;

function parseArgs(argv) {
  const opts = {
    surface: 'admin',
    out: path.resolve(REPO_ROOT, 'artifacts/ui-check/astryx-qc'),
    base: process.env.BRANDTRACKER_URL || '',
    failOnError: true,
    screenshots: true,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--surface' && argv[i + 1]) opts.surface = argv[++i];
    else if (a === '--out' && argv[i + 1]) opts.out = path.resolve(REPO_ROOT, argv[++i]);
    else if (a === '--base' && argv[i + 1]) opts.base = argv[++i];
    else if (a === '--no-fail') opts.failOnError = false;
    else if (a === '--no-screenshots') opts.screenshots = false;
  }
  return opts;
}

// ============================================================================
// GATE 1: Static CSS Utility Reachability Audit (Astryx theme-var-reachability)
// ============================================================================

function walkFiles(dir, predicate, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'legacy-workspace') continue;
      walkFiles(full, predicate, out);
    } else if (predicate(full)) {
      out.push(full);
    }
  }
  return out;
}

function cssEscapeClassToken(token) {
  // Matches Tailwind v4 / CSS escape format inside compiled CSS selectors
  return token.replace(/([^a-zA-Z0-9_-])/g, '\\$1');
}

function looksLikeTailwindUtility(token) {
  if (!token || token.length < 2) return false;
  // Ignore OpenAI / Gemini embedding model IDs that start with text-embedding-*
  if (/^text-embedding-/.test(token)) return false;
  // Ignore custom project / Metronic / Keenicon classes
  if (/^(bt-|kt-|ki-|v95-|analytics-|schedule-|recovery-|crawl-|source-|admin-|business-|page-|eyebrow|secondary|danger|muted|pill|badge|row|col-|section-|audience-|upgrade-bg|footer|dark|light|active|is-|has-|no-|sr-only|field|stack|panel|card|table|form|status|error|warn|ok|empty|summary|meta|note|hint|title|subtitle|lead|actions|header|body|content|wrap|wrapper|scroll|scrollable|group|peer|prose|not-prose)$/.test(token)) {
    return false;
  }
  // Recognize Tailwind v4 utilities (including responsive/state/dark prefixes, opacity modifiers, arbitrary brackets)
  return /^(?:(?:sm|md|lg|xl|2xl|dark|hover|focus|focus-visible|active|disabled|group-hover|peer-checked|before|after|first|last|odd|even):)*(?:(?:bg|text|border|ring|outline|fill|stroke|divide|from|via|to|decoration|accent|caret|shadow)-(?:[a-z0-9-]+(?:\/\d+)?|\[[^\]]+\])|(?:p|px|py|pt|pb|pl|pr|ps|pe|m|mx|my|mt|mb|ml|mr|ms|me|gap|gap-x|gap-y|space-x|space-y|w|h|size|min-w|max-w|min-h|max-h|inset|top|right|bottom|left|z|order|grow|shrink|basis|grid-cols|grid-rows|col-span|row-span|rounded|font|leading|tracking|opacity|line-clamp|duration|delay|translate-x|translate-y|scale|rotate)-(?:[a-z0-9./-]+|\[[^\]]+\])|\[[^\]]+\]|flex|inline-flex|grid|inline-grid|block|inline-block|inline|hidden|table|contents|relative|absolute|fixed|sticky|static|flex-row|flex-col|flex-wrap|flex-nowrap|flex-1|flex-auto|flex-none|shrink-0|shrink|grow|grow-0|items-start|items-end|items-center|items-baseline|items-stretch|justify-start|justify-end|justify-center|justify-between|justify-around|justify-evenly|self-start|self-end|self-center|self-stretch|overflow-hidden|overflow-auto|overflow-scroll|overflow-visible|overflow-clip|overflow-x-auto|overflow-y-auto|overflow-x-hidden|overflow-y-hidden|overflow-x-clip|truncate|whitespace-nowrap|whitespace-pre-wrap|break-words|break-all|tabular-nums|uppercase|lowercase|capitalize|underline|no-underline|italic|not-italic|cursor-pointer|cursor-not-allowed|cursor-default|select-none|pointer-events-none|transition|transition-colors|transition-all|transition-opacity|transition-transform|border|border-t|border-b|border-l|border-r|border-dashed|border-solid|border-none|shadow|shadow-none|shadow-xs|shadow-sm|shadow-md|shadow-lg|rounded|rounded-full|rounded-none|w-full|h-full|w-auto|h-auto|w-fit|min-w-0|min-h-0|max-w-full|max-w-none|aspect-square|object-cover|object-contain|align-middle|text-left|text-center|text-right|list-none|list-disc|outline-none|appearance-none|resize-y|resize-none)$/.test(token);
}

function runStaticCssReachabilityAudit() {
  const adminHtmlPath = path.join(ADMIN_SRC_ROOT, 'index.html');
  const htmlText = fs.readFileSync(adminHtmlPath, 'utf8');
  const linkedCssPaths = [];
  for (const m of htmlText.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"?]+)/g)) {
    const href = m[1];
    if (href.startsWith('/admin-v95/keenicons/') || href.startsWith('/fonts/')) continue;
    const diskPath = path.join(PUBLIC_ROOT, href.replace(/^\//, ''));
    if (fs.existsSync(diskPath)) linkedCssPaths.push(diskPath);
  }

  let combinedCss = '';
  for (const p of linkedCssPaths) {
    combinedCss += '\n' + fs.readFileSync(p, 'utf8');
  }

  const sourceFiles = [
    adminHtmlPath,
    ...walkFiles(path.join(ADMIN_SRC_ROOT, 'src'), (f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.d.ts')),
  ];

  // Collect class strings from HTML class="...", JSX className="..." / className={'...'}, and template literals
  const tokenToFiles = new Map();
  const classAttrRe = /(?:class|className)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*`([^`]*)`\s*\}|\{\s*'([^']*)'\s*\}|\{\s*"([^"]*)"\s*\})/g;
  const helperClassRe = /\b(?:className|badgeClass|toneClass|iconBg|chipClass|cls|classes)\s*[:=]\s*(?:'([^']*)'|"([^"]*)"|`([^`]*)`)/g;
  const hClassRe = /\b(?:h|el|mk)\([^,]+,\s*\{[^}]*className\s*:\s*(?:'([^']*)'|"([^"]*)"|`([^`]*)`)/g;

  for (const file of sourceFiles) {
    const rel = path.relative(REPO_ROOT, file).split(path.sep).join('/');
    const text = fs.readFileSync(file, 'utf8');

    const extractTokens = (raw) => {
      if (!raw) return;
      // Strip template expressions ${...}
      const cleaned = raw.replace(/\$\{[^}]*\}/g, ' ');
      for (const tok of cleaned.split(/\s+/)) {
        if (!tok || tok.includes('${') || tok.includes('?') || tok.includes('&&') || tok.includes('(') || tok.includes(')')) continue;
        if (!looksLikeTailwindUtility(tok)) continue;
        if (!tokenToFiles.has(tok)) tokenToFiles.set(tok, new Set());
        tokenToFiles.get(tok).add(rel);
      }
    };

    for (const re of [classAttrRe, helperClassRe, hClassRe]) {
      re.lastIndex = 0;
      let match;
      while ((match = re.exec(text)) !== null) {
        for (let g = 1; g < match.length; g++) {
          if (match[g]) extractTokens(match[g]);
        }
      }
    }

    // Also inspect string literals inside admin-records.ts / runtime files that construct Tailwind classes in arrays or ternaries
    if (rel.includes('/runtime/') || rel.includes('/shell/') || rel.includes('/configuration/') || rel.includes('/collection/') || rel.includes('/records/')) {
      for (const m of text.matchAll(/['"`]((?:(?:sm|md|lg|xl|dark|hover):)?(?:bg|border|text|fill|stroke|size|max-w|min-w|max-h|min-h|grid-cols|col-span|rounded|line-clamp|divide|space-y)-(?:[a-z0-9-]+(?:\/\d+)?|\[[^\]]+\])(?:\s+[^'"`${}]{0,120})?)['"`]/g)) {
        extractTokens(m[1]);
      }
    }
  }

  const missing = [];
  for (const [token, filesSet] of [...tokenToFiles.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const escaped = cssEscapeClassToken(token);
    const selectorNeedle = '.' + escaped;
    // Check selector presence followed by non-identifier delimiter (space, :, {, ,, ., >, [, ), \n, \r)
    const pattern = new RegExp(
      selectorNeedle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[\\s:{,\\.>\\[\\)\\r\\n]|$)'
    );
    if (!pattern.test(combinedCss)) {
      missing.push({
        token,
        files: [...filesSet].sort(),
      });
    }
  }

  return {
    scannedFiles: sourceFiles.length,
    scannedUtilities: tokenToFiles.size,
    linkedStylesheets: linkedCssPaths.map((p) => path.relative(REPO_ROOT, p).split(path.sep).join('/')),
    missing,
  };
}

// ============================================================================
// Rich Deterministic Admin Fixtures (Zero DB Mutation)
// ============================================================================

async function installAdminApiFixtures(page) {
  const users = [
    { id: 'member-1', name: 'Nguyễn Minh Khôi', email: 'khoi.nguyen@thuonghieu.vn', role: 'Member', disabled: false, createdUtc: '2026-10-12T08:00:00Z' },
    { id: 'member-2', name: 'Trần Thu Hà <img src=x>', email: 'ha.tran@congty.vn', role: 'Member', disabled: false, createdUtc: '2026-10-20T09:30:00Z' },
    { id: 'member-3', name: 'Lê Quốc Bảo', email: 'bao.le@brandops.vn', role: 'Member', disabled: true, createdUtc: '2026-10-24T11:15:00Z' },
    { id: 'admin-1', name: 'Quản trị BrandTracker', email: 'admin@brandtracker.local', role: 'Admin', disabled: false, createdUtc: '2026-09-01T00:00:00Z' },
  ];
  const plans = [
    { id: 'plan-starter', name: 'Starter Brand', description: 'Theo dõi 3 thương hiệu, 60 lượt phân tích/tháng.', priceVnd: 199000, durationDays: 30, searchLimit: 60, seats: 1, published: true },
    { id: 'plan-pro', name: 'Pro Intelligence', description: 'Phân tích chuyên sâu + CRM case + cảnh báo thời gian thực.', priceVnd: 499000, durationDays: 30, searchLimit: 250, seats: 3, published: true },
    { id: 'plan-draft', name: 'Enterprise Team (Nháp)', description: 'Gói doanh nghiệp 10 ghế, đang rà soát giá.', priceVnd: 1890000, durationDays: 30, searchLimit: 1200, seats: 10, published: false },
  ];
  const orders = [
    { id: 'ord-1', code: 'BT2026110001', planName: 'Pro Intelligence', amountVnd: 499000, state: 'Paid', customerName: 'Nguyễn Minh Khôi', customerEmail: 'khoi.nguyen@thuonghieu.vn', createdUtc: '2026-11-10T04:00:00Z', paidUtc: '2026-11-10T04:03:00Z', startsUtc: '2026-11-10T04:03:00Z', endsUtc: '2026-12-10T04:03:00Z' },
    { id: 'ord-2', code: 'BT2026110002', planName: 'Starter Brand', amountVnd: 199000, state: 'Pending', customerName: 'Trần Thu Hà', customerEmail: 'ha.tran@congty.vn', createdUtc: '2026-11-28T07:15:00Z', paidUtc: null, startsUtc: null, endsUtc: null },
  ];
  const payments = [
    { id: 301, amountVnd: 199000, state: 'Review', reason: 'UnknownOrder', receiverVerified: true, transferType: 'in', receivedUtc: '2026-11-28T08:10:00Z', accountSuffix: '8821', transferContent: 'CHUYEN KHOAN GOI STARTER HA TRAN' },
  ];
  const audit = [
    { id: 'aud-1', action: 'ConfigPublished', note: 'Cập nhật Bedrock Claude Sonnet 4.5 + Titan Embedding v2', actorId: 'admin-1', target: 'providers', createdUtc: '2026-11-28T10:12:00Z' },
    { id: 'aud-2', action: 'PlanPublished', note: 'Mở bán gói Pro Intelligence (499.000 ₫)', actorId: 'admin-1', target: 'plan-pro', createdUtc: '2026-11-27T15:40:00Z' },
  ];
  const systemConfig = {
    groups: [
      {
        kind: 'providers',
        title: 'Nhà cung cấp AI & Mô hình',
        description: 'Cấu hình AWS Bedrock, OpenAI hoặc Gemini cho phân tích vấn đề thương hiệu và embedding.',
        applyMode: 'NextOperation',
        status: 'Available',
        revision: 7,
        hash: 'cfg-prov-7',
        fields: [
          { key: 'provider', label: 'Nhà cung cấp AI chính', type: 'select', value: 'bedrock', options: ['bedrock', 'openai', 'gemini'] },
          { key: 'bedrockRegion', label: 'Vùng AWS Bedrock', type: 'string', value: 'ap-southeast-1' },
          { key: 'bedrockModelId', label: 'Mô hình phân tích Bedrock', type: 'string', value: 'apac.anthropic.claude-sonnet-4-20250514-v1:0' },
          { key: 'embeddingModelId', label: 'Mô hình Embedding', type: 'string', value: 'amazon.titan-embed-text-v2:0' },
        ],
        history: [
          { revision: 7, changedUtc: '2026-11-28T10:12:00Z', actorId: 'admin-1', summary: 'Cập nhật vùng ap-southeast-1' },
        ],
      },
      {
        kind: 'graph',
        title: 'Đồ thị & Hạn mức',
        description: 'Giới hạn số nút hiển thị và ngân sách truy vấn đồ thị.',
        applyMode: 'NextOperation',
        status: 'Available',
        revision: 4,
        hash: 'cfg-graph-4',
        fields: [
          { key: 'maxPrimaryNodes', label: 'Số nút tối đa', type: 'number', min: 10, max: 160, value: 80 },
        ],
        history: [],
      },
      {
        kind: 'sources',
        title: 'Nguồn khởi động (Read-only)',
        description: 'Cấu hình cấp hệ thống chỉ đọc tại runtime.',
        applyMode: 'Restart',
        status: 'ReadOnly',
        revision: 0,
        hash: '',
        fields: [
          { key: 'enabled', label: 'Trạng thái nguồn mặc định', type: 'string', value: 'Read-only' },
        ],
        history: [],
      },
    ],
  };

  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    if (p === '/api/events/stream') return route.abort();

    let json = [];
    if (p === '/api/account/me') {
      json = {
        enabled: true,
        realtimeEnabled: false,
        user: { id: 'admin-1', name: 'Quản trị BrandTracker', email: 'admin@brandtracker.local', role: 'Admin' },
        entitlement: { plan: 'Admin', used: 4, limit: 999, end: '2026-12-31T00:00:00Z' },
      };
    } else if (p === '/api/account/csrf') {
      json = { token: 'qc-csrf-token' };
    } else if (p === '/api/status') {
      json = {
        sources: [
          { id: 'youtube', name: 'YouTube', enabled: true },
          { id: 'reddit-archive', name: 'Reddit Archive', enabled: true },
          { id: 'vnexpress', name: 'VnExpress', enabled: true },
        ],
        intelligence: { configured: true, provider: 'bedrock' },
      };
    } else if (p === '/api/runs') {
      json = [
        { id: 'run-1', source: 'youtube', status: 'Completed', startedUtc: '2026-11-28T09:00:00Z', completedUtc: '2026-11-28T09:02:14Z', collectedCount: 48 },
      ];
    } else if (p === '/api/collection/schedules') {
      json = [
        { id: 'sch-1', name: 'Quét YouTube mỗi 6 giờ', source: 'youtube', query: 'đánh giá dịch vụ', cron: '0 */6 * * *', enabled: true, nextRunUtc: '2026-11-29T12:00:00Z', lastRunUtc: '2026-11-29T06:00:00Z' },
      ];
    } else if (p === '/api/collection/status') {
      json = { state: 'Ready', backlog: 2, due: 1, running: 0, lastCheckUtc: '2026-11-29T08:00:00Z' };
    } else if (p === '/api/admin/overview') {
      json = {
        customers: 42,
        activeSubscriptions: 19,
        collectedVnd: 12480000,
        pendingOrders: 3,
        collectedThisMonthVnd: 4250000,
        paymentsToReview: 1,
        searchesThisMonth: 184,
        crawlBacklog: 2,
        checkoutEnabled: true,
        paymentConfigured: true,
        sepayConfigured: true,
        vnpayConfigured: false,
        registrationEnabled: true,
      };
    } else if (p === '/api/admin/users') {
      json = { items: users, total: users.length };
    } else if (p === '/api/admin/plans') {
      json = plans;
    } else if (p === '/api/admin/discounts') {
      json = [
        { id: 'disc-1', code: 'LAUNCH20', name: 'Ưu đãi ra mắt BrandTracker', percent: 20, paid: 14, reserved: 2, maxRedemptions: 100, enabled: true, firstPurchaseOnly: true, startsUtc: '2026-11-01T00:00:00Z', endsUtc: '2026-12-31T23:59:59Z' },
      ];
    } else if (p === '/api/admin/billing-gateways') {
      json = {
        checkoutEnabled: true,
        bankName: 'MBBank',
        bankAccount: '0868991234',
        bankAccountName: 'BRANDTRACKER VIETNAM',
        hasSePayWebhookKey: true,
        sePayReady: true,
        vnPayEnabled: false,
        vnPayReady: false,
        revision: 3,
        publishedPlansCount: 2,
      };
    } else if (p === '/api/admin/orders') {
      json = { items: orders, total: orders.length, confirmedGrossVnd: 12480000 };
    } else if (p === '/api/admin/payments') {
      json = { items: payments, total: payments.length };
    } else if (p === '/api/admin/audit') {
      json = audit;
    } else if (p === '/api/admin/analytics/studio') {
      json = analyticsFixture();
    } else if (p === '/api/admin/business/health') {
      json = {
        collectedVnd: 12480000,
        discountVnd: 320000,
        converted: 19,
        registered: 42,
        renewedPeriods: 7,
        renewalEligiblePeriods: 9,
        chargedActions: 184,
        refundedActions: 1,
        cachedAnswers: 61,
        answerRuns: 184,
        costStatus: 'Ổn định (biên ước tính 78%)',
        readiness: { paymentConfigured: true, checkoutEnabled: true, emailReady: true, publishedPlans: 2 },
      };
    } else if (p === '/api/admin/business/research-metrics') {
      json = {
        configuredRateEstimateVnd: 1450000,
        unknownCostRuns: 2,
        sampledRuns: 184,
        inputTokens: 1420800,
        outputTokens: 318400,
        incompleteRuns: 1,
        cacheRuns: 61,
        refundedRuns: 1,
        quality: {
          ratedAnswers: 48,
          eligibleAnswers: 120,
          usefulAmongRatedPercent: 87.5,
          usefulAnswers: 42,
          partialAnswers: 4,
          notUsefulAnswers: 2,
          responsePercent: 40,
          excludedRatings: 0,
          reasons: [{ reason: 'Thiếu trích dẫn mới nhất', count: 2 }],
        },
        items: [
          {
            id: 'rm-1',
            question: 'Khách hàng phàn nàn gì về giao hàng nhanh của thương hiệu X?',
            provider: 'bedrock',
            model: 'claude-sonnet-4',
            inputTokens: 12400,
            outputTokens: 2150,
            estimate: { status: 'EstimatedFromConfiguredRates', estimatedAiVnd: 9200 },
            rateVersion: 'bedrock-2026-11',
            cached: false,
            refunded: false,
            rating: 'Useful',
            createdUtc: '2026-11-28T11:20:00Z',
          },
        ],
      };
    } else if (p === '/api/admin/business/provider-calls') {
      json = {
        total: 2,
        nextOffset: null,
        capped: false,
        items: [
          { id: 'pc-1', kind: 'Generation', state: 'ResponseReceived', provider: 'bedrock', operation: 'SynthesizeBrandIssues', model: 'claude-sonnet-4', returnedModel: 'claude-sonnet-4', httpStatus: 200, durationMs: 1420, inputTokens: 8400, outputTokens: 1620, cachedInputTokens: 0, reasoningTokens: 0, totalTokens: 10020, estimatedVnd: 8900, runId: 'run-2026-11-28-01', startedUtc: '2026-11-28T11:20:00Z' },
          { id: 'pc-2', kind: 'Embedding', state: 'ResponseReceived', provider: 'bedrock', operation: 'EmbedQuery', model: 'titan-embed-v2', returnedModel: 'titan-embed-v2', httpStatus: 200, durationMs: 185, inputTokens: 310, outputTokens: 0, cachedInputTokens: 0, reasoningTokens: 0, totalTokens: 310, estimatedVnd: 120, runId: 'run-2026-11-28-01', startedUtc: '2026-11-28T11:19:58Z' },
        ],
      };
    } else if (p === '/api/admin/notifications') {
      json = {
        ready: true,
        pending: 0,
        uncertain: 0,
        items: [
          { id: 'nt-1', subject: 'Xác nhận kích hoạt gói Pro Intelligence (#BT2026110001)', recipient: 'khoi.nguyen@thuonghieu.vn', state: 'Sent', createdUtc: '2026-11-28T04:05:00Z' },
        ],
      };
    } else if (p === '/api/admin/system-config') {
      json = systemConfig;
    } else if (p === '/api/admin/aws-services') {
      json = {
        asOfUtc: '2026-11-29T08:00:00Z',
        revision: 4,
        summary: {
          totalServices: 15,
          enabledServices: 12,
          readyServices: 10,
          attentionServices: 2,
          dailyAiSpendVnd: 48000,
          monthlyAiSpendVnd: 1450000,
          monthlyAiBudgetVnd: 5000000,
          storedArtifacts: 6,
        },
        services: [
          {
            id: 'aws-cloudfront-waf',
            category: 'edge-security',
            categoryLabel: 'Edge & Bảo mật',
            awsNode: 'Amazon CloudFront · AWS WAF · ALB',
            title: 'CloudFront CDN & AWS WAF Shield',
            subtitle: 'Bảo vệ tầng biên, HSTS, CSP và khóa X-Origin-Verify tới ALB.',
            iconClass: 'ki-shield-tick',
            enabled: true,
            ready: true,
            state: 'Ready',
            summary: 'Đang bảo vệ ALB ap-southeast-1 với WAF Managed Rules & Origin Verify.',
            metrics: ['WAF: Bật', 'Origin Secret: Đã cấu hình', 'HSTS: 365 ngày'],
            fields: [
              { key: 'distributionDomain', label: 'Tên miền CloudFront', type: 'text', value: 'd123brandtracker.cloudfront.net' },
              { key: 'wafWebAclArn', label: 'WAF WebACL ARN', type: 'text', value: 'arn:aws:wafv2:ap-southeast-1:123456789012:regional/webacl/bt/1' },
              { key: 'requireOriginVerify', label: 'Bắt buộc X-Origin-Verify', type: 'boolean', value: true },
              { key: 'originVerifySecret', label: 'Khóa X-Origin-Verify', type: 'secret', value: '', hasSecret: true, secretHint: 'cf-o••••2026' },
            ],
            canonicalJumpKind: 'security-policy',
            canonicalJumpLabel: 'Chính sách Bảo mật HTTP',
            supportsProbe: true,
          },
          {
            id: 'aws-bedrock-ai',
            category: 'ai-nlp',
            categoryLabel: 'AI & NLP',
            awsNode: 'Amazon Bedrock (Claude / Nova / Titan)',
            title: 'Amazon Bedrock & AI Synthesis',
            subtitle: 'Tổng hợp vấn đề thương hiệu có trích dẫn và tạo vector ngữ nghĩa.',
            iconClass: 'ki-artificial-intelligence',
            enabled: true,
            ready: true,
            state: 'Ready',
            summary: 'Bedrock ap-southeast-1 sẵn sàng (Claude Sonnet 4 + Titan Embed v2).',
            metrics: ['Vùng: ap-southeast-1', 'Ngân sách: Đạt chuẩn', 'Cache E5/Titan: Bật'],
            fields: [],
            canonicalJumpKind: 'providers',
            canonicalJumpLabel: 'Cấu hình Nhà cung cấp AI',
            supportsProbe: true,
          },
          {
            id: 'aws-s3-artifacts',
            category: 'data-storage',
            categoryLabel: 'Database & S3',
            awsNode: 'Amazon S3 · SSE-KMS Vault',
            title: 'Amazon S3 Artifact & Media Storage',
            subtitle: 'Lưu trữ ảnh bài viết, bản chụp kiến trúc và hồ sơ xuất bản mã hóa KMS.',
            iconClass: 'ki-folder-up',
            enabled: true,
            ready: false,
            state: 'Warning',
            summary: 'Đang chạy chế độ Local Disk (chưa cấu hình tên Bucket S3 thương mại).',
            metrics: ['Backend: Local', 'Artifacts: 6 bản ghi', 'Retention: 90 ngày'],
            fields: [
              {
                key: 'storageBackend',
                label: ' Chế độ lưu trữ',
                type: 'select',
                value: 'Local',
                options: [
                  { value: 'Local', label: 'Local Disk (Phát triển / Đơn máy)' },
                  { value: 'S3', label: 'Amazon S3 (Production Multi-AZ)' },
                ],
              },
              { key: 'bucketName', label: 'Tên S3 Bucket', type: 'text', value: '' },
              { key: 'region', label: 'Vùng AWS S3', type: 'text', value: 'ap-southeast-1' },
            ],
            supportsProbe: true,
          },
          {
            id: 'aws-ses-email',
            category: 'email-billing',
            categoryLabel: 'Email & Thanh toán',
            awsNode: 'Amazon SES v2 · SMTP',
            title: 'Amazon SES v2 & Transactional Email',
            subtitle: 'Gửi hóa đơn, cảnh báo vấn đề thương hiệu và xác thực tài khoản.',
            iconClass: 'ki-sms',
            enabled: false,
            ready: false,
            state: 'Disabled',
            summary: 'Đang tắt gửi email tự động trên môi trường kiểm thử.',
            metrics: ['Chế độ: SES HTTPS API', 'Vùng: ap-southeast-1', 'Hàng đợi: 0'],
            fields: [
              { key: 'senderEmail', label: 'Email gửi đi', type: 'text', value: 'noreply@brandtracker.vn' },
            ],
            supportsProbe: true,
          },
        ],
        recommendations: [
          {
            id: 'rec-valkey',
            serviceName: 'Amazon ElastiCache Serverless (Valkey)',
            category: 'Hiệu năng & Đa bản sao',
            priority: 'P1 - Khuyến nghị sớm',
            status: 'Đã sẵn sàng tích hợp',
            currentGap: 'Bộ nhớ đệm E5/Titan và trạng thái điều tiết đang lưu trong RAM từng task ECS.',
            proposedBenefit: 'Chia sẻ vector cache xuyên suốt các task ECS API/Worker, giảm 40–65% chi phí embedding.',
            cloudFormationRef: 'AWS::ElastiCache::ServerlessCache',
          },
        ],
      };
    } else if (p === '/api/admin/collection/health') {
      json = {
        serverUtc: '2026-11-29T08:00:00Z',
        policyRevision: 3,
        rows: [
          { sourceId: 'youtube', sourceName: 'YouTube', state: 'Healthy', itemsLast24h: 142, successRate: 98.4, lastSuccessUtc: '2026-11-29T07:45:00Z', lastError: null, consecutiveFailures: 0 },
          { sourceId: 'reddit-archive', sourceName: 'Reddit Archive', state: 'Degraded', itemsLast24h: 24, successRate: 76.0, lastSuccessUtc: '2026-11-29T05:10:00Z', lastError: 'HTTP 429 rate limit', consecutiveFailures: 2 },
        ],
      };
    } else if (p === '/api/admin/crawl-apis') {
      json = {
        providers: [
          {
            spec: {
              id: 'youtube-data-api',
              name: 'YouTube Data API v3',
              tierLabel: 'Official Free Tier',
              freeQuotaSummary: '10.000 units/ngày',
              docsUrl: 'https://developers.google.com/youtube/v3',
              requiresKey: true,
              defaultDailyLimit: 10000,
              defaultMonthlyLimit: 300000,
              publicDiscovery: false,
              searchSources: ['youtube'],
              fetchSources: ['youtube'],
              secretFields: ['apiKey'],
            },
            enabled: true,
            configured: true,
            keyHint: 'AIza••••8842',
            dailyLimit: 10000,
            dailyUsed: 1850,
            monthlyLimit: 300000,
            monthlyUsed: 42300,
            totalBlocked: 0,
            warningPercent: 80,
            cutoffPercent: 95,
            quotaState: 'Ok',
            revision: 2,
          },
        ],
      };
    } else if (p === '/api/admin/crawl-sessions') {
      json = {
        sessions: [
          { id: 'sess-1', platform: 'facebook', label: 'Session Public Pages', status: 'Active', updatedUtc: '2026-11-27T09:00:00Z', expiresUtc: '2026-12-27T09:00:00Z' },
        ],
      };
    } else if (p === '/api/admin/data-recovery') {
      json = {
        asOfUtc: '2026-11-29T08:00:00Z',
        missingText: 0,
        bySource: [{ source: 'youtube', total: 480, missingText: 0 }],
        snapshots: [],
        roots: [],
        history: [],
      };
    } else if (p === '/api/admin/crawl-recovery' || p === '/api/admin/collection/recovery') {
      json = { items: [], summary: { queued: 0, retrying: 0, exhausted: 0 } };
    } else if (p === '/api/admin/widgets' || p.startsWith('/api/admin/cms')) {
      json = { items: [], heroTitle: 'BrandTracker' };
    }

    return route.fulfill({ json });
  });
}

// ============================================================================
// Astryx Layout Settlement Helper (FREEZE_CSS + fonts.ready + 2x rAF stability)
// ============================================================================

async function settleLayout(page) {
  await page.evaluate(async (css) => {
    if (!document.getElementById('__astryx_freeze_css')) {
      const style = document.createElement('style');
      style.id = '__astryx_freeze_css';
      style.textContent = css;
      document.head.appendChild(style);
    }
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, FREEZE_CSS);
}

// ============================================================================
// Browser-Side Audit Probes (Gates 1b, 2, 4, 5, 7)
// ============================================================================

async function runPageDomAudit(page, { pageId, theme, viewport }) {
  return page.evaluate(({ pageId, theme, viewport }) => {
    const violations = [];

    // --- Color & WCAG contrast helpers (adapted from Astryx accessibility-audit.js, CSS Color 4 canvas-resolved) ---
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = 1;
    colorCanvas.height = 1;
    const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
    function parseRgba(str) {
      if (!str || str === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
      const m = str.match(/rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)/);
      if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
      if (!colorCtx) return null;
      colorCtx.clearRect(0, 0, 1, 1);
      colorCtx.fillStyle = 'rgba(0, 0, 0, 0)';
      colorCtx.fillStyle = str;
      colorCtx.fillRect(0, 0, 1, 1);
      const px = colorCtx.getImageData(0, 0, 1, 1).data;
      return { r: px[0], g: px[1], b: px[2], a: px[3] / 255 };
    }
    function blend(fg, bg) {
      const a = fg.a + bg.a * (1 - fg.a);
      if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 };
      return {
        r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
        g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
        b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
        a,
      };
    }
    function luminance(c) {
      const ch = [c.r, c.g, c.b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    }
    function contrastRatio(c1, c2) {
      const l1 = luminance(c1);
      const l2 = luminance(c2);
      const hi = Math.max(l1, l2);
      const lo = Math.min(l1, l2);
      return (hi + 0.05) / (lo + 0.05);
    }
    function getEffectiveBg(el) {
      const stack = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const bg = parseRgba(getComputedStyle(cur).backgroundColor);
        if (bg && bg.a > 0) stack.push(bg);
        if (bg && bg.a >= 0.999) break;
        cur = cur.parentElement;
      }
      const fallback = theme === 'dark' ? { r: 19, g: 20, b: 28, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
      let acc = fallback;
      for (let i = stack.length - 1; i >= 0; i--) {
        acc = blend(stack[i], acc);
      }
      return acc;
    }
    function isVisible(el) {
      if (!el || el.nodeType !== 1) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return false;
      return true;
    }
    function describeEl(el) {
      const id = el.id ? '#' + el.id : '';
      const cls = typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.')
        : '';
      return `${el.tagName.toLowerCase()}${id}${cls}`;
    }

    // --- Gate 7: Dual-Template Isolation & Data Integrity ---
    if (document.getElementById('kt_header') || document.getElementById('studio-sidebar')) {
      violations.push({ gate: 'G7-isolation', severity: 'error', code: 'WEB_DOM_LEAK', message: 'Web Product DOM (#kt_header or #studio-sidebar) present inside /admin' });
    }
    if (document.querySelector('link[href*="style.bundle.css"]')) {
      violations.push({ gate: 'G7-isolation', severity: 'error', code: 'WEB_CSS_LEAK', message: 'Web Product Bootstrap style.bundle.css loaded inside /admin' });
    }
    const shell = document.querySelector('[data-admin-shell]');
    if (!shell) {
      violations.push({ gate: 'G7-isolation', severity: 'error', code: 'MISSING_ADMIN_SHELL', message: 'Missing [data-admin-shell]' });
      return { violations, metrics: {} };
    }
    const visibleText = shell.innerText || '';
    if (/\bNaN\b|\bundefined\b|Cannot read properties/.test(visibleText)) {
      violations.push({ gate: 'G7-integrity', severity: 'error', code: 'BROKEN_DATA_TEXT', message: 'Rendered Admin text contains NaN/undefined/runtime error string' });
    }
    for (const img of shell.querySelectorAll('img')) {
      if (!isVisible(img)) continue;
      if (!img.complete || img.naturalWidth === 0) {
        violations.push({ gate: 'G7-assets', severity: 'error', code: 'BROKEN_IMAGE', element: describeEl(img), message: `Broken image: ${img.getAttribute('src')}` });
      }
    }
    if (pageId === 'customers' && document.querySelectorAll('#admin-users img').length > 0) {
      violations.push({ gate: 'G7-contract', severity: 'error', code: 'XSS_IMG_IN_USERS', message: 'Unexpected <img> inside #admin-users' });
    }
    if (pageId === 'collection' && document.querySelectorAll('.bt-source-health img').length > 0) {
      violations.push({ gate: 'G7-contract', severity: 'error', code: 'IMG_IN_SOURCE_HEALTH', message: 'Unexpected <img> inside .bt-source-health' });
    }
    if (pageId === 'system-config' && document.querySelectorAll('#system-config details').length > 0) {
      violations.push({ gate: 'G7-contract', severity: 'error', code: 'DETAILS_IN_SYSTEM_CONFIG', message: 'Unexpected <details> inside #system-config' });
    }

    // --- Gate 8: Form Ownership, Unique IDs & Anti-Autofill Hygiene ---
    const idSeen = new Map();
    for (const node of document.querySelectorAll('[id]')) {
      const idVal = node.id;
      if (!idVal) continue;
      idSeen.set(idVal, (idSeen.get(idVal) || 0) + 1);
    }
    for (const [idVal, cnt] of idSeen.entries()) {
      if (cnt > 1) {
        violations.push({
          gate: 'G8-autofill',
          severity: 'error',
          code: 'DUPLICATE_DOM_ID',
          message: `Duplicate DOM id="#${idVal}" rendered ${cnt} times`,
        });
      }
    }
    for (const pw of document.querySelectorAll('input[type="password"]')) {
      if (!pw.form) {
        violations.push({
          gate: 'G8-autofill',
          severity: 'error',
          code: 'UNOWNED_PASSWORD_INPUT',
          element: describeEl(pw),
          message: `Password/secret input ${describeEl(pw)} is not inside a <form>, causing Chromium to group it with unrelated text/search boxes and trigger login autofill`,
        });
      }
      const ac = (pw.getAttribute('autocomplete') || '').toLowerCase();
      if (ac !== 'new-password' && ac !== 'one-time-code' && ac !== 'current-password') {
        violations.push({
          gate: 'G8-autofill',
          severity: 'error',
          code: 'PASSWORD_AUTOFILL_TRAP',
          element: describeEl(pw),
          message: `Non-login password input ${describeEl(pw)} uses autocomplete="${ac || 'missing'}" instead of "new-password"`,
        });
      }
    }
    for (const inp of shell.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="number"]):not([type="date"]):not([type="datetime-local"]):not([type="password"]):not([readonly])')) {
      if (!isVisible(inp)) continue;
      const ac = (inp.getAttribute('autocomplete') || '').toLowerCase();
      if (ac !== 'off') {
        violations.push({
          gate: 'G8-autofill',
          severity: 'error',
          code: 'MISSING_AUTOCOMPLETE_OFF',
          element: describeEl(inp),
          message: `Admin non-auth input ${describeEl(inp)} is missing autocomplete="off" and may be hijacked by browser login autofill`,
        });
      }
    }

    // --- Gate 1b: Runtime Dead Tailwind Utility Check ---
    const bgChipRegex = /\bbg-(?:green|yellow|amber|violet|purple|blue|red|emerald|rose|orange|cyan|indigo|teal|sky)-\d+\/\d+\b|\bbg-(?:primary|destructive|success|warning)\/\d+\b/;
    for (const el of shell.querySelectorAll('[class*="bg-"]')) {
      if (!isVisible(el)) continue;
      const cls = typeof el.className === 'string' ? el.className : '';
      const m = cls.match(bgChipRegex);
      if (m) {
        const bg = parseRgba(getComputedStyle(el).backgroundColor);
        if (!bg || bg.a === 0) {
          violations.push({
            gate: 'G1-utility',
            severity: 'error',
            code: 'DEAD_BG_UTILITY',
            element: describeEl(el),
            className: m[0],
            message: `Element has ${m[0]} but computed backgroundColor is transparent (uncompiled CSS utility)`,
          });
        }
      }
    }
    for (const el of shell.querySelectorAll('[class*="max-w-["]')) {
      if (!isVisible(el)) continue;
      const cls = typeof el.className === 'string' ? el.className : '';
      const m = cls.match(/\bmax-w-\[[^\]]+\]/);
      if (m && getComputedStyle(el).maxWidth === 'none') {
        violations.push({
          gate: 'G1-utility',
          severity: 'error',
          code: 'DEAD_MAXW_UTILITY',
          element: describeEl(el),
          className: m[0],
          message: `Element has ${m[0]} but computed maxWidth is 'none' (uncompiled CSS utility)`,
        });
      }
    }

    // --- Gate 4: Dark Surface Scrollbar Cohesion ---
    const sidebar = document.getElementById('bt-admin-sidebar');
    const sidebarNav = sidebar ? sidebar.querySelector('.bt-admin-nav') : null;
    for (const darkScroller of [sidebar, sidebarNav].filter(Boolean)) {
      if (!isVisible(darkScroller)) continue;
      const cs = getComputedStyle(darkScroller);
      const overflowsY = darkScroller.scrollHeight > darkScroller.clientHeight + 1;
      const hasDarkScheme = (cs.colorScheme || '').includes('dark');
      const hasThinOrCustom = cs.scrollbarWidth === 'thin' || cs.scrollbarWidth === 'none';
      if (!hasDarkScheme) {
        violations.push({
          gate: 'G4-scrollbar',
          severity: 'error',
          code: 'LIGHT_SCROLLBAR_ON_DARK_SURFACE',
          element: describeEl(darkScroller),
          overflowsY,
          message: `Dark scroll container lacks color-scheme: dark (computed: "${cs.colorScheme}"), causing bright white Windows scrollbar on dark #13141c chrome`,
        });
      } else if (!hasThinOrCustom) {
        violations.push({
          gate: 'G4-scrollbar',
          severity: 'warning',
          code: 'DEFAULT_THICK_SCROLLBAR_ON_DARK_SURFACE',
          element: describeEl(darkScroller),
          message: `Dark scroll container uses scrollbar-width: "${cs.scrollbarWidth}" instead of thin styled dark scrollbar`,
        });
      }
    }

    // --- Gate 5: Wide-Viewport Fill Balance, Overflow & Mobile Hit Targets ---
    const overflowPx = document.documentElement.scrollWidth - window.innerWidth;
    if (overflowPx > 1) {
      violations.push({
        gate: 'G5-layout',
        severity: 'error',
        code: 'HORIZONTAL_OVERFLOW',
        message: `Horizontal overflow detected: scrollWidth=${document.documentElement.scrollWidth} > innerWidth=${window.innerWidth} (+${overflowPx}px)`,
      });
    }

    const insetFrame = document.querySelector('.bt-v95-inset-frame');
    const adminMain = document.getElementById('bt-admin-main-content');
    let wideMetrics = {};
    if (insetFrame && adminMain && viewport.width >= 1440) {
      const fr = insetFrame.getBoundingClientRect();
      const mr = adminMain.getBoundingClientRect();
      const rightGap = Math.round(fr.right - mr.right);
      const leftGap = Math.round(mr.left - fr.left);
      const fillRatio = Number((mr.width / Math.max(1, fr.width)).toFixed(3));
      wideMetrics = { frameWidth: Math.round(fr.width), mainWidth: Math.round(mr.width), leftGap, rightGap, fillRatio };
      if (viewport.width >= 1800 && rightGap > 90) {
        violations.push({
          gate: 'G5-layout',
          severity: 'error',
          code: 'WIDE_VIEWPORT_DEAD_VOID',
          message: `Wide viewport (${viewport.width}px) leaves ${rightGap}px unused dead void on the right inside .bt-v95-inset-frame (mainWidth=${Math.round(mr.width)}px / frameWidth=${Math.round(fr.width)}px, fill=${Math.round(fillRatio * 100)}%)`,
        });
      }
    }

    if (viewport.width <= 640) {
      const mobileButtons = document.querySelectorAll('.bt-v95-mobile-header button');
      for (const btn of mobileButtons) {
        if (!isVisible(btn)) continue;
        const r = btn.getBoundingClientRect();
        if (r.width < 43.5 || r.height < 43.5) {
          violations.push({
            gate: 'G5-touch',
            severity: 'error',
            code: 'SMALL_MOBILE_TOUCH_TARGET',
            element: describeEl(btn),
            message: `Mobile header control is ${Math.round(r.width)}x${Math.round(r.height)}px (required >= 44x44px)`,
          });
        }
      }
    }

    // --- Gate 2: Rendered-Pixel WCAG AA Contrast & Typography Floor ---
    const textSelector = 'h1, h2, h3, h4, p, a, button, label, th, td, summary, .kt-badge, .kt-card-title';
    let checkedContrast = 0;
    const seenContrastKeys = new Set();
    for (const el of shell.querySelectorAll(textSelector)) {
      if (!isVisible(el)) continue;
      if (el.closest('[aria-hidden="true"], .sr-only, .bt-sr-only, [hidden]')) continue;
      if (el.matches(':disabled, [aria-disabled="true"]') || el.closest(':disabled, [aria-disabled="true"]')) continue;
      // Only audit elements with direct non-empty text nodes
      let directText = '';
      for (const n of el.childNodes) {
        if (n.nodeType === 3) directText += n.nodeValue;
      }
      directText = directText.trim();
      if (!directText) continue;

      const cs = getComputedStyle(el);
      const fontSize = parseFloat(cs.fontSize) || 14;
      const fontWeight = parseInt(cs.fontWeight, 10) || 400;
      const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const minRatio = isLarge ? 3.0 : 4.5;

      const fgRaw = parseRgba(cs.color);
      if (!fgRaw || fgRaw.a === 0) continue;
      const bg = getEffectiveBg(el);
      const fg = fgRaw.a < 1 ? blend(fgRaw, bg) : fgRaw;
      const ratio = contrastRatio(fg, bg);
      checkedContrast++;

      if (ratio < minRatio - 0.05) {
        const key = `${describeEl(el)}|${cs.color}|${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)}`;
        if (!seenContrastKeys.has(key)) {
          seenContrastKeys.add(key);
          violations.push({
            gate: 'G2-contrast',
            severity: ratio < 3.0 ? 'error' : 'warning',
            code: 'LOW_CONTRAST',
            element: describeEl(el),
            sample: directText.slice(0, 48),
            ratio: Number(ratio.toFixed(2)),
            required: minRatio,
            fg: cs.color,
            bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
            message: `Contrast ${ratio.toFixed(2)}:1 < ${minRatio}:1 on "${directText.slice(0, 40)}" (${describeEl(el)})`,
          });
        }
      }

      if (fontSize < 10.5) {
        violations.push({
          gate: 'G2-typography',
          severity: 'warning',
          code: 'MICRO_FONT_SIZE',
          element: describeEl(el),
          sample: directText.slice(0, 32),
          message: `Font size ${fontSize.toFixed(1)}px < 11px floor on "${directText.slice(0, 32)}"`,
        });
      }
    }

    return {
      violations,
      metrics: {
        checkedContrast,
        overflowPx,
        ...wideMetrics,
      },
    };
  }, { pageId, theme, viewport });
}

// ============================================================================
// GATE 3: CDP Disabled Hover & Cursor Audit (Astryx disabled-hover-audit.js)
// ============================================================================

async function runDisabledHoverAudit(page, cdp, contextLabel) {
  const violations = [];
  const disabledSelectors = ':is(button, input, select, textarea, a, [role="button"]):is(:disabled, [aria-disabled="true"])';
  const count = await page.locator(disabledSelectors).count();
  if (count === 0) return { checked: 0, violations };

  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');

  const maxCheck = Math.min(count, 25);
  let checked = 0;

  for (let i = 0; i < maxCheck; i++) {
    const loc = page.locator(disabledSelectors).nth(i);
    const visible = await loc.isVisible().catch(() => false);
    if (!visible) continue;

    const handle = await loc.elementHandle();
    if (!handle) continue;

    try {
      const info = await page.evaluate((el) => {
        const cs = getComputedStyle(el);
        return {
          tag: el.tagName.toLowerCase(),
          id: el.id || '',
          cls: typeof el.className === 'string' ? el.className.trim().slice(0, 80) : '',
          text: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('name') || '').trim().slice(0, 40),
          rest: {
            backgroundColor: cs.backgroundColor,
            borderColor: cs.borderColor,
            color: cs.color,
            boxShadow: cs.boxShadow,
            cursor: cs.cursor,
          },
        };
      }, handle);

      checked++;
      if (info.rest.cursor === 'pointer') {
        violations.push({
          gate: 'G3-disabled',
          severity: 'error',
          code: 'DISABLED_POINTER_CURSOR',
          context: contextLabel,
          element: `${info.tag}${info.id ? '#' + info.id : ''}`,
          sample: info.text,
          message: `Disabled control "${info.text || info.id}" shows cursor: pointer instead of not-allowed/default`,
        });
      }

      const remoteObj = await cdp.send('DOM.describeNode', { objectId: handle._objectId || undefined }).catch(() => null);
      let nodeId = null;
      if (remoteObj && remoteObj.node && remoteObj.node.backendNodeId) {
        const pushed = await cdp.send('DOM.pushNodesByBackendIdsToFrontend', {
          backendNodeIds: [remoteObj.node.backendNodeId],
        }).catch(() => null);
        nodeId = pushed && pushed.nodeIds ? pushed.nodeIds[0] : null;
      }

      // Fallback via Runtime.evaluate -> DOM.requestNode using temporary marker attribute
      if (!nodeId) {
        await page.evaluate((el) => el.setAttribute('data-astryx-probe', '1'), handle);
        const doc = await cdp.send('DOM.getDocument', { depth: 0 });
        const q = await cdp.send('DOM.querySelector', {
          nodeId: doc.root.nodeId,
          selector: '[data-astryx-probe="1"]',
        }).catch(() => null);
        nodeId = q ? q.nodeId : null;
        await page.evaluate((el) => el.removeAttribute('data-astryx-probe'), handle);
      }

      if (nodeId) {
        await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
        const hovered = await page.evaluate((el) => {
          const cs = getComputedStyle(el);
          return {
            backgroundColor: cs.backgroundColor,
            borderColor: cs.borderColor,
            color: cs.color,
            boxShadow: cs.boxShadow,
            cursor: cs.cursor,
          };
        }, handle);
        await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });

        const diffs = [];
        for (const prop of ['backgroundColor', 'borderColor', 'color', 'boxShadow']) {
          if (info.rest[prop] !== hovered[prop]) {
            diffs.push(`${prop}: ${info.rest[prop]} -> ${hovered[prop]}`);
          }
        }
        if (diffs.length > 0) {
          violations.push({
            gate: 'G3-disabled',
            severity: 'error',
            code: 'DISABLED_HOVER_SHIFT',
            context: contextLabel,
            element: `${info.tag}${info.id ? '#' + info.id : ''}.${info.cls.split(/\s+/).slice(0, 2).join('.')}`,
            sample: info.text,
            message: `Disabled control "${info.text || info.id}" changes style on :hover (${diffs.join('; ')})`,
          });
        }
      }
    } finally {
      await handle.dispose().catch(() => {});
    }
  }

  return { checked, violations };
}

// ============================================================================
// Embedded Static Server Fallback (when --base is omitted or unavailable)
// ============================================================================

async function resolveBaseUrl(requestedBase) {
  if (requestedBase) {
    try {
      const r = await fetch(requestedBase + '/admin');
      if (r.ok) return { baseUrl: requestedBase, server: null };
    } catch {}
  }
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const exact = path.resolve(PUBLIC_ROOT, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!exact.startsWith(PUBLIC_ROOT + path.sep)) {
      res.writeHead(404).end();
      return;
    }
    const serveFile = (filePath) => {
      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(404).end();
          return;
        }
        res.setHeader('Content-Type', MIME_TYPES[path.extname(filePath)] || 'application/octet-stream');
        res.end(data);
      });
    };
    fs.stat(exact, (err, st) => {
      if (!err && st.isFile()) return serveFile(exact);
      if (pathname === '/admin' || pathname.startsWith('/admin/')) {
        return serveFile(path.join(PUBLIC_ROOT, 'admin/index.html'));
      }
      if (!path.extname(pathname) && !pathname.startsWith('/api/')) {
        return serveFile(path.join(PUBLIC_ROOT, 'index.html'));
      }
      res.writeHead(404).end();
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { baseUrl: `http://127.0.0.1:${server.address().port}`, server };
}

// ============================================================================
// Main Runner
// ============================================================================

async function main() {
  const opts = parseArgs(process.argv);
  fs.mkdirSync(opts.out, { recursive: true });

  const report = {
    generatedAt: new Date().toISOString(),
    surface: opts.surface,
    staticCssAudit: null,
    browserRuns: [],
    modalChecks: [],
    pageErrors: [],
    consoleErrors: [],
    summary: { errors: 0, warnings: 0, passed: true },
  };

  console.log('\n=== BrandTracker Astryx UI QC ===');

  // Gate 1: Static CSS Reachability
  const staticAudit = runStaticCssReachabilityAudit();
  report.staticCssAudit = staticAudit;
  console.log(
    `[Gate 1 Static CSS] Scanned ${staticAudit.scannedUtilities} Tailwind utilities across ${staticAudit.scannedFiles} Admin files -> ${staticAudit.missing.length} uncompiled.`
  );
  if (staticAudit.missing.length > 0) {
    for (const item of staticAudit.missing.slice(0, 30)) {
      console.log(`  - MISSING: ${item.token}  (${item.files.join(', ')})`);
    }
    if (staticAudit.missing.length > 30) {
      console.log(`  ... and ${staticAudit.missing.length - 30} more`);
    }
  }

  const { baseUrl, server } = await resolveBaseUrl(opts.base);
  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const cdp = await context.newCDPSession(page);

    page.on('pageerror', (err) => report.pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('ERR_FAILED') && !text.includes('events/stream')) {
          report.consoleErrors.push(text);
        }
      }
    });

    await installAdminApiFixtures(page);
    await page.goto(baseUrl + '/admin', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-admin-shell]').waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelectorAll('#business-kpis > article').length === 8);
    await page.waitForTimeout(180);

    // 1. Audit ALL 13 Admin pages at 1920x1080 (Light) and 1440x1000 (Dark)
    const matrix = [
      { theme: 'light', viewport: { width: 1920, height: 1080 }, pages: ADMIN_PAGES, captureAll: true },
      { theme: 'dark', viewport: { width: 1440, height: 1000 }, pages: ADMIN_PAGES, captureAll: false, captureSet: new Set(['overview', 'customers', 'plans', 'system-config', 'collection', 'measurement']) },
      { theme: 'light', viewport: { width: 768, height: 1000 }, pages: ['overview', 'customers', 'system-config', 'collection'], captureAll: false, captureSet: new Set(['overview']) },
      { theme: 'dark', viewport: { width: 390, height: 844 }, pages: ['overview', 'customers', 'plans', 'system-config', 'collection'], captureAll: false, captureSet: new Set(['overview', 'system-config']) },
    ];

    for (const pass of matrix) {
      await page.setViewportSize(pass.viewport);
      await page.evaluate((theme) => {
        document.documentElement.dataset.theme = theme;
        document.documentElement.dataset.bsTheme = theme;
        document.documentElement.classList.toggle('dark', theme === 'dark');
        const shell = document.querySelector('[data-admin-shell]');
        if (shell) {
          shell.dataset.theme = theme;
          shell.classList.toggle('dark', theme === 'dark');
        }
      }, pass.theme);

      for (const pageId of pass.pages) {
        await page.evaluate((id) => window.BrandTrackerAdmin && window.BrandTrackerAdmin.navigate(id), pageId);
        await page.locator(`section[data-admin-page="${pageId}"]`).waitFor({ state: 'visible' });
        await page.waitForTimeout(80);
        await settleLayout(page);

        const domRes = await runPageDomAudit(page, { pageId, theme: pass.theme, viewport: pass.viewport });
        let disabledRes = { checked: 0, violations: [] };
        if (pass.viewport.width >= 1440 && (pageId === 'customers' || pageId === 'system-config' || pageId === 'plans' || pageId === 'orders' || pageId === 'overview')) {
          disabledRes = await runDisabledHoverAudit(page, cdp, `${pageId}/${pass.theme}/${pass.viewport.width}`);
        }

        const allViolations = [...domRes.violations, ...disabledRes.violations];
        report.browserRuns.push({
          pageId,
          theme: pass.theme,
          viewport: `${pass.viewport.width}x${pass.viewport.height}`,
          metrics: { ...domRes.metrics, disabledChecked: disabledRes.checked },
          violations: allViolations,
        });

        const shouldShot = opts.screenshots && (pass.captureAll || (pass.captureSet && pass.captureSet.has(pageId)));
        if (shouldShot) {
          const shotName = `${pageId}-${pass.viewport.width}-${pass.theme}.png`;
          await page.screenshot({ path: path.join(opts.out, shotName), fullPage: false });
        }
      }
    }

    // Gate 6: Modal, Dropdown & Focus Restoration Checks
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
      document.documentElement.classList.remove('dark');
      const shell = document.querySelector('[data-admin-shell]');
      if (shell) {
        shell.dataset.theme = 'light';
        shell.classList.remove('dark');
      }
      window.BrandTrackerAdmin.navigate('overview');
    });
    await page.waitForTimeout(80);

    // 6a: Sidebar profile dropdown opens & closes on Escape
    const userBtn = page.locator('#bt-admin-sidebar .bt-v95-user-btn');
    await userBtn.click();
    const menuVisible = await page.locator('.bt-admin-user-menu').isVisible().catch(() => false);
    await page.keyboard.press('Escape');
    const menuClosed = !(await page.locator('.bt-admin-user-menu').isVisible().catch(() => false));
    report.modalChecks.push({
      name: 'sidebar-user-dropdown-escape',
      passed: menuVisible && menuClosed,
      detail: { menuVisible, menuClosed },
    });

    // 6b: Mobile drawer opens, close button >= 44px, Escape restores focus to trigger
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(80);
    const mobileTrigger = page.locator('.bt-v95-mobile-header button[aria-controls="bt-admin-sidebar"]').first();
    await mobileTrigger.click();
    await page.waitForTimeout(80);
    const closeBtn = page.locator('#bt-admin-sidebar .bt-admin-mobile-close-btn');
    const closeBox = await closeBtn.boundingBox().catch(() => null);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(60);
    const focusRestored = await mobileTrigger.evaluate((el) => el === document.activeElement).catch(() => false);
    report.modalChecks.push({
      name: 'mobile-drawer-close-and-focus-restore',
      passed: Boolean(closeBox && closeBox.width >= 44 && closeBox.height >= 44 && focusRestored),
      detail: { closeBox, focusRestored },
    });

  } finally {
    await browser.close();
    if (server) await new Promise((resolve) => server.close(resolve));
  }

  // Tally summary
  let errors = staticAudit.missing.length + report.pageErrors.length + report.consoleErrors.length;
  let warnings = 0;
  for (const run of report.browserRuns) {
    for (const v of run.violations) {
      if (v.severity === 'error') errors++;
      else warnings++;
    }
  }
  for (const mc of report.modalChecks) {
    if (!mc.passed) errors++;
  }

  report.summary = {
    staticMissingUtilities: staticAudit.missing.length,
    errors,
    warnings,
    passed: errors === 0,
  };

  const reportPath = path.join(opts.out, 'report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

  // Concise console summary grouped by gate/code
  const grouped = new Map();
  for (const run of report.browserRuns) {
    for (const v of run.violations) {
      const k = `[${v.severity.toUpperCase()}] ${v.gate}:${v.code}`;
      if (!grouped.has(k)) grouped.set(k, []);
      grouped.get(k).push(`${run.pageId}(${run.theme}/${run.viewport}): ${v.message}`);
    }
  }

  console.log('\n--- Browser QC Findings ---');
  if (grouped.size === 0 && report.pageErrors.length === 0 && report.consoleErrors.length === 0) {
    console.log('  (0 browser findings)');
  } else {
    for (const [key, items] of grouped.entries()) {
      console.log(`${key} (${items.length}x)`);
      for (const line of items.slice(0, 6)) console.log(`  - ${line}`);
      if (items.length > 6) console.log(`  ... +${items.length - 6} more`);
    }
  }
  if (report.pageErrors.length) console.log('Page errors:', report.pageErrors);
  if (report.consoleErrors.length) console.log('Console errors:', report.consoleErrors);
  for (const mc of report.modalChecks) {
    console.log(`[Gate 6 Modal] ${mc.name}: ${mc.passed ? 'PASS' : 'FAIL'}`, JSON.stringify(mc.detail));
  }

  console.log(`\nReport written to: ${path.relative(REPO_ROOT, reportPath)}`);
  console.log(`Summary: ${errors} errors, ${warnings} warnings -> ${report.summary.passed ? 'PASS' : 'FAIL'}\n`);

  if (opts.failOnError && !report.summary.passed) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
