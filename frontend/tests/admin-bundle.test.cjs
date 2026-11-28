const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const directory=path.resolve(__dirname,'../admin'),output=path.resolve(__dirname,'../public/admin');
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
test('Admin served artifacts match their source, pinned dependency lock and license receipt',()=>{
 const manifest=JSON.parse(fs.readFileSync(path.join(directory,'build-manifest.json'),'utf8'));
 for(const [file,digest] of Object.entries(manifest.inputs))assert.equal(hash(path.join(directory,file)),digest,'Rebuild Admin after changing '+file);
 for(const [file,digest] of Object.entries(manifest.outputs))assert.equal(hash(path.join(output,file)),digest,'Served artifact differs: '+file);
 const pkg=JSON.parse(fs.readFileSync(path.join(directory,'package.json'),'utf8')),lock=JSON.parse(fs.readFileSync(path.join(directory,'package-lock.json'),'utf8'));
 assert.deepEqual(lock.packages[''].dependencies,pkg.dependencies);assert.deepEqual(manifest.dependencies,pkg.dependencies);
 const notices=fs.readFileSync(path.join(output,'THIRD_PARTY_LICENSES.txt'),'utf8');
 assert.match(notices,/radix-ui/);
 assert.doesNotMatch(notices,/twenty-ui/);
});
