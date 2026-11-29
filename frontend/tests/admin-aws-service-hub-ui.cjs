const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const getContrast = require('./fixtures/contrast.cjs');

const root = path.resolve(__dirname, '../public');
const out = path.resolve(__dirname, '../../artifacts/ui-check/aws-service-hub');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.json': 'application/json; charset=utf-8',
};

function createAwsHubState() {
  const services = [
    {
      id: 'aws-cloudfront-waf',
      category: 'edge-security',
      categoryLabel: 'Edge & Bảo mật',
      awsNode: 'Amazon CloudFront · AWS WAF · ALB',
      title: 'CloudFront CDN, AWS WAF & ALB Shield',
      subtitle: 'Bảo vệ tầng biên, HSTS, CSP và xác thực X-Origin-Verify giữa CloudFront và ALB.',
      iconClass: 'ki-shield-tick',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'Đang bảo vệ ALB ap-southeast-1 với WAF Managed Rules & Origin Verify.',
      metrics: ['WAF: Bật', 'Origin Secret: Chưa đặt'],
      fields: [
        { key: 'cloudFrontDomain', label: 'Tên miền CloudFront', type: 'text', value: 'd123brandtracker.cloudfront.net' },
        { key: 'wafWebAclArn', label: 'AWS WAF WebACL ARN', type: 'text', value: 'arn:aws:wafv2:ap-southeast-1:123456789012:regional/webacl/bt/1' },
        { key: 'requireOriginVerify', label: 'Bắt buộc header X-Origin-Verify', type: 'boolean', value: true },
        { key: 'originVerifySecret', label: 'Khóa bí mật X-Origin-Verify', type: 'secret', value: null, hasSecret: false, secretHint: null },
      ],
      canonicalJumpKind: 'security-policy',
      canonicalJumpLabel: 'Chính sách HTTP Security →',
      supportsProbe: true,
    },
    {
      id: 'aws-iam-kms-secrets',
      category: 'edge-security',
      categoryLabel: 'Edge & Bảo mật',
      awsNode: 'AWS IAM · KMS · Secrets Manager · CloudTrail',
      title: 'AWS IAM, KMS, Secrets Manager & CloudTrail',
      subtitle: 'Xác thực STS SigV4, khóa mã hóa KMS CMK và nhật ký kiểm toán CloudTrail.',
      iconClass: 'ki-key',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'IAM Task Role ap-southeast-1 sẵn sàng · CloudTrail Multi-Region ON.',
      metrics: ['Region: ap-southeast-1', 'CloudTrail: Bật'],
      fields: [
        { key: 'awsDefaultRegion', label: 'AWS Region mặc định', type: 'text', value: 'ap-southeast-1' },
        { key: 'kmsKeyArn', label: 'AWS KMS Key ARN', type: 'text', value: 'arn:aws:kms:ap-southeast-1:123456789012:key/bt-cmk' },
        { key: 'awsSecretAccessKey', label: 'AWS Secret Access Key (Fallback)', type: 'secret', value: null, hasSecret: false, secretHint: null },
      ],
      supportsProbe: true,
    },
    {
      id: 'oauth-identity',
      category: 'edge-security',
      categoryLabel: 'Edge & Bảo mật',
      awsNode: 'OAuth 2.0 PKCE · Google · GitHub',
      title: 'Đăng nhập OAuth 2.0 (Google & GitHub)',
      subtitle: 'Xác thực một chạm PKCE S256 cho người dùng doanh nghiệp.',
      iconClass: 'ki-security-user',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'Google OAuth: Sẵn sàng · GitHub OAuth: Sẵn sàng.',
      metrics: ['Google: ON', 'GitHub: ON'],
      fields: [],
      canonicalJumpKind: 'oauth-gateways',
      canonicalJumpLabel: 'Cấu hình OAuth Gateways →',
      supportsProbe: true,
    },
    {
      id: 'aws-ecs-hangfire',
      category: 'compute-crawl',
      categoryLabel: 'Compute & Crawl',
      awsNode: 'Amazon ECS Fargate · Hangfire Workers (AZ A/B)',
      title: 'ECS Fargate API & Hangfire Cron Orchestrator',
      subtitle: 'Điều phối 5 tiến trình định kỳ trên cụm ECS Fargate.',
      iconClass: 'ki-setting-3',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: '2 Hangfire Workers online · 5/5 tiến trình định kỳ đang bật.',
      metrics: ['Workers: 2', 'Cron: 5/5'],
      fields: [
        { key: 'cronScheduledCollectionsEnabled', label: 'Bật thu thập định kỳ', type: 'boolean', value: true },
        { key: 'cronEmailDispatchEnabled', label: 'Bật gửi Email hàng đợi', type: 'boolean', value: true },
      ],
      canonicalJumpKind: 'jobs-schedule',
      canonicalJumpLabel: 'Lịch Cron chi tiết →',
      supportsProbe: true,
    },
    {
      id: 'aws-ecs-crawl-cluster',
      category: 'compute-crawl',
      categoryLabel: 'Compute & Crawl',
      awsNode: 'ECS Fargate Crawl Primary (AZ A) & Backup (AZ B)',
      title: 'Cụm ECS Crawl Gateway Primary & Backup',
      subtitle: 'Tự động chuyển đổi dự phòng giữa Crawl Primary (AZ A) và Crawl Backup (AZ B).',
      iconClass: 'ki-cloud-download',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'Primary: http://crawl-primary.brandtracker.internal:8090 · Backup: Sẵn sàng.',
      metrics: ['Primary: Online', 'Backup: Standby'],
      fields: [
        { key: 'crawlPrimaryEndpoint', label: 'Endpoint Crawl Primary (AZ A)', type: 'text', value: 'http://crawl-primary.brandtracker.internal:8090' },
        { key: 'crawlBackupEndpoint', label: 'Endpoint Crawl Backup (AZ B)', type: 'text', value: 'http://crawl-backup.brandtracker.internal:8090' },
      ],
      canonicalJumpRoute: 'collection',
      canonicalJumpLabel: 'Mở Trung tâm Thu thập →',
      supportsProbe: true,
    },
    {
      id: 'native-social-sources',
      category: 'compute-crawl',
      categoryLabel: 'Compute & Crawl',
      awsNode: 'YouTube · Facebook · TikTok · Threads · Reddit · HN',
      title: '7 Nguồn Mạng Xã Hội & Diễn Đàn Công Khai',
      subtitle: 'Bật/tắt tức thì từng nền tảng thu thập và điều chỉnh nhịp độ truy vấn.',
      iconClass: 'ki-abstract-26',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: '7/7 nguồn đang mở · Giới hạn 12 req/phút.',
      metrics: ['Nguồn bật: 7/7', '12 req/phút'],
      fields: [
        { key: 'youTubeEnabled', label: 'Bật YouTube', type: 'boolean', value: true },
        { key: 'facebookEnabled', label: 'Bật Facebook', type: 'boolean', value: true },
        { key: 'tikTokEnabled', label: 'Bật TikTok', type: 'boolean', value: true },
      ],
      supportsProbe: true,
    },
    {
      id: 'aws-bedrock-ai',
      category: 'ai-nlp',
      categoryLabel: 'AI & NLP',
      awsNode: 'Amazon Bedrock · Claude Sonnet 4 · Titan Embed v2',
      title: 'Amazon Bedrock & Tổng hợp AI Đa Mô Hình',
      subtitle: 'Tổng hợp vấn đề thương hiệu kèm bằng chứng gốc và tạo vector ngữ nghĩa.',
      iconClass: 'ki-technology-4',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'Bedrock ap-southeast-1 (Claude Sonnet 4 + Titan Embed v2).',
      metrics: ['Bedrock: Ready', 'Prompt Cache: ON'],
      fields: [],
      canonicalJumpKind: 'providers',
      canonicalJumpLabel: 'Cấu hình Model & Guardrail →',
      supportsProbe: true,
    },
    {
      id: 'local-nlp-sidecars',
      category: 'ai-nlp',
      categoryLabel: 'AI & NLP',
      awsNode: 'ONNX INT8 Sidecar · E5 Semantic · Vector Cache',
      title: 'Phễu 0-Token: ONNX Sentiment, E5 & Bộ nhớ đệm Vector',
      subtitle: 'Quản lý container phụ phân loại cảm xúc ONNX INT8 và bộ nhớ đệm truy vấn Vector dùng chung.',
      iconClass: 'ki-artificial-intelligence',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'ONNX Sentiment: Online · E5 Semantic: Online · Cache: 42 hits.',
      metrics: ['ONNX: Online', 'Cache Hits: 42'],
      fields: [
        { key: 'sharedEmbeddingCacheEnabled', label: 'Bật Shared Vector Query Cache', type: 'boolean', value: true },
      ],
      supportsProbe: true,
    },
    {
      id: 'aws-rds-sqlserver',
      category: 'data-storage',
      categoryLabel: 'Database & S3',
      awsNode: 'RDS SQL Server Primary (AZ A) & Standby (AZ B)',
      title: 'Amazon RDS SQL Server & Chính sách Vòng đời Dữ liệu',
      subtitle: 'Cấu hình tìm kiếm toàn văn SQL Full-Text Search và chu kỳ sao lưu Multi-AZ.',
      iconClass: 'ki-data',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'Tìm kiếm: SQL Full-Text · Multi-AZ mục tiêu: Có · Backup 14 ngày.',
      metrics: ['Full-Text: ON', 'Backup: 14 ngày'],
      fields: [
        { key: 'sqlFullTextEnabled', label: 'Bật SQL Server Full-Text Search', type: 'boolean', value: true },
      ],
      supportsProbe: true,
    },
    {
      id: 'aws-s3-artifacts',
      category: 'data-storage',
      categoryLabel: 'Database & S3',
      awsNode: 'Amazon S3 · KMS SSE · Post Images & Exports',
      title: 'Amazon S3 Media, Snapshot & Artifact Store',
      subtitle: 'Chuyển đổi tức thì giữa Local Disk và Amazon S3 (ký SigV4 + mã hóa AWS KMS).',
      iconClass: 'ki-folder-up',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'Amazon S3: s3://brandtracker-prod-artifacts/brandtracker (ap-southeast-1) · 6 tệp',
      metrics: ['Backend: Amazon S3', 'Artifacts: 6'],
      fields: [
        {
          key: 'artifactProvider',
          label: 'Backend lưu trữ đối tượng',
          type: 'select',
          value: 'S3',
          options: [
            { value: 'Local', label: 'Local File System' },
            { value: 'S3', label: 'Amazon S3 (Production Multi-AZ)' },
          ],
        },
        { key: 's3Bucket', label: 'Tên Amazon S3 Bucket', type: 'text', value: 'brandtracker-prod-artifacts' },
      ],
      supportsProbe: true,
    },
    {
      id: 'aws-cloudwatch',
      category: 'monitoring-cost',
      categoryLabel: 'Giám sát & Chi phí',
      awsNode: 'Amazon CloudWatch Logs & Custom Metrics',
      title: 'Amazon CloudWatch Metrics & Log Telemetry',
      subtitle: 'Đẩy số liệu vận hành thực tế lên CloudWatch Namespace BrandTracker/Production.',
      iconClass: 'ki-chart-line-up-2',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'Namespace: BrandTracker/Production (ap-southeast-1) · EMF: Bật.',
      metrics: ['Namespace: BrandTracker/Production', 'EMF: ON'],
      fields: [
        { key: 'cloudWatchNamespace', label: 'CloudWatch Namespace', type: 'text', value: 'BrandTracker/Production' },
      ],
      supportsProbe: true,
    },
    {
      id: 'aws-sns-alerts',
      category: 'monitoring-cost',
      categoryLabel: 'Giám sát & Chi phí',
      awsNode: 'Amazon SNS Topic · Ops Webhook',
      title: 'Amazon SNS Cảnh Báo Vận Hành & Webhook',
      subtitle: 'Phát cảnh báo tức thì qua Amazon SNS Topic hoặc Slack/Teams/Discord Webhook.',
      iconClass: 'ki-notification-on',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'SNS Topic: arn:aws:sns:ap-southeast-1:123456789012:bt-alerts.',
      metrics: ['SNS: Ready', 'Webhook: ON'],
      fields: [
        { key: 'snsTopicArn', label: 'Amazon SNS Topic ARN', type: 'text', value: 'arn:aws:sns:ap-southeast-1:123456789012:bt-alerts' },
      ],
      supportsProbe: true,
    },
    {
      id: 'aws-budgets-guardrail',
      category: 'monitoring-cost',
      categoryLabel: 'Giám sát & Chi phí',
      awsNode: 'AWS Budgets · Real-Time AI Spend Circuit Breaker',
      title: 'AWS Budgets & Cầu Chì Ngân Sách AI Thời Gian Thực',
      subtitle: 'Tự động ngắt gọi AI trả phí khi chạm trần ngân sách ngày/tháng.',
      iconClass: 'ki-dollar',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'Chi tiêu tháng: 1.450.000 ₫ / 5.000.000 ₫ (29%) · Cầu chì cứng: Bật.',
      metrics: ['29% hạn mức tháng', 'Hard-Stop: ON'],
      fields: [
        { key: 'monthlyAiBudgetVnd', label: 'Trần chi phí AI tháng (VNĐ)', type: 'number', value: 5000000, min: 0, max: 500000000 },
      ],
      supportsProbe: true,
    },
    {
      id: 'aws-ses-email',
      category: 'email-billing',
      categoryLabel: 'Email & Thanh toán',
      awsNode: 'Amazon SES v2 HTTPS API · SMTP',
      title: 'Amazon SES v2 & Transactional Email',
      subtitle: 'Gửi email biên lai thanh toán, khôi phục mật khẩu và thông báo hệ thống.',
      iconClass: 'ki-sms',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'Amazon SES v2 HTTPS (ap-southeast-1) · Từ: noreply@brandtracker.vn.',
      metrics: ['Mode: SES HTTPS', 'Queue: 0'],
      fields: [
        { key: 'emailFromAddress', label: 'Địa chỉ Email gửi đi', type: 'text', value: 'noreply@brandtracker.vn' },
      ],
      supportsProbe: true,
    },
    {
      id: 'commercial-billing',
      category: 'email-billing',
      categoryLabel: 'Email & Thanh toán',
      awsNode: 'VietQR SePay · VNPay HMAC-SHA512',
      title: 'Cổng Thanh Toán Thương Mại (SePay & VNPay)',
      subtitle: 'Điều khiển bật/tắt mua gói dịch vụ, đối soát chuyển khoản tự động VietQR SePay và VNPay.',
      iconClass: 'ki-wallet',
      enabled: true,
      ready: true,
      state: 'Ready',
      summary: 'Checkout: Mở · SePay VietQR: Sẵn sàng · 2 gói đang mở bán.',
      metrics: ['SePay: Ready', '2 gói active'],
      fields: [],
      canonicalJumpRoute: 'plans',
      canonicalJumpLabel: 'Quản lý Gói & Cổng thanh toán →',
      supportsProbe: true,
    },
  ];

  const recommendations = [
    {
      id: 'rec-multi-az-rds-s3-endpoint',
      serviceName: 'Multi-AZ RDS Standby, Private DB Subnets & S3 Gateway VPC Endpoint',
      category: 'Hạ tầng & Chi phí mạng',
      priority: 'P0 - Trọng yếu',
      status: 'IaC Ready',
      currentGap: 'Bản mẫu cũ thiếu Subnet DB cô lập và tốn phí NAT Gateway khi đẩy S3.',
      proposedBenefit: 'Tự động failover RDS không mất dữ liệu và miễn 100% cước NAT Gateway tới Amazon S3.',
      cloudFormationRef: 'PrivateDbSubnetA/B · S3VpcEndpoint · MultiAZ=true',
    },
    {
      id: 'rec-ecs-crawl-ha-failover',
      serviceName: 'Cụm ECS Fargate Crawl Primary (AZ A) & Crawl Backup (AZ B) qua AWS Cloud Map',
      category: 'Độ sẵn sàng thu thập',
      priority: 'P0 - Trọng yếu',
      status: 'IaC Ready',
      currentGap: 'Chưa khai báo cụm ECS Crawl Primary/Backup tách biệt trong IaC.',
      proposedBenefit: 'Tự động chuyển sang Crawl Backup ở AZ B khi Primary bị giới hạn băng thông.',
      cloudFormationRef: 'CrawlPrimaryService · CrawlBackupService · ServiceDiscoveryNamespace',
    },
    {
      id: 'rec-cloudfront-waf-origin-lock',
      serviceName: 'Amazon CloudFront CDN + AWS WAF + Khóa X-Origin-Verify tới ALB',
      category: 'Bảo mật tầng biên',
      priority: 'P0 - Trọng yếu',
      status: 'IaC Ready',
      currentGap: 'ALB công khai có thể bị quét trực tiếp nếu bỏ qua CloudFront.',
      proposedBenefit: 'Chặn 100% truy cập vòng qua CDN/WAF và giảm tải tài nguyên tĩnh.',
      cloudFormationRef: 'CloudFrontDistribution · OriginVerifySecret · WebAcl',
    },
    {
      id: 'rec-cloudtrail-budgets-ses',
      serviceName: 'AWS CloudTrail Multi-Region, AWS Budgets & Amazon SES v2 HTTPS',
      category: 'Quản trị, Chi phí & Email',
      priority: 'P1 - Vận hành thương mại',
      status: 'IaC Ready',
      currentGap: 'Chưa có CloudTrail, AWS Budgets tự động và SES HTTPS không cần mở cổng SMTP.',
      proposedBenefit: 'Lưu vết kiểm toán KMS, cảnh báo vượt 80%/100% ngân sách và gửi email qua HTTPS 443.',
      cloudFormationRef: 'AuditTrail · MonthlyCostBudget · AwsSesHttpEmailTransport',
    },
    {
      id: 'rec-elasticache-valkey',
      serviceName: 'Amazon ElastiCache Serverless (Valkey / Redis)',
      category: 'Hiệu năng Đa bản sao',
      priority: 'P1 - Khuyến nghị mở rộng',
      status: 'Recommended',
      currentGap: 'Vector Query Cache và bộ đếm giới hạn tốc độ đang nằm trong RAM từng task ECS.',
      proposedBenefit: 'Đồng bộ tức thì cấu hình, giảm 40–65% chi phí gọi Embedding lặp lại và hỗ trợ SignalR Backplane.',
      cloudFormationRef: 'AWS::ElastiCache::ServerlessCache (Engine: valkey)',
    },
    {
      id: 'rec-sqs-dlq-xray-backup',
      serviceName: 'Amazon SQS + DLQ, AWS Backup Vault (EFS + RDS) & OpenTelemetry X-Ray',
      category: 'Chịu tải đột biến & DR',
      priority: 'P2 - Quy mô lớn',
      status: 'Recommended',
      currentGap: 'Hàng đợi thu thập đột biến polling trực tiếp trên SQL Server và EFS DataProtection cần sao lưu tự động.',
      proposedBenefit: 'Hấp thụ hàng chục nghìn tác vụ crawl mà không gây nghẽn khóa RDS và truy vết toàn trình qua X-Ray.',
      cloudFormationRef: 'AWS::SQS::Queue · AWS::Backup::BackupPlan · AWS Distro for OpenTelemetry',
    },
  ];

  function buildPayload(revision, storedArtifacts) {
    const enabledServices = services.filter((s) => s.enabled).length;
    const readyServices = services.filter((s) => s.enabled && s.ready).length;
    const attentionServices = services.filter((s) => s.enabled && !s.ready).length;
    return {
      asOfUtc: '2026-11-29T08:00:00Z',
      revision,
      summary: {
        totalServices: services.length,
        enabledServices,
        readyServices,
        attentionServices,
        dailyAiSpendVnd: 48000,
        monthlyAiSpendVnd: 1450000,
        monthlyAiBudgetVnd: 5000000,
        storedArtifacts,
      },
      services: structuredClone(services),
      recommendations: structuredClone(recommendations),
    };
  }

  let revision = 1;
  let storedArtifacts = 6;

  return {
    read: () => buildPayload(revision, storedArtifacts),
    toggle: (id, enabled) => {
      const svc = services.find((s) => s.id === id);
      assert.ok(svc, `Unknown service ${id}`);
      svc.enabled = Boolean(enabled);
      svc.state = svc.enabled ? (svc.ready ? 'Ready' : 'Warning') : 'Disabled';
      revision++;
      return buildPayload(revision, storedArtifacts);
    },
    save: (id, body) => {
      const svc = services.find((s) => s.id === id);
      assert.ok(svc, `Unknown service ${id}`);
      svc.enabled = Boolean(body.enabled);
      for (const f of svc.fields) {
        if (f.type === 'secret') {
          if (Array.isArray(body.clearSecrets) && body.clearSecrets.includes(f.key)) {
            f.hasSecret = false;
            f.secretHint = null;
          } else if (body.secrets && typeof body.secrets[f.key] === 'string' && body.secrets[f.key].length > 0) {
            const raw = body.secrets[f.key];
            f.hasSecret = true;
            f.secretHint = `${raw.slice(0, 3)}••••${raw.slice(-4)}`;
          }
        } else if (body.values && f.key in body.values) {
          f.value = body.values[f.key];
        }
      }
      svc.state = svc.enabled ? 'Ready' : 'Disabled';
      revision++;
      return buildPayload(revision, storedArtifacts);
    },
    snapshot: () => {
      storedArtifacts++;
      return {
        id: 'snap-20261129-01',
        storageBackend: 'Amazon S3',
        objectKey: 'brandtracker/snapshots/aws-hub-rev-' + revision + '.json',
      };
    },
  };
}

