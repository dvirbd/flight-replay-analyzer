import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const {stabilizedHeadings}=require('../assets/stable-heading.js');
const point=(t,lat,lon,extra={})=>({t,lat,lon,...extra});
function headingDelta(a,b){return Math.abs((a-b+540)%360-180)}
test('stationary jitter after a long eastbound taxi holds last reliable heading',()=>{
 const points=[];
 for(let i=0;i<12;i++)points.push(point(i*1000,32,35+i*.00006));
 for(let i=0;i<90;i++)points.push(point((12+i)*1000,
  32+Math.sin(i*2.45)*.000028,35+.00066+Math.cos(i*2.1)*.000032));
 const h=stabilizedHeadings(points);
 assert.equal(h.length,points.length);
 assert.ok(h.slice(12).every(x=>headingDelta(x,90)<5),'stationary jitter should not rotate icon');
});
test('no motion does not invent continuously changing headings',()=>{
 const points=Array.from({length:130},(_,i)=>point(i*1000,
  32+Math.cos(i*3)*.000015,35+Math.sin(i*5)*.00002));
 const h=stabilizedHeadings(points);
 assert.equal(new Set(h.map(Math.round)).size,1);
});
test('genuine sustained turn changes heading; time seeking is deterministic',()=>{
 const pts=[];
 for(let i=0;i<15;i++)pts.push(point(i*1000,32,35+i*.00011));
 for(let i=1;i<15;i++)pts.push(point((14+i)*1000,32+i*.00011,35+14*.00011));
 const first=stabilizedHeadings(pts),again=stabilizedHeadings(pts);
 assert.deepEqual(first,again);
 assert.ok(headingDelta(first[10],90)<10);
 assert.ok(headingDelta(first.at(-1),0)<15);
 assert.equal(pts[10].displayHdg,undefined,'source is not mutated');
});
test('GPS segment split prevents calculating heading across missing flight path',()=>{
 const pts=[
  point(0,32,35),point(1000,32,35.0005),
  point(400000,33,36,{segmentStart:true}),
  point(401000,33,36.0005)
 ];
 const h=stabilizedHeadings(pts);
 assert.ok(headingDelta(h[1],90)<5);
 assert.ok(headingDelta(h[2],90)<5);
});
test('mobile UI includes an accessible sidebar toggle and multitouch geometry',()=>{
 const app=readFileSync(new URL('../assets/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const css=readFileSync(new URL('../assets/styles.css',import.meta.url),'utf8');
 assert.match(app,/FlightHeading\.stabilizedHeadings\(valid\)/);
 assert.match(app,/a\.displayHdg/);
 assert.match(app,/mapPointers=new Map\(\)/);
 assert.match(app,/Math\.log2\(distance\/pinch\.distance\)/);
 assert.match(app,/pinch\.anchor/);
 assert.match(html,/id="mobileToolsToggle"[^>]*aria-controls="sidebar"/);
 assert.match(html,/id="mobileToolsClose"/);
 assert.match(css,/body\.mobile-sidebar-open \.shell \.sidebar/);
 assert.match(css,/\.mobileToolsBackdrop:not\(\[hidden\]\)/);
 assert.match(app,/\$\('sidebar'\)\.inert=mobile&&!active/);
 assert.match(app,/ResizeObserver\(checkMapSize\)/);
 assert.match(app,/function canvasNeedsResize\(/);
 assert.match(app,/if\(canvasNeedsResize\(\)\)\{resize\(\);return;\}/);
 assert.doesNotMatch(html,/id="mobileToolsHide"/);
 assert.match(css,/\.mobileToolsToggle/);
});
