/* CVFR reference centerlines and optional GPS comparison. Non-operational. */
(function(root){
 'use strict';
 const EARTH=6371008.8,RAD=Math.PI/180;
 let routes=[];
 function install(data){
  if(data?.schema!=='flight-cvfr-routes'||data.version!==1||data.crs!=='EPSG:4326'||
     !Array.isArray(data.routes)||data.routes.length<1||data.routes.length>500)
   throw Error('קובץ שכבת CVFR אינו תקין או אינו נתמך.');
  const parsed=data.routes.map((raw,i)=>{
   if(typeof raw.a!=='string'||typeof raw.b!=='string'||!Array.isArray(raw.paths)||!raw.paths.length)
    throw Error('נתיב CVFR לא תקין בשורה '+(i+1));
   const paths=raw.paths.map(path=>{
    if(!Array.isArray(path)||path.length<2||path.length>3000)throw Error('גאומטריית נתיב CVFR שגויה.');
    return path.map(p=>{
     if(!Array.isArray(p)||p.length<2||!Number.isFinite(p[0])||!Number.isFinite(p[1])||
       Math.abs(p[0])>90||Math.abs(p[1])>180)throw Error('קואורדינטות CVFR שגויות.');
     return {lat:p[0],lon:p[1]};
    });
   });
   const all=paths.flat(),lats=all.map(p=>p.lat),lons=all.map(p=>p.lon);
   return {id:i,a:raw.a.trim().toUpperCase(),b:raw.b.trim().toUpperCase(),
    military:Boolean(raw.military),byRequest:Boolean(raw.byRequest),lengthNm:raw.lengthNm,
    paths,bounds:{south:Math.min(...lats),north:Math.max(...lats),west:Math.min(...lons),east:Math.max(...lons)}};
  });
  routes=parsed;return routes;
 }
 function findByEndpoints(a,b){
  const aa=String(a||'').trim().toUpperCase(),bb=String(b||'').trim().toUpperCase();
  return routes.find(r=>(r.a===aa&&r.b===bb)||(r.a===bb&&r.b===aa))||null;
 }
 function distanceToRoute(point,route){
  if(!route)return null;
  let best=Infinity,near=null;
  for(const path of route.paths)for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],cos=Math.cos((a.lat+b.lat+point.lat)/3*RAD);
   const vx=(b.lon-a.lon)*RAD*EARTH*cos,vy=(b.lat-a.lat)*RAD*EARTH;
   const px=(point.lon-a.lon)*RAD*EARTH*cos,py=(point.lat-a.lat)*RAD*EARTH;
   const f=Math.max(0,Math.min(1,(px*vx+py*vy)/Math.max(1e-8,vx*vx+vy*vy)));
   const dist=Math.hypot(px-f*vx,py-f*vy);
   if(dist<best){best=dist;near={lat:a.lat+f*(b.lat-a.lat),lon:a.lon+f*(b.lon-a.lon)};}
  }
  return {meters:best,nm:best/1852,near,route};
 }
 function nearestOnRoutes(point,chosen){
  let best=null;
  for(const route of chosen){const d=distanceToRoute(point,route);if(d&&(!best||d.meters<best.meters))best=d;}
  return best;
 }
 function matchedLegs(pairs){return pairs.map(p=>({...p,route:findByEndpoints(p.a,p.b)}));}
 function summarize(points,chosen,from,to){
  if(!chosen.length||!Number.isFinite(from)||!Number.isFinite(to)||to<from)return null;
  const samples=points.filter(p=>p.t>=from&&p.t<=to&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&
   (!Number.isFinite(p.acc)||p.acc<=100));
  const stride=Math.max(1,Math.ceil(samples.length/1000)),values=[];
  for(let i=0;i<samples.length;i+=stride){const d=nearestOnRoutes(samples[i],chosen);if(d)values.push(d.nm);}
  if(!values.length)return null;
  values.sort((a,b)=>a-b);
  return {sampleCount:values.length,meanNm:values.reduce((sum,n)=>sum+n,0)/values.length,
   medianNm:values[Math.floor((values.length-1)*.5)],
   p95Nm:values[Math.floor((values.length-1)*.95)],maxNm:values.at(-1)};
 }
 const api={install,findByEndpoints,distanceToRoute,nearestOnRoutes,matchedLegs,summarize,
  get routes(){return routes;},reset(){routes=[]}};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.FlightCVFRNetwork=api;
})(typeof window!=='undefined'?window:globalThis);
