const {test}=require('node:test'),assert=require('node:assert/strict');
const {normalize,groups,sameIds}=require('../public/evidence-selection-model.js');

test('pinned evidence groups by source post and deduplicates problem/comment anchors',()=>{
  assert.deepEqual(groups([
    {id:'post',kind:'Post',postId:'p',contentId:'p'},
    {id:'c',kind:'Comment',postId:'p',contentId:'c'},
    {id:'issue',kind:'Problem',postId:'p',contentId:'c'},
    {id:'topic',kind:'Topic',postId:'p',contentId:'label'},
    {id:'reply',kind:'Comment',postId:'q',contentId:'r'},
    {id:'root-issue',kind:'Problem',postId:'p',contentId:'p'},
    {id:'missing',kind:'Comment',contentId:'absent'}
  ]),[{postId:'p',contentIds:['c']},{postId:'q',contentIds:['r']}]);
});

test('selection validates boundaries, preserves exact IDs and never promotes a root post',()=>{
  assert.deepEqual(normalize('p',['c2','C1','c2','c1']),{postId:'p',contentIds:['C1','c1','c2']});
  assert.equal(normalize('p',Array.from({length:160},(_,i)=>'c'+i)).contentIds.length,160);
  for(const ids of [[],['p'],[''],['  '],['x\n'],['x'.repeat(181)],Array(161).fill('c'),[null]])assert.throws(()=>normalize('p',ids));
  assert.throws(()=>normalize('', ['c']));
});

test('server scope echo must match exact ID multiplicity and case',()=>{
  assert.equal(sameIds(['b','a'],['a','b']),true);
  for(const ids of [null,[],['a'],['a','c'],['a','B'],['a','a','b']])assert.equal(sameIds(['a','b'],ids),false);
});
