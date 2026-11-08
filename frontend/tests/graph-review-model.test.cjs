const {test}=require('node:test'),assert=require('node:assert/strict');
const model=require('../public/graph-review-model.js'),lens=require('../public/graph-lens.js');require('../public/graph-analytics.js');
const review={decision:'Include',relevance:'Relevant',sentiment:'Unknown',intent:'Complaint',tags:['hỗ trợ'],stale:false};
const n=(id,postId='p',kind='Comment')=>({id,contentId:id,postId,kind,topics:[],categories:[],audiences:[],stances:[],sentiments:[],signals:[]});
test('review batches are source-comment-only, deduplicated, per post and bounded to 160',()=>{
  const nodes=[...Array.from({length:161},(_,i)=>n('c'+i)),n('c0'),n('q1','q'),n('hypothesis','p','Problem')];
  const b=model.batches({nodes});assert.deepEqual(b.map(x=>x.contentIds.length),[160,1,1]);assert.equal(b[2].postId,'q');assert.throws(()=>model.batches({nodes:[n('c','p'),n('c','q')]}));
});
test('metadata response must match brand, post, exact ID set and label shape',()=>{
  const batch={postId:'p',contentIds:['c']},data={brandId:'brand',postId:'p',rows:[{id:'c',postId:'p',review}]};
  assert.equal(model.validate(data,batch,'brand').length,1);
  for(const bad of [{...data,brandId:'foreign'},{...data,postId:'q'},{...data,rows:[]},{...data,rows:[{id:'outside',postId:'p',review}]},{...data,rows:[{id:'c',postId:'q',review}]},{...data,rows:[{id:'c',postId:'p',review:{...review,stale:'false'}}]}])assert.throws(()=>model.validate(bad,batch,'brand'));
});
test('overlay never annotates an AI hypothesis or rewrites source; clear removes old brand data',()=>{
  const graph={nodes:[{...n('c'),label:'Original'},{...n('issue','p','Problem'),contentId:'c'},{id:'legacy',kind:'Comment',contentId:'legacy',review},{id:'context',kind:'Comment',review}],edges:[]};
  const result=model.apply(graph,[{id:'c',postId:'p',review}],{brandId:'brand'});assert.equal(graph.nodes[0].review,review);assert.ok(graph.nodes.slice(1).every(node=>node.review===null),'missing parent/source IDs cannot retain a review');assert.equal(graph.nodes[0].label,'Original');assert.equal(result.counts.fresh,1);assert.deepEqual(result.tags,['hỗ trợ']);model.clear(graph);assert.equal(graph.nodes[0].review,null);assert.equal(graph.reviewScope,null);
});
test('human color layer preserves fresh Unknown, stale and unreviewed as distinct origins',()=>{
  const values=globalThis.GraphAnalytics.values;
  assert.deepEqual(values({...n('c'),review},'review'),['HumanUnknown']);assert.deepEqual(values({...n('c'),review:{...review,stale:true}},'review'),['StaleReview']);assert.deepEqual(values(n('c'),'review'),['Unreviewed']);assert.deepEqual(values({...n('h','p','Problem'),review},'review'),['Problem']);
});
test('human filters exclude AI nodes and never reuse stale tags or sentiment as fresh labels',()=>{
  const stale={...n('stale'),review:{...review,stale:true}},fresh={...n('fresh'),review},none=n('none'),ai=n('ai','p','Problem');
  assert.equal(lens.matches(stale,{reviewStatus:'stale'}),true);assert.equal(lens.matches(none,{reviewStatus:'unreviewed'}),true);assert.equal(lens.matches(fresh,{reviewSentiment:'Unknown'}),true);
  assert.equal(lens.matches(stale,{reviewTag:'hỗ trợ'}),false);assert.equal(lens.matches(stale,{reviewSentiment:'Unknown'}),false);assert.equal(lens.matches(none,{reviewSentiment:'Unknown'}),false);assert.equal(lens.matches(ai,{reviewDecision:'Unreviewed'}),false);
});
