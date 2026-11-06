// Flight Replay Analyzer v1.8.1
// Browser-only file processing. Map imagery is loaded from the selected external providers.
// The bundled starter route is synthetic. Do not add private flight logs to the repository.

'use strict';
window.navDemoWaypointNames=["LLHA","GILAM","EVLYM","SEGEV","ZALMN","TAVOR","AFULA","MOVIL"];
const SAMPLE_TRACK=(()=>{
 // An illustrative flight along TWO real NavAid planning routes. It is
 // artificially generated from waypoint coordinates; not a user's recording.
 const route=[
  [32.80833,35.04278,'LLHA'],[32.82139,35.1325,'GILAM'],
  [32.82389,35.15139,'EVLYM'],[32.86111,35.2625,'SEGEV'],
  [32.85333,35.41167,'ZALMN'],[32.69028,35.42,'TAVOR'],
  [32.60361,35.28194,'AFULA'],[32.69028,35.42,'TAVOR'],
  [32.75917,35.23333,'MOVIL'],[32.82139,35.1325,'GILAM'],
  [32.80833,35.04278,'LLHA']
 ];
 const speed=[92,88,97,85,95,91,86,99,89,94];
 const targetAltitude=[1500,1500,2500,2500,2500,3000,2500,3500,3500,1500];
 const RAD=Math.PI/180, t0=Date.parse('2026-10-24T05:00:00Z');
 const pts=[];let t=t0,lastAlt=500;
 // Offset one turning point noticeably, so 'closest to waypoint' is a
 // genuine metric and not an all-zero synthetic exercise.
 const actual=route.map(([lat,lon,name])=>({lat:lat+(name==='TAVOR'?.0042:0),lon,name}));
 for(let i=0;i<actual.length-1;i++){
  const a=actual[i],b=actual[i+1];
  const dx=(b.lon-a.lon)*60*Math.cos((a.lat+b.lat)*.5*RAD),dy=(b.lat-a.lat)*60;
  const length=Math.hypot(dx,dy),pieces=Math.max(4,Math.ceil(length/speed[i]*3600/13));
  const legMs=length/speed[i]*3600000;
  for(let j=0;j<pieces;j++){
   const f=j/pieces,phase=Math.PI*f;
   const sideways=.11*Math.sin(phase)*Math.sin((i+2)*1.7+f*7);
   const lat=a.lat+(b.lat-a.lat)*f + sideways*dx/Math.max(.01,length)/60;
   const lon=a.lon+(b.lon-a.lon)*f - sideways*dy/Math.max(.01,length)/(60*Math.cos(lat*RAD));
   const level=lastAlt+(targetAltitude[i]-lastAlt)*Math.min(1,f/.33);
   const alt=(level+15*Math.sin(i*2.1+f*6))/3.280839895;
   pts.push({lat,lon,t:t+legMs*f,alt,acc:5});
  }
  t+=legMs;lastAlt=targetAltitude[i];
 }
 pts.push({lat:actual.at(-1).lat,lon:actual.at(-1).lon,t,alt:lastAlt/3.280839895,acc:5});
 return pts;
})();
let TRACK=SAMPLE_TRACK.map(p=>({...p}));
const PREFIX='https://navaid-tiles.supino.org';
const sources={
  esriTopo:{label:'Esri Topo',min:0,max:19,url:(z,x,y)=>`https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`},
  esriStreet:{label:'Esri Streets',min:0,max:19,url:(z,x,y)=>`https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${y}/${x}`},
  esriSat:{label:'Esri Imagery',min:0,max:19,url:(z,x,y)=>`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`},
  carto:{label:'Carto Light',min:0,max:19,url:(z,x,y)=>`https://basemaps.cartocdn.com/light_all/${z}/${x}/${y}.png`},
  CVFR:{label:'CVFR',min:6,max:13,url:(z,x,y)=>`${PREFIX}/CVFR/${z}/${x}/${y}.png`},
  NAV:{label:'Navigation',min:6,max:13,url:(z,x,y)=>`${PREFIX}/Israel-Navigation/${z}/${x}/${y}.png`},
  LOW:{label:'Low Altitude',min:6,max:13,url:(z,x,y)=>`${PREFIX}/LSA-Low-Altitude/${z}/${x}/${y}.png`},
  HELI:{label:'Helicopters',min:6,max:12,url:(z,x,y)=>`${PREFIX}/Israel-Helicopters/${z}/${x}/${y}.png`}
};
const $=id=>document.getElementById(id);
const canvas=$('map'),ctx=canvas.getContext('2d'),profile=$('profile'),pctx=profile.getContext('2d');
const chartCanvas=document.createElement('canvas'),chartCtx=chartCanvas.getContext('2d');
const EARTH=6371008.8, DEG=Math.PI/180;
let t0=TRACK[0].t,t1=TRACK.at(-1).t,duration=t1-t0;
let replayAxis=FlightTimeAxis.createTimeAxis(TRACK);
let ALT_MIN=0,ALT_MAX=1,ALT_RANGE=1,hasAltitudes=true,hasAccuracies=true,hasRealTimes=true;
let flightTitle="מסלול הדגמה סינתטי";
let activeFlightSource=null;
let at=t0,playing=false,speed=60,follow=false,lastFrame=0;
let zoom=10,center={lat:32.78,lon:35.23};
let dpr=1,dispW=1,dispH=1,selected=null,lastPos=null;
let dragging=false,dragPos=null,startCenter=null,moved=false;
const mapPointers=new Map();
let pinch=null,tapSuppressed=false;
const stats={};const cache=new Map(); const MAX_CACHE=900;
let base='esriTopo',chart='CVFR',opacity=.8,chartAutoOff=false;
const loadedCount={};const failedCount={};let baselineFallback=false;
const els={...{}};
function merc(lat,lon,z=0){const bounded=Math.max(-85.05112878,Math.min(85.05112878,lat)); const s=Math.sin(bounded*DEG);const r=256*Math.pow(2,z);return {x:(lon+180)/360*r,y:(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*r};}
function unmerc(x,y,z=0){const r=256*Math.pow(2,z);const n=Math.PI-2*Math.PI*y/r;return {lon:x/r*360-180,lat:180/Math.PI*Math.atan(Math.sinh(n))};}
function worldCenter(z=0){return merc(center.lat,center.lon,z);}
function project(lat,lon){let p=merc(lat,lon,zoom),c=worldCenter(zoom);return {x:dispW/2+p.x-c.x,y:dispH/2+p.y-c.y};}
function unproject(x,y){let c=worldCenter(zoom);return unmerc(c.x+x-dispW/2,c.y+y-dispH/2,zoom);}
const UTC_TIME_FORMAT=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
function formatTime(ms){return UTC_TIME_FORMAT.format(new Date(ms));}
function durFormat(ms){let s=Math.max(0,Math.floor(ms/1000));return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');}
function hav(a,b,c,d){const dlat=(c-a)*DEG,dlon=(d-b)*DEG;const v=Math.sin(dlat/2)**2+Math.cos(a*DEG)*Math.cos(c*DEG)*Math.sin(dlon/2)**2;return 2*EARTH*Math.asin(Math.sqrt(v));}
function clamp(v,min,max){return Math.max(min,Math.min(max,v));}
function lerp(a,b,t){return a+(b-a)*t;}
function hexRgb(hex){const s=hex.replace('#','');return {r:parseInt(s.slice(0,2),16),g:parseInt(s.slice(2,4),16),b:parseInt(s.slice(4,6),16)};}
const ALT_STOPS=[
  {t:0.00,c:hexRgb('#ff8a3d')},
  {t:0.18,c:hexRgb('#ffd166')},
  {t:0.38,c:hexRgb('#7ee081')},
  {t:0.58,c:hexRgb('#1fd3d8')},
  {t:0.78,c:hexRgb('#4d8cff')},
  {t:1.00,c:hexRgb('#b07cff')}
];
function altColor(alt){
  if(!hasAltitudes||!Number.isFinite(alt))return '#41d8c4';
  const u=clamp((alt-ALT_MIN)/ALT_RANGE,0,1);
  for(let i=1;i<ALT_STOPS.length;i++){
    const a=ALT_STOPS[i-1],b=ALT_STOPS[i];
    if(u<=b.t){
      const f=(u-a.t)/Math.max(1e-9,b.t-a.t);
      const r=Math.round(lerp(a.c.r,b.c.r,f)), g=Math.round(lerp(a.c.g,b.c.g,f)), bl=Math.round(lerp(a.c.b,b.c.b,f));
      return `rgb(${r},${g},${bl})`;
    }
  }
  const c=ALT_STOPS[ALT_STOPS.length-1].c; return `rgb(${c.r},${c.g},${c.b})`;
}
function findSegment(ms){let lo=0,hi=TRACK.length-1;while(lo<hi){let m=(lo+hi+1)>>1;if(TRACK[m].t<=ms)lo=m;else hi=m-1;}return lo;}
function currentState(ms){
 let i=findSegment(ms),a=TRACK[i],b=TRACK[Math.min(i+1,TRACK.length-1)];
 // GPX may hold more than one track segment: do not invent motion across the gap.
 if((b.segmentStart || replayAxis.isCut(a.t,b.t)) && ms<b.t) return {...a,i,gs:0,hdg:a.displayHdg??a.hdg};
 const f=b.t>a.t?clamp((ms-a.t)/(b.t-a.t),0,1):0;
 const aHeading=a.displayHdg??a.hdg,bHeading=b.displayHdg??b.hdg;
 let angleDiff=((bHeading-aHeading+540)%360)-180;
 const aAlt=Number.isFinite(a.alt)?a.alt:null,bAlt=Number.isFinite(b.alt)?b.alt:null;
 return {i,lat:lerp(a.lat,b.lat,f),lon:lerp(a.lon,b.lon,f),alt:aAlt!==null&&bAlt!==null?lerp(aAlt,bAlt,f):(aAlt??bAlt),acc:Number.isFinite(a.acc)&&Number.isFinite(b.acc)?lerp(a.acc,b.acc,f):null,dist:lerp(a.dist,b.dist,f),gs:hasRealTimes?lerp(a.gs,b.gs,f):null,hdg:(aHeading+angleDiff*f+360)%360};
}
function queueDraw(){if(queueDraw.pending)return;queueDraw.pending=true;requestAnimationFrame(()=>{queueDraw.pending=false;draw();});} queueDraw.pending=false;
function loadTile(key,src,z,x,y){let rec=cache.get(key);if(rec)return rec; const img=new Image();rec={state:'loading',img,at:Date.now(),src};cache.set(key,rec);img.onload=()=>{rec.state='ok'; loadedCount[src]=(loadedCount[src]||0)+1;queueDraw();};img.onerror=()=>{rec.state='error';failedCount[src]=(failedCount[src]||0)+1;queueDraw();}; img.src=sources[src].url(z,x,y);if(cache.size>MAX_CACHE){for(const [k,v] of cache){if(v.state!=='loading'){cache.delete(k);if(cache.size<=MAX_CACHE-80)break;}}}return rec;}
// Use higher native zoom tiles even when the user is viewing a wider map.
// Separate levels are NOT stretched PDF images: all levels use the exact same
// XYZ / Web Mercator projection as NavAid, so the alignment is preserved.
function tileGeometry(z,view){
 const sc=Math.pow(2,view.zoom-z),wc=merc(view.center.lat,view.center.lon,z),ts=256*sc;
 const x0=Math.floor((wc.x-view.w/(2*sc))/256),x1=Math.ceil((wc.x+view.w/(2*sc))/256);
 const y0=Math.floor((wc.y-view.h/(2*sc))/256),y1=Math.ceil((wc.y+view.h/(2*sc))/256);
 return {sc,wc,ts,x0,x1,y0,y1,count:Math.max(0,x1-x0+1)*Math.max(0,y1-y0+1)};
}
function chartLevelForView(source){
 const s=sources[source];if(!s)return 0;
 const native=Math.max(s.min,Math.min(s.max,Math.floor(zoom)));
 const quality=$('chartQuality').value;
 if(quality==='native')return native;
 // Even in 'ultra' mode, limit the request count (and bandwidth) per view.
 // The chart provider publishes native tiles only through level 13 (12 for helicopters).
 const budget=quality==='ultra'?500:190;
 const view={center,zoom,w:dispW,h:dispH};
 for(let level=Math.min(s.max,Math.floor(zoom)+3);level>native;level--){
   if(tileGeometry(level,view).count<=budget)return level;
 }
 return native;
}
function tileLayer(source,layerOpacity,level=null,view=null,target=ctx){
 if(!source||source==='none'||layerOpacity<=0)return 0;
 const s=sources[source];if(!s)return 0;
 const v=view||{center,zoom,w:dispW,h:dispH};
 const z=Math.max(s.min,Math.min(s.max,level===null?Math.floor(v.zoom):level));
 const geom=tileGeometry(z,v);let drawn=0;
 const isChart=source==='CVFR'||source==='NAV'||source==='LOW'||source==='HELI';
 const maxTile=Math.pow(2,z);
 target.save();target.globalAlpha=layerOpacity;target.imageSmoothingEnabled=true;target.imageSmoothingQuality='high';
 for(let y=geom.y0;y<=geom.y1;y++){
  if(y<0||y>=maxTile)continue;
  for(let x=geom.x0;x<=geom.x1;x++){
   if(x<0||x>=maxTile)continue;
   if(isChart){const p=unmerc((x+.5)*256,(y+.5)*256,z);if(p.lat<28.1||p.lat>34.5||p.lon<33.55||p.lon>36.8)continue;}
   const sx=(x*256-geom.wc.x)*geom.sc+v.w/2,sy=(y*256-geom.wc.y)*geom.sc+v.h/2;
   const key=`${source}:${z}:${x}:${y}`,tile=loadTile(key,source,z,x,y);
   if(tile.state==='ok'){
    // 0.4px overlap prevents hairline seams between downsampled raster tiles.
    try{target.drawImage(tile.img,sx,sy,geom.ts+.4,geom.ts+.4);drawn++;}catch(e){}
   }
  }
 }
 target.restore();return drawn;
}
function drawChartHQ(){
 if(chart==='none'||opacity<=0)return;
 // Composite the full chart first, then apply opacity exactly once.
 // Otherwise two resolution passes at opacity 80% would incorrectly turn into 96%.
 const native=Math.max(sources[chart].min,Math.min(sources[chart].max,Math.floor(zoom)));
 chartCtx.setTransform(dpr,0,0,dpr,0,0);chartCtx.clearRect(0,0,dispW,dispH);
 // Coarse chart underneath prevents blank cells while detailed tiles load.
 tileLayer(chart,1,native,null,chartCtx);
 const fine=chartLevelForView(chart);
 if(fine!==native)tileLayer(chart,1,fine,null,chartCtx);
 ctx.save();ctx.globalAlpha=opacity;ctx.drawImage(chartCanvas,0,0,dispW,dispH);ctx.restore();
 $('qualityInfo').textContent='מפת '+sources[chart].label+': רמת פירוט '+fine+' מתוך '+sources[chart].max+' · זום תצוגה '+zoom.toFixed(1)+'.';
}
function drawOfflineGrid(){ctx.fillStyle='#142a44';ctx.fillRect(0,0,dispW,dispH);
 const c=worldCenter(zoom),mid=unproject(dispW/2,dispH/2);const latDegrees=[.02,.05,.1,.2,.5,1,2];let diff=unproject(dispW/2,dispH/2+100).lat-mid.lat;let step=latDegrees.find(s=>s>Math.abs(diff)*1.1)||5;
 ctx.strokeStyle='rgba(195,220,246,.10)';ctx.lineWidth=1;ctx.font='11px system-ui';ctx.fillStyle='rgba(220,235,250,.48)';
 let a=unproject(0,0),b=unproject(dispW,dispH);
 for(let lat=Math.ceil(b.lat/step)*step;lat<a.lat;lat+=step){let y=project(lat,mid.lon).y;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(dispW,y);ctx.stroke();ctx.fillText(lat.toFixed(2)+'°N',8,y-3);}
 for(let lon=Math.ceil(a.lon/step)*step;lon<b.lon;lon+=step){let x=project(mid.lat,lon).x;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,dispH);ctx.stroke();ctx.fillText(lon.toFixed(2)+'°E',x+3,16);}
}
// Cache the completed GPS trail in padded, transparent canvases. Repainting a
// 50,000-point route at every timeline tick is quadratic over a full replay.
// Panning/following uses a cheap image offset until the camera leaves the pad.
// Backward seeks rebuild once; forward playback only paints *new* GPS legs.
const ROUTE_PAD=256;
let routeWorld=[],gpsGapLinks=[],routeCache=null,routeLayerPool=null,routeCacheRebuilds=0,routeTrailPaintedSegments=0;
function resetRouteCache(){routeCache=null;}
function makeRouteLayer(width,height){
 const layer=document.createElement('canvas');
 // 1x cached raster keeps memory bounded on high-DPI phones. The aircraft icon
 // and waypoint labels remain sharp because they draw on the main canvas.
 layer.width=Math.ceil(width);layer.height=Math.ceil(height);
 const pen=layer.getContext('2d');pen.translate(ROUTE_PAD,ROUTE_PAD);
 pen.lineJoin='round';pen.lineCap='round';
 return {layer,pen};
}
function trackProjectionForView(origin){
 const scale=2**zoom;
 return routeWorld.map(p=>({x:dispW/2+(p.x-origin.x)*scale,y:dispH/2+(p.y-origin.y)*scale}));
}
function segmentVisible(a,b,cache){
 const padding=ROUTE_PAD+9;
 return !(Math.max(a.x,b.x)<-padding||Math.min(a.x,b.x)>dispW+padding||
   Math.max(a.y,b.y)<-padding||Math.min(a.y,b.y)>dispH+padding);
}
function drawTrailInterval(cache,startIndex,endIndex){
 if(endIndex<=startIndex)return;
 const pen=cache.flown.pen,pts=cache.points;
 pen.beginPath();let segments=0;
 const bands=new Map();
 for(let i=Math.max(1,startIndex+1);i<=endIndex;i++){
  const a=TRACK[i-1],b=TRACK[i];
  if(b.segmentStart||replayAxis.isCut(a.t,b.t))continue;
  const pa=pts[i-1],pb=pts[i];
  if(!segmentVisible(pa,pb,cache))continue;
  pen.moveTo(pa.x,pa.y);pen.lineTo(pb.x,pb.y);
  const altitude=Number.isFinite(a.alt)&&Number.isFinite(b.alt)?(a.alt+b.alt)/2:null;
  const bucket=altitude===null?'unknown':Math.round(clamp((altitude-ALT_MIN)/ALT_RANGE,0,1)*48);
  let item=bands.get(bucket);
  if(!item){
   item={path:new Path2D(),color:bucket==='unknown'?altColor(null):altColor(ALT_MIN+bucket/48*ALT_RANGE)};
   bands.set(bucket,item);
  }
  item.path.moveTo(pa.x,pa.y);item.path.lineTo(pb.x,pb.y);
  segments++;
 }
 // Always paint the outline BEHIND the colored trail, including pixels
 // from previous incremental draw calls. When a new batch paints its dark
 // outline in source-over, it covers the color at the old/new batch boundary
 // and leaves a visible transverse stripe until zoom invalidates the cache.
 // destination-over preserves all already-painted colored pixels and keeps
 // the rendered line seamless even when the slider skips dozens of samples.
 pen.lineWidth=4.2;
 for(const item of bands.values()){pen.strokeStyle=item.color;pen.stroke(item.path);}
 pen.globalCompositeOperation='destination-over';
 pen.strokeStyle='rgba(2,18,28,.72)';pen.lineWidth=6.6;pen.stroke();
 pen.globalCompositeOperation='source-over';
 routeTrailPaintedSegments+=segments;
 cache.drawnIndex=endIndex;
}
function ensureRouteCache(){
 const centerWorld=merc(center.lat,center.lon,0),scale=2**zoom;
 const offset=routeCache?{x:(routeCache.origin.x-centerWorld.x)*scale,y:(routeCache.origin.y-centerWorld.y)*scale}:null;
 const stale=!routeCache||routeCache.track!==TRACK||routeCache.width!==dispW||
  routeCache.height!==dispH||routeCache.zoom!==zoom||!offset||
  Math.abs(offset.x)>ROUTE_PAD*.7||Math.abs(offset.y)>ROUTE_PAD*.7;
 if(stale){
  const cw=dispW+2*ROUTE_PAD,ch=dispH+2*ROUTE_PAD;
  // Reuse large backing canvases when only the camera center/zoom changes.
  // Allocating two multi-megabyte bitmaps on each seek creates GC pauses.
  let whole,flown;
  if(routeLayerPool && routeLayerPool.width===cw && routeLayerPool.height===ch){
   ({whole,flown}=routeLayerPool);
   whole.pen.clearRect(-ROUTE_PAD,-ROUTE_PAD,cw,ch);
   flown.pen.clearRect(-ROUTE_PAD,-ROUTE_PAD,cw,ch);
  }else{
   whole=makeRouteLayer(cw,ch);flown=makeRouteLayer(cw,ch);
   routeLayerPool={width:cw,height:ch,whole,flown};
  }
  const projected=trackProjectionForView(centerWorld);
  const cache={track:TRACK,width:dispW,height:dispH,zoom,origin:centerWorld,
   whole,flown,points:projected,drawnIndex:0};
  const pen=whole.pen;
  pen.beginPath();let started=false;
  for(let i=0;i<projected.length;i++){
   const p=projected[i],a=TRACK[i];
   if(!started||a.segmentStart||(i>0&&replayAxis.isCut(TRACK[i-1].t,a.t)))
    {pen.moveTo(p.x,p.y);started=true;}
   else pen.lineTo(p.x,p.y);
  }
  pen.strokeStyle='rgba(255,183,107,.34)';pen.lineWidth=3;pen.stroke();
  routeCache=cache;routeCacheRebuilds++;
 }
 return routeCache;
}
function drawGpsGapLinks(){
 if(!$('showGpsGaps').checked||!gpsGapLinks.length)return;
 ctx.save();ctx.lineWidth=2.2;ctx.strokeStyle='rgba(255,199,117,.95)';
 ctx.setLineDash([7,8]);ctx.beginPath();
 for(const gap of gpsGapLinks){
  const a=project(gap.before.lat,gap.before.lon),b=project(gap.after.lat,gap.after.lon);
  if(Math.max(a.x,b.x)<-30||Math.min(a.x,b.x)>dispW+30||
     Math.max(a.y,b.y)<-30||Math.min(a.y,b.y)>dispH+30)continue;
  ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
 }
 ctx.stroke();ctx.restore();
}
function drawRoute(pos){
 if(TRACK.length<2)return;
 const cache=ensureRouteCache();
 const upto=findSegment(at);
 if(upto<cache.drawnIndex){cache.flown.pen.clearRect(-ROUTE_PAD,-ROUTE_PAD,
  dispW+2*ROUTE_PAD,dispH+2*ROUTE_PAD);cache.drawnIndex=0;}
 if(upto>cache.drawnIndex)drawTrailInterval(cache,cache.drawnIndex,upto);
 const currentWorld=merc(center.lat,center.lon,0),scale=2**zoom;
 const left=-ROUTE_PAD+(cache.origin.x-currentWorld.x)*scale;
 const top=-ROUTE_PAD+(cache.origin.y-currentWorld.y)*scale;
 if($('showWholeTrack').checked)ctx.drawImage(cache.whole.layer,left,top);
 ctx.drawImage(cache.flown.layer,left,top);
 drawGpsGapLinks();
 // The fractional section from the last GPS sample to the aircraft is small
 // and drawn live, while the full flown prefix comes from the cached layer.
 if(upto<TRACK.length-1 && at>TRACK[upto].t && !TRACK[upto+1].segmentStart &&
    !replayAxis.isCut(TRACK[upto].t,TRACK[upto+1].t)){
  const p=project(pos.lat,pos.lon);
  // Cached coordinate space includes a translated canvas origin. Overlay on
  // the *main* canvas at actual viewport coordinates.
  const prior=project(TRACK[upto].lat,TRACK[upto].lon);
  ctx.beginPath();ctx.moveTo(prior.x,prior.y);ctx.lineTo(p.x,p.y);
  ctx.strokeStyle='rgba(2,18,28,.72)';ctx.lineWidth=6.6;ctx.stroke();
  ctx.strokeStyle=altColor(Number.isFinite(pos.alt)?pos.alt:null);ctx.lineWidth=4.2;ctx.stroke();
 }
 const start=project(TRACK[0].lat,TRACK[0].lon),end=project(TRACK.at(-1).lat,TRACK.at(-1).lon);
 for(const [p,col] of [[start,'#65dcca'],[end,'#ffc67f']]){
  ctx.beginPath();ctx.arc(p.x,p.y,5.5,0,Math.PI*2);ctx.fillStyle=col;ctx.fill();
  ctx.lineWidth=1.5;ctx.strokeStyle='#071222';ctx.stroke();
 }
 const cur=project(pos.lat,pos.lon);
 ctx.save();ctx.translate(cur.x,cur.y);ctx.rotate((pos.hdg||0)*DEG);
 ctx.fillStyle='#fff';ctx.strokeStyle='#082135';ctx.lineWidth=2;
 ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(6,-1);ctx.lineTo(13,4);
 ctx.lineTo(13,9);ctx.lineTo(3,6);ctx.lineTo(3,12);ctx.lineTo(7,15);
 ctx.lineTo(-7,15);ctx.lineTo(-3,12);ctx.lineTo(-3,6);ctx.lineTo(-13,9);
 ctx.lineTo(-13,4);ctx.lineTo(-6,-1);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
}
// Non-sensitive counters used for automated performance regression tests.
window.replayPerformanceStats=()=>({routeCacheRebuilds,routeTrailPaintedSegments,routeDrawnIndex:routeCache?.drawnIndex??0});

function drawPoints(pos){
 let nearest=null,nd=Infinity;for(const p of POINTS){let dist=hav(pos.lat,pos.lon,p.lat,p.lng);if(dist<nd){nd=dist;nearest=p;}}
 $('near').textContent=nearest?`${nearest.code} · ${nearest.he} · ${(nd/1852).toFixed(1)} NM`:'—';
 if(!$('showPoints').checked)return;
 const showNames=$('showNames').checked, candidates=[];
 const routePoints=new Set((window.navRouteWaypointNames||window.navDemoWaypointNames||[]));
 for(const p of POINTS){
   const q=project(p.lat,p.lng);if(q.x<-30||q.x>dispW+30||q.y<-30||q.y>dispH+30)continue;
   const col=p.type==='חובה'?'#ffd27c':p.type==='דרישה'?'#79e5db':'#c7bbff';
   ctx.beginPath();ctx.arc(q.x,q.y,p.type==='ARP'?5:4,0,Math.PI*2);
   ctx.fillStyle=col;ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle='#103448';ctx.stroke();
   if(selected&&selected.code===p.code){ctx.beginPath();ctx.arc(q.x,q.y,12,0,Math.PI*2);ctx.strokeStyle='#ff7778';ctx.lineWidth=2;ctx.stroke();}
   if(showNames&&zoom>=9.2 && !(routePoints.has(p.code)&&$('showPlannedRoute').checked)) candidates.push({p,q});
 }
 if(!showNames||!candidates.length)return;
 // At medium zoom, distribute labels throughout the viewport. Do NOT limit
 // them to the closest waypoints to the aircraft (which clusters labels in
 // one edge of the screen and leaves other regions blank).
 const cellW=125,cellH=38;
 const cols=Math.max(1,Math.ceil(dispW/cellW)),rows=Math.max(1,Math.ceil(dispH/cellH));
 const cells=new Map();
 for(const item of candidates){
   const x=Math.max(0,Math.min(cols-1,Math.floor(item.q.x/cellW)));
   const y=Math.max(0,Math.min(rows-1,Math.floor(item.q.y/cellH)));
   const id=y*cols+x;
   if(!cells.has(id))cells.set(id,[]);
   const focus=(selected?.code===item.p.code? -100000:0)+(routePoints.has(item.p.code)?-3000:0);
   item.priority=focus+Math.hypot(item.q.x-(x+.5)*cellW,item.q.y-(y+.5)*cellH);
   cells.get(id).push(item);
 }
 for(const bucket of cells.values()) bucket.sort((x,y)=>x.priority-y.priority);
 const ids=[...cells.keys()].sort((x,y)=>x-y);
 const ordered=[];
 // Round-robin spatial cells ensures the whole viewport gets a fair share.
 let remaining=true;
 for(let pass=0;pass<4&&remaining;pass++){
   remaining=false;
   for(const id of ids){const item=cells.get(id)[pass];if(item){ordered.push(item);remaining=true;}}
 }
 const labelCap=Math.min(140,Math.max(12,Math.floor(dispW*dispH/(zoom<10.5?8300:zoom<12?5500:4000))));
 const occupied=[];let count=0;
 ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.font='12px system-ui';
 for(const {p,q} of ordered){
   if(count>=labelCap)break;
   const label=p.code+' · '+p.he,tw=ctx.measureText(label).width;
   const box={x:q.x-tw/2-6,y:q.y-27,w:tw+12,h:20};
   if(box.x<1||box.y<1||box.x+box.w>dispW-1||box.y+box.h>dispH-1)continue;
   if(occupied.some(r=>r.x<box.x+box.w+5&&r.x+r.w+5>box.x&&r.y<box.y+box.h+5&&r.y+r.h+5>box.y))continue;
   occupied.push(box);count++;
   ctx.fillStyle='rgba(9,29,49,.9)';ctx.fillRect(box.x,box.y,box.w,box.h);
   ctx.fillStyle='#fff';ctx.fillText(label,q.x,q.y-12);
 }

}
function draw(){
 if(canvasNeedsResize()){resize();return;}
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,dispW,dispH);drawOfflineGrid();tileLayer(base,1);drawChartHQ();
 const pos=currentState(at),published=updatePublishedComparison(pos);
 drawPublishedNetwork(published);
 lastPos=pos;drawPoints(pos);drawRoute(pos);
 if(typeof window.navDrawOverlay==='function')window.navDrawOverlay();
 drawPublishedMarker(pos,published);
 $('clock').textContent=hasRealTimes?formatTime(at):durFormat(at-t0);$('elapsed').textContent=durFormat(replayAxis.rawToAxis(at))+' / '+durFormat(replayAxis.total);$('timeline').value=Math.round(replayAxis.progressAtRaw(at)*1000);
 $('gs').textContent=hasRealTimes&&Number.isFinite(pos.gs)?Math.round(pos.gs):'—';$('alt').textContent=Number.isFinite(pos.alt)?Math.round(pos.alt*3.28084).toLocaleString('en-US'):'—';$('acc').textContent=Number.isFinite(pos.acc)?Math.round(pos.acc):'—';$('dist').textContent=(pos.dist/1852).toFixed(1);
 const st=$('mapStatus'),ls=$('loadStatus'),chartLoad=loadedCount[chart]||0,baseLoad=loadedCount[base]||0,chartErr=failedCount[chart]||0,baseErr=failedCount[base]||0;
 const primary=base==='none'?'רקע: ללא (רשת קואורדינטות)':baseLoad?'רקע: '+sources[base].label+' ✓':baseErr>=3?'רקע: חיבור נכשל':'רקע: טוען';
 const secondary=chart==='none'?'CVFR: כבוי':chartLoad?'תרשים: '+sources[chart].label+' ✓':chartErr>=3?'תרשים: לא נטען':'תרשים: טוען';
 st.textContent=primary+' · '+secondary;
 if(baseLoad||chartLoad){ls.className='notice good';ls.textContent='מנגנון המפה פעיל. הנתונים הגאוגרפיים והמסלול משתמשים באותה הקרנה (Web Mercator).';}
 else if(baseErr>=3&&chartErr>=3){ls.className='notice error';ls.textContent='ספקי האריחים לא נגישים כעת. הנתיב ונקודות הדיווח נשארים במיקומם המדויק על רשת הקואורדינטות; אפשר לבחור רקע אחר בתפריט.';}
 else{ls.className='notice';ls.textContent='טוען אריחים מהספקים. אין צורך בספריית מפות חיצונית או CDN להפעלת הנגן.';}
}
// Opt-in comparison with published CVFR vector centerlines. The reference is
// imported as a local-only JSON; existing track/nav calculations are untouched.
const CVFR_REF_KEY='flightDebrief.cvfrRoutes.v1';
let publishedStatsCache=null;
function publishedStatus(message){$('publishedCvfrStatus').textContent=message;}
function publishedReady(){
 const ready=FlightCVFRNetwork.routes.length>0;
 $('showPublishedCvfr').disabled=!ready;
 $('comparePublishedCvfr').disabled=!ready;
 $('deviationMethod').disabled=!ready;
 return ready;
}
function resetPublished(){
 $('showPublishedCvfr').checked=false;
 $('comparePublishedCvfr').checked=false;
 $('deviationMethod').value='planned';
 publishedStatsCache=null;
 window.navRecalculateDeviationMetrics?.();
 window.workspaceNotifyChange?.();
 publishedStatus(publishedReady()?
  FlightCVFRNetwork.routes.length+' קטעי CVFR מוכנים · התחקור הרגיל פעיל.':
  'שכבת הנתיבים אינה טעונה. טען את קובץ CVFR המומר.');
 queueDraw();
}
function updatePublishedComparison(pos){
 if(!$('comparePublishedCvfr').checked)return null;
 if(!publishedReady()){publishedStatus('יש לטעון שכבת CVFR לפני השוואה.');return null;}
 const context=window.navPublishedContextAtTime?.(at);
 if(!context){publishedStatus('אין לג NavAid מזוהה עם מיקום GPS תקין ברגע זה.');return null;}
 const pairs=FlightCVFRNetwork.matchedLegs(context.legs);
 const missing=pairs.filter(p=>!p.route);
 if(missing.length){
  publishedStatus('אין תוואי CVFR תואם לכל הלג '+context.label+
   ' · חסר: '+missing.map(p=>p.a+'–'+p.b).join(', ')+
   '. ההשוואה לא מתבצעת כדי לא לבחור נתיב סמוך בטעות.');
  return null;
 }
 const routes=pairs.map(p=>p.route);
 const distance=FlightCVFRNetwork.nearestOnRoutes(pos,routes);
 if(!distance){publishedStatus('אין נתוני גאומטריה להשוואת הלג.');return null;}
 const key=[flightTitle,t0,t1,TRACK.length,context.fromTime,context.toTime,
  ...routes.map(r=>r.id)].join('|');
 if(!publishedStatsCache||publishedStatsCache.key!==key){
  publishedStatsCache={key,stats:FlightCVFRNetwork.summarize(TRACK,routes,context.fromTime,context.toTime)};
 }
 const stats=publishedStatsCache.stats;
 const fmtNm=v=>v.toFixed(2)+' NM ('+(v*1.852).toFixed(2)+' ק״מ)';
 publishedStatus(context.label+' · מרחק נוכחי מתוואי CVFR: '+fmtNm(distance.nm)+
  (stats?' · ממוצע: '+fmtNm(stats.meanNm)+' · מרבי: '+fmtNm(stats.maxNm)+
   ' · אחוזון 95: '+fmtNm(stats.p95Nm)+' ('+stats.sampleCount+' דגימות)':'')+
  (context.approximate?' · הלג זוהה לפי מיקום בלבד':'')+
  ' · נתון תחקור בלבד, לא קביעה על חריגה.');
 return {routes,nearest:distance};
}
function drawPublishedNetwork(comparison){
 if(!$('showPublishedCvfr').checked||!FlightCVFRNetwork.routes.length)return;
 const routes=FlightCVFRNetwork.routes;
 ctx.save();
 ctx.lineJoin='round';ctx.lineCap='round';
 for(const r of routes){
  const a=project(r.bounds.north,r.bounds.west),b=project(r.bounds.south,r.bounds.east);
  if(Math.max(a.x,b.x)<-18||Math.min(a.x,b.x)>dispW+18||
     Math.max(a.y,b.y)<-18||Math.min(a.y,b.y)>dispH+18)continue;
  const selected=Boolean(comparison?.routes?.includes(r));
  ctx.globalAlpha=selected?.95:.49;
  ctx.lineWidth=selected?3.8:1.6;
  ctx.strokeStyle=selected?'#ffe59c':r.military?'#bca5fa':'#5ee9db';
  ctx.setLineDash(r.byRequest?[5,5]:[]);
  ctx.beginPath();
  for(const part of r.paths)part.forEach((p,i)=>{
   const pt=project(p.lat,p.lon);
   if(i===0)ctx.moveTo(pt.x,pt.y);else ctx.lineTo(pt.x,pt.y);
  });
  ctx.stroke();
 }
 ctx.restore();
}
function drawPublishedMarker(pos,comparison){
 if(!comparison?.nearest?.near)return;
 const a=project(pos.lat,pos.lon),b=project(comparison.nearest.near.lat,comparison.nearest.near.lon);
 ctx.save();
 ctx.lineWidth=1.5;ctx.strokeStyle='#ffdb86';ctx.setLineDash([4,4]);
 ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
 ctx.setLineDash([]);ctx.beginPath();ctx.arc(b.x,b.y,4,0,Math.PI*2);
 ctx.fillStyle='#ffdb86';ctx.fill();ctx.restore();
}
$('publishedCvfrLoad').onclick=()=>$('publishedCvfrFile').click();
function installPublishedReference(content,data){
 if(content.length>1024*1024)throw Error('קובץ שכבת CVFR גדול מדי (מקסימום 1MB).');
 FlightCVFRNetwork.install(data||JSON.parse(content));
 publishedStatsCache=null;publishedReady();
 let stored=true;
 try{localStorage.setItem(CVFR_REF_KEY,content);}catch{stored=false;}
 $('showPublishedCvfr').checked=true;
 $('comparePublishedCvfr').checked=false;
 window.navRecalculateDeviationMetrics?.();
 window.workspaceNotifyChange?.();
 publishedStatus('נטענו '+FlightCVFRNetwork.routes.length+' קטעי CVFR. השכבה מוצגת בנפרד ממפת הרקע.'+
  (stored?'':' שמירה מקומית לא זמינה; יהיה צורך לטעון שוב אחרי רענון.'));
 queueDraw();
}
$('publishedCvfrFile').addEventListener('change',async e=>{
 const file=e.target.files?.[0];if(!file)return;
 try{
  if(file.size>1024*1024)throw Error('קובץ שכבת CVFR גדול מדי (מקסימום 1MB).');
  installPublishedReference(await file.text());
 }catch(err){publishedStatus('שגיאה בטעינת שכבת CVFR: '+(err?.message||String(err)));}
 finally{e.target.value='';}
});
$('showPublishedCvfr').addEventListener('change',()=>{
 if(!$('showPublishedCvfr').checked)$('comparePublishedCvfr').checked=false;
 if(!$('comparePublishedCvfr').checked)publishedStatus($('showPublishedCvfr').checked?
  'נתיבי CVFR מוצגים · להערכת סטייה יש להפעיל השוואה ללג NavAid.':
  'התחקור הרגיל פעיל. שכבת CVFR הניסיונית מוסתרת.');
 publishedStatsCache=null;queueDraw();
 window.workspaceNotifyChange?.();
});
$('comparePublishedCvfr').addEventListener('change',()=>{
 if($('comparePublishedCvfr').checked)$('showPublishedCvfr').checked=true;
 else publishedStatus('נתיבי CVFR מוצגים ללא השוואת סטייה.');
 publishedStatsCache=null;queueDraw();
 window.workspaceNotifyChange?.();
});
$('deviationMethod').addEventListener('change',()=>{
 if($('deviationMethod').value==='published'&&!publishedReady())
  $('deviationMethod').value='planned';
 publishedStatsCache=null;
 window.navRecalculateDeviationMetrics?.();
 window.workspaceNotifyChange?.();
 queueDraw();
});
window.replayDeviationMethod=()=>$('deviationMethod').value;
$('publishedCvfrReset').addEventListener('click',resetPublished);
// Reference data is local and not included in exported personal flight bundles.
try{
 const saved=localStorage.getItem(CVFR_REF_KEY);
 if(saved&&saved.length<1024*1024){
  FlightCVFRNetwork.install(JSON.parse(saved));
  publishedReady();
  publishedStatus(FlightCVFRNetwork.routes.length+' קטעי CVFR מוכנים · הניסוי כבוי כברירת מחדל.');
 }
}catch{
 publishedStatus('לא ניתן לטעון את שכבת CVFR המקומית. ניתן לייבא מחדש.');
}

