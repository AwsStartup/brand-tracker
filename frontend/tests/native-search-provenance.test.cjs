const {test} = require('node:test');
const assert = require('node:assert/strict');
const {rankedHits, readTikTokSearchPayload} = require('../../tools/native-search/providers.cjs');

test('accepted rank and observed position remain distinct after rejection and dedupe', () => {
  const observation = {observationBatch: 2, positionScope: 'visible-organic-links', observationMethod: 'dom'};
  const hits = rankedHits('youtube', [
    {url: 'https://invalid.test/watch?v=abcdefghijk', nativePosition: 1, ...observation},
    {url: 'https://www.youtube.com/watch?v=abcdefghijk', nativePosition: 2, ...observation},
    {url: 'https://www.youtube.com/watch?v=abcdefghijk', nativePosition: 3, ...observation},
    {url: 'https://www.youtube.com/watch?v=lmnopqrstuv', nativePosition: 4, ...observation}
  ], 20);
  assert.deepEqual(hits.map(hit => [hit.rank, hit.nativePosition, hit.observationBatch]), [[1, 2, 2], [2, 4, 2]]);
  assert.equal(hits[0].positionScope, 'visible-organic-links');
  assert.equal(hits[0].observationMethod, 'dom');
});

test('legacy and malformed observations stay unknown', () => {
  const [hit] = rankedHits('youtube', [{url: 'https://www.youtube.com/watch?v=abcdefghijk', nativePosition: -1,
    observationBatch: '2', positionScope: 'global-top', observationMethod: '<img>'}], 20);
  assert.equal(hit.nativePosition, null);
  assert.equal(hit.observationBatch, null);
  assert.equal(hit.positionScope, null);
  assert.equal(hit.observationMethod, null);
});

test('native response positions survive unsupported items within the observed batch', () => {
  const hits = readTikTokSearchPayload({status_code: 0, item_list: [
    {id: 'invalid'}, {id: '1234567890123456', author: {uniqueId: 'fixture'}, desc: 'Mẫu', stats: {playCount: 7632, commentCount: 18}}
  ]}, 'https://www.tiktok.com/api/search/item/full/?keyword=AWS', 'AWS');
  assert.equal(hits[0].nativePosition, 2);
  assert.equal(hits[0].positionScope, 'native-response-items');
  assert.equal(hits[0].observationMethod, 'native-response');
  assert.equal(rankedHits('tiktok', hits, 10)[0].viewCount, 7632);
  assert.equal(rankedHits('tiktok', hits, 10)[0].reportedComments, 18);
});

test('YouTube view labels support Vietnamese and English counts while missing stays unknown', () => {
  const labels = ['1,2 Tr lượt xem', '12,345 views', '0 lượt xem', '3 days ago', '2 videos'];
  const hits = rankedHits('youtube', labels.map((viewLabel, index) => ({
    url: `https://www.youtube.com/watch?v=abcdefghij${index}`, viewLabel
  })), 20);
  assert.deepEqual(hits.map(hit => hit.viewCount), [1200000, 12345, 0, null, null]);
});
