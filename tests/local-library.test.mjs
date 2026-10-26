import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('local library is wired into every deployment and UI',()=>{
 const html=read('index.html'),build=read('scripts/build.mjs'),src=read('assets/storage.js');
 for(const id of ['workspaceName','workspaceSave','workspaceSaveCopy','workspaceSelect','workspaceOpen','workspaceDelete','workspaceExport','workspaceImport','workspaceStatus'])assert.ok(html.includes(`id="${id}"`),id);
 assert.match(html,/src="assets\/storage\.js" defer/);
 assert.match(build,/'assets\/storage\.js'/);
 assert.match(src,/indexedDB\.open\(DB_NAME,1\)/);
 assert.match(src,/localStorage\.setItem\(PREF_KEY/);
 assert.match(src,/flight-debrief-bundle/);
 assert.match(src,/pagehide/);
});
test('the restored workspace preserves original inputs and manual waypoint corrections',()=>{
 const app=read('assets/app.js'),nav=read('assets/debrief.js'),storage=read('assets/storage.js');
 assert.match(app,/window\.replayGetSavedFlight/);
 assert.match(app,/window\.replayRestoreSavedFlight/);
 assert.match(app,/window\.replayRestoreDisplaySettings/);
 assert.match(nav,/sourceData:raw/);
 assert.match(nav,/window\.navGetSavedPlans/);
 assert.match(nav,/window\.navRestoreSavedPlans/);
 assert.match(nav,/p\.overrides\[i\]=\{type:'manual',t:value\.t\}/);
 assert.match(storage,/window\.navRestoreSavedPlans\(data\.plans\)/);
 assert.match(storage,/await get\(LIVE_ID\)/);
 assert.match(storage,/await saveLast\(\)/);
});
test('per-device sources stay outside the GitHub repository and upload APIs',()=>{
 const storage=read('assets/storage.js');
 assert.doesNotMatch(storage,/\bfetch\s*\(|XMLHttpRequest|sendBeacon/);
 assert.match(storage,/URL\.createObjectURL\(blob\)/);
 assert.match(storage,/navigator\.storage\?\.persist/);
});
