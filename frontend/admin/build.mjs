import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';

const here=path.dirname(fileURLToPath(import.meta.url));
const destination=path.resolve(here,'../public/admin');
await mkdir(destination,{recursive:true});
const result=await build({absWorkingDir:here,entryPoints:['src/main.tsx'],outfile:path.join(destination,'admin.js'),bundle:true,minify:true,
  format:'iife',target:'es2022',jsx:'automatic',external:['/admin-v95/*'],define:{'process.env.NODE_ENV':'"production"'},metafile:true,legalComments:'eof'});
const workspace=await build({absWorkingDir:here,entryPoints:['src/MetronicWorkspace.tsx'],outfile:path.join(destination,'workspace.js'),
  bundle:true,minify:true,format:'iife',target:'es2022',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},metafile:true,legalComments:'eof',
  plugins:[{name:'metronic-tailwind',setup(builder){
    builder.onLoad({filter:/metronic[\\/]theme\.css$/},async ({path:source})=>{
      const result=await postcss([tailwindcss({base:here})]).process(await readFile(source,'utf8'),{from:source});
      return {contents:result.css,loader:'css',resolveDir:path.dirname(source)};
    });
  }}]});
const digest=value=>createHash('sha256').update(value).digest('hex');
const inputs={};
for(const folder of ['src','metronic']){
  for(const file of (await readdir(path.join(here,folder),{recursive:true,withFileTypes:true})).filter(file=>file.isFile())){
    const absolute=path.join(file.parentPath,file.name);
    inputs[path.relative(here,absolute).split(path.sep).join('/')]=digest(await readFile(absolute));
  }
}
for(const name of ['package.json','package-lock.json','tsconfig.json','build.mjs'])inputs[name]=digest(await readFile(path.join(here,name)));
const outputs={};for(const name of [...Object.keys(result.metafile.outputs),...Object.keys(workspace.metafile.outputs)]){const absolute=path.resolve(here,name);outputs[path.relative(destination,absolute)]=digest(await readFile(absolute));}
const notices=new Map();
for(const name of [...Object.keys(result.metafile.inputs),...Object.keys(workspace.metafile.inputs)]){
  if(!name.startsWith('node_modules/'))continue;
  const parts=name.split('/'),size=parts[1].startsWith('@')?3:2,folder=parts.slice(0,size).join('/');if(notices.has(folder))continue;
  let license='';for(const candidate of ['LICENSE','LICENSE.txt','LICENSE.md','LICENSE-MIT','license','license.md']){try{license=await readFile(path.join(here,folder,candidate),'utf8');break;}catch{}}
  const pkg=JSON.parse(await readFile(path.join(here,folder,'package.json'),'utf8'));notices.set(folder,`${pkg.name} ${pkg.version} (${pkg.license||'see package'})\n${license}`);
}
await writeFile(path.join(destination,'THIRD_PARTY_LICENSES.txt'),[...notices.values()].join('\n\n----------------------------------------\n\n'));
await writeFile(path.join(here,'build-manifest.json'),JSON.stringify({dependencies:JSON.parse(await readFile(path.join(here,'package.json'),'utf8')).dependencies,inputs,outputs},null,2)+'\n');
console.log('Built Metronic workspace and Admin bundles. Saved output hashes and third-party notices.');
