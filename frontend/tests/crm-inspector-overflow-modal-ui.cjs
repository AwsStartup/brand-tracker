// CRM Case Inspector tab overflow (fade + "···") & dense-data blur preview -> full <dialog> modal E2E.
const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');

const assets = path.resolve(__dirname, '../public');
const out = path.resolve(__dirname, '../../artifacts/ui-check/crm-inspector-overflow');

const brandId = '11111111-1111-1111-1111-111111111111';
const caseId = '22222222-2222-2222-2222-222222222222';
const assignee = { userId: 'u1', name: 'Nguyễn Hoàng Anh Minh', role: 'Owner' };
const longDesc = [
  'Khách hàng phản ánh nhiều lần không liên hệ được tổng đài CSKH trong giờ cao điểm và chậm phản hồi phiếu khiếu nại qua email/chat.',
  'Ghi nhận 14 bình luận độc lập trong tuần qua tại YouTube, Facebook và Reddit đề cập thời gian chờ vượt 25 phút và tình trạng chatbot lặp lại câu trả lời mẫu.',
  'Cần rà soát định tuyến nhánh gọi khẩn cấp, thiết lập cơ chế gọi lại tự động (callback) trong vòng 2 giờ và cập nhật trạng thái xử lý theo thời gian thực qua SMS/Zalo.'
].join('\n\n');

const actions = Array.from({ length: 12 }, (_, i) => ({
  id: `act-${i + 1}`,
  title: `Bước xử lý #${i + 1}: ${i === 0 ? 'Kích hoạt danh sách gọi lại ưu tiên 24h' : i === 1 ? 'Bổ sung nhánh chuyển thẳng tổng đài viên' : 'Kiểm tra chất lượng phản hồi theo ca trực'}`,
  notes: `Ghi chú chi tiết thực thi cho đầu việc #${i + 1}.`,
  status: i < 2 ? 'Done' : i < 5 ? 'InProgress' : 'Todo',
  priority: i < 3 ? 'High' : 'Normal',
  dueDate: '2026-12-05',
  sortOrder: i,
  revision: 1
}));

const evidence = Array.from({ length: 6 }, (_, i) => ({
  id: `ev-${i + 1}`,
  title: `Bằng chứng phản ánh khách hàng #${i + 1}`,
  url: `https://example.test/feedback/${i + 1}`,
  note: `Trích dẫn thực tế từ thảo luận cộng đồng #${i + 1}.`,
  revision: 1
}));

const activity = Array.from({ length: 14 }, (_, i) => ({
  id: `log-${i + 1}`,
  kind: i % 2 === 0 ? 'Comment' : 'CaseUpdated',
  actorName: i % 2 === 0 ? 'Quản lý CSKH' : 'Hệ thống CRM',
  summary: `Cập nhật tiến độ xử lý bước #${i + 1} cho hồ sơ tổng đài CSKH.`,
  createdUtc: `2026-11-${String(15 + (i % 14)).padStart(2, '0')}T08:30:00Z`
}));

const caseSummary = {
  id: caseId,
  issueKey: 'AWS-5',
  brandId,
  brandName: 'aws',
  brandKind: 'Business',
  title: 'Khó liên hệ tổng đài CSKH, máy bận hoặc phản hồi khiếu nại chậm',
  description: longDesc,
  stage: 'New',
  priority: 'Low',
  assigneeUserId: assignee.userId,
  assigneeName: assignee.name,
  dueDate: null,
  updatedUtc: '2026-11-29T06:27:00Z',
  actionCount: actions.length,
  doneActions: 2,
  evidenceCount: evidence.length,
  revision: 1
};

