import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../assets/storage.js',import.meta.url),'utf8');
function harness(){
 const flight={points:[{lat:32,lon:35,t:0},{lat:33,lon:35,t:10}]};
 const plans={plans:[{name:'route',overrides:{1:{type:'manual',t:5}}}]};
 const preferences={basemap:'esriSat',chart:'NAV',showPublishedCvfr:false};
 const calls=[];
 const window={replayGetSavedFlight:()=>flight,navGetSavedPlans:()=>plans,
  replayGetDisplaySettings:()=>preferences,
  replayRestoreSavedFlight:data=>calls.push(['flight',data]),
  navRestoreSavedPlans:data=>calls.push(['plans',data]),
  replayRestoreDisplaySettings:()=>assert.fail('Bundle must not restore display preferences')};
 const context={window,document:{readyState:'loading',addEventListener(){},getElementById:()=>({value:'test'})}};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/, 'window.testHooks={capture,restore};})();'),context);
 return {window,flight,plans,preferences,calls};
}
test('saved and exported captures contain flight and navigation inputs without display settings',()=>{
 const h=harness(),data=h.window.testHooks.capture();
 assert.equal(data.flight,h.flight);assert.equal(data.plans,h.plans);
 assert.equal(Object.hasOwn(data,'settings'),false);
 assert.equal(data.schema,'flight-debrief-bundle');assert.equal(data.version,1);
});
test('legacy bundle settings are ignored while GPS and navigation corrections are restored',async()=>{
 const h=harness();
 await h.window.testHooks.restore({schema:'flight-debrief-bundle',version:1,flight:h.flight,plans:h.plans,
  settings:{basemap:'carto',chart:'none',showPublishedCvfr:true,at:8}});
 assert.deepEqual(h.calls,[['flight',h.flight],['plans',h.plans]]);
 assert.deepEqual(h.preferences,{basemap:'esriSat',chart:'NAV',showPublishedCvfr:false});
});
test('new bundles without settings restore successfully',async()=>{
 const h=harness();await h.window.testHooks.restore(h.window.testHooks.capture());
 assert.equal(h.calls.length,2);
});
