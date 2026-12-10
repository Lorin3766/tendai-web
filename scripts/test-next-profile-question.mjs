/**
 * Part 1 verification: getNextProfileQuestion() — Stage 1 allowlist + explicit sentinels.
 * Usage: node scripts/test-next-profile-question.mjs
 */
import {
  getProfileSchema,
  getProfileQuestionCatalog,
  getNextProfileQuestion,
  isProfileFieldAnswered,
  isSectionFieldAnswered,
  STAGE1_TALK_FIELD_ALLOWLIST,
} from '../mobile-app/js/features/profile/profile-schema.js';

const results = [];

function record(name, passed, detail) {
  results.push({ name, passed, detail });
}

function filledStage1() {
  return {
    body: { physicalActivity: 'moderate' },
    mind: {
      stressLevel: 2,
      anxietyFrequency: 'rarely',
    },
    lifestyle: {
      eatingPattern: 'regular',
      dietType: 'balanced',
      enoughProtein: 'yes',
      sugarSweets: 'moderate',
      lateEating: 'rarely',
      hydration: 'good',
      sleepDuration: '7-8h',
      sleepQuality: 4,
    },
    explicit: {
      'body.physicalActivity': true,
      'mind.stressLevel': true,
      'mind.anxietyFrequency': true,
      'lifestyle.eatingPattern': true,
      'lifestyle.dietType': true,
      'lifestyle.enoughProtein': true,
      'lifestyle.sugarSweets': true,
      'lifestyle.lateEating': true,
      'lifestyle.hydration': true,
      'lifestyle.sleepDuration': true,
      'lifestyle.sleepQuality': true,
    },
  };
}

function pathOf(q) {
  return q == null ? null : q.path;
}

function expectPath(name, profile, expected) {
  const q = getNextProfileQuestion(profile);
  const actual = pathOf(q);
  const passed = actual === expected;
  record(
    name,
    passed,
    passed
      ? actual === null
        ? 'null (stage 1 complete)'
        : `${q.sectionLabel} / ${q.fieldLabel} (${actual})`
      : `expected ${expected}, got ${actual}`,
  );
}

const schema = getProfileSchema();
const catalog = getProfileQuestionCatalog();

let catalogOk = true;
const missing = [];
for (const section of catalog) {
  if (!schema[section.key]) {
    catalogOk = false;
    missing.push(section.key);
    continue;
  }
  for (const field of section.fields) {
    if (!Object.prototype.hasOwnProperty.call(schema[section.key], field.key)) {
      catalogOk = false;
      missing.push(`${section.key}.${field.key}`);
    }
  }
}
record(
  'Catalog keys exist on schema (no invented fields)',
  catalogOk,
  catalogOk
    ? catalog.map((s) => `${s.label}: ${s.fields.length}`).join(' | ')
    : `missing: ${missing.join(', ')}`,
);

record(
  'Section walk order',
  catalog.map((s) => s.key).join(',') === 'body,health,mind,lifestyle,goals',
  catalog.map((s) => s.label).join(' → '),
);

record(
  'STAGE1 allowlist is a single config constant',
  Array.isArray(STAGE1_TALK_FIELD_ALLOWLIST) && STAGE1_TALK_FIELD_ALLOWLIST.length >= 4,
  STAGE1_TALK_FIELD_ALLOWLIST.join(', '),
);

// --- Stage 1 catalog walk (no focus-area priority) ---
expectPath('All fields empty (fresh user)', {}, 'body.physicalActivity');
expectPath('Empty object sections', {
  body: {},
  health: {},
  mind: {},
  lifestyle: {},
  goals: {},
}, 'body.physicalActivity');
expectPath('Omitted profile (undefined)', undefined, 'body.physicalActivity');

expectPath('After movement: stress next', {
  body: { physicalActivity: 'moderate' },
  explicit: { 'body.physicalActivity': true },
}, 'mind.stressLevel');

expectPath('Non-allowlist body fields do not block Stage 1', {
  body: { sexAtBirth: 'male', genderIdentity: 'man', age: 43 },
}, 'body.physicalActivity');

expectPath('Stage 1 complete → null (goals/health stay stored, not asked)', filledStage1(), null);

// Non-stage1 field filled does not change allowlist order
expectPath('Filled sexAtBirth still asks physicalActivity first', {
  body: { sexAtBirth: 'female' },
}, 'body.physicalActivity');

// --- Explicit sentinel fields ---
record(
  'stressLevel 3 without explicit is unanswered',
  isProfileFieldAnswered(3, 'stressLevel') === false,
  'default sentinel',
);
record(
  'stressLevel 3 with explicit is answered',
  isProfileFieldAnswered(3, 'stressLevel', { explicit: true }) === true,
  'user-set 3',
);
record(
  'goalsPriority 2 without explicit is unanswered',
  isProfileFieldAnswered(2, 'goalsPriority') === false,
  'default sentinel',
);
record(
  'goalsPriority 2 with explicit is answered',
  isProfileFieldAnswered(2, 'goalsPriority', { explicit: true }) === true,
  'user-set 2',
);
record(
  'healthVsEnergy 3 without explicit is unanswered',
  isProfileFieldAnswered(3, 'healthVsEnergy') === false,
  'default sentinel',
);

expectPath('stressLevel 3 without explicit stays next ask', {
  body: { physicalActivity: 'moderate' },
  mind: { stressLevel: 3 },
  explicit: { 'body.physicalActivity': true },
}, 'mind.stressLevel');

expectPath('stressLevel 3 with explicit advances past stress', {
  body: { physicalActivity: 'moderate' },
  mind: { stressLevel: 3 },
  explicit: { 'body.physicalActivity': true, 'mind.stressLevel': true },
}, 'mind.anxietyFrequency');

record(
  'isSectionFieldAnswered reads profile.explicit',
  isSectionFieldAnswered(
    { mind: { stressLevel: 3 }, explicit: { 'mind.stressLevel': true } },
    'mind',
    'stressLevel',
  ) === true,
  'explicit map',
);

const failed = results.filter((r) => !r.passed);
console.log('\n=== Part 1 — getNextProfileQuestion() verification ===\n');
for (const r of results) {
  console.log(`${r.passed ? 'PASS' : 'FAIL'}  ${r.name}`);
  console.log(`      ${r.detail}`);
}
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  process.exit(1);
}
