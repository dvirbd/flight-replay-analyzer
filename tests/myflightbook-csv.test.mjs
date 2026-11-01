import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {parse}=require('../assets/myflightbook-csv.js');
const {classify,prepare}=require('../assets/import-router.js');
const header='LAT,LON,PALT,SPEED,HERROR,DATE,TZOFFSET,COMMENT';
const csv=[header,'32.1000,35.1000,1266,70.1,8.2,2026-11-01 10:30:20,-120,Takeoff',
 '32.1010,35.1010,1274,72.2,9.1,2026-11-01 10:30:21,-120,"A turn, ""sample"""'].join('\r\n');
const file=(name,s)=>({name,size:Buffer.byteLength(s),text:async()=>s});
test('raw MyFlightbook CSV parses UTC offset, PALT, HERROR, SPEED and quoted comments',()=>{
 const p=parse(csv);
 assert.equal(p.length,2);assert.equal(p[0].t,Date.parse('2026-11-01T08:30:20Z'));
 assert.ok(Math.abs(p[0].alt-385.8768)<1e-7);
 assert.equal(p[0].acc,8.2);assert.equal(p[0].sourceSpeedKts,70.1);
 assert.equal(p[1].comment,'A turn, "sample"');
});
test('BOM and optional columns do not block CSV import',()=>{
 const p=parse('\uFEFFLAT,LON,DATE,TZOFFSET\n30,35,2026-11-01 08:30:20,0\n30.1,35.1,2026-11-01 08:30:21,0');
 assert.equal(p[0].t,Date.parse('2026-11-01T08:30:20Z'));assert.equal(p[0].alt,null);
});
test('malformed CSV fields are rejected rather than producing synthetic GPS times',()=>{
 assert.throws(()=>parse(csv.replace(',-120,Takeoff',',-999,Takeoff')),/TZOFFSET/);
 assert.throws(()=>parse(csv.replace('2026-11-01 10:30:20','2026-02-31 10:30:20')),/DATE/);
 assert.throws(()=>parse(csv.replace('32.1000','132.1000')),/קואורדינטות/);
});
test('smart drop identifies MyFlightbook CSV and NavAid in a mixed selection',async()=>{
 assert.equal(classify('MyFlightbook.CSV',csv).kind,'gps-csv');
 assert.equal(classify('track.txt',csv).kind,'gps-csv');
 const plan=JSON.stringify({waypoints:[{},{}],legs:[]});
 const b=await prepare([file('route.json',plan),file('record.CSV',csv)]);
 assert.equal(b.gps.kind,'gps-csv');assert.equal(b.plans.length,1);
});
test('mixed GPX and CSV is rejected as two GPS recordings',async()=>{
 await assert.rejects(prepare([file('x.csv',csv),file('y.gpx','<gpx version="1.1"></gpx>')]),/הקלטת GPS אחת/);
});
test('browser and Cloudflare bundle include the CSV parser before the app',()=>{
 const app=readFileSync(new URL('../assets/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const build=readFileSync(new URL('../scripts/build.mjs',import.meta.url),'utf8');
 assert.match(app,/FlightMyFlightbookCSV\.parse/);
 assert.match(app,/sourceSpeedKts:getFinite\(q\.sourceSpeedKts\)/);
 assert.match(app,/restored\.altitudeKind=flight\.altitudeKind/);
 assert.match(html,/src="assets\/myflightbook-csv\.js" defer/);
 assert.match(build,/'assets\/myflightbook-csv\.js'/);
});
