// Reuse the complete review->snapshot flow, injecting one malformed read before retry.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const filename=path.join(__dirname,'reviewed-conversation-flow-ui.cjs');let source=fs.readFileSync(filename,'utf8');
const route="else if(p==='/api/threads/p/review')",click="await thread.getByRole('tab',{name:'Sàng lọc',exact:true}).click();";
assert.ok(source.includes('let row={')&&source.includes(route)&&source.includes(click),'Shared review fixture changed; update this failure injection');
source=source.replace('let row={','let malformed=true;let row={').replace(route,"else if(p==='/api/threads/p/review'&&req.method()==='GET'&&malformed){malformed=false;json=[];} "+route);
source=source.replace(click,click+"await thread.locator('.bt-feedback-review').getByText('Dữ liệu duyệt phản hồi chưa hợp lệ. Hãy thử tải lại.',{exact:true}).waitFor();await thread.locator('.bt-feedback-review').getByRole('button',{name:'Thử lại',exact:true}).click();");
source=source.replace('PASS review flow:','PASS malformed review payload recovers through retry, then full review flow:');
source=source.replace('(async()=>{','module.exports=(async()=>{');
require('./static-ui-server.cjs')(async base=>{
 const previous=process.env.BRANDTRACKER_TEST_BASE;process.env.BRANDTRACKER_TEST_BASE=base;
 try{const compiled=new Module(filename,module);compiled.filename=filename;compiled.paths=Module._nodeModulePaths(__dirname);compiled._compile(source,filename);await compiled.exports;}
 finally{if(previous===undefined)delete process.env.BRANDTRACKER_TEST_BASE;else process.env.BRANDTRACKER_TEST_BASE=previous;}
}).catch(error=>{console.error(error);process.exitCode=1});
