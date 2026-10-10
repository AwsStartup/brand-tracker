// Run explicitly by the administrator. Credentials are entered only on the platform's own page.
const {chromium}=require('playwright');const readline=require('node:readline');
const {origins,sessionPath,loadSession,saveSession}=require('./session-state.cjs');const fs=require('node:fs');
(async()=>{
 const source=process.argv[2];if(!origins[source])throw Error('Usage: node tools/native-search/session.cjs facebook|threads|tiktok|youtube|reddit');
 const directory=process.env.TOPPROBLEM_NATIVE_SESSION_DIRECTORY;
 const file=sessionPath(source,directory),existing=fs.existsSync(file)?loadSession(source,file):{};
 const browser=await chromium.launch({headless:false,...(process.platform==='win32'?{channel:'msedge'}:{})});
 try{
  const context=await browser.newContext({locale:'vi-VN',acceptDownloads:false,...(!existing.limitation?existing:{})});const page=await context.newPage();await page.goto(origins[source]);
  console.log('Đăng nhập trực tiếp trong cửa sổ trình duyệt. Không gửi mật khẩu hoặc cookie vào chat.');
  const rl=readline.createInterface({input:process.stdin,output:process.stdout});
  await new Promise(resolve=>rl.question('Sau khi đăng nhập xong, nhấn Enter để lưu phiên riêng cho bộ tìm kiếm: ',resolve));rl.close();
  await saveSession(source,context,directory);console.log('Đã lưu phiên riêng cho search và tải bình luận. Chạy doctor.cjs để kiểm tra truy cập thực tế.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error.message==='NativeSessionLoginIncomplete'?'Chưa thấy phiên đăng nhập hoàn tất; giữ nguyên phiên đã lưu trước đó.':'Không tạo được phiên. Kiểm tra nền tảng và cài Playwright/Edge theo tài liệu.');process.exitCode=1;});
