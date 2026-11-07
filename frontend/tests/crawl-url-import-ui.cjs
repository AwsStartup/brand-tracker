const {chromium}=require('../../tools/native-search/node_modules/playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL?{channel:process.env.BRANDTRACKER_TEST_BROWSER_CHANNEL}:{})});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],posts=[];let lose=true;
 page.on('pageerror',e=>errors.push(e.message));
 const yt='https://youtu.be/abcdefghijk',fb='https://www.facebook.com/123';
 const preview=urls=>{const seen=new Set();const rows=urls.map((url,i)=>{const source=url.includes('youtu')?'youtube':url.includes('facebook')?'facebook':null,state=!source?'Invalid':seen.has(url)?'Duplicate':'Ready';seen.add(url);return {row:i+1,url,source,state,message:state==='Invalid'?'URL lỗi':null};});return {rows,ready:rows.filter(r=>r.state==='Ready').length,duplicates:rows.filter(r=>r.state==='Duplicate').length,invalid:rows.filter(r=>r.state==='Invalid').length};};
 await page.route('**/api/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname;let json=[];
  if(p==='/api/account/me')return route.fulfill({status:503,json:{}});
  if(p==='/api/account/csrf')json={token:'test'};
  else if(p==='/api/status')json={sources:[{id:'youtube',enabled:true},{id:'facebook',enabled:true}],intelligence:{configured:false}};
  else if(p==='/api/search')json={items:[],total:0};
  else if(p==='/api/research/communities')json={items:[]};
  else if(p==='/api/crawl-import/preview')json=preview(req.postDataJSON().urls);
  else if(p==='/api/crawl-import/file')json={urls:[fb,yt],preview:preview([fb,yt])};
  else if(p==='/api/crawl-import/submit'){
   posts.push({body:req.postDataJSON(),key:req.headers()['idempotency-key']});
   if(lose)return route.abort('failed');json={submitted:2,runIds:['one','two'],duplicatesRemoved:1,replayed:true};
  }
  return route.fulfill({json});
 });
 await page.goto('http://127.0.0.1:5188/#sources');assert.equal(await page.locator('#crawl-source').inputValue(),'auto');
 await page.locator('#batch-urls').fill(yt);await page.locator('#crawl-url-file').setInputFiles({name:'urls.txt',mimeType:'text/plain',buffer:Buffer.from(fb+'\n'+yt)});
 await page.locator('#crawl-import-button').click();await page.getByText('Đã thêm 2 URL từ file. Kiểm tra danh sách rồi đưa vào hàng đợi.',{exact:true}).waitFor();
 assert.equal(await page.locator('#batch-urls').inputValue(),yt+'\n'+fb+'\n'+yt);assert.equal(posts.length,0);assert.equal(await page.locator('.crawl-preview-row').count(),3);
 await page.locator('#batch-button').click();await page.waitForFunction(()=>!SourceCollection.busy&&document.querySelector('#batch-result').textContent.includes('Chưa xác nhận'));assert.equal(posts.length,1);
 lose=false;await page.locator('#batch-button').click();await page.waitForFunction(()=>!SourceCollection.busy&&document.querySelector('#batch-result').textContent.includes('khôi phục'));assert.equal(posts.length,2);assert.equal(posts[0].key,posts[1].key);
 await page.locator('#batch-urls').fill(yt+'\nhttps://evil.test');await page.locator('#batch-button').click();await page.getByText('Sửa các dòng URL lỗi hoặc nguồn chưa bật trong danh sách kiểm tra.',{exact:true}).waitFor();assert.equal(posts.length,2);
 await page.locator('#batch-urls').fill(yt);await page.locator('#crawl-url-file').setInputFiles({name:'urls.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from('mock-parser-covered-in-api-tests')});
 await page.locator('#crawl-import-button').click();await page.getByText('Đã thêm 2 URL từ file. Kiểm tra danh sách rồi đưa vào hàng đợi.',{exact:true}).waitFor();assert.equal(posts.length,2);
 fs.mkdirSync('artifacts/ui-check/crawl-import',{recursive:true});await page.locator('#crawl-url-preview').screenshot({path:'artifacts/ui-check/crawl-import/preview.png'});
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.dataset.theme='dark');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);console.log('PASS auto default, TXT/XLSX imports append without crawl, mixed preview, dedup, invalid rows block queue, retry key, mobile');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
