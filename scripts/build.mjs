// Builds a minimal public static distribution. Personal recordings and repo metadata
// are deliberately excluded from the published Cloudflare assets.
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const siteFiles = [
  'index.html',
  'assets/styles.css',
  'assets/cvfr-points.js',
  'assets/app.js',
];
const output = 'dist';
await rm(output, { recursive: true, force: true });
for (const file of siteFiles) {
  const destination = join(output, file);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(file, destination);
}
console.log('Cloudflare static site prepared in dist/');
