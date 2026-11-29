// End-to-end Playwright UI suite for Configurable Business Plan Seats, Invite-Link Onboarding,
// Granular RBAC Matrix, Header Workspace Switcher, and Dual-Mode Collaborative Kanban (/admin, /pricing, /account, /crm).
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const playwright = require('../../tools/native-search/node_modules/playwright');
const analyticsFixture = require('./fixtures/admin-analytics.cjs');

const root = path.resolve(__dirname, '../public');
const screenshots = path.resolve(__dirname, '../../artifacts/ui-check/business-team-kanban');

async function main() {
  await fs.mkdir(screenshots, { recursive: true });
  const mime = {
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.html': 'text/html',
    '.svg': 'image/svg+xml',
    '.json': 'application/json',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf'
  };

  const server = http.createServer(async (request, response) => {
    const name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + (path.extname(name) ? name : '/index.html'));
    if (!file.startsWith(root + path.sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      response.setHeader('content-type', mime[path.extname(file)] || 'application/octet-stream');
      response.end(await fs.readFile(file));
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;

  let activeActor = 'admin'; // 'admin' | 'owner' | 'guest' | 'staff'
  const wsId = 'aaaaaaaa-1111-4111-8111-111111111111';
  const personalWsId = 'bbbbbbbb-2222-4222-8222-222222222222';
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const staffId = '22222222-2222-4222-8222-222222222222';
  const brandId = '33333333-3333-4333-8333-333333333333';
  const caseId = '44444444-4444-4444-8444-444444444444';
  const task1Id = '55555555-5555-4555-8555-555555555555';
  const task2Id = '66666666-6666-4666-8666-666666666666';

  const ALL_PERMS = [
    'kanban.tasks.own', 'kanban.cases.manage', 'crm.cases.resolve',
    'evidence.read', 'evidence.curate', 'analysis.run',
    'collection.manual', 'collection.schedule', 'brands.identity',
    'workspace.members', 'workspace.billing'
  ];

  let businessPlan = {
    id: 'plan-biz-1',
    name: 'Business Đội Ngũ',
    planTier: 'Business',
    priceVnd: 899000,
    durationDays: 30,
    searchLimit: 500,
    includedSeats: 5,
    maxSeats: 50,
    extraSeatPriceVnd: 99000,
    published: true,
    description: 'Không gian làm việc nhóm từ 5 nhân sự dùng chung hạn mức và Kanban.'
  };

  const invites = [];
  const members = [
    {
      userId: ownerId,
      email: 'owner@brand.vn',
      name: 'Nguyễn Chủ Doanh Nghiệp',
      role: 'Owner',
      status: 'Active',
      permissions: ALL_PERMS,
      hasCustomPermissions: false,
      brandScopeMode: 'All',
      brandIds: [],
      quotaCapPerPeriod: null,
      quotaUsedInPeriod: 42,
      revision: 1,
      joinedUtc: '2026-11-20T08:00:00Z',
      isOwner: true
    }
  ];

  const tasks = [
    {
      id: task1Id,
      caseId,
      caseTitle: 'Khách phản ánh phí ẩn EC2 Nat Gateway',
      caseStage: 'InProgress',
      issueKey: 'AWS-1',
      brandId,
      brandName: 'AWS Vietnam',
      title: 'Soạn hướng dẫn tối ưu VPC Endpoint giảm phí Nat Gateway',
      notes: 'Đối chiếu số liệu 24 bình luận YouTube',
      status: 'InProgress',
      priority: 'High',
      sortOrder: 1,
      dueDate: '2026-12-05',
      assigneeUserId: staffId,
      assigneeName: 'Trần Nhân Sự Kanban',
      revision: 1,
      createdUtc: '2026-11-27T09:00:00Z',
      updatedUtc: '2026-11-28T01:00:00Z',
      completedUtc: null,
      commentCount: 1
    },
    {
      id: task2Id,
      caseId,
      caseTitle: 'Khách phản ánh phí ẩn EC2 Nat Gateway',
      caseStage: 'InProgress',
      issueKey: 'AWS-1',
      brandId,
      brandName: 'AWS Vietnam',
      title: 'Cập nhật bảng giá minh bạch trên trang chủ',
      notes: '',
      status: 'Todo',
      priority: 'Critical',
      sortOrder: 2,
      dueDate: '2026-12-08',
      assigneeUserId: null,
      assigneeName: '',
      revision: 1,
      createdUtc: '2026-11-27T10:00:00Z',
      updatedUtc: '2026-11-28T01:00:00Z',
      completedUtc: null,
      commentCount: 0
    }
  ];

  const caseRecord = {
    id: caseId,
    issueKey: 'AWS-1',
    brandId,
    brandName: 'AWS Vietnam',
    brandKind: 'Business',
    assigneeUserId: ownerId,
    assigneeName: 'Nguyễn Chủ Doanh Nghiệp',
    reporterUserId: ownerId,
    reporterName: 'Nguyễn Chủ Doanh Nghiệp',
    title: 'Khách phản ánh phí ẩn EC2 Nat Gateway',
    description: 'Người dùng phản hồi chi phí truyền dữ liệu qua NAT Gateway cao bất ngờ.',
    stage: 'InProgress',
    priority: 'High',
    dueDate: '2026-12-10',
    resolution: '',
    revision: 2,
    createdUtc: '2026-11-27T08:00:00Z',
    updatedUtc: '2026-11-28T01:00:00Z',
    resolvedUtc: null,
    actionCount: 2,
    doneActions: 0,
    evidenceCount: 1,
    commentCount: 1
  };

  const activities = [
    {
      id: '77777777-7777-4777-8777-777777777777',
      caseId,
      kind: 'BrandCaseCreated',
      summary: 'Khởi tạo hồ sơ vấn đề AWS-1',
      createdUtc: '2026-11-27T08:00:00Z',
      actorName: 'Nguyễn Chủ Doanh Nghiệp',
      actorUserId: ownerId,
      actionId: null,
      mentions: ''
    }
  ];

  let staffSelectedWs = wsId;
  const capturedAdminPlanSaves = [];
  const capturedComments = [];

  function buildMePayload() {
    if (activeActor === 'guest') {
      return { enabled: true, realtimeEnabled: false, user: null };
    }
    if (activeActor === 'admin') {
      const choices = [{ id: wsId, name: 'Không gian Quản trị', role: 'Owner', isOwner: true, isActive: true }];
      return {
        enabled: true,
        realtimeEnabled: false,
        user: { id: '99999999-9999-4999-8999-999999999999', name: 'Quản trị hệ thống', email: 'admin@brand.vn', role: 'Admin' },
        entitlement: { plan: 'Admin', used: 0, limit: 9999, end: '2026-12-25T00:00:00Z' },
        activeWorkspace: { id: wsId, name: 'Không gian Quản trị', role: 'Owner', isOwner: true, permissions: ALL_PERMS, brandScopeMode: 'All', allowedBrandIds: [], quotaCapPerPeriod: null, quotaUsedByActor: 0, workspaces: choices },
        workspaces: choices
      };
    }
    if (activeActor === 'owner') {
      const choices = [{ id: wsId, name: 'AWS Vietnam Team', role: 'Owner', isOwner: true, isActive: true }];
      return {
        enabled: true,
        realtimeEnabled: false,
        user: { id: ownerId, name: 'Nguyễn Chủ Doanh Nghiệp', email: 'owner@brand.vn', role: 'Member' },
        entitlement: {
          orderId: 'ord-biz-1',
          plan: businessPlan.name,
          planTier: 'Business',
          used: 42,
          limit: businessPlan.searchLimit,
          start: '2026-11-25T00:00:00Z',
          end: '2026-12-25T00:00:00Z'
        },
        activeWorkspace: {
          id: wsId,
          name: 'AWS Vietnam Team',
          role: 'Owner',
          isOwner: true,
          permissions: ALL_PERMS,
          brandScopeMode: 'All',
          allowedBrandIds: [],
          quotaCapPerPeriod: null,
          quotaUsedByActor: 42,
          workspaces: choices
        },
        workspaces: choices
      };
    }
    // staff (Kanban-only Responder)
    const staffMember = members.find((m) => m.userId === staffId) || {
      role: 'Responder',
      permissions: ['kanban.tasks.own', 'evidence.read']
    };
    const inShared = staffSelectedWs === wsId;
    const choices = [
      { id: wsId, name: 'AWS Vietnam Team', role: staffMember.role, isOwner: false, isActive: inShared },
      { id: personalWsId, name: 'Không gian cá nhân Trần Nhân Sự', role: 'Owner', isOwner: true, isActive: !inShared }
    ];
    return {
      enabled: true,
      realtimeEnabled: false,
      user: { id: staffId, name: 'Trần Nhân Sự Kanban', email: 'staff@brand.vn', role: 'Member' },
      entitlement: {
        orderId: inShared ? 'ord-biz-1' : null,
        plan: inShared ? businessPlan.name : 'Miễn phí',
        planTier: inShared ? 'Business' : 'Personal',
        used: inShared ? 42 : 0,
        limit: inShared ? businessPlan.searchLimit : 5,
        start: '2026-11-25T00:00:00Z',
        end: '2026-12-25T00:00:00Z'
      },
      activeWorkspace: {
        id: inShared ? wsId : personalWsId,
        name: inShared ? 'AWS Vietnam Team' : 'Không gian cá nhân Trần Nhân Sự',
        role: inShared ? staffMember.role : 'Owner',
        isOwner: !inShared,
        permissions: inShared ? staffMember.permissions : ALL_PERMS,
        brandScopeMode: 'All',
        allowedBrandIds: [],
        quotaCapPerPeriod: inShared ? 80 : null,
        quotaUsedByActor: inShared ? 5 : 0,
        workspaces: choices
      },
      workspaces: choices
    };
  }

  const browser = await playwright.chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.stack || String(err)));

    await page.route('**/api/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const p = url.pathname;
      const method = req.method();

      if (p === '/api/account/me') return route.fulfill({ json: buildMePayload() });
      if (p === '/api/account/csrf') return route.fulfill({ json: { token: 'csrf-team-test' } });
      if (p === '/api/account/notifications') return route.fulfill({ json: { items: [], unreadCount: 0 } });
      if (p === '/api/status') return route.fulfill({ json: { sources: [], intelligence: { configured: false } } });
      if (p === '/api/search') return route.fulfill({ json: { items: [], total: 0 } });
      if (p === '/api/research/communities') return route.fulfill({ json: { items: [] } });
      if (p === '/api/research/history') return route.fulfill({ json: { items: [], total: 0 } });
      if (p === '/api/billing/subscription') {
        const me = buildMePayload();
        const ent = me.entitlement || { plan: 'Free', used: 0, limit: 5, end: '2026-12-25T00:00:00Z' };
        return route.fulfill({ json: { current: ent, remaining: Math.max(0, ent.limit - ent.used), upcomingCount: 0, upcoming: [] } });
      }
      if (p === '/api/billing/orders' && method === 'GET') {
        return route.fulfill({ json: [] });
      }
      if (p === '/api/billing/plans') {
        return route.fulfill({
          json: {
            plans: [
              { id: 'plan-starter', name: 'Cá nhân Cơ bản', planTier: 'Personal', priceVnd: 199000, durationDays: 30, searchLimit: 60, includedSeats: 1, maxSeats: 1, extraSeatPriceVnd: 0, published: true, description: 'Gói cá nhân 1 người dùng.' },
              businessPlan
            ],
            proposals: [],
            freeSearchLimit: 5,
            checkoutEnabled: true
          }
        });
      }
      if (p === '/api/admin/overview') {
        return route.fulfill({
          json: {
            customers: 12,
            activeSubscriptions: 4,
            collectedVnd: 3596000,
            pendingOrders: 0,
            collectedThisMonthVnd: 3596000,
            paymentsToReview: 0,
            searchesThisMonth: 42,
            crawlBacklog: 0,
            checkoutEnabled: true,
            paymentConfigured: true,
            registrationEnabled: true
          }
        });
      }
      if (p === '/api/admin/users' || p === '/api/admin/orders' || p === '/api/admin/payments') {
        return route.fulfill({ json: { items: [], total: 0, confirmedGrossVnd: 0 } });
      }
      if (p === '/api/admin/business/health') {
        return route.fulfill({ json: { collectedVnd: 0, discountVnd: 0, converted: 0, registered: 1, renewedPeriods: 0, renewalEligiblePeriods: 0, chargedActions: 0, refundedActions: 0, cachedAnswers: 0, answerRuns: 0, costStatus: 'OK', readiness: { paymentConfigured: true, checkoutEnabled: true, emailReady: false, publishedPlans: 2 } } });
      }
      if (p === '/api/admin/business/research-metrics') {
        return route.fulfill({ json: { configuredRateEstimateVnd: null, unknownCostRuns: 0, sampledRuns: 0, inputTokens: 0, outputTokens: 0, incompleteRuns: 0, cacheRuns: 0, refundedRuns: 0, quality: { ratedAnswers: 0, eligibleAnswers: 0, usefulAmongRatedPercent: null, usefulAnswers: 0, partialAnswers: 0, notUsefulAnswers: 0, responsePercent: null, excludedRatings: 0, reasons: [] }, items: [] } });
      }
      if (p === '/api/admin/business/provider-calls') return route.fulfill({ json: { total: 0, items: [], nextOffset: null, capped: false } });
      if (p === '/api/admin/notifications') return route.fulfill({ json: { ready: false, pending: 0, uncertain: 0, items: [] } });
      if (p === '/api/admin/system-config') return route.fulfill({ json: { groups: [] } });
      if (p === '/api/admin/analytics/studio') return route.fulfill({ json: analyticsFixture() });
      if (p === '/api/admin/plans') {
        if (method === 'POST') {
          const body = req.postDataJSON();
          capturedAdminPlanSaves.push(body);
          businessPlan = { id: 'plan-biz-2', ...businessPlan, ...body };
          return route.fulfill({ json: businessPlan });
        }
        return route.fulfill({ json: [businessPlan] });
      }
      if (p === `/api/workspaces/${wsId}/team` && method === 'GET') {
        const totalSeats = businessPlan.includedSeats + 1;
        return route.fulfill({
          json: {
            workspaceId: wsId,
            workspaceName: 'AWS Vietnam Team',
            workspaceRevision: 1,
            actorRole: activeActor === 'owner' ? 'Owner' : 'Responder',
            isOwner: activeActor === 'owner',
            actorPermissions: activeActor === 'owner' ? ALL_PERMS : ['kanban.tasks.own', 'evidence.read'],
            seats: {
              usedSeats: members.length,
              totalSeats,
              includedSeats: businessPlan.includedSeats,
              addonSeats: 1,
              maxSeats: businessPlan.maxSeats,
              extraSeatPriceVnd: businessPlan.extraSeatPriceVnd,
              planTier: 'Business',
              planName: businessPlan.name,
              periodEndsUtc: '2026-12-25T00:00:00Z',
              canInvite: members.length < totalSeats,
              canBuyAddonSeats: totalSeats < businessPlan.maxSeats
            },
            quotaPool: {
              used: 42,
              limit: businessPlan.searchLimit,
              remaining: businessPlan.searchLimit - 42,
              periodStartUtc: '2026-11-25T00:00:00Z',
              periodEndUtc: '2026-12-25T00:00:00Z'
            },
            members,
            invites,
            brands: [{ id: brandId, name: 'AWS Vietnam', kind: 'Business' }]
          }
        });
      }
      if (p === `/api/workspaces/${wsId}/invites` && method === 'POST') {
        const body = req.postDataJSON();
        const token = 'inv_tok_business_test_2026_secure_token';
        const inv = {
          id: '88888888-8888-4888-8888-888888888888',
          role: body.role || 'Responder',
          permissions: body.permissions || ['kanban.tasks.own', 'evidence.read'],
          brandScopeMode: body.brandScopeMode || 'All',
          brandIds: body.brandIds || [],
          quotaCapPerPeriod: body.quotaCapPerPeriod ?? null,
          maxUses: 1,
          usedCount: 0,
          note: body.note || '',
          expiresUtc: '2026-12-05T00:00:00Z',
          createdUtc: '2026-11-28T02:00:00Z'
        };
        invites.push(inv);
        return route.fulfill({ json: { invite: inv, token, invitePath: `/account?invite=${token}` } });
      }
      if (p === '/api/billing/seats/quote' && method === 'POST') {
        const body = req.postDataJSON();
        const seatsToAdd = Number(body.seatsToAdd || 1);
        return route.fulfill({
          json: {
            seatsToAdd,
            extraSeatPriceVnd: businessPlan.extraSeatPriceVnd,
            remainingDays: 27,
            planDurationDays: 30,
            currentSeats: businessPlan.includedSeats + 1,
            maxSeats: businessPlan.maxSeats,
            amountVnd: Math.round((seatsToAdd * businessPlan.extraSeatPriceVnd * 27) / 30),
            endsUtc: '2026-12-25T00:00:00Z'
          }
        });
      }
      if (p.startsWith('/api/account/invites/') && !p.endsWith('/accept') && method === 'GET') {
        return route.fulfill({
          json: {
            valid: true,
            expired: false,
            workspaceName: 'AWS Vietnam Team',
            inviterName: 'Nguyễn Chủ Doanh Nghiệp',
            role: invites[0]?.role || 'Responder',
            permissions: invites[0]?.permissions || ['kanban.tasks.own', 'evidence.read'],
            note: invites[0]?.note || 'Phụ trách xử lý đầu việc Kanban AWS',
            expiresUtc: '2026-12-05T00:00:00Z'
          }
        });
      }
      if (p.endsWith('/accept') && method === 'POST') {
        activeActor = 'staff';
        staffSelectedWs = wsId;
        if (!members.some((m) => m.userId === staffId)) {
          members.push({
            userId: staffId,
            email: 'staff@brand.vn',
            name: 'Trần Nhân Sự Kanban',
            role: invites[0]?.role || 'Responder',
            status: 'Active',
            permissions: invites[0]?.permissions || ['kanban.tasks.own', 'evidence.read'],
            hasCustomPermissions: false,
            brandScopeMode: 'All',
            brandIds: [],
            quotaCapPerPeriod: invites[0]?.quotaCapPerPeriod ?? 80,
            quotaUsedInPeriod: 5,
            revision: 1,
            joinedUtc: '2026-11-28T02:00:00Z',
            isOwner: false
          });
        }
        invites.length = 0;
        return route.fulfill({ json: { workspaceId: wsId, workspaceName: 'AWS Vietnam Team', role: 'Responder' } });
      }
      if (p === '/api/account/workspaces/select' && method === 'POST') {
        const body = req.postDataJSON();
        staffSelectedWs = body.workspaceId;
        return route.fulfill({ json: { activeWorkspaceId: staffSelectedWs } });
      }
      if (p === '/api/crm/brands') {
        return route.fulfill({
          json: [{ id: brandId, name: 'AWS Vietnam', kind: 'Business', website: 'https://aws.amazon.com', description: 'Đám mây doanh nghiệp', openCases: 1, revision: 1 }]
        });
      }
      if (p === '/api/crm/cases' && method === 'GET') {
        const assigneeFilter = url.searchParams.get('assignee');
        let items = [caseRecord];
        if (assigneeFilter === 'me' && activeActor === 'staff') items = [];
        if (assigneeFilter === 'unassigned') items = [];
        return route.fulfill({
          json: {
            items,
            total: items.length,
            offset: 0,
            limit: 25,
            summary: { openCases: 1, overdueActions: 0, resolvedCases: 2, totalBrands: 1, asOfDate: '2026-11-28', timeZone: 'Asia/Ho_Chi_Minh' }
          }
        });
      }
      if (p === '/api/crm/tasks' && method === 'GET') {
        const assigneeFilter = url.searchParams.get('assignee');
        let filtered = tasks.slice();
        if (assigneeFilter === 'me') {
          const myId = activeActor === 'owner' ? ownerId : staffId;
          filtered = filtered.filter((t) => t.assigneeUserId === myId);
        } else if (assigneeFilter === 'unassigned') {
          filtered = filtered.filter((t) => !t.assigneeUserId);
        } else if (assigneeFilter) {
          filtered = filtered.filter((t) => t.assigneeUserId === assigneeFilter);
        }
        const me = buildMePayload();
        return route.fulfill({
          json: {
            items: filtered,
            total: filtered.length,
            members: members.map((m) => ({ userId: m.userId, name: m.name, email: m.email, role: m.role })),
            actorPermissions: me.activeWorkspace?.permissions || [],
            actorUserId: me.user?.id,
            workspaceName: 'AWS Vietnam Team'
          }
        });
      }
      if (p === `/api/crm/cases/${caseId}` && method === 'GET') {
        return route.fulfill({
          json: {
            record: caseRecord,
            brand: { id: brandId, name: 'AWS Vietnam', kind: 'Business', website: 'https://aws.amazon.com' },
            actions: tasks,
            evidence: [],
            activity: activities
          }
        });
      }
      if (p === `/api/crm/cases/${caseId}/actions/${task1Id}` && method === 'PUT') {
        const body = req.postDataJSON();
        tasks[0] = { ...tasks[0], status: body.status, revision: tasks[0].revision + 1 };
        return route.fulfill({ json: tasks[0] });
      }
      if (p.startsWith(`/api/crm/cases/${caseId}/comments/`) && method === 'PUT') {
        const body = req.postDataJSON();
        capturedComments.push(body);
        activities.unshift({
          id: '99999999-1234-4123-8123-123456789012',
          caseId,
          kind: 'Comment',
          summary: body.body,
          createdUtc: '2026-11-28T02:15:00Z',
          actorName: 'Trần Nhân Sự Kanban',
          actorUserId: staffId,
          actionId: body.actionId,
          mentions: (body.mentionUserIds || []).join(',')
        });
        return route.fulfill({ json: activities[0] });
      }
      return route.fulfill({ json: [] });
    });

    // 1. ADMIN: Configure Business Plan seat count (5 -> 8 seats), max seats (60), extra seat price (89000)
    await page.goto(origin + '/#admin');
    await page.waitForFunction(() => document.querySelector('[data-page=admin]')?.dataset.adminReady === 'true');
    await page.evaluate(() => window.BrandTrackerAdmin.navigate('plans'));
    const planForm = page.locator('#plan-form');
    await planForm.waitFor();
    await planForm.locator('#plan-tier-select').selectOption('Business');
    assert.equal(await planForm.locator('#plan-business-fields').isHidden(), false, 'Business seat fields visible when Business tier selected');
    await planForm.locator('[name="name"]').fill('Business Đội Ngũ 8 Ghế');
    await planForm.locator('[name="description"]').fill('Không gian làm việc nhóm 8 nhân sự dùng chung hạn mức và Kanban.');
    await planForm.locator('[name="priceVnd"]').fill('990000');
    await planForm.locator('[name="durationDays"]').fill('30');
    await planForm.locator('[name="searchLimit"]').fill('600');
    await planForm.locator('[name="includedSeats"]').fill('8');
    await planForm.locator('[name="maxSeats"]').fill('60');
    await planForm.locator('[name="extraSeatPriceVnd"]').fill('89000');
    await planForm.locator('[name="published"]').check();
    await planForm.getByRole('button', { name: 'Lưu gói', exact: true }).click();
    await page.locator('#admin-plans').getByText('Business Đội Ngũ 8 Ghế', { exact: false }).waitFor();
    assert.equal(capturedAdminPlanSaves.length, 1);
    assert.equal(capturedAdminPlanSaves[0].planTier, 'Business');
    assert.equal(capturedAdminPlanSaves[0].includedSeats, 8);
    assert.equal(capturedAdminPlanSaves[0].maxSeats, 60);
    assert.equal(capturedAdminPlanSaves[0].extraSeatPriceVnd, 89000);

    // 2. PRICING: Verify Business Team plan & seat add-on transparency
    activeActor = 'owner';
    await page.goto(origin + '/pricing');
    await page.waitForFunction(() => document.querySelector('#demo10-pricing-page')?.textContent.includes('Business Đội Ngũ 8 Ghế'));
    await page.waitForFunction(() => document.querySelector('#demo10-pricing-page')?.textContent.includes('8 thành viên'));

    // 3. OWNER: Open /account -> Đội ngũ & Phân quyền -> Create Invite Link ONLY + Check Prorated Seat Add-on Modal
    await page.goto(origin + '/account');
    const teamTabBtn = page.locator('[data-acct-tab="team"]');
    await teamTabBtn.waitFor();
    await teamTabBtn.click();
    await page.locator('#bt-open-invite-link-modal').waitFor();
    await page.screenshot({ path: path.join(screenshots, '01-account-team-hub-light.png'), fullPage: true });

    async function checkTeamDialog(dialog, name, submitLabel, dismissLabel = 'Đóng') {
      for (const [width, height, theme] of [[1440, 1000, 'light'], [1440, 1000, 'dark'], [390, 844, 'light'], [390, 844, 'dark']]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(t => {
          document.documentElement.dataset.theme = t;
          document.documentElement.setAttribute('data-bs-theme', t);
        }, theme);
        const dismiss = dialog.getByRole('button', { name: dismissLabel, exact: true });
        const submit = dialog.getByRole('button', { name: submitLabel });
        for (const button of [dismiss, submit]) {
          const bounds = await button.boundingBox();
          assert.ok(await button.evaluate(el => parseFloat(getComputedStyle(el).borderRadius) >= 6), 'Actions use rounded Metronic buttons');
          assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= height, 'Actions remain within the viewport');
          if (width === 390) assert.ok(bounds.width >= 44 && bounds.height >= 44, 'Mobile actions have 44px hit targets');
        }
        assert.ok(await dismiss.evaluate(el => parseFloat(getComputedStyle(el).borderTopWidth) >= 1), 'Secondary action has a visible boundary');
        if (width === 390) assert.ok(Math.abs((await submit.boundingBox()).y - (await dismiss.boundingBox()).y) < 1, 'Footer actions fit one row on mobile');
        const close = dialog.getByRole('button', { name: 'Đóng hộp thoại' });
        const closeBox = await close.boundingBox();
        assert.ok(closeBox.y >= 0 && closeBox.y + closeBox.height <= height, 'Close icon remains within the viewport');
        if (width === 390) assert.ok(closeBox.width >= 44 && closeBox.height >= 44, 'Mobile close icon has a 44px hit target');
        assert.equal(await dialog.locator('.bt-team-dialog-body').evaluate(el => el.scrollWidth > el.clientWidth), false);
        await dialog.screenshot({ path: path.join(screenshots, `${name}-${width}-${theme}.png`) });
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.evaluate(() => {
        document.documentElement.dataset.theme = 'light';
        document.documentElement.setAttribute('data-bs-theme', 'light');
      });
    }

    // Open Prorated Seat Add-on Modal & check live quote
    await page.getByRole('button', { name: '+ Mua thêm ghế' }).click();
    const addonDlg = page.locator('#bt-addon-seats-modal[open]');
    await addonDlg.waitFor();
    await page.waitForFunction(() => document.querySelector('#bt-addon-seats-modal')?.textContent.includes('27/30 ngày còn lại'));
    await checkTeamDialog(addonDlg, 'seat-dialog', /Tạo đơn thanh toán/);
    await addonDlg.getByRole('button', { name: 'Đóng hộp thoại' }).click();
    await addonDlg.waitFor({ state: 'hidden' });

    // Open Invite-Link RBAC Modal (Confirm NO manual password/email account creation inputs exist!)
    await page.locator('#bt-open-invite-link-modal').click();
    const invDialog = page.locator('#bt-invite-modal[open]');
    await invDialog.waitFor();
    await checkTeamDialog(invDialog, 'invite-dialog', 'Tạo link mời ngay');
    assert.equal(await invDialog.locator('input[type="password"]').count(), 0, 'Invite modal must NOT create employee passwords');
    await invDialog.locator('select[name="role"]').selectOption('Responder');
    await invDialog.locator('input[placeholder*="dùng chung bể"]').fill('80');
    await invDialog.locator('input[placeholder*="ghi chú nội bộ"]').fill('Phụ trách xử lý đầu việc Kanban AWS');
    await page.screenshot({ path: path.join(screenshots, '02-invite-link-rbac-modal.png') });
    await invDialog.getByRole('button', { name: 'Tạo link mời ngay' }).click();
    await page.waitForFunction(() => document.querySelector('#bt-account-team-hub')?.textContent.includes('/account?invite=inv_tok_business_test_2026_secure_token'));
    const generatedLink = origin + '/account?invite=inv_tok_business_test_2026_secure_token';

    // 4. GUEST STAFF: Click Invite Link -> See Invitation Banner -> Sign In / Accept Seat
    activeActor = 'guest';
    await page.goto(generatedLink);
    await page.waitForFunction(() => document.querySelector('#bt-auth-invite-banner')?.textContent.includes('AWS Vietnam Team'));

    // Staff signed in -> clicks 'Nhận ghế & Mở Không gian →' -> lands on /crm
    activeActor = 'staff';
    await page.goto(generatedLink);
    const acceptBtn = page.getByRole('button', { name: /Nhận ghế & Mở Không gian/ });
    await acceptBtn.waitFor();
    await acceptBtn.click();
    await page.waitForFunction(() => window.location.pathname === '/crm' || document.body.dataset.studioPage === 'crm');

    // 5. STAFF RESPONDER (Kanban-Only RBAC): Header Workspace Switcher + Sidebar RBAC hiding + 4-Column Task Kanban
    await page.locator('#bt-header-ws-switcher .bt-header-ws-select').waitFor();
    const collectNavHidden = await page.evaluate(() => {
      const el = document.querySelector('[data-nav="collect"]');
      const wrap = el?.closest('.menu-item') || el;
      return wrap ? wrap.hidden : true;
    });
    assert.equal(collectNavHidden, true, 'Kanban-only Responder should not see manual collection nav item');

    // Switch to 4-Column Task Kanban ('Đầu việc')
    await page.getByRole('radio', { name: 'Đầu việc' }).click();
    await page.locator('#crm-tasks-container [data-slot="kanban"]').waitFor();
    assert.ok(await page.evaluate(() => document.querySelector('#crm-tasks-container').textContent.includes('AWS-1')));
    await page.screenshot({ path: path.join(screenshots, '03-crm-task-kanban-light.png'), fullPage: true });

    // Filter by '@me' (Việc của tôi) -> only task1 assigned to Trần Nhân Sự Kanban remains
    await page.getByRole('button', { name: 'Việc của tôi (@me)' }).click();
    await page.waitForFunction(() => document.querySelectorAll('#crm-tasks-container .crm-card').length === 1);

    // Enable Swimlane grouping by Assignee
    await page.locator('#crm-swimlane-select').selectOption('assignee');
    await page.locator('#crm-tasks-container .bt-kanban-swimlane').first().waitFor();

    // Move task1 from InProgress -> InReview ('Chờ duyệt')
    const taskStageSel = page.getByLabel('Chuyển trạng thái đầu việc: ' + tasks[0].title);
    await taskStageSel.selectOption('InReview');
    await page.waitForFunction(() => {
      const col = document.querySelector('#crm-tasks-container [data-slot="kanban-column"][data-value="InReview"]');
      return col && col.querySelectorAll('.crm-card').length === 1;
    });

    // Dark mode screenshot check on Task Kanban
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
      document.documentElement.setAttribute('data-bs-theme', 'dark');
    });
    await page.screenshot({ path: path.join(screenshots, '04-crm-task-kanban-dark.png'), fullPage: true });

    // Open Task card -> Inspector opens -> Go to Activity tab -> @mention Owner on specific sub-task
    await page.locator('#crm-tasks-container .crm-card').first().click();
    await page.locator('#crm-inspector-title').waitFor();
    await page.locator('#crm-insp-tab-activity').click();
    await page.locator('#crm-note-action-id').selectOption(task1Id);
    await page.locator('#crm-case-inspector').getByRole('button', { name: '@Nguyễn Chủ Doanh Nghiệp' }).click();
    await page.locator('#crm-note-body').fill('@Nguyễn Chủ Doanh Nghiệp Em đã đẩy đầu việc sang cột Chờ duyệt, nhờ anh kiểm tra!');
    await page.locator('#crm-submit-note-btn').click();
    await page.waitForFunction(() => document.querySelector('#crm-case-inspector .crm-timeline')?.textContent.includes('Em đã đẩy đầu việc sang cột Chờ duyệt'));
    assert.equal(capturedComments.length, 1);
    assert.equal(capturedComments[0].actionId, task1Id);
    assert.deepEqual(capturedComments[0].mentionUserIds, [ownerId]);

    activeActor = 'owner';
    await page.goto(origin + '/account');
    await teamTabBtn.click();
    await page.getByRole('button', { name: 'Phân quyền cho Trần Nhân Sự Kanban' }).click();
    const permissionsDialog = page.locator('#bt-member-rbac-modal[open]');
    await permissionsDialog.waitFor();
    await checkTeamDialog(permissionsDialog, 'member-dialog', 'Lưu phân quyền', 'Hủy');
    await permissionsDialog.getByRole('button', { name: 'Hủy', exact: true }).click();
    await permissionsDialog.waitFor({ state: 'hidden' });

    assert.deepEqual(errors, [], 'Zero browser page errors across Admin, Pricing, Invite, RBAC & Task Kanban');
    console.log('PASS Business Team Seats, Invite-Link Onboarding, Granular RBAC, Header Switcher & 4-Column Task Kanban E2E!');
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
