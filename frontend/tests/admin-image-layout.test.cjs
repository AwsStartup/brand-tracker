const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '../..');
const dockerfile = fs.readFileSync(path.join(root, 'infra/docker/Dockerfile.web'), 'utf8');
const builder = fs.readFileSync(path.join(root, 'frontend/admin/build.mjs'), 'utf8');

function copiesFreshBundle(recipe) {
  const stage = recipe.split(/^FROM /m)[1];
  const workdir = stage.match(/^WORKDIR (\S+)/m)[1];
  const relativeOutput = builder.match(/const destination\s*=\s*path\.resolve\(here,\s*'([^']+)'\)/)[1];
  const output = path.posix.resolve(workdir, relativeOutput);
  const copied = recipe.match(/^COPY --from=admin-build (\S+)/m)[1];
  const relative = path.posix.relative(copied, output);
  return relative !== '..' && !relative.startsWith('../') && !path.posix.isAbsolute(relative);
}

test('web image copies the generated Admin bundle from a clean build stage', () => {
  assert.equal(copiesFreshBundle(dockerfile), true);
  assert.doesNotMatch(dockerfile.split(/^FROM /m)[1], /^COPY frontend\/public\//m);
  assert.equal(copiesFreshBundle(dockerfile.replace(/^WORKDIR \S+/m, 'WORKDIR /admin')), false);
});
