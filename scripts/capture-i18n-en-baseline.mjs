/**
 * Capture English UI snapshot BEFORE i18n extraction.
 * Writes mobile-app/_audit/i18n-en-baseline.json
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { captureEnglishSnapshot } from './lib/i18n-en-snapshot.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outPath = path.join(root, 'mobile-app', '_audit', 'i18n-en-baseline.json');
const snap = await captureEnglishSnapshot();
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(snap, null, 2));
console.log('Wrote', outPath);
console.log('onboarding welcome texts', snap.onboarding390?.welcome?.texts?.length);
console.log('widths', Object.keys(snap.widths || {}));
