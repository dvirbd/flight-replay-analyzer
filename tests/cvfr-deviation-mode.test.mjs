import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const network=createRequire(import.meta.url)('../assets/cvfr-network.js');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../assets/app.js',import.meta.url),'utf8');
const nav=readFileSync(new URL('../assets/debrief.js',import.meta.url),'utf8');
const report=readFileSync(new URL('../assets/report.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../assets/styles.css',import.meta.url),'utf8');
const data={schema:'flight-cvfr-routes',version:1,crs:'EPSG:4326',routes:[
 {a:'AAA',b:'BBB',paths:[[[32,35],[32,35.05],[32.04,35.08]]]},
 {a:'BBB',b:'CCC',paths:[[[32.04,35.08],[32.08,35.10]]]}
]};
test('published centerline summary includes exact sample mean and max in NM',()=>{
 network.install(data);
 const route=network.findByEndpoints('AAA','BBB');
 const pts=[{t:100,lat:32,lon:35},{t:200,lat:32.001,lon:35.05},
  {t:300,lat:32.05,lon:35.09}];
 const distances=pts.map(p=>network.distanceToRoute(p,route).nm);
 const stats=network.summarize(pts,[route],100,300);
 assert.equal(stats.sampleCount,3);
 assert.ok(Math.abs(stats.meanNm-distances.reduce((a,b)=>a+b,0)/3)<1e-9);
 assert.ok(Math.abs(stats.maxNm-Math.max(...distances))<1e-9);
 assert.equal(network.findByEndpoints('AAA','CCC'),null);
});
test('GIS settings are minimal opt-out checkboxes with a shared built-in dataset',()=>{
 const settings=html.indexOf('id="settingsPanel"');
 const cvfr=html.indexOf('class="settingsCvfrSection"');
 const end=html.indexOf('id="loadDemo"');
 assert.ok(settings>=0&&cvfr>settings&&cvfr<end);
 assert.match(html,/<input id="deviationMethod" type="checkbox" checked>/);
 assert.doesNotMatch(html,/<select id="deviationMethod"/);
 assert.doesNotMatch(html,/id="publishedCvfrLoad"/);
 assert.match(app,/gisSettingsVersion:2/);
 assert.match(app,/deviationMethod:\$\('deviationMethod'\)\.checked\?'published':'planned'/);
 assert.match(app,/void loadBundledCVFR\(\)/);
 assert.match(app,/window\.navRecalculateDeviationMetrics\?\.\(\)/);
});
test('bottom deviation strip is sibling to time metrics inside navigation strip',()=>{
 const start=html.indexOf('class="navLiveStrip"');
 const end=html.indexOf('class="replayIdentity"',start);
 const x=html.slice(start,end);
 assert.ok(x.includes('class="navLiveMetrics"'));
 assert.ok(x.includes('class="navLiveDeviation"'));
 assert.ok(x.indexOf('class="navLiveMetrics"')<x.indexOf('class="navLiveDeviation"'));
 for(const name of ['navDeviationNow','navDeviationAverage','navDeviationMax','navDeviationSource'])
  assert.match(x,new RegExp('id="'+name+'"'));
 assert.match(css,/\.navLiveDeviation\{\s*grid-column:2;grid-row:2/);
});
test('missing GIS route preserves straight-line deviation and altitude but no red threshold highlight',()=>{
 assert.match(nav,/if\(!route\)\{hasMatchedRoute=false;break;\}/);
 assert.match(nav,/if\(!routes\)return legErrorNM\(pos,plan\.wps\[from\],plan\.wps\[to\]\)/);
 assert.match(nav,/const exceeds=published&&!data\.noRoute/);
 assert.match(nav,/altMedian:alt\.length/);
 assert.match(nav,/noRoute:publishedMode\(\)&&!matchingCvfrRoutes/);
 assert.match(report,/window\.replayDeviationMethod/);
 assert.match(report,/r\.samples\?\.xteSource==='planned'/);
 assert.match(report,/אין תוואי GIS תואם/);
});
