const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const node=(id,kind='Comment',roles=[])=>({id,kind,label:'NỘI DUNG KIỂM THỬ · '+id,postId:'p',contentId:id,source:'facebook',strength:70,sourceScore:12,topics:[],categories:[],audiences:[],stances:[],sentiments:[],signals:[],reasons:[],contextComplete:true,
 assessment:kind==='Comment'?{roles,value:'Candidate',sentiment:'Unknown',specificity:2,experience:2,reasoning:1,actionability:2,contextComplete:true,replyCount:2,duplicateCount:1,method:'comment-quality-v2-vi-social'}:null,
 engagement:{metrics:{shares:{count:kind==='Post'?11:null}},reactions:[{type:'SAD',value:{count:3}}]}});
const nodes=[node('p','Post'),node('a','Comment',['pain-candidate','experience-candidate']),node('b','Comment',['question'])];
const graph={nodes,edges:[{from:'a',to:'p',type:'REPLIES_TO',evidence:[]},{from:'b',to:'a',type:'REPLIES_TO',evidence:[]}],status:'NotAnalyzed',availableComments:2,shownComments:2,availableProblems:0,shownProblems:0,metricChanges:[]};
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1050}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5188');await page.locator('#login-form').waitFor();
 await page.evaluate(graph=>{window.businessSession={enabled:false};showPage('graph');$('graph-empty').hidden=true;renderEvidenceGraph(graph,'p');},graph);
 const dots=()=>page.locator('.network-node').evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>[n.__data__.id,n.querySelector('.network-dot').getAttribute('fill')])));
 assert.equal((await dots()).a,'#b67bf4');assert.equal((await dots()).b,'#55c9dc');
 await page.getByLabel('Màu điểm theo',{exact:true}).selectOption('sentiment');assert.equal((await dots()).a,'#8995a7');
 await page.getByLabel('Màu điểm theo',{exact:true}).selectOption('role');
 await page.locator('.graph-analytics>summary').click();
 await page.getByRole('button',{name:'Nêu khó khăn 1',exact:true}).click();
 assert.equal(await page.locator('.network-node').evaluateAll(nodes=>nodes.some(n=>n.__data__.id==='b')),false);
 await page.getByRole('button',{name:'Nêu khó khăn · Bỏ lọc ×',exact:true}).click();
 await page.locator('.network-node').filter({hasText:'NỘI DUNG KIỂM THỬ · a'}).first().focus();await page.keyboard.press('Enter');
 await page.locator('.network-inspector').getByText('Giá trị trong bình luận',{exact:true}).waitFor();
 assert.ok((await page.locator('.network-inspector').textContent()).includes('AI đã lưu: Chưa có nhãn AI'));
 assert.ok((await page.locator('.network-inspector').textContent()).includes('Buồn'));
 await page.getByRole('button',{name:'Đóng chi tiết nút'}).click();
 await page.locator('.graph-analytics>summary').click();
 await page.locator('.graph-analytics').getByText('Biến động tương tác theo thời gian',{exact:true}).click();
 assert.ok((await page.locator('.graph-trend-list').textContent()).includes('Chưa đủ hai lần'));
 fs.mkdirSync('artifacts/graph-analytics-ui',{recursive:true});await page.screenshot({path:'artifacts/graph-analytics-ui/light.png',fullPage:true});
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');await page.screenshot({path:'artifacts/graph-analytics-ui/dark.png',fullPage:true});
 await page.route('**/api/search?*',r=>r.fulfill({json:{total:2,items:[{id:'p',title:'Bài A',source:'facebook',commentCount:2},{id:'p2',title:'Bài B',source:'youtube',commentCount:3}]}}));
 let sent;await page.route('**/api/discovery/network',r=>{sent=r.request().postDataJSON();return r.fulfill({json:{...graph,graphType:'multi-post-network',scope:{conversations:2}}});});
 await page.locator('.graph-post-picker>summary').click();await page.locator('.graph-post-list input').first().check();await page.locator('.graph-post-list input').last().check();
 await page.getByRole('button',{name:'Phân tích chung (2/8 bài)',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#graph-context').textContent.includes('2/2'));
 assert.deepEqual(sent,{postIds:['p','p2']});
 await page.setViewportSize({width:390,height:844});await page.locator('.graph-analytics>summary').click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'artifacts/graph-analytics-ui/mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);console.log('PASS graph analytics UI: colors, multi-label, chart filtering, inspector, missing trends, picker, dark/light/mobile.');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
