const test = require('node:test');
const assert = require('node:assert/strict');
const routes = require('../public/workspace-routes.js');

test('legacy result routes alias cleanly onto their originating inline workflow pages', () => {
  assert.equal(routes.resolve('explore').page,'explore');
  assert.equal(routes.resolve('explore').section,'analysis');
  assert.equal(routes.resolve('problems').route,'explore');
  assert.equal(routes.resolve('problems').page,'explore');
  assert.equal(routes.resolve('problems').section,'analysis');
  assert.equal(routes.resolve('graph').page,'graph');
  assert.equal(routes.resolve('graph').section,'analysis');
  assert.equal(routes.resolve('thread').section,'feedback');
  assert.equal(routes.resolve('sources').section,'collection');
  assert.equal(routes.resolve('audiences').section,'collection');
});
test('collection and corpus analysis share the unified view while keeping distinct modes and sections', () => {
  assert.equal(routes.resolve('collect').page,routes.resolve('explore').page);
  assert.notEqual(routes.resolve('collect').mode,routes.resolve('explore').mode);
  assert.equal(routes.resolve('collected').route,'collect');
  assert.equal(routes.resolve('collected').mode,'collect');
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
  assert.equal(routes.resolve('billing').page,'billing');
  assert.equal(routes.resolve('billing').section,'account');
  assert.equal(routes.resolve('invoices').route,'billing');
  const inv = routes.resolve('/invoices/11111111-2222-3333-4444-555555555555');
  assert.equal(inv.route,'billing');
  assert.equal(inv.orderId,'11111111-2222-3333-4444-555555555555');
  assert.ok(!routes.primary.some(p=>['account','admin','pricing','billing'].includes(p.route)));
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