function fitTrack(){let south=90,north=-90,west=180,east=-180;for(const p of TRACK){south=Math.min(south,p.lat);north=Math.max(north,p.lat);west=Math.min(west,p.lon);east=Math.max(east,p.lon);}fitBounds(south,west,north,east);}
function fitBounds(south,west,north,east){
 const viewport=mapCanvasSize();
 if(canvasNeedsResize())resize();
 const nw=merc(north,west,0),se=merc(south,east,0);
 const fit=FlightMapFit.fitProjectedBounds(
  {left:nw.x,top:nw.y,right:se.x,bottom:se.y},
  {width:viewport.width,height:viewport.height,
   mobile:window.matchMedia('(max-width: 720px)').matches});
 zoom=fit.zoom;
 center=unmerc(fit.centerX,fit.centerY,0);
 resetRouteCache();queueDraw();
}
function zoomAt(newZoom,screenX,screenY){const before=unproject(screenX,screenY);zoom=Math.max(5,Math.min(18.5,newZoom));const after=unproject(screenX,screenY);const c=merc(center.lat,center.lon,zoom);const a=merc(before.lat,before.lon,zoom),b=merc(after.lat,after.lon,zoom);center=unmerc(c.x+(a.x-b.x),c.y+(a.y-b.y),zoom);queueDraw();}
let profileBackground=null;
// Canvas CSS height can change on mobile Safari without a window resize event.
// Keep the backing bitmap exactly matched to its displayed CSS rectangle.
function mapCanvasSize(){
 const rect=canvas.getBoundingClientRect();
 const ratio=Math.min(window.devicePixelRatio||1,2);
 const width=Math.max(1,rect.width),height=Math.max(1,rect.height);
 return {width,height,ratio,pixelWidth:Math.max(1,Math.round(width*ratio)),
  pixelHeight:Math.max(1,Math.round(height*ratio))};
}
function canvasNeedsResize(){
 const r=mapCanvasSize();
 return canvas.width!==r.pixelWidth||canvas.height!==r.pixelHeight||
  Math.abs(dispW-r.width)>.4||Math.abs(dispH-r.height)>.4||dpr!==r.ratio;
}
function resize(){
 const r=mapCanvasSize();
 dpr=r.ratio;dispW=r.width;dispH=r.height;
 canvas.width=r.pixelWidth;canvas.height=r.pixelHeight;
 chartCanvas.width=canvas.width;chartCanvas.height=canvas.height;
 profile.width=Math.max(1,Math.round(profile.clientWidth*dpr));
 profile.height=Math.max(1,Math.round(profile.clientHeight*dpr));
 resetRouteCache();profileBackground=null;queueDraw();drawProfile();
}
let mapResizeQueued=false;
function checkMapSize(){
 if(!canvasNeedsResize()||mapResizeQueued)return;
 mapResizeQueued=true;
 requestAnimationFrame(()=>{mapResizeQueued=false;if(canvasNeedsResize())resize();});
}
function makeProfileBackground(){
 const w=profile.clientWidth,h=profile.clientHeight;
 const layer=document.createElement('canvas');
 layer.width=profile.width;layer.height=profile.height;
 const pen=layer.getContext('2d');pen.setTransform(dpr,0,0,dpr,0,0);
 if(!hasAltitudes){
  pen.fillStyle='#aebed1';pen.font='12px system-ui';pen.textAlign='center';
  pen.fillText('אין נתוני גובה בקובץ',w/2,h/2);
  return layer;
 }
 const max=ALT_MAX+Math.max(10,ALT_RANGE*.04),min=Math.min(0,ALT_MIN)-Math.max(5,ALT_RANGE*.02);
 const range=Math.max(1,max-min),pad=8;
 const X=t=>pad+replayAxis.progressAtRaw(t)*(w-2*pad),Y=a=>h-pad-(a-min)/range*(h-2*pad);
 pen.lineWidth=1;pen.strokeStyle='#365171';
 for(let i=1;i<=3;i++){let y=pad+(h-2*pad)*i/4;pen.beginPath();pen.moveTo(pad,y);pen.lineTo(w-pad,y);pen.stroke();}
 let active=false;pen.beginPath();
 for(let i=0;i<TRACK.length;i++){
  const p=TRACK[i];if(!Number.isFinite(p.alt)){active=false;continue;}
  if(!active||p.segmentStart||(i>0&&replayAxis.isCut(TRACK[i-1].t,p.t)))
   {pen.moveTo(X(p.t),Y(p.alt));active=true;}
  else pen.lineTo(X(p.t),Y(p.alt));
 }
 pen.lineWidth=2;pen.strokeStyle='#60e4cf';pen.stroke();
 for(const cut of replayAxis.cuts){
  const x=X(cut.start);pen.strokeStyle='#ffca78';pen.lineWidth=2;pen.setLineDash([3,3]);
  pen.beginPath();pen.moveTo(x,pad);pen.lineTo(x,h-pad);pen.stroke();pen.setLineDash([]);
 }
 return layer;
}
function drawProfile(){
 const w=profile.clientWidth,h=profile.clientHeight;
 if(!profileBackground)profileBackground=makeProfileBackground();
 pctx.setTransform(dpr,0,0,dpr,0,0);pctx.clearRect(0,0,w,h);
 pctx.drawImage(profileBackground,0,0,w,h);
 if(!hasAltitudes)return;
 const pad=8,max=ALT_MAX+Math.max(10,ALT_RANGE*.04),
       min=Math.min(0,ALT_MIN)-Math.max(5,ALT_RANGE*.02),range=Math.max(1,max-min);
 const X=t=>pad+replayAxis.progressAtRaw(t)*(w-2*pad),Y=a=>h-pad-(a-min)/range*(h-2*pad);
 const a=currentState(at);
 if(Number.isFinite(a.alt)){
  pctx.fillStyle='#ffc277';pctx.beginPath();pctx.arc(X(at),Y(a.alt),4,0,Math.PI*2);pctx.fill();
 }
 pctx.strokeStyle='#ffc27799';pctx.beginPath();pctx.moveTo(X(at),pad);pctx.lineTo(X(at),h-pad);pctx.stroke();
}

