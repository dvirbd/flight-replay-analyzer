/* Private browser-only workspace storage. No network calls and no uploads.
   Flight recordings, flight plans and overrides live in IndexedDB on THIS origin.
   Preferences are mirrored in localStorage so they survive a missing/cleared session. */
(() => {
'use strict';
const DB_NAME = 'flight-debrief-workspaces-v1';
const LIVE_ID = '__last_open_workspace__';
const PREF_KEY = 'flight-debrief-prefs-v1';
const $ = id => document.getElementById(id);
let dbPromise = null, activeId = null, ready = false, suspend = false, timer = null;
let writeChain = Promise.resolve();
const status = (text, isError = false) => { const el=$('workspaceStatus'); el.textContent=text; el.style.color=isError?'#ffadb2':''; };
const idb = () => {
 if (!('indexedDB' in window)) return Promise.reject(Error('הדפדפן אינו תומך באחסון IndexedDB.'));
 if (dbPromise) return dbPromise;
 dbPromise = new Promise((resolve,reject)=>{
   const req=indexedDB.open(DB_NAME,1);
   req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('records'))db.createObjectStore('records',{keyPath:'id'});};
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error||Error('פתיחת האחסון המקומי נכשלה.'));
   req.onblocked=()=>reject(Error('מסד הנתונים נעול בכרטיסייה אחרת.'));
 }).catch(err=>{dbPromise=null;throw err});
 return dbPromise;
};
async function operation(mode,callback){
 const db=await idb();
 return new Promise((resolve,reject)=>{
   let result;
   const tx=db.transaction('records',mode),store=tx.objectStore('records');
   try{const req=callback(store);if(req){req.onsuccess=()=>{result=req.result};req.onerror=()=>{reject(req.error||Error('פעולת אחסון נכשלה.'))};}}catch(err){tx.abort();reject(err);return;}
   tx.oncomplete=()=>resolve(result);
   tx.onerror=()=>reject(tx.error||Error('שמירה מקומית נכשלה.'));
   tx.onabort=()=>reject(tx.error||Error('פעולת אחסון בוטלה.'));
 });
}
const get=id=>operation('readonly',store=>store.get(id));
const put=record=>operation('readwrite',store=>store.put(record));
const remove=id=>operation('readwrite',store=>store.delete(id));
const all=()=>operation('readonly',store=>store.getAll());
function capture(){
 const flight=window.replayGetSavedFlight?.(),plans=window.navGetSavedPlans?.();
 if(!flight||!Array.isArray(flight.points)||!plans)throw Error('עדיין לא נטען מסלול GPS שאפשר לשמור.');
 return {schema:'flight-debrief-bundle',version:1,flight,plans,label:cleanName($('workspaceName').value)||suggestedName(),
  settings:window.replayGetDisplaySettings?.()||{},savedAt:new Date().toISOString()};
}
function preferenceSnapshot(){
 const s=window.replayGetDisplaySettings?.();if(!s)return;
 const {at,...preferences}=s;
 try{localStorage.setItem(PREF_KEY,JSON.stringify(preferences));}catch{}
}
function savedPreferences(){try{const v=JSON.parse(localStorage.getItem(PREF_KEY)||'null');return v&&typeof v==='object'?v:null;}catch{return null;}}
function queueSave(){
 if(!ready||suspend)return;
 preferenceSnapshot();
 clearTimeout(timer);timer=setTimeout(()=>{void saveLast()},650);
}
function serialWrite(fn){
 writeChain=writeChain.catch(()=>{}).then(fn);
 return writeChain;
}
async function saveLast(){
 if(!ready||suspend)return;
 const data=capture(),now=Date.now();
 try{
  await serialWrite(()=>put({id:LIVE_ID,kind:'last',name:'תחקיר אחרון',savedId:activeId,updatedAt:now,data}));
  status('השינויים נשמרו אוטומטית במכשיר זה.');
 }catch(err){status('לא ניתן לשמור אוטומטית: '+(err.message||err),true);}
}
const cleanName = value=>String(value||'').trim().slice(0,100);
function suggestedName(){
 const f=window.replayGetSavedFlight?.();return cleanName(f?.title)||'תחקיר ניווט';
}
function updateName(value){$('workspaceName').value=cleanName(value)||suggestedName();}
async function refresh(selected=activeId){
 const records=(await all()).filter(r=>r.kind==='saved').sort((a,b)=>b.updatedAt-a.updatedAt);
 const select=$('workspaceSelect');select.replaceChildren();
 const def=new Option(records.length?'בחר תחקיר שמור':'אין תחקירים שמורים','');select.add(def);
 for(const r of records){
  const time=new Date(r.updatedAt).toLocaleDateString('he-IL');
  const o=new Option(`${r.name} · ${time}`,r.id);select.add(o);
 }
 if(selected&&records.some(r=>r.id===selected))select.value=selected;
 $('workspaceOpen').disabled=!records.length;
 $('workspaceDelete').disabled=!records.length;
 return records;
}
async function restore(data){
 if(!data||data.schema!=='flight-debrief-bundle'||data.version!==1||!data.flight||!data.plans)throw Error('פורמט חבילת תחקיר אינו נתמך.');
 suspend=true;
 try{
  window.replayRestoreSavedFlight(data.flight);
  window.navRestoreSavedPlans(data.plans);
  window.replayRestoreDisplaySettings(data.settings);
  preferenceSnapshot();
 }finally{suspend=false;}
}
async function openSaved(){
 const id=$('workspaceSelect').value;if(!id)return status('בחר תחקיר מתוך הרשימה.');
 try{
  await serialWrite(()=>Promise.resolve());
  const record=await get(id);if(!record||record.kind!=='saved')throw Error('התחקיר לא נמצא בספרייה.');
  await restore(record.data);activeId=id;updateName(record.name);
  await saveLast();status(`נפתח התחקיר: ${record.name}`);
 }catch(e){status('לא ניתן לפתוח: '+e.message,true)}
}
async function saveNamed(asCopy=false){
 const name=cleanName($('workspaceName').value)||suggestedName();
 try{
  const data=capture();
  const id=asCopy||!activeId?`flight-${typeof crypto.randomUUID==='function'?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2)}`:activeId;
  const old=await get(id);const now=Date.now();
  // Best-effort request: allow the browser to protect local archives from storage eviction.
  try{await navigator.storage?.persist?.();}catch{}
  await serialWrite(()=>put({id,kind:'saved',name,createdAt:old?.createdAt||now,updatedAt:now,data}));
  activeId=id;updateName(name);await refresh(id);await saveLast();
  status(`התחקיר "${name}" נשמר בספרייה המקומית.`);
 }catch(e){status('השמירה נכשלה: '+e.message,true)}
}
async function deleteNamed(){
 const id=$('workspaceSelect').value;if(!id)return status('בחר תחקיר למחיקה.');
 const record=await get(id);
 if(!record||record.kind!=='saved')return;
 if(!window.confirm(`למחוק את התחקיר "${record.name}" מהספרייה במכשיר זה?`))return;
 try{await serialWrite(()=>remove(id));if(activeId===id)activeId=null;await refresh(null);
  status(`התחקיר "${record.name}" הוסר מהספרייה. התחקיר הפתוח נשאר בתצוגה.`);
 }catch(e){status('המחיקה נכשלה: '+e.message,true)}
}
function exportBundle(){
 try{
  const data=capture();data.label=cleanName($('workspaceName').value)||suggestedName();
  const blob=new Blob([JSON.stringify(data)],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(blob);const link=document.createElement('a');
  link.href=url;link.download='flight-debrief-'+new Date().toISOString().slice(0,10)+'.debrief.json';
  document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  status('חבילת התחקיר הורדה כקובץ JSON. היא כוללת נתוני מיקום ולכן יש לשמור אותה במקום בטוח.');
 }catch(e){status('הייצוא נכשל: '+e.message,true)}
}
async function restoreImportedBundle(data){
 await restore(data);activeId=null;updateName(data.label||suggestedName());
 await saveLast();await refresh(null);
 status('החבילה נטענה במלואה: GPS, תוכניות ותיקוני ניווט. לחץ שמור כדי להוסיף אותה לספרייה.');
}
window.workspaceImportBundle=restoreImportedBundle;
async function importBundle(file){
 if(!file)return;
 if(file.size>45*1024*1024){status('חבילת התחקיר גדולה מ־45MB.',true);return;}
 try{await restoreImportedBundle(JSON.parse(await file.text()));}
 catch(e){status('טעינת החבילה נכשלה: '+e.message,true)}
}
window.workspaceNotifyChange=queueSave;
window.workspaceForgetSelected=()=>{activeId=null;};
window.workspaceUseFlightName=()=>{if(ready)updateName(suggestedName());};
async function boot(){
 $('workspaceSave').onclick=()=>saveNamed(false);
 $('workspaceSaveCopy').onclick=()=>saveNamed(true);
 $('workspaceOpen').onclick=openSaved;
 $('workspaceDelete').onclick=()=>void deleteNamed();
 $('workspaceExport').onclick=exportBundle;
 $('workspaceImport').onclick=()=>$('workspaceFile').click();
 $('workspaceFile').addEventListener('change',e=>{const f=e.target.files?.[0];e.target.value='';void importBundle(f)});
 $('timeline').addEventListener('change',queueSave);
 $('workspaceSelect').addEventListener('change',()=>{if($('workspaceSelect').value)status('לחץ "פתח" כדי לטעון את התחקיר הנבחר.');});
 window.addEventListener('pagehide',()=>{clearTimeout(timer);void saveLast()});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){clearTimeout(timer);void saveLast()}});
 setInterval(()=>{if(ready&&!suspend&&$('play').textContent.includes('השהה'))queueSave()},10000);
 try{
  const prefs=savedPreferences();if(prefs)window.replayRestoreDisplaySettings(prefs);
  const last=await get(LIVE_ID);
  if(last?.data){await restore(last.data);activeId=last.savedId||null;status('שוחזר התחקיר האחרון עם תוכניות הניווט וההגדרות.');}
  else status('אין תחקיר שמור קודם. המערכת מוכנה לשמירה מקומית.');
  updateName(last?.data?.label||suggestedName());
  ready=true;
  await refresh(activeId);
 }catch(err){ready=false;status('אחסון מקומי אינו זמין: '+(err.message||err)+'. הייבוא והניגון עדיין זמינים.',true);}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else void boot();
})();
