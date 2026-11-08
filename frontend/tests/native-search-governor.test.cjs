const test=require('node:test'),assert=require('node:assert/strict');
const {parseRetryAfter}=require('../../tools/native-search/search.cjs');
const now=Date.parse('2026-11-08T10:00:00Z');
test('native Retry-After keeps both delta seconds and HTTP-date deadlines',()=>{
 assert.equal(parseRetryAfter('120',now),'2026-11-08T10:02:00.000Z');
 assert.equal(parseRetryAfter('Sun, 08 Nov 2026 12:00:00 GMT',now),'2026-11-08T12:00:00.000Z');
});
test('native invalid, past, empty and out-of-bounds deadlines remain unknown',()=>{
 for(const raw of [null,undefined,'','garbage','-1','0','Sun, 01 Nov 2026 12:00:00 GMT','99999999999999999999999'])assert.equal(parseRetryAfter(raw,now),null);
});
