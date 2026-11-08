// Read-only native platform search. No search engines, no CAPTCHA solving, no stealth plugins.
const {chromium}=require('playwright');
const readline=require('node:readline');
const {targets,sorts,timeRanges,rankedHits,readCards,readTikTokSearchPayload}=require('./providers.cjs');
const {loadSession}=require('./session-state.cjs');
// Result text can itself mention login/errors. Only classify a wall when no usable results are visible.
function pageLimitation({url,text='',password=false,challenge=false,hits=0}){
 if(challenge)return 'NativeSearchChallenge';
 if(password||/\/(?:login|checkpoint)(?:\/|\?|$)/i.test(url))return 'NativeSearchLoginRequired';
 if(hits)return null;
 if(/Đã xảy ra lỗi|có vấn đề với máy chủ|Something went wrong|server error/i.test(text))return 'NativeSearchPlatformError';
 if(/log in to (search|see)|sign in to continue|đăng nhập để (tìm|xem)|đăng nhập hoặc đăng ký Threads|log in or sign up for threads/i.test(text))return 'NativeSearchLoginRequired';
 return null;
}
function parseRetryAfter(raw,now=Date.now()){
 if(typeof raw!=='string'||!raw.trim())return null;
 const parsed=/^\d{1,10}$/.test(raw.trim())?now+Number(raw.trim())*1000:Date.parse(raw);
 return Number.isFinite(parsed)&&parsed>now&&parsed<253402214400000?new Date(parsed).toISOString():null;
}
async function search(input){
 if(!Object.hasOwn(targets,input.source)||typeof input.question!=='string'||!input.question.trim()||input.question.length>650||!Number.isInteger(input.limit)||input.limit<1||input.limit>20)throw Error('InvalidScope');
 input.question=input.question.trim();
 const sort=input.sort??'relevance';if(!sorts[input.source].includes(sort))throw Error('InvalidScope');
 const timeRange=input.timeRange??'all';if(!timeRanges[input.source].includes(timeRange))throw Error('InvalidScope');
 let browser;const candidates=[],nativeCandidates=[];let hits=[],contextMode=null,responseBatch=0,retryAfterUtc=null;
 const result=limitation=>({urls:hits.map(h=>h.url),hits,query:input.question,searchUrl:targets[input.source](input.question,sort,timeRange),
  ranking:input.source==='threads'&&sort==='relevance'?'platform-top':'platform-'+sort,timeRange,observedUtc:new Date().toISOString(),contextMode,locale:'vi-VN',retryAfterUtc,limitation});
 try{
  const session=input.storageState?loadSession(input.source,input.storageState):{};
  if(session.limitation)return result(session.limitation);
  contextMode=session.storageState?'saved-session':'anonymous';
  browser=await chromium.launch({headless:true,...(input.channel?{channel:input.channel}:{})});
  const context=await browser.newContext({locale:'vi-VN',acceptDownloads:false,...session});
  const page=await context.newPage();page.setDefaultTimeout(2000);
  const pending=new Set();
  if(input.source==='tiktok')page.on('response',response=>{
   const url=response.url();if(!url.startsWith('https://www.tiktok.com/api/search/item/full/?'))return;
   const batch=++responseBatch;
   const task=(async()=>{try{
    const body=await response.body();if(body.length>2000000)return;
    nativeCandidates.push(...readTikTokSearchPayload(JSON.parse(body.toString('utf8')),url,input.question).map(hit=>({...hit,observationBatch:batch})));
   }catch{}})();pending.add(task);task.finally(()=>pending.delete(task));
  });
  const response=await page.goto(targets[input.source](input.question,sort,timeRange),{waitUntil:'domcontentloaded',timeout:25000});
  if(response){
   const raw=await response.headerValue('retry-after');
   retryAfterUtc=parseRetryAfter(raw);
  }
  if(response&&[401,403,404,429].includes(response.status()))return result(response.status()===429?'SearchRateLimited':response.status()===404?'NativeSearchPageUnavailable':'NativeSearchAccessDenied');
  for(let round=0;round<6;round++){
   await page.waitForTimeout(1500);
   const challenge=await page.locator('iframe[src*="captcha"],#captcha_container,[id*="captcha-verify"]').first().isVisible().catch(()=>false);
   if(challenge)return result('NativeSearchChallenge');
   const text=(await page.locator('body').innerText()).slice(0,20000);
   await Promise.all([...pending]);
   candidates.push(...(await page.evaluate(readCards,input.source)).map(hit=>({...hit,observationBatch:round+1})));
   hits=rankedHits(input.source,nativeCandidates.length?nativeCandidates.sort((a,b)=>a.observationBatch-b.observationBatch||a.nativePosition-b.nativePosition):candidates,input.limit);
   const limitation=pageLimitation({url:page.url(),text,hits:hits.length,password:await page.locator('input[type="password"]').first().isVisible().catch(()=>false)});
   if(limitation)return result(limitation);
   if(hits.length>=input.limit)break;
   await page.mouse.wheel(0,800);
  }
  return result(hits.length?null:'NativeSearchNoVisibleResults');
 }catch(error){return result(/Executable doesn't exist|distribution.*not found/.test(error.message)?'NativeBrowserNotInstalled':error.name==='TimeoutError'?'NativeSearchTimeout':'NativeSearchUnavailable');}
 finally{if(browser)await browser.close().catch(()=>{});}
}
if(require.main===module){
 const timer=setTimeout(()=>process.exit(2),45000);
 readline.createInterface({input:process.stdin}).once('line',async line=>{
  try{const result=await search(JSON.parse(line));process.stdout.write(JSON.stringify(result));}
  catch{process.stdout.write(JSON.stringify({urls:[],limitation:'InvalidScope'}));}
  finally{clearTimeout(timer);process.exit(0);}
 });
}
module.exports={search,targets,pageLimitation,parseRetryAfter};
