import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url),auto=require('../assets/auto-nav.js'),network=require('../assets/cvfr-network.js');
const points=[{code:'AAA',lat:32,lng:35},{code:'BBB',lat:32,lng:35.1},{code:'CCC',lat:32.1,lng:35.1}];
function setup(){network.install({schema:'flight-cvfr-routes',version:1,crs:'EPSG:4326',routes:[
 {a:'AAA',b:'BBB',paths:[[[32,35],[32.02,35.05],[32,35.1]]]},
 {a:'BBB',b:'CCC',paths:[[[32,35.1],[32.1,35.1]]]}
]});}
const p=(lat,lon,t,extra={})=>({lat,lon,t,...extra});
function line(a,b,start){return Array.from({length:31},(_,i)=>p(a.lat+(b.lat-a.lat)*i/30,a.lng+(b.lng-a.lng)*i/30,start+i*10000));}
test('ordered point sequence uses real point visits and reports graph connectivity',()=>{
 setup();const track=[...line(points[0],points[1],0),...line(points[1],points[2],310000)];
 const result=auto.infer(track,points,network);assert.deepEqual(result.codes,['AAA','BBB','CCC']);assert.equal(result.disconnected,0);
});
test('out and back preserves the repeated point rather than globally deduplicating it',()=>{
 setup();const track=[...line(points[0],points[1],0),...line(points[1],points[0],310000)];
 assert.deepEqual(auto.infer(track,points,network).codes,['AAA','BBB','AAA']);
});
test('GPS gaps never create a passage at an intermediate point',()=>{
 setup();const mid={code:'MID',lat:32,lng:35.05};
 const track=[p(32,35,0),p(32,35,10000),p(32,35.1,1000000,{segmentStart:true}),p(32,35.1,1010000)];
 const result=auto.infer(track,[...points,mid],network);
 assert.deepEqual(result.codes,['AAA','BBB']);assert.equal(result.gaps,1);
});
test('airports, poor accuracy and unrelated distant points do not become route waypoints',()=>{
 setup();const track=line(points[0],points[1],0);
 const options=[...points,{code:'AIR',type:'ARP',lat:32,lng:35.05},{code:'FAR',lat:35,lng:36}];
 assert.deepEqual(auto.infer(track,options,network).codes,['AAA','BBB']);
 assert.throws(()=>auto.infer(track.map(p=>({...p,acc:500})),options,network),/שתי/);
});
test('missing graph edges are flagged without inventing a shortest-path intermediate',()=>{
 setup();const track=line(points[0],points[2],0);
 const result=auto.infer(track,points,network);assert.deepEqual(result.codes,['AAA','CCC']);assert.equal(result.disconnected,1);
});
test('planned timing uses entered speed and GIS length rather than flown distance or speed',()=>{
 setup();const raw=auto.build(['AAA','BBB','AAA'],points,network,90,2500);
 assert.equal(raw.legs[0].flightSpeed,90);assert.equal(raw.legs[0].inboundAltitude,null);
 assert.equal(raw.legs[0].distanceSource,'gis');assert.ok(raw.legs[0].distanceNm>5.5);
 assert.equal(raw.legs[0].distanceNm,raw.legs[1].distanceNm);
 const nav=readFileSync(new URL('../assets/debrief.js',import.meta.url),'utf8');
 const fn=nav.slice(nav.indexOf('function navPlanFromJSON('),nav.indexOf('function crossingCandidates('));
 const parse=new Function('finite','hav','NMI','isListedAerodrome',fn+';return navPlanFromJSON;')(
  v=>v==null||v===''?null:Number.isFinite(Number(v))?Number(v):null,()=>0,1852,()=>false);
 const restored=parse(JSON.parse(JSON.stringify(raw)),'Auto');
 assert.ok(restored.legs[0].plannedMs>200000);
 assert.equal(restored.plannedTotal,raw.legs.reduce((s,l)=>s+l.distanceNm/90*3600000,0));
});
test('manual route correction validates speed and point codes and supports direct legs',()=>{
 setup();assert.throws(()=>auto.build(['AAA','BBB'],points,network,'',''),/מהירות/);
 assert.throws(()=>auto.build(['AAA','NOPE'],points,network,90,''),/לא מוכרת/);
 assert.throws(()=>auto.build(['AAA','AAA'],points,network,90,''),/זהות/);
 const raw=auto.build(['AAA','CCC'],points,network,100,'');
 assert.equal(raw.legs[0].distanceSource,'direct');assert.equal(raw.legs[0].inboundAltitude,null);
});

