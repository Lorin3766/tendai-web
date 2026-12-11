/**
 * Task 5 — Stage 1 asks ignore stored non-Stage-1 focus areas (e.g. longevity → supplements).
 * Usage: OBRIUM_URL=http://127.0.0.1:5501 node scripts/verify-task5-stage1-asks.mjs
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';
import {
  getNextProfileQuestion,
  STAGE1_TALK_FIELD_ALLOWLIST,
} from '../mobile-app/js/features/profile/profile-schema.js';
import { nextFocusAreaSignal } from '../mobile-app/js/features/profile/focus-area-signals.js';

assert.ok(!STAGE1_TALK_FIELD_ALLOWLIST.includes('health.supplements'));

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();
await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));

await page.addInitScript(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_welcome_accepted', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
  // Stored longevity must remain; Stage 1 asks must not target supplements.
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['longevity']));
  localStorage.setItem('tendai_talk_intro_ever_v1', '1');
  localStorage.setItem('tendai-profile-state', JSON.stringify({ body: {}, health: {}, mind: {}, lifestyle: {}, goals: {} }));
});

await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
await page.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
});

const resolved = await page.evaluate(async () => {
  const { getNextProfileQuestion } = await import('/js/features/profile/profile-schema.js');
  const { nextFocusAreaSignal } = await import('/js/features/profile/focus-area-signals.js');
  const { getSelectedFocusAreaIds, getVisibleFocusAreaIds } = await import(
    '/js/features/human-os/focus-areas.js'
  );
  const { getNextStep } = await import('/js/features/feed/next-step.js');
  const profile = JSON.parse(localStorage.getItem('tendai-profile-state') || '{}');
  const nextQ = getNextProfileQuestion(profile);
  const priority = nextFocusAreaSignal(profile);
  const step = getNextStep();
  return {
    stored: getSelectedFocusAreaIds(),
    visible: getVisibleFocusAreaIds(),
    nextPath: nextQ?.path || null,
    priorityPath: priority ? `${priority.section}.${priority.field}` : null,
    nextStepText: step?.text || null,
    nextStepPath: step?.path || null,
  };
});

console.log('task5 longevity seed', JSON.stringify(resolved));
assert.deepEqual(resolved.stored, ['longevity'], 'longevity must stay stored');
assert.deepEqual(resolved.visible, [], 'longevity not visible in Stage 1');
assert.equal(resolved.priorityPath, null, 'priority signal must not come from longevity');
assert.notEqual(resolved.nextPath, 'health.supplements', `Talk next was ${resolved.nextPath}`);
assert.ok(
  !String(resolved.nextPath || '').includes('supplements'),
  `Talk next path ${resolved.nextPath}`,
);
assert.ok(
  STAGE1_TALK_FIELD_ALLOWLIST.includes(resolved.nextPath),
  `Talk next must be Stage 1 allowlist, got ${resolved.nextPath}`,
);
assert.ok(
  !/supplement/i.test(String(resolved.nextStepText || '')),
  `Next step text: ${resolved.nextStepText}`,
);
assert.notEqual(resolved.nextStepPath, 'health.supplements');

// Talk UI: open Talk and ensure the pending prompt is not supplements.
await page.evaluate(() => window.switchView?.('talk'));
await page.waitForTimeout(1800);
const talkPath = await page.evaluate(() => {
  const el = document.querySelector('[data-profile-prompt-path]');
  return el?.getAttribute('data-profile-prompt-path') || null;
});
console.log('task5 talk prompt', talkPath);
assert.notEqual(talkPath, 'health.supplements');
if (talkPath) {
  assert.ok(STAGE1_TALK_FIELD_ALLOWLIST.includes(talkPath), `Talk UI path ${talkPath}`);
}

await browser.close();

// Node-side sanity (no focus areas in this JSDOM-less import — empty selection).
assert.equal(nextFocusAreaSignal({})?.field, undefined);
assert.notEqual(getNextProfileQuestion({})?.path, 'health.supplements');

console.log('OK verify-task5-stage1-asks');
