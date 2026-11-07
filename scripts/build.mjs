// Publish only the static application; no private recordings or repository files.
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const siteFiles = [
  'index.html',
  'assets/styles.css',
  'assets/cvfr-points.js',
  'assets/time-axis.js',
  'assets/gps-clean.js',
  'assets/stable-heading.js',
  'assets/map-fit.js',
  'assets/cvfr-network.js',
  'assets/auto-nav.js',
  'assets/cvfr2026-routes.json',
  'assets/myflightbook-csv.js',
  'assets/import-router.js',
  'assets/app.js',
  'assets/debrief.js',
  'assets/report.js',
  'assets/storage.js',
];
const output = 'dist';
await rm(output, { recursive: true, force: true });
for (const file of siteFiles) {
  const destination = join(output, file);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(file, destination);
}
console.log(`Cloudflare static app prepared in ${output}/ (${siteFiles.length} files)`);
