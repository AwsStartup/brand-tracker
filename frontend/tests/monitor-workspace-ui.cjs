// Monitor UI contract checks use synthetic API data and the production renderers.
const { chromium } = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const assets = path.resolve(__dirname, '../public');
const output = path.resolve(__dirname, '../../artifacts/ui-check/monitor-workspace');
const topicIds = ['11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333'];
const answerIds = ['aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'];
const topics = ['AWS', 'FPT Software', 'FPT University'].map((name, index) => ({
  id: topicIds[index], name: '[MÔ PHỎNG] ' + name, focus: name, question: 'Phản hồi trải nghiệm dịch vụ nào cần đối chiếu về ' + name + '?', mode: 'feedback', revision: 1, savedAnswers: index ? 0 : 2
}));
const citation = { contentId: 'youtube:c_fixture', postId: 'youtube:v_abcdefghijk', source: 'youtube', quote: '[MÔ PHỎNG] Cần hướng dẫn rõ hơn khi liên hệ hỗ trợ dịch vụ.', publishedUtc: '2026-11-06T08:00:00Z' };
const answers = answerIds.map((id, index) => ({
  id, status: 'limited', overview: '[MÔ PHỎNG] Kết quả ' + (index + 1) + ' về hỗ trợ dịch vụ', asOfUtc: `2026-11-0${6 + index}T08:00:00Z`,
  plan: { scope: { q: topics[0].question, focus: 'AWS', mode: 'feedback', source: 'youtube' } },
  coverage: { selectedPosts: 2, sampledComments: 12, availableComments: 30, catalogPosts: 4, availablePosts: 8 },
  findings: [{ title: '[MÔ PHỎNG] Hướng dẫn hỗ trợ cần rõ hơn', observation: 'Nguồn mô phỏng đề cập thao tác liên hệ hỗ trợ.', inference: 'Có tín hiệu cần làm rõ quy trình tiếp nhận.', hypothesis: 'Thử hướng dẫn từng bước và kênh tiếp nhận cụ thể.', validationStep: 'Đối chiếu thời gian hoàn thành trong thử nghiệm nội bộ.', evidence: [citation], counterEvidence: [{ ...citation, contentId: 'youtube:c_counter', quote: '[MÔ PHỎNG] Trải nghiệm cá nhân vẫn thuận tiện khi có hướng dẫn.' }] }],
  dataGaps: ['Dữ liệu thử dùng để kiểm tra giao diện. Cần mẫu thực tế để đánh giá chất lượng.']
}));
const entries = answers.map(answer => ({ id: answer.id, question: topics[0].question, createdUtc: answer.asOfUtc, state: 'Complete', canOpen: true }));
const platforms = ['facebook', 'tiktok', 'youtube'].map(id => ({ id, enabled: true, setup: id === 'youtube' ? 'AnonymousUnverified' : 'SessionMissing' }));
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}
async function audit(page, name) {
  const result = await page.evaluate(() => {
    const rgb = value => (value.match(/[\d.]+/g) || []).map(Number);
    const luminance = color => color.slice(0, 3).map(value => value / 255 <= .04045 ? value / 255 / 12.92 : ((value / 255 + .055) / 1.055) ** 2.4).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
    const failures = [];
    const surface = document.querySelector('.topic-dialog[open]') || document.querySelector('[data-page=research]');
    const nodes = surface.querySelectorAll('*');
    if (surface.matches('[data-page=research]')) {
      const title = surface.querySelector('.topic-title');
      const trailingSpace = title.getBoundingClientRect().bottom - title.lastElementChild.getBoundingClientRect().bottom;
      if (trailingSpace > 16) failures.push({ kind: 'layout', selector: 'topic-title', trailingSpace });
    }
    for (const element of nodes) {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (!box.width || !box.height || style.visibility !== 'visible' || element.closest('[hidden]')) continue;
      if (element.matches('button, select, input:not([type=checkbox]):not([type=radio]), textarea, summary') && !element.disabled && innerWidth <= 760 && box.height < 43.99) {
        failures.push({ kind: 'target', text: element.textContent.slice(0, 70), height: box.height, selector: element.className });
      }
      if (element.matches('input,textarea,option') || element.closest('button:disabled,svg,canvas,[aria-hidden=true]') || ![...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())) continue;
      const chain = [];
      for (let parent = element; parent; parent = parent.parentElement) chain.unshift(parent);
      const background = chain.reduce((base, parent) => {
        const color = rgb(getComputedStyle(parent).backgroundColor), alpha = color[3] ?? 1;
        return base.map((value, index) => value * (1 - alpha) + color[index] * alpha);
      }, [255, 255, 255]);
      const color = rgb(style.color), foreground = background.map((value, index) => value * (1 - (color[3] ?? 1)) + color[index] * (color[3] ?? 1));
      const light = [luminance(foreground), luminance(background)].sort((a, b) => a - b);
      const minimum = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && +style.fontWeight >= 700) ? 3 : 4.5;
      const ratio = (light[1] + .05) / (light[0] + .05);
      if (ratio + .005 < minimum || parseFloat(style.fontSize) < 11) failures.push({ kind: 'text', text: element.textContent.slice(0, 70), selector: element.className, font: style.fontSize, ratio: +ratio.toFixed(2), minimum });
    }
    return { width: innerWidth, theme: document.documentElement.dataset.theme, overflow: document.documentElement.scrollWidth > innerWidth + 1, failures };
  });
  return { name, ...result };
}
(async () => {
  await fs.mkdir(output, { recursive: true });
  const server = http.createServer(async (request, response) => {
    const name = new URL(request.url, 'http://localhost').pathname;
    const file = path.resolve(assets, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(assets + path.sep)) return response.writeHead(403).end();
    try {
      response.setHeader('Content-Type', ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.ttf': 'font/ttf' })[path.extname(file)] || 'application/octet-stream');
      response.end(await fs.readFile(file));
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const errors = [], writes = [], reads = [], measurements = [], holds = new Map(), gates = [];
  let listError = false, resultError = false, empty = false;
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  function hold(endpoint) {
    const gate = { ready: deferred(), release: deferred() };
    holds.set(endpoint, gate); gates.push(gate); return gate;
  }
  try {
    await page.route('**/api/**', async route => {
      const request = route.request(), url = new URL(request.url()), endpoint = url.pathname;
      if (request.method() !== 'GET') writes.push(endpoint);
      reads.push(endpoint);
      const gate = holds.get(endpoint);
      if (gate) { holds.delete(endpoint); gate.ready.resolve(); await gate.release.promise; }
      let json = [];
      if (endpoint === '/api/account/me') json = { enabled: true, user: { id: 'fixture-owner', name: '[MÔ PHỎNG] Reviewer', role: 'Member', email: 'reviewer@example.test' }, entitlement: { plan: 'Fixture', used: 0, limit: 10, end: '2026-12-01T00:00:00Z' } };
      else if (endpoint === '/api/billing/subscription') json = { current: { plan: 'Fixture', used: 0, limit: 10, end: '2026-12-01T00:00:00Z' }, remaining: 10, upcoming: [], upcomingCount: 0 };
      else if (endpoint === '/api/billing/plans') json = { plans: [], proposals: [], freeSearchLimit: 10, checkoutEnabled: false };
      else if (endpoint === '/api/status') json = { sources: [], intelligence: { configured: false } };
      else if (endpoint === '/api/search') json = { items: [], total: 0 };
      else if (endpoint === '/api/research/communities') json = { items: [] };
      else if (endpoint === '/api/account/research-topics') {
        if (listError) return route.fulfill({ status: 503, json: { title: '[MÔ PHỎNG] Chưa tải được chủ đề.' } });
        json = empty ? [] : topics;
      } else if (endpoint.endsWith('/watch-draft')) json = { state: 'DraftOnly', draft: null, platforms };
      else if (endpoint.endsWith('/follow')) json = { follow: null, rollingCredits: 0, unread: 0, cycles: [], jobsEnabled: false, emailAvailable: false, emailReady: false };
      else if (endpoint.startsWith('/api/account/research-topics/')) {
        const id = endpoint.split('/').pop();
        json = { topic: topics.find(topic => topic.id === id), entries: id === topicIds[0] ? entries : [] };
      } else if (endpoint.startsWith('/api/research/answers/')) {
        if (resultError) return route.fulfill({ status: 409, json: { title: '[MÔ PHỎNG] Bằng chứng cần kiểm tra lại.' } });
        json = answers.find(answer => endpoint.endsWith(answer.id));
      } else if (endpoint === '/api/research/history') json = { items: [], total: 0, nextOffset: null };
      await route.fulfill({ json });
    });
    page.setDefaultTimeout(10000);
    const base = 'http://127.0.0.1:' + server.address().port;
    await page.goto(base + '/#research');
    await page.waitForFunction(() => businessReady && document.querySelector('[data-page=research]').getAttribute('aria-busy') === 'false');
    await page.getByRole('heading', { name: answers[0].overview, exact: true }).waitFor();
    const root = page.locator('[data-page=research]');
    assert.equal(await root.getAttribute('aria-busy'), 'false');
    const search = page.getByLabel('Tìm chủ đề', { exact: true });
    const readCount = reads.length;
    assert.equal(await page.getByRole('button', { name: 'Cập nhật chủ đề', exact: true }).evaluate(element => getComputedStyle(element).transitionDuration.split(',').every(value => parseFloat(value) === 0)), true, 'Reduced motion overrides component transitions');
    await search.fill('phan hoi trai nghiem');
    assert.equal(await page.locator('.topic-choice').count(), 3, 'Accent-insensitive question search is local');
    await search.fill('fpt software');
    assert.equal(await page.locator('.topic-choice').count(), 1);
    assert.equal(reads.length, readCount, 'Filtering does not request data');
    await search.fill('Không có tên này');
    await page.getByText('Không tìm thấy chủ đề phù hợp. Thử tên hoặc từ khóa khác.', { exact: true }).waitFor();
    await search.fill('');
    await page.getByLabel('Kết quả đang xem', { exact: true }).selectOption(answerIds[1]);
    await page.getByRole('heading', { name: answers[1].overview, exact: true }).waitFor();
    assert.equal(await page.locator('#topic-result-picker').inputValue(), answerIds[1]);
    const tabs = ['Tổng quan', 'Phát hiện', 'Bằng chứng', 'Lịch sử', 'So sánh', 'Theo dõi'];
    for (const width of [1440, 768, 390]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 1000 });
      await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
      await page.waitForFunction(() => !document.getAnimations().some(animation => animation instanceof CSSTransition && animation.playState === 'running'));
      for (const tab of tabs) {
        await page.getByRole('tab', { name: tab, exact: true }).click();
        if (tab === 'Theo dõi') await root.getByLabel('Từ khóa tìm trên nền tảng').waitFor();
        if (tab === 'So sánh') {
          const compare = page.locator('#topic-panel-compare');
          await compare.getByRole('checkbox').nth(0).check();
          await compare.getByRole('checkbox').nth(1).check();
          await compare.getByRole('button', { name: 'So sánh đã chọn', exact: true }).click();
          await compare.getByText('Đã đối chiếu 2 kết quả · không có lượt AI mới', { exact: true }).waitFor();
        }
        measurements.push(await audit(page, tab));
        if (width === 1440 && theme === 'light' && ['Tổng quan', 'Theo dõi'].includes(tab) || width === 390 && theme === 'dark' && ['Tổng quan', 'Phát hiện', 'So sánh', 'Theo dõi'].includes(tab)) { await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: path.join(output, `${width}-${theme}-${tabs.indexOf(tab)}.png`), fullPage: true }); }
      }
      await page.getByRole('tab', { name: 'Phát hiện', exact: true }).click();
      await page.getByRole('button', { name: 'Xem 1 dẫn chứng · 1 phản chứng', exact: true }).click();
      measurements.push(await audit(page, 'evidence-dialog'));
      await page.keyboard.press('Escape');
      await page.getByRole('tab', { name: 'Phát hiện', exact: true }).focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.getByRole('tab', { name: 'Bằng chứng', exact: true }).getAttribute('aria-selected'), 'true', 'Closing a dialog preserves subsequent keyboard navigation');
      await page.getByRole('button', { name: 'Thêm kết quả', exact: true }).click();
      await page.getByText('Chưa có kết quả. Hãy nghiên cứu một câu hỏi trước.', { exact: true }).waitFor();
      measurements.push(await audit(page, 'history-picker-dialog'));
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Sửa chủ đề', exact: true }).click();
      measurements.push(await audit(page, 'edit-dialog'));
      await page.keyboard.press('Escape');
    }
    await page.locator('.topic-choice').filter({ hasText: topics[1].name }).click();
    await page.getByRole('tab', { name: 'Tổng quan', exact: true }).click();
    await page.getByText('Chưa chọn kết quả nghiên cứu', { exact: true }).waitFor();
    for (const width of [1440, 768, 390]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 1000 });
      await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
      await page.waitForFunction(() => !document.getAnimations().some(animation => animation instanceof CSSTransition && animation.playState === 'running'));
      measurements.push(await audit(page, 'topic-without-results'));
      assert.equal(await page.locator('.topic-kpi').count(), 0);
      assert.equal(await page.locator('.topic-result-bar').isVisible(), false);
      if (width === 1440 && theme === 'light' || width === 390 && theme === 'dark') {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: path.join(output, `empty-${width}-${theme}.png`), fullPage: true });
      }
    }
    for (const width of [320, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.getByRole('tab', { name: 'Tổng quan', exact: true }).click();
      measurements.push(await audit(page, 'extreme-width'));
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    const contentBox = await root.boundingBox(), navBox = await page.locator('#workspace-context-nav').boundingBox();
    const shellBox = await page.locator('.topic-shell').boundingBox();
    assert.ok(contentBox.width > 1100 && Math.abs(contentBox.x - navBox.x) < 2 && Math.abs(shellBox.x - contentBox.x) < 2 && shellBox.width > 1100, 'Monitor uses the available content width');
    const historyGate = hold('/api/research/history');
    await page.getByRole('button', { name: 'Thêm kết quả', exact: true }).click();
    await historyGate.ready.promise;
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Sửa chủ đề', exact: true }).click();
    historyGate.release.resolve();
    await page.getByRole('dialog').getByRole('heading', { name: 'Chỉnh sửa chủ đề', exact: true }).waitFor();
    assert.equal(await page.getByRole('dialog').locator('form').count(), 1, 'Late history response cannot overwrite a new dialog');
    await page.keyboard.press('Escape');
    // Requests resolve in reverse order when people switch topics.
    const delayed = hold('/api/account/research-topics/' + topicIds[1]);
    await page.locator('.topic-choice').filter({ hasText: topics[1].name }).click();
    await delayed.ready.promise;
    await page.locator('.topic-loading .wm-operation').waitFor();
    assert.equal(await root.getAttribute('aria-busy'), 'true');
    assert.equal(await page.locator('.topic-loading').evaluate(element => element.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').length), 0);
    await page.locator('.topic-choice').filter({ hasText: topics[2].name }).click();
    await page.locator('.topic-toolbar h2').getByText(topics[2].name, { exact: true }).waitFor();
    delayed.release.resolve();
    await page.waitForTimeout(80);
    assert.equal(await page.locator('.topic-toolbar h2').innerText(), topics[2].name);
    assert.equal(await root.getAttribute('aria-busy'), 'false');
    // Read errors offer an explicit retry and keep other topics reachable.
    resultError = true;
    await page.locator('.topic-choice').filter({ hasText: topics[0].name }).click();
    await page.locator('.topic-retry').waitFor();
    assert.equal(await root.getAttribute('data-state'), 'error');
    resultError = false;
    await page.locator('.topic-retry').click();
    await page.getByRole('heading', { name: answers[0].overview, exact: true }).waitFor();
    listError = true;
    await page.getByRole('button', { name: 'Cập nhật chủ đề', exact: true }).click();
    await page.locator('.topic-retry').waitFor();
    listError = false;
    await page.locator('.topic-retry').click();
    await page.getByRole('heading', { name: answers[0].overview, exact: true }).waitFor();
    const leaving = hold('/api/research/answers/' + answerIds[1]);
    await page.getByLabel('Kết quả đang xem', { exact: true }).selectOption(answerIds[1]);
    await leaving.ready.promise;
    await page.evaluate(() => showPage('brands'));
    assert.equal(await page.locator('.topic-loading .wm-operation').count(), 0);
    leaving.release.resolve();
    await page.evaluate(() => showPage('research'));
    await page.getByRole('heading', { name: answers[0].overview, exact: true }).waitFor();
    // A new owner cannot retain the previous owner's results while loading.
    const ownerGate = hold('/api/account/research-topics');
    await page.evaluate(() => { businessSession = { ...businessSession, user: { id: 'other-fixture-owner', role: 'Member' } }; showPage('brands'); showPage('research'); });
    await ownerGate.ready.promise;
    assert.equal(await page.locator('.topic-choice').count(), 0);
    assert.equal(await page.locator('.topic-kpi').count(), 0);
    empty = true; ownerGate.release.resolve();
    await page.waitForFunction(() => document.querySelector('[data-page=research]').getAttribute('aria-busy') === 'false');
    assert.equal(await page.locator('.topic-empty h3').first().innerText(), 'Một chủ đề. Nhiều góc nhìn.');
    assert.deepEqual(writes, [], 'Reading and presentation controls never submit paid/source mutations');
    assert.deepEqual(errors, []);
    const failures = measurements.filter(measurement => measurement.overflow || measurement.failures.length);
    await fs.writeFile(path.join(output, 'verdict.json'), JSON.stringify({ verdict: failures.length ? 'FAIL' : 'PASS', measurements, failures, errors, writes }, null, 2));
    assert.deepEqual(failures, [], 'Responsive surfaces, contrast, metadata and touch targets');
    console.log('PASS monitor workspace', measurements.length, 'states, local search, result selection, stale requests, retry, route/actor cleanup, no writes');
  } catch (error) {
    await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {});
    await fs.writeFile(path.join(output, 'failure.json'), JSON.stringify({ error: error.stack, errors, writes, measurements }, null, 2));
    throw error;
  } finally {
    gates.forEach(gate => gate.release.resolve());
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
