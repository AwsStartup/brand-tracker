import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';

const here = path.dirname(fileURLToPath(import.meta.url));
const destination = path.resolve(here, '../public/admin');
const runtimeDestination = path.join(destination, 'runtime');
const publicRoot = path.resolve(here, '../public');

await mkdir(destination, { recursive: true });
await mkdir(runtimeDestination, { recursive: true });
await mkdir(publicRoot, { recursive: true });

function splitTopLevelSelectors(selectorList) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < selectorList.length; i++) {
    const ch = selectorList[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function scopeAdminTailwindPlugin() {
  const scopeSelectors = (selectorList) =>
    splitTopLevelSelectors(selectorList)
      .map((raw) => {
        const s = raw.trim();
        if (!s || s.startsWith('@') || s.startsWith('&')) return s;
        if (s === ':root' || s === ':host') {
          return ':is(#main, body) .bt-admin-shell, .bt-admin-portal';
        }
        return `:is(#main, body):not(#_v95c):not(#_v95u) .bt-admin-shell ${s}, .bt-admin-portal:not(#_v95u) ${s}`;
      })
      .join(', ');

  const isNestedInsideRuleOrKeyframes = (node) => {
    let cur = node.parent;
    while (cur) {
      if (cur.type === 'rule') return true;
      if (cur.type === 'atrule' && (cur.name === 'keyframes' || cur.name === 'property')) return true;
      cur = cur.parent;
    }
    return false;
  };

  return {
    postcssPlugin: 'scope-admin-tailwind-utilities',
    OnceExit(root) {
      root.walkAtRules('layer', (atRule) => {
        const name = atRule.params.trim();
        if (!name || name === 'properties') return;
        atRule.replaceWith(atRule.nodes || []);
      });
      root.walkRules((rule) => {
        if (isNestedInsideRuleOrKeyframes(rule)) return;
        rule.selector = scopeSelectors(rule.selector);
      });
    },
  };
}
scopeAdminTailwindPlugin.postcss = true;

const result = await build({
  absWorkingDir: here,
  entryPoints: ['src/main.tsx'],
  outfile: path.join(destination, 'admin.js'),
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  jsx: 'automatic',
  external: ['/admin-v95/*'],
  define: { 'process.env.NODE_ENV': '"production"' },
  metafile: true,
  legalComments: 'eof',
  plugins: [{
    name: 'admin-tailwind-utilities',
    setup(builder) {
      builder.onLoad({ filter: /admin-tailwind-utilities\.css$/ }, async ({ path: source }) => {
        const processed = await postcss([
          tailwindcss({ base: here }),
          scopeAdminTailwindPlugin(),
        ]).process(await readFile(source, 'utf8'), { from: source });
        return { contents: processed.css, loader: 'css', resolveDir: path.dirname(source) };
      });
    },
  }],
});

const workspace = await build({
  absWorkingDir: here,
  entryPoints: ['src/legacy-workspace/MetronicWorkspace.tsx'],
  outfile: path.join(destination, 'workspace.js'),
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  metafile: true,
  legalComments: 'eof',
  plugins: [{
    name: 'metronic-tailwind',
    setup(builder) {
      builder.onLoad({ filter: /metronic[\\/]theme\.css$/ }, async ({ path: source }) => {
        const processed = await postcss([tailwindcss({ base: here })]).process(await readFile(source, 'utf8'), { from: source });
        return { contents: processed.css, loader: 'css', resolveDir: path.dirname(source) };
      });
    },
  }],
});

// Copy standalone Admin Portal HTML entrypoint -> frontend/public/admin/index.html
const adminHtml = await readFile(path.join(here, 'index.html'), 'utf8');
await writeFile(path.join(destination, 'index.html'), adminHtml, 'utf8');

// Compile Admin TypeScript runtime controllers -> frontend/public/admin/runtime/*.js
const runtimeSrcDir = path.join(here, 'src/runtime');
const runtimeEntries = (await readdir(runtimeSrcDir, { withFileTypes: true }))
  .filter((f) => f.isFile() && f.name.endsWith('.ts') && !f.name.endsWith('.d.ts'))
  .sort((a, b) => a.name.localeCompare(b.name));

// Standalone /test harness compatibility copies in frontend/public/
const compatNames = new Set([
  'admin-workspace.js',
  'business-operations.js',
  'crawl-vault-controller.js',
  'data-recovery.js',
  'provider-calls.js',
  'recovery-operations-controller.js',
  'studio-analytics.js',
  'system-config-controller.js',
  'system-config-view.js',
]);

const runtimeOutputFiles = [];
for (const entry of runtimeEntries) {
  const rawTs = await readFile(path.join(runtimeSrcDir, entry.name), 'utf8');
  const cleanedTs = rawTs.replace(/^\/\/\/\s*<reference\s+path=.*\/>\r?\n?/gm, '');
  const outName = entry.name.replace(/\.ts$/, '.js');
  const outPath = path.join(runtimeDestination, outName);
  const transformed = await transform(cleanedTs, {
    loader: 'ts',
    target: 'es2022',
    charset: 'utf8',
    legalComments: 'inline',
    sourcemap: false,
    minify: false,
  });
  await writeFile(outPath, transformed.code, 'utf8');
  runtimeOutputFiles.push(outPath);
  if (compatNames.has(outName)) {
    await writeFile(path.join(publicRoot, outName), transformed.code, 'utf8');
  }
}

const digest = (value) => createHash('sha256').update(value).digest('hex');
const toPosix = (p) => p.split(path.sep).join('/');

const inputs = {};
for (const folder of ['src', 'metronic']) {
  for (const file of (await readdir(path.join(here, folder), { recursive: true, withFileTypes: true })).filter((f) => f.isFile())) {
    const absolute = path.join(file.parentPath, file.name);
    inputs[toPosix(path.relative(here, absolute))] = digest(await readFile(absolute));
  }
}
for (const name of ['index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'tsconfig.runtime.json', 'build.mjs']) {
  inputs[name] = digest(await readFile(path.join(here, name)));
}

const outputs = {};
const allAdminOutputs = [
  ...Object.keys(result.metafile.outputs).map((n) => path.resolve(here, n)),
  ...Object.keys(workspace.metafile.outputs).map((n) => path.resolve(here, n)),
  path.join(destination, 'index.html'),
  ...runtimeOutputFiles,
];
for (const absolute of allAdminOutputs) {
  outputs[toPosix(path.relative(destination, absolute))] = digest(await readFile(absolute));
}

const notices = new Map();
for (const name of [...Object.keys(result.metafile.inputs), ...Object.keys(workspace.metafile.inputs)]) {
  if (!name.startsWith('node_modules/')) continue;
  const parts = name.split('/'), size = parts[1].startsWith('@') ? 3 : 2, folder = parts.slice(0, size).join('/');
  if (notices.has(folder)) continue;
  let license = '';
  for (const candidate of ['LICENSE', 'LICENSE.txt', 'LICENSE.md', 'LICENSE-MIT', 'license', 'license.md']) {
    try { license = await readFile(path.join(here, folder, candidate), 'utf8'); break; } catch {}
  }
  const pkg = JSON.parse(await readFile(path.join(here, folder, 'package.json'), 'utf8'));
  notices.set(folder, `${pkg.name} ${pkg.version} (${pkg.license || 'see package'})\n${license}`);
}

await writeFile(path.join(destination, 'THIRD_PARTY_LICENSES.txt'), [...notices.values()].join('\n\n----------------------------------------\n\n'));
await writeFile(
  path.join(here, 'build-manifest.json'),
  JSON.stringify({
    dependencies: JSON.parse(await readFile(path.join(here, 'package.json'), 'utf8')).dependencies,
    inputs,
    outputs,
  }, null, 2) + '\n',
);
console.log(`Built standalone Admin Portal (/admin/index.html, React islands, and ${runtimeEntries.length} runtime controllers).`);
