const {test}=require('node:test');const assert=require('node:assert/strict');const {select}=require('../src/TopProblem.Api/wwwroot/graph-lens.js');
const node=(id,kind,extra={})=>({id,kind,label:id,strength:30,sourceScore:null,topics:[],categories:[],audiences:[],stances:[],sentiments:[],signals:[],contextComplete:true,...extra});
const edge=(from,to,type)=>({from,to,type,evidence:[]});
const graph={nodes:[node('post','Post'),node('c1','Comment',{sourceScore:100,sentiments:['Negative'],categories:['Cost']}),node('c2','Comment',{sourceScore:5,sentiments:['Positive']}),node('p','Problem',{sourceScore:100,strength:70,sentiments:['Negative'],categories:['Cost']}),node('category','Category')],edges:[edge('c1','p','EVIDENCE_FOR'),edge('c2','p','CONTRADICTS'),edge('p','category','CLASSIFIED_AS'),edge('c1','post','REPLIES_TO')]};
test('multiple layers intersect and out-of-filter evidence is explicitly context',()=>{
  const result=select(graph,{category:'Cost',sentiment:'Negative',minScore:50});assert.equal(result.matched,2);
  assert.equal(result.nodes.find(n=>n.id==='c2').contextOnly,true);assert.equal(result.nodes.find(n=>n.id==='c1').contextOnly,false);
  assert.ok(result.edges.some(e=>e.type==='CONTRADICTS'));assert.ok(result.nodes.some(n=>n.kind==='Category'));
});
test('strict filtering can remove context without leaving dangling edges',()=>{
  const result=select(graph,{sentiment:'Negative',context:false});assert.ok(!result.nodes.some(n=>n.id==='c2'));
  assert.ok(result.edges.every(e=>result.nodes.some(n=>n.id===e.from)&&result.nodes.some(n=>n.id===e.to)));
});
test('unknown reactions are not treated as zero or promoted by a numeric cutoff',()=>{
  const g={nodes:[node('unknown','Comment'),node('zero','Comment',{sourceScore:0}),node('high','Comment',{sourceScore:50})],edges:[]};
  assert.deepEqual(select(g,{minScore:1,sort:'reactions'}).nodes.map(n=>n.id),['high']);
  assert.equal(select(g,{sort:'reactions'}).recommendations[0].id,'high');assert.equal(select(g,{sort:'reactions'}).recommendations[2].id,'unknown');
});
test('hidden comment layer stays hidden even when evidence context is requested',()=>{
  assert.ok(select(graph,{comments:false}).nodes.every(n=>n.kind!=='Comment'));
  assert.equal(select(graph,{q:'no such thing'}).nodes.length,0);
});
test('focus shows connected neighborhood rather than unrelated nodes',()=>{
  const result=select(graph,{focus:'category',hops:1});assert.deepEqual(new Set(result.nodes.map(n=>n.id)),new Set(['category','p']));
  assert.ok(select(graph,{focus:'category',hops:2}).nodes.some(n=>n.id==='c1'));
});
test('semantic links can be hidden and no longer expand focus',()=>{
  const g={nodes:[node('a','Problem'),node('b','Problem')],edges:[edge('a','b','SIMILAR_TO')]};
  assert.equal(select(g,{focus:'a',hops:1}).nodes.length,2);
  const hidden=select(g,{focus:'a',hops:1,semantic:false});assert.equal(hidden.nodes.length,1);assert.equal(hidden.edges.length,0);
});
test('cross-thread reach is ranked before reaction count and source filter is exact',()=>{
  const g={nodes:[node('a','Problem',{conversations:1,sourceScore:900,source:'reddit'}),node('b','Problem',{conversations:3,sourceScore:2,source:'youtube'})],edges:[]};
  assert.equal(select(g,{sort:'reach'}).recommendations[0].id,'b');
  assert.deepEqual(select(g,{source:'reddit'}).nodes.map(n=>n.id),['a']);
});
