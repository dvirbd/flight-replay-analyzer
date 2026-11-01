import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {fitProjectedBounds}=createRequire(import.meta.url)('../assets/map-fit.js');
function merc(lat,lon){
 const r=lat*Math.PI/180,s=Math.sin(r);
 return {x:(lon+180)/360*256,y:(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*256};
}
function bounds(s,w,n,e){const a=merc(n,w),b=merc(s,e);return {left:a.x,top:a.y,right:b.x,bottom:b.y};}
function check(b,v){
 const result=fitProjectedBounds(b,v),scale=2**result.zoom,p=result.padding;
 const x=coord=>v.width/2+(coord-result.centerX)*scale;
 const y=coord=>v.height/2+(coord-result.centerY)*scale;
 const edges={l:x(b.left),r:x(b.right),t:y(b.top),b:y(b.bottom)};
 assert.ok(edges.l>=p.left-1e-5,'left boundary outside map');
 assert.ok(edges.r<=v.width-p.right+1e-5,'right boundary outside map');
 assert.ok(edges.t>=p.top-1e-5,'top boundary outside map');
 assert.ok(edges.b<=v.height-p.bottom+1e-5,'bottom boundary outside map');
 return {result,edges};
}
test('portrait iPhone cross-country route fits with modest margins',()=>{
 const v={width:390,height:580,mobile:true},b=bounds(32.18,34.82,32.95,35.57);
 const {result:r,edges:e}=check(b,v);
 assert.ok(e.r-e.l>v.width*.55||e.b-e.t>v.height*.6);
 assert.ok(r.zoom>8&&r.zoom<15);
});
test('landscape iPhone fits a tall route without cropping',()=>{
 check(bounds(31.7,35.1,33.1,35.22),{width:740,height:280,mobile:true});
});
test('desktop fills the limiting viewport dimension',()=>{
 const v={width:1330,height:820,mobile:false};
 const {edges:e}=check(bounds(32.2,35.1,32.7,35.45),v);
 assert.ok(e.r-e.l>v.width*.8||e.b-e.t>v.height*.8);
});
test('short local route does not use an arbitrary whole-world pixel extent',()=>{
 const v={width:390,height:500,mobile:true};
 const {result:r,edges:e}=check(bounds(32.16,34.79,32.19,34.85),v);
 assert.ok(r.zoom>11);
 assert.ok(e.r-e.l>v.width*.6||e.b-e.t>v.height*.6);
});
test('single stationary point yields finite zoom and map center',()=>{
 const p=merc(32.16,34.8),b={left:p.x,right:p.x,top:p.y,bottom:p.y};
 const r=fitProjectedBounds(b,{width:390,height:600,mobile:true});
 assert.ok(Number.isFinite(r.zoom)&&r.zoom<=18.5);
 assert.ok(Number.isFinite(r.centerX)&&Number.isFinite(r.centerY));
});
test('fit action reads actual current canvas and disengages camera follow',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../assets/app.js',import.meta.url),'utf8');
 const build=readFileSync(new URL('../scripts/build.mjs',import.meta.url),'utf8');
 assert.match(html,/src="assets\/map-fit\.js" defer/);
 assert.ok(html.indexOf('assets/map-fit.js')<html.indexOf('assets/app.js'));
 assert.match(build,/'assets\/map-fit\.js'/);
 assert.match(app,/FlightMapFit\.fitProjectedBounds/);
 assert.match(app,/const viewport=mapCanvasSize\(\)/);
 assert.match(app,/\$\('fitTrack'\)\.onclick=\(\)=>\{follow=false/);
});
