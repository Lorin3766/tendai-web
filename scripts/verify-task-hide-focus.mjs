/**
 * Hide / restore Focus Area from Feed (non-destructive).
 * Covers: keep data on hide, Hidden label + restore, Talk/Next step skip hidden, last-visible guard.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();
await page.route('**/api/**', (r) =>
  r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
);

await page.addInitScript(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_welcome_accepted', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep', 'move', 'stress']));
  localStorage.setItem('tendai_talk_intro_ever_v1', '1');
  localStorage.setItem(
    'tendai-profile-state',
    JSON.stringify({
      lifestyle: { sleepDuration: '7-8h' },
      body: {},
      mind: {},
      health: {},
      goals: {},
      explicit: { 'lifestyle.sleepDuration': true },
    }),
  );
});

await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
await page.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
});

// Deploy Feed cards for the three selected areas if missing.
await page.evaluate(async () => {
  const { deployOnboardingFocusAreas } = await import(
    '/js/features/settings/system-onboarding.js'
  );
  deployOnboardingFocusAreas(['sleep', 'move', 'stress']);
  if (typeof window.renderAgentReportsSection === 'function') window.renderAgentReportsSection();
  if (typeof window.updateNextStepDisplay === 'function') window.updateNextStepDisplay();
});
await page.waitForTimeout(800);

const before = await page.evaluate(async () => {
  const { getSelectedFocusAreaIds, getVisibleFocusAreaIds, getHiddenFocusAreaIds } = await import(
    '/js/features/human-os/focus-areas.js'
  );
  const { getNextProfileQuestion } = await import('/js/features/profile/profile-schema.js');
  const { profileState } = await import('/js/state.js');
  const cards = [...document.querySelectorAll('.universal-agent-card[data-focus-area-id]')].map(
    (el) => el.getAttribute('data-focus-area-id'),
  );
  return {
    selected: getSelectedFocusAreaIds(),
    visible: getVisibleFocusAreaIds(),
    hidden: getHiddenFocusAreaIds(),
    cards,
    sleepDuration: profileState.get()?.lifestyle?.sleepDuration || null,
    nextPath: getNextProfileQuestion(profileState.get())?.path || null,
    nextStep: window.getNextStep?.()?.path || window.getNextStep?.()?.text || null,
  };
});
console.log('before', JSON.stringify(before));
assert.deepEqual(before.selected.slice().sort(), ['move', 'sleep', 'stress']);
assert.ok(before.cards.includes('sleep'), 'sleep card present');
assert.ok(before.cards.includes('move'), 'move card present');
assert.equal(before.sleepDuration, '7-8h');

// --- (2) Hide sleep: visible list drops it; selection + profile answer stay ---
const hideSleep = await page.evaluate(async () => {
  const { hideFocusAreaId, getSelectedFocusAreaIds, getVisibleFocusAreaIds, getHiddenFocusAreaIds } =
    await import('/js/features/human-os/focus-areas.js');
  const result = hideFocusAreaId('sleep');
  if (typeof window.renderAgentReportsSection === 'function') window.renderAgentReportsSection();
  if (typeof window.updateNextStepDisplay === 'function') window.updateNextStepDisplay();
  const { profileState } = await import('/js/state.js');
  const { getNextProfileQuestion } = await import('/js/features/profile/profile-schema.js');
  await new Promise((r) => setTimeout(r, 50));
  return {
    result,
    selected: getSelectedFocusAreaIds(),
    visible: getVisibleFocusAreaIds(),
    hidden: getHiddenFocusAreaIds(),
    cards: [...document.querySelectorAll('.universal-agent-card[data-focus-area-id]')].map((el) =>
      el.getAttribute('data-focus-area-id'),
    ),
    sleepDuration: profileState.get()?.lifestyle?.sleepDuration || null,
    nextPath: getNextProfileQuestion(profileState.get())?.path || null,
    toast: document.getElementById('obrium-hide-focus-toast')?.textContent?.replace(/\s+/g, ' ').trim() || null,
  };
});
// Trigger toast via UI path as well after API hide — show toast manually for assertion of API path first.
console.log('after hide sleep', JSON.stringify(hideSleep));
assert.equal(hideSleep.result.ok, true);
assert.deepEqual(hideSleep.selected.slice().sort(), ['move', 'sleep', 'stress']);
assert.ok(!hideSleep.visible.includes('sleep'), 'sleep not visible');
assert.ok(hideSleep.hidden.includes('sleep'));
assert.ok(!hideSleep.cards.includes('sleep'), 'sleep card gone from Feed');
assert.equal(hideSleep.sleepDuration, '7-8h', 'profile answer kept');
assert.notEqual(hideSleep.nextPath, 'lifestyle.sleepDuration');
assert.notEqual(hideSleep.nextPath, 'lifestyle.sleepQuality');

// --- (5) Talk / Next step do not target hidden sleep ---
const askAfterHide = await page.evaluate(async () => {
  const { nextFocusAreaSignal } = await import('/js/features/profile/focus-area-signals.js');
  const { getNextProfileQuestion } = await import('/js/features/profile/profile-schema.js');
  const { profileState } = await import('/js/state.js');
  const profile = profileState.get();
  const priority = nextFocusAreaSignal(profile);
  const next = getNextProfileQuestion(profile);
  const step = window.getNextStep?.();
  return {
    priorityArea: priority?.focusArea || null,
    priorityPath: priority ? `${priority.section}.${priority.field}` : null,
    nextPath: next?.path || null,
    stepText: step?.text || null,
    stepPath: step?.path || null,
  };
});
console.log('asks after hide', JSON.stringify(askAfterHide));
assert.notEqual(askAfterHide.priorityArea, 'sleep');
assert.notEqual(askAfterHide.priorityPath, 'lifestyle.sleepDuration');
assert.notEqual(askAfterHide.priorityPath, 'lifestyle.sleepQuality');
assert.notEqual(askAfterHide.nextPath, 'lifestyle.sleepDuration');
assert.notEqual(askAfterHide.nextPath, 'lifestyle.sleepQuality');
assert.ok(
  askAfterHide.nextPath === 'body.physicalActivity' ||
    askAfterHide.nextPath === 'mind.stressLevel' ||
    askAfterHide.nextPath === 'mind.anxietyFrequency',
  `expected move/stress ask, got ${askAfterHide.nextPath}`,
);
assert.notEqual(askAfterHide.stepPath, 'lifestyle.sleepDuration');
assert.notEqual(askAfterHide.stepPath, 'lifestyle.sleepQuality');

// --- (4) Add Focus shows Hidden label; restore brings card + asks back ---
await page.evaluate(() => {
  if (typeof window.openUltimateAgentCreatorModalAfterPurge === 'function') {
    window.openUltimateAgentCreatorModalAfterPurge(() => {
      if (typeof window.renderAgentReportsSection === 'function') window.renderAgentReportsSection();
    });
  }
});
await page.waitForTimeout(600);
const picker = await page.evaluate(() => {
  const hiddenTile = document.querySelector('[data-focus-area-restore="1"][data-focus-area-id="sleep"]');
  return {
    open: !!document.getElementById('obrium-ultimate-agent-creator-overlay'),
    hasHiddenTile: !!hiddenTile,
    label: hiddenTile?.querySelector('.deploy-tile-hidden-label')?.textContent?.trim() || null,
    title: hiddenTile?.querySelector('.deploy-tile-title')?.textContent?.replace(/\s+/g, ' ').trim() || null,
  };
});
console.log('picker', JSON.stringify(picker));
assert.ok(picker.open, 'Add Focus open');
assert.ok(picker.hasHiddenTile, 'sleep shown as hidden');
assert.equal(picker.label, 'Hidden');

await page.click('[data-focus-area-restore="1"][data-focus-area-id="sleep"]');
await page.waitForTimeout(800);

const afterRestore = await page.evaluate(async () => {
  const { getVisibleFocusAreaIds, getHiddenFocusAreaIds } = await import(
    '/js/features/human-os/focus-areas.js'
  );
  const { profileState } = await import('/js/state.js');
  return {
    visible: getVisibleFocusAreaIds(),
    hidden: getHiddenFocusAreaIds(),
    cards: [...document.querySelectorAll('.universal-agent-card[data-focus-area-id]')].map((el) =>
      el.getAttribute('data-focus-area-id'),
    ),
    sleepDuration: profileState.get()?.lifestyle?.sleepDuration || null,
    modalOpen: !!document.getElementById('obrium-ultimate-agent-creator-overlay'),
  };
});
console.log('after restore', JSON.stringify(afterRestore));
assert.ok(afterRestore.visible.includes('sleep'));
assert.ok(!afterRestore.hidden.includes('sleep'));
assert.ok(afterRestore.cards.includes('sleep'));
assert.equal(afterRestore.sleepDuration, '7-8h');
assert.equal(afterRestore.modalOpen, false);

// --- (6) Last visible cannot be hidden ---
await page.evaluate(async () => {
  const { hideFocusAreaId } = await import('/js/features/human-os/focus-areas.js');
  hideFocusAreaId('sleep');
  hideFocusAreaId('move');
  if (typeof window.renderAgentReportsSection === 'function') window.renderAgentReportsSection();
});
await page.waitForTimeout(300);
const lastGuard = await page.evaluate(async () => {
  const { hideFocusAreaId, getVisibleFocusAreaIds, getHiddenFocusAreaIds } = await import(
    '/js/features/human-os/focus-areas.js'
  );
  const visible = getVisibleFocusAreaIds();
  const only = visible[0];
  const result = hideFocusAreaId(only);
  return {
    visible,
    only,
    result,
    hidden: getHiddenFocusAreaIds(),
  };
});
console.log('last guard', JSON.stringify(lastGuard));
assert.equal(lastGuard.visible.length, 1);
assert.equal(lastGuard.result.ok, false);
assert.equal(lastGuard.result.reason, 'last');
assert.ok(!lastGuard.hidden.includes(lastGuard.only), 'last id not added to hidden');

// UI message when hiding last via menu
await page.evaluate(() => {
  if (typeof window.renderAgentReportsSection === 'function') window.renderAgentReportsSection();
});
await page.waitForTimeout(400);
const lastCard = await page.evaluate(() => {
  const id = document.querySelector('.universal-agent-card[data-focus-area-id]')?.getAttribute('data-focus-area-id');
  const card = document.querySelector(`.universal-agent-card[data-focus-area-id="${id}"]`);
  if (!card) return null;
  card.querySelector('[data-uac-expand-toggle]')?.click();
  return id;
});
await page.waitForTimeout(200);
if (lastCard) {
  await page.click('.universal-agent-card .agent-card-menu-trigger');
  await page.waitForTimeout(150);
  await page.click('[data-agent-menu="hide"]');
  await page.waitForTimeout(200);
  const msg = await page.evaluate(
    () => document.getElementById('obrium-hide-focus-toast')?.textContent?.trim() || '',
  );
  console.log('last message', msg);
  assert.ok(/Keep at least one focus area/i.test(msg), `expected last-visible message, got ${msg}`);
}

await browser.close();
console.log('OK verify-task-hide-focus');
