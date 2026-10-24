import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Exercise the source sorter with synthetic timing only. Never commit personal GPS logs.
const src=readFileSync(new URL('../assets/debrief.js', import.meta.url),'utf8');
const start=src.indexOf('function inferChronologicalPlanOrder(){');
const end=src.indexOf('function recompute(){',start);
assert.ok(start>=0&&end>start,'plan sequencing logic exists in shipped app');
const code=src.slice(start,end);
function infer(items,timed=true){
 const plans=items.map(([name,first,end])=>({name,startIdx:0,endIdx:1,events:[],first,end,stable:name}));
 const autoMatch=p=>{p.start=p.first;p.end=p.end;p.events=[{t:p.start},{t:p.end}];};
 const run=Function('plans','hasRealTimes','TRACK','t0','autoMatch',
  `let lastOrderNotice=''; ${code}; inferChronologicalPlanOrder(); return {plans, notice:lastOrderNotice};`);
 const result=run(plans,timed,[{t:1}],0,autoMatch);
 return {names:result.plans.map(p=>p.name),notice:result.notice};
}
function* permute(array){
 if(array.length<2){yield array;return;}
 for(let i=0;i<array.length;i++)for(const rest of permute([...array.slice(0,i),...array.slice(i+1)]))yield [array[i],...rest];
}
const routes=[['LEG-1',1000,10000],['LEG-2',20000,30000],['LEG-3',40000,50000]];
test('every possible upload permutation resolves to GPS chronology',()=>{
 for(const seq of permute(routes)){
  const result=infer(seq);
  assert.deepEqual(result.names,['LEG-1','LEG-2','LEG-3']);
 }
});
test('missing GPS timestamps do not produce a fictional chronology',()=>{
 const rev=routes.slice().reverse();
 assert.deepEqual(infer(rev,false).names,rev.map(x=>x[0]));
});
test('plans with unrecognized boundaries are placed after detected routes',()=>{
 const results=infer([['UNKNOWN',null,null],['LEG-2',20000,30000],['LEG-1',1000,10000]]);
 // no timestamp has no evidence (note that null is a valid explicit missing marker)
 assert.deepEqual(results.names,['LEG-1','LEG-2','UNKNOWN']);
});
