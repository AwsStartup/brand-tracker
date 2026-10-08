// Read-only native platform search. No search engines, no CAPTCHA solving, no stealth plugins.
const {chromium}=require('playwright');
const readline=require('node:readline');
const targets={
 facebook:q=>'https://www.facebook.com/search/posts/?q='+encodeURIComponent(q),
 threads:q=>'https://www.threads.com/search?q='+encodeURIComponent(q)+'&serp_type=default',
 tiktok:q=>'https://www.tiktok.com/search/video?q='+encodeURIComponent(q),
 youtube:q=>'https://www.youtube.com/results?search_query='+encodeURIComponent(q),
 reddit:q=>'https://www.reddit.com/search/?q='+encodeURIComponent(q)+'&type=posts'
};
const selectors={facebook:'a[href*="/posts/"],a[href*="story_fbid="]',threads:'a[href*="/post/"],a[href*="/t/"]',
 tiktok:'a[href*="/video/"]',youtube:'a#video-title[href*="watch?v="],a[href^="/shorts/"]',reddit:'a[href*="/comments/"]'};
async function search(input){
 if(!targets[input.source]||typeof input.question!=='string'||!input.question.trim()||input.question.length>650||![1,2].includes(input.limit))throw Error('InvalidScope');
 let browser;
 try{
  browser=await chromium.launch({headless:true,...(input.channel?{channel:input.channel}:{})});
  const context=await browser.newContext({locale:'vi-VN',acceptDownloads:false,...(input.storageState?{storageState:input.storageState}:{})});
  const page=await context.newPage();page.setDefaultTimeout(2000);
  const response=await page.goto(targets[input.source](input.question),{waitUntil:'domcontentloaded',timeout:25000});
  if(response&&[401,403,404,429].includes(response.status()))return {urls:[],limitation:response.status()===429?'SearchRateLimited':response.status()===404?'NativeSearchPageUnavailable':'NativeSearchAccessDenied'};
  const urls=new Set();
  for(let round=0;round<4;round++){
   await page.waitForTimeout(1500);
   if(await page.locator('iframe[src*="captcha"],#captcha_container,[id*="captcha-verify"]').first().isVisible().catch(()=>false))return {urls:[],limitation:'NativeSearchChallenge'};
   const text=(await page.locator('body').innerText()).slice(0,20000);
   if(/Đã xảy ra lỗi|có vấn đề với máy chủ|Something went wrong|server error/i.test(text))return {urls:[],limitation:'NativeSearchPlatformError'};
   if(/log in to (search|see)|sign in to continue|đăng nhập để (tìm|xem)|đăng nhập hoặc đăng ký Threads|log in or sign up for threads|\/login(?:\/|\?)/i.test(text+' '+page.url()) || await page.locator('input[type="password"]').first().isVisible().catch(()=>false))return {urls:[],limitation:'NativeSearchLoginRequired'};
   for(const href of await page.locator(selectors[input.source]).evaluateAll(nodes=>nodes.map(n=>n.href)))urls.add(href);
   if(urls.size>=input.limit)break;
   await page.mouse.wheel(0,800);
  }
  return {urls:[...urls].slice(0,20),limitation:urls.size?null:'NativeSearchNoVisibleResults'};
 }catch(error){return {urls:[],limitation:/Executable doesn't exist|distribution.*not found/.test(error.message)?'NativeBrowserNotInstalled':error.name==='TimeoutError'?'NativeSearchTimeout':'NativeSearchUnavailable'};}
 finally{if(browser)await browser.close();}
}
if(require.main===module){
 const timer=setTimeout(()=>process.exit(2),45000);
 readline.createInterface({input:process.stdin}).once('line',async line=>{
  try{const result=await search(JSON.parse(line));process.stdout.write(JSON.stringify(result));}
  catch{process.stdout.write(JSON.stringify({urls:[],limitation:'InvalidScope'}));}
  finally{clearTimeout(timer);process.exit(0);}
 });
}
module.exports={search,targets};
