const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{spawnSync}=require('node:child_process');
(async()=>{const temp=fs.mkdtempSync(path.join(os.tmpdir(),'problemradar-paired-')),browser=await chromium.launch({channel:'msedge',headless:true});try{
 const cases=JSON.parse(fs.readFileSync('evaluation/research-quality/vi-paired-cases.json','utf8')),pairs=JSON.parse(fs.readFileSync('evaluation/research-quality/vi-paired-outputs.json','utf8'));
 // Malicious text remains visible as text, never an executable script or injected element.
 const attack='</script><img src=x onerror="window.reviewInjected=true">';cases[0].question+=attack;pairs[0].synthesis.plan.scope.q=cases[0].question;
 fs.writeFileSync(path.join(temp,'cases.json'),JSON.stringify(cases));fs.writeFileSync(path.join(temp,'pairs.json'),JSON.stringify(pairs));
 const output=path.join(temp,'review');const result=spawnSync('python',['tools/research-evaluation/paired.py','prepare','--cases',path.join(temp,'cases.json'),'--pairs',path.join(temp,'pairs.json'),'--output-dir',output,'--review-source','synthetic'],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);
 const page=await browser.newPage({viewport:{width:1440,height:1000},colorScheme:'dark'}),errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
 await page.goto(pathToFileURL(path.join(output,'review.html')).href);await page.getByRole('heading',{name:'Đối chiếu câu trả lời A/B',exact:true}).waitFor();
 assert.equal(await page.locator('img').count(),0);assert.equal(await page.evaluate(()=>window.reviewInjected),undefined);assert.ok((await page.locator('#question').textContent()).includes(attack));
 await page.getByRole('button',{name:'Tải phiếu JSON',exact:true}).click();await page.getByRole('status').getByText('Điền mã người chấm trước khi tải phiếu.',{exact:true}).waitFor();
 await page.getByLabel('Mã người chấm',{exact:true}).fill('reviewer-ui');const panel=page.locator('#candidate-A');await panel.getByRole('combobox').first().selectOption('no');
 await page.getByRole('tab',{name:'Phương án A',exact:true}).focus();await page.keyboard.press('ArrowRight');assert.equal(await page.getByRole('tab',{name:'Phương án B',exact:true}).getAttribute('aria-selected'),'true');
 await page.getByLabel('Phương án hữu ích hơn',{exact:true}).selectOption('B');
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Tải phiếu JSON',exact:true}).click();const saved=await download,savedPath=path.join(temp,'review-ui.json');await saved.saveAs(savedPath);
 const review=JSON.parse(fs.readFileSync(savedPath,'utf8'));assert.equal(review.reviewer,'reviewer-ui');assert.equal(review.cases[cases[0].id].candidates.A.claims.c1,false);assert.equal(review.cases[cases[0].id].preference,'B');assert.equal(review.cases[cases[1].id].preference,null);
 await page.reload();await page.getByLabel('Nạp phiếu đã lưu',{exact:true}).setInputFiles(savedPath);await page.getByRole('status').getByText('Đã nạp phiếu; có thể tiếp tục chấm.',{exact:true}).waitFor();assert.equal(await page.getByLabel('Mã người chấm',{exact:true}).inputValue(),'reviewer-ui');assert.equal(await page.locator('#candidate-A').getByRole('combobox').first().inputValue(),'no');
 const bad=structuredClone(review);bad.packet_sha256='wrong';const badPath=path.join(temp,'bad.json');fs.writeFileSync(badPath,JSON.stringify(bad));await page.getByLabel('Nạp phiếu đã lưu',{exact:true}).setInputFiles(badPath);await page.getByRole('status').getByText(/Không nạp được phiếu/).waitFor();assert.equal(await page.locator('#candidate-A').getByRole('combobox').first().inputValue(),'no');
 await page.getByLabel('Ca đánh giá',{exact:true}).selectOption('6');await page.getByRole('heading',{name:cases[6].question,exact:true}).waitFor();
 fs.mkdirSync('artifacts/ui-check/paired-review',{recursive:true});await page.screenshot({path:'artifacts/ui-check/paired-review/dark.png',fullPage:true});
 await page.emulateMedia({colorScheme:'light'});await page.screenshot({path:'artifacts/ui-check/paired-review/light.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'artifacts/ui-check/paired-review/mobile.png',fullPage:true});
 assert.deepEqual(network,[]);assert.deepEqual(errors,[]);console.log('PASS offline A/B UI: text injection safety, labels, keyboard tabs, export/import, packet mismatch, case switch, dark/light/mobile, no network');
}finally{await browser.close();/* Keep temporary review inputs for failed-test diagnosis; OS temp cleanup owns their lifecycle. */}})().catch(e=>{console.error(e);process.exit(1)});
