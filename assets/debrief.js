/* Flight Replay Analyzer — navigation debrief.
   Flight plans and recordings are processed locally in the browser. */
(() => {
'use strict';
const $nav = id => document.getElementById(id);
const NMI = 1852, FT = 3.280839895;
const MAX_AUTO_OFFSET_NM = 2.5; // Matching search radius, NOT a navigation performance standard.
// Treat a plan endpoint as an aerodrome ONLY if its ICAO identifier appears
// in the same official reporting-point table used for the map with type ARP.
// Never infer aerodrome status from an LL prefix or name alone.
const AERODROME_ICAOS = new Set(POINTS
 .filter(p => p.type === 'ARP' && /^[A-Z]{4}$/.test(p.code))
 .map(p => p.code));
const isListedAerodrome = wp => AERODROME_ICAOS.has(String(wp?.name || '').trim().toUpperCase());
const COLORS = ['#ffcd75', '#69d9fc', '#c39bff', '#fa9ca3', '#91e8b5'];
const plans = [];
let activePlan = 0;
let demoPlansLoaded = false;
let lastOrderNotice = "";
let pendingTimeEdit = null;
const htmlesc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const finite = v => v!==undefined && v!==null && v!=='' && Number.isFinite(Number(v)) ? Number(v) : null;
const fmt = n => Number.isFinite(n)?n.toFixed(2):'—';
const signedTime = ms => ms===null||!Number.isFinite(ms)?'—':(ms>=0?'+':'−')+durFormat(Math.abs(ms));
const fmtClock = ms => ms===null||!Number.isFinite(ms)?'—':(hasRealTimes?formatTime(ms):durFormat(ms-t0));
const fmtDuration = ms => ms===null||!Number.isFinite(ms)||ms<0?'—':durFormat(ms);
const fmtAlt = meters => Number.isFinite(meters)?Math.round(meters*FT).toLocaleString('en-US'):'—';
function posXY(lat,lon,origin){const k=60.0404607;return {x:(lon-origin.lng)*k*Math.cos((lat+origin.lat)*Math.PI/360),y:(lat-origin.lat)*k};}
function unitFor(a,b){const d=posXY(b.lat,b.lng,a),len=Math.hypot(d.x,d.y);return len>1e-7?{x:d.x/len,y:d.y/len}:{x:1,y:0};}
function localState(t){const p=currentState(t);return {lat:p.lat,lng:p.lon,alt:p.alt,t};}
function dot(a,u){return a.x*u.x+a.y*u.y;}
function cross(a,u){return a.x*u.y-a.y*u.x;}
function legErrorNM(position,a,b){
 const longitude=position.lng??position.lon;
 if(!Number.isFinite(position.lat)||!Number.isFinite(longitude))return null;
 const v=posXY(b.lat,b.lng,a),q=posXY(position.lat,longitude,a),den=v.x*v.x+v.y*v.y;
 if(den<1e-9)return Math.hypot(q.x,q.y);
 const t=Math.max(0,Math.min(1,dot(q,v)/den));
 return Math.hypot(q.x-t*v.x,q.y-t*v.y);
}
function navPlanFromJSON(raw,name){
 if(!raw||!Array.isArray(raw.waypoints)||!Array.isArray(raw.legs))throw Error('זה אינו קובץ תוכנית NavAid (נדרשים waypoints ו־legs).');
 if(raw.waypoints.length<2||raw.waypoints.length>250||raw.legs.length!==raw.waypoints.length-1)throw Error('מספר נקודות/לגים בתוכנית אינו תואם.');
 const wps=raw.waypoints.map((p,i)=>{
  const lat=finite(p.lat),lng=finite(p.lng??p.lon);
  if(lat===null||lng===null||Math.abs(lat)>90||Math.abs(lng)>180)throw Error('נקודה '+(i+1)+' מכילה קואורדינטות לא תקינות.');
  return {lat,lng,name:String(p.name||`P${i+1}`).slice(0,80)};
 });
 const legs=raw.legs.map((l,i)=>{
  const speed=finite(l.flightSpeed),alt=finite(l.inboundAltitude);
  const measured=finite(l.distanceNm);
  const dist=raw.origin==='gps-auto'&&measured>0?measured:hav(wps[i].lat,wps[i].lng,wps[i+1].lat,wps[i+1].lng)/NMI;
  return {speed,alt,dist,altitudeReference:l.altitudeReference||null,plannedMs:speed>0?dist/speed*3600000:null};
 });
 const stem=String(name||`${wps[0].name} → ${wps.at(-1).name}`).replace(/\.json$/i,'');
 const startIdx=isListedAerodrome(wps[0])?1:0;
 const endIdx=isListedAerodrome(wps.at(-1))?wps.length-2:wps.length-1;
 const includedLegs=legs.slice(startIdx,endIdx);
 return {name:stem,sourceData:raw,wps,legs,startIdx,endIdx,overrides:{},events:[],rows:[],start:null,end:null,
  plannedTotal:includedLegs.reduce((s,l)=>s+(l.plannedMs||0),0),
  plannedValid:includedLegs.every(l=>l.plannedMs!==null)};
}
function crossingCandidates(plan,i,minTime){
 const wp=plan.wps[i], prev=plan.wps[Math.max(0,i-1)],next=plan.wps[Math.min(i+1,plan.wps.length-1)];
 const axis=i===plan.startIdx?unitFor(wp,next):unitFor(prev,wp);
 const results=[];
 for(let k=1;k<TRACK.length;k++){
  const a=TRACK[k-1],b=TRACK[k];
  if(b.segmentStart||b.t-a.t>=FlightTimeAxis.DEFAULT_THRESHOLD_MS||b.t<minTime||a.t===b.t)continue;
  const pa=posXY(a.lat,a.lon,wp),pb=posXY(b.lat,b.lon,wp);
  const before=dot(pa,axis),after=dot(pb,axis);
  if(before>=0||after<0)continue; // forward crossing of the abeam line
  const f=Math.max(0,Math.min(1,-before/(after-before)));
  const t=a.t+f*(b.t-a.t);
  if(t<minTime)continue;
  const cp={x:pa.x+(pb.x-pa.x)*f,y:pa.y+(pb.y-pa.y)*f};
  const dist=Math.hypot(cp.x,cp.y);
  if(dist>MAX_AUTO_OFFSET_NM)continue;
  // Sampled course in relation to inbound/outbound axis, to penalise nearly tangential crossings.
  const vx=pb.x-pa.x,vy=pb.y-pa.y,vel=Math.hypot(vx,vy)||1;
  const alignment=(vx*axis.x+vy*axis.y)/vel;
  results.push({t,distNm:dist,index:k,f,score:dist*1.1+(1-alignment)*.7,status:dist<=.6?'matched':'uncertain'});
 }
 return results;
}
function closestApproachCandidates(plan,i,minTime){
 const wp=plan.wps[i],radius=1.35;
 const visits=[];
 for(let k=1;k<TRACK.length;k++){
  const a=TRACK[k-1],b=TRACK[k];if(b.segmentStart||b.t-a.t>=FlightTimeAxis.DEFAULT_THRESHOLD_MS||b.t<minTime)continue;
  const pa=posXY(a.lat,a.lon,wp),pb=posXY(b.lat,b.lon,wp);
  const v={x:pb.x-pa.x,y:pb.y-pa.y},den=dot(v,v);
  const f=den>0?Math.max(0,Math.min(1,-dot(pa,v)/den)):0;
  const d=Math.hypot(pa.x+f*v.x,pa.y+f*v.y),t=a.t+f*(b.t-a.t);
  if(d>radius||t<minTime)continue;
  const candidate={t,index:k,f,distNm:d,status:'approx',score:1.35+d*1.2};
  const last=visits.at(-1);
  if(last&&t-last.lastTime<180000){last.lastTime=t;if(d<last.best.distNm)last.best=candidate;}
  else visits.push({lastTime:t,best:candidate});
 }
 return visits.map(v=>v.best);
}
function planPrefix(plan){const arr=[0];for(const leg of plan.legs)arr.push(arr.at(-1)+(leg.plannedMs||0));return arr;}
// One waypoint can end an inbound navigation and start an outbound navigation.
// They are NOT automatically the same passage: after a landing / stop the pilot
// may pass this waypoint again hours later. Look for a distinct return to the
// waypoint after the aircraft has left its vicinity. Only a seamless turn may
// share an instant, and never when the recording shows a prolonged ground stop.
function sharedBoundaryCandidates(plan,i,previousEnd){
 const wp=plan.wps[i];
 const exitRadiusNm=1.35;
 const excursion=TRACK.find(p=>p.t>previousEnd+1000 &&
    hav(p.lat,p.lon,wp.lat,wp.lng)/NMI>exitRadiusNm);
 if(excursion){
  // The outbound crossing must occur on the RETURN, not on the earlier
  // approach or while moving away from the waypoint after landing.
  const after=excursion.t;
  const crossAgain=crossingCandidates(plan,i,after).filter(c=>c.t>after+1000);
  const nearAgain=closestApproachCandidates(plan,i,after).filter(c=>c.t>after+1000);
  if(crossAgain.length||nearAgain.length){
   // A real abeam crossing wins over proximity-only evidence; the global
   // navigation matcher then picks the candidate consistent with later legs.
   return [...crossAgain,...nearAgain];
  }
 }
 // Stationary samples or a break in recorded timestamps imply a stop. If
 // no distinct return could be identified, require manual confirmation rather
 // than silently charging parked time to the next navigation.
 // Restrict the stop check to the interval before the next planned point;
 // a long stop AFTER completing this navigation must not invalidate a
 // legitimate, seamless turn at its first point.
 const nextWp=plan.wps[i+1];
 const nextPassages=nextWp?[
   ...crossingCandidates(plan,i+1,previousEnd),
   ...closestApproachCandidates(plan,i+1,previousEnd)
 ].filter(c=>Number.isFinite(c.t)).map(c=>c.t):[];
 const checkUntil=nextPassages.length?Math.min(...nextPassages):t1;
 let slowStart=null,lastSample=null,hasStop=false;
 for(const q of TRACK){
  if(q.t<previousEnd)continue;
  if(q.t>checkUntil)break;
  if(lastSample && q.t-lastSample.t>15*60000){hasStop=true;break;}
  if(q.gs!==null && Number.isFinite(q.gs) && q.gs<15){
   if(slowStart===null)slowStart=q.t;
   if(q.t-slowStart>=8*60000){hasStop=true;break;}
  }else slowStart=null;
  lastSample=q;
 }
 if(hasStop)return [{t:null,index:-1,distNm:null,status:'unconfirmed',score:0}];
 // In a continuous flight (e.g. a quick reversal at a turning point) a
 // single passage is a legitimate boundary for adjacent plans.
 const pos=currentState(previousEnd);
 return [{t:previousEnd,index:findSegment(previousEnd),
  distNm:hav(pos.lat,pos.lon,wp.lat,wp.lng)/NMI,status:'shared',score:0}];
}
function autoMatch(plan,minTime,previousPlan){
 const timeWindow=plan.sourceData?.origin==='gps-auto'?plan.sourceData.autoWindow:null;
 const bounded=timeWindow&&Number.isFinite(timeWindow.start)&&Number.isFinite(timeWindow.end)&&timeWindow.end>=timeWindow.start;
 if(bounded)minTime=Math.max(minTime,timeWindow.start);
 const matchEnd=bounded?timeWindow.end:Infinity;
 const n=plan.wps.length, prefix=planPrefix(plan);
 const includedLegs=plan.legs.slice(plan.startIdx,plan.endIdx);
 plan.plannedValid=includedLegs.every(l=>l.plannedMs!==null);
 plan.plannedTotal=includedLegs.reduce((s,l)=>s+(l.plannedMs||0),0);
 if(!hasRealTimes || plan.startIdx>plan.endIdx){
  plan.events=plan.wps.map((_,i)=>({t:null,distNm:null,
   status:i<plan.startIdx?'outsideDeparture':i>plan.endIdx?'outsideArrival':'skipped',score:0}));
  plan.start=null;plan.end=null;computeMetrics(plan,prefix);return;
 }
 const rows=plan.wps.map((wp,i)=>{
  // An aerodrome at either endpoint is context only: exclude it from
  // matching, planned/actual timing, distance and altitude comparisons.
  if(i<plan.startIdx || i>plan.endIdx)return [{t:null,index:-1,distNm:null,
   status:i<plan.startIdx?'outsideDeparture':'outsideArrival',score:0}];
  const override=plan.overrides[i];
  if(override?.type==='skip')return [{t:null,index:-1,distNm:null,status:'skipped',score:0,override:true}];
  if(override?.type==='manual'){
    const t=override.t,p=currentState(t);
    return [{t,index:findSegment(t),distNm:hav(p.lat,p.lon,wp.lat,wp.lng)/NMI,status:'manual',score:0,override:true}];
  }
  // The last point of one navigation can be the first of the next.
  const previousEndWp=previousPlan?.wps[previousPlan.endIdx];
  const shared= i===plan.startIdx && previousPlan && previousPlan.end!==null &&
      previousEndWp?.name===wp.name &&
      hav(previousEndWp.lat,previousEndWp.lng,wp.lat,wp.lng)/NMI<.05;
  if(shared)return sharedBoundaryCandidates(plan,i,previousPlan.end);
  const c=crossingCandidates(plan,i,minTime);
  c.push(...closestApproachCandidates(plan,i,minTime));
  // Skips are allowed for interior waypoints, not confidently inferred for endpoints.
  c.push({t:null,index:-1,distNm:null,status:'skipped',score:0,override:false});
  return c;
 });
 const memo=new Map();
 function solve(i,lastIdx,lastT){
  if(i===n)return {cost:0,choices:[]};
  const key=`${i}|${lastIdx}|${lastT}`;
  if(memo.has(key))return memo.get(key);
  let best={cost:Infinity,choices:[]};
  for(const c of rows[i]){
    if(c.t!==null&&!c.override&&c.t>matchEnd)continue;
    if(c.t!==null && (c.t<minTime-5000 || (lastT!==null && c.t<=lastT+1)))continue;
    // Skipping the first/last is expensive but possible when the recording has no crossing.
    let cost=i<plan.startIdx||i>plan.endIdx?0:c.t===null?(i===plan.startIdx||i===plan.endIdx?13:3.8):c.score;
    if(c.t!==null && lastT!==null && lastIdx>=0){
      let expected=prefix[i]-prefix[lastIdx];
      if(expected>0){
        const ratio=Math.max(.001,(c.t-lastT)/expected);
        cost+=Math.min(9,Math.abs(Math.log(ratio))*.85);
        if(ratio>4 || ratio<.18) cost+=Math.min(7,Math.abs(Math.log(ratio))*2);
      }
    }
    if(i===plan.startIdx && c.t!==null && !c.override) cost+=(c.t-t0)/Math.max(3600000,t1-t0)*.6;
    const next=solve(i+1,c.t===null?lastIdx:i,c.t===null?lastT:c.t);
    if(next.cost+cost<best.cost)best={cost:next.cost+cost,choices:[c,...next.choices]};
  }
  memo.set(key,best);
  return best;
 }
 const best=solve(0,-1,null);
 plan.events=(best.choices.length===n?best.choices:plan.wps.map(()=>({t:null,distNm:null,status:'skipped'})));
 plan.start=plan.events[plan.startIdx]?.t??null;plan.end=plan.events[plan.endIdx]?.t??null;
 computeMetrics(plan,prefix);
}
// Recording breaks are not observed legs. Raw UTC timestamps are preserved.
let recordingGaps=[];
function indexRecordingGaps(){
 recordingGaps=[];
 for(let i=1;i<TRACK.length;i++)if(TRACK[i].segmentStart ||
    TRACK[i].t-TRACK[i-1].t>=FlightTimeAxis.DEFAULT_THRESHOLD_MS){
  recordingGaps.push({before:TRACK[i-1],after:TRACK[i]});
 }
}
function gapAtReplayTime(t){
 return recordingGaps.find(g=>g.before.t<t && t<g.after.t)||null;
}
function crossesRecordingGap(from,to){
 if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)return false;
 return recordingGaps.some(g=>g.before.t<to && g.after.t>from);
}
// Infer only the CURRENT planned-leg corridor after a gap. Never invent a
// waypoint crossing time from a straight line across unrecorded flight.
function candidateLegsAtPosition(t){
 const pos=currentState(t),results=[];
 for(let j=0;j<plans.length;j++){
  const p=plans[j];
  if(Number.isFinite(p.start)&&t<p.start-30000)continue;
  if(Number.isFinite(p.end)&&t>p.end+30000)continue;
  for(let i=p.startIdx;i<p.endIdx;i++){
   const a=p.wps[i],b=p.wps[i+1];if(!a||!b)continue;
   const end=posXY(b.lat,b.lng,a),point=posXY(pos.lat,pos.lon,a);
   const length=dot(end,end);if(length<.0001)continue;
   const frac=dot(point,end)/length;
   if(frac<-.12||frac>1.12)continue;
   const bounded=Math.max(0,Math.min(1,frac));
   const d=Math.hypot(point.x-bounded*end.x,point.y-bounded*end.y);
   if(d<=1.35)results.push({planIndex:j,from:i,to:i+1,distNm:d});
  }
 }
 results.sort((a,b)=>a.distNm-b.distNm);
 if(!results.length)return null;
 const best=results[0],rival=results.find(x=>x.planIndex!==best.planIndex);
 // Overlapping plans are ambiguous: do not auto-switch on a guess.
 return rival&&rival.distNm-best.distNm<.40?null:best;
}
function replayNavigationContext(t){
 if(gapAtReplayTime(t))return {kind:'gap',planIndex:-1};
 const index=planIndexForTime(t),plan=plans[index];
 let crossed=false;
 if(plan){
  const events=plan.events.filter((e,i)=>i>=plan.startIdx&&i<=plan.endIdx&&Number.isFinite(e.t));
  for(let i=0;i<events.length-1;i++){
   if(t>=events[i].t&&t<=events[i+1].t &&
      crossesRecordingGap(events[i].t,events[i+1].t) &&
      !(events[i].status==='manual'||events[i+1].status==='manual')){
    crossed=true;break;
   }
  }
 }
 const lastGap=recordingGaps.filter(g=>g.after.t<=t).at(-1);
 if(crossed || (index<0 && lastGap)){
  const spatial=candidateLegsAtPosition(t);
  return spatial?{kind:'spatial',...spatial}:{kind:'unresolved',planIndex:-1};
 }
 return {kind:'timed',planIndex:index};
}
function publishedMode(){return window.replayDeviationMethod?.()==='published';}
function matchingCvfrRoutes(plan,from,to){
 if(!publishedMode())return null;
 const routes=[];
 for(let i=from;i<to;i++){
  const route=FlightCVFRNetwork.findByEndpoints(plan.wps[i].name,plan.wps[i+1].name);
  if(!route)return null;
  routes.push(route);
 }
 return routes.length?routes:null;
}
function deviationAtPosition(pos,plan,from,to){
 if(!publishedMode())return legErrorNM(pos,plan.wps[from],plan.wps[to]);
 const routes=matchingCvfrRoutes(plan,from,to);
 // No published centerline exists for this planned leg. Continue providing
 // its straight NavAid XTE, but never treat it as a CVFR corridor violation.
 if(!routes)return legErrorNM(pos,plan.wps[from],plan.wps[to]);
 const result=FlightCVFRNetwork.nearestOnRoutes({lat:pos.lat,lon:pos.lng??pos.lon},routes);
 return result?.nm??null;
}
function fmtDeviation(nm){
 return Number.isFinite(nm)?(nm*1.852).toFixed(2)+' ק״מ · '+fmt(nm)+' NM':'—';
}
// Split the units across two lines so values fit the same three equal cards
// used by the timing readout on phones.
function fmtDeviationCompact(nm){
 return Number.isFinite(nm)?(nm*1.852).toFixed(2)+' ק״מ\n'+fmt(nm)+' NM':'—';
}
function windowStats(from,to,a,b,waypoints=null){
 if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)return null;
 if(crossesRecordingGap(from,to))return null;
 const published=publishedMode();
 const legs=waypoints||[a,b],routes=[];
 let hasMatchedRoute=true;
 if(published){
  for(let i=0;i<legs.length-1;i++){
   const route=FlightCVFRNetwork.findByEndpoints(legs[i].name,legs[i+1].name);
   if(!route){hasMatchedRoute=false;break;}
   routes.push(route);
  }
 }
 const alt=[],distances=[];
 const head=localState(from),tail=localState(to);
 const states=[head,...TRACK.filter(p=>p.t>from&&p.t<to&&!p.segmentStart).map(p=>({lat:p.lat,lng:p.lon,alt:p.alt,t:p.t})),tail];
 for(const p of states){
  if(Number.isFinite(p.alt))alt.push(p.alt*FT);
  const distance=published&&hasMatchedRoute?
   FlightCVFRNetwork.nearestOnRoutes({lat:p.lat,lon:p.lng??p.lon},routes)?.nm:
   legErrorNM(p,a,b);
  if(Number.isFinite(distance))distances.push(distance);
 }
 if(!distances.length&&!alt.length)return null;
 alt.sort((x,y)=>x-y);
 return {xteAvg:distances.length?distances.reduce((a,b)=>a+b,0)/distances.length:null,
  xteMax:distances.length?Math.max(...distances):null,
  xteSource:published&&hasMatchedRoute?'published':'planned',
  altSampleCount:alt.length,
  altMedian:alt.length?alt[Math.floor(alt.length/2)]:null,
  altMin:alt.length?alt[0]:null,altMax:alt.length?alt.at(-1):null};
}
function computeMetrics(plan,prefix){
 const first=plan.events[plan.startIdx]?.t;
 plan.rows=plan.wps.map((wp,i)=>{
  const outside=i<plan.startIdx||i>plan.endIdx, isStart=i===plan.startIdx&&i<=plan.endIdx,
   timedLeg=i>plan.startIdx&&i<=plan.endIdx;
  const event=plan.events[i],prev=plan.events[i-1],leg=timedLeg?plan.legs[i-1]:null;
  const thisT=outside?null:event?.t??null, prevT=prev?.t??null;
  const gapInLeg=timedLeg&&crossesRecordingGap(prevT,thisT)&&!(event?.status==='manual'||prev?.status==='manual');
  const actualLeg=timedLeg&&!gapInLeg&&Number.isFinite(thisT)&&Number.isFinite(prevT)&&thisT>prevT?thisT-prevT:null;
  const accum=Number.isFinite(first)&&Number.isFinite(thisT)&&thisT>=first?thisT-first:null;
  const plannedCum=outside?null:plan.plannedValid?prefix[i]-prefix[plan.startIdx]:null;
  let prior=i-1;
  while(prior>=plan.startIdx && !Number.isFinite(plan.events[prior]?.t))prior--;
  const merged=timedLeg&&!crossesRecordingGap(plan.events[prior]?.t,thisT)&&Number.isFinite(thisT)&&prior>=plan.startIdx&&prior<i-1 ? {
   from:plan.wps[prior].name,planned:plan.plannedValid?prefix[i]-prefix[prior]:null,
   actual:thisT-plan.events[prior].t
  }:null;
  const samples=timedLeg&&actualLeg!==null?windowStats(prevT,thisT,plan.wps[i-1],wp):null;
  if(leg&&plan.sourceData?.origin==='gps-auto'&&leg.altitudeReference?.options?.length>1){
   const reference=FlightCVFRNetwork.chooseAltitude(leg.altitudeReference,samples?.altSampleCount>=3?samples.altMedian:null);
   leg.alt=reference.feet;leg.altitudeReference=reference;
   const saved=plan.sourceData.legs[i-1];saved.inboundAltitude=reference.feet;saved.altitudeReference=reference;
  }
  const actualAt=thisT!==null?currentState(thisT):null;
  return {i,wp,event,outside,isStart,timedLeg,gapInLeg,actualLeg,plannedLeg:leg?.plannedMs??null,accum,plannedCum,deltaCum:accum!==null&&plannedCum!==null?accum-plannedCum:null,
    deltaLeg:actualLeg!==null&&leg?.plannedMs!==null?actualLeg-leg.plannedMs:null,altTarget:leg?.alt??null,altitudeInferred:leg?.altitudeReference?.status==='inferred',
    speed:leg?.speed??null,dist:leg?.dist??null,actualAlt:actualAt&&Number.isFinite(actualAt.alt)?actualAt.alt*FT:null,samples,merged};
 });
 plan.deviationMode=publishedMode()?'published':'planned';
}
// Derive plan order from the GPS recording rather than upload order. Every
// route is matched independently once, so a later plan is not pushed beyond
// the end of a wrongly uploaded earlier plan. Only THEN run sequential
// matching, which is required for shared waypoints and repeated passages.
// Keep the selected plan's identity stable if sorting changes its index.
function inferChronologicalPlanOrder(){
 if(plans.length<2 || !hasRealTimes || !TRACK.length)return;
 const oldOrder=plans.slice();
 const evidence=new Map();
 for(const p of plans){
  autoMatch(p,t0,null);
  const measured=p.events.filter((e,i)=>i>=p.startIdx&&i<=p.endIdx&&Number.isFinite(e.t));
  const first=Number.isFinite(p.start)?p.start:(measured.length?measured[0].t:Infinity);
  evidence.set(p,{first,complete:Number.isFinite(p.start)&&Number.isFinite(p.end),count:measured.length});
 }
 plans.sort((a,b)=>{
  const x=evidence.get(a),y=evidence.get(b);
  if(x.first!==y.first)return x.first-y.first;
  // When GPS cannot distinguish two plans, do not invent an order.
  // Keep their previous order and expose the incomplete match in the UI.
  return oldOrder.indexOf(a)-oldOrder.indexOf(b);
 });
 lastOrderNotice=oldOrder.some((p,i)=>p!==plans[i])?'התוכניות סודרו אוטומטית לפי רצף ה־GPS. ':'';
}
function recompute(){
 indexRecordingGaps();
 if(pendingTimeEdit && !plans.includes(pendingTimeEdit.plan))pendingTimeEdit=null;
 const selected=plans[activePlan]||null;
 inferChronologicalPlanOrder();
 window.navRouteWaypointNames=plans.flatMap(p=>p.wps.map(w=>w.name));
 let cursor=t0,previous=null;
 for(const plan of plans){
  autoMatch(plan,cursor,previous);
  if(Number.isFinite(plan.end))cursor=plan.end;
  previous=plan;
 }
 activePlan=selected?plans.indexOf(selected):0;
 renderAll();queueDraw();window.workspaceNotifyChange?.();
}
function addPlan(content,name){
 const p=navPlanFromJSON(content,name);
 if(demoPlansLoaded){plans.splice(0,plans.length);activePlan=0;demoPlansLoaded=false;}
 if(plans.length>=12)throw Error('אפשר לטעון עד 12 תוכניות לאותה הקלטה.');
 plans.push(p);activePlan=plans.length-1;
 recompute();
}
function replaceAutoPlans(entries){
 const parsed=entries.map(entry=>navPlanFromJSON(entry.raw,entry.name));
 if(!parsed.length||parsed.length>12)throw Error('אפשר לטעון עד 12 תוכניות לאותה הקלטה.');
 // Validate the complete replacement before touching existing navigation data.
 pendingTimeEdit=null;plans.splice(0,plans.length,...parsed);activePlan=0;demoPlansLoaded=false;
 recompute();
}
function renderAll(){
 const select=$nav('navPlanSelect'),prev=select.value;
 select.replaceChildren();
 plans.forEach((p,i)=>{const o=document.createElement('option');o.value=i;o.textContent=(i+1)+'. '+p.wps[0].name+' → '+p.wps.at(-1).name;select.appendChild(o)});
 if(!plans.length){const opt=document.createElement('option');opt.textContent='אין תוכניות';select.appendChild(opt)}
 if(plans.length)select.value=String(Math.min(activePlan,plans.length-1));
 const drawerSelect=$nav('navDrawerPlanSelect');
 drawerSelect.replaceChildren(...Array.from(select.options).map(o=>o.cloneNode(true)));
 if(plans.length)drawerSelect.value=String(activePlan);

 $nav('removeNavPlan').disabled=!plans.length;
 $nav('openNavDetails').disabled=!plans.length;
 $nav('exportNavPdf').disabled=!plans.length;
 const p=plans[activePlan];
 if(!p){$nav('navSummary').innerHTML='';$nav('navNow').textContent='חשב הצעת נתיב מה־GPS או טען תוכנית ניווט.';$nav('navDrawerBody').innerHTML='';$nav('navMessage').textContent='ללא תוכנית ניווט. אפשר לחשב הצעת נתיב מההקלטה או להוסיף תוכנית קיימת.';return;}
 const total=p.plannedValid?p.plannedTotal:null;
 const actual=Number.isFinite(p.start)&&Number.isFinite(p.end)&&p.end>=p.start?p.end-p.start:null;
 const skipped=p.events.filter((e,i)=>i>p.startIdx&&i<p.endIdx&&e.t===null).length;
 const unknown=p.events.filter((e,i)=>i>=p.startIdx&&i<=p.endIdx&&(e.status==='uncertain'||e.status==='approx'||e.status==='unconfirmed')).length;
 const cells=[['מתוכנן',fmtDuration(total)],['בפועל',fmtDuration(actual)],['הפרש',total!==null&&actual!==null?signedTime(actual-total):'—'],['נקודות לבדיקה',String(unknown+skipped)]];
 $nav('navSummary').innerHTML=cells.map(c=>`<div class="navMetric"><span>${c[0]}</span><b dir="ltr">${c[1]}</b></div>`).join('');
 const alerts=[];
 if(p.sourceData.origin==='gps-auto')alerts.push('תוכנית שנבנתה מה־GPS לפי רצף הנקודות שאישרת.');
 if(p.sourceData.continuity?.missingBefore||p.sourceData.continuity?.missingAfter)alerts.push('מקטע חלקי לצד הפסקת GPS ארוכה. לא ידוע אם התרחש מעבר ניווט או נחיתה בזמן החסר.');
 if(p.startIdx>p.endIdx)alerts.push('התוכנית כוללת רק שדות תעופה בקצותיה, ללא נקודת ניווט למדידה.');
 if(!hasRealTimes)alerts.push('אין חותמות זמן אמיתיות בהקלטה; תחקור הזמנים אינו תקף.');
 if(!Number.isFinite(p.start)||!Number.isFinite(p.end))alerts.push('לא זוהה גבול ניווט מלא. אפשר להגדיר אותו ידנית.');
 if(skipped)alerts.push(skipped+' נקודות ללא מעבר מזוהה.');
 $nav('navMessage').textContent=lastOrderNotice+(alerts.length?alerts.join(' '):plans.length+' תוכניות טעונות · לחץ על תוכנית לצפייה בזמנים ובסטיות.');
 renderDrawer();updateCurrent();
}
function statusHTML(e){
 const map={matched:['זוהה','ok'],uncertain:['דורש בדיקה','warn'],skipped:['לא זוהה / דולג','skip'],manual:['ידני','manual'],shared:['משותף','manual'],unconfirmed:['חליפה חוזרת לא זוהתה','warn'],approx:['קרבה בלבד','warn'],
  outsideDeparture:['שדה המראה · לא נכלל','outside'],outsideArrival:['שדה נחיתה · לא נכלל','outside']};
 const [label,cls]=map[e?.status]||['לא ידוע','skip'];
 return `<span class="navState ${cls}">${label}</span>`;
}
// An endpoint can reference the same *waypoint* in consecutive plans without
// referring to the same *passage*. Make the distinction explicit and editable.
function boundaryPair(plan,wpIndex){
 const n=plans.indexOf(plan);if(n<0)return null;
 let left,right;
 if(wpIndex===plan.endIdx && n+1<plans.length){left=plan;right=plans[n+1];}
 else if(wpIndex===plan.startIdx && n>0){left=plans[n-1];right=plan;}
 else return null;
 const a=left.wps[left.endIdx],b=right.wps[right.startIdx];
 if(!a||!b||a.name!==b.name||hav(a.lat,a.lng,b.lat,b.lng)/NMI>=.05)return null;
 return {left,right,leftIdx:left.endIdx,rightIdx:right.startIdx};
}
function boundaryIsLinked(pair){
 if(pair.right.boundaryMode==='linked')return true;
 if(pair.right.boundaryMode==='separate')return false;
 const a=pair.left.events[pair.leftIdx],b=pair.right.events[pair.rightIdx];
 return Number.isFinite(a?.t)&&Number.isFinite(b?.t) &&
  Math.abs(a.t-b.t)<1000 && (b.status==='shared'||b.status==='manual');
}
function updateBoundaryMode(pair,join,preferredTime){
 const {left,right,leftIdx,rightIdx}=pair;
 if(join){
  const t=Number.isFinite(preferredTime)?preferredTime:
   (Number.isFinite(left.events[leftIdx]?.t)?left.events[leftIdx].t:right.events[rightIdx]?.t);
  if(!Number.isFinite(t))return false;
  left.overrides[leftIdx]={type:'manual',t};
  right.overrides[rightIdx]={type:'manual',t};
  right.boundaryMode='linked';
 }else{
  // Pin the outbound passage as-is, otherwise a subsequent match could
  // silently reattach it to an edited arrival when it was explicitly split.
  const t=right.events[rightIdx]?.t;
  if(Number.isFinite(t))right.overrides[rightIdx]={type:'manual',t};
  right.boundaryMode='separate';
 }
 return true;
}
function applyManualPassage(plan,index,time){
 const pair=boundaryPair(plan,index);
 const together=pair&&boundaryIsLinked(pair);
 plan.overrides[index]={type:'manual',t:time};
 if(together)updateBoundaryMode(pair,true,time);
}
function editPassageDistance(){
 if(!pendingTimeEdit)return null;
 const wp=pendingTimeEdit.plan.wps[pendingTimeEdit.index],pos=currentState(at);
 return hav(pos.lat,pos.lon,wp.lat,wp.lng)/NMI;
}
function editBannerHTML(){
 if(!pendingTimeEdit)return '';
 const p=pendingTimeEdit.plan,wp=p.wps[pendingTimeEdit.index];
 return `<div class="navEditBanner" id="navEditBanner" role="status">
  <div><strong>בחירת זמן חליפה: ${htmlesc(wp.name)}</strong>
   <small>תוכנית ${htmlesc(p.wps[0].name)} → ${htmlesc(p.wps.at(-1).name)} · הזז את הסליידר ובחר את הרגע הרצוי.</small>
   <small id="navEditDistance"></small></div>
  <b id="navEditClock" dir="ltr">${fmtClock(at)}</b>
  <div class="navEditActions"><button class="primary" data-action="confirm-time">✓ קבע זמן</button><button data-action="cancel-time">ביטול</button></div>
 </div>`;
}
function refreshEditClock(){
 const clock=$nav('navEditClock');if(clock)clock.textContent=fmtClock(at);
 const distance=$nav('navEditDistance');if(distance){
  const nm=editPassageDistance();
  distance.textContent=Number.isFinite(nm)?`מרחק מהנקודה בזמן הנבחר: ${fmt(nm)} NM${nm>2.5?' · המעבר רחוק מהנקודה, בדוק את הבחירה':''}`:'';
 }
}
function renderDrawer(){
 const p=plans[activePlan];if(!p)return;
 const start=p.start,end=p.end;
 $nav('navDrawerSubtitle').textContent=`${Math.max(0,p.endIdx-p.startIdx)} לגים נמדדים · התחלה ${p.wps[p.startIdx]?.name||'—'} ${fmtClock(start)} · סיום ${p.wps[p.endIdx]?.name||'—'} ${fmtClock(end)}`;
 // Persist expanded rows through manual corrections and automatic re-matching.
 const expanded=new Set([...$nav('navDrawerBody').querySelectorAll('.navLegCard[open]')].map(e=>e.dataset.idx));
 let html=editBannerHTML()+'<p class="navTip">לחץ על נקודה לפתיחת פירוט ותיקון. כדי לתקן זמן: בחר נקודה, הזז את הנגן ואשר. צהוב = מעבר לבדיקה.</p>';
 html+='<div class="navLegList">';
 for(const r of p.rows){
  const e=r.event,alt=r.samples,dist=e.t!==null?fmt(e.distNm)+' NM':'—';
  const delta=r.deltaCum!==null?signedTime(r.deltaCum):'—';
  const deltaClass=r.deltaCum!==null&&(r.deltaCum>15000?'behind':r.deltaCum< -15000?'ahead':'even');
  const label=r.outside?(r.i<p.startIdx?'שדה המראה — מחוץ לניווט':'שדה נחיתה — מחוץ לניווט')
   :r.isStart?'תחילת מדידת הזמנים · 00:00':`${htmlesc(p.wps[r.i-1].name)} → ${htmlesc(r.wp.name)}`;
  const name=htmlesc(r.wp.name);
  html+=`<details class="navLegCard ${e.status==='uncertain'||e.status==='approx'?'needsReview':''}" data-idx="${r.i}" ${expanded.has(String(r.i))?'open':''}>
   <summary class="navLegHead"><span class="navLegTitle"><strong>${name}</strong><small>${label}</small></span>
    <span class="navPassage">${fmtClock(e.t)}<small>שעת מעבר</small></span>
    <span class="navLegStatus">${statusHTML(e)}</span><span class="navChevron">⌄</span></summary>
   <div class="navLegBody">
    ${r.outside?'<p class="navMinor">שדה תעופה בפתח או בסוף התוכנית: מוצג בהקלטה אך אינו נכלל בחישובי הניווט.</p>':`
    <div class="navLegStats">
     <div><span>זמן לג בתכנון</span><b dir="ltr">${r.timedLeg?fmtDuration(r.plannedLeg):'00:00:00'}</b></div>
     <div><span>זמן לג בפועל</span><b dir="ltr">${r.timedLeg?fmtDuration(r.actualLeg):'00:00:00'}</b></div>
     <div><span>הפרש לג</span><b dir="ltr">${r.timedLeg?signedTime(r.deltaLeg):'—'}</b></div>
     <div><span>מצטבר בתכנון</span><b dir="ltr">${fmtDuration(r.plannedCum)}</b></div>
     <div><span>מצטבר בפועל</span><b dir="ltr">${fmtDuration(r.accum)}</b></div>
     <div><span>הפרש מצטבר</span><b class="${deltaClass}" dir="ltr">${delta}</b></div>
    </div>
    ${r.gapInLeg?'<p class="navMerged">קטיעה בהקלטת GPS — לא ניתן למדוד את זמן הלג מההקלטה.</p>':''}
    ${r.merged?`<p class="navMerged">קטע משולב מ־${htmlesc(r.merged.from)}: ${fmtDuration(r.merged.actual)} בפועל מול ${fmtDuration(r.merged.planned)} בתכנון (${r.merged.planned!==null?signedTime(r.merged.actual-r.merged.planned):'—'})</p>`:''}
    <div class="navDetailGrid">
     <div><span>דקירה</span><b>${dist}</b></div><div><span>לג מתוכנן</span><b>${fmt(r.dist)} NM</b></div>
     <div><span>XTE ממוצע / מרבי · ${alt?.xteSource==='published'?'תוואי GIS':publishedMode()?'קו ישר (ללא נתיב GIS)':'קו ישר מתוכנן'}</span><b>${alt?fmtDeviation(alt.xteAvg)+' / '+fmtDeviation(alt.xteMax):'—'}</b></div>
     <div><span>גובה לג ${r.altitudeInferred?'משוער לפי הביצוע':'מתוכנן'}</span><b>${r.altTarget??'—'} ft</b></div>
     <div><span>${window.replayAltitudeLabel||'גובה GPS'} חציוני</span><b>${alt?.altMedian!==null&&alt?Math.round(alt.altMedian):'—'} ft</b></div>
     <div><span>${window.replayAltitudeLabel||'גובה GPS'} במעבר</span><b>${r.actualAlt!==null?Math.round(r.actualAlt):'—'} ft</b></div>
    </div>
    <div class="navRowActions"><button data-action="seek" data-idx="${r.i}" ${!Number.isFinite(e.t)?'disabled':''}>▶ עבור לשעת המעבר</button><button class="primary" data-action="set" data-idx="${r.i}">✎ בחר זמן בנגן</button>${r.i>p.startIdx&&r.i<p.endIdx?`<button data-action="skip" data-idx="${r.i}">סמן כדולג</button>`:''}<button data-action="reset" data-idx="${r.i}">↺ איפוס אוטומטי</button></div>
    ${boundaryPair(p,r.i)?(()=>{const pair=boundaryPair(p,r.i),linked=boundaryIsLinked(pair);
      return `<div class="navBoundaryControl"><span>${linked?'🔗 חליפה משותפת — שינוי זמן יעדכן את שני הניווטים':'שתי חליפות נפרדות — לכל ניווט זמן משלו'}</span><button data-action="boundary" data-idx="${r.i}">${linked?'נתק חליפות':'קשר חליפה משותפת'}</button></div>`;})():''}
    `}
   </div></details>`;
 }
 html+='</div>';
 html+='<p class="navNote">זמן התכנון מחושב מהמרחק המתוכנן ומהמהירות שהוגדרה בתוכנית (ללא תיקון רוח/TAS). שדה המראה ונחיתה מזוהים לפי טבלת נקודות ARP, ללא מיפוי גבולות CTR. ערכי הגובה מוצגים לפי מקור ההקלטה: GPS בקובצי GPX/JSON ו־PALT בקובצי MyFlightbook CSV. תוויות המעבר הן זיהוי אלגוריתמי, לא ציון לטייס.</p>';
 $nav('navDrawerBody').innerHTML=html;
}

