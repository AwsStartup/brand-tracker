const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const context = {window: {}};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, '../public/collection-result-model.js'), 'utf8'), context);
test('supplemental discovery has its own ranking and context labels without a fabricated native position', () => {
  const result = context.window.CollectionResultModel.from({id: 'fixture', state: 'Partial', progress: [{source: 'youtube', state: 'Partial', search: {
    urls: ['https://youtu.be/jNQXAC9IVRw'], ranking: 'gateway-discovery', contextMode: 'gateway:backup', limitation: 'GatewayDiscoveryOnly'
  }}]}, {names: {}, labels: {}, reason: code => code, timeLabels: {all: 'Tất cả'}});
  const search = result.platforms[0].search;
  assert.equal(search.rankingLabel, 'Kết quả tìm kiếm bổ sung');
  assert.equal(search.authLabel, 'Qua nguồn tìm kiếm bổ sung');
  assert.equal(search.hits[0].positionLabel, 'Chưa ghi vị trí quan sát');
  assert.equal(search.limitation, 'GatewayDiscoveryOnly');
});
