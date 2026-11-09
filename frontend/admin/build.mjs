import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import postcss from 'postcss';

const here=path.dirname(fileURLToPath(import.meta.url));
const destination=path.resolve(here,'../public/admin');
await mkdir(destination,{recursive:true});
const result=await build({absWorkingDir:here,entryPoints:['src/main.tsx'],outfile:path.join(destination,'admin.js'),bundle:true,minify:true,
  format:'iife',target:'es2022',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},metafile:true,legalComments:'eof',
  loader:{'.woff':'file','.woff2':'file','.ttf':'file'},assetNames:'assets/[name]-[hash]',logOverride:{'css-syntax-error':'error'},
  plugins:[{name:'twenty-legacy-cascade',setup(builder){builder.onLoad({filter:/twenty-ui[\\/]dist[\\/]style\.css$/},async args=>{
    // Existing workspace CSS is unlayered; lift this pinned library layer so its hashed classes retain their intended precedence.
    const css=postcss.parse(await readFile(args.path,'utf8'));let lifted=0;
    css.walkAtRules('layer',layer=>{if(layer.params==='twenty-ui'&&layer.nodes){layer.replaceWith(...layer.nodes);lifted++;}});
    if(lifted!==1)throw Error('Twenty stylesheet layer changed; review the Admin cascade adapter before upgrading.');
    return {contents:css.toString(),loader:'css',resolveDir:path.dirname(args.path)};
  });}}]});
const digest=value=>createHash('sha256').update(value).digest('hex');
const inputs={};for(const name of [...(await readdir(path.join(here,'src'))).sort().map(n=>'src/'+n),'package.json','package-lock.json','build.mjs'])inputs[name]=digest(await readFile(path.join(here,name)));
const outputs={};for(const name of Object.keys(result.metafile.outputs)){const absolute=path.resolve(here,name);outputs[path.relative(destination,absolute)]=digest(await readFile(absolute));}
const notices=new Map();
for(const name of Object.keys(result.metafile.inputs)){
  if(!name.startsWith('node_modules/'))continue;
  const parts=name.split('/'),size=parts[1].startsWith('@')?3:2,folder=parts.slice(0,size).join('/');if(notices.has(folder))continue;
  let license='';for(const candidate of ['LICENSE','LICENSE.txt','LICENSE.md','LICENSE-MIT','license','license.md']){try{license=await readFile(path.join(here,folder,candidate),'utf8');break;}catch{}}
  const pkg=JSON.parse(await readFile(path.join(here,folder,'package.json'),'utf8'));notices.set(folder,`${pkg.name} ${pkg.version} (${pkg.license||'see package'})\n${license}`);
}
await writeFile(path.join(destination,'THIRD_PARTY_LICENSES.txt'),[...notices.values()].join('\n\n----------------------------------------\n\n'));
await writeFile(path.join(here,'build-manifest.json'),JSON.stringify({dependencies:JSON.parse(await readFile(path.join(here,'package.json'),'utf8')).dependencies,inputs,outputs},null,2)+'\n');
console.log('Built Admin island with pinned Twenty UI; output hashes and dependency notices saved.');
