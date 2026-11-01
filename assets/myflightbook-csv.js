/* MyFlightbook raw flight-data CSV. PALT is in feet and HERROR in meters.
 * MyFlightbook TZOFFSET is minutes to ADD to local DATE to obtain UTC. */
(function(root){
 'use strict';
 function rows(input){
  const s=String(input||'').replace(/^\uFEFF/,'');const result=[];let row=[],f='',quoted=false;
  for(let i=0;i<s.length;i++){
   const c=s[i];
   if(quoted){if(c==='"'&&s[i+1]==='"'){f+='"';i++;}else if(c==='"')quoted=false;else f+=c;}
   else if(c==='"'&&f==='')quoted=true;
   else if(c===','){row.push(f);f='';}
   else if(c==='\r'||c==='\n'){
    row.push(f);f='';if(row.some(x=>x.trim()))result.push(row);row=[];
    if(c==='\r'&&s[i+1]==='\n')i++;
   }else f+=c;
  }
  if(quoted)throw Error('שדה CSV מצוטט אינו סגור.');
  row.push(f);if(row.some(x=>x.trim()))result.push(row);
  return result;
 }
 function number(value,field,line,optional=false){
  if(value===undefined||value===null||String(value).trim()===''){
   if(optional)return null;
   throw Error('חסר '+field+' בשורה '+line+'.');
  }
  const x=Number(value);if(!Number.isFinite(x))throw Error('ערך '+field+' לא תקין בשורה '+line+'.');
  return x;
 }
 function utc(value,offset,line){
  const m=/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d):(\d\d)(?:\.(\d{1,3}))?$/.exec(String(value||'').trim());
  if(!m)throw Error('תאריך DATE לא תקין בשורה '+line+'.');
  const [y,mon,d,h,min,sec]=m.slice(1,7).map(Number);
  const epoch=Date.UTC(y,mon-1,d,h,min,sec,Number((m[7]||'0').padEnd(3,'0')));
  const chk=new Date(epoch);
  if(chk.getUTCFullYear()!==y||chk.getUTCMonth()!==mon-1||chk.getUTCDate()!==d||
     chk.getUTCHours()!==h||chk.getUTCMinutes()!==min||chk.getUTCSeconds()!==sec)
   throw Error('תאריך DATE מחוץ לטווח בשורה '+line+'.');
  const tz=number(offset,'TZOFFSET',line);
  if(!Number.isInteger(tz)||tz<-840||tz>840)throw Error('TZOFFSET מחוץ לטווח בשורה '+line+'.');
  return epoch+tz*60000;
 }
 function parse(text){
  const data=rows(text);
  if(data.length<3)throw Error('קובץ MyFlightbook אינו מכיל מספיק נקודות GPS.');
  const head=data.shift().map(x=>x.trim().toUpperCase()),index={};
  for(const name of ['LAT','LON','DATE','TZOFFSET']){
   if(!head.includes(name))throw Error('בקובץ CSV חסרה העמודה '+name+'.');
   index[name]=head.indexOf(name);
  }
  for(const k of ['PALT','SPEED','HERROR','COMMENT'])index[k]=head.indexOf(k);
  if(data.length>50000)throw Error('יש לפצל CSV עם יותר מ־50,000 נקודות.');
  const track=data.map((cells,i)=>{
   const line=i+2,v=k=>index[k]<0?null:(cells[index[k]]??null);
   const lat=number(v('LAT'),'LAT',line),lon=number(v('LON'),'LON',line);
   if(Math.abs(lat)>90||Math.abs(lon)>180)throw Error('קואורדינטות לא תקינות בשורה '+line+'.');
   const feet=number(v('PALT'),'PALT',line,true);
   const acc=number(v('HERROR'),'HERROR',line,true);
   if(acc!==null&&acc<0)throw Error('HERROR שלילי בשורה '+line+'.');
   return {lat,lon,t:utc(v('DATE'),v('TZOFFSET'),line),
    alt:feet===null?null:feet*.3048,acc,
    sourceSpeedKts:number(v('SPEED'),'SPEED',line,true),
    comment:String(v('COMMENT')||'').trim().slice(0,300)};
  });
  if(track.some((p,i)=>i>0&&p.t<track[i-1].t))throw Error('תאריכי CSV אינם מסודרים כרונולוגית.');
  return track;
 }
 const api={parse};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.FlightMyFlightbookCSV=api;
})(typeof window!=='undefined'?window:globalThis);
