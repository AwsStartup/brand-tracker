const {chromium}=require('../tools/native-search/node_modules/playwright');const assert=require('node:assert/strict');const fs=require('node:fs');
const out='artifacts/ui-check/native-search';fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[],requests=[];let polls=0,failSubmit=true,cancelled=false;
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/api/**',async route=>{
 const p=new URL(route.request().url()).pathname;let json;
 if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
 else if(p==='/api/billing/plans')json={plans:[],paymentReady:false};
 else if(p==='/api/status')json={sources:[{id:'youtube',enabled:true},{id:'facebook',enabled:true}],intelligence:{configured:false}};
 else if(p==='/api/search')json={items:[],total:0};
 else if(p==='/api/research/communities')json={items:[]};
 else if(['/api/billing/plans','/api/research/audiences','/api/collection/schedules','/api/runs'].includes(p))json=[];
 else if(p==='/api/research/live/capabilities')json={enabled:true,platforms:['facebook','threads','tiktok','youtube','reddit'].map(id=>({id,enabled:id!=='reddit'}))};
 else if(p==='/api/research/live'){
  requests.push(route.request().postDataJSON());if(failSubmit){failSubmit=false;return route.fulfill({status:503,json:{title:'Thử mất kết nối'}});}polls=0;json={id:'11111111-1111-1111-1111-111111111111',state:'Queued'};
 }else if(p.endsWith('/cancel')){cancelled=true;return route.fulfill({status:204});}
 else if(p.startsWith('/api/research/live/')){polls++;json={id:'11111111-1111-1111-1111-111111111111',state:cancelled?'Cancelled':polls<2?'Running':'Partial',coverage:'Mẫu tìm trực tiếp trên nền tảng',progress:[{source:'youtube',state:'Collected',found:1,collected:1},{source:'facebook',state:'Unavailable',found:0,collected:0,detail:'NativeSearchLoginRequired'}],evidence:polls<2?[]:[{post:{id:'youtube:v_abcdefghijk',title:'[MÔ PHỎNG] Thanh toán FPT',body:'Bài tìm từ YouTube',source:'youtube',permalink:'https://www.youtube.com/watch?v=abcdefghijk'},comments:[{id:'c1',body:'<img src=x onerror=alert(1)> Tôi gặp lỗi thanh toán'}]}],answer:null};}
 else throw Error('Unexpected API '+p);await route.fulfill({json});});
 await page.goto('http://127.0.0.1:5188/#explore');await page.locator('.live-research-options>summary').click();await page.waitForFunction(()=>document.querySelector('.live-platforms input[value="reddit"]').disabled);
 assert.equal(await page.locator('#live-use-ai').isChecked(),false);assert.equal(await page.locator('.live-platforms input[value="reddit"]').isChecked(),false);
 await page.locator('#discovery-query').fill('Khó khăn thanh toán FPT?');await page.locator('#live-search-start').click();await page.getByText('Thử mất kết nối',{exact:true}).waitFor();
 await page.evaluate(()=>showPage('explore'));await page.locator('#live-search-start').click();await page.locator('.live-evidence').waitFor({timeout:10000});
 assert.equal(requests.length,2);assert.equal(requests[0].requestKey,requests[1].requestKey,'transport retry reuses request key');assert.equal(requests[1].synthesize,false);assert.equal(requests[1].platforms.includes('reddit'),false);
 assert.equal(await page.locator('.live-evidence img').count(),0);assert.ok((await page.locator('.live-evidence').innerText()).includes('<img'));
 await page.screenshot({path:out+'/native-evidence.png'});
 await page.reload();await page.evaluate(()=>showPage('explore'));await page.locator('.live-research-options>summary').click();await page.getByRole('button',{name:'Xem lượt tìm gần nhất'}).click();await page.locator('.live-evidence').waitFor();assert.equal(requests.length,2,'resuming only polls');
 await page.evaluate(()=>showPage('explore'));await page.locator('#discovery-query').fill('Khó khăn thanh toán FPT?');await page.locator('#live-use-ai').check();await page.locator('#live-search-start').click();await page.getByRole('button',{name:'Dừng tìm kiếm',exact:true}).click();await page.getByRole('heading',{name:'Tìm trực tiếp · Đã dừng'}).waitFor();assert.equal(requests[2].synthesize,true);assert.notEqual(requests[2].requestKey,requests[1].requestKey);
 await page.evaluate(()=>showPage('explore'));await page.locator('#theme-toggle').click();await page.screenshot({path:out+'/native-options-dark.png',animations:'disabled'});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/native-options-mobile.png',fullPage:true,animations:'disabled'});
 assert.equal(await page.locator('#message').innerText(),'');assert.deepEqual(errors,[]);console.log('PASS native platform controls, disabled sources, no AI by default, idempotent retry, progress, escaped evidence, resume, cancel, theme and mobile');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
