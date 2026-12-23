/**
 * Optional library schema + expiry / tier wording gate.
 * Existing entries without the new fields keep the previous reviewed+verified behavior.
 */
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { EN } from '../mobile-app/js/i18n/en.js';
import { RU } from '../mobile-app/js/i18n/ru.js';
import {
  getEntries,
  getLibraryEntries,
  actionEntries,
  isLibraryEntryEligible,
  validateLibrary,
} from '../mobile-app/js/features/feed/content-library.js';
import { selectTodayStep } from '../mobile-app/js/features/feed/today-steps.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const live = getLibraryEntries();
const today = '2026-12-22';
const env = { hostname: 'obrium.app', search: '', now: today };

assert.deepEqual(validateLibrary(live), [], 'live library must stay valid without the new fields');

const liveSleep = live.filter(
  (e) => e && e.focusArea === 'sleep' && e.kind !== 'action' && e.reviewed === true && e.sourceVerified === true,
);
assert.ok(liveSleep.length > 0, 'live sleep still has verified facts');
const STARTER_NEW_IDS = new Set([
  'starter-move-gradual',
  'starter-move-strength',
  'starter-nutrition-water',
  'starter-nutrition-timing',
  'starter-nutrition-wholefoods',
]);
for (const entry of live) {
  if (STARTER_NEW_IDS.has(entry.id)) continue;
  assert.equal(
    Object.prototype.hasOwnProperty.call(entry, 'evidenceTier'),
    false,
    `${entry.id} must not gain evidenceTier in this task`,
  );
  assert.equal(Object.prototype.hasOwnProperty.call(entry, 'recheckBy'), false, `${entry.id} must not gain recheckBy`);
}

for (const entry of liveSleep) {
  assert.equal(isLibraryEntryEligible(entry, { today }), true, `${entry.id} without new fields stays eligible`);
}
const shown = getEntries({ focusArea: 'sleep', profile: { body: { age: 35 } }, now: today }, env);
assert.ok(shown && shown.reviewed === true && shown.sourceVerified === true, 'missing new fields still show verified facts');
assert.ok(
  liveSleep.some((e) => e.id === shown.id),
  'shown sleep fact is from the existing verified pool',
);

const liveActions = actionEntries(live, env);
assert.ok(liveActions.length > 0, 'missing new fields still show verified actions');
assert.ok(liveActions.every((e) => e.reviewed === true && e.sourceVerified === true));

function fact(id, extra = {}) {
  return {
    id,
    kind: 'fact',
    focusArea: 'sleep',
    field: null,
    text: { en: 'Keep a steady wake time.', ru: 'Держи стабильное время подъёма.' },
    sourceLabel: 'AASM Sleep Education, 2020',
    sourceVerified: true,
    evidenceLevel: 'guideline',
    reviewed: true,
    appliesWhen: {},
    sourceUrl: 'https://example.test/sleep',
    sourceQuote: 'Keep a consistent sleep schedule.',
    ...extra,
  };
}

function action(id, extra = {}) {
  return {
    id,
    kind: 'action',
    focusArea: 'sleep',
    slot: 'any',
    effort: 'low',
    text: { en: 'Try the same wake time tomorrow.', ru: 'Попробуй завтра то же время подъёма.' },
    sourceLabel: 'AASM Sleep Education, 2020',
    sourceVerified: true,
    evidenceLevel: 'observational',
    reviewed: true,
    sourceUrl: 'https://example.test/sleep',
    sourceQuote: 'Get up at the same time every day.',
    ...extra,
  };
}

const currentFact = fact('fact-current', { recheckBy: '2026-12-22' });
const expiredFact = fact('fact-expired', { recheckBy: '2026-12-21' });
assert.equal(isLibraryEntryEligible(currentFact, { today }), true, 'recheckBy today still shows');
assert.equal(isLibraryEntryEligible(expiredFact, { today }), false, 'recheckBy before today hides');
assert.equal(isLibraryEntryEligible(fact('fact-plain'), { today }), true, 'missing recheckBy shows');

const blockedC = fact('fact-c-direct', { evidenceTier: 'C', wording: 'direct' });
assert.equal(isLibraryEntryEligible(blockedC, { today }), false, 'tier C with direct is blocked');
assert.equal(
  isLibraryEntryEligible(fact('fact-c-test', { evidenceTier: 'C', wording: 'test' }), { today }),
  true,
  'tier C with test may show',
);
assert.equal(
  isLibraryEntryEligible(fact('fact-b-direct', { evidenceTier: 'B', wording: 'direct' }), { today }),
  false,
  'tier B with direct is blocked',
);
assert.equal(
  isLibraryEntryEligible(fact('fact-b-associated', { evidenceTier: 'B', wording: 'associated' }), { today }),
  true,
  'tier B with associated may show',
);

const expiredAction = action('act-expired', { recheckBy: '2026-12-01' });
const blockedAction = action('act-c-direct', { evidenceTier: 'C', wording: 'direct' });
const okAction = action('act-ok');
assert.deepEqual(
  actionEntries([expiredAction, blockedAction, okAction], env).map((e) => e.id),
  ['act-ok'],
);

const step = selectTodayStep({
  areas: ['sleep'],
  slot: 'morning',
  dateKey: today,
  history: [],
  day: { sleepHours: 7, energy: 'Good', stressLevel: 2 },
  preview: false,
  entries: [expiredAction, blockedAction, okAction],
});
assert.ok(step && step.id === 'act-ok', 'Today hides expired and tier-C/direct actions');

const expiredOnly = selectTodayStep({
  areas: ['sleep'],
  slot: 'morning',
  dateKey: today,
  history: [],
  day: { sleepHours: 7, energy: 'Good', stressLevel: 2 },
  preview: false,
  entries: [expiredAction, blockedAction],
});
assert.equal(expiredOnly, null, 'Today offers nothing when every action is gated out');

const schemaOk = validateLibrary([
  fact('fact-schema', {
    evidenceTier: 'A',
    wording: 'direct',
    sourceDate: '2020-08',
    reviewedOn: '2026-12-01',
    recheckBy: '2027-12-01',
  }),
  action('act-schema', { evidenceTier: 'C', wording: 'test', sourceDate: '2023' }),
  ...live,
]);
assert.deepEqual(schemaOk, [], `optional fields should validate: ${schemaOk.slice(0, 5).join('; ')}`);

const enKeys = Object.keys(EN);
const ruKeys = new Set(Object.keys(RU));
const missingRu = enKeys.filter((k) => !ruKeys.has(k));
assert.equal(missingRu.length, 0, `EN/RU key parity broken: ${missingRu.slice(0, 10).join(', ')}`);
for (const key of enKeys) {
  assert.ok(String(RU[key] ?? '').trim(), `RU empty for ${key}`);
}

const library = JSON.parse(
  fs.readFileSync(path.join(root, 'mobile-app', 'js', 'features', 'feed', 'content-library.json'), 'utf8'),
);
assert.equal((library.entries || []).length, live.length, 'library JSON entry count unchanged');

console.log('OK verify-library-schema-gate', {
  liveSleep: liveSleep.length,
  liveActions: liveActions.length,
  enKeys: enKeys.length,
});
