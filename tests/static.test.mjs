import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(resolve(root, file), 'utf8');

test('entrypoint references local, versioned assets', () => {
  const html = read('index.html');
  for (const asset of ['assets/styles.css', 'assets/cvfr-points.js', 'assets/app.js']) {
    assert.ok(existsSync(resolve(root, asset)), `${asset} missing`);
    assert.ok(html.includes(`"${asset}"`), `${asset} not linked`);
  }
  assert.ok(!html.includes('unpkg.com/leaflet'), 'runtime must not require a Leaflet CDN');
});

test('replay supports both import formats and altitude colors', () => {
  const app = read('assets/app.js');
  assert.match(app, /function parseJSONFile/);
  assert.match(app, /function parseGPXFile/);
  assert.match(app, /function altColor/);
  assert.match(app, /function applyFlight/);
});

test('public sources contain only synthetic starter data', () => {
  const files = [read('index.html'), read('assets/app.js'), read('assets/cvfr-points.js')].join('\n');
  assert.ok(!files.includes('32.81548'), 'personal sample coordinate accidentally committed');
  assert.ok(!files.includes('1792730153799'), 'personal sample timestamp accidentally committed');
  assert.match(files, /סינתטי/);
});
