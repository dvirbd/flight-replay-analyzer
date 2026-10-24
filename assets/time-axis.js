/* Flight Replay Analyzer — compact replay clock.
 * Remove GPS recording pauses of >=15 minutes from the seek/playback axis.
 * Source timestamps are immutable: flight-navigation calculations remain wall-clock based.
 * This file has no dependencies and is also exercised directly by Node tests. */
(function(root){
 'use strict';
 const DEFAULT_THRESHOLD_MS=15*60*1000;
 function createTimeAxis(points,thresholdMs=DEFAULT_THRESHOLD_MS){
  if(!Array.isArray(points)||!points.length||!points.every(p=>Number.isFinite(p.t)))throw Error('Timed GPS points required');
  const cumulative=new Array(points.length).fill(0),cuts=[];
  let total=0,skippedMs=0;
  for(let i=1;i<points.length;i++){
   const prev=points[i-1],next=points[i],delta=next.t-prev.t;
   if(delta<0)throw Error('GPS timestamps must be sorted');
   if(delta>=thresholdMs){
    cuts.push({start:prev.t,end:next.t,duration:delta,axisAt:total,beforeIndex:i-1,afterIndex:i});
    skippedMs+=delta;
   } else total+=delta;
   cumulative[i]=total;
  }
  const visibleDuration=Math.max(1,total);
  function indexByRaw(t){
   let lo=0,hi=points.length-1;
   while(lo<hi){const mid=(lo+hi+1)>>1;if(points[mid].t<=t)lo=mid;else hi=mid-1;}
   return lo;
  }
  function rawToAxis(raw){
   const t=Math.max(points[0].t,Math.min(points.at(-1).t,raw));
   const i=indexByRaw(t);
   if(i>=points.length-1)return total;
   const gap=points[i+1].t-points[i].t;
   return cumulative[i]+(gap>=thresholdMs?0:t-points[i].t);
  }
  function axisToRaw(value){
   const x=Math.max(0,Math.min(total,value));
   // upper_bound: at a cut boundary select the *following* GPS sample.
   let lo=0,hi=points.length-1;
   while(lo<hi){const mid=(lo+hi+1)>>1;if(cumulative[mid]<=x)lo=mid;else hi=mid-1;}
   if(lo>=points.length-1)return points.at(-1).t;
   return Math.min(points[lo+1].t,points[lo].t+x-cumulative[lo]);
  }
  function snapRaw(t){
   const i=indexByRaw(t);
   if(i>=points.length-1)return Math.min(points.at(-1).t,Math.max(points[0].t,t));
   const a=points[i].t,b=points[i+1].t;
   return b-a>=thresholdMs ? (t-a<b-t?a:b):Math.max(points[0].t,Math.min(points.at(-1).t,t));
  }
  return {
   thresholdMs, total, visibleDuration, skippedMs, cuts, cumulative,
   rawToAxis,axisToRaw,snapRaw,
   isCut:(a,b)=>b-a>=thresholdMs,
   progressAtRaw:t=>rawToAxis(t)/visibleDuration,
   rawAtProgress:f=>axisToRaw(Math.max(0,Math.min(1,f))*total)
  };
 }
 const api={createTimeAxis,DEFAULT_THRESHOLD_MS};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.FlightTimeAxis=api;
})(typeof window!=='undefined'?window:globalThis);
