/* Conservative, local-only GPS discontinuity handling. No accuracy estimate is inferred.
 * The caller retains the original samples; only obvious isolated teleport samples are discarded.
 * A recording gap is never interpreted as a flown straight-line segment. */
(function(root){
 'use strict';
 const EARTH_M=6371008.8;
 const DRAW_GAP_MS=20000; // Minimum gap for dense one-second GPS tracks.
 const MAX_DRAW_GAP_MS=120000;
 // Recorders have very different sampling cadences: a NavAid JSON export may
 // sample every ~10 seconds while a GPX logger samples once per second.
 // A fixed 10-second threshold incorrectly splits most sparse JSON tracks.
 function recordingGapThreshold(points){
  const intervals=[];
  for(let i=1;i<points.length;i++){
   const delta=points[i].t-points[i-1].t;
   // Avoid long reception outages biasing the normal recorder cadence.
   if(Number.isFinite(delta)&&delta>=1000&&delta<=MAX_DRAW_GAP_MS)intervals.push(delta);
  }
  if(!intervals.length)return MAX_DRAW_GAP_MS;
  intervals.sort((a,b)=>a-b);
  const typical=intervals[Math.floor(intervals.length/2)];
  return Math.min(MAX_DRAW_GAP_MS,Math.max(DRAW_GAP_MS,typical*8));
 }
 const TELEPORT_M=1200;
 const TELEPORT_MPS=370; // ~720 kt, far beyond normal training aircraft ground speed.
 function distance(a,b){
  const rad=Math.PI/180,la=(b.lat-a.lat)*rad,lo=(b.lon-a.lon)*rad;
  const v=Math.sin(la/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(lo/2)**2;
  return 2*EARTH_M*Math.asin(Math.min(1,Math.sqrt(v)));
 }
 function impossible(a,b){
  const seconds=(b.t-a.t)/1000;
  return seconds>=.75 && distance(a,b)>=TELEPORT_M && distance(a,b)/seconds>TELEPORT_MPS;
 }
 function cleanGpsTrack(points){
  if(!Array.isArray(points)||points.length<2)return {points:points||[],removedCount:0,gapCount:0};
  const gapThresholdMs=recordingGapThreshold(points);
  const excluded=new Set();
  for(let i=1;i<points.length-1;i++){
   const a=points[i-1],b=points[i],c=points[i+1];
   if(!impossible(a,b))continue;
   const toNextMs=c.t-b.t;
   const direct=distance(a,c),away=distance(b,c);
   const returnImmediately=impossible(b,c)&&!impossible(a,c);
   const altitudeSpike=Number.isFinite(a.alt)&&Number.isFinite(b.alt)&&Number.isFinite(c.alt)&&
      Math.abs(b.alt-(a.alt+c.alt)/2)>3000 && Math.abs(a.alt-c.alt)<1500;
   // A teleport just before a recording outage often has no second fast edge:
   // use the first valid post-outage position to confirm the location jumped back.
   const returnsAfterOutage=toNextMs>=gapThresholdMs && away>TELEPORT_M &&
      direct<away*.6 && (distance(a,b)>10000||altitudeSpike);
   if(returnImmediately||returnsAfterOutage)excluded.add(i);
  }
  const kept=[];let gapCount=0;
  for(let i=0;i<points.length;i++){
   if(excluded.has(i))continue;
   const source=points[i],p={...source};
   if(kept.length){
    const prev=kept[kept.length-1];
    const discontinuity=impossible(prev,p);
    const missing=p.t-prev.t>=gapThresholdMs;
    // Previous releases stored automatically inferred "missing" boundaries.
    // Those are not native GPX segment edges and must be re-evaluated after a
    // browser workspace is reopened with the corrected sampling threshold.
    const explicit=Boolean(source.segmentStart) &&
      (!source.gapReason||source.gapReason==='source');
    if(discontinuity||missing||explicit){
     p.segmentStart=true;
     p.gapReason=discontinuity?'discontinuity':missing?'missing':'source';
     gapCount++;
    }else{p.segmentStart=false;delete p.gapReason;}
   }else{p.segmentStart=true;delete p.gapReason;}
   kept.push(p);
  }
  return {points:kept,removedCount:excluded.size,gapCount,gapThresholdMs};
 }
 const api={cleanGpsTrack,recordingGapThreshold,DRAW_GAP_MS};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.FlightGpsClean=api;
})(typeof window!=='undefined'?window:globalThis);
