// Capture the user's local template into a private design handoff. Run from the repo root.
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('../../native-search/node_modules/playwright');
const inventory = require('./widgets.json');
const output = path.resolve(__dirname, '../../../artifacts/metronic-design');
const origin = process.env.METRONIC_PREVIEW_ORIGIN || 'http://127.0.0.1:5378';

async function markCards(page) {
  await page.evaluate(() => {
    const walker = document.createTreeWalker(document, NodeFilter.SHOW_COMMENT);
    let ordinal = 0;
    while (walker.nextNode()) {
      if (/^begin::[a-z]+ widget\s+\d+$/i.test(walker.currentNode.data.trim())) {
        walker.currentNode.nextElementSibling.dataset.btWidget = String(ordinal++);
      }
    }
  });
}

async function run() {
  await fs.mkdir(path.join(output, 'widgets'), { recursive: true });
  const byPage = new Map();
  for (const widget of inventory.widgets) {
    // Prefer a dedicated widget page; account tabs may initially hide content.
    const source = widget.uses.find(use => use.file.startsWith('widgets/')) || widget.uses[0];
    if (!byPage.has(source.file)) byPage.set(source.file, []);
    byPage.get(source.file).push({ widget, source });
  }
  const browser = await chromium.launch({ channel: 'msedge' });
  const results = [];
  const jobs = Array.from(byPage.entries());
  async function worker() {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    await page.route(/^https?:\/\//, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    for (let job; (job = jobs.shift());) {
      const [file, entries] = job;
      const response = await page.goto(origin + '/' + file, { waitUntil: 'load' });
      if (!response.ok()) throw Error(file + ' HTTP ' + response.status());
      await markCards(page);
      await page.evaluate(async () => { await document.fonts.ready; });
      for (const { widget, source } of entries) {
        const card = page.locator('[data-bt-widget="' + source.ordinal + '"]');
        await card.evaluate(el => {
          for (let parent = el; parent && parent !== document.body; parent = parent.parentElement) {
            if (getComputedStyle(parent).display === 'none') parent.style.setProperty('display', 'block', 'important');
          }
          el.scrollIntoView({block:'center'});
        });
        const size = await card.boundingBox();
        if (!size || size.width < 10 || size.height < 10) throw Error(widget.key + ' empty in ' + file);
        const title = await card.innerText();
        const filename = 'widgets/' + widget.key + '.png';
        await card.screenshot({ path: path.join(output, filename), animations: 'disabled', timeout: 15000 });
        results.push({ key:widget.key, family:widget.family, label:widget.label, title:widget.title || title.trim().split('\n').find(Boolean) || widget.label,
          target:widget.target, file, line:source.line, filename, width:Math.round(size.width), height:Math.round(size.height) });
      }
      console.log(file, entries.length);
    }
    await page.close();
  }
  try { await Promise.all([worker(), worker()]); } finally { await browser.close(); }
  if (results.length !== inventory.widgets.length) throw Error('Incomplete capture');
  await fs.writeFile(path.join(output, 'rendered.json'), JSON.stringify(results.sort((a,b) => a.key.localeCompare(b.key)), null, 2));
}
run().catch(error => { console.error(error); process.exitCode = 1; });
