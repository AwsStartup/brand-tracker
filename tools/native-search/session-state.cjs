const fs=require('node:fs'),path=require('node:path');
const origins={facebook:'https://www.facebook.com/',threads:'https://www.threads.com/',tiktok:'https://www.tiktok.com/',youtube:'https://www.youtube.com/',reddit:'https://www.reddit.com/'};
const sessionPath=(source,directory)=>path.join(directory||path.resolve(__dirname,'../../.secrets/native-search'),source+'.json');
function allowed(source,host){return [source+'.com','www.'+source+'.com',...(source==='threads'?['threads.net','www.threads.net']:[]),...(source==='facebook'?['m.facebook.com']:[])].includes(host);}
function authCookie(source,c){return ({facebook:['c_user','xs'],threads:['sessionid'],tiktok:['sessionid','sessionid_ss']}[source]||[]).includes(c.name);}
function loadSession(source,file){
 try{
  if(fs.statSync(file).size>1000000)throw Error();
  const state=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!Array.isArray(state.cookies)||state.cookies.length>1000||!Array.isArray(state.origins))throw Error();
  const scoped=state.cookies.filter(c=>typeof c.domain==='string'&&allowed(source,c.domain.replace(/^\./,'')));
  const cookies=scoped.filter(c=>c.expires===-1||c.expires===0||c.expires>Date.now()/1000);
  const authNames=new Set(cookies.filter(c=>c.value&&authCookie(source,c)).map(c=>c.name));
  const authenticated=source==='facebook'?authNames.has('c_user')&&authNames.has('xs'):authNames.size>0;
  if(scoped.some(c=>authCookie(source,c))&&!authenticated)return {limitation:'NativeSessionExpired'};
  const origins=state.origins.filter(o=>{try{const u=new URL(o.origin);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&allowed(source,u.hostname);}catch{return false;}});
  let proxy;
  if(typeof state.proxyUrl==='string'&&state.proxyUrl.length<=512){
   const pu=new URL(state.proxyUrl);
   if(!['http:','https:','socks5:'].includes(pu.protocol)||['localhost','127.0.0.1','::1','169.254.169.254'].includes(pu.hostname))throw Error();
   proxy={server:`${pu.protocol}//${pu.host}`,...(pu.username?{username:decodeURIComponent(pu.username)}:{}),...(pu.password?{password:decodeURIComponent(pu.password)}:{})};
  }
  return {storageState:{cookies,origins},userAgent:typeof state.userAgent==='string'&&state.userAgent.length<=1024&&!/[\r\n]/.test(state.userAgent)?state.userAgent:undefined,...(proxy?{proxy}:{})};
 }catch{return {limitation:'NativeSessionInvalid'};}
}
async function saveSession(source,context,directory){
 const state=await context.storageState();
 state.cookies=state.cookies.filter(c=>allowed(source,c.domain.replace(/^\./,'')));
 state.origins=state.origins.filter(o=>{try{const u=new URL(o.origin);return u.protocol==='https:'&&!u.port&&allowed(source,u.hostname);}catch{return false;}});
 if(['facebook','threads','tiktok'].includes(source)){
  const names=new Set(state.cookies.filter(c=>(c.expires<=0||c.expires>Date.now()/1000)&&c.value).map(c=>c.name));
  const present=source==='facebook'?names.has('c_user')&&names.has('xs'):source==='threads'?names.has('sessionid'):names.has('sessionid')||names.has('sessionid_ss');
  if(!present)throw Error('NativeSessionLoginIncomplete');
 }
 const page=context.pages()[0];state.userAgent=page?await page.evaluate(()=>navigator.userAgent):undefined;
 const file=sessionPath(source,directory);fs.mkdirSync(path.dirname(file),{recursive:true});
 const temp=file+'.'+process.pid+'.tmp';
 try{fs.writeFileSync(temp,JSON.stringify(state),{mode:0o600});fs.renameSync(temp,file);}
 finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
 return {source,state:'SessionSavedUnverified'};
}
module.exports={origins,sessionPath,loadSession,saveSession};