// Keep the compact leg readout visible even when the full navigation panel is closed.
// Completed-leg figures are taken from the identified passage times, not an
// extrapolation of the aircraft's current position part-way through the leg.
function updateLiveStrip(data){
 const put=(id,value)=>{$nav(id).textContent=value;};
 put('navLivePlan',data.plan||'ניווט');
 put('navLiveLeg',data.leg||'אין לג פעיל');
 put('navLiveNote',data.note||'');
 put('navLivePlanned',fmtDuration(data.planned??null));
 put('navLiveActual',fmtDuration(data.actual??null));
 put('navLiveDelta',signedTime(data.delta??null));
 put('navDeviationNow',fmtDeviationCompact(data.deviation));
 put('navDeviationAverage',fmtDeviationCompact(data.stats?.xteAvg));
 put('navDeviationMax',fmtDeviationCompact(data.stats?.xteMax));
 const published=publishedMode();
 const exceeds=published&&!data.noRoute&&Number.isFinite(data.deviation)&&data.deviation*1.852>1;
 $nav('navDeviationNow').className=exceeds?'navDeviationOver':'';
 put('navDeviationSource',published?
  (data.noRoute?'אין נתיב CVFR מפורסם · סטייה מהקו הישר ללא הדגשת חריגה':
   'תוואי CVFR · מרחק מקו המרכז (±1 ק״מ לייחוס תחקור)'):
  'קו ישר בין נקודות התוכנית');
 $nav('navLiveDelta').className=data.delta===null||!Number.isFinite(data.delta)?'':data.delta>0?'navLate':data.delta<0?'navEarly':'navOnTime';
}
function planIndexForTime(t){
 // Shared boundary (e.g. AFULA in two plans) belongs to the NEW navigation.
 // Do not switch during gaps, where neither navigation is active.
 let chosen=-1;
 for(let i=0;i<plans.length;i++){
  const p=plans[i];
  if(Number.isFinite(p.start)&&Number.isFinite(p.end)&&p.start<=t&&t<=p.end){
   if(chosen===-1||p.start>=plans[chosen].start)chosen=i;
  }
 }
 return chosen;
}
function autoSelectPlanAtTime(t){
 const idx=replayNavigationContext(t).planIndex;
 if(!pendingTimeEdit && idx>=0 && idx!==activePlan){activePlan=idx;renderAll();queueDraw();}
 return idx;
}
function updateCurrent(){
 const box=$nav('navNow'),p=plans[activePlan];
 if(!p){
  box.textContent='אין תוכניות ניווט טעונות.';
  updateLiveStrip({leg:'אין תוכניות ניווט',note:'חשב נתיב מה־GPS או הוסף תוכנית כדי לתחקר לגים'});
  return;
 }
 const t=at;
 // Revalidate cached leg statistics against the active source. This also
 // covers restored sessions and CVFR references loaded after the flight.
 const mode=publishedMode()?'published':'planned';
 if(p.deviationMode!==mode)computeMetrics(p,planPrefix(p));
 const context=replayNavigationContext(t),selected=context.planIndex;
 const planLabel=`ניווט ${activePlan+1}/${plans.length}`;
 if(context.kind==='gap' || context.kind==='unresolved'){
  const text=context.kind==='gap'?'GPS חסר · אין נתוני מיקום':'מעבר ניווט לא פתור לאחר קטיעת GPS';
  box.textContent=text+' · אין לג מדיד';
  updateLiveStrip({plan:'GPS לא רציף',leg:text,note:'זמן המעבר אינו ידוע; אפשר לתקן אותו ידנית בתחקור'});
  return;
 }
 if(context.kind==='spatial'){
  const sp=plans[context.planIndex];
  const label=sp.wps[context.from].name+' → '+sp.wps[context.to].name;
  const planned=sp.legs[context.from]?.plannedMs??null;
  const pos=currentState(t);
  const deviation=deviationAtPosition(pos,sp,context.from,context.to);
  updateLiveStrip({plan:`ניווט ${context.planIndex+1}/${plans.length}`,leg:label,
   note:'זוהה לפי מיקום בלבד · זמן לג לא ניתן למדידה',planned,
   deviation,noRoute:publishedMode()&&!matchingCvfrRoutes(sp,context.from,context.to)});
  box.textContent=label+' · הזדהות לפי GPS שחזר, ללא שעת חליפה משוחזרת';
  return;
 }
 if(selected<0){
  const anyStarts=plans.map(q=>q.start).filter(Number.isFinite);
  const before=anyStarts.length&&t<Math.min(...anyStarts);
  const after=anyStarts.length&&t>Math.max(...plans.map(q=>q.end).filter(Number.isFinite));
  const msg=before?'לפני תחילת הניווט':after?'אחרי סיום הניווטים':'בין ניווטים · אין לג פעיל';
  box.textContent=msg+' (לא נכלל בחישוב).';
  updateLiveStrip({plan:before?'לפני הניווט':after?'לאחר הניווט':'בין ניווטים',leg:msg,
   note:'זמני הלגים יופיעו כאשר הנגן יגיע לניווט מתוכנן'});
  return;
 }
 if(selected!==activePlan){
  // A manual plan selection is kept until the next seek/playback movement.
  box.textContent='הזז את הסליידר אל טווח הניווט שנבחר כדי להציג את הלג הפעיל.';
  updateLiveStrip({plan:planLabel,leg:'התוכנית אינה בטווח הזמן הנוכחי',note:'הסליידר מסנכרן את הניווט באופן אוטומטי'});
  return;
 }
 if(!Number.isFinite(p.start)||!Number.isFinite(p.end)){
  box.textContent='לא ניתן לזהות גבולות זמן — השתמש בתחקור הלגים לתיקון ידני.';
  updateLiveStrip({plan:planLabel,leg:'לא זוהו גבולות ניווט',note:'אפשר לתקן את זמני המעבר בתחקור הלגים'});
  return;
 }
 const visits=p.events.map((event,i)=>({i,t:event.t})).filter(e=>e.i>=p.startIdx&&e.i<=p.endIdx&&Number.isFinite(e.t));
 // At the final waypoint, retain the last completed leg instead of displaying
 // a fictitious zero-length "AFULA → AFULA" leg.
 let current=-1;
 for(let j=0;j<visits.length-1;j++){
  if(t>=visits[j].t&&t<visits[j+1].t){current=j;break;}
 }
 if(current===-1&&visits.length>=2&&t>=visits.at(-1).t)current=visits.length-2;
 if(current<0){
  box.textContent='הניווט פעיל; לא זוהה לג עם שתי נקודות מעבר.';
  updateLiveStrip({plan:planLabel,leg:'אין לג מדיד',note:'בדוק נקודות שדולגו או זמני מעבר לא מזוהים'});
  return;
 }
 const from=visits[current],to=visits[current+1],row=p.rows[to.i];
 const combined=to.i>from.i+1;
 const planned=combined?row?.merged?.planned??(p.plannedValid?planPrefix(p)[to.i]-planPrefix(p)[from.i]:null):row?.plannedLeg??null;
 const gapInLeg=crossesRecordingGap(from.t,to.t)&&!(p.events[from.i]?.status==='manual'||p.events[to.i]?.status==='manual');
 const actual=gapInLeg?null:to.t-from.t;
 const delta=planned===null||actual===null?null:actual-planned;
 const label=p.wps[from.i].name+' → '+p.wps[to.i].name;
 const finalLeg=t>=p.end;
 const description=gapInLeg?'GPS חסר במהלך הלג · זמן לא ניתן למדידה':combined?'קטע משולב · נקודות ביניים ללא מעבר מזוהה':finalLeg?'לג אחרון · הסתיים':'זמן הלג המלא, לפי מעברי הנקודות';
 const pos=currentState(t),alt=Number.isFinite(pos.alt)?Math.round(pos.alt*FT):null;
 const deviation=deviationAtPosition(pos,p,from.i,to.i);
 const stats=combined?windowStats(from.t,to.t,p.wps[from.i],p.wps[to.i],
  p.wps.slice(from.i,to.i+1)):row?.samples??null;
 updateLiveStrip({plan:planLabel,leg:label,note:description,planned,actual,delta,
  deviation,stats,noRoute:publishedMode()&&!matchingCvfrRoutes(p,from.i,to.i)});
 box.textContent=`${label}${combined?' (קטע משולב)':''} · סטייה מהנתיב ${fmtDeviation(deviation)} · ${window.replayAltitudeLabel||'גובה GPS'} ${alt??'—'} ft / מתוכנן ${p.legs[from.i]?.alt??'—'} ft`;
}
// Called on every timeline seek or playback tick from the shared replay player.
// Expose only the current, identified NavAid leg(s) to the optional
// published-CVFR comparison. Missing GPS or ambiguous plan boundaries return null.
window.navPublishedContextAtTime=t=>{
 const state=replayNavigationContext(t);
 if(state.kind==='gap'||state.kind==='unresolved'||state.planIndex<0)return null;
 const p=plans[state.planIndex];if(!p)return null;
 let from,to,fromTime=null,toTime=null;
 if(state.kind==='spatial'){from=state.from;to=state.to;}
 else{
  const visits=p.events.map((e,i)=>({i,t:e.t})).filter(e=>
   e.i>=p.startIdx&&e.i<=p.endIdx&&Number.isFinite(e.t));
  let position=visits.findIndex((e,j)=>j<visits.length-1&&t>=e.t&&t<visits[j+1].t);
  if(position<0&&visits.length>=2&&t>=visits.at(-1).t)position=visits.length-2;
  if(position<0)return null;
  from=visits[position].i;to=visits[position+1].i;
  fromTime=visits[position].t;toTime=visits[position+1].t;
 }
 if(!Number.isInteger(from)||!Number.isInteger(to)||from>=to)return null;
 const legs=[];
 for(let i=from;i<to;i++)legs.push({a:p.wps[i].name,b:p.wps[i+1].name});
 return {label:p.wps[from].name+' → '+p.wps[to].name,legs,fromTime,toTime,
  approximate:state.kind==='spatial'};
};
window.navOnReplayTimeChange=t=>{autoSelectPlanAtTime(t);updateCurrent();refreshEditClock();};
// Recalculate only deviation/altitude summaries from the existing passage times.
// Switching source never changes manual edits, crossings, leg times or plans.
window.navRecalculateDeviationMetrics=()=>{
 for(const p of plans)computeMetrics(p,planPrefix(p));
 if(!$nav('navDrawer').hidden)renderDrawer();
 updateCurrent();queueDraw();
};

function navDrawOverlay(){
 if(!$nav('showPlannedRoute').checked||!plans.length)return;
 ctx.save();
 for(let j=0;j<plans.length;j++){
  const p=plans[j],color=COLORS[j%COLORS.length];
  ctx.lineWidth=j===activePlan?3.4:2;ctx.strokeStyle=color;ctx.globalAlpha=j===activePlan?.95:.5;
  ctx.setLineDash(j===activePlan?[8,5]:[4,8]);ctx.beginPath();
  p.wps.forEach((w,i)=>{const q=project(w.lat,w.lng);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y)});ctx.stroke();ctx.setLineDash([]);
  for(let i=0;i<p.wps.length;i++){
   const w=p.wps[i],q=project(w.lat,w.lng),e=p.events[i];
   if(q.x<-60||q.x>dispW+60||q.y<-60||q.y>dispH+60)continue;
   ctx.globalAlpha=j===activePlan?1:.7;
   ctx.beginPath();ctx.arc(q.x,q.y,j===activePlan?6:4,0,Math.PI*2);
   ctx.fillStyle=e?.status?.startsWith('outside')?'#8097a9':e?.t===null?'#fd8296':color;ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#092239';ctx.stroke();
   if(j===activePlan && $('showNames').checked){ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.textBaseline='bottom';const label=w.name;
    const width=Math.ceil(ctx.measureText(label).width)+10;ctx.fillStyle='rgba(10,28,46,.85)';ctx.fillRect(q.x-width/2,q.y-30,width,18);
    ctx.fillStyle='#fff';ctx.fillText(label,q.x,q.y-15);
   }
  }
 }
 ctx.restore();
}
function setError(message){$nav('navMessage').textContent=message;}
function navApplyFlight(data){
 pendingTimeEdit=null;
 autoNavProposal=null;$nav('autoNavRoute').value='';$nav('autoNavStatus').textContent='';updateAutoNavContinuity();
 // Sample plans must not contaminate analysis of an imported GPS recording.
 if(demoPlansLoaded && data && data.title!=='הדגמת ניווט · LLHA–AFULA–GILAM'){
  plans.splice(0,plans.length);activePlan=0;demoPlansLoaded=false;
 }
 for(const p of plans)p.overrides={};recompute();
}
function navMaybeImportPlan(content,name){
 let data;try{data=JSON.parse(content)}catch{return false;}
 if(!data||!Array.isArray(data.waypoints)||!Array.isArray(data.legs))return false;
 addPlan(data,name);return true;
}
// Shared browser-only drag/drop import entrypoints.
window.navValidatePlanData=(data,name)=>navPlanFromJSON(data,name);
window.navImportPlanData=(data,name)=>addPlan(data,name);
window.navClearPlans=()=>{
 pendingTimeEdit=null;plans.splice(0,plans.length);activePlan=0;demoPlansLoaded=false;
 renderAll();queueDraw();
};
window.navDrawOverlay=navDrawOverlay;
// Persist original NavAid inputs and waypoint overrides, never calculated rows.
window.navGetSavedPlans=()=>({plans:plans.map(p=>({name:p.name,data:p.sourceData,overrides:p.overrides,boundaryMode:p.boundaryMode||'auto'})),
 activeName:plans[activePlan]?.name||null,demo:demoPlansLoaded});
window.navRestoreSavedPlans=state=>{
 pendingTimeEdit=null;
 if(!state||!Array.isArray(state.plans)||state.plans.length>12)throw Error('חבילת תוכניות אינה תקינה.');
 plans.splice(0,plans.length);activePlan=0;demoPlansLoaded=false;
 for(const entry of state.plans){
   const p=navPlanFromJSON(entry.data,entry.name);
   if(entry.overrides&&typeof entry.overrides==='object')for(const [key,value] of Object.entries(entry.overrides)){
     const i=Number(key);
     if(!Number.isInteger(i)||i<p.startIdx||i>p.endIdx||!value||typeof value!=='object')continue;
     if(value.type==='skip'&&i>p.startIdx&&i<p.endIdx)p.overrides[i]={type:'skip'};
     if(value.type==='manual'&&Number.isFinite(value.t))p.overrides[i]={type:'manual',t:value.t};
   }
   if(['auto','linked','separate'].includes(entry.boundaryMode))p.boundaryMode=entry.boundaryMode;
   plans.push(p);
 }
 demoPlansLoaded=Boolean(state.demo);
 recompute();
 const match=plans.findIndex(p=>p.name===state.activeName);if(match>=0)activePlan=match;
 renderAll();queueDraw();
};
window.navApplyFlight=navApplyFlight;
window.navMaybeImportPlan=navMaybeImportPlan;
function selectPlanFromMenu(index){
 pendingTimeEdit=null;
 activePlan=index;
 const p=plans[activePlan];
 if(p&&Number.isFinite(p.start))setTime(p.start);
 renderAll();queueDraw();window.workspaceNotifyChange?.();
}
$nav('navPlanSelect').addEventListener('change',e=>selectPlanFromMenu(Number(e.target.value)));
$nav('addNavPlans').onclick=()=>$nav('navPlanFiles').click();
$nav('navPlanFiles').addEventListener('change',async e=>{
 const files=Array.from(e.target.files||[]);let count=0,errors=[];
 for(const file of files){try{if(file.size>3*1024*1024)throw Error('קובץ גדול מדי');addPlan(JSON.parse(await file.text()),file.name);count++}catch(err){errors.push(file.name+': '+err.message)}}
 e.target.value='';if(errors.length)setError('שגיאות: '+errors.join(' · '));else if(count)setError('נוספו '+count+' תוכניות. '+(hasRealTimes?'הסדר נקבע לפי ההקלטה, ללא תלות בסדר הקבצים.':'הסדר יחושב לאחר טעינת הקלטה עם שעות GPS.'));
});
function updateAutoNavContinuity(){
 const gaps=FlightAutoNav.discontinuities(TRACK),notice=$nav('autoNavGapNotice');
 notice.hidden=!gaps.length;
 notice.textContent=gaps.length?'אי־המשכיות בהקלטה: '+gaps.map(g=>{
  const seconds=Math.round(g.duration/1000),clock=t=>new Date(t).toISOString().slice(11,19);
  return Math.floor(seconds/60)+' דקות ו־'+seconds%60+' שניות ('+clock(g.before)+'–'+clock(g.after)+' UTC)';
 }).join(' · ')+'. ייתכן שבזמן החסר היו נקודות נוספות, נחיתה או ניווט אחר. ההצעה תופרד למקטעים חלקיים לפני ואחרי הפער; יש לבדוק ולהשלים את התכנון ידנית.':'';
}
let autoNavProposal=null;
function autoNavReady(){
 if(!activeFlightSource||activeFlightSource.title==='הדגמת ניווט · LLHA–AFULA–GILAM')throw Error('יש לטעון הקלטת GPS משלך תחילה.');
 if(!FlightCVFRNetwork.routes.length)throw Error('שכבת GIS עדיין לא נטענה. נסה שוב לאחר הטעינה.');
}
$nav('autoNavSuggest').onclick=()=>{
 const status=$nav('autoNavStatus');
 try{
  autoNavReady();
  const result=FlightAutoNav.suggest(TRACK,POINTS,FlightCVFRNetwork);
  autoNavProposal=result;
  $nav('autoNavRoute').value=result.routes.map(r=>r.codes.join(' ')).join('\n');
  status.textContent='זוהו '+result.routes.length+(result.discontinuities.length?' מקטעים להצעה, כולל מקטעים חלקיים לצד GPS חסר. אין זו קביעה על מספר הניווטים שבוצעו.':' ניווטים.')+' כל שורה היא מקטע נפרד; אפשר לערוך את הנקודות והחלוקה.'+
   (result.airports.some(a=>a.kind==='approach')?' זוהתה גישה ללא עצירה ודאית — יש לבדוק את הפיצול.':'')+
   (result.disconnected?' '+result.disconnected+' קטעים ללא חיבור GIS ישיר; יחושבו בקו ישר.':'')+
   (result.gaps?' קיימות הפסקות GPS; לא הושלמו נקודות ביניהן.':'')+
   (result.ambiguous?' יש נקודות סמוכות בזמן שהזיהוי שלהן אינו חד־משמעי.':'');
 }catch(e){status.textContent=e.message;}
};
$nav('autoNavCreate').onclick=()=>{
 const status=$nav('autoNavStatus');
 try{
  autoNavReady();
  const rows=$nav('autoNavRoute').value.trim().toUpperCase().split(/\n+/).filter(s=>s.trim());
  if(!rows.length)throw Error('יש להזין רצף נקודות לכל ניווט, בשורה נפרדת.');
  const entries=rows.map((line,i)=>{
   const codes=line.trim().split(/[\s,;→>–—-]+/).filter(Boolean);
   const raw=FlightAutoNav.build(codes,POINTS,FlightCVFRNetwork,$nav('autoNavSpeed').value);
   const proposal=autoNavProposal?.routes.length===rows.length?autoNavProposal.routes[i]:null;
   if(proposal&&codes[0]===proposal.codes[0]&&codes.at(-1)===proposal.codes.at(-1)){
    raw.autoWindow={start:proposal.start,end:proposal.end};
    if(proposal.missingBefore||proposal.missingAfter)raw.continuity={missingBefore:proposal.missingBefore,missingAfter:proposal.missingAfter};
   }
   return {raw,name:'ניווט מה־GPS · '+codes[0]+'–'+codes.at(-1)};
  });
  replaceAutoPlans(entries);
  const direct=entries.reduce((n,e)=>n+e.raw.legs.slice(isListedAerodrome(e.raw.waypoints[0])?1:0,isListedAerodrome(e.raw.waypoints.at(-1))?e.raw.legs.length-1:e.raw.legs.length).filter(l=>l.distanceSource==='direct').length,0);
  status.textContent='התוכניות הקיימות הוחלפו ב־'+entries.length+' תוכניות לתחקור. '+(direct?direct+' קטעים ללא נתיב GIS מחושבים בקו ישר. ':'')+'אפשר לתקן זמני מעבר בתחקור הלגים ולשמור או לייצא את התוכניות עם התחקיר.';
 }catch(e){status.textContent=e.message;}
};
$nav('removeNavPlan').onclick=()=>{if(!plans.length)return;plans.splice(activePlan,1);activePlan=Math.max(0,Math.min(activePlan,plans.length-1));recompute()};
$nav('showPlannedRoute').onchange=()=>{queueDraw();window.workspaceNotifyChange?.();};
function setDrawerOpen(open){
 if(!open)pendingTimeEdit=null;
 $nav('navDrawer').hidden=!open;
 $nav('navDrawer').closest('.view').classList.toggle('is-split',open);
 $nav('openNavDetails').setAttribute('aria-expanded',String(open));
 if(open)renderDrawer();
 requestAnimationFrame(()=>{resize();queueDraw();});
}
$nav('openNavDetails').onclick=()=>setDrawerOpen(true);
$nav('closeNavDetails').onclick=()=>setDrawerOpen(false);
$nav('navDrawerPlanSelect').addEventListener('change',e=>selectPlanFromMenu(Number(e.target.value)));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$nav('navDrawer').hidden)setDrawerOpen(false)});
$nav('navDrawerBody').addEventListener('click',e=>{
 const btn=e.target.closest('button[data-action]');if(!btn)return;
 const action=btn.dataset.action;
 if(action==='cancel-time'){
  pendingTimeEdit=null;autoSelectPlanAtTime(at);renderAll();return;
 }
 if(action==='confirm-time'){
  if(!pendingTimeEdit)return;
  const {plan,index}=pendingTimeEdit;
  applyManualPassage(plan,index,at);
  pendingTimeEdit=null;
  activePlan=plans.indexOf(plan);
  recompute();return;
 }
 const p=plans[activePlan];if(!p)return;
 const i=Number(btn.dataset.idx);
 if(i<p.startIdx||i>p.endIdx)return;
 if(action==='seek'){
  const t=p.events[i]?.t;
  if(Number.isFinite(t)){
   // Seeking a shared boundary must not immediately replace the selected row.
   const saved=pendingTimeEdit;pendingTimeEdit={plan:p,index:i};
   setTime(t);pendingTimeEdit=saved;refreshEditClock();
  }
  return;
 }
 if(action==='set'){
  if(!hasRealTimes){setError('בקובץ ללא חותמות זמן אי אפשר לקבוע זמנים אמיתיים.');return;}
  pendingTimeEdit={plan:p,index:i};renderDrawer();refreshEditClock();return;
 }
 if(action==='boundary'){
  const pair=boundaryPair(p,i);if(!pair)return;
  if(!updateBoundaryMode(pair,!boundaryIsLinked(pair),p.events[i]?.t)){
   setError('אין שעה מזוהה באף אחת מהחליפות. קבע תחילה זמן ידני.');return;
  }
  pendingTimeEdit=null;recompute();return;
 }
 if(action==='skip')p.overrides[i]={type:'skip'};
 if(action==='reset')delete p.overrides[i];
 pendingTimeEdit=null;
 recompute();
});
// Export all loaded navigation plans; the print preview remains entirely local.
$nav('exportNavPdf').addEventListener('click',()=>{
 const note=$nav('reportMessage');note.textContent='';
 try {
  window.FlightDebriefReport.open({plans,track:TRACK,timeAxis:replayAxis,flightTitle,hasRealTimes,t0,t1});
  note.textContent='הדוח נפתח בחלון חדש. בחר הדפסה / שמירה כ־PDF.';
 } catch(err){note.textContent=err.message||'לא ניתן להכין את הדוח.';}
});
// While the replay is playing, refresh the lightweight live readout without rebuilding the table.
let lastCurrentSecond=-1;
const redraw=()=>{const second=Math.floor(at/1000);if(second!==lastCurrentSecond){lastCurrentSecond=second;updateCurrent()}requestAnimationFrame(redraw)};
requestAnimationFrame(redraw);
// Embedded example plans are route plans only, NOT the user's private GPS track.
const LOCAL_EXAMPLE_PLANS=[{"name":"LLHA → AFULA","data":{"waypoints":[{"lat":32.80833,"lng":35.04278,"name":"LLHA"},{"lat":32.82139,"lng":35.1325,"name":"GILAM"},{"lat":32.82389,"lng":35.15139,"name":"EVLYM"},{"lat":32.86111,"lng":35.2625,"name":"SEGEV"},{"lat":32.85333,"lng":35.41167,"name":"ZALMN"},{"lat":32.69028,"lng":35.42,"name":"TAVOR"},{"lat":32.60361,"lng":35.28194,"name":"AFULA"}],"legs":[{"inboundAltitude":1500,"outboundAltitude":3000,"flightSpeed":90,"outboundSpeed":90,"inLabel":{"a":0,"_m":1,"_default":1},"outLabel":{"a":0,"_m":1,"_default":1},"speedAuto":1,"retSpeedAuto":1,"cumLabel":{"a":0,"_m":1,"_default":1},"cumLabelRet":{"a":0,"_m":1,"_default":1}},{"inboundAltitude":1500,"outboundAltitude":3000,"flightSpeed":90,"outboundSpeed":90,"inLabel":{"a":0,"_m":1,"_default":1},"outLabel":{"a":0,"_m":1,"_default":1},"speedAuto":1,"retSpeedAuto":1,"cumLabel":{"a":0,"_m":1,"_default":1},"cumLabelRet":{"a":0,"_m":1,"_default":1}},{"inboundAltitude":2500,"outboundAltitude":3000,"flightSpeed":90,"outboundSpeed":90,"inLabel":{"a":0,"_m":1,"_default":1},"outLabel":{"a":0,"_m":1,"_default":1},"speedAuto":1,"retSpeedAuto":1,"cumLabel":{"a":0,"_m":1,"_default":1},"cumLabelRet":{"a":0,"_m":1,"_default":1}},{"inboundAltitude":2500,"outboundAltitude":3000,"flightSpeed":90,"outboundSpeed":90,"inLabel":{"a":0,"_m":1,"_default":1},"outLabel":{"a":0,"_m":1,"_default":1},"speedAuto":1,"retSpeedAuto":1,"cumLabel":{"a":0,"_m":1,"_default":1},"cumLabelRet":{"a":0,"_m":1,"_default":1}},{"inboundAltitude":2500,"outboundAltitude":2500,"flightSpeed":90,"outboundSpeed":90,"inLabel":{"a":60.2302119723133,"_m":1,"p":112.441355414893},"outLabel":{"a":0,"_m":1,"_default":1},"speedAuto":1,"retSpeedAuto":1,"cumLabel":{"a":0,"_m":1,"_default":1},"cumLabelRet":{"a":0,"_m":1,"_default":1}},{"inboundAltitude":3000,"outboundAltitude":2500,"flightSpeed":90,"outboundSpeed":90,"inLabel":{"a":0,"_m":1,"_default":1},"outLabel":{"a":0,"_m":1,"_default":1},"speedAuto":1,"retSpeedAuto":1,"cumLabel":{"a":0,"_m":1,"_default":1},"cumLabelRet":{"a":0,"_m":1,"_default":1}}],"notes":[{"lat":32.87942,"lng":35.05064,"text":"שינוי תדר","color":"#fff6aa","shape":"rect","cc":"GILAM","freqName":"PLUTO_EAST","freq":"123.85","freqAuto":true},{"lat":32.58286,"lng":35.3859,"text":"שינוי תדר","color":"#fff6aa","shape":"rect","cc":"AFULA","freqName":"RAMAT_DAVID","freq":"130.50","freqAuto":true}]}},{"name":"AFULA → GILAM","data":{"waypoints":[{"lat":32.60361,"lng":35.28194,"name":"AFULA"},{"lat":32.69028,"lng":35.42,"name":"TAVOR"},{"lat":32.75917,"lng":35.23333,"name":"MOVIL"},{"lat":32.82139,"lng":35.1325,"name":"GILAM"}],"legs":[{"inboundAltitude":2500,"outboundAltitude":3000,"flightSpeed":90,"outboundSpeed":90,"inLabel":{"a":0,"_default":1,"_m":1},"outLabel":{"a":0,"_default":1,"_m":1},"speedAuto":1,"retSpeedAuto":1,"cumLabel":{"a":0,"_default":1,"_m":1},"cumLabelRet":{"a":0,"_default":1,"_m":1}},{"inboundAltitude":3500,"outboundAltitude":3500,"flightSpeed":90,"outboundSpeed":90,"inLabel":{"a":0,"_default":1,"_m":1},"outLabel":{"a":0,"_default":1,"_m":1},"speedAuto":1,"retSpeedAuto":1,"cumLabel":{"a":0,"_default":1,"_m":1},"cumLabelRet":{"a":0,"_default":1,"_m":1}},{"inboundAltitude":3500,"outboundAltitude":3500,"flightSpeed":90,"outboundSpeed":90,"inLabel":{"a":0,"_default":1,"_m":1},"outLabel":{"a":0,"_default":1,"_m":1},"speedAuto":1,"retSpeedAuto":1,"cumLabel":{"a":0,"_default":1,"_m":1},"cumLabelRet":{"a":0,"_default":1,"_m":1}}],"notes":[{"lat":32.60361,"lng":35.37194,"text":"שינוי תדר","color":"#fff6aa","shape":"rect","cc":"AFULA","freqName":"PLUTO_EAST","freq":"123.85","freqAuto":true},{"lat":32.67277,"lng":35.2633,"text":"שינוי תדר","color":"#fff6aa","shape":"rect","cc":"MOVIL","freqName":"PLUTO_EAST","freq":"123.85","freqAuto":true},{"lat":32.73158,"lng":35.1394,"text":"שינוי תדר","color":"#fff6aa","shape":"rect","cc":"GILAM","freqName":"HAIFA","freq":"133.00","freqAuto":true}]}}];
for(const obj of LOCAL_EXAMPLE_PLANS)try{plans.push(navPlanFromJSON(obj.data,obj.name))}catch(e){setError(e.message)}
demoPlansLoaded=true;activePlan=0;
window.navResetDemoPlans=()=>{
 pendingTimeEdit=null;
 plans.splice(0,plans.length);
 for(const obj of LOCAL_EXAMPLE_PLANS)plans.push(navPlanFromJSON(obj.data,obj.name));
 demoPlansLoaded=true;activePlan=0;
};
recompute();
window.debriefDebug={plans,recompute,replayNavigationContext,get recordingGaps(){return recordingGaps},get demoPlansLoaded(){return demoPlansLoaded},get activePlan(){return activePlan},setActivePlan(i){pendingTimeEdit=null;activePlan=i;renderAll()},readBoundary:(p,i)=>{const b=boundaryPair(plans[p],i);return b?{linked:boundaryIsLinked(b),left:b.left.events[b.leftIdx]?.t,right:b.right.events[b.rightIdx]?.t,mode:b.right.boundaryMode||'auto'}:null;},get pendingEdit(){return pendingTimeEdit?{plan:plans.indexOf(pendingTimeEdit.plan),index:pendingTimeEdit.index}:null},readSummary:()=>plans.map(p=>({name:p.name,start:p.start,end:p.end,events:p.events.map((e,i)=>({wp:p.wps[i].name,status:e.status,t:e.t,dNm:e.distNm})),rows:p.rows.map(r=>({wp:r.wp.name,deltaCum:r.deltaCum,actualLeg:r.actualLeg,plannedLeg:r.plannedLeg,merged:r.merged}))}))};
})();
