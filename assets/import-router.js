/* Browser-local file classification and batch validation. */
(function(root){
 'use strict';
 const MB=1048576;
 function classify(name,body){
  const text=String(body).replace(/^\uFEFF/,'').trimStart();
  if(/\.gpx$/i.test(name)||/^(?:<\?xml[^>]*>\s*)?<gpx(?:\s|>)/i.test(text))
   return {kind:'gpx',text};
  if(/\.csv$/i.test(name)||/^LAT\s*,\s*LON\s*,/i.test(text))
   return {kind:'gps-csv',text};
  let data;
  try{data=JSON.parse(text)}catch{throw Error('קובץ JSON אינו תקין או שאינו GPX.')}
  if(data?.schema==='flight-cvfr-routes'){
   if(data.version!==1||data.crs!=='EPSG:4326'||!Array.isArray(data.routes)||data.routes.length<1)
    throw Error('קובץ נתיבי CVFR אינו תקין.');
   return {kind:'cvfr-routes',data,text};
  }
  if(data?.schema==='flight-debrief-bundle'){
   if(data.version!==1||!Array.isArray(data.flight?.points)||data.flight.points.length<2||
      !Array.isArray(data.plans?.plans)||data.plans.plans.length>12||
      data.plans.plans.some(x=>!Array.isArray(x.data?.waypoints)||!Array.isArray(x.data?.legs)))
    throw Error('חבילת התחקיר אינה תקינה או אינה נתמכת.');
   return {kind:'bundle',data};
  }
  if(Array.isArray(data?.waypoints)&&Array.isArray(data?.legs)){
   if(data.waypoints.length<2)throw Error('בתוכנית NavAid חסרות נקודות.');
   return {kind:'plan',data};
  }
  const gps=(Array.isArray(data)&&data.length>1&&data.every(x=>x&&typeof x==='object'&&('lat'in x||'latitude'in x)))||
   (data&&typeof data==='object'&&(Array.isArray(data.track)||Array.isArray(data.points)))||
   (Array.isArray(data)&&data.some(x=>Array.isArray(x?.track)));
  if(gps)return {kind:'gps-json',text};
  throw Error('לא זוהה GPX, הקלטת GPS, תוכנית NavAid או חבילת תחקיר.');
 }
 async function prepare(files){
  const items=[];
  for(const file of Array.from(files||[])){
   if(!file||typeof file.text!=='function')continue;
   if(file.size>45*MB)throw Error(file.name+': קובץ גדול מדי (45MB).');
   const result=classify(file.name,await file.text()),limit=result.kind==='plan'?3:result.kind==='bundle'?45:35;
   if(file.size>limit*MB)throw Error(file.name+': קובץ גדול מדי לסוג זה ('+limit+'MB).');
   items.push({...result,name:file.name});
  }
  if(!items.length)throw Error('לא נבחרו קבצים.');
  const bundles=items.filter(x=>x.kind==='bundle'),gps=items.filter(x=>x.kind==='gpx'||x.kind==='gps-json'||x.kind==='gps-csv'),
   plans=items.filter(x=>x.kind==='plan'),cvfr=items.filter(x=>x.kind==='cvfr-routes');
  if(bundles.length&&(items.length!==1))throw Error('חבילת תחקיר יש לטעון לבדה — היא כבר כוללת GPS וניווטים.');
  if(cvfr.length&&(items.length!==1))throw Error('יש לטעון את קובץ שכבת ה־CVFR לבדו.');
  if(gps.length>1)throw Error('אפשר לטעון הקלטת GPS אחת בכל פעם.');
  if(plans.length>12)throw Error('אפשר לטעון עד 12 תוכניות ניווט.');
  return {bundle:bundles[0]||null,cvfr:cvfr[0]||null,gps:gps[0]||null,plans};
 }
 const api={classify,prepare};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.FlightImportRouter=api;
})(typeof window!=='undefined'?window:globalThis);
