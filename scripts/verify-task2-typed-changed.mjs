/**
 * Task 2 — typed reply after "Something changed" must hit applyProfileTalkAnswer.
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
await page.route('**/api/**', (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ reply: 'ok' }) }),
);

await page.addInitScript(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_welcome_accepted', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep']));
  localStorage.setItem('tendai_talk_intro_ever_v1', '1');
  localStorage.setItem(
    'tendai-profile-state',
    JSON.stringify({ lifestyle: { sleepDuration: '7-8h' } }),
  );
  // Follow-up due: fact seen on a prior day.
  localStorage.setItem(
    'tendai_followups_v1',
    JSON.stringify({
      answers: [],
      seen: [{ path: 'lifestyle.sleepDuration', value: '7-8h', on: '2026-11-30' }],
      deferrals: [],
    }),
  );
});

await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1200);
await page.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay,.welcome-modal-overlay').forEach((e) => e.remove());
  window.switchView?.('talk');
});
await page.waitForTimeout(2200);

const followUp = await page.evaluate(() => {
  const el = [...document.querySelectorAll('[data-follow-up-ref]')].at(-1);
  return {
    text: el?.querySelector('.message-text')?.textContent || '',
    hasChanged: !!el?.querySelector('[data-followup-choice="changed"]'),
  };
});
assert.match(followUp.text, /Anything changed/i, `expected follow-up: ${followUp.text}`);
assert.ok(followUp.hasChanged, 'Something changed chip missing');

await page.click('[data-followup-choice="changed"]');
await page.waitForTimeout(900);

const reask = await page.evaluate(() => {
  const el = [...document.querySelectorAll('[data-profile-prompt-path="lifestyle.sleepDuration"]')].at(-1);
  return {
    path: el?.getAttribute('data-profile-prompt-path') || '',
    text: el?.querySelector('.message-text')?.textContent || '',
  };
});
assert.equal(reask.path, 'lifestyle.sleepDuration', 're-ask prompt missing');

// Typed reply (not a chip) — must save through applyProfileTalkAnswer.
await page.waitForSelector('#chatInput', { timeout: 10000 });
await page.fill('#chatInput', '8h+');
await page.click('#sendBtn');
await page.waitForTimeout(1500);

const after = await page.evaluate(() => {
  const profile = JSON.parse(localStorage.getItem('tendai-profile-state') || '{}');
  const apiWouldHaveBeenNeeded = false;
  return {
    sleepDuration: profile?.lifestyle?.sleepDuration || null,
    knows: document.getElementById('profileCompletenessMobile')?.textContent
      || document.getElementById('profileCompletenessDesktop')?.textContent
      || '',
  };
});

assert.equal(after.sleepDuration, '8h+', `typed reply did not save: ${after.sleepDuration}`);
assert.ok(
  /Obrium knows [1-9]/i.test(after.knows),
  `counter should reflect saved fact after typed path: ${after.knows}`,
);

await context.close();
await browser.close();
console.log('OK verify-task2-typed-changed');
