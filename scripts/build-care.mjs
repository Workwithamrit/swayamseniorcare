// Builds the Swayam Care app (carers and care team) into dist-care/ for its own Vercel project.
// Vercel: Build Command `node scripts/build-care.mjs`, Output Directory `dist-care`,
// environment variable SSC_URL = the Apps Script web app URL (ends in /exec).
// Only the static app files are copied: apps-script/, private/ and sheet/ never leave the repo.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'dist-care');
const url = (process.env.SSC_URL || '').trim();
if (url && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(url))
  throw new Error('SSC_URL must be the Apps Script web app URL ending in /exec');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of ['sw.js', 'manifest-care.webmanifest', 'vercel.json']) cpSync(join(root, f), join(out, f));
cpSync(join(root, 'icons'), join(out, 'icons'), { recursive: true });
// the care app installs as "Swayam Care"
writeFileSync(join(out, 'index.html'), readFileSync(join(root, 'index.html'), 'utf8').replace('href="manifest.webmanifest"', 'href="manifest-care.webmanifest"'));
writeFileSync(join(out, 'manifest.webmanifest'), readFileSync(join(root, 'manifest-care.webmanifest')));
writeFileSync(join(out, 'app-mode.js'), `window.SSC_APP='care';window.SSC_URL=${JSON.stringify(url)};\n`);
console.log(`Built dist-care/ (care app)${url ? '' : ' – SSC_URL not set: carers will be asked for the web app link'}`);
