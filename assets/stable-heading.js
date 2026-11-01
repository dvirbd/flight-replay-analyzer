/* Display-only stabilized course, independent of replay seek direction.
 * Raw GPS positions, speeds, and original recorded headings remain unmodified.
 * Stationary GPS jitter must not rotate the aircraft icon.
 */
(function(root){
 'use strict';
 const R=Math.PI/180,EARTH=6371008.8;
 const MIN_MOVEMENT_M=35,MIN_SPEED_MPS=2.0,MAX_WINDOW_MS=60000;
 function distance(a,b){
  const x=(b.lon-a.lon)*R,y=(b.lat-a.lat)*R,v=Math.sin(y/2)**2+
   Math.cos(a.lat*R)*Math.cos(b.lat*R)*Math.sin(x/2)**2;
  return EARTH*2*Math.asin(Math.min(1,Math.sqrt(v)));
 }
 function bearing(a,b){
  const dl=(b.lon-a.lon)*R;
  const y=Math.sin(dl)*Math.cos(b.lat*R);
  const x=Math.cos(a.lat*R)*Math.sin(b.lat*R)-
   Math.sin(a.lat*R)*Math.cos(b.lat*R)*Math.cos(dl);
  return (Math.atan2(y,x)/R+360)%360;
 }
 function stabilizedHeadings(points){
  if(!points?.length)return [];
  const result=new Array(points.length);
  let previous=null,start=0;
  function segment(from,to){
   let anchor=from,known=null;
   for(let i=from;i<to;i++){
    const a=points[anchor],p=points[i],dt=p.t-a.t;
    // One unreliable accuracy reading must not control course for the map.
    const usable=(!Number.isFinite(p.acc)||p.acc<=35)&&
      (!Number.isFinite(a.acc)||a.acc<=35);
    const meters=distance(a,p);
    if(usable&&dt>=1000&&dt<=MAX_WINDOW_MS&&meters>=MIN_MOVEMENT_M&&
       meters/(dt/1000)>=MIN_SPEED_MPS){
      const direction=bearing(a,p);
      if(known===null)for(let j=from;j<i;j++)result[j]=direction;
      known=direction;anchor=i;
    }else if(dt>MAX_WINDOW_MS){
      // Do not build a heading from an arbitrarily old stationary sample.
      anchor=i;
    }
    result[i]=known;
   }
   const fallback=known??previous??0;
   for(let i=from;i<to;i++)if(result[i]===null||result[i]===undefined)result[i]=fallback;
   previous=fallback;
  }
  for(let i=1;i<=points.length;i++){
   if(i===points.length||points[i].segmentStart){
    segment(start,i);start=i;
   }
  }
  return result;
 }
 const api={stabilizedHeadings};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.FlightHeading=api;
})(typeof window!=='undefined'?window:globalThis);
