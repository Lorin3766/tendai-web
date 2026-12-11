/**
 * Task 4 — Stage 1 Focus Area offer list (onboarding + Add Focus).
 * Usage: OBRIUM_URL=http://127.0.0.1:5501 node scripts/verify-task4-stage1-focus.mjs
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';
import {
  STAGE1_FOCUS_AREA_IDS,
  getStage1FocusAreas,
  STARTER_FOCUS_AREAS,
} from '../mobile-app/js/features/human-os/focus-areas.js';

assert.deepEqual(
  [...STAGE1_FOCUS_AREA_IDS],
  ['sleep', 'move', 'nutrition', 'stress'],
  'STAGE1_FOCUS_AREA_IDS constant',
);
assert.equal(getStage1FocusAreas().length, 4);
assert.equal(STARTER_FOCUS_AREAS.length, 9, 'full catalog stays for stored lookups');

const EXPECTED_IDS = ['sleep', 'move', 'nutrition', 'stress'];
const EXPECTED_NAMES = getStage1FocusAreas().map((a) => a.name);

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();

await page.addInitScript(() => {
  localStorage.clear();
  sessionStorage.clear();
});

await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);

// Lean onboarding: Welcome → AI consent → Focus Areas
await page.waitForSelector('.system-onboarding-overlay [data-os-next], [data-os-next]', {
  timeout: 20000,
  state: 'visible',
});
await page.click('[data-os-next]');
await page.waitForTimeout(400);
const ack = page.locator('[data-os-ack-ai]');
if (await ack.count()) {
  await ack.click();
  await page.waitForTimeout(400);
}

await page.waitForSelector('[data-os-focus-area]', { timeout: 15000, state: 'visible' });
const onboardingIds = await page.evaluate(() =>
  [...document.querySelectorAll('[data-os-focus-area]')].map((el) => el.getAttribute('data-os-focus-area')),
);
assert.deepEqual(onboardingIds, EXPECTED_IDS, `onboarding chips ${JSON.stringify(onboardingIds)}`);
const onboardingNames = await page.evaluate(() =>
  [...document.querySelectorAll('.system-onboarding-focus-name')].map((el) => el.textContent.trim()),
);
assert.deepEqual(onboardingNames, EXPECTED_NAMES, `onboarding names ${JSON.stringify(onboardingNames)}`);

// Finish onboarding with one area so we can open Add Focus.
await page.click('[data-os-focus-area="sleep"]');
await page.waitForTimeout(200);
await page.click('[data-os-finish]');
await page.waitForTimeout(2000);

// --- Add Focus wizard ---
await page.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay, .profile-modal-overlay').forEach((el) => el.remove());
  document.body.classList.remove('onboarding-active');
  if (typeof window.switchView === 'function') window.switchView('feed');
});
await page.waitForTimeout(800);

const addBtn = page.locator('#agentFeedAddBtn');
await addBtn.waitFor({ state: 'visible', timeout: 15000 });
await addBtn.click();
await page.waitForSelector('.deploy-tile[data-focus-area-id]', { timeout: 15000 });

const addFocusIds = await page.evaluate(() =>
  [...document.querySelectorAll('.deploy-tile[data-focus-area-id]')].map((el) =>
    el.getAttribute('data-focus-area-id'),
  ),
);
// Sleep already deployed from onboarding — remaining Stage 1 areas only.
const remaining = EXPECTED_IDS.filter((id) => id !== 'sleep');
assert.deepEqual(
  addFocusIds,
  remaining,
  `Add Focus tiles ${JSON.stringify(addFocusIds)} (expected remaining ${JSON.stringify(remaining)})`,
);

const hidden = await page.evaluate(() => {
  const banned = ['labs', 'longevity', 'skin', 'cardio', 'mental'];
  const ids = [
    ...document.querySelectorAll('.deploy-tile[data-focus-area-id], [data-os-focus-area]'),
  ].map((el) => el.getAttribute('data-focus-area-id') || el.getAttribute('data-os-focus-area'));
  return banned.filter((id) => ids.includes(id));
});
assert.deepEqual(hidden, [], `non-Stage-1 ids still offered: ${JSON.stringify(hidden)}`);

await browser.close();
console.log('OK verify-task4-stage1-focus', EXPECTED_IDS.join(','));