(async () => {
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    let relPath = pathname;
    if (pathname === '/admin' || (pathname.startsWith('/admin/') && !path.extname(pathname))) {
      relPath = '/admin/index.html';
    } else if (!path.extname(pathname)) {
      relPath = '/index.html';
    }
    const file = path.resolve(root, '.' + relPath);
    if (!file.startsWith(root + path.sep) && file !== path.join(root, 'index.html')) {
      res.writeHead(404).end();
      return;
    }
    fs.readFile(file, (err, buf) => {
      if (err) {
        res.writeHead(404).end();
        return;
      }
      res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
      res.end(buf);
    });
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      reducedMotion: 'reduce',
    });
    const errors = [];
    const writes = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(12000);

    const hubState = createAwsHubState();

    await page.route('**/api/**', async (route) => {
      const req = route.request();
      const p = new URL(req.url()).pathname;
      if (p === '/api/events/stream') return route.abort();

      if (req.method() !== 'GET') {
        writes.push({ method: req.method(), path: p, body: req.postDataJSON?.() ?? null });
      }

      if (p === '/api/account/me') {
        return route.fulfill({
          json: {
            enabled: true,
            realtimeEnabled: false,
            user: { id: 'admin-1', name: 'Quản trị Kiến trúc AWS', email: 'aws-admin@brandtracker.vn', role: 'Admin' },
            entitlement: { plan: 'Admin', used: 2, limit: 999 },
          },
        });
      }
      if (p === '/api/account/csrf') return route.fulfill({ json: { token: 'csrf-aws-hub' } });
      if (p === '/api/admin/overview') {
        return route.fulfill({
          json: {
            customers: 64,
            activeSubscriptions: 28,
            collectedVnd: 24900000,
            pendingOrders: 1,
            collectedThisMonthVnd: 8900000,
            paymentsToReview: 0,
            searchesThisMonth: 410,
            crawlBacklog: 0,
            sepayConfigured: true,
            vnpayConfigured: true,
            checkoutEnabled: true,
            registrationEnabled: true,
          },
        });
      }
      if (p === '/api/admin/analytics/studio') {
        return route.fulfill({
          json: {
            rangeDays: 30,
            granularity: 'day',
            series: [
              { bucketUtc: '2026-11-28T00:00:00Z', label: '28/11', grossRevenueVnd: 990000, paidOrders: 2, newCustomers: 3, searches: 24, activeCrawls: 4 },
              { bucketUtc: '2026-11-29T00:00:00Z', label: '29/11', grossRevenueVnd: 1490000, paidOrders: 3, newCustomers: 5, searches: 31, activeCrawls: 5 },
            ],
            totals: { grossRevenueVnd: 2480000, paidOrders: 5, newCustomers: 8, searches: 55 },
            planMix: [{ planName: 'Pro Intelligence', orders: 5, revenueVnd: 2480000 }],
            funnel: { visitors: 120, signups: 8, checkouts: 6, paid: 5 },
          },
        });
      }
      if (p === '/api/admin/system-config') {
        return route.fulfill({
          json: {
            groups: [
              {
                kind: 'providers',
                title: 'Nhà cung cấp AI & Mô hình',
                description: 'Cấu hình AWS Bedrock, OpenAI hoặc Gemini.',
                applyMode: 'NextOperation',
                status: 'Available',
                revision: 3,
                hash: 'prov-3',
                fields: [{ key: 'extractionProvider', label: 'Nhà cung cấp AI', type: 'select', value: 'Bedrock', options: [{ value: 'Bedrock', label: 'Amazon Bedrock' }] }],
                history: [],
              },
            ],
          },
        });
      }
      if (p === '/api/admin/aws-services' && req.method() === 'GET') {
        return route.fulfill({ json: hubState.read() });
      }
      const toggleMatch = p.match(/^\/api\/admin\/aws-services\/([^/]+)\/toggle$/);
      if (toggleMatch && req.method() === 'POST') {
        return route.fulfill({ json: hubState.toggle(toggleMatch[1], req.postDataJSON().enabled) });
      }
      const probeMatch = p.match(/^\/api\/admin\/aws-services\/([^/]+)\/probe$/);
      if (probeMatch && req.method() === 'POST') {
        return route.fulfill({
          json: {
            ok: true,
            serviceId: probeMatch[1],
            latencyMs: 38,
            message: `Kết nối ${probeMatch[1]} tại ap-southeast-1 phản hồi tốt (HTTP 200 SigV4).`,
          },
        });
      }
      const saveMatch = p.match(/^\/api\/admin\/aws-services\/([^/]+)$/);
      if (saveMatch && req.method() === 'PUT') {
        return route.fulfill({ json: hubState.save(saveMatch[1], req.postDataJSON()) });
      }
      if (p === '/api/admin/artifacts/snapshot' && req.method() === 'POST') {
        return route.fulfill({ json: hubState.snapshot() });
      }
      return route.fulfill({ json: [] });
    });

    fs.mkdirSync(out, { recursive: true });

    // 1. Direct route alias /admin/cloud opens AWS Service Hub inside Metronic v9.5 shell
    await page.goto(`${base}/admin/cloud`);
    const hubRoot = page.locator('#aws-service-hub-root');
    await hubRoot.waitFor({ state: 'visible' });
    assert.equal(await page.locator('#system-config details').count(), 0, 'Zero <details> inside #system-config');
    assert.equal(await hubRoot.locator('[data-service-card]').count(), 15, 'All 15 AWS & System services must render');

    // Verify all 15 Keenicon glyphs resolve to real font content (none blank!)
    const missingGlyphs = await hubRoot.evaluate((el) => {
      const bad = [];
      for (const card of el.querySelectorAll('[data-service-card]')) {
        const icon = card.querySelector('i.ki-filled');
        const content = icon ? getComputedStyle(icon, '::before').content : 'none';
        if (!content || content === 'none' || content === '""') {
          bad.push(card.getAttribute('data-service-card'));
        }
      }
      return bad;
    });
    assert.deepEqual(missingGlyphs, [], 'Every AWS & System service hexagon badge must render a valid Keenicon glyph');

    await page.screenshot({ path: path.join(out, '01-aws-hub-1920-light.png') });

    // 2. Navigate to Overview and verify #bt-overview-open-aws CTA jumps straight back to AWS Service Hub
    await page.evaluate(() => window.BrandTrackerAdmin.navigate('overview'));
    const overviewBtn = page.locator('#bt-overview-open-aws');
    await overviewBtn.waitFor({ state: 'visible' });
    await overviewBtn.click();
    await hubRoot.waitFor({ state: 'visible' });
    assert.equal(
      await page.locator('#bt-tab-aws-service-hub').getAttribute('aria-selected'),
      'true',
      'Overview AWS button must focus aws-service-hub tab',
    );

    // 3. Test 1-click kt-switch toggle (native-social-sources ON -> OFF -> ON)
    const socialCard = hubRoot.locator('[data-service-card="native-social-sources"]');
    const socialSwitch = socialCard.locator('input.kt-switch');
    assert.equal(await socialSwitch.isChecked(), true);
    await socialSwitch.click();
    await page.waitForFunction(
      () => document.querySelector('[data-service-card="native-social-sources"] [data-slot="badge"]')?.textContent?.trim() === 'Đang tắt',
    );
    assert.match(await hubRoot.innerText(), /14 \/ 15/);
    await socialSwitch.click();
    await page.waitForFunction(
      () => document.querySelector('[data-service-card="native-social-sources"] [data-slot="badge"]')?.textContent?.trim() === 'Sẵn sàng',
    );

    // 4. Test 1-click Live Probe on CloudFront & WAF
    const cfCard = hubRoot.locator('[data-service-card="aws-cloudfront-waf"]');
    await cfCard.getByRole('button', { name: 'Kiểm tra', exact: true }).click();
    await cfCard.getByText(/phản hồi tốt \(HTTP 200 SigV4\)/).waitFor({ state: 'visible' });

    // 5. Open accessible <dialog> Configuration Modal, verify anti-autofill attributes, save encrypted secret & restore focus
    const configBtn = cfCard.getByRole('button', { name: 'Cấu hình', exact: true });
    await configBtn.click();
    const dialog = page.locator('#bt-aws-service-config-dialog');
    await dialog.waitFor({ state: 'visible' });

    const pwAudit = await dialog.locator('input[type="password"]').evaluate((pw) => ({
      hasForm: Boolean(pw.form),
      formAutoComplete: pw.form?.getAttribute('autocomplete'),
      autoComplete: pw.getAttribute('autocomplete'),
      lpignore: pw.getAttribute('data-lpignore'),
      onePassIgnore: pw.getAttribute('data-1p-ignore'),
    }));
    assert.deepEqual(pwAudit, {
      hasForm: true,
      formAutoComplete: 'off',
      autoComplete: 'new-password',
      lpignore: 'true',
      onePassIgnore: 'true',
    });

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({ path: path.join(out, '03-aws-config-modal-1440-light.png') });

    const superSecret = 'cf-origin-verify-prod-secret-9988';
    await dialog.locator('input[type="password"]').fill(superSecret);
    await dialog.getByLabel('Tên miền CloudFront').fill('cdn.brandtracker.vn');
    await dialog.getByRole('button', { name: 'Lưu & Áp dụng trực tiếp' }).click();
    await page.waitForFunction(() => !document.getElementById('bt-aws-service-config-dialog')?.hasAttribute('open'));

    // Raw secret must NEVER appear anywhere in rendered DOM
    assert.doesNotMatch(await page.locator('body').innerText(), new RegExp(superSecret));
    const saveWrite = writes.find((w) => w.method === 'PUT' && w.path === '/api/admin/aws-services/aws-cloudfront-waf');
    assert.ok(saveWrite, 'PUT /api/admin/aws-services/aws-cloudfront-waf must be sent');
    assert.equal(saveWrite.body.values.cloudFrontDomain, 'cdn.brandtracker.vn');
    assert.equal(saveWrite.body.secrets.originVerifySecret, superSecret);

    // Re-open modal in Dark Mode, verify masked hint & Escape focus restoration
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
      document.documentElement.classList.add('dark');
      document.querySelector('[data-admin-shell]').dataset.theme = 'dark';
    });
    await page.waitForTimeout(60);
    await page.screenshot({ path: path.join(out, '02-aws-hub-1440-dark.png') });

    await configBtn.click();
    await dialog.waitFor({ state: 'visible' });
    assert.match(await dialog.innerText(), /Đã lưu khóa \(cf-••••9988\)/);
    await page.screenshot({ path: path.join(out, '04-aws-config-modal-1440-dark.png') });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('bt-aws-service-config-dialog')?.hasAttribute('open'));
    assert.equal(
      await configBtn.evaluate((el) => el === document.activeElement),
      true,
      'Escape must restore focus to the Cấu hình button that opened the dialog',
    );

    // 6. Switch back to Light Mode, test Snapshot to S3, Category Filter, Search, and Architecture Recommendations Tab
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
      document.documentElement.classList.remove('dark');
      document.querySelector('[data-admin-shell]').dataset.theme = 'light';
    });
    await hubRoot.getByRole('button', { name: 'Lưu Snapshot' }).click();
    await hubRoot.getByText(/Đã lưu bản chụp kiến trúc vào Amazon S3/).waitFor({ state: 'visible' });

    await hubRoot.getByRole('button', { name: 'AI & NLP', exact: true }).click();
    assert.equal(await hubRoot.locator('[data-service-card]').count(), 2);
    await hubRoot.getByRole('button', { name: 'Tất cả dịch vụ', exact: true }).click();

    const searchBox = hubRoot.getByLabel('Tìm nhanh dịch vụ AWS hoặc hệ thống');
    await searchBox.fill('SES v2');
    assert.equal(await hubRoot.locator('[data-service-card]').count(), 1);
    await hubRoot.getByRole('button', { name: 'Xóa từ khóa lọc' }).click();
    assert.equal(await hubRoot.locator('[data-service-card]').count(), 15);

    // Tab 2: Architecture Expansion Matrix (6 recommendations)
    await hubRoot.getByRole('tab', { name: /2\. Đề xuất Mở rộng Kiến trúc Production/ }).click();
    await hubRoot.getByText('Amazon ElastiCache Serverless (Valkey / Redis)').waitFor({ state: 'visible' });
    assert.ok(await getContrast(hubRoot.locator('[data-slot="badge"]').first()) >= 4.5, 'Recommendation badge WCAG AA contrast');
    await page.screenshot({ path: path.join(out, '05-aws-recommendations-1440-light.png') });

    // 7. Mobile 390x844 responsive check (zero horizontal overflow)
    await hubRoot.getByRole('tab', { name: /1\. Dịch vụ AWS & Hệ thống/ }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(80);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
      false,
      'Zero horizontal overflow at 390x844 mobile viewport',
    );
    await page.screenshot({ path: path.join(out, '06-aws-hub-390-mobile.png') });

    assert.deepEqual(errors, []);
    console.log('PASS admin-aws-service-hub-ui: 15 services, Keenicon glyphs, live toggle, SigV4 probe, encrypted secret modal, S3 snapshot, 6 architecture recommendations, Light/Dark & 1920/1440/390 checks');
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
