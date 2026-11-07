import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const network=require('../assets/cvfr-network.js');
const nav=readFileSync(new URL('../assets/debrief.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../assets/styles.css',import.meta.url),'utf8');
function section(start,until){
 const i=nav.indexOf(start),j=nav.indexOf(until,i);
 assert.ok(i>=0&&j>i,start+' must exist');
 return nav.slice(i,j);
}
// Execute the actual browser functions against a NavAid plan and mocked
// replay/DOM: verify wiring, not just mathematical helpers.
const production=[
 section('function legErrorNM(position,a,b){','function navPlanFromJSON('),
 section('function publishedMode(){','function computeMetrics('),
 section('function computeMetrics(plan,prefix){','// Derive plan order'),
 section('function updateLiveStrip(data){','function planIndexForTime('),
 section('function updateCurrent(){','// Called on every timeline')
].join('\n');
const data={schema:'flight-cvfr-routes',version:1,crs:'EPSG:4326',routes:[
 {a:'AAA',b:'BBB',paths:[[[32,35],[32,35.05],[32.04,35.08]]]}
]};
const point=(t,lat,lon)=>({t,lat,lon,alt:100});
function makeHarness(){
 network.install(data);
 const track=[point(0,32,35),point(500,32,35.05),point(1000,32.04,35.08)];
 const plan={wps:[{name:'AAA',lat:32,lng:35},{name:'BBB',lat:32.04,lng:35.08}],
  events:[{t:0},{t:1000}],startIdx:0,endIdx:1,start:0,end:1000,
  legs:[{plannedMs:1000,speed:90,alt:2000,dist:5}],plannedValid:true};
 const state={mode:'planned',kind:'timed',track,plan};
 const dom=new Map();
 const code=[
 "const window={replayDeviationMethod:()=>state.mode};",
 "const FlightCVFRNetwork=network,TRACK=state.track,FT=3.280839895;",
 "const plans=[state.plan],activePlan=0,at=500;",
 "const $nav=id=>{if(!dom.has(id))dom.set(id,{textContent:'',className:''});return dom.get(id)};",
 "const currentState=t=>state.track.find(p=>p.t===t)||state.track[1];",
 "const localState=t=>{const p=currentState(t);return {lat:p.lat,lng:p.lon,alt:p.alt,t};};",
 "const replayNavigationContext=()=>({kind:state.kind,planIndex:0,from:0,to:1});",
 "const crossesRecordingGap=()=>false;",
 "const planPrefix=p=>[0,...p.legs.map(l=>l.plannedMs||0)];",
 "const fmt=n=>Number.isFinite(n)?n.toFixed(2):'—';",
 "const fmtDuration=n=>Number.isFinite(n)?String(n):'—';",
 "const signedTime=n=>Number.isFinite(n)?String(n):'—';",
 "const posXY=(lat,lng,o)=>({x:(lng-o.lng)*60.0404607*Math.cos((lat+o.lat)*Math.PI/360),y:(lat-o.lat)*60.0404607});",
 "const dot=(a,b)=>a.x*b.x+a.y*b.y;",
 "const queueDraw=()=>{};",
 production,
 "return {updateCurrent,legErrorNM,deviationAtPosition,get:x=>$nav(x).textContent};"
 ].join('\n');
 const h=new Function('state','network','dom',code)(state,network,dom);
 return {state,dom,...h};
}
test('real replay longitude field (lon) gives a finite straight-line current XTE',()=>{
 const h=makeHarness();
 const nm=h.legErrorNM(h.state.track[1],...h.state.plan.wps);
 assert.ok(Number.isFinite(nm)&&nm>.4);
 h.updateCurrent();
 assert.match(h.get('navDeviationNow'),/ק״מ\n\d+\.\d+ NM/);
 assert.notEqual(h.get('navDeviationNow'),'—');
});
test('switching the calculation source changes current, average and max in the real UI code',()=>{
 const h=makeHarness();
 h.updateCurrent();
 const old=[h.get('navDeviationNow'),h.get('navDeviationAverage'),h.get('navDeviationMax')];
 assert.ok(parseFloat(old[0])>.4);
 assert.ok(parseFloat(old[1])>.2);
 assert.ok(parseFloat(old[2])>.5);
 assert.equal(h.state.plan.deviationMode,'planned');
 h.state.mode='published';h.updateCurrent();
 assert.equal(h.state.plan.deviationMode,'published');
 const now=['navDeviationNow','navDeviationAverage','navDeviationMax'].map(h.get);
 assert.deepEqual(now,['0.00 ק״מ\n0.00 NM','0.00 ק״מ\n0.00 NM','0.00 ק״מ\n0.00 NM']);
 assert.notDeepEqual(old,now);
 assert.match(h.get('navDeviationSource'),/CVFR מפורסם/);
 h.state.mode='planned';h.updateCurrent();
 assert.deepEqual(['navDeviationNow','navDeviationAverage','navDeviationMax'].map(h.get),old);
});
test('spatially recovered leg shows live XTE without inventing full-leg stats',()=>{
 const h=makeHarness();
 h.state.kind='spatial';h.state.mode='published';h.updateCurrent();
 assert.equal(h.get('navDeviationNow'),'0.00 ק״מ\n0.00 NM');
 assert.equal(h.get('navDeviationAverage'),'—');
 assert.equal(h.get('navDeviationMax'),'—');
});
test('missing published segment keeps straight-line XTE, without a red GIS corridor warning',()=>{
 const h=makeHarness();
 h.state.plan.wps[1].name='UNMAPPED';
 h.state.track[1].lat=31.95; // Clearly >1 km from the planned straight line
 h.state.mode='planned';h.updateCurrent();
 const legacy=['navDeviationNow','navDeviationAverage','navDeviationMax'].map(h.get);
 assert.ok(parseFloat(legacy[0])>1);
 h.state.mode='published';h.updateCurrent();
 assert.deepEqual(['navDeviationNow','navDeviationAverage','navDeviationMax'].map(h.get),legacy);
 assert.match(h.get('navDeviationSource'),/אין נתיב CVFR מפורסם/);
 assert.equal(h.dom.get('navDeviationNow').className,'');
});
test('three XTE cards use the same grid and card classes as the three time cards',()=>{
 const x=html.slice(html.indexOf('class="navLiveStrip"'),html.indexOf('class="replayIdentity"'));
 assert.equal((x.match(/class="navLiveMetric navDeviationMetric"/g)||[]).length,3);
 assert.equal((x.match(/class="navLiveMetric"/g)||[]).length,3);
 assert.match(css,/\.navLiveDeviation\{\s*grid-column:2;grid-row:2;display:grid;\s*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(css,/\.navLiveDeviation\{grid-column:1;grid-row:4/);
});