(async () => {
  await fs.mkdir(out, { recursive: true });
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const rel = pathname === '/' || !path.extname(pathname) ? '/index.html' : pathname;
    const file = path.resolve(assets, '.' + rel);
    if (!file.startsWith(assets + path.sep)) { res.writeHead(403).end(); return; }
    try {
      const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
      res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
      res.end(await fs.readFile(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  const errors = [];

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/**', async (route) => {
      const p = new URL(route.request().url()).pathname;
      if (p === '/api/account/me' || p === '/api/auth/session') {
        const choices = [{ id: 'ws-1', name: 'AWS Team', role: 'Owner', isOwner: true, isActive: true }];
        return route.fulfill({
          json: {
            enabled: true,
            realtimeEnabled: false,
            user: { id: 'u1', name: 'Test User', email: 'user@brandtracker.local', role: 'Member' },
            entitlement: { plan: 'Business', planTier: 'Business', used: 2, limit: 500, end: '2026-12-25T00:00:00Z' },
            activeWorkspace: { id: 'ws-1', name: 'AWS Team', role: 'Owner', isOwner: true, permissions: ['crm.manage', 'kanban.cases.all', 'kanban.tasks.all'], workspaces: choices },
            workspaces: choices
          }
        });
      }
      if (p === '/api/account/csrf') return route.fulfill({ json: { token: 'csrf-insp-test' } });
      if (p === '/api/account/notifications') return route.fulfill({ json: { items: [], unreadCount: 0 } });
      if (p === '/api/billing/subscription') {
        return route.fulfill({ json: { current: { plan: 'Business', used: 2, limit: 500, end: '2026-12-25T00:00:00Z' }, remaining: 498, upcomingCount: 0, upcoming: [] } });
      }
      if (p === '/api/billing/orders') return route.fulfill({ json: [] });
      if (p === '/api/crm/tasks') {
        return route.fulfill({ json: { items: [], total: 0, members: [assignee], actorPermissions: ['crm.manage', 'kanban.cases.all', 'kanban.tasks.all'], actorUserId: 'u1', workspaceName: 'AWS Team' } });
      }
      if (p === '/api/crm/summary') {
        return route.fulfill({ json: { openCases: 6, overdueActions: 0, resolvedCases: 0, totalBrands: 2, asOfDate: '2026-11-29', timeZone: 'Asia/Ho_Chi_Minh' } });
      }
      if (p === '/api/crm/brands') {
        return route.fulfill({ json: [{ id: brandId, name: 'aws', kind: 'Business', website: 'https://aws.amazon.com', openCases: 6 }] });
      }
      if (p === '/api/crm/cases') {
        return route.fulfill({
          json: {
            total: 1,
            offset: 0,
            limit: 25,
            items: [caseSummary],
            summary: { openCases: 6, overdueActions: 0, resolvedCases: 0, totalBrands: 2, asOfDate: '2026-11-29', timeZone: 'Asia/Ho_Chi_Minh' }
          }
        });
      }
      if (p === `/api/crm/cases/${caseId}`) {
        return route.fulfill({
          json: {
            record: caseSummary,
            brand: { id: brandId, name: 'aws', kind: 'Business', website: 'https://aws.amazon.com', description: 'Hạ tầng đám mây.' },
            actions,
            evidence,
            activity
          }
        });
      }
      if (p === '/api/workspaces') return route.fulfill({ json: [] });
      return route.fulfill({ json: {} });
    });

    await page.goto(origin + '/crm', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Mở chi tiết vấn đề: ' + caseSummary.title }).click();
    await page.locator('#crm-inspector-title').waitFor();

    // The editor must use each whole grid column, including for long assignee labels.
    const edit = page.locator('#crm-case-inspector').getByRole('button', { name: 'Chỉnh sửa', exact: true });
    await edit.click();
    const editor = page.locator('#crm-case-dialog[open]');
    const stage = editor.getByLabel('Giai đoạn');
    const priority = editor.getByLabel('Mức độ ưu tiên');
    const owner = editor.getByLabel('Người phụ trách');
    const due = editor.getByLabel('Hạn xử lý');
    const editorBody = editor.locator('.crm-dialog-body');
    await owner.waitFor();
    assert.equal(await owner.inputValue(), assignee.userId);
    await due.fill('2026-12-05');
    assert.equal(await due.inputValue(), '2026-12-05');
    await stage.selectOption('Resolved');
    await editor.locator('#crm-c-resolution').waitFor({ state: 'visible' });
    for (const [width, height, theme] of [[1440, 1000, 'light'], [1440, 1000, 'dark'], [390, 844, 'light'], [390, 844, 'dark']]) {
      const mobile = width === 390;
      await page.setViewportSize({ width, height });
      await page.evaluate(t => {
        document.documentElement.dataset.theme = t;
        document.documentElement.setAttribute('data-bs-theme', t);
      }, theme);
      const [stageBox, priorityBox, ownerBox, dueBox, titleBox, submitBox] = await Promise.all(
        [stage, priority, owner, due, editor.getByLabel('Tiêu đề vấn đề'), editor.locator('#crm-c-submit')].map(field => field.boundingBox())
      );
      await editor.screenshot({ path: path.join(out, `case-editor-${width}-${theme}.png`) });
      assert.ok(Math.abs(stageBox.x - titleBox.x) < 1, 'First column aligns with full-width fields');
      assert.ok(Math.abs(priorityBox.x + priorityBox.width - (titleBox.x + titleBox.width)) < 1, 'Second column fills the available width');
      for (const box of [stageBox, priorityBox, ownerBox, dueBox]) {
        assert.ok(Math.abs(box.width - stageBox.width) < 1, 'Select and date fields use equally wide columns');
        assert.ok(box.height >= (mobile ? 44 : 40), 'Controls meet the size requirement');
      }
      assert.ok(mobile ? priorityBox.y > stageBox.y : Math.abs(priorityBox.y - stageBox.y) < 1, 'Paired fields stack on mobile and align on desktop');
      assert.ok(submitBox.y >= 0 && submitBox.y + submitBox.height <= height, 'Submit remains within the viewport');
      assert.equal(await editorBody.evaluate(el => el.scrollWidth > el.clientWidth), false, 'Form has no horizontal overflow');
      const ownerSelect = await owner.evaluate(el => {
        const style = getComputedStyle(el);
        const context = document.createElement('canvas').getContext('2d');
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        return {
          available: el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
          textWidth: context.measureText(el.selectedOptions[0].text).width,
          hasArrow: style.backgroundImage !== 'none'
        };
      });
      assert.ok(ownerSelect.hasArrow && ownerSelect.available >= ownerSelect.textWidth, 'Long assignee label and dropdown arrow have room');
    }
    await page.setViewportSize({ width: 390, height: 640 });
    await editor.locator('#crm-c-resolution').fill('Phương án xử lý trong bộ dữ liệu mô phỏng.');
    assert.ok(await editorBody.evaluate(el => el.scrollTop > 0), 'Long editor scrolls inside the dialog on shorter screens');
    await stage.selectOption('New');
    await editor.locator('#crm-c-resolution').waitFor({ state: 'hidden' });
    await page.keyboard.press('Escape');
    await editor.waitFor({ state: 'hidden' });
    assert.equal(await edit.evaluate(el => document.activeElement === el), true, 'Closing restores focus to the editor opener');
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
      document.documentElement.setAttribute('data-bs-theme', 'light');
    });

    // 1. Verify tab bar NEVER shrinks vertically or gets sliced by a native scrollbar
    const tabMetrics = await page.evaluate(() => {
      const wrap = document.querySelector('#crm-case-inspector .crm-inspector-tabs-wrap');
      const tabs = document.querySelector('#crm-case-inspector .crm-inspector-tabs');
      const tabEls = [...document.querySelectorAll('#crm-case-inspector .crm-inspector-tab')];
      const moreBtn = document.querySelector('#crm-case-inspector .crm-inspector-tabs-more');
      const wrapRect = wrap.getBoundingClientRect();
      const tabsRect = tabs.getBoundingClientRect();
      return {
        wrapHeight: Math.round(wrapRect.height),
        tabsHeight: Math.round(tabsRect.height),
        minTabHeight: Math.min(...tabEls.map((t) => Math.round(t.getBoundingClientRect().height))),
        verticalClip: tabs.scrollHeight > tabs.clientHeight + 2,
        overflowing: wrap.classList.contains('is-overflowing'),
        moreVisible: moreBtn && !moreBtn.hidden
      };
    });
    assert.ok(tabMetrics.wrapHeight >= 40, `Tab bar must not be vertically squished: ${JSON.stringify(tabMetrics)}`);
    assert.ok(tabMetrics.minTabHeight >= 38, `Tab buttons must stay full height: ${JSON.stringify(tabMetrics)}`);
    assert.equal(tabMetrics.verticalClip, false, `Tab bar must never vertically clip text: ${JSON.stringify(tabMetrics)}`);

    // Verify long description shows fade preview + "Xem thêm mô tả"
    const descMoreBtn = page.locator('#crm-case-inspector .crm-fade-more-btn', { hasText: 'Xem thêm mô tả' });
    await descMoreBtn.waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(out, '01-inspector-dense-overview-light.png') });

    // 2. Switch to Actions tab -> verify 4 visible + blurred tail + "Xem thêm (+8 hành động)"
    await page.locator('#crm-insp-tab-actions').click();
    assert.equal(await page.locator('#crm-case-inspector .crm-action-list .crm-action-item').count(), 4);
    const actMoreBtn = page.locator('#crm-case-inspector .crm-fade-more-btn', { hasText: 'Xem thêm (+8 hành động)' });
    await actMoreBtn.waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(out, '02-inspector-dense-actions-fade-light.png') });

    // 3. Click "Xem thêm (+8 hành động)" -> opens spacious full-view <dialog> modal with ALL 12 actions & zero duplicate DOM IDs
    await actMoreBtn.click();
    const modal = page.locator('#crm-case-detail-modal[open]');
    await modal.waitFor();
    assert.equal(await modal.locator('.crm-action-list .crm-action-item').count(), 12, 'Modal must display all 12 actions without truncation');
    const dupIds = await page.evaluate(() => {
      const seen = new Set();
      const dups = [];
      document.querySelectorAll('[id]').forEach((el) => {
        if (seen.has(el.id)) dups.push(el.id);
        seen.add(el.id);
      });
      return dups;
    });
    assert.deepEqual(dupIds, [], `Zero duplicate DOM IDs when modal is open: ${dupIds.join(', ')}`);
    await page.screenshot({ path: path.join(out, '03-case-detail-modal-light.png') });

    // Switch to Overview tab inside modal -> verify full description without truncation
    await modal.locator('#crm-modal-tab-overview').click();
    assert.equal(await modal.locator('.crm-fade-preview').count(), 0, 'Modal should show full untruncated description');
    assert.ok((await modal.locator('.crm-desc-text').innerText()).includes('SMS/Zalo'));

    // Dark mode modal check
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
      document.documentElement.setAttribute('data-bs-theme', 'dark');
    });
    await modal.locator('#crm-modal-tab-activity').click();
    assert.equal(await modal.locator('.crm-timeline-item').count(), 14, 'Modal must display all 14 activity logs');
    await page.screenshot({ path: path.join(out, '04-case-detail-modal-dark.png') });

    // Close modal via close button
    await modal.getByRole('button', { name: 'Đóng hộp thoại chi tiết' }).click();
    await modal.waitFor({ state: 'hidden' });

    // 4. Narrow / Mobile viewport (390x844 Light): verify tab overflow triggers "..." button and opens modal cleanly
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
      document.documentElement.setAttribute('data-bs-theme', 'light');
    });
    await page.locator('#crm-insp-tab-overview').click();
    await page.waitForTimeout(150);
    const mobMetrics = await page.evaluate(() => {
      const wrap = document.querySelector('#crm-case-inspector .crm-inspector-tabs-wrap');
      const more = document.querySelector('#crm-case-inspector .crm-inspector-tabs-more');
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        tabsOverflowing: wrap.classList.contains('is-overflowing'),
        moreVisible: Boolean(more && !more.hidden),
        wrapHeight: Math.round(wrap.getBoundingClientRect().height)
      };
    });
    assert.equal(mobMetrics.overflow, false, 'Zero horizontal page overflow on mobile');
    assert.equal(mobMetrics.tabsOverflowing, true, 'Narrow mobile inspector tabs should activate fade + "..." overflow button');
    assert.equal(mobMetrics.moreVisible, true, '"..." button should be visible when tabs overflow');
    assert.ok(mobMetrics.wrapHeight >= 40, 'Mobile tab bar must keep full height');
    await page.screenshot({ path: path.join(out, '05-inspector-mobile-light.png') });

    // Clicking "..." button opens modal
    await page.locator('#crm-case-inspector .crm-inspector-tabs-more').click();
    await modal.waitFor();

    assert.deepEqual(errors, [], `Unexpected page errors: ${errors.join('; ')}`);
    console.log('PASS crm-inspector-overflow-modal-ui: zero scrollbar clipping, right-fade "...", dense-data blur preview, full <dialog> modal Light/Dark/Mobile.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
