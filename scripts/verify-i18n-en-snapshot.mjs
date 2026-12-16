/**
 * Batch 1 step 2 — English rendered text of main Stage 1 screens matches the pre-batch baseline.
 * Intentional difference: Settings Language options are English / Русский only (uk/es removed in step 1).
 */
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { captureEnglishSnapshot, flattenSnapshot } from './lib/i18n-en-snapshot.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const baselinePath = path.join(root, 'scripts', 'fixtures', 'i18n-en-baseline.json');
const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));

function stripLangOptions(snap) {
  const copy = JSON.parse(JSON.stringify(snap));
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    delete node.languageOptions;
    for (const v of Object.values(node)) walk(v);
  };
  walk(copy);
  return copy;
}

function stabilizeVolatile(snap) {
  const json = JSON.stringify(snap).replace(
    /Using browser location|No location set|Current: [^"]+/g,
    'LOCATION_STATUS',
  );
  return JSON.parse(json);
}

const current = await captureEnglishSnapshot();
const a = flattenSnapshot(stabilizeVolatile(stripLangOptions(baseline)));
const b = flattenSnapshot(stabilizeVolatile(stripLangOptions(current)));
const diffs = [];
const max = Math.max(a.length, b.length);
for (let i = 0; i < max; i += 1) {
  if (a[i] !== b[i]) diffs.push({ i, before: a[i], after: b[i] });
}
if (diffs.length) {
  console.error(`English snapshot diffs: ${diffs.length}`);
  for (const d of diffs.slice(0, 40)) {
    console.error(`- ${d.before}`);
    console.error(`+ ${d.after}`);
  }
  process.exit(1);
}

const options = current.widths?.['390']?.feed?.languageOptions || [];
assert.deepEqual(
  options.map((o) => o.value),
  ['en', 'ru'],
  'Language select is English / Русский only',
);
console.log('OK verify-i18n-en-snapshot', a.length, 'lines');
