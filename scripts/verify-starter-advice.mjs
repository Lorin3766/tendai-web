/**
 * Starter advice by user data: triggers, fallback, tier C gate, unverified hide, EN/RU, 360 because line.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';
import { EN } from '../mobile-app/js/i18n/en.js';
import { RU } from '../mobile-app/js/i18n/ru.js';
import {
  getEntries,
  getLibraryEntries,
  isLibraryEntryEligible,
  validateLibrary,
} from '../mobile-app/js/features/feed/content-library.js';
import { selectTodayStep } from '../mobile-app/js/features/feed/today-steps.js';
import {
  STARTER_ADVICE_CONFIG,
  matchStarterTrigger,
} from '../mobile-app/js/features/feed/starter-advice.js';
import { LOCAL_STORAGE_INVENTORY } from '../mobile-app/js/core/local-storage-inventory.js';

const live = getLibraryEntries();
assert.deepEqual(validateLibrary(live), [], 'live library stays valid');
assert.ok(LOCAL_STORAGE_INVENTORY.includes('tendai_advice_shown_v1'), 'advice log key is inventoried');

const NEW_IDS = [
  'starter-move-gradual',
  'starter-move-strength',
  'starter-nutrition-water',
  'starter-nutrition-timing',
];
for (const id of NEW_IDS) {
  const entry = live.find((e) => e.id === id);
  assert.ok(entry, `missing new entry ${id}`);
  assert.equal(entry.reviewed, false, `${id} stays unreviewed`);
  assert.equal(entry.sourceVerified, false, `${id} stays unverified`);
  assert.equal(isLibraryEntryEligible(entry, { today: '2026-12-23' }), false, `${id} is never shown while unverified`);
}

const timing = live.find((e) => e.id === 'starter-nutrition-timing');
assert.equal(timing.evidenceTier, 'C');
assert.equal(timing.wording, 'test');
assert.equal(
  isLibraryEntryEligible({ ...timing, reviewed: true, sourceVerified: true, wording: 'direct' }, { today: '2026-12-23' }),
  false,
  'tier C with direct is blocked',
);
assert.equal(
  isLibraryEntryEligible({ ...timing, reviewed: true, sourceVerified: true }, { today: '2026-12-23' }),
  true,
  'tier C with wording test may show once verified',
);

assert.equal(STARTER_ADVICE_CONFIG.sleepQuality.field, 'lifestyle.sleepQuality');
assert.equal(STARTER_ADVICE_CONFIG.sleepQuality.lowMax, 2);
assert.equal(STARTER_ADVICE_CONFIG.sleepQuality.lateEatMax, 3);
assert.equal(STARTER_ADVICE_CONFIG.lateEating.field, 'lifestyle.lateEating');
assert.equal(STARTER_ADVICE_CONFIG.activity.field, 'body.physicalActivity');
assert.equal(STARTER_ADVICE_CONFIG.stress.usualField, 'mind.stressLevel');
assert.equal(STARTER_ADVICE_CONFIG.stress.dailyField, 'day.stressLevel');
assert.equal(STARTER_ADVICE_CONFIG.stress.highMin, 4);
assert.equal(STARTER_ADVICE_CONFIG.water.field, 'day.water.current');
assert.equal(STARTER_ADVICE_CONFIG.water.lowMaxGlasses, 4);

const previewEnv = { hostname: '127.0.0.1', search: '?contentPreview=1', now: '2026-12-23' };
const prodEnv = { hostname: 'obrium.app', search: '', now: '2026-12-23' };

assert.equal(
  matchStarterTrigger('sleep', { profile: { lifestyle: { sleepQuality: 2 } }, surface: 'today' })?.entryId,
  'act-sleep-same-wake',
);
assert.equal(
  matchStarterTrigger('sleep', {
    profile: { lifestyle: { sleepQuality: 3, lateEating: 'often' } },
    surface: 'feed',
  })?.entryId,
  'starter-nutrition-timing',
);
assert.equal(
  matchStarterTrigger('move', { profile: { body: { physicalActivity: 'sedentary' } }, surface: 'feed' })?.entryId,
  'starter-move-gradual',
);
assert.equal(
  matchStarterTrigger('move', { profile: { body: { physicalActivity: 'light' } }, surface: 'feed' })?.entryId,
  'starter-move-gradual',
);
assert.equal(
  matchStarterTrigger('move', { profile: { body: { physicalActivity: 'moderate' } }, surface: 'feed' })?.entryId,
  'starter-move-strength',
);
assert.equal(
  matchStarterTrigger('move', { profile: { body: { physicalActivity: 'very-active' } }, surface: 'feed' })?.entryId,
  'starter-move-strength',
);
assert.equal(
  matchStarterTrigger('stress', { day: { stressLevel: 4 }, surface: 'today' })?.entryId,
  'act-stress-breathe',
);
assert.equal(
  matchStarterTrigger('stress', {
    profile: { mind: { stressLevel: 5 }, explicit: { 'mind.stressLevel': true } },
    surface: 'today',
  })?.entryId,
  'act-stress-breathe',
);
assert.equal(
  matchStarterTrigger('nutrition', { day: { water: { current: 3 } }, surface: 'feed' })?.entryId,
  'starter-nutrition-water',
);
assert.equal(matchStarterTrigger('sleep', { profile: {}, surface: 'feed' }), null);
assert.equal(matchStarterTrigger('move', { profile: {}, surface: 'feed' }), null);

const previewMove = getEntries(
  { focusArea: 'move', profile: { body: { physicalActivity: 'sedentary', age: 35 } }, now: '2026-12-23' },
  previewEnv,
);
assert.equal(previewMove?.id, 'starter-move-gradual', 'preview trigger selects move-gradual starter');

const previewStrength = getEntries(
  { focusArea: 'move', profile: { body: { physicalActivity: 'moderate', age: 35 } }, now: '2026-12-23' },
  previewEnv,
);
assert.equal(previewStrength?.id, 'starter-move-strength', 'preview trigger selects move-strength starter');

const previewSleep = getEntries(
  {
    focusArea: 'sleep',
    profile: { lifestyle: { sleepQuality: 3, lateEating: 'often' }, body: { age: 35 } },
    now: '2026-12-23',
  },
  previewEnv,
);
assert.equal(previewSleep?.id, 'starter-nutrition-timing', 'preview trigger selects nutrition-timing');

const previewWater = getEntries(
  { focusArea: 'nutrition', profile: { body: { age: 35 } }, day: { water: { current: 2 } }, now: '2026-12-23' },
  previewEnv,
);
assert.equal(previewWater?.id, 'starter-nutrition-water', 'preview trigger selects nutrition-water');

const prodMove = getEntries(
  { focusArea: 'move', profile: { body: { physicalActivity: 'sedentary', age: 35 } }, now: '2026-12-23' },
  prodEnv,
);
assert.ok(prodMove && prodMove.reviewed === true && prodMove.sourceVerified === true, 'unverified starter is not shown');
assert.notEqual(prodMove.id, 'starter-move-gradual');

const fallbackSleep = getEntries({ focusArea: 'sleep', profile: { body: { age: 35 } }, now: '2026-12-23' }, prodEnv);
assert.ok(fallbackSleep && fallbackSleep.reviewed === true, 'no data falls back to a verified fact');
assert.ok(!fallbackSleep.evidenceTier || fallbackSleep.evidenceTier === 'A', 'fallback has no personal tier B/C');

const todaySleep = selectTodayStep({
  areas: ['sleep'],
  slot: 'morning',
  dateKey: '2026-12-23',
  history: [],
  day: { sleepHours: 7, energy: 'Good', stressLevel: 2 },
  profile: { lifestyle: { sleepQuality: 2 } },
  preview: false,
});
assert.equal(todaySleep?.id, 'act-sleep-same-wake', 'sleep quality trigger selects same-wake');
assert.match(String(todaySleep?.because || ''), /Because you rated sleep 2\/5/);

const todayStress = selectTodayStep({
  areas: ['stress'],
  slot: 'evening',
  dateKey: '2026-12-23',
  history: [],
  day: { sleepHours: 7, energy: 'Good', stressLevel: 4 },
  profile: {},
  preview: false,
});
assert.equal(todayStress?.id, 'act-stress-breathe', 'daily stress trigger selects breathe');
assert.match(String(todayStress?.because || ''), /Because you rated stress 4\/5/);

const todayFallback = selectTodayStep({
  areas: ['sleep'],
  slot: 'morning',
  dateKey: '2026-12-23',
  history: [],
  day: { sleepHours: 7, energy: 'Good', stressLevel: 2 },
  profile: {},
  preview: false,
});
assert.ok(todayFallback && todayFallback.id, 'no data still offers a Today action');
assert.equal(String(todayFallback.because || ''), '', 'fallback has no because line');

const becauseKeys = [
  'feed.advice.because.sleepQuality',
  'feed.advice.because.lateEat',
  'feed.advice.because.activity',
  'feed.advice.because.stress',
  'feed.advice.because.water',
];
for (const key of becauseKeys) {
  assert.ok(String(EN[key] || '').trim(), `EN missing ${key}`);
  assert.ok(String(RU[key] || '').trim(), `RU missing ${key}`);
}
const missingRu = Object.keys(EN).filter((k) => !String(RU[k] ?? '').trim());
assert.equal(missingRu.length, 0, `EN/RU parity broken: ${missingRu.slice(0, 8).join(', ')}`);

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
await page.addInitScript(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_welcome_accepted', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep', 'move']));
  localStorage.setItem(
    'tendai-profile-state',
    JSON.stringify({
      body: { physicalActivity: 'sedentary', age: 35 },
      lifestyle: { sleepQuality: 2 },
    }),
  );
  localStorage.setItem(
    'tendai-day-state',
    JSON.stringify({
      date: '2026-12-23',
      sleep: { hours: 7 },
      energy: 'Good',
      stressLevel: 2,
    }),
  );
  window.__obriumClockOverride = '2026-12-23T08:00:00';
});
await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
await page.goto(`${baseUrl}/?contentPreview=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1600);
await page.evaluate(async () => {
  document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
  document.getElementById('centerBody')?.classList.add('view-feed');
  try {
    (await import('/js/features/settings/system-onboarding.js')).ensureOnboardingFocusAreasInFeed?.();
  } catch (_) {}
  window.switchView?.('feed');
  window.renderAgentReportsSection?.();
  window.renderTodayBlock?.();
});
await page.waitForTimeout(800);
const layout = await page.evaluate(() => {
  const becauseNodes = [...document.querySelectorAll('[data-uac-library-because], #todayBlockBecause')].filter(
    (el) => el && !el.hidden && String(el.textContent || '').trim(),
  );
  const card = document.querySelector('.uac-compact, #todayBlock');
  const overflow = becauseNodes.some((el) => el.scrollWidth > el.clientWidth + 1);
  const wider = becauseNodes.some((el) => {
    const box = el.getBoundingClientRect();
    return box.right > window.innerWidth + 1 || box.left < -1;
  });
  return {
    count: becauseNodes.length,
    texts: becauseNodes.map((el) => el.textContent.trim()),
    overflow,
    wider,
    vw: window.innerWidth,
    cardW: card ? Math.round(card.getBoundingClientRect().width) : 0,
  };
});
await browser.close();
assert.ok(layout.count >= 1, `because line missing at 360: ${JSON.stringify(layout)}`);
assert.equal(layout.overflow, false, `because line clips at 360: ${JSON.stringify(layout)}`);
assert.equal(layout.wider, false, `because line wider than 360: ${JSON.stringify(layout)}`);

console.log('OK verify-starter-advice', layout);
