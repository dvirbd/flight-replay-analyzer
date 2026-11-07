import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const network=require('../assets/cvfr-network.js');
const debrief=readFileSync(new URL('../assets/debrief.js',import.meta.url),'utf8');
const start=debrief.indexOf('function publishedMode(){');
const end=debrief.indexOf('function computeMetrics(',start);
assert.ok(start>=0&&end>start,'debrief core deviation functions are present');
const geom=debrief.slice(start,end);
const data={schema:'flight-cvfr-routes',version:1,crs:'EPSG:4326',
 routes:[{a:'AAA',b:'BBB',paths:[[[32,35],[32,35.05],[32.04,35.08]]]}]};
const point=(t,lat,lng,alt=100)=>({t,lat,lng,alt});
const points=[point(0,32,35),point(500,32,35.05),point(1000,32.04,35.08)];
function build(mode,track=points,gap=false){
 const app={replayDeviationMethod:()=>mode};
 const localState=t=>t<=0?track[0]:track.at(-1);
 const code=new Function('window','FlightCVFRNetwork','legErrorNM','TRACK','FT','localState','crossesRecordingGap',
  'fmt','planPrefix',geom+'return {windowStats,deviationAtPosition,matchingCvfrRoutes,fmtDeviation};');
 const lib=code(app,network,()=>0.75,track,3.280839895,localState,()=>gap,
  n=>Number(n).toFixed(2),()=>[]);
 return lib;
}
test('legacy source is unaffected and published source uses the real curved polyline',()=>{
 network.install(data);
 const wps=[{name:'AAA',lat:32,lng:35},{name:'BBB',lat:32.04,lng:35.08}];
 const plan={wps};
 const previous=build('planned');
 const legacy=previous.windowStats(0,1000,...wps);
 assert.equal(legacy.xteAvg,0.75);
 assert.equal(legacy.xteMax,0.75);
 assert.equal(previous.deviationAtPosition(points[1],plan,0,1),0.75);
 const newCalc=build('published');
 const revised=newCalc.windowStats(0,1000,...wps);
 assert.ok(revised.xteAvg<1e-5,'middle of curved route is not off-track');
 assert.ok(revised.xteMax<1e-5);
 assert.ok(newCalc.deviationAtPosition(points[1],plan,0,1)<1e-5);
 assert.equal(newCalc.matchingCvfrRoutes(plan,0,1).length,1);
 // Switching cannot alter the waypoints, GPS source, or timing.
 assert.deepEqual(points,[point(0,32,35),point(500,32,35.05),point(1000,32.04,35.08)]);
 assert.deepEqual(wps,[{name:'AAA',lat:32,lng:35},{name:'BBB',lat:32.04,lng:35.08}]);
});
test('published source uses a labeled planned-line fallback for an unmatched route',()=>{
 network.install(data);
 const p=[{name:'AAA',lat:32,lng:35},{name:'ZZZ',lat:32.04,lng:35.08}];
 const pub=build('published');
 assert.equal(pub.matchingCvfrRoutes({wps:p},0,1),null);
 assert.equal(pub.deviationAtPosition(points[1],{wps:p},0,1),0.75);
 const stats=pub.windowStats(0,1000,...p);
 assert.equal(stats.xteAvg,0.75);
 assert.equal(stats.xteMax,0.75);
 assert.equal(stats.xteSource,'planned');
 assert.equal(stats.altMedian,100*3.280839895);
});
test('a GPS recording gap never creates imaginary XTE metrics',()=>{
 network.install(data);
 const p=[{name:'AAA'},{name:'BBB'}];
 assert.equal(build('published',points,true).windowStats(0,1000,...p),null);
 assert.equal(build('planned',points,true).windowStats(0,1000,...p),null);
});
test('combined segments require every waypoint pair in the network',()=>{
 network.install(data);
 const routeList=[{name:'AAA'},{name:'BBB'},{name:'CCC'}];
 const pub=build('published');
 assert.equal(pub.matchingCvfrRoutes({wps:routeList},0,2),null);
 assert.equal(pub.windowStats(0,1000,routeList[0],routeList[2],routeList).xteAvg,0.75);
});
test('km and NM display of current leg XTE uses the same geometry and conversion',()=>{
 network.install(data);
 assert.equal(build('planned').fmtDeviation(.5),'0.93 ק״מ · 0.50 NM');
 assert.equal(build('published').fmtDeviation(null),'—');
});
