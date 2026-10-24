import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const {createTimeAxis,DEFAULT_THRESHOLD_MS}=require('../assets/time-axis.js');
const min=60000;
const points=times=>times.map(t=>({t:t*min}));
test('cut threshold includes exactly fifteen minutes',()=>{
 const a=createTimeAxis(points([0,14,29,34]));
 assert.equal(DEFAULT_THRESHOLD_MS,15*min);assert.equal(a.cuts.length,1);
 assert.equal(a.total,19*min);assert.equal(a.cuts[0].duration,15*min);
});
test('two-hour pause removed from playback, raw timestamps unchanged',()=>{
 const p=points([0,5,8,128,133]),snapshot=JSON.stringify(p),a=createTimeAxis(p);
 assert.equal(a.total,13*min);assert.equal(a.skippedMs,120*min);
 assert.equal(a.rawToAxis(8*min),8*min);assert.equal(a.rawToAxis(128*min),8*min);
 assert.equal(a.axisToRaw(8*min),128*min);assert.equal(a.axisToRaw(8*min+1000),128*min+1000);
 assert.equal(a.axisToRaw(a.total),133*min);assert.equal(JSON.stringify(p),snapshot);
});
test('two separate gaps stay independent',()=>{
 const a=createTimeAxis(points([0,3,123,125,200,205]));
 assert.equal(a.cuts.length,2);assert.equal(a.total,10*min);
 assert.deepEqual(a.cuts.map(c=>c.axisAt),[3*min,5*min]);
 assert.equal(a.rawAtProgress(.6),201*min);
});
test('ordinary flight without gaps has continuous seek clock',()=>{
 const a=createTimeAxis(points([0,2,6]));assert.equal(a.cuts.length,0);
 assert.equal(a.axisToRaw(3*min),3*min);assert.equal(a.rawAtProgress(.5),3*min);
});
test('playback and altitude profile use the same compressed axis',()=>{
 const app=readFileSync(new URL('../assets/app.js',import.meta.url),'utf8');
 assert.match(app,/replayAxis\.axisToRaw\(replayAxis\.rawToAxis\(at\)\+delta\*speed\)/);
 assert.match(app,/replayAxis\.progressAtRaw\(t\)/);
 assert.match(app,/renderReplayCuts\(\)/);
});
