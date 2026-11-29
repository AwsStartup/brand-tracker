import { transform } from '../admin/node_modules/esbuild/lib/main.js';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(here, 'src');
const publicDir = path.resolve(here, '../public');
const webOutDir = path.join(publicDir, 'web');
const digest = (buf) => createHash('sha256').update(buf).digest('hex');
const toPosix = (p) => p.split(path.sep).join('/');

const allFiles = await readdir(srcDir, { recursive: true, withFileTypes: true });
const entries = allFiles
  .filter((f) => f.isFile() && f.name.endsWith('.ts') && !f.name.endsWith('.d.ts'))
  .map((f) => {
    const abs = path.join(f.parentPath, f.name);
    const rel = toPosix(path.relative(srcDir, abs));
    return { abs, rel, name: f.name };
  })
  .sort((a, b) => a.rel.localeCompare(b.rel));

await mkdir(publicDir, { recursive: true });
await mkdir(webOutDir, { recursive: true });

const inputs = {};
const outputs = {};

// Copy standalone Web Product HTML entrypoint -> frontend/public/index.html
const webHtml = await readFile(path.join(here, 'index.html'), 'utf8');
inputs['index.html'] = digest(Buffer.from(webHtml, 'utf8'));
await writeFile(path.join(publicDir, 'index.html'), webHtml, 'utf8');
outputs['index.html'] = inputs['index.html'];

for (const entry of entries) {
  const rawTs = await readFile(entry.abs, 'utf8');
  inputs[`src/${entry.rel}`] = digest(Buffer.from(rawTs, 'utf8'));

  const cleanedTs = rawTs.replace(/^\/\/\/\s*<reference\s+path=.*\/>\r?\n?/gm, '');
  const result = await transform(cleanedTs, {
    loader: 'ts',
    target: 'es2022',
    charset: 'utf8',
    legalComments: 'inline',
    sourcemap: false,
    minify: false,
  });

  const relOut = `web/${entry.rel.replace(/\.ts$/, '.js')}`;
  const modOutPath = path.join(publicDir, relOut);
  await mkdir(path.dirname(modOutPath), { recursive: true });
  await writeFile(modOutPath, result.code, 'utf8');

  const codeDigest = digest(Buffer.from(result.code, 'utf8'));
  outputs[relOut] = codeDigest;

  // Flat compatibility output in frontend/public/*.js for Node CommonJS / VM unit tests
  const flatName = entry.name.replace(/\.ts$/, '.js');
  await writeFile(path.join(publicDir, flatName), result.code, 'utf8');
  outputs[flatName] = codeDigest;
}

const typeEntries = allFiles
  .filter((f) => f.isFile() && f.name.endsWith('.d.ts'))
  .map((f) => {
    const abs = path.join(f.parentPath, f.name);
    return { abs, rel: toPosix(path.relative(srcDir, abs)) };
  })
  .sort((a, b) => a.rel.localeCompare(b.rel));

for (const t of typeEntries) {
  inputs[`src/${t.rel}`] = digest(await readFile(t.abs));
}

for (const cfgFile of ['tsconfig.json', 'build.mjs']) {
  inputs[cfgFile] = digest(await readFile(path.join(here, cfgFile)));
}

await writeFile(
  path.join(here, 'build-manifest.json'),
  JSON.stringify({ compiler: 'typescript+esbuild', count: entries.length, inputs, outputs }, null, 2) + '\n',
  'utf8',
);

console.log(`Built ${entries.length} modular Web TypeScript files into frontend/public/web/<module>/*.js.`);
