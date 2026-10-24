import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('all visible flight clock values use UTC instead of Asia/Jerusalem',()=>{
 const app=read('assets/app.js'),html=read('index.html');
 assert.match(app,/function formatTime\(ms\)/);
 assert.match(app,/function dateOfFlight\(ms\)/);
 assert.doesNotMatch(app,/timeZone:'Asia\/Jerusalem'/);
 assert.match(app,/timeZone:'UTC'/);
 assert.match(html,/class="utcTag"/);
});
test('PDF report covers all plans with timing, point quality and altitude',()=>{
 const report=read('assets/report.js'),nav=read('assets/debrief.js'),html=read('index.html');
 for(const item of ['תחקיר ניווטים','הפרש מצטבר','מרחק דקירה','XTE ממוצע','GPS חציוני','פרופיל גובה'])assert.ok(report.includes(item),`${item} missing`);
 assert.match(report,/plans\.map\(\(p,i\)=>planSection/);
 assert.match(report,/timeZone:'UTC'/);
 assert.match(report,/window\.print\(\)/);
 assert.match(nav,/FlightDebriefReport\.open/);
 assert.match(html,/id="exportNavPdf"/);
});
test('PDF creation is browser-local and reports stay out of deployment until invoked',()=>{
 const report=read('assets/report.js'),builder=read('scripts/build.mjs');
 assert.match(builder,/'assets\/report\.js'/);
 assert.doesNotMatch(report,/fetch\(|XMLHttpRequest|\.post\(|axios|jspdf|cdn\./i);
 assert.ok(!builder.includes("'recordings/"));
});
