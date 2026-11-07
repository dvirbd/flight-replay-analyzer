import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const root=new URL('../',import.meta.url);
const file=p=>readFileSync(new URL(p,root),'utf8');
const network=require('../assets/cvfr-network.js');
const data=JSON.parse(file('assets/cvfr2026-routes.json'));
const html=file('index.html'),app=file('assets/app.js'),build=file('scripts/build.mjs');
test('Cloudflare bundle contains the real shared CVFR2026 geometry (not a mock or personal recording)',()=>{
 assert.equal(data.schema,'flight-cvfr-routes');
 assert.equal(data.crs,'EPSG:4326');
 assert.equal(data.routes.length,275);
 assert.ok(data.routes.some(r=>r.paths.some(path=>path.length>2)));
 assert.ok(data.routes.every(r=>typeof r.a==='string'&&typeof r.b==='string'));
 network.install(data);
 assert.ok(network.findByEndpoints('AFULA','TAVOR'));
 assert.equal(network.findByEndpoints('TAVOR','ZALMN'),null);
 assert.match(build,/'assets\/cvfr2026-routes\.json'/);
 assert.match(app,/const GIS_REF_URL='assets\/cvfr2026-routes\.json\?v=2'/);
 assert.match(app,/fetch\(GIS_REF_URL,\{cache:'force-cache'\}\)/);
});
test('all three GIS options are checked by default, without a JSON-upload requirement',()=>{
 for(const id of ['showPublishedCvfr','comparePublishedCvfr','deviationMethod'])
  assert.match(html,new RegExp('id="'+id+'" type="checkbox" checked'));
 assert.doesNotMatch(html,/<select id="deviationMethod"/);
 assert.doesNotMatch(html,/id="publishedCvfrLoad"/);
 assert.doesNotMatch(html,/id="publishedCvfrFile"/);
 const settings=html.slice(html.indexOf('id="settingsPanel"'),html.indexOf('id="chartQuality"'));
 assert.match(settings,/נתיבי CVFR · GIS/);
 assert.ok(settings.length<1200,'Settings GIS subsection should be concise');
 const status=html.indexOf('id="publishedCvfrStatus"'),nav=html.indexOf('id="navPanel"');
 assert.ok(status>nav&&status<html.indexOf('class="panel searchPanel"'));
});
test('old implicit disabled preferences migrate to GIS-on; explicit new preferences persist',()=>{
 assert.match(app,/if\(s\.gisSettingsVersion===2\)/);
 assert.match(app,/gisSettingsVersion:2/);
 assert.match(app,/s\.deviationMethod==='published'/);
 assert.match(app,/window\.replayDeviationMethod=\(\)=>\(\$\('deviationMethod'\)\.checked&&FlightCVFRNetwork\.routes\.length>0\)/);
});
