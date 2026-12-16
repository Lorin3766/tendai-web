/**
 * Batch 1 step 3 helper: Stage 1 library entries get text: { en, ru: '' }.
 * Hidden areas keep a plain English string. Source names stay as-is.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const STAGE1 = new Set(['sleep', 'move', 'nutrition', 'stress']);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'mobile-app', 'js', 'features', 'feed', 'content-library.json');
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
let converted = 0;
let skipped = 0;
for (const entry of data.entries || []) {
  if (!STAGE1.has(entry.focusArea)) {
    skipped += 1;
    continue;
  }
  if (entry.text && typeof entry.text === 'object') continue;
  const en = String(entry.text || '');
  entry.text = { en, ru: '' };
  converted += 1;
}
fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
console.log({ converted, skipped, total: data.entries.length });
