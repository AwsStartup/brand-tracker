const test = require('node:test');
const assert = require('node:assert/strict');
const routes = require('../public/workspace-routes.js');

test('legacy data pages keep physical contracts while sharing one navigation parent', () => {
  for(const name of ['explore','problems','graph']) {
    assert.equal(routes.resolve(name).page,name);
    assert.equal(routes.resolve(name).section,'analysis');
  }
  assert.equal(routes.resolve('thread').section,'feedback');
  assert.equal(routes.resolve('sources').section,'collection');
  assert.equal(routes.resolve('audiences').section,'collection');
});
test('collection input and output remain separate from corpus analysis using the existing views', () => {
  assert.equal(routes.resolve('collect').page,routes.resolve('explore').page);
  assert.notEqual(routes.resolve('collect').mode,routes.resolve('explore').mode);
  assert.equal(routes.resolve('collected').page,routes.resolve('problems').page);
  assert.notEqual(routes.resolve('collected').section,routes.resolve('problems').section);
});
test('brands and cases use one CRM store with explicit independent sections', () => {
  assert.equal(routes.resolve('brands').page,routes.resolve('crm').page);
  assert.equal(routes.resolve('brands').crmTab,'brands');
  assert.equal(routes.resolve('crm').crmTab,'cases');
  assert.equal(new Set(routes.primary.map(p=>p.section)).size,5);
  assert.ok(routes.primary.every(p=>routes.resolve(p.route).section===p.section));
});
test('unknown and object prototype route names land on brands without injecting a route', () => {
  for(const name of ['',undefined,'__proto__','constructor','<script>','crm?unsafe=1']) {
    assert.equal(routes.resolve(name).route,'brands');
  }
  assert.equal(routes.resolve('#collect').route,'collect');
});
test('billing and account remain utilities instead of duplicate business sections', () => {
  assert.equal(routes.resolve('account').section,routes.resolve('pricing').section);
  assert.ok(!routes.primary.some(p=>['account','admin','pricing'].includes(p.route)));
});

test('admin subpages retain the protected admin entry and resolve to one explicit screen', () => {
  const pages = ['customers','plans','orders','payments','audit','operations','system-config','collection','measurement','ai-calls','email','widgets'];
  assert.equal(routes.resolve('admin').adminPage,'overview');
  for(const name of pages) {
    const route=routes.resolve('admin/'+name);
    assert.equal(route.page,'admin');
    assert.equal(route.section,'admin');
    assert.equal(route.adminPage,name);
    assert.ok(routes.routes.includes('admin/'+name));
  }
  for(const name of ['admin/unknown','admin/__proto__','admin/orders?unsafe=1']) {
    assert.equal(routes.resolve(name).route,'brands');
  }
});
