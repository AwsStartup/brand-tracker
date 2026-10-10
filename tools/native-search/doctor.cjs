// Administrator-only, read-only probe. No raw page HTML, account details or cookies in the report.
const fs=require('node:fs');const {search}=require('./search.cjs');const {sessionPath}=require('./session-state.cjs');
(async()=>{
 const args=process.argv.slice(2),qi=args.indexOf('--query');const question=qi>=0?args[qi+1]:'FPT';
 const sources=(qi>=0?args.slice(0,qi):args);if(!sources.length)sources.push('facebook','threads','tiktok');
 if(!question||sources.some(s=>!['facebook','threads','tiktok','youtube','reddit'].includes(s)))throw Error('Usage');
 for(const source of [...new Set(sources)]){
  const file=sessionPath(source,process.env.TOPPROBLEM_NATIVE_SESSION_DIRECTORY),present=fs.existsSync(file);
  const result=await search({source,question,limit:3,channel:process.platform==='win32'?'msedge':undefined,storageState:present?file:undefined});
  console.log(JSON.stringify({source,session:present?'PresentUnverified':'Missing',search:result.urls?.length?'ResultsObserved':'Unavailable',
   count:result.urls?.length||0,limitation:result.limitation||null,observedUtc:new Date().toISOString(),
   collection:'NotProbed',note:'Search success does not verify comment access.'}));
 }
})().catch(()=>{console.error('Không kiểm tra được. Dùng: node tools/native-search/doctor.cjs [facebook threads tiktok] --query "FPT"');process.exitCode=1;});
