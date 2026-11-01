import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../assets/debrief.js',import.meta.url),'utf8');
const a=source.indexOf('let recordingGaps=[];'),b=source.indexOf('function windowStats(',a);
assert.ok(a>=0&&b>a);
const slice=source.slice(a,b);
function make(track,plans,index){
 const fn=Function('TRACK','plans','currentState','posXY','dot','planIndexForTime','FlightTimeAxis',slice+
  '\nreturn {indexRecordingGaps,gapAtReplayTime,crossesRecordingGap,replayNavigationContext};');
 const point=t=>{let i=1;while(i<track.length-1&&track[i].t<t)i++;return track[i];};
 const ctx=fn(track,plans,point,(lat,lon,ref)=>({x:(lon-ref.lng)*60,y:(lat-ref.lat)*60}),
  (x,y)=>x.x*y.x+x.y*y.y,()=>index,{DEFAULT_THRESHOLD_MS:900000});
 ctx.indexRecordingGaps();return ctx;
}
const track=[{t:0,lat:0,lon:.15,segmentStart:true},
 {t:60000,lat:0,lon:.75},{t:1920000,lat:0,lon:1.25,segmentStart:true},
 {t:2040000,lat:0,lon:1.6}];
const p1={wps:[{name:'A',lat:0,lng:0},{name:'B',lat:0,lng:1}],startIdx:0,endIdx:1,
 start:0,end:2040000,events:[{t:0,status:'matched'},{t:2040000,status:'approx'}]};
const p2={wps:[{name:'B',lat:0,lng:1},{name:'C',lat:0,lng:2}],startIdx:0,endIdx:1,
 start:null,end:null,events:[{t:null},{t:null}]};
test('the missing interval is not an observed leg',()=>{
 const v=make(track,[p1,p2],0);
 assert.equal(v.replayNavigationContext(900000).kind,'gap');
 assert.ok(v.crossesRecordingGap(0,2040000));
});
test('after GPS returns the next route can be chosen from a distinct corridor',()=>{
 const v=make(track,[p1,p2],0);
 const c=v.replayNavigationContext(2040000);
 assert.equal(c.kind,'spatial');assert.equal(c.planIndex,1);
});
test('route ambiguity is not silently turned into a navigation change',()=>{
 const v=make(track,[p1,{...p2,wps:p1.wps}],0);
 assert.equal(v.replayNavigationContext(1920000).kind,'unresolved');
});
test('no gap retains the original time-based navigation selection',()=>{
 const v=make([{t:0,lat:0,lon:0,segmentStart:true},{t:10000,lat:0,lon:.1}],
 [p1],0);
 assert.deepEqual(v.replayNavigationContext(5000),{kind:'timed',planIndex:0});
});
test('a GPS-gap leg is not displayed as fully measured',()=>{
 assert.match(source,/gapInLeg=timedLeg&&crossesRecordingGap\(prevT,thisT\)/);
 assert.match(source,/const actual=gapInLeg\?null:to\.t-from\.t/);
 assert.match(source,/GPS חסר במהלך הלג/);
});