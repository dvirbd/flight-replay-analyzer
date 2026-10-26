import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../assets/app.js',import.meta.url),'utf8');

test('finished GPS path uses incremental raster rather than per-frame prefix redraw',()=>{
 assert.match(app,/function ensureRouteCache\(/);
 assert.match(app,/function drawTrailInterval\(/);
 assert.match(app,/if\(upto>cache\.drawnIndex\)drawTrailInterval\(cache,cache\.drawnIndex,upto\)/);
 assert.match(app,/routeCache\.track!==TRACK/);
 assert.doesNotMatch(app,/TRACK\.slice\(0,lastIndex\+1\)/);
});
test('padded reusable canvases avoid rebuilding at every follow-pan frame',()=>{
 assert.match(app,/Math\.abs\(offset\.x\)>ROUTE_PAD\*\.7/);
 assert.match(app,/routeLayerPool && routeLayerPool\.width===cw/);
 assert.match(app,/resetRouteCache\(\);profileBackground=null/);
});
test('altitude chart is static, only time cursor repaints on seek',()=>{
 assert.match(app,/function makeProfileBackground\(/);
 assert.match(app,/if\(!profileBackground\)profileBackground=makeProfileBackground\(\)/);
 assert.match(app,/profileBackground=null/);
 assert.match(app,/pctx\.drawImage\(profileBackground,0,0,w,h\)/);
});
test('UTC clock formatter is reused during frequent replay updates',()=>{
 assert.match(app,/const UTC_TIME_FORMAT=new Intl\.DateTimeFormat/);
 assert.match(app,/return UTC_TIME_FORMAT\.format\(new Date\(ms\)\)/);
});

test('fast scrubbing never paints new dark outlines over an already-colored trail',()=>{
 const from=app.indexOf('function drawTrailInterval(');
 const until=app.indexOf('function ensureRouteCache(',from);
 assert.ok(from>=0 && until>from,'incremental trail renderer must be present');
 const segment=app.slice(from,until);
 assert.ok(segment,'incremental trail renderer must be present');
 const fillAt=segment.indexOf('pen.stroke(item.path)');
 const behindAt=segment.indexOf("pen.globalCompositeOperation='destination-over'");
 const outlineAt=segment.indexOf('pen.lineWidth=6.6;pen.stroke()');
 const restoreAt=segment.indexOf("pen.globalCompositeOperation='source-over'");
 assert.ok(fillAt>=0 && fillAt<behindAt && behindAt<outlineAt && outlineAt<restoreAt,
   'append the dark outline BEHIND previously colored segments, then reset compositing mode');
});
