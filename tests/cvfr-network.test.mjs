import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const repo=createRequire(import.meta.url),network=repo('../assets/cvfr-network.js');
const sample={schema:'flight-cvfr-routes',version:1,crs:'EPSG:4326',routes:[
 {a:'AFULA',b:'TAVOR',military:false,byRequest:false,lengthNm:9.2,paths:[[[32.60,35.28],[32.65,35.38],[32.69,35.42]]]},
 {a:'LLKZ',b:'HOLOT',military:true,byRequest:true,lengthNm:9.1,paths:[[[30.85,34.44],[30.99,34.36]]]}
]};
test('route import validates schema and retains full polyline and metadata',()=>{
 const r=network.install(sample);
 assert.equal(r.length,2);assert.equal(r[0].paths[0].length,3);
 assert.equal(r[1].byRequest,true);assert.equal(r[1].military,true);
 assert.throws(()=>network.install({schema:'wrong',routes:[]}),/CVFR/);
});
test('route lookup matches both directions but never a geographically adjacent route',()=>{
 network.install(sample);
 assert.equal(network.findByEndpoints('TAVOR','AFULA').a,'AFULA');
 assert.equal(network.findByEndpoints('AFULA','HOLOT'),null);
 assert.equal(network.matchedLegs([{a:'FOO',b:'BAR'}])[0].route,null);
});
test('reported lateral distance is to the actual curved centerline, not a straight shortcut',()=>{
 network.install(sample);
 const route=network.findByEndpoints('AFULA','TAVOR');
 assert.ok(network.distanceToRoute({lat:32.65,lon:35.38},route).meters<.1);
 const outside=network.distanceToRoute({lat:32.65,lon:35.36},route);
 assert.ok(outside.nm>.4);
});
test('sampling summary does not synthesize points during a GPS outage',()=>{
 network.install(sample);
 const route=network.findByEndpoints('AFULA','TAVOR');
 const pts=[{t:0,lat:32.60,lon:35.28},{t:1000,lat:32.65,lon:35.38},
  {t:200000,lat:32.69,lon:35.42},{t:200500,lat:32.0,lon:35.0,acc:180}];
 const result=network.summarize(pts,[route],0,200500);
 assert.equal(result.sampleCount,3);
 assert.ok(result.medianNm<.001);
 assert.equal(network.summarize(pts,[],0,200500),null);
});
test('published comparison is opt-in and selection switches regular XTE without modifying waypoint times',()=>{
 const app=readFileSync(new URL('../assets/app.js',import.meta.url),'utf8');
 const nav=readFileSync(new URL('../assets/debrief.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(app,/function updatePublishedComparison/);
 assert.match(nav,/window\.navPublishedContextAtTime=/);
 assert.match(app,/if\(!\$\('comparePublishedCvfr'\)\.checked\)return null/);
 assert.match(html,/<input id="showPublishedCvfr" type="checkbox" disabled>/);
 assert.match(html,/<input id="comparePublishedCvfr" type="checkbox" disabled>/);
 assert.match(html,/id="publishedCvfrReset"/);
 assert.match(html,/id="deviationMethod"/);
 assert.match(app,/window\.replayDeviationMethod=/);
 assert.match(nav,/function deviationAtPosition/);
 assert.match(nav,/window\.navRecalculateDeviationMetrics=/);
 assert.match(nav,/const deviation=deviationAtPosition\(pos,p,from\.i,to\.i\)/);
 assert.match(nav,/const actualLeg=timedLeg/);
 assert.match(nav,/xteAvg:distances\.length/);
});