test('the actual form handlers suggest, validate and submit a generated navigation plan',()=>{
 setup();const src=readFileSync(new URL('../assets/debrief.js',import.meta.url),'utf8');
 const code=src.slice(src.indexOf('let autoNavProposal=null;'),src.indexOf("$nav('removeNavPlan').onclick="));
 const dom=new Map(),submitted=[];
 const get=id=>{if(!dom.has(id))dom.set(id,{value:'',textContent:''});return dom.get(id)};
 new Function('$nav','FlightAutoNav','FlightCVFRNetwork','TRACK','POINTS','activeFlightSource','replaceAutoPlans','isListedAerodrome',code)(
  get,auto,network,line(points[0],points[1],0),points,{title:'Test GPS'},entries=>submitted.push(...entries.map(e=>e.raw)),()=>false);
 get('autoNavSuggest').onclick();assert.equal(get('autoNavRoute').value,'AAA BBB');assert.equal(submitted.length,0);
 get('autoNavCreate').onclick();assert.equal(submitted.length,0);assert.match(get('autoNavStatus').textContent,/מהירות/);
 get('autoNavSpeed').value='90';get('autoNavCreate').onclick();
 assert.equal(submitted.length,1);assert.equal(submitted[0].origin,'gps-auto');assert.equal(submitted[0].legs[0].flightSpeed,90);
 get('autoNavRoute').value='aaa > ccc';get('autoNavCreate').onclick();
 assert.equal(submitted.length,2);assert.equal(submitted[1].legs[0].distanceSource,'direct');
 assert.match(get('autoNavStatus').textContent,/ללא נתיב GIS/);
});
test('sparse GPS intervals do not invent reporting-point passages',()=>{
 setup();const track=[p(32,35,0),p(32,35,10000),p(32,35.1,200000),p(32,35.1,210000)];
 const result=auto.infer(track,[...points,{code:'MID',lat:32,lng:35.05}],network);
 assert.deepEqual(result.codes,['AAA','BBB']);assert.equal(result.gaps,1);
});

test('airport stops split three navigations but a fast high airport overflight does not',()=>{
 setup();const airports=[{code:'APAA',type:'ARP',lat:32,lng:35},{code:'APBB',type:'ARP',lat:32,lng:35.15},{code:'APCC',type:'ARP',lat:32,lng:35.3},{code:'OVER',type:'ARP',lat:32,lng:35.075}];
 const reports=[.05,.1,.2,.25].map((d,i)=>({code:'P'+i,lat:32,lng:35+d}));
 const track=[];let t=0;
 const dwell=ap=>{for(let i=0;i<5;i++){track.push(p(ap.lat,ap.lng,t,{alt:30}));t+=10000;}};
 const fly=(a,b)=>{for(let i=1;i<=60;i++){track.push(p(32,a.lng+(b.lng-a.lng)*i/60,t,{alt:i<5||i>55?100:800,gs:0}));t+=10000;}};
 dwell(airports[0]);fly(airports[0],airports[1]);dwell(airports[1]);fly(airports[1],airports[2]);dwell(airports[2]);fly(airports[2],airports[0]);dwell(airports[0]);
 const result=auto.suggest(track,[...airports,...reports],network);
 assert.deepEqual(result.routes.map(r=>[r.codes[0],r.codes.at(-1)]),[['APAA','APBB'],['APBB','APCC'],['APCC','APAA']]);
 assert.equal(result.airports.some(a=>a.code==='OVER'),false);
 for(let i=1;i<result.routes.length;i++)assert.ok(result.routes[i].start>result.routes[i-1].end);
});
test('a low approach needs descent and climb near a field with observed ground reference',()=>{
 const airport={code:'APAA',type:'ARP',lat:32,lng:35};
 const track=[p(32,35,0,{alt:30}),p(32,35,10000,{alt:30}),p(32,35,20000,{alt:30}),p(32,35,30000,{alt:30}),
  p(32,35.04,60000,{alt:800}),p(32,35.02,70000,{alt:300}),p(32,35.01,80000,{alt:200}),p(32,35,90000,{alt:60}),p(32,34.99,100000,{alt:200}),p(32,34.98,110000,{alt:300}),p(32,34.96,120000,{alt:800})];
 const visits=auto.airportVisits(track,[airport]);
 assert.equal(visits.filter(v=>v.kind==='stop').length,1);assert.equal(visits.filter(v=>v.kind==='approach').length,1);
 const high=track.map(q=>q.t>=70000&&q.t<=110000?{...q,alt:q.alt+800}:q);
 assert.equal(auto.airportVisits(high,[airport]).some(v=>v.kind==='approach'),false);
});
test('one stationary sample separated by a GPS outage is not evidence of a ground stop',()=>{
 const airport={code:'APAA',type:'ARP',lat:32,lng:35};
 assert.equal(auto.airportVisits([p(32,35,0),p(32,35,600000,{segmentStart:true})],[airport]).length,0);
});

