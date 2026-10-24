import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// Regression fixture for shared waypoints. Keep the function under test sourced
// from the actual browser script, so CI tests the shipped selection logic.
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const script=readFileSync(resolve(root,'assets/debrief.js'),'utf8');
const start=script.indexOf('function sharedBoundaryCandidates(');
const end=script.indexOf('function autoMatch(',start);
assert.ok(start>=0&&end>start,'shared-boundary matcher must exist');
const source=script.slice(start,end);
const NMI=1852;
const meterPerDeg=111195;
const hav=(a,b,c,d)=>Math.hypot(c-a,d-b)*meterPerDeg;
const wp={lat:32,lng:35,name:'AMNON'};
const plan={wps:[wp,{lat:32,lng:35.1,name:'NEXT'}]};
const point=(mins,lon,gs=90)=>({lat:32,lon,t:mins*60000,gs});
function run(track,crossing=[],next=[],proximity=[]){
 const crossingCandidates=(_p,i,after)=> (i===0?crossing:next).filter(p=>p.t>=after);
 const closestApproachCandidates=(_p,i,after)=> (i===0?proximity:[]).filter(p=>p.t>=after);
 const f=Function('TRACK','t1','NMI','hav','crossingCandidates','closestApproachCandidates','currentState','findSegment',`${source}\nreturn sharedBoundaryCandidates;`)(
  track,track.at(-1).t,NMI,hav,crossingCandidates,closestApproachCandidates,
  t=>track.find(p=>p.t>=t)||track.at(-1),()=>0
 );
 return f(plan,0,6*60000);
}

test('landing followed by two-hour stop and a second AMNON crossing',()=>{
 const track=[point(0,35),point(6,35),point(10,35.04),point(50,35.04,0),point(100,35.04,0),point(125,35.04,0),point(130,35.04,0),point(136,35),point(142,34.95)];
 const newCross={t:136*60000,distNm:.22,status:'matched',score:.22};
 const found=run(track,[newCross]);
 assert.equal(found.length,1);
 assert.equal(found[0].t,136*60000,'navigation must begin at the second crossing');
});

test('no second passage after a stop must require manual review',()=>{
 const track=[point(0,35),point(6,35),point(10,35.04),point(60,35.04,0),point(120,35.04,0),point(150,35.08)];
 const found=run(track);
 assert.equal(found[0].t,null);
 assert.equal(found[0].status,'unconfirmed');
});

test('continuous turn at same point may legitimately share the boundary',()=>{
 const track=[point(0,35),point(6,35),point(8,35.04),point(12,35.08)];
 const found=run(track,[],[{t:12*60000}]);
 assert.equal(found[0].t,6*60000);
 assert.equal(found[0].status,'shared');
});

test('a stop after the next waypoint must not alter an earlier boundary',()=>{
 const track=[point(0,35),point(6,35),point(8,35.04),point(12,35.08),point(20,35.15,0),point(50,35.15,0)];
 const found=run(track,[],[{t:12*60000}]);
 assert.equal(found[0].status,'shared');
});
