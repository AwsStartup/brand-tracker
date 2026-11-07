// Verify the exact browser package used by native search. No external navigation or session reads.
const {chromium}=require('playwright');
(async()=>{
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage();await page.goto('data:text/html,<title>BrandTracker runtime probe</title>');
  if(await page.title()!=='BrandTracker runtime probe')throw Error('ProbeFailed');
  process.stdout.write(JSON.stringify({ready:true,code:'BrowserReady'}));
 }catch(error){process.stdout.write(JSON.stringify({ready:false,code:/Executable doesn't exist|distribution.*not found/.test(error.message)?'BrowserMissing':'BrowserLaunchFailed'}));}
 finally{if(browser)await browser.close().catch(()=>{});}
})().catch(()=>{process.stdout.write(JSON.stringify({ready:false,code:'BrowserLaunchFailed'}));process.exitCode=1;});
