import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url),{classify,prepare}=require('../assets/import-router.js');
const file=(name,s)=>({name,size:Buffer.byteLength(s),text:async()=>s});
const plan=JSON.stringify({waypoints:[{lat:1,lng:2},{lat:2,lng:3}],legs:[{}]});
const gps=JSON.stringify({track:[{lat:1,lon:2},{lat:2,lon:3}]});
const gpx='<?xml version="1.0"?><gpx version="1.1"><trk></trk></gpx>';
const bundle=JSON.stringify({schema:'flight-debrief-bundle',version:1,flight:{points:[{},{}]},
 plans:{plans:[{data:JSON.parse(plan)}]},settings:{follow:true}});
test('identifies complete exported bundle by schema',()=>{const x=classify('test.json',bundle);assert.equal(x.kind,'bundle');assert.equal(x.data.settings.follow,true)});
test('identifies GPX, NavAid, and GPS JSON independently',()=>{
 assert.equal(classify('a.gpx',gpx).kind,'gpx'); // Extension can still route malformed content to the strict GPX parser
 assert.equal(classify('a.txt',gpx).kind,'gpx');
 assert.equal(classify('b.json',plan).kind,'plan');
 assert.equal(classify('c.json',gps).kind,'gps-json');
});
test('mixed drop handles GPS plus multiple NavAid files in any order',async()=>{
 const batch=await prepare([file('a.json',plan),file('b.gpx',gpx),file('c.json',plan)]);
 assert.equal(batch.gps.kind,'gpx');assert.equal(batch.plans.length,2);
});
test('bundle drop stays separate from other imports',async()=>{
 const batch=await prepare([file('x.debrief.json',bundle)]);assert.equal(batch.bundle.kind,'bundle');
 await assert.rejects(prepare([file('x.debrief.json',bundle),file('y.gpx',gpx)]),/לבדה/);
});
test('two GPS recordings are rejected before changing current flight',async()=>{
 await assert.rejects(prepare([file('x.gpx',gpx),file('y.json',gps)]),/אחת/);
});
test('CVFR published route reference is detected through normal drag/drop but is kept separate from GPS',async()=>{
 const cvfr=JSON.stringify({schema:'flight-cvfr-routes',version:1,crs:'EPSG:4326',
  routes:[{a:'AFULA',b:'TAVOR',paths:[[[32.6,35.28],[32.7,35.42]]]}]});
 const batch=await prepare([file('vector-routes.json',cvfr)]);
 assert.equal(batch.cvfr.kind,'cvfr-routes');
 assert.equal(batch.gps,null);
 await assert.rejects(prepare([file('vector-routes.json',cvfr),file('record.gpx',gpx)]),/CVFR/);
});
test('invalid files show a useful error',()=>{
 assert.throws(()=>classify('bad.json','{broken'),/JSON/);
 assert.throws(()=>classify('bad.json','{"no": "track"}'),/לא זוהה/);
 assert.throws(()=>classify('bad.debrief.json','{"schema":"flight-debrief-bundle"}'),/חבילת/);
});
test('browser routes drop list to dedicated bundle/nav/GPS handlers',()=>{
 const app=readFileSync(new URL('../assets/app.js',import.meta.url),'utf8');
 const storage=readFileSync(new URL('../assets/storage.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(app,/FlightImportRouter\.prepare\(files\)/);
 assert.match(app,/window\.workspaceImportBundle\(batch\.bundle\.data\)/);
 assert.match(app,/window\.navImportPlanData\(entry\.data,entry\.name\)/);
 assert.match(app,/Array\.from\(e\.dataTransfer\?\.files\|\|\[\]\)/);
 assert.match(storage,/window\.workspaceImportBundle=restoreImportedBundle/);
 assert.match(html,/src="assets\/import-router\.js" defer/);
});
