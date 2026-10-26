import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const script=readFileSync(new URL('../assets/debrief.js',import.meta.url),'utf8');
const start=script.indexOf('function boundaryPair(');
const end=script.indexOf('function editPassageDistance(',start);
assert.ok(start>=0&&end>start,'boundary editing helpers must ship in debrief runtime');
const funcs=script.slice(start,end);
const anchor={lat:32.60361,lng:35.28194,name:'AFULA'};
const other={lat:32.70,lng:35.42,name:'TAVOR'};
function fixture(arrival=123000,departure=123000,status='shared'){
 const left={wps:[other,anchor],startIdx:0,endIdx:1,events:[{t:120000,status:'matched'},{t:arrival,status:'approx'}],overrides:{}};
 const right={wps:[anchor,other],startIdx:0,endIdx:1,events:[{t:departure,status},{t:departure+60000,status:'matched'}],overrides:{}};
 const plans=[left,right];
 const funcsRun=Function('plans','NMI','hav',`${funcs}\nreturn {boundaryPair,boundaryIsLinked,updateBoundaryMode,applyManualPassage};`)(
   plans,1852,(lat1,lon1,lat2,lon2)=>Math.hypot(lat2-lat1,lon2-lon1)*111195
 );
 return {...funcsRun,left,right};
}
test('AFULA shared passage propagates manual edit to both planned navigations',()=>{
 const x=fixture();const pair=x.boundaryPair(x.left,1);
 assert.equal(x.boundaryIsLinked(pair),true);
 x.applyManualPassage(x.left,1,124500);
 assert.equal(x.left.overrides[1].t,124500);
 assert.equal(x.right.overrides[0].t,124500);
 assert.equal(x.right.boundaryMode,'linked');
 x.applyManualPassage(x.right,0,124700);
 assert.equal(x.left.overrides[1].t,124700);
 assert.equal(x.right.overrides[0].t,124700);
});
test('unlinked repeated AFULA passes allow separate stop/wait interval',()=>{
 const x=fixture();const pair=x.boundaryPair(x.left,1);
 assert.equal(x.updateBoundaryMode(pair,false),true);
 assert.equal(x.right.boundaryMode,'separate');
 assert.equal(x.right.overrides[0].t,123000);
 x.applyManualPassage(x.left,1,121000);
 assert.equal(x.left.overrides[1].t,121000);
 assert.equal(x.right.overrides[0].t,123000);
});
test('distinct passage times are never automatically treated as shared',()=>{
 const x=fixture(120000,145000,'matched');const pair=x.boundaryPair(x.left,1);
 assert.equal(x.boundaryIsLinked(pair),false);
 x.applyManualPassage(x.left,1,120500);
 assert.equal(x.right.overrides[0],undefined);
});
test('manual waypoint selection pins navigation while scrubbing',()=>{
 assert.match(script,/if\(!pendingTimeEdit && idx>=0 && idx!==activePlan\)/);
 assert.match(script,/pendingTimeEdit=\{plan:p,index:i\};renderDrawer\(\);refreshEditClock\(\)/);
 assert.match(script,/applyManualPassage\(plan,index,at\)/);
 assert.match(script,/pendingTimeEdit=null;autoSelectPlanAtTime\(at\)/);
});
test('linked boundary mode survives workspace export/import',()=>{
 assert.match(script,/boundaryMode:p\.boundaryMode\|\|'auto'/);
 assert.match(script,/entry\.boundaryMode/);
});
