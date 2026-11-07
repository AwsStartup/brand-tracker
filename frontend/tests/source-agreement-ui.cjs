const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{spawnSync}=require('node:child_process');
(async()=>{const temp=fs.mkdtempSync(path.join(os.tmpdir(),'problemradar-agreement-')),browser=await chromium.launch({channel:'msedge',headless:true});try{
 const originals=JSON.parse(fs.readFileSync('evaluation/research-quality/vi-paired-cases.json','utf8')).slice(0,2),cases=structuredClone(originals);
 const attack='</script><img src=x onerror="window.agreementInjected=true">';cases[0].context[0].text+=attack;
 for(let i=0;i<22;i++)cases[0].context.push({id:'fixture:extra'+i,text:'Ngữ cảnh bổ sung '+i,parent_id:null});cases[0].context[0].parent_id='fixture:extra21';
 for(const c of cases)Object.assign(c,{answerable:null,required_aspects:[],slice:'pending',label_source:'pending',judgments:Object.fromEntries(c.context.map(v=>[v.id,null]))});
 const input=path.join(temp,'cases.json'),form=path.join(temp,'form');fs.writeFileSync(input,JSON.stringify(cases));
 function run(script,args){const r=spawnSync('python',['tools/research-evaluation/'+script,...args],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);}
 run('annotate.py',['prepare','--cases',input,'--output-dir',form]);
 const left=JSON.parse(fs.readFileSync(path.join(form,'labels.blank.json'),'utf8'));left.reviewer='left-fixture';
 for(const [i,c]of cases.entries()){const row=left.cases[c.id];Object.assign(row,{answerable:true,required_aspects:originals[i].required_aspects,slice:originals[i].slice});for(const id in row.judgments)row.judgments[id]=originals[i].judgments[id]??0;}
 const right=structuredClone(left);right.reviewer='right-fixture';right.cases[cases[0].id].judgments['fixture:cash1']=1;right.cases[cases[0].id].judgments['fixture:cash3']=null;
 fs.writeFileSync(path.join(temp,'left.json'),JSON.stringify(left));fs.writeFileSync(path.join(temp,'right.json'),JSON.stringify(right));const output=path.join(temp,'report');
 const args=['--cases',input,'--left',path.join(temp,'left.json'),'--right',path.join(temp,'right.json')];run('agreement.py',[...args,'--output-dir',output]);
 const page=await browser.newPage({viewport:{width:1440,height:1000},colorScheme:'dark'}),errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
 await page.goto(pathToFileURL(path.join(output,'agreement.html')).href);await page.getByRole('heading',{name:'Đối chiếu nhãn nguồn',exact:true}).waitFor();
 assert.equal(await page.locator('img').count(),0);assert.equal(await page.evaluate(()=>window.agreementInjected),undefined);assert.equal(await page.locator('#sources article').count(),20);
 await page.getByRole('combobox',{name:'Lọc nội dung',exact:true}).selectOption('disagreed');assert.equal(await page.locator('#sources article').count(),1);assert.ok((await page.locator('#sources').textContent()).includes(attack));
 await page.getByRole('button',{name:'Xem parent',exact:true}).click();assert.equal(await page.locator(':focus').getAttribute('data-id'),'fixture:extra21');assert.equal(await page.locator('#source-filter').inputValue(),'all');
 await page.getByRole('combobox',{name:'Lọc nội dung',exact:true}).selectOption('pending');assert.equal(await page.locator('#sources article').count(),1);assert.ok((await page.locator('#sources').textContent()).includes('fixture:cash3'));
 await page.getByRole('combobox',{name:'Lọc ca',exact:true}).selectOption('attention');assert.equal(await page.locator('#case-select option').count(),1);await page.getByRole('combobox',{name:'Lọc ca',exact:true}).selectOption('all');
 await page.getByRole('combobox',{name:'Ca đánh giá',exact:true}).selectOption('1');await page.getByRole('combobox',{name:'Lọc nội dung',exact:true}).selectOption('all');await page.getByRole('heading',{name:cases[1].question,exact:true}).waitFor();
 fs.mkdirSync('artifacts/ui-check/source-agreement',{recursive:true});await page.screenshot({path:'artifacts/ui-check/source-agreement/dark.png',fullPage:true});await page.emulateMedia({colorScheme:'light'});await page.screenshot({path:'artifacts/ui-check/source-agreement/light.png',fullPage:true});await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'artifacts/ui-check/source-agreement/mobile.png',fullPage:true});
 const allAgreed=structuredClone(left);allAgreed.reviewer='right-fixture';fs.writeFileSync(path.join(temp,'right.json'),JSON.stringify(allAgreed));const clean=path.join(temp,'agreed');run('agreement.py',[...args,'--output-dir',clean]);await page.goto(pathToFileURL(path.join(clean,'agreement.html')).href);await page.getByRole('combobox',{name:'Lọc ca',exact:true}).selectOption('attention');await page.getByRole('heading',{name:'Không có ca trong bộ lọc này',exact:true}).waitFor();assert.equal(await page.locator('#sources article').count(),0);assert.equal(await page.locator('#source-filter').isDisabled(),true);
 await page.getByRole('combobox',{name:'Lọc ca',exact:true}).focus();await page.keyboard.press('ArrowUp');await page.keyboard.press('Tab');assert.equal(await page.locator(':focus').getAttribute('id'),'case-select');
 assert.deepEqual(network,[]);assert.deepEqual(errors,[]);console.log('PASS source agreement UI: metrics, exact source text, XSS safety, disagreements/pending filters, parent across pages, empty-filter state, keyboard, mobile/light/dark, no network');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
