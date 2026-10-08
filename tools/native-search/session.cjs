// Run explicitly by the administrator. Credentials are entered only on the platform's own page.
const {chromium}=require('playwright');const path=require('node:path');const fs=require('node:fs');const readline=require('node:readline');
const origins={facebook:'https://www.facebook.com/',threads:'https://www.threads.com/',tiktok:'https://www.tiktok.com/',youtube:'https://www.youtube.com/',reddit:'https://www.reddit.com/'};
(async()=>{
 const source=process.argv[2];if(!origins[source])throw Error('Usage: node tools/native-search/session.cjs facebook|threads|tiktok|youtube|reddit');
 const directory=path.resolve(__dirname,'../../.secrets/native-search');fs.mkdirSync(directory,{recursive:true});
 const browser=await chromium.launch({headless:false,...(process.platform==='win32'?{channel:'msedge'}:{})});
 try{
  const context=await browser.newContext({locale:'vi-VN',acceptDownloads:false});const page=await context.newPage();await page.goto(origins[source]);
  console.log('Đăng nhập trực tiếp trong cửa sổ trình duyệt. Không gửi mật khẩu hoặc cookie vào chat.');
  const rl=readline.createInterface({input:process.stdin,output:process.stdout});
  await new Promise(resolve=>rl.question('Sau khi đăng nhập xong, nhấn Enter để lưu phiên riêng cho bộ tìm kiếm: ',resolve));rl.close();
  await context.storageState({path:path.join(directory,source+'.json')});console.log('Đã lưu phiên trong .secrets/native-search. Giữ thư mục này riêng trên server.');
 }finally{await browser.close();}
})().catch(()=>{console.error('Không tạo được phiên. Kiểm tra nền tảng và cài Playwright/Edge theo tài liệu.');process.exitCode=1;});
