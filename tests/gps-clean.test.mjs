import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const {cleanGpsTrack}=require('../assets/gps-clean.js');
const pt=(minute,lat,lon,alt=850)=>({t:minute*60000,lat,lon,alt});
test('isolated teleport before an extended recording gap is removed',()=>{
 const raw=[pt(0,32.80,35.25),pt(1,32.82,35.28),pt(1.25,31.9,36.4,16000),
  pt(33.5,32.95,35.57,900),pt(34,32.96,35.58,900)];
 const unchanged=JSON.stringify(raw),r=cleanGpsTrack(raw);
 assert.equal(r.removedCount,1);assert.equal(r.points.length,4);
 assert.equal(r.points[2].gapReason,'missing');
 assert.ok(r.points.every(p=>p.alt<2000));
 assert.equal(JSON.stringify(raw),unchanged);
});
test('a single immediate spoof and return is excluded',()=>{
 const r=cleanGpsTrack([pt(0,32,35),pt(.1,32.01,35.01),pt(.2,31.2,36.2),
  pt(.3,32.02,35.02),pt(.4,32.03,35.03)]);
 assert.equal(r.removedCount,1);
});
test('real gaps are preserved and not treated as flown line',()=>{
 const r=cleanGpsTrack([pt(0,32,35),pt(1,32.01,35.01),pt(35,32.7,35.5),
  pt(36,32.71,35.51)]);
 assert.equal(r.removedCount,0);
 assert.equal(r.points[2].segmentStart,true);
 assert.equal(r.points[2].gapReason,'missing');
});
test('teleport into a coherent new location is disconnected rather than deleted',()=>{
 const r=cleanGpsTrack([pt(0,32,35),pt(1,32.01,35.01),pt(1.02,33,36),
  pt(1.04,33.0003,36.0003),pt(1.06,33.0006,36.0006)]);
 assert.equal(r.removedCount,0);
 assert.equal(r.points[2].gapReason,'discontinuity');
});
test('short 13-second recording outage splits trail without timeline compression',()=>{
 const r=cleanGpsTrack([pt(0,32,35),pt(.02,32.0001,35.0001),pt(.25,32.01,35.01)]);
 assert.equal(r.points[2].gapReason,'missing');
});
test('map gap option and replay integration, without synthetic accuracy warning',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../assets/app.js',import.meta.url),'utf8');
 assert.match(html,/id="showGpsGaps" type="checkbox" checked/);
 assert.match(app,/FlightGpsClean\.cleanGpsTrack/);
 assert.match(app,/gpsGapLinks/);
 assert.match(app,/originalPoints/);
});