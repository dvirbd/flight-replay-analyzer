/* Local-only navigation debrief report. The browser's print dialog exports PDF.
   No PDF service, upload, or third-party JavaScript dependency is used. */
'use strict';
window.FlightDebriefReport = (() => {
 const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const finite = value => value !== null && value !== undefined && Number.isFinite(value);
 const duration = value => finite(value) && value >= 0 ? window.FlightDebriefReport.duration(value) : '—';
 const signed = value => finite(value) ? (value >= 0 ? '+' : '−') + duration(Math.abs(value)) : '—';
 const numeric = (value, digits=2) => finite(value) ? Number(value).toFixed(digits) : '—';
 const time = value => finite(value) ? new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(value))+' UTC' : '—';
 const date = value => finite(value) ? new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value)) : '—';
 const statusMap = {matched:'זוהה',uncertain:'דורש בדיקה',skipped:'לא זוהה / דולג',manual:'זמן ידני',shared:'חליפה משותפת',unconfirmed:'חליפה חוזרת לא אושרה',approx:'קרבה בלבד',outsideDeparture:'שדה המראה (לא נמדד)',outsideArrival:'שדה נחיתה (לא נמדד)'};
 const status = entry => statusMap[entry?.status] || 'לא ידוע';
 const direction = (a,b)=>`${a?.name||'—'} → ${b?.name||'—'}`;
 const ico='✈';
 const compact = items => items.filter(v=>v!==null&&v!==undefined);
 const wrapNote = (text) => `<p class="fine">${escapeHtml(text)}</p>`;
 function overview(plans) {
  const content = plans.map((p,i)=>{
   const total=p.plannedValid?p.plannedTotal:null;
   const actual=finite(p.start)&&finite(p.end)&&p.end>=p.start?p.end-p.start:null;
   const review=p.events.filter((e,k)=>k>=p.startIdx&&k<=p.endIdx&&['uncertain','approx','unconfirmed','skipped'].includes(e.status)).length;
   return `<tr><td>${i+1}. <b>${escapeHtml(direction(p.wps[0],p.wps.at(-1)))}</b></td><td>${time(p.start)}</td><td>${time(p.end)}</td><td>${duration(total)}</td><td>${duration(actual)}</td><td class="mono">${signed(finite(total)&&finite(actual)?actual-total:null)}</td><td>${review}</td></tr>`;
  }).join('');
  return `<section class="overview"><h2>סיכום הניווטים</h2><table><thead><tr><th>תוכנית</th><th>תחילה</th><th>סיום</th><th>מתוכנן</th><th>בפועל</th><th>הפרש</th><th>מעברים לבדיקה</th></tr></thead><tbody>${content}</tbody></table></section>`;
 }
 function planTrackSVG(plan, track, timeAxis){
  const W=950,H=260,pad=38,goodTime=finite(plan.start)&&finite(plan.end)&&plan.end>plan.start;
  const allGps=goodTime?track.filter(p=>p.t>=plan.start&&p.t<=plan.end):[];
  const gps=allGps.filter((p,i)=>i===0||i===allGps.length-1||i%Math.max(1,Math.ceil(allGps.length/1500))===0);
  const route=plan.wps;
  const lats=[...route.map(p=>p.lat),...gps.map(p=>p.lat)],lons=[...route.map(p=>p.lng),...gps.map(p=>p.lon)];
  const meanLat=lats.reduce((a,b)=>a+b,0)/Math.max(1,lats.length);
  const cos=Math.max(.1,Math.cos(meanLat*Math.PI/180));
  let loX=Math.min(...lons)*cos,hiX=Math.max(...lons)*cos;
  let loY=Math.min(...lats),hiY=Math.max(...lats);
  const spanX=Math.max(.006,hiX-loX),spanY=Math.max(.006,hiY-loY),gain=Math.min((W-2*pad)/spanX,(H-2*pad)/spanY);
  const cx=(loX+hiX)/2,cy=(loY+hiY)/2;
  const xy=p=>[W/2+(p.lng*cos-cx)*gain,H/2-(p.lat-cy)*gain];
  const path=arr=>arr.map((p,i)=>`${i?'L':'M'}${xy(p)[0].toFixed(1)},${xy(p)[1].toFixed(1)}`).join(' ');
  const plannedPath=path(route);
  let traced='',block=[];
  const flush=()=>{if(block.length>1)traced+=`<path d="${path(block)}" stroke="#008d86" stroke-width="3" fill="none" stroke-linejoin="round" />`;block=[];};
  for(const p of gps){
   const prev=block.at(-1);
   if(prev && (p.segmentStart || p.t-prev.t>=15*60000 || timeAxis?.isCut?.(prev.t,p.t)))flush();
   block.push({lat:p.lat,lng:p.lon,t:p.t});
  }flush();
  const dots=route.map((w,i)=>{const [x,y]=xy(w),alt=i<plan.startIdx||i>plan.endIdx?'#94a3b8':'#eb9d3b';
   const sy=Math.max(16,Math.min(H-6,y-11));
   return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.6" fill="${alt}" stroke="#fff" stroke-width="1.2"/><text x="${x.toFixed(1)}" y="${sy.toFixed(1)}" text-anchor="middle" font-size="11.5" font-family="Arial,sans-serif" stroke="#fff" stroke-width="3" paint-order="stroke" fill="#162c3d">${escapeHtml(w.name)}</text>`;
  }).join('');
  return `<svg class="route-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="תרשים קואורדינטות של נתיב מתוכנן מול GPS"><rect width="${W}" height="${H}" fill="#f7fafc" rx="9"/><path d="${plannedPath}" stroke="#dd8a2d" stroke-width="3" stroke-dasharray="7 5" fill="none" stroke-linecap="round"/>${traced}${dots}<text x="${W-18}" y="21" text-anchor="end" font-size="17" fill="#34465a">N ↑</text></svg>`;
 }
 function altitudeSVG(plan,track,timeAxis){
  const W=950,H=145,left=42,right=18,top=14,bottom=25;
  if(!finite(plan.start)||!finite(plan.end)||plan.end<=plan.start)return '<p class="fine">לא ניתן להציג פרופיל גובה ללא זיהוי גבולות הניווט.</p>';
  const gps=track.filter(p=>p.t>=plan.start&&p.t<=plan.end&&Number.isFinite(p.alt));
  if(!gps.length)return '<p class="fine">אין נתוני גובה זמינים לניווט זה.</p>';
  const start=timeAxis.rawToAxis(plan.start),end=timeAxis.rawToAxis(plan.end);
  const span=Math.max(1,end-start), x=t=>left+(timeAxis.rawToAxis(t)-start)/span*(W-left-right);
  const actual=gps.map(q=>q.alt*3.280839895),targets=plan.legs.slice(plan.startIdx,plan.endIdx).map(l=>l.alt).filter(Number.isFinite);
  let lo=Math.min(...actual,...targets),hi=Math.max(...actual,...targets);
  const extra=Math.max(100,(hi-lo)*.15);lo-=extra;hi+=extra;
  const y=a=>top+(hi-a)/(hi-lo)*(H-top-bottom);
  let trackPaths='',block=[];
  const flush=()=>{if(block.length>1)trackPaths+=`<path d="${block.map((p,i)=>(i?'L':'M')+x(p.t).toFixed(1)+','+y(p.alt*3.280839895).toFixed(1)).join(' ')}" fill="none" stroke="#007f85" stroke-width="2.1"/>`;block=[];};
  for(const q of gps){const prev=block.at(-1);if(prev&&(q.segmentStart||timeAxis.isCut(prev.t,q.t)))flush();block.push(q);}flush();
  let targetsSvg='';
  for(let i=plan.startIdx;i<plan.endIdx;i++){
   const a=plan.events[i]?.t,b=plan.events[i+1]?.t,alt=plan.legs[i]?.alt;
   if(finite(a)&&finite(b)&&finite(alt)&&b>a)targetsSvg+=`<path d="M${x(a).toFixed(1)},${y(alt).toFixed(1)} L${x(b).toFixed(1)},${y(alt).toFixed(1)}" stroke="#cf801c" stroke-width="2" stroke-dasharray="6 5" fill="none"/>`;
  }
  const ticks=[lo,(lo+hi)/2,hi].map(v=>`<text x="${left-8}" y="${y(v).toFixed(1)}" text-anchor="end" font-size="10" fill="#64748b">${Math.round(v)}</text>`).join('');
  return `<svg class="alt-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(window.replayAltitudeLabel||'גובה GPS')} מול גובה מתוכנן"><rect width="${W}" height="${H}" fill="#f7fafc" rx="9"/><path d="M${left},${top}V${H-bottom}H${W-right}" fill="none" stroke="#94a3b8"/>${ticks}${targetsSvg}${trackPaths}<text x="${left+4}" y="${H-6}" font-size="11" fill="#64748b" text-anchor="start">${escapeHtml(window.replayAltitudeLabel||'גובה GPS')} (ft) · UTC</text></svg>`;
 }
 function planSection(p,index,track,timeAxis){
  const total=p.plannedValid?p.plannedTotal:null;
  const actual=finite(p.start)&&finite(p.end)&&p.end>=p.start?p.end-p.start:null;
  const rows=p.rows.filter(r=>!r.outside);
  const basic=rows.map(r=>{const event=r.event,leg=r.timedLeg;
   return `<tr><td><b>${escapeHtml(r.wp.name)}</b></td><td>${escapeHtml(status(event))}</td><td dir="ltr">${time(event.t)}</td><td dir="ltr">${leg?duration(r.plannedLeg):'00:00:00'}</td><td dir="ltr">${leg?duration(r.actualLeg):'00:00:00'}</td><td dir="ltr">${leg?signed(r.deltaLeg):'—'}</td><td dir="ltr">${duration(r.plannedCum)}</td><td dir="ltr">${duration(r.accum)}</td><td dir="ltr">${signed(r.deltaCum)}</td></tr>`;
  }).join('');
  const detail=rows.map(r=>`<tr><td>${escapeHtml(r.wp.name)}</td><td>${r.timedLeg?numeric(r.speed,0):'—'}</td><td>${r.timedLeg?numeric(r.dist,2):'—'}</td><td>${finite(r.event?.distNm)?numeric(r.event.distNm):'—'}</td><td>${finite(r.samples?.xteAvg)?numeric(r.samples.xteAvg)+(window.replayDeviationMethod?.()==='published'&&r.samples?.xteSource==='planned'?' *':''):'—'}</td><td>${finite(r.samples?.xteMax)?numeric(r.samples.xteMax)+(window.replayDeviationMethod?.()==='published'&&r.samples?.xteSource==='planned'?' *':''):'—'}</td><td>${finite(r.altTarget)?numeric(r.altTarget,0)+(r.altitudeInferred?' †':''):'—'}</td><td>${finite(r.samples?.altMedian)?numeric(r.samples.altMedian,0):'—'}</td><td>${finite(r.actualAlt)?numeric(r.actualAlt,0):'—'}</td></tr>`).join('');
  const merged=rows.filter(r=>r.merged).map(r=>`<li>${escapeHtml(r.merged.from)} → ${escapeHtml(r.wp.name)}: ${duration(r.merged.actual)} בפועל מול ${duration(r.merged.planned)} בתכנון, ${signed(finite(r.merged.actual)&&finite(r.merged.planned)?r.merged.actual-r.merged.planned:null)}. נקודת/ות ביניים ללא מעבר מזוהה.</li>`).join('');
  const notes=rows.filter(r=>['approx','uncertain','unconfirmed','skipped'].includes(r.event?.status)).map(r=>`${r.wp.name}: ${status(r.event)}`);
  const totals=`<div class="metrics"><div><small>מתוכנן</small><b>${duration(total)}</b></div><div><small>בפועל</small><b>${duration(actual)}</b></div><div><small>הפרש</small><b>${signed(finite(total)&&finite(actual)?actual-total:null)}</b></div><div><small>תחילת ניווט</small><b>${time(p.start)}</b></div><div><small>סיום ניווט</small><b>${time(p.end)}</b></div></div>`;
  return `<section class="plan-report"><h2>ניווט ${index+1} — ${escapeHtml(direction(p.wps[0],p.wps.at(-1)))}</h2><p class="subline">גבולות החישוב: ${escapeHtml(p.wps[p.startIdx]?.name||'—')} → ${escapeHtml(p.wps[p.endIdx]?.name||'—')} · ${Math.max(0,p.endIdx-p.startIdx)} לגים נמדדים · כל השעות UTC</p>${p.sourceData?.origin==='gps-auto'?'<p class="fine">תוכנית שנבנתה מה־GPS לפי רצף נקודות שאושר. מרחקי תכנון לפי GIS כשקיים, ואחרת קו ישר; מהירות קרקע הוזנה ידנית. גבהי ייחוס GIS לפי כיוון הטיסה כשקיים ערך חד־משמעי.</p>':''}${p.sourceData?.continuity?.missingBefore||p.sourceData?.continuity?.missingAfter?'<p class="attention">מקטע חלקי לצד הפסקת GPS ארוכה: ייתכן שבזמן החסר התרחשו נחיתה או מעבר ניווט. אין חיבור אוטומטי בין שני צדי הפער.</p>':''}${rows.some(r=>r.altitudeInferred)?'<p class="fine">† גובה משוער שנבחר מתוך חלופות GIS לכיוון הטיסה לפי חציון הגובה שהוקלט בלג; אינו תכנון שהוזן מראש.</p>':''}${totals}<div class="visuals"><div><h3>מסלול מתוכנן מול GPS</h3>${planTrackSVG(p,track,timeAxis)}<p class="legend"><span class="orange">━━</span> מתוכנן&nbsp;&nbsp; <span class="teal">━━</span> GPS בפועל&nbsp;&nbsp; הסכמה גאוגרפית ללא מפות רקע</p></div><div><h3>פרופיל גובה</h3>${altitudeSVG(p,track,timeAxis)}<p class="legend"><span class="orange">━━</span> גובה מתוכנן&nbsp;&nbsp; <span class="teal">━━</span> ${escapeHtml(window.replayAltitudeLabel||'גובה GPS')} (רגל)</p></div></div><h3>זמנים לכל לג ומצטבר</h3><table><thead><tr><th>נקודה</th><th>זיהוי מעבר</th><th>מעבר UTC</th><th>לג מתוכנן</th><th>לג בפועל</th><th>הפרש לג</th><th>מצטבר מתוכנן</th><th>מצטבר בפועל</th><th>הפרש מצטבר</th></tr></thead><tbody>${basic}</tbody></table><h3>מרחק, דיוק וגובה</h3><table><thead><tr><th>נקודה</th><th>מהירות תכנון ${p.sourceData?.origin==='gps-auto'?'קרקע':'IAS'} (kt)</th><th>מרחק לג (NM)</th><th>מרחק דקירה (NM)</th><th>XTE ממוצע (NM)</th><th>XTE מרבי (NM)</th><th>גובה מתוכנן (ft)</th><th>GPS חציוני (ft)</th><th>GPS בחליפה (ft)</th></tr></thead><tbody>${detail}</tbody></table>${window.replayDeviationMethod?.()==='published'?'<p class="fine">* אין תוואי GIS תואם ללג הזה. הסטייה חושבה ביחס לקו הישר בין הנקודות, ללא סיווג חריגה לפי רוחב נתיב.</p>':''}${merged?`<h3>קטעים משולבים</h3><ul>${merged}</ul>`:''}${notes.length?`<div class="attention"><strong>מעברים לבדיקה:</strong> ${escapeHtml(notes.join(' · '))}</div>`:''}</section>`;
 }
 function buildHTML(data){
  const {plans,track,timeAxis,flightTitle,hasRealTimes,t0,t1}=data;
  const created=Date.now();
  const embeddedDate=hasRealTimes?`${date(t0)} · ${time(t0)} – ${date(t1)} · ${time(t1)}`:'ללא חותמות זמן אמיתיות';
  const finiteAlt=track.filter(p=>Number.isFinite(p.alt)).map(p=>p.alt*3.280839895);
  const totalDist=track.at(-1)?.dist;
  const accuracy=track.filter(p=>Number.isFinite(p.acc)).map(p=>p.acc).sort((a,b)=>a-b);
  const flightStats=[['מרחק הקלטה',Number.isFinite(totalDist)?(totalDist/1852).toFixed(1)+' NM':'—'],['משך הקלטה מלא',duration(t1-t0)],['משך ניגון נטו',duration(timeAxis.total)],[(window.replayAltitudeLabel||'גובה GPS')+' מינ׳/מקס׳',finiteAlt.length?Math.round(Math.min(...finiteAlt))+' / '+Math.round(Math.max(...finiteAlt))+' ft':'—'],['דיוק אופקי GPS חציוני',accuracy.length?accuracy[Math.floor(accuracy.length/2)].toFixed(0)+' m':'—']];
  const flightMetrics=`<div class="metrics flight-metrics">${flightStats.map(([name,value])=>`<div><small>${escapeHtml(name)}</small><b>${escapeHtml(value)}</b></div>`).join('')}</div>`;
  const css=`@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{font-family:Arial,"Noto Sans Hebrew",sans-serif;color:#1a293b;background:#fff;direction:rtl;margin:0;font-size:11px}header{border-bottom:3px solid #176f80;margin-bottom:14px;padding-bottom:12px}header h1{font-size:25px;margin:0 0 5px;color:#123c50}h2{font-size:18px;color:#15485d;margin:12px 0 7px}h3{font-size:13px;color:#1a4557;margin:14px 0 6px}p{margin:6px 0} .meta,.fine,.subline,.legend{color:#62758a;font-size:10.5px} .subline{margin-bottom:10px} .badge{display:inline-block;background:#e0f3f4;color:#126376;border-radius:6px;padding:4px 8px;font-weight:bold}.metrics{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:8px}.metrics>div{border:1px solid #dbe3e8;background:#f7fafc;border-radius:6px;padding:8px;display:flex;flex-direction:column;gap:4px}.metrics b{font-size:13px;font-variant-numeric:tabular-nums;direction:ltr;unicode-bidi:isolate}.metrics small{color:#607284} table{border-collapse:collapse;width:100%;font-size:10px;table-layout:fixed;direction:rtl} th{background:#e9f1f4;color:#1b3b4d; font-size:9.5px} td,th{padding:5px 4px;border:1px solid #dae3e9;text-align:right;overflow-wrap:anywhere}td{font-variant-numeric:tabular-nums}tbody tr:nth-child(even){background:#f7fafc}tbody tr{break-inside:avoid}.visuals{display:grid;grid-template-columns:1fr 1fr;gap:12px}.route-svg,.alt-svg{width:100%;display:block;max-height:170px;border:1px solid #e5edf1;border-radius:5px}.alt-svg{max-height:170px}.legend{margin-top:3px;font-size:9px}.orange{color:#d47d18}.teal{color:#00877a}.overview{margin-bottom:16px}.plan-report{break-before:page;page-break-before:always}.plan-report table{margin-bottom:10px}.attention{background:#fff8e8;padding:8px;border-right:3px solid #e7a64e;break-inside:avoid;margin-top:6px;font-size:10px}ul{padding-right:18px}li{margin:3px 0}.disclaimers{font-size:10px;background:#f3f7f9;padding:12px;border:1px solid #dce6eb;border-radius:6px;margin-top:12px}.report-toolbar{position:sticky;top:0;background:#102b3e;color:#fff;padding:9px 18px;margin:0 0 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:13px}.report-toolbar button{border:0;background:#0fa7b3;color:white;font-size:14px;font-weight:bold;border-radius:6px;padding:10px 20px;cursor:pointer}.mono{direction:ltr;unicode-bidi:isolate} @media screen{body{max-width:1300px;margin:auto;padding:0 20px 30px}.plan-report{padding-top:18px;margin-top:28px;border-top:4px solid #dbe7eb}.report-toolbar{margin-inline:-20px}} @media print{.report-toolbar{display:none}.plan-report{padding:0}.visuals{break-inside:avoid}header{break-after:avoid}a{text-decoration:none}}`;
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>תחקיר ניווטים - ${escapeHtml(flightTitle)}</title><style>${css}</style></head><body><div class="report-toolbar"><span>דוח מקומי · נתוני GPS ותכנון — שמירה ל־PDF דרך הדפסת הדפדפן</span><button id="printReport" onclick="window.print()">הדפס / שמור כ־PDF</button></div><header><h1>${ico} תחקיר ניווטים · Flight Debrief</h1><div class="badge">${escapeHtml(flightTitle)}</div><p class="meta">הקלטה: ${escapeHtml(embeddedDate)} · ${track.length} דגימות GPS · ${plans.length} תוכניות · הופק ${escapeHtml(date(created)+' '+time(created))}</p><p class="fine">כל זמני השעון מוצגים ב־UTC. זמני הניווט והסטיות הם אומדנים המבוססים על GPS ועל זיהוי מעברים.</p></header>${flightMetrics}${overview(plans)}<div class="disclaimers"><strong>איך לקרוא את הדוח:</strong> זמן התכנון = מרחק מתוכנן / מהירות מתוכננת. בתוכנית מה־GPS: מרחק GIS כשקיים ומהירות קרקע שהוזנה; בייבוא NavAid: מרחק בין נקודות ו־IAS מהקובץ ללא רוח או TAS; זמן בפועל = ההפרש בין מעברי הנקודות שזוהו. הפרשי זמן חיוביים = איחור. נקודות מסומנות כ"דורש בדיקה" אינן חליפה ודאית. ${window.replayAltitudeLabel==='PALT (MyFlightbook)'?'הגובה מקורו בשדה PALT של MyFlightbook.':'גובה GPS אינו גובה ברומטרי.'} מקור חישוב הסטייה האופקית (XTE): ${escapeHtml(window.replayDeviationMethod?.()==='published'?'תוואי CVFR מפורסם מתוך שכבת ייחוס מקומית':'קו ישר בין נקודות התוכנית')}. אין להשתמש בתוואי הייחוס לצורך קביעת הפרה של רוחב נתיב. סטיות גובה אינן קביעה על הפרת מגבלות. תרשימי המסלול סכמטיים, ללא שכבת מפה/CTR. זמן עצירה מחוץ לגבולות הניווט אינו נמדד. הדוח כולל מיקומי GPS של הטיסה לצורכי שיתוף — שתף רק עם מי שמורשה לצפות בהם.</div>${plans.map((p,i)=>planSection(p,i,track,timeAxis)).join('')}<script>window.addEventListener('load',()=>{if(!navigator.webdriver)setTimeout(()=>{try{window.print()}catch(e){}},400)});<\/script></body></html>`;
 }
 function open(data) {
  if(!Array.isArray(data.plans)||!data.plans.length)throw Error('אין תוכניות ניווט לייצוא.');
  const page=window.open('','_blank');
  if(!page)throw Error('הדפדפן חסם את פתיחת הדוח. אפשר לפתוח חלונות קופצים לאתר ולנסות שוב.');
  page.document.open();page.document.write(buildHTML(data));page.document.close();page.focus();
  return page;
 }
 return {open,buildHTML,duration(ms){let seconds=Math.max(0,Math.floor(ms/1000));return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(x=>String(x).padStart(2,'0')).join(':');}};
})();