function togglePlay(){playing=!playing;$('play').textContent=playing?'⏸ השהה':'▶ נגן';}
function setTime(t){at=Math.max(t0,Math.min(t1,t));if(follow){let p=currentState(at);center={lat:p.lat,lon:p.lon};}if(typeof window.navOnReplayTimeChange==='function')window.navOnReplayTimeChange(at);queueDraw();drawProfile();}
function loop(ts){if(!lastFrame)lastFrame=ts;const delta=Math.min(120,ts-lastFrame);lastFrame=ts;if(playing){setTime(replayAxis.axisToRaw(replayAxis.rawToAxis(at)+delta*speed));if(at>=t1){playing=false;$('play').textContent='▶ נגן';}}requestAnimationFrame(loop);}
const sel=$('basemap'),chartSel=$('chart');sel.addEventListener('change',()=>{base=sel.value;baselineFallback=false;queueDraw();window.workspaceNotifyChange?.();});chartSel.addEventListener('change',()=>{chartAutoOff=false;chart=chartSel.value;queueDraw();window.workspaceNotifyChange?.();});$('chartOpacity').addEventListener('input',e=>{opacity=Number(e.target.value)/100;$('opacityValue').textContent=e.target.value+'%';queueDraw();window.workspaceNotifyChange?.();});
$('chartQuality').addEventListener('change',()=>{queueDraw();window.workspaceNotifyChange?.();});
function setMenu(name,open){
 const panel=$(name+'Panel'),btn=$(name+'Toggle');
 panel.hidden=!open;btn.setAttribute('aria-expanded',String(open));
}
function closeMenus(){setMenu('layers',false);setMenu('settings',false);}
for(const name of ['layers','settings']){
 $(name+'Toggle').addEventListener('click',()=>{
   const open=$(name+'Panel').hidden;closeMenus();setMenu(name,open);
 });
}
document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('.menuShell'))closeMenus();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus();});
for(const id of ['showPoints','showNames','showWholeTrack','showGpsGaps'])$(id).addEventListener('change',()=>{queueDraw();window.workspaceNotifyChange?.();});
$('play').onclick=togglePlay;$('restart').onclick=()=>{playing=false;$('play').textContent='▶ נגן';setTime(t0);};$('speed').onchange=e=>{speed=Number(e.target.value);window.workspaceNotifyChange?.();};$('timeline').oninput=e=>setTime(replayAxis.rawAtProgress(Number(e.target.value)/1000));
$('follow').onchange=e=>{follow=e.target.checked;window.workspaceNotifyChange?.();};$('fitTrack').onclick=()=>{follow=false;$('follow').checked=false;fitTrack();window.workspaceNotifyChange?.();};$('zoomIn').onclick=()=>{zoomAt(zoom+.8,dispW/2,dispH/2);window.workspaceNotifyChange?.();};$('zoomOut').onclick=()=>{zoomAt(zoom-.8,dispW/2,dispH/2);window.workspaceNotifyChange?.();};
const options=$('pointOptions');POINTS.forEach(p=>{let o=document.createElement('option');o.value=p.code;o.label=p.he;options.appendChild(o);});
function findPoint(){const s=$('search').value.trim().toLocaleLowerCase('he-IL');if(!s)return;const p=POINTS.find(p=>p.code.toLowerCase()===s||p.he===s)||POINTS.find(p=>p.he.includes(s)||p.code.toLowerCase().includes(s));if(!p){$('findStatus').textContent='לא נמצאה נקודה.';return;}selected=p;center={lat:p.lat,lon:p.lng};zoom=Math.max(zoom,11);showInfo(p);$('findStatus').textContent=`נמצאה ${p.code} · ${p.he}`;queueDraw();window.workspaceNotifyChange?.();}
$('find').onclick=findPoint;$('search').addEventListener('keydown',e=>{if(e.key==='Enter')findPoint();});
function showInfo(p){$('info').style.display='block';$('infoBody').innerHTML=`<b>${p.code}</b> — ${p.he}<div class="muted">${p.type} · ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</div>`;}
$('closeInfo').onclick=()=>{$('info').style.display='none';selected=null;queueDraw();};
canvas.addEventListener('wheel',e=>{e.preventDefault();const r=canvas.getBoundingClientRect();zoomAt(zoom+(e.deltaY<0?.6:-.6),e.clientX-r.left,e.clientY-r.top);window.workspaceNotifyChange?.();},{passive:false});
// Pointer Events handle drag (one finger or mouse) and anchored pinch zoom.
// Keep a stable GPS coordinate beneath the two-finger midpoint as it moves.
function canvasPointer(e){
 const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};
}
function beginPinch(){
 if(mapPointers.size<2)return;
 const [a,b]=[...mapPointers.values()];
 const midpoint={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
 pinch={zoom,anchor:unproject(midpoint.x,midpoint.y),
  distance:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y))};
 dragging=false;moved=true;tapSuppressed=true;
}
function stopFollowing(){follow=false;$('follow').checked=false;}
canvas.addEventListener('pointerdown',e=>{
 if(e.pointerType==='mouse'&&e.button!==0)return;
 mapPointers.set(e.pointerId,canvasPointer(e));
 canvas.setPointerCapture?.(e.pointerId);
 if(mapPointers.size===1){
  dragging=true;moved=false;tapSuppressed=false;pinch=null;
  dragPos={x:e.clientX,y:e.clientY};startCenter=merc(center.lat,center.lon,zoom);
 }else beginPinch();
 canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove',e=>{
 if(!mapPointers.has(e.pointerId))return;
 mapPointers.set(e.pointerId,canvasPointer(e));
 if(mapPointers.size>=2){
  if(!pinch)beginPinch();
  const [a,b]=[...mapPointers.values()];
  const midpoint={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  const distance=Math.max(1,Math.hypot(b.x-a.x,b.y-a.y));
  zoom=clamp(pinch.zoom+Math.log2(distance/pinch.distance),5,18.5);
  const location=merc(pinch.anchor.lat,pinch.anchor.lon,zoom);
  center=unmerc(location.x-(midpoint.x-dispW/2),
    location.y-(midpoint.y-dispH/2),zoom);
  stopFollowing();queueDraw();return;
 }
 if(!dragging)return;
 const dx=e.clientX-dragPos.x,dy=e.clientY-dragPos.y;
 if(Math.abs(dx)+Math.abs(dy)>4)moved=true;
 if(moved){
  center=unmerc(startCenter.x-dx,startCenter.y-dy,zoom);
  stopFollowing();queueDraw();
 }
});
function endMapPointer(e,cancelled=false){
 if(!mapPointers.has(e.pointerId))return;
 mapPointers.delete(e.pointerId);
 try{if(canvas.hasPointerCapture?.(e.pointerId))canvas.releasePointerCapture(e.pointerId);}catch{}
 if(mapPointers.size){
  // Continue panning seamlessly with the remaining finger after a pinch.
  if(mapPointers.size===1){
   pinch=null;dragging=true;moved=true;tapSuppressed=true;
   const p=[...mapPointers.values()][0],rect=canvas.getBoundingClientRect();
   dragPos={x:p.x+rect.left,y:p.y+rect.top};
   startCenter=merc(center.lat,center.lon,zoom);
  }else beginPinch();
  return;
 }
 const tapped=!cancelled&&!moved&&!tapSuppressed;
 dragging=false;pinch=null;canvas.classList.remove('dragging');
 window.workspaceNotifyChange?.();
 if(tapped){
  const q=canvasPointer(e);let near=null,dist=16;
  for(const p of POINTS){
   const pt=project(p.lat,p.lng),d=Math.hypot(q.x-pt.x,q.y-pt.y);
   if(d<dist){dist=d;near=p;}
  }
  if(near){selected=near;showInfo(near);queueDraw();}
 }
}
canvas.addEventListener('pointerup',e=>endMapPointer(e));
canvas.addEventListener('pointercancel',e=>endMapPointer(e,true));
profile.addEventListener('click',e=>{let r=profile.getBoundingClientRect(),f=Math.max(0,Math.min(1,(e.clientX-r.left-8)/(r.width-16)));setTime(replayAxis.rawAtProgress(f));});
window.addEventListener('resize',checkMapSize);
if(typeof ResizeObserver!=='undefined'){
 const observer=new ResizeObserver(checkMapSize);
 observer.observe(canvas);
}
window.visualViewport?.addEventListener('resize',checkMapSize);
window.addEventListener('orientationchange',checkMapSize);
// On narrow screens, the debrief/search sidebar is an optional overlay.
// Keep the interactive map and replay timeline visible when the panel closes.
// On phones the full debrief, search and imports live in an optional
// slide-out drawer. The map and replay leg/timeline remain unobstructed when
// the drawer is closed. The repaired map canvas sizing is independent of it.
function setMobileTools(open){
 const mobile=window.matchMedia('(max-width: 720px)').matches;
 const active=Boolean(mobile&&open);
 const wasOpen=document.body.classList.contains('mobile-sidebar-open');
 document.body.classList.toggle('mobile-sidebar-open',active);
 $('sidebar').inert=mobile&&!active;
 $('mobileToolsToggle').setAttribute('aria-expanded',String(active));
 $('mobileToolsBackdrop').hidden=!active;
 if(active&&!wasOpen)$('mobileToolsClose').focus();
 else if(!active&&wasOpen&&mobile)$('mobileToolsToggle').focus();
 checkMapSize();
}
$('mobileToolsToggle').addEventListener('click',()=>setMobileTools(true));
$('mobileToolsClose').addEventListener('click',()=>setMobileTools(false));
$('mobileToolsBackdrop').addEventListener('click',()=>setMobileTools(false));
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&document.body.classList.contains('mobile-sidebar-open'))
  setMobileTools(false);
});
window.addEventListener('resize',()=>{
 if(!window.matchMedia('(max-width: 720px)').matches)setMobileTools(false);
});
if(window.matchMedia('(max-width: 720px)').matches)$('sidebar').inert=true;
// When a raster provider is blocked, switch the basemap automatically, without touching the chart layer.
setInterval(()=>{if(base==='esriTopo'&&!baselineFallback&&(failedCount.esriTopo||0)>=5&&(loadedCount.esriTopo||0)===0){baselineFallback=true;base='carto';sel.value='carto';$('findStatus').textContent='מפת Esri לא נטענה, עברתי אוטומטית למפת Carto.';queueDraw();}},2300);
// Data importer — JSON recordings from NavAid and standard GPX track/route files.
const fileInput=$('flightFile'), openFileBtn=$('openFile');
function setImportError(message){const el=$('importError');el.textContent=message||'';el.hidden=!message;}
function renderReplayCuts(){
 const marks=$('timelineCuts');marks.replaceChildren();
 const count=replayAxis.cuts.length;
 $('gapSummary').textContent=count?`⫶ ${count===1?'הפסקה קוצרה':count+' הפסקות קוצרו'} · ${durFormat(replayAxis.skippedMs)} הוסרו מהניגון`:'';
 $('gapSummary').hidden=!count;
 $('timeline').title=count?'הסליידר מדלג על הפסקות של 15 דקות ומעלה. זמני הניווט נשארים מקוריים.':'ציר זמן של הקלטת GPS';
 for(const cut of replayAxis.cuts){
  const mark=document.createElement('span');mark.className='timelineCut';
  mark.style.left=`calc(8px + (100% - 16px) * ${cut.axisAt/replayAxis.visibleDuration})`;
  mark.setAttribute('aria-hidden','true');marks.appendChild(mark);
 }
}
function dateOfFlight(ms){return new Intl.DateTimeFormat('he-IL',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date(ms));}
function timeValue(v){
 if(v===null||v===undefined||v==='')return null;
 if(typeof v==='number'&&Number.isFinite(v))return v<1e11?v*1000:v;
 if(typeof v==='string'&&/^\d{10,13}$/.test(v.trim())){const n=Number(v);return v.trim().length===10?n*1000:n;}
 const ms=Date.parse(String(v));return Number.isFinite(ms)?ms:null;
}
function getFinite(v){if(v===null||v===undefined||v==='')return null;const x=Number(v);return Number.isFinite(x)?x:null;}
function normalizeRaw(raw, name, format){
 if(!Array.isArray(raw)||raw.length<2)throw new Error('לא נמצאו לפחות שתי נקודות מסלול בקובץ.');
 if(raw.length>50000)throw new Error('הקובץ מכיל יותר מ־50,000 נקודות. יש לפצל או לצמצם את ההקלטה.');
 let valid=[];
 for(const q of raw){
   const lat=getFinite(q.lat??q.latitude),lon=getFinite(q.lon??q.lng??q.longitude);
   if(lat===null||lon===null||Math.abs(lat)>90||Math.abs(lon)>180)continue;
   valid.push({lat,lon,alt:getFinite(q.alt??q.ele??q.elevation),acc:getFinite(q.acc??q.accuracy),t:timeValue(q.t??q.time??q.timestamp),// Only original GPX segment boundaries are durable. Prior workspace
    // versions wrote inferred gaps onto saved points; re-detect those using
    // the recorder's own cadence rather than trusting obsolete 10s markers.
    segmentStart:!!q.segmentStart&&(!q.gapReason||q.gapReason==='source'),
    sourceSpeedKts:getFinite(q.sourceSpeedKts),
    comment:typeof q.comment==='string'?q.comment.slice(0,300):''});
 }
 if(valid.length<2)throw new Error('לא נמצאו מספיק נקודות GPS תקינות (קו רוחב ואורך).');
 const timesValid=valid.every(p=>Number.isFinite(p.t))&&valid.every((p,i)=>i===0||p.t>=valid[i-1].t);
 const synthetic=!timesValid;
 if(synthetic)valid.forEach((p,i)=>p.t=946684800000+i*5000);
 // Preserve file order. Tie timestamps need a monotonically increasing time for smooth replay.
 for(let i=1;i<valid.length;i++)if(valid[i].t<=valid[i-1].t)valid[i].t=valid[i-1].t+1;
 // Keep the source samples when an unmistakable GPS teleport was excluded.
 // All map and debrief calculations consume only the filtered points.
 const originalPoints=valid,cleaned=FlightGpsClean.cleanGpsTrack(valid);
 valid=cleaned.points;
 valid[0].segmentStart=true;
 let total=0;
 for(let i=0;i<valid.length;i++){
  const p=valid[i],prev=valid[i-1];
  if(i===0||p.segmentStart){p.dist=total;p.gs=0;p.hdg=prev?.hdg||0;continue;}
  const d=hav(prev.lat,prev.lon,p.lat,p.lon),dt=(p.t-prev.t)/1000;
  total+=d;p.dist=total;p.gs=synthetic?0:(dt>.1?d/dt*1.943844:prev.gs||0);
  const dl=(p.lon-prev.lon)*DEG;
  const y=Math.sin(dl)*Math.cos(p.lat*DEG);
  const x=Math.cos(prev.lat*DEG)*Math.sin(p.lat*DEG)-Math.sin(prev.lat*DEG)*Math.cos(p.lat*DEG)*Math.cos(dl);
  p.hdg=(Math.atan2(y,x)/DEG+360)%360;
 }
 valid[0].hdg=valid[1].hdg;
 if(valid.length>1&&!valid[1].segmentStart)valid[0].gs=valid[1].gs;
 const stabilized=FlightHeading.stabilizedHeadings(valid);
 for(let i=0;i<valid.length;i++)valid[i].displayHdg=stabilized[i];
 const altitudeCount=valid.filter(p=>Number.isFinite(p.alt)).length;
 const accuracyCount=valid.filter(p=>Number.isFinite(p.acc)).length;
 return {points:valid,title:name||'טיסה ללא שם',format,synthetic,altitudeCount,accuracyCount,
  originalPoints:cleaned.removedCount?originalPoints:null};
}
function parseMyFlightbookFile(text,filename){
 const data=normalizeRaw(FlightMyFlightbookCSV.parse(text),filename.replace(/\.csv$/i,''),'MyFlightbook CSV');
 data.altitudeKind='PALT';data.sourceApp='MyFlightbook';
 return data;
}
function parseJSONFile(text, filename){
 let data;try{data=JSON.parse(text);}catch(e){throw new Error('מבנה JSON לא תקין.');}
 const candidates=Array.isArray(data)?data:[data];
 let record=candidates.find(x=>x&&Array.isArray(x.track))||null;
 let raw=record?.track||(Array.isArray(data)&&data.every(x=>x&&typeof x==='object'&&('lat'in x||'latitude'in x))?data:null);
 if(!raw&&data&&Array.isArray(data.points))raw=data.points;
 if(!raw)throw new Error('לא נמצאה רשימת נקודות track בקובץ JSON.');
 return normalizeRaw(raw,record?.name||data.name||filename.replace(/\.json$/i,''),'JSON');
}
function childNS(el,name){return Array.from(el.children||[]).find(c=>c.localName===name)||null;}
function parseGPXFile(text,filename){
 const xml=new DOMParser().parseFromString(text,'application/xml');
 if(xml.querySelector('parsererror')||xml.documentElement?.localName!=='gpx')throw new Error('קובץ GPX אינו XML תקין או שאינו GPX.');
 let raw=[];let title='';
 const tracks=Array.from(xml.getElementsByTagName('*')).filter(e=>e.localName==='trk');
 for(const trk of tracks){
   if(!title)title=childNS(trk,'name')?.textContent?.trim()||'';
   for(const seg of Array.from(trk.children).filter(e=>e.localName==='trkseg')){
     const arr=Array.from(seg.children).filter(e=>e.localName==='trkpt');
     arr.forEach((p,i)=>raw.push({lat:p.getAttribute('lat'),lon:p.getAttribute('lon'),alt:childNS(p,'ele')?.textContent??null,t:childNS(p,'time')?.textContent??null,segmentStart:i===0}));
   }
 }
 // GPX may contain only <rte><rtept>...</rtept></rte>.
 if(!raw.length){
  const routes=Array.from(xml.getElementsByTagName('*')).filter(e=>e.localName==='rte');
  for(const route of routes){
   if(!title)title=childNS(route,'name')?.textContent?.trim()||'';
   Array.from(route.children).filter(e=>e.localName==='rtept').forEach((p,i)=>raw.push({lat:p.getAttribute('lat'),lon:p.getAttribute('lon'),alt:childNS(p,'ele')?.textContent??null,t:childNS(p,'time')?.textContent??null,segmentStart:i===0}));
  }
 }
 return normalizeRaw(raw,title||filename.replace(/\.gpx$/i,''),'GPX');
}
function applyFlight(data,displayName){
 publishedStatsCache=null;
 activeFlightSource=data;
 window.replayAltitudeLabel=data.altitudeKind==='PALT'?'PALT (MyFlightbook)':'גובה GPS';
 const first=data.points[0],last=data.points.at(-1);
 TRACK=data.points;t0=first.t;t1=last.t;duration=Math.max(1,t1-t0);replayAxis=FlightTimeAxis.createTimeAxis(TRACK);renderReplayCuts();
 routeWorld=TRACK.map(p=>merc(p.lat,p.lon,0));
 gpsGapLinks=TRACK.flatMap((p,i)=>i>0&&p.segmentStart?[{before:TRACK[i-1],after:p}]:[]);
 resetRouteCache();profileBackground=null;
 let alts=TRACK.filter(p=>Number.isFinite(p.alt)).map(p=>p.alt);
 hasAltitudes=alts.length>0;hasAccuracies=data.accuracyCount>0;hasRealTimes=!data.synthetic;
 ALT_MIN=hasAltitudes?alts.reduce((a,b)=>Math.min(a,b),Infinity):0;ALT_MAX=hasAltitudes?alts.reduce((a,b)=>Math.max(a,b),-Infinity):1;ALT_RANGE=Math.max(1,ALT_MAX-ALT_MIN);
 flightTitle=data.title;at=t0;playing=false;lastFrame=0;
 const intersectsIsrael=TRACK.some(p=>p.lat>=28.3&&p.lat<=34.3&&p.lon>=33.75&&p.lon<=36.56);
 if(!intersectsIsrael&&chart!=='none') {chart='none';chartAutoOff=true;chartSel.value='none';}
 else if(intersectsIsrael&&chartAutoOff){chart='CVFR';chartAutoOff=false;chartSel.value='CVFR';}

 $('play').textContent='▶ נגן';$('timeline').value='0';
 $('pointCount').textContent=TRACK.length.toLocaleString('he-IL')+' נקודות GPS';
 $('flightName').textContent=flightTitle;$('flightName').title=flightTitle;
 $('mapFlightTitle').textContent=flightTitle;
 $('flightDate').textContent=hasRealTimes?dateOfFlight(t0)+' · '+data.format+' · UTC':'זמן יחסי (ללא חותמות זמן) · '+data.format;
 let info=TRACK.length.toLocaleString('he-IL')+' נקודות · '+(data.format||'קובץ')+' · '+durFormat(duration);if(replayAxis.cuts.length)info+=' · ניגון נטו '+durFormat(replayAxis.total)+' (הפסקות מקוצרות)';
 if(data.synthetic)info+=' · אין זמנים — הניגון מדומה';
 if(!hasAltitudes)info+=' · ללא גבהים';
 if(!intersectsIsrael)info+=' · מחוץ לישראל: ללא שכבת CVFR';
 $('fileInfo').textContent=info;
 $('minAlt').textContent=hasAltitudes?Math.round(ALT_MIN*3.28084).toLocaleString('en-US')+' ft':'—';
 $('midAlt').textContent=hasAltitudes?Math.round(((ALT_MIN+ALT_MAX)/2)*3.28084).toLocaleString('en-US')+' ft':'—';
 $('maxAlt').textContent=hasAltitudes?Math.round(ALT_MAX*3.28084).toLocaleString('en-US')+' ft':'—';
 $('altLegendMessage').textContent=hasAltitudes?(data.altitudeKind==='PALT'?'גובה PALT מקובץ MyFlightbook · צבעים יחסיים לטיסה':'גובהי GPS מהקובץ · צבעים יחסיים לטיסה'):'בקובץ אין גובה — המסלול יופיע בצבע אחיד';
 $('altBar').style.background=hasAltitudes?'':'#41d8c4';
 // Preserve the viewer's follow preference when a different flight is loaded.
 selected=null;$('info').style.display='none';$('search').value='';$('findStatus').textContent='חיפוש לפי קוד באנגלית או שם בעברית';
 setImportError('');fitTrack();setTime(t0);drawProfile();if(typeof window.navApplyFlight==='function')window.navApplyFlight(data);
 window.workspaceNotifyChange?.();
}
// One dispatcher for drag/drop and file selection. Inspect every file first.
async function importFiles(files){
 if(!files?.length)return;
 openFileBtn.disabled=true;openFileBtn.textContent='טוען…';setImportError('');
 $('importSummary').textContent='';
 try{
  const batch=await FlightImportRouter.prepare(files);
  if(batch.cvfr){
   installPublishedReference(batch.cvfr.text,batch.cvfr.data);
   $('importSummary').textContent='נטענה שכבת CVFR וקטורית ניסיונית · תחקור הטיסה הקיים לא השתנה.';
   return;
  }
  if(batch.bundle){
   if(typeof window.workspaceImportBundle!=='function')throw Error('ספריית התחקירים עדיין אינה מוכנה.');
   await window.workspaceImportBundle(batch.bundle.data);
   $('importSummary').textContent='נטענה חבילת תחקיר: GPS, תוכניות, הגדרות ותיקונים.';
   return;
  }
  const gps=batch.gps;
  const flight=gps?(gps.kind==='gpx'?parseGPXFile(gps.text,gps.name):gps.kind==='gps-csv'?parseMyFlightbookFile(gps.text,gps.name):parseJSONFile(gps.text,gps.name)):null;
  // Validate plans before resetting any existing workspace or loaded plans.
  if(typeof window.navValidatePlanData==='function')
   for(const entry of batch.plans)window.navValidatePlanData(entry.data,entry.name);
  if(flight){
   window.workspaceForgetSelected?.();
   if(batch.plans.length)window.navClearPlans?.();
   applyFlight(flight,gps.name);window.workspaceUseFlightName?.();
  }
  for(const entry of batch.plans){
   if(typeof window.navImportPlanData!=='function')throw Error('מנגנון תוכניות הניווט אינו זמין.');
   window.navImportPlanData(entry.data,entry.name);
  }
  $('importSummary').textContent=[gps?'נטענה הקלטת GPS':null,
   batch.plans.length?'נוספו '+batch.plans.length+' תוכניות ניווט':null].filter(Boolean).join(' · ');
 }catch(err){setImportError('הייבוא נכשל: '+(err?.message||String(err)));}
 finally{openFileBtn.disabled=false;openFileBtn.textContent='＋ פתח קבצים';fileInput.value='';}
}
openFileBtn.addEventListener('click',()=>fileInput.click());
fileInput.addEventListener('change',e=>void importFiles(Array.from(e.target.files||[])));
let dragDepth=0;
document.addEventListener('dragenter',e=>{if(!e.dataTransfer?.types?.includes('Files'))return;e.preventDefault();dragDepth++;$('dropCover').hidden=false;});
document.addEventListener('dragover',e=>{if(!e.dataTransfer?.types?.includes('Files'))return;e.preventDefault();e.dataTransfer.dropEffect='copy';});
document.addEventListener('dragleave',e=>{e.preventDefault();dragDepth=Math.max(0,dragDepth-1);if(dragDepth===0)$('dropCover').hidden=true;});
document.addEventListener('drop',e=>{e.preventDefault();dragDepth=0;$('dropCover').hidden=true;void importFiles(Array.from(e.dataTransfer?.files||[]));});
$('loadDemo').onclick=()=>{window.workspaceForgetSelected?.();closeMenus();if(typeof window.navResetDemoPlans==='function')window.navResetDemoPlans();const test=normalizeRaw(SAMPLE_TRACK,'הדגמת ניווט · LLHA–AFULA–GILAM','JSON');applyFlight(test);window.workspaceUseFlightName?.();};
// Snapshot hooks used by local, browser-only IndexedDB persistence.
window.replayGetSavedFlight=()=>activeFlightSource;
window.replayRestoreSavedFlight=flight=>{if(!flight||!Array.isArray(flight.points)||flight.points.length<2)throw Error('לא נשמר מסלול GPS תקין.');
  // Re-normalize when reopening to preserve current time-axis and derived metrics.
  const restored=normalizeRaw(Array.isArray(flight.originalPoints)&&flight.originalPoints.length>=2?
    flight.originalPoints:flight.points,flight.title,flight.format||'GPS');
  restored.synthetic=Boolean(flight.synthetic);
  restored.altitudeKind=flight.altitudeKind||null;restored.sourceApp=flight.sourceApp||null;
  applyFlight(restored);
};
window.replayGetDisplaySettings=()=>({basemap:sel.value,chart:chartSel.value,chartQuality:$('chartQuality').value,
 chartOpacity:$('chartOpacity').value,showPoints:$('showPoints').checked,showNames:$('showNames').checked,
 showWholeTrack:$('showWholeTrack').checked,showGpsGaps:$('showGpsGaps').checked,showPlannedRoute:$('showPlannedRoute').checked,
 showPublishedCvfr:$('showPublishedCvfr').checked,comparePublishedCvfr:$('comparePublishedCvfr').checked,
 deviationMethod:$('deviationMethod').value,
 follow:$('follow').checked,speed:$('speed').value,zoom,center:{...center},at});
