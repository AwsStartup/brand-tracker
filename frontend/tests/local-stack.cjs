// Checks the actual local Docker stack with synthetic content. No external crawler or AI calls.
const {chromium} = require('../../tools/native-search/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const root = path.resolve(__dirname,'../..');
  const credentials = fs.readFileSync(path.join(root,'.secrets/local-admin.txt'),'utf8');
  const email = process.env.BRANDTRACKER_SMOKE_EMAIL || credentials.match(/^Email: (.+)$/m)?.[1];
  const password = process.env.BRANDTRACKER_SMOKE_PASSWORD || credentials.match(/^Password: (.+)$/m)?.[1];
  assert.ok(email && password, 'Local administrator credentials required');
  const browser = await chromium.launch({headless:true});
  try {
    const context = await browser.newContext({baseURL:'http://127.0.0.1:5188',viewport:{width:1440,height:1100},reducedMotion:'reduce'});
    const ready = await context.request.get('/health/ready'); assert.equal(ready.status(),200);
    assert.equal((await context.request.get('/api/status')).status(),401);
    let csrf = await (await context.request.get('/api/account/csrf')).json();
    const login = await context.request.post('/api/account/login',{data:{email,password},headers:{'X-CSRF-Token':csrf.token}});
    assert.equal(login.status(),200,'Local administrator login failed');
    csrf = await (await context.request.get('/api/account/csrf')).json();
    const headers = {'X-CSRF-Token':csrf.token};
    const status = await (await context.request.get('/api/status')).json();
    assert.equal(status.externalAiEnabled,false);
    const seed = await context.request.post('/api/demo/seed',{data:{},headers}); assert.equal(seed.status(),200);
    const thread = await context.request.get('/api/threads/fixture%3At3_demo'); assert.equal(thread.status(),200);
    const plan = await context.request.post('/api/research/plan',{data:{q:'Vấn đề và giải pháp?',mode:'feedback'},headers});
    assert.equal((await plan.json()).status,'needs_scope');
    const retired = await context.request.post('/api/research/plan',{data:{q:'Tìm ý tưởng',mode:'startup',focus:'DemoCharge'},headers});
    assert.equal(retired.status(),400);
    const topicId = '70c6230e-ec32-4c16-84ac-20c664a3c22e';
    const topics = await (await context.request.get('/api/account/research-topics')).json();
    const existing = topics.find(t=>t.id===topicId);
    const topic = await context.request.put('/api/account/research-topics/'+topicId,{headers,data:{
      name:'Tracker minh họa BrandTracker',question:'DemoCharge gặp vấn đề gì và cần cải thiện như thế nào?',
      focus:'DemoCharge (thương hiệu mô phỏng)',mode:'feedback',revision:existing?.revision||0
    }});
    assert.equal(topic.status(),200);
    const page = await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto('/#research');
    await page.getByRole('heading',{name:'Tracker minh họa BrandTracker',exact:true}).waitFor();
    assert.match(await page.title(),/^BrandTracker/);
    await page.locator('[data-route=conversations]').click();
    await page.locator('[data-page=conversations]').getByText('How do we know who is next at a charging station?',{exact:true}).waitFor();
    const out = path.join(root,'artifacts/ui-check/local-stack');fs.mkdirSync(out,{recursive:true});
    await page.screenshot({path:path.join(out,'conversations.png'),fullPage:true});
    await page.locator('[data-route=research]').click();
    await page.getByRole('heading',{name:'Tracker minh họa BrandTracker',exact:true}).waitFor();
    await page.screenshot({path:path.join(out,'tracker.png'),fullPage:true});
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>document.getElementById('studio-sidebar').getBoundingClientRect().right<=0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.screenshot({path:path.join(out,'tracker-mobile.png'),fullPage:true});
    assert.deepEqual(errors,[]);
    console.log('PASS live local SQL/API/UI: readiness, authentication, CSRF, synthetic seed, persisted tracker, retired scope guard, responsive UI; AI remains disabled');
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode=1; });
