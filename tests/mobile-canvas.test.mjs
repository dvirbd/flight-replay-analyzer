import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../assets/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../assets/styles.css',import.meta.url),'utf8');
const start=app.indexOf('function mapCanvasSize(){'),end=app.indexOf('let mapResizeQueued=false;',start);
assert.ok(start>=0&&end>start,'canvas dimension synchronization source exists');
// Run the exact app size/resize helpers with a mocked iPhone-size canvas.
// This is a regression test for the aspect-ratio stretch visible in Safari.
function setup(){
 let rect={width:390,height:235};
 const canvas={width:0,height:0,getBoundingClientRect:()=>({...rect})};
 const chartCanvas={width:0,height:0};
 const profile={clientWidth:360,clientHeight:120,width:0,height:0};
 const funcs=new Function('canvas','chartCanvas','profile','window','resetRouteCache','queueDraw','drawProfile',
  'let dpr=1,dispW=1,dispH=1,profileBackground={};\n'+app.slice(start,end)+
  '\nreturn {resize,canvasNeedsResize,mapCanvasSize,get state(){return {dispW,dispH,dpr}}};');
 const state=funcs(canvas,chartCanvas,profile,{devicePixelRatio:3},()=>{},()=>{},()=>{});
 return {canvas,chartCanvas,state,setRect:r=>{rect=r}};
}
test('map bitmap tracks actual mobile canvas proportions, not the old CSS box',()=>{
 const t=setup();t.state.resize();
 assert.equal(t.canvas.width,780);
 assert.equal(t.canvas.height,470);
 assert.ok(Math.abs(t.canvas.width/t.canvas.height-390/235)<.0001);
 assert.equal(t.state.canvasNeedsResize(),false);
 t.setRect({width:390,height:610});
 assert.equal(t.state.canvasNeedsResize(),true,'mobile Safari viewport change must be detected');
 t.state.resize();
 assert.equal(t.canvas.width,780);
 assert.equal(t.canvas.height,1220);
 assert.equal(t.chartCanvas.height,1220);
 assert.equal(t.state.state.dispH,610);
 assert.equal(t.state.canvasNeedsResize(),false);
});
test('mobile slide-out tools leave the map and live leg dock unobstructed when closed',()=>{
 assert.match(css,/visibility:hidden;transform:translateX\(105%\)/);
 assert.match(css,/body\.mobile-sidebar-open \.shell \.sidebar/);
 assert.match(css,/position:fixed;inset:0 0 0 auto/);
 assert.match(css,/\.mapControls\{right:8px;bottom:12px/);
 assert.doesNotMatch(css,/height:clamp\(138px,28%,235px\)/);
 assert.match(app,/window\.visualViewport\?\.addEventListener\('resize',checkMapSize\)/);
 assert.match(app,/observer\.observe\(canvas\)/);
});
