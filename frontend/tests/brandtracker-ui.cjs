// Standalone browser smoke. API responses are synthetic; no server, SQL or paid AI is used.
const {chromium} = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const root = path.resolve(__dirname, '../public');
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf'};

(async () => {
  const server = http.createServer(async (req, res) => {
    const file = path.resolve(root, '.' + (new URL(req.url, 'http://localhost').pathname === '/' ? '/index.html' : new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    try { res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream'); res.end(await fs.readFile(file)); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({headless:true});
    const page = await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'reduce'});
    const errors = [], writes = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/**', async route => {
      const req = route.request(), url = new URL(req.url()), p = url.pathname;
      if (req.method() !== 'GET') writes.push({p, body:req.postDataJSON()});
      let json = [];
      if (p === '/api/account/me') json = {enabled:false};
      else if (p === '/api/account/csrf') json = {token:'synthetic'};
      else if (p === '/api/status') json = {sources:[],intelligence:{configured:false}};
      else if (p === '/api/billing/plans') json = {plans:[],paymentReady:false};
      else if (p === '/api/search') json = {items:[],total:0};
      else if (p === '/api/research/communities') json = {items:[]};
      else if (p === '/api/research/history') json = {items:[],total:0,nextOffset:null};
      else if (p === '/api/research/live/capabilities') json = {enabled:true,platforms:[{id:'youtube',enabled:true,sorts:['relevance'],timeRanges:['all']}]};
      else if (p === '/api/research/plan') {
        const scope = req.postDataJSON();
        json = {status:'needs_scope',scope,message:'Dữ liệu mô phỏng: chưa gọi AI.',suggestions:[]};
      }
      await route.fulfill({json});
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const focus = page.locator('#research-focus'), query = page.locator('#discovery-query');
    await page.waitForFunction(() => window.businessSession?.enabled === false);
    await page.locator('[data-route=explore]').click();
    await focus.waitFor();
    assert.match(await page.title(), /^BrandTracker/);
    assert.match(await page.locator('.metronic-brand').innerText(), /BrandTracker/);
    assert.equal(await page.locator('.metronic-brand img').getAttribute('src'), '/brandtracker.svg');
    assert.equal(await focus.getAttribute('required'), '');
    assert.equal(await page.getByRole('button', {name:'Ý tưởng startup',exact:true}).count(), 0);
    await query.fill('Vấn đề dịch vụ và cách cải thiện?');
    await page.locator('#discovery-submit').click();
    assert.equal(writes.length, 0, 'An empty brand must not submit a research request');
    await page.getByRole('button',{name:'Thương hiệu cá nhân',exact:true}).click();
    assert.equal(await focus.inputValue(), '');
    await focus.fill('Minh An — @minhan.creator (mô phỏng)');
    await page.locator('#discovery-submit').click();
    await page.getByText('Dữ liệu mô phỏng: chưa gọi AI.',{exact:true}).waitFor();
    assert.equal(writes.length, 1);
    assert.equal(writes[0].p, '/api/research/plan');
    assert.equal(writes[0].body.mode, 'feedback');
    assert.equal(writes[0].body.focus, 'Minh An — @minhan.creator (mô phỏng)');
    await page.locator('[data-route=explore]').click();
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await fs.mkdir(path.resolve(__dirname,'../../artifacts/ui-check/brandtracker'),{recursive:true});
    await page.screenshot({path:path.resolve(__dirname,'../../artifacts/ui-check/brandtracker/mobile.png'),fullPage:true});
    await page.setViewportSize({width:1440,height:1100});
    await page.screenshot({path:path.resolve(__dirname,'../../artifacts/ui-check/brandtracker/light.png'),fullPage:true});
    await page.evaluate(() => document.documentElement.dataset.theme = 'dark');
    await page.screenshot({path:path.resolve(__dirname,'../../artifacts/ui-check/brandtracker/dark.png'),fullPage:true});
    await page.locator('[data-route=research]').click();
    await page.getByRole('button',{name:'+ Tạo chủ đề',exact:true}).click();
    const dialog = page.getByRole('dialog');
    assert.deepEqual(await dialog.getByLabel('Mục tiêu',{exact:true}).locator('option').evaluateAll(nodes => nodes.map(n => n.value)), ['feedback']);
    assert.equal(await dialog.locator('[name=focus]').getAttribute('required'), '');
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      const host = document.createElement('div'); document.querySelector('[data-page=research]').append(host);
      window.mountThreadSynthesis(host,'youtube:v_abcdefghijk',()=>true);
    });
    const threadScope = page.locator('.thread-synthesis input');
    assert.equal(await threadScope.getAttribute('required'), '');
    assert.equal(writes.length, 1, 'Opening tracker and thread scope forms must not submit AI work');
    assert.deepEqual(errors, []);
    console.log('PASS BrandTracker identity, required brand, personal brand, feedback-only research/tracker forms, scoped thread form, no paid writes, responsive layout and light/dark renders');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
