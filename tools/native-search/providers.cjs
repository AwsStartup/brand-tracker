// Platform search URLs and conservative result extraction. No external web search.
const targets={
 facebook:q=>'https://www.facebook.com/search/posts/?q='+encodeURIComponent(q),
 threads:(q,sort='relevance')=>'https://www.threads.com/search?q='+encodeURIComponent(q)+'&serp_type='+(sort==='recent'?'recent':'top'),
 tiktok:q=>'https://www.tiktok.com/search/video?q='+encodeURIComponent(q),
 youtube:(q,sort='relevance',range='all')=>'https://www.youtube.com/results?search_query='+encodeURIComponent(q)+'&sp='+encodeURIComponent(youtubeParams(sort,range)),
 reddit:(q,sort='relevance',range='all')=>'https://www.reddit.com/search/?q='+encodeURIComponent(q)+'&type=posts&sort='+(sort==='recent'?'new':sort)+'&t='+encodeURIComponent(range)
};
const sorts={facebook:['relevance'],threads:['relevance','recent'],tiktok:['relevance'],youtube:['relevance','popular'],reddit:['relevance','recent','top']};
const timeRanges={facebook:['all'],threads:['all'],tiktok:['all'],youtube:['all','day','week','month','year'],reddit:['all','hour','day','week','month','year']};
function youtubeParams(sort,range){
 if(range==='all')return sort==='popular'?'CAMSAhAB':'EgIQAfABAQ==';
 const code={day:2,week:3,month:4,year:5}[range];if(!code)throw Error('InvalidScope');
 return Buffer.from(sort==='popular'?[8,3,18,4,8,code,16,1]:[18,4,8,code,16,1]).toString('base64');
}
function canonical(source,href){
 try{
  const u=new URL(href);if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const host=u.hostname.replace(/^www\./,'');let m;
  if(source==='youtube'&&host==='youtube.com'){
   const id=u.pathname==='/watch'?u.searchParams.get('v'):(/^\/shorts\/([\w-]{11})(?:\/|$)/.exec(u.pathname)||[])[1];
   return /^[\w-]{11}$/.test(id||'')?'https://www.youtube.com/watch?v='+id:null;
  }
  if(source==='tiktok'&&host==='tiktok.com'&&(m=/^\/@([\w.-]+)\/video\/(\d+)\/?$/.exec(u.pathname)))return 'https://www.tiktok.com/@'+m[1]+'/video/'+m[2];
  if(source==='threads'&&['threads.com','threads.net'].includes(host)&&(m=/^\/(?:@[\w.]+\/)?(?:post|t)\/([\w-]{5,11})\/?$/.exec(u.pathname)))return 'https://www.threads.com'+u.pathname.replace(/\/$/,'');
  if(source==='reddit'&&host==='reddit.com'&&(m=/\/comments\/([a-z0-9]+)(?:\/|$)/.exec(u.pathname)))return 'https://www.reddit.com/comments/'+m[1]+'/';
  if(source==='facebook'&&['facebook.com','m.facebook.com'].includes(host)){
   if(u.searchParams.has('comment_id')||u.searchParams.has('reply_comment_id'))return null;
   if(/^\/groups\/[^/]+\/(?:permalink|posts)\/[^/]+\/?$/.test(u.pathname)||/^\/[^/]+\/posts\/[^/]+\/?$/.test(u.pathname))return 'https://www.facebook.com'+u.pathname;
   if(u.pathname==='/permalink.php'||u.pathname==='/story.php'){
    const id=u.searchParams.get('id'),post=u.searchParams.get('story_fbid');
    if(/^\d+$/.test(id||'')&&/^[\w]+$/.test(post||''))return 'https://www.facebook.com/permalink.php?story_fbid='+post+'&id='+id;
   }
  }
 }catch{}return null;
}
function rankedHits(source,candidates,limit){
 const seen=new Set(),hits=[];
 for(const c of candidates){const url=canonical(source,c.url);if(!url)continue;
  const u=new URL(url),identity=source==='threads'?u.pathname.split('/').at(-1):source==='tiktok'?u.pathname.split('/').at(-1):source==='facebook'?(u.searchParams.get('story_fbid')||u.pathname.replace(/\/$/,'').split('/').at(-1)):url;
  if(seen.has(identity))continue;seen.add(identity);
  const count=n=>Number.isInteger(n)&&n>=0&&n<=2147483647?n:null;
  const date=typeof c.publishedUtc==='string'?Date.parse(c.publishedUtc):NaN;
  const views=source==='youtube'?parseYouTubeViewLabel(c.viewLabel):c.viewCount;
  hits.push({url,rank:hits.length+1,title:typeof c.title==='string'?c.title.trim().slice(0,500):null,snippet:typeof c.snippet==='string'?c.snippet.trim().slice(0,1000):null,
   viewCount:Number.isSafeInteger(views)&&views>=0?views:null,
   score:count(c.score),reportedComments:count(c.reportedComments),publishedUtc:Number.isFinite(date)&&date>=0&&date<=Date.now()+86400000?new Date(date).toISOString():null,
   nativePosition:Number.isInteger(c.nativePosition)&&c.nativePosition>0&&c.nativePosition<=10000?c.nativePosition:null,
   observationBatch:Number.isInteger(c.observationBatch)&&c.observationBatch>0&&c.observationBatch<=100?c.observationBatch:null,
   positionScope:['visible-organic-links','native-response-items'].includes(c.positionScope)?c.positionScope:null,
   observationMethod:['dom','native-response'].includes(c.observationMethod)?c.observationMethod:null});
  if(hits.length>=limit)break;
 }return hits;
}
function parseYouTubeViewLabel(label){
 if(typeof label!=='string')return null;
 const match=/^([\d.,]+)\s*(k|m|b|n|tr|t|nghìn|triệu|tỷ)?\s*(?:lượt xem|views?)$/iu.exec(label.trim());
 if(!match)return null;
 const [,value,suffix]=match;
 if(!suffix)return /^\d+$|^\d{1,3}([.,])\d{3}(?:\1\d{3})*$/.test(value)?Number(value.replace(/[.,]/g,'')):null;
 if(!/^\d+(?:[.,]\d+)?$/.test(value))return null;
 const scale={k:1e3,n:1e3,nghìn:1e3,m:1e6,tr:1e6,triệu:1e6,b:1e9,t:1e9,tỷ:1e9};
 return Math.round(Number(value.replace(',','.'))*scale[suffix.toLowerCase()]);
}
// Observe only the search request made by the native TikTok page for this exact query.
function readTikTokSearchPayload(payload,responseUrl,query){
 let u;try{u=new URL(responseUrl);}catch{return [];}
 if(u.hostname!=='www.tiktok.com'||u.pathname!=='/api/search/item/full/'||u.searchParams.get('keyword')!==query)return [];
 if(payload?.status_code!=null&&payload.status_code!==0||!Array.isArray(payload?.item_list))return [];
 return payload.item_list.slice(0,100).flatMap((v,index)=>/^\d+$/.test(String(v?.id))&&/^[\w.-]+$/.test(v?.author?.uniqueId||'')?[{
  url:'https://www.tiktok.com/@'+v.author.uniqueId+'/video/'+v.id,title:typeof v.desc==='string'?v.desc:null,
  snippet:typeof v.desc==='string'?v.desc:null,score:v.stats?.diggCount,reportedComments:v.stats?.commentCount,viewCount:v.stats?.playCount,
  publishedUtc:Number.isInteger(Number(v.createTime))&&Number(v.createTime)>0&&Number(v.createTime)<=253402300799?new Date(Number(v.createTime)*1000).toISOString():null,
  nativePosition:index+1,positionScope:'native-response-items',observationMethod:'native-response'
 }]:[]);
}
// Runs inside the browser. Read visible search cards, excluding ads and recommended shelves.
function readCards(source){
 const selectors={youtube:'ytd-search #contents ytd-video-renderer a#video-title',
  facebook:'[role="main"] a[href*="/posts/"],[role="main"] a[href*="/permalink/"],[role="main"] a[href*="story_fbid="]',
  threads:'main a[href*="/post/"],main a[href*="/t/"],[role="main"] a[href*="/post/"],[role="main"] a[href*="/t/"]',
  tiktok:'[data-e2e="search_video-item"] a[href*="/video/"], [data-e2e="search-card-video-container"] a[href*="/video/"]',
  reddit:'shreddit-post a[slot="title"],a[data-testid="post-title"]'};
 return [...document.querySelectorAll(selectors[source])].filter(a=>a.getClientRects().length&&!a.closest('ytd-ad-slot-renderer,ytd-promoted-sparkles-web-renderer,[data-sponsored="true"]')).flatMap((a,index)=>{
  const card=a.closest('ytd-video-renderer,article,[role="article"],[data-e2e="search_video-item"],[data-e2e="search-card-video-container"],shreddit-post,[data-pressable-container="true"]');
  if(source==='facebook'&&card&&[...card.querySelectorAll('a,span[aria-label]')].some(n=>/^(Sponsored|Được tài trợ)$/i.test(n.getAttribute('aria-label')||n.innerText?.trim()||'')))return [];
  const content=source==='facebook'?card?.querySelector('[data-ad-preview="message"],[data-ad-comet-preview="message"]')?.innerText:source==='threads'?card?.innerText:null;
  const snippet=(content||card?.innerText||'').slice(0,1000);
  const viewLabel=source==='youtube'&&card?[...card.querySelectorAll('#metadata-line span')]
   .flatMap(n=>[n.getAttribute('aria-label'),n.innerText]).find(text=>typeof text==='string'&&/(?:lượt xem|views?)$/iu.test(text.trim())):null;
  return [{url:a.href,title:(content||a.getAttribute('title')||a.innerText||a.getAttribute('aria-label')||snippet).slice(0,500),snippet,
   viewLabel,
   publishedUtc:card?.querySelector('time[datetime]')?.getAttribute('datetime')||null,
   nativePosition:index+1,positionScope:'visible-organic-links',observationMethod:'dom'}];
 });
}
module.exports={targets,sorts,timeRanges,canonical,rankedHits,readCards,readTikTokSearchPayload};
