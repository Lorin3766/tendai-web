/**
 * Batch 2 step 4a — every EN key has a non-empty RU value; Stage 1 library ru filled.
 */
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { EN } from '../mobile-app/js/i18n/en.js';
import { RU } from '../mobile-app/js/i18n/ru.js';

const PLACEHOLDER = /^(TODO|TBD|FIXME|XXX|\.\.\.|…|\[.*\]|\{.*\})$/i;

const missing = [];
const empty = [];
const placeholders = [];
for (const key of Object.keys(EN)) {
  if (!Object.prototype.hasOwnProperty.call(RU, key)) {
    missing.push(key);
    continue;
  }
  const val = String(RU[key] ?? '').trim();
  if (!val) empty.push(key);
  else if (PLACEHOLDER.test(val)) placeholders.push(key);
}

assert.equal(missing.length, 0, `RU missing keys: ${missing.slice(0, 20).join(', ')}`);
assert.equal(empty.length, 0, `RU empty keys: ${empty.slice(0, 20).join(', ')}`);
assert.equal(placeholders.length, 0, `RU placeholders: ${placeholders.join(', ')}`);

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const library = JSON.parse(
  fs.readFileSync(path.join(root, 'mobile-app', 'js', 'features', 'feed', 'content-library.json'), 'utf8'),
);
const STAGE1 = new Set(['sleep', 'move', 'nutrition', 'stress']);
const libEmpty = [];
for (const entry of library.entries || []) {
  if (!STAGE1.has(entry.focusArea)) continue;
  const ru = entry.text && typeof entry.text === 'object' ? String(entry.text.ru || '').trim() : '';
  if (!ru) libEmpty.push(entry.id);
}
assert.equal(libEmpty.length, 0, `library ru empty: ${libEmpty.join(', ')}`);
assert.equal(
  (library.entries || []).filter((e) => STAGE1.has(e.focusArea)).length,
  60,
  'expected 60 Stage 1 library entries',
);

console.log('OK verify-i18n-parity', {
  enKeys: Object.keys(EN).length,
  ruKeys: Object.keys(RU).length,
  libraryRu: 60,
});
