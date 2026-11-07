/* Suggest a reporting-point sequence from GPS; never invent unseen graph nodes. */
(function(root){
 'use strict';
 const R=6371008.8,RAD=Math.PI/180,NM=1852,MAX_INTERPOLATION_MS=60000;
 function distance(a,b){
  const x=(b.lon-a.lon)*RAD*Math.cos((a.lat+b.lat)*RAD/2),y=(b.lat-a.lat)*RAD;
  return Math.hypot(x,y)*R/NM;
 }
 // A long outage may hide a route change, landing or a separate flight.
 // Return the exact missing interval independently of successful point inference.
 function discontinuities(track){
  const result=[];
  for(let i=1;i<track.length;i++){
   const before=track[i-1],after=track[i],duration=after.t-before.t;
   if(Number.isFinite(duration)&&duration>=5*60000)
    result.push({before:before.t,after:after.t,duration});
  }
  return result;
 }
 function infer(track,points,network){
  if(!Array.isArray(track)||track.length<2)throw Error('יש לטעון הקלטת GPS תחילה.');
  const visits=[];let gaps=0;
  const usable=p=>Number.isFinite(p?.lat)&&Number.isFinite(p.lon)&&Number.isFinite(p.t)&&(!Number.isFinite(p.acc)||p.acc<=100);
  for(let k=1;k<track.length;k++)if(track[k].segmentStart||track[k].t-track[k-1].t>MAX_INTERPOLATION_MS)gaps++;
  for(const wp of points.filter(p=>p.type!=='ARP')){
   const origin={lat:wp.lat,lon:wp.lng};let visit=null;
   for(let k=1;k<track.length;k++){
    const a=track[k-1],b=track[k];
    if(!usable(a)||!usable(b)||b.segmentStart||b.t<=a.t||b.t-a.t>MAX_INTERPOLATION_MS){visit=null;continue;}
    const cos=Math.cos(wp.lat*RAD),vx=(b.lon-a.lon)*cos,vy=b.lat-a.lat;
    const px=(wp.lng-a.lon)*cos,py=wp.lat-a.lat;
    const f=Math.max(0,Math.min(1,(px*vx+py*vy)/Math.max(1e-16,vx*vx+vy*vy)));
    const d=distance(origin,{lat:a.lat+f*(b.lat-a.lat),lon:a.lon+f*(b.lon-a.lon)});
    if(d>.8){visit=null;continue;}
    const candidate={code:wp.code,t:a.t+f*(b.t-a.t),distanceNm:d};
    if(!visit){visit=candidate;visits.push(visit);}
    else if(d<visit.distanceNm)Object.assign(visit,candidate);
   }
  }
  visits.sort((a,b)=>a.t-b.t||a.distanceNm-b.distanceNm);
  const chosen=[];let ambiguous=0;
  for(const visit of visits){
   const last=chosen.at(-1);
   if(last?.code===visit.code)continue;
   if(last&&Math.abs(visit.t-last.t)<20000){
    ambiguous++;
    if(visit.distanceNm<last.distanceNm){
     chosen[chosen.length-1]=visit;
     if(chosen.length>1&&chosen.at(-2).code===visit.code)chosen.pop();
    }
   }else chosen.push(visit);
  }
  if(chosen.length<2)throw Error('לא זוהו לפחות שתי נקודות דיווח. אפשר להזין רצף נקודות ידנית.');
  if(chosen.length>250)throw Error('זוהו יותר מ־250 נקודות. יש לפצל את הניווט.');
  const disconnected=chosen.slice(1).filter((v,i)=>!network.findByEndpoints(chosen[i].code,v.code)).length;
  return {codes:chosen.map(v=>v.code),visits:chosen,gaps,ambiguous,disconnected};
 }
 // Airport proximity alone is never a stop. Measure slow motion from GPS
 // coordinates, corroborated by continuous samples; do not trust file comments.
 function airportVisits(track,points){
  const events=[];
  for(const airport of points.filter(p=>p.type==='ARP')){
   const origin={lat:airport.lat,lon:airport.lng};const groups=[];let group=null;
   for(let i=0;i<track.length;i++){
    const q=track[i];
    const valid=Number.isFinite(q.lat)&&Number.isFinite(q.lon)&&Number.isFinite(q.t)&&(!Number.isFinite(q.acc)||q.acc<=100);
    if(!valid||distance(origin,q)>1.2){group=null;continue;}
    if(group&&(q.segmentStart||q.t-group.at(-1).q.t>MAX_INTERPOLATION_MS))group=null;
    if(!group){group=[];groups.push(group);}
    group.push({q,i,d:distance(origin,q)});
   }
   const stops=[];
   for(const group of groups){
    let slowStart=null,firstSlow=null,lastSlow=null;
    for(let j=1;j<group.length;j++){
     const a=group[j-1],b=group[j],dt=b.q.t-a.q.t;
     const slow=b.i===a.i+1&&!b.q.segmentStart&&dt>0&&dt<=MAX_INTERPOLATION_MS&&b.d<.9&&a.d<.9&&distance(a.q,b.q)*3600000/dt<25;
     if(!slow){slowStart=null;continue;}
     if(slowStart===null)slowStart=a;
     if(b.q.t-slowStart.q.t>=20000){firstSlow??=slowStart;lastSlow=b;}
    }
    if(firstSlow){
     const altitudes=group.filter(p=>p.q.t>=firstSlow.q.t&&p.q.t<=lastSlow.q.t&&Number.isFinite(p.q.alt)).map(p=>p.q.alt).sort((a,b)=>a-b);
     const ground=altitudes.length?altitudes[Math.floor(altitudes.length*.2)]:null;
     const event={code:airport.code,arrivalT:firstSlow.q.t,departureT:lastSlow.q.t,kind:'stop',ground};
     stops.push(event);events.push(event);
    }
   }
   // At a clipped recording edge, a local ground reference plus a low,
   // departing/arriving track provides context without requiring ground samples.
   const ground=stops.map(s=>s.ground).filter(Number.isFinite).sort((a,b)=>a-b)[0];
   for(const [edge,direction] of [[0,1],[track.length-1,-1]]){
    const q=track[edge];if(!q||distance(origin,q)>1.2||!Number.isFinite(q.alt)||!Number.isFinite(ground)||q.alt>ground+250)continue;
    if(stops.some(s=>q.t>=s.arrivalT&&q.t<=s.departureT))continue;
    const next=track.find(p=>direction*(p.t-q.t)>30000&&direction*(p.t-q.t)<180000&&distance(origin,p)>1.2);
    if(!next)continue;
    events.push({code:airport.code,arrivalT:q.t,departureT:q.t,kind:edge===0?'departure':'arrival',ground});
   }
   // A low pass with a clear descent and climb is an approach candidate,
   // only when this recording supplies a ground reference for the same field.
   if(Number.isFinite(ground))for(const group of groups){
    if(group.some(p=>stops.some(s=>p.q.t>=s.arrivalT&&p.q.t<=s.departureT)))continue;
    const low=group.filter(p=>p.d<.6&&Number.isFinite(p.q.alt)&&p.q.alt<=ground+150).sort((a,b)=>a.q.alt-b.q.alt)[0];
    if(!low)continue;
    const before=group.some(p=>p.q.t<low.q.t&&p.q.alt>=low.q.alt+90);
    const after=group.some(p=>p.q.t>low.q.t&&p.q.alt>=low.q.alt+90);
    if(before&&after)events.push({code:airport.code,arrivalT:low.q.t,departureT:low.q.t,kind:'approach',ground});
   }
  }
  events.sort((a,b)=>a.arrivalT-b.arrivalT);
  return events;
 }
 function suggest(track,points,network){
  if(!Array.isArray(track)||track.length<2)throw Error('יש לטעון הקלטת GPS תחילה.');
  const airports=airportVisits(track,points),intervals=[],breaks=discontinuities(track);
  let start=track[0].t,departure=null;
  for(const event of airports){
   if(event.kind==='departure'){departure=event.code;start=event.departureT;continue;}
   if(event.arrivalT>start)intervals.push({start,end:event.arrivalT,departure,arrival:event.code});
   start=event.departureT;departure=event.code;
  }
  if(start<track.at(-1).t)intervals.push({start,end:track.at(-1).t,departure,arrival:null});
  const pieces=[];
  for(const interval of intervals){
   let cursor=interval.start,missingBefore=null;
   for(const gap of breaks.filter(g=>g.before>=interval.start&&g.after<=interval.end)){
    pieces.push({start:cursor,end:gap.before,departure:cursor===interval.start?interval.departure:null,arrival:null,missingBefore,missingAfter:gap});
    cursor=gap.after;missingBefore=gap;
   }
   pieces.push({start:cursor,end:interval.end,departure:cursor===interval.start?interval.departure:null,arrival:interval.arrival,missingBefore,missingAfter:null});
  }
  const routes=[];
  for(const interval of pieces){
   const samples=track.filter(p=>p.t>=interval.start&&p.t<=interval.end);
   if(samples.length<2)continue;
   let result;try{result=infer(samples,points,network);}catch(e){
    // Parked tails / local circuits with fewer than two reporting points
    // do not become phantom navigation plans.
    if(e.message.includes('שתי נקודות'))continue;throw e;
   }
   const codes=[...(interval.departure?[interval.departure]:[]),...result.codes,...(interval.arrival?[interval.arrival]:[])];
   routes.push({...result,...interval,codes});
  }
  if(!routes.length)throw Error('לא זוהו לפחות שתי נקודות דיווח לניווט. אפשר להזין רצף נקודות ידנית.');
  return {routes,airports,discontinuities:breaks,gaps:routes.reduce((n,r)=>n+r.gaps,0),ambiguous:routes.reduce((n,r)=>n+r.ambiguous,0),disconnected:routes.reduce((n,r)=>n+r.disconnected,0)};
 }
 function build(codes,points,network,speed){
  speed=Number(speed);
  if(!Number.isFinite(speed)||speed<20||speed>600)throw Error('יש להזין מהירות קרקע מתוכננת בין 20 ל־600 קשר.');
  if(codes.length<2||codes.length>250)throw Error('יש להזין בין 2 ל־250 נקודות.');
  const byCode=new Map(points.map(p=>[p.code,p]));
  const waypoints=codes.map(code=>{
   const p=byCode.get(code);if(!p)throw Error('נקודה לא מוכרת: '+code);
   return {name:code,lat:p.lat,lng:p.lng};
  });
  const legs=waypoints.slice(1).map((b,i)=>{
   const a=waypoints[i];if(a.name===b.name)throw Error('שתי נקודות רצופות זהות: '+a.name);
   const route=network.findByEndpoints(a.name,b.name);
   const distanceNm=route?route.paths.reduce((sum,path)=>sum+path.slice(1).reduce((n,p,j)=>n+distance(path[j],p),0),0):distance({lat:a.lat,lon:a.lng},{lat:b.lat,lon:b.lng});
   const altitudeReference=network.altitudeForLeg(a,b);
   return {flightSpeed:speed,inboundAltitude:altitudeReference.feet,altitudeReference,distanceNm,distanceSource:route?'gis':'direct'};
  });
  return {origin:'gps-auto',waypoints,legs};
 }
 const api={infer,build,airportVisits,suggest,discontinuities};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.FlightAutoNav=api;
})(typeof window!=='undefined'?window:globalThis);