test('automatic passage matching stays inside its navigation window, including after serialization',()=>{
 const source=readFileSync(new URL('../assets/debrief.js',import.meta.url),'utf8');
 const match=source.slice(source.indexOf('function autoMatch('),source.indexOf('// Recording breaks are not observed legs.'));
 const factory=new Function(`const hasRealTimes=true,t0=0,t1=100000;const planPrefix=()=>[0,1000];const computeMetrics=()=>{};const crossingCandidates=(p,i)=>[{t:1000+i*1000,index:i,score:0},{t:51000+i*1000,index:i+10,score:0}];const closestApproachCandidates=()=>[];${match};return autoMatch;`);
 const autoMatch=factory(),plan=JSON.parse(JSON.stringify({wps:[{name:'AAA'},{name:'BBB'}],legs:[{plannedMs:1000}],startIdx:0,endIdx:1,overrides:{},sourceData:{origin:'gps-auto',autoWindow:{start:50000,end:55000}}}));
 autoMatch(plan,0,null);assert.equal(plan.start,51000);assert.equal(plan.end,52000);
 plan.sourceData.autoWindow={start:50000,end:51500};autoMatch(plan,0,null);
 assert.equal(plan.events[1].t,null);
});

test('32 minute GPS outage produces partial proposals without connecting its two sides',()=>{
 setup();const first=line(points[0],points[1],0),gap=32*60000+23000;
 const second=line(points[1],points[2],first.at(-1).t+gap);
 const result=auto.suggest([...first,...second],points,network);
 assert.equal(result.discontinuities.length,1);assert.equal(result.discontinuities[0].duration,gap);
 assert.equal(result.routes.length,2);
 assert.deepEqual(result.routes.map(r=>r.codes),[['AAA','BBB'],['BBB','CCC']]);
 assert.ok(result.routes[0].missingAfter);assert.ok(result.routes[1].missingBefore);
 assert.equal(result.routes[0].end,first.at(-1).t);assert.equal(result.routes[1].start,second[0].t);
 assert.equal(result.airports.length,0,'An outage is not evidence of an airport stop');
});
test('a few seconds of interrupted GPS do not imply a new navigation',()=>{
 setup();const first=line(points[0],points[1],0),second=line(points[1],points[2],first.at(-1).t+10000);
 second[0].segmentStart=true;
 const result=auto.suggest([...first,...second],points,network);
 assert.equal(result.routes.length,1);assert.equal(result.discontinuities.length,0);
});
test('a long gap at a recording edge does not discard the usable side',()=>{
 setup();const track=[p(31,34,0),...line(points[0],points[1],2000000)];
 const result=auto.suggest(track,points,network);
 assert.equal(result.routes.length,1);assert.ok(result.routes[0].missingBefore);
 assert.equal(result.discontinuities.length,1);
});

test('automatic creation replaces existing plans on every click and validates before replacement',()=>{
 const source=readFileSync(new URL('../assets/debrief.js',import.meta.url),'utf8');
 const code=source.slice(source.indexOf('function replaceAutoPlans('),source.indexOf('function renderAll('));
 const factory=new Function(`const plans=[{name:'old-import'}];let activePlan=0,demoPlansLoaded=false,pendingTimeEdit={};let changes=0;const navPlanFromJSON=(raw,name)=>{if(raw.invalid)throw Error('invalid');return {name,sourceData:raw}};const recompute=()=>changes++;${code};return {replaceAutoPlans,plans,get changes(){return changes}};`);
 const h=factory(),entries=[{raw:{},name:'one'},{raw:{},name:'two'}];
 h.replaceAutoPlans(entries);h.replaceAutoPlans(entries);
 assert.deepEqual(h.plans.map(p=>p.name),['one','two']);assert.equal(h.changes,2);
 assert.throws(()=>h.replaceAutoPlans([{raw:{},name:'valid'},{raw:{invalid:true},name:'bad'}]),/invalid/);
 assert.deepEqual(h.plans.map(p=>p.name),['one','two']);assert.equal(h.changes,2);
});