window.replayRestoreDisplaySettings=s=>{
 if(!s||typeof s!=='object')return;
 const validBase=['esriTopo','esriStreet','esriSat','carto','none'];
 const validChart=['CVFR','NAV','LOW','HELI','none'];
 const validQuality=['ultra','balanced','native'];
 if(validBase.includes(s.basemap)){base=sel.value=s.basemap;baselineFallback=false;}
 if(validChart.includes(s.chart)){chart=chartSel.value=s.chart;chartAutoOff=(chart==='none');}
 if(validQuality.includes(s.chartQuality))$('chartQuality').value=s.chartQuality;
 if(Number.isFinite(Number(s.chartOpacity))){const v=clamp(Number(s.chartOpacity),0,100);opacity=v/100;$('chartOpacity').value=v;$('opacityValue').textContent=v+'%';}
 for(const id of ['showPoints','showNames','showWholeTrack','showGpsGaps','showPlannedRoute','follow'])if(typeof s[id]==='boolean')$(id).checked=s[id];
 follow=$('follow').checked;
 if(publishedReady()){
  if(typeof s.showPublishedCvfr==='boolean')$('showPublishedCvfr').checked=s.showPublishedCvfr;
  if(typeof s.comparePublishedCvfr==='boolean')$('comparePublishedCvfr').checked=s.comparePublishedCvfr;
  if(s.deviationMethod==='published'||s.deviationMethod==='planned')$('deviationMethod').value=s.deviationMethod;
 }else{
  $('showPublishedCvfr').checked=false;$('comparePublishedCvfr').checked=false;
  $('deviationMethod').value='planned';
 }
 window.navRecalculateDeviationMetrics?.();
 if(['1','5','10','30','60','120'].includes(String(s.speed))){speed=Number(s.speed);$('speed').value=String(s.speed);}
 if(Number.isFinite(Number(s.zoom)))zoom=clamp(Number(s.zoom),3,19);
 if(s.center&&Number.isFinite(s.center.lat)&&Number.isFinite(s.center.lon)&&Math.abs(s.center.lat)<=85&&Math.abs(s.center.lon)<=180)center={lat:s.center.lat,lon:s.center.lon};
 if(Number.isFinite(s.at))setTime(clamp(s.at,t0,t1));
 queueDraw();drawProfile();
};
// Display a fictional route at startup. Actual flight files are loaded only from the user device.
resize();applyFlight(normalizeRaw(SAMPLE_TRACK,'הדגמת ניווט · LLHA–AFULA–GILAM','JSON'));requestAnimationFrame(loop);
