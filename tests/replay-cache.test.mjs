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
