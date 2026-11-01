import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(resolve(root, file), 'utf8');

test('entrypoint references all local runtime assets in order', () => {
  const html = read('index.html');
  const files = ['assets/styles.css','assets/cvfr-points.js','assets/time-axis.js','assets/gps-clean.js','assets/stable-heading.js','assets/app.js','assets/debrief.js'];
  for (const f of files) {
    assert.ok(existsSync(resolve(root, f)), `${f} is missing`);
    assert.ok(html.includes(`"${f}"`), `${f} is not linked`);
  }
  assert.ok(html.indexOf('assets/cvfr-points.js') < html.indexOf('assets/time-axis.js'));
  assert.ok(html.indexOf('assets/time-axis.js') < html.indexOf('assets/gps-clean.js'));
  assert.ok(html.indexOf('assets/gps-clean.js') < html.indexOf('assets/stable-heading.js'));
  assert.ok(html.indexOf('assets/stable-heading.js') < html.indexOf('assets/app.js'));
  assert.ok(html.indexOf('assets/app.js') < html.indexOf('assets/debrief.js'));
  assert.ok(!html.includes('unpkg.com/leaflet'), 'Leaflet CDN must not be required');
});

test('GPS import and replay features remain available', () => {
  const app = read('assets/app.js');
  for (const name of ['parseJSONFile','parseGPXFile','altColor','applyFlight']) {
    assert.match(app, new RegExp(`function ${name}`));
  }
});

test('navigation debrief, leg/cumulative columns, and airport exclusion are present', () => {
  const html = read('index.html'), nav = read('assets/debrief.js');
  assert.match(html, /id="navPanel"/);
  assert.match(html, /id="navDrawer"/);
  assert.match(nav, /isListedAerodrome/);
  assert.match(nav, /endIdx/);
  assert.match(nav, /plannedTotal/);
  assert.match(nav, /outsideArrival/);
  assert.match(nav, /status:'approx'/);
  assert.doesNotMatch(html, /navExcludeDeparture/);
  assert.match(html, /id="timeline" dir="ltr"/);
  assert.match(html, /class="replayDock"/);
});

test('synthetic sample is safe to publish; personal recording is absent', () => {
  const sources = ['index.html','assets/app.js','assets/cvfr-points.js','assets/debrief.js']
    .map(read).join('\n');
  assert.match(sources,/סינתטי|synthetic/);
  for (const secret of ['1792730153799', '32.81548', 'Record_-_2026-10-23_08_42']) {
    assert.ok(!sources.includes(secret), `contains personal recording token: ${secret}`);
  }
});

test('Cloudflare distribution lists complete runtime, not files outside app', () => {
  const build = read('scripts/build.mjs');
  assert.match(build,/assets\/debrief\.js/);
  for (const bad of ['Record_-_2026-10-23', 'docs/','tests/']) {
    assert.ok(!build.includes(`'${bad}'`));
  }
});

test('replay displays the active leg timing and auto-selects navigation plans', () => {
 const html = read('index.html'), app = read('assets/app.js'), nav = read('assets/debrief.js');
 for (const key of ['navLivePlan','navLiveLeg','navLivePlanned','navLiveActual','navLiveDelta']) {
   assert.ok(html.includes(`id="${key}"`), `${key} missing from player`);
 }
 assert.match(app,/window\.navOnReplayTimeChange\(at\)/);
 assert.match(nav,/function planIndexForTime/);
 assert.match(nav,/function autoSelectPlanAtTime/);
 assert.match(nav,/window\.navOnReplayTimeChange=/);
 assert.match(nav,/const combined=to\.i>from\.i\+1/);
});

test('initial viewing preferences hide names and disable camera follow', () => {
  const html=read('index.html'),app=read('assets/app.js'),nav=read('assets/debrief.js');
  assert.match(html, /<input id="showNames" type="checkbox">/);
  assert.match(html, /<input id="follow" type="checkbox">/);
  assert.match(app, /follow=false,lastFrame=0/);
  assert.ok(!app.includes("follow=true;$('follow').checked=true"));
  assert.ok(nav.includes("if(j===activePlan && $('showNames').checked){"));
});
