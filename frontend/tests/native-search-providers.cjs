const assert=require('node:assert/strict');
const {chromium}=require('../../tools/native-search/node_modules/playwright');
const {targets,sorts,timeRanges,canonical,rankedHits,readCards,readTikTokSearchPayload}=require('../../tools/native-search/providers.cjs');
(async()=>{
 const query='FPT lỗi mạng & giá';
 for(const target of Object.values(targets))assert.equal(new URL(target(query)).searchParams.get('q')||new URL(target(query)).searchParams.get('search_query'),query);
 assert.equal(new URL(targets.threads(query)).searchParams.get('serp_type'),'top');
 assert.equal(new URL(targets.youtube(query)).searchParams.get('sp'),'EgIQAfABAQ==');
 assert.equal(new URL(targets.youtube(query,'popular')).searchParams.get('sp'),'CAMSAhAB');
 assert.equal(new URL(targets.threads(query,'recent')).searchParams.get('serp_type'),'recent');
 assert.equal(new URL(targets.reddit(query,'recent')).searchParams.get('sort'),'new');
 assert.equal(new URL(targets.reddit(query,'top')).searchParams.get('sort'),'top');
 assert.deepEqual(sorts.facebook,['relevance']);assert.equal(sorts.youtube.includes('recent'),false);
 for(const [range,params] of Object.entries({day:'CAMSBAgCEAE=',week:'CAMSBAgDEAE=',month:'CAMSBAgEEAE=',year:'CAMSBAgFEAE='}))assert.equal(new URL(targets.youtube(query,'popular',range)).searchParams.get('sp'),params);
 assert.equal(new URL(targets.youtube(query,'relevance','week')).searchParams.get('sp'),'EgQIAxAB');
 assert.equal(new URL(targets.reddit(query,'top','week')).searchParams.get('t'),'week');
 assert.deepEqual(timeRanges.threads,['all']);
 await assert.rejects(()=>require('../../tools/native-search/search.cjs').search({source:'threads',question:query,limit:5,timeRange:'week'}),/InvalidScope/);
 await assert.rejects(()=>require('../../tools/native-search/search.cjs').search({source:'youtube',question:query,limit:5,sort:'recent'}),/InvalidScope/);
 assert.equal(canonical('youtube','https://evil.test/watch?v=abcdefghijk'),null);
 assert.equal(canonical('youtube','https://youtube.com.evil.test/watch?v=abcdefghijk'),null);
 assert.equal(canonical('youtube','javascript:alert(1)'),null);
 assert.equal(canonical('facebook','https://www.facebook.com/groups/608821322646056/permalink/3126358697558960/?rdid=track'),'https://www.facebook.com/groups/608821322646056/permalink/3126358697558960/');
 const payload={item_list:[{id:'123456789012345',desc:'Phản hồi mạng',author:{uniqueId:'fpt.test'}},{id:'invalid',author:{uniqueId:'fake'}}]};
 const searchUrl='https://www.tiktok.com/api/search/item/full/?keyword='+encodeURIComponent(query);
 assert.equal(readTikTokSearchPayload(payload,searchUrl,query).length,1);
 assert.equal(readTikTokSearchPayload(payload,searchUrl,'unrelated').length,0);
 assert.equal(readTikTokSearchPayload(payload,'https://evil.test/api/search/item/full/?keyword='+encodeURIComponent(query),query).length,0);
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage();
  await page.setContent(`<ytd-search><div id="contents">
   <ytd-ad-slot-renderer><ytd-video-renderer><a id="video-title" href="https://www.youtube.com/watch?v=adsadsadsad">Sponsored</a></ytd-video-renderer></ytd-ad-slot-renderer>
   <ytd-video-renderer><a id="video-title" title="Kết quả đầu" href="https://www.youtube.com/watch?v=abcdefghijk&tracking=x">First</a><p>Mô tả video</p></ytd-video-renderer>
   <ytd-video-renderer><a id="video-title" href="https://www.youtube.com/watch?v=abcdefghijk">Duplicate</a></ytd-video-renderer>
   <ytd-video-renderer><a id="video-title" href="https://www.youtube.com/watch?v=lmnopqrstuv">Second</a></ytd-video-renderer>
   <ytd-video-renderer style="display:none"><a id="video-title" href="https://www.youtube.com/watch?v=hidden00000">Hidden</a></ytd-video-renderer>
  </div></ytd-search><a href="https://www.youtube.com/watch?v=recommend00">Recommendation</a>`);
  const hits=rankedHits('youtube',await page.evaluate(readCards,'youtube'),20);
  assert.equal(hits.length,2);assert.deepEqual(hits.map(h=>h.rank),[1,2]);assert.equal(hits[0].title,'Kết quả đầu');assert.match(hits[0].snippet,/Mô tả/);
  assert.equal(rankedHits('youtube',hits,1).length,1);
  await page.setContent('<main><article role="article"><a href="https://www.facebook.com/groups/608821322646056/permalink/3126358697558960/?rdid=x">Bài trong nhóm</a></article></main>');
  // Facebook's main landmark is explicit in the current native page.
  await page.locator('main').evaluate(n=>n.setAttribute('role','main'));
  assert.equal(rankedHits('facebook',await page.evaluate(readCards,'facebook'),20).length,1);
 }finally{await browser.close();}
 console.log('PASS native query encoding, top/video filters, organic card scope, ad/hidden exclusion, canonical dedup, ranks and Facebook public group links');
})().catch(e=>{console.error(e);process.exitCode=1;});
