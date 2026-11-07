import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url),network=require('../assets/cvfr-network.js'),auto=require('../assets/auto-nav.js');
const data=JSON.parse(readFileSync(new URL('../assets/cvfr2026-routes.json',import.meta.url),'utf8'));
const points=vm.runInNewContext(readFileSync(new URL('../assets/cvfr-points.js',import.meta.url),'utf8')+';POINTS');
const wp=code=>{const p=points.find(p=>p.code===code);return {name:p.code,lat:p.lat,lng:p.lng}};
test('all 275 routes preserve source altitude fields and source notes',()=>{
 assert.equal(data.routes.length,275);
 for(const r of data.routes){assert.deepEqual(Object.keys(r.altitudes).sort(),['E_Alt','LowerALT','N_A','S_A','W_Alt']);assert.ok('altitudeNote' in r);}
});
test('north and south references follow named endpoints even when geometry is reversed',()=>{
 network.install(data);
 assert.equal(network.altitudeForLeg(wp('AFULA'),wp('TAVOR')).feet,2500);
 assert.equal(network.altitudeForLeg(wp('TAVOR'),wp('AFULA')).feet,3000);
 // This largely east/west leg is explicitly assigned N_A/S_A in the source.
 assert.equal(network.altitudeForLeg(wp('GILAM'),wp('EVLYM')).feet,2500);
 assert.equal(network.altitudeForLeg(wp('EVLYM'),wp('GILAM')).feet,3000);
});
test('east/west values and generated plans preserve reference altitude through serialization',()=>{
 network.install(data);
 assert.equal(network.altitudeForLeg(wp('SEGEV'),wp('ZALMN')).feet,2500);
 assert.equal(network.altitudeForLeg(wp('ZALMN'),wp('SEGEV')).feet,3000);
 const raw=JSON.parse(JSON.stringify(auto.build(['AFULA','TAVOR','DESHE'],points,network,90)));
 assert.deepEqual(raw.legs.map(l=>l.inboundAltitude),[2500,2500]);
 assert.equal(raw.legs[0].altitudeReference.direction,'N_A');
});
test('multiple, outdated, conflicting-axis and missing references never become an arbitrary altitude',()=>{
 network.install(data);
 assert.equal(network.altitudeForLeg(wp('ALUMT'),wp('DESHE')).feet,null);
 assert.equal(network.altitudeForLeg(wp('ALUMT'),wp('DESHE')).value,'2500/3500');
 assert.equal(network.altitudeForLeg(wp('ENGDI'),wp('SHALM')).status,'outdated');
 assert.equal(network.altitudeForLeg(wp('GNYAM'),wp('LLHZ')).feet,null);
 assert.equal(network.altitudeForLeg(wp('TAVOR'),wp('ZALMN')).feet,null);
});

test('multiple directional heights use the nearest observed median, with ties and missing data unresolved',()=>{
 network.install(data);
 const reference=network.altitudeForLeg(wp('DAROM'),wp('HOTRM'));
 assert.deepEqual(reference.options,[1000,2000]);
 assert.equal(network.chooseAltitude(reference,1080).feet,1000);
 assert.equal(network.chooseAltitude(reference,1920).feet,2000);
 assert.equal(network.chooseAltitude(reference,1500).feet,null);
 assert.equal(network.chooseAltitude(reference,null).feet,null);
 assert.equal(network.chooseAltitude(network.altitudeForLeg(wp('HOTRM'),wp('DAROM')),2000).feet,1500);
});
test('actual metric calculation labels and persists inferred height and recalculates it after edits',()=>{
 network.install(data);
 const src=readFileSync(new URL('../assets/debrief.js',import.meta.url),'utf8');
 const code=src.slice(src.indexOf('function computeMetrics(plan,prefix){'),src.indexOf('// Derive plan order'));
 const raw=auto.build(['DAROM','HOTRM'],points,network,90);
 const plan={sourceData:raw,wps:raw.waypoints,legs:[{alt:null,altitudeReference:raw.legs[0].altitudeReference,plannedMs:1000}],events:[{t:0},{t:1000}],startIdx:0,endIdx:1,plannedValid:true};
 const state={median:1050,gap:false};
 const compute=new Function('FlightCVFRNetwork','state',`const FT=3.280839895;const crossesRecordingGap=()=>state.gap;const windowStats=()=>({altMedian:state.median,altSampleCount:20});const currentState=()=>({alt:300});const publishedMode=()=>false;${code};return computeMetrics;`)(network,state);
 compute(plan,[0,1000]);assert.equal(plan.rows[1].altTarget,1000);assert.equal(plan.rows[1].altitudeInferred,true);
 assert.equal(JSON.parse(JSON.stringify(plan.sourceData)).legs[0].inboundAltitude,1000);
 state.median=1950;compute(plan,[0,1000]);assert.equal(plan.rows[1].altTarget,2000);
 state.gap=true;compute(plan,[0,1000]);assert.equal(plan.rows[1].altTarget,null);assert.equal(plan.rows[1].altitudeInferred,false);
});
