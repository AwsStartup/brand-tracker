const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const webDir = path.resolve(__dirname, '../web');
const srcDir = path.join(webDir, 'src');
const publicDir = path.resolve(__dirname, '../public');
const digest = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const toPosix = (p) => p.split(path.sep).join('/');

test('TypeScript Web Product modular bundle manifest matches all feature-folder sources and compiled public/web/* assets', () => {
  const manifestPath = path.join(webDir, 'build-manifest.json');
  assert.equal(fs.existsSync(manifestPath), true, 'build-manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const webHtmlHash = digest(Buffer.from(fs.readFileSync(path.join(webDir, 'index.html'), 'utf8'), 'utf8'));
  assert.equal(manifest.inputs['index.html'], webHtmlHash, 'stale index.html hash in web manifest');
  assert.equal(
    digest(Buffer.from(fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8'), 'utf8')),
    webHtmlHash,
    'public/index.html must match web/index.html',
  );

  const tsFiles = fs
    .readdirSync(srcDir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.name.endsWith('.ts') && !f.name.endsWith('.d.ts'))
    .map((f) => {
      const abs = path.join(f.parentPath, f.name);
      return { abs, rel: toPosix(path.relative(srcDir, abs)), name: f.name };
    })
    .sort((a, b) => a.rel.localeCompare(b.rel));

  assert.equal(manifest.count, tsFiles.length, 'manifest module count must match src/**/*.ts count');

  for (const file of tsFiles) {
    const srcHash = digest(Buffer.from(fs.readFileSync(file.abs, 'utf8'), 'utf8'));
    assert.equal(manifest.inputs[`src/${file.rel}`], srcHash, `stale TypeScript input hash for src/${file.rel} — run npm run build:web`);

    const modRelOut = `web/${file.rel.replace(/\.ts$/, '.js')}`;
    const modOutPath = path.join(publicDir, modRelOut);
    assert.equal(fs.existsSync(modOutPath), true, `compiled modular output ${modRelOut} must exist in frontend/public`);
    const outHash = digest(Buffer.from(fs.readFileSync(modOutPath, 'utf8'), 'utf8'));
    assert.equal(manifest.outputs[modRelOut], outHash, `compiled output hash mismatch for ${modRelOut} — run npm run build:web`);
  }

  // Ensure Web Product index.html never loads Admin Portal bundles or Admin controllers
  const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /\/admin\/admin\.(js|css)/, 'Web Product index.html must not load Admin React bundle');
  assert.doesNotMatch(html, /admin-workspace\.js|system-config-controller\.js|studio-analytics\.js/, 'Web Product index.html must not load Admin controllers');

  for (const cfg of ['tsconfig.json', 'build.mjs']) {
    const cfgHash = digest(fs.readFileSync(path.join(webDir, cfg)));
    assert.equal(manifest.inputs[cfg], cfgHash, `stale config hash for ${cfg}`);
  }
});
