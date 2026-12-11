/**
 * Task 15e-A3 — Talk follow-up chips, lowercase label, multi hint, history scrub.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';
import {
  buildProfileFollowUp,
  PROFILE_ANSWERED_CHIPS,
  PROFILE_DECLINED_CHIPS,
} from '../mobile-app/js/features/talk/follow-ups.js';

const sleepSignal = { section: 'lifestyle', field: 'sleepDuration', echo: 'value' };

{
  const declined = buildProfileFollowUp({
    signal: sleepSignal,
    area: 'sleep',
    stated: { stored: 'prefer-not-say', echo: 'x' },
    seenOn: '2026-10-25',
  });
  assert.ok(declined);
  assert.equal(declined.text, 'Want to answer the sleep duration question now?');
  assert.deepEqual(
    declined.chips.map((c) => c.id),
    PROFILE_DECLINED_CHIPS.map((c) => c.id),
  );

  const answered = buildProfileFollowUp({
    signal: sleepSignal,
    area: 'sleep',
    stated: { stored: '7-8h', echo: 'x' },
    seenOn: '2026-10-25',
  });
  assert.ok(answered);
  assert.match(answered.text, /sleep duration/i);
  assert.ok(!/Sleep duration/.test(answered.text), `label must be lowercase: ${answered.text}`);
  assert.deepEqual(
    answered.chips.map((c) => c.id),
    PROFILE_ANSWERED_CHIPS.map((c) => c.id),
  );
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();
await page.route('**/api/**', (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
);

// --- Declined pending follow-up: chips + lowercase ---
await page.addInitScript(() => {
  localStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_welcome_accepted', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep']));
  localStorage.setItem('tendai_talk_intro_ever_v1', '1');
  localStorage.setItem(
    'tendai-profile-state',
    JSON.stringify({ lifestyle: { sleepDuration: 'prefer-not-say' } }),
  );
  // Declined follow-ups are due only for offset 1–7 days; pin "seen" to local yesterday
  // (not UTC — toISOString can land on "today" after evening in US timezones).
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const yesterday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  localStorage.setItem(
    'tendai_followups_v1',
    JSON.stringify({
      answers: [],
      seen: [{ path: 'lifestyle.sleepDuration', value: 'prefer-not-say', on: yesterday }],
      deferrals: [],
    }),
  );
});
await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
await page.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay,.welcome-modal-overlay').forEach((e) => e.remove());
  window.switchView?.('talk');
});
await page.waitForTimeout(2000);

const declinedUi = await page.evaluate(() => {
  const el = [...document.querySelectorAll('[data-follow-up-ref]')].at(-1);
  return {
    text: el?.querySelector('.message-text')?.textContent || '',
    chips: [...(el?.querySelectorAll('[data-followup-choice]') || [])].map((b) => b.textContent.trim()),
  };
});
assert.match(declinedUi.text, /Want to answer the sleep duration question now\?/i);
assert.ok(!/Sleep duration/.test(declinedUi.text), `UI label must be lowercase: ${declinedUi.text}`);
assert.deepEqual(declinedUi.chips, ['Answer now', 'Not now', "Don't ask again"]);

// Answer now → question with tap options
await page.click('[data-followup-choice="answer-now"]');
await page.waitForTimeout(800);
const afterAnswerNow = await page.evaluate(() => {
  const prompts = [...document.querySelectorAll('[data-profile-prompt-path="lifestyle.sleepDuration"]')];
  const last = prompts.at(-1);
  return {
    path: last?.getAttribute('data-profile-prompt-path') || '',
    taps: [...(last?.querySelectorAll('.talk-clarify-tap') || [])].length,
    rather: !!last?.querySelector('[data-talk-rather]'),
  };
});
assert.equal(afterAnswerNow.path, 'lifestyle.sleepDuration');
assert.ok(afterAnswerNow.taps >= 2, `Answer now must show tap options, got ${afterAnswerNow.taps}`);
assert.ok(afterAnswerNow.rather, 'Answer now question must keep Rather not say');

await context.close();

// --- Answered pending follow-up chips ---
const ctx2 = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const page2 = await ctx2.newPage();
await page2.route('**/api/**', (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
);
await page2.addInitScript(() => {
  localStorage.clear();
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
  localStorage.setItem(
    'tendai_followups_v1',
    JSON.stringify({
      answers: [],
      seen: [{ path: 'lifestyle.sleepDuration', value: '7-8h', on: '2026-11-30' }],
      deferrals: [],
    }),
  );
});
await page2.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
await page2.waitForTimeout(1200);
await page2.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay,.welcome-modal-overlay').forEach((e) => e.remove());
  window.switchView?.('talk');
});
await page2.waitForTimeout(2000);
const answeredUi = await page2.evaluate(() => {
  const el = [...document.querySelectorAll('[data-follow-up-ref]')].at(-1);
  return {
    text: el?.querySelector('.message-text')?.textContent || '',
    chips: [...(el?.querySelectorAll('[data-followup-choice]') || [])].map((b) => b.textContent.trim()),
  };
});
assert.match(answeredUi.text, /Last time you said .+ for sleep duration\. Anything changed\?/i);
assert.deepEqual(answeredUi.chips, [
  'About the same',
  'Something changed',
  'Not now',
  "Don't ask again",
]);
await ctx2.close();

// --- History restore reattaches chips; migration hides broken copy ---
const ctx3 = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const page3 = await ctx3.newPage();
await page3.route('**/api/**', (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
);
await page3.addInitScript(() => {
  localStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_welcome_accepted', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep']));
  localStorage.setItem('tendai_talk_intro_ever_v1', '1');
  localStorage.setItem(
    'tendai-profile-state',
    JSON.stringify({ lifestyle: { sleepDuration: 'prefer-not-say' } }),
  );
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const yesterday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  localStorage.setItem(
    'tendai_followups_v1',
    JSON.stringify({
      answers: [],
      seen: [{ path: 'lifestyle.sleepDuration', value: 'prefer-not-say', on: yesterday }],
      deferrals: [],
    }),
  );
  const ts = Date.now() - 120000;
  localStorage.setItem(
    'tendai_chat_history',
    JSON.stringify([
      {
        id: 'bad',
        text: 'You mentioned about prefer not to say of sleep. Anything changed?',
        type: 'ai',
        timestamp: ts,
      },
      {
        id: 'keep',
        text: 'Hello from earlier',
        type: 'user',
        timestamp: ts + 1000,
      },
      {
        id: 'fu',
        text: 'Want to answer the Sleep duration question now?',
        type: 'ai',
        timestamp: ts + 2000,
        followUpRef: 'lifestyle.sleepDuration|prefer-not-say',
      },
    ]),
  );
});
await page3.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
await page3.waitForTimeout(1200);
await page3.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay,.welcome-modal-overlay').forEach((e) => e.remove());
  window.switchView?.('talk');
});
await page3.waitForTimeout(2200);
const migrated = await page3.evaluate(() => {
  const texts = [...document.querySelectorAll('.message .message-text')].map((el) => el.textContent || '');
  const fu = [...document.querySelectorAll('[data-follow-up-ref]')].at(-1);
  let history = [];
  try {
    history = JSON.parse(localStorage.getItem('tendai_chat_history') || '[]');
  } catch (_) {}
  return {
    texts,
    chips: [...(fu?.querySelectorAll('[data-followup-choice]') || [])].map((b) => b.textContent.trim()),
    fuText: fu?.querySelector('.message-text')?.textContent || '',
    historyTexts: history.map((m) => m.text),
  };
});
assert.ok(
  !migrated.texts.some((t) => /prefer not to say|mentioned about/i.test(t)),
  `broken copy still visible: ${migrated.texts.join(' | ')}`,
);
assert.ok(
  !migrated.historyTexts.some((t) => /prefer not to say|mentioned about/i.test(String(t || ''))),
  `broken copy still stored: ${migrated.historyTexts.join(' | ')}`,
);
assert.ok(migrated.texts.some((t) => t === 'Hello from earlier'), 'unrelated history must remain');
assert.deepEqual(migrated.chips, ['Answer now', 'Not now', "Don't ask again"]);
assert.match(migrated.fuText, /sleep duration/i);
await ctx3.close();

// --- Multi (supplements): Type your answer below. ---
const ctx4 = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const page4 = await ctx4.newPage();
await page4.route('**/api/**', (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
);
await page4.addInitScript(() => {
  localStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_welcome_accepted', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['nutrition']));
  localStorage.setItem('tendai_talk_intro_ever_v1', '1');
  // Fill earlier health fields so next pending can be supplements when asked via Talk open path.
  localStorage.setItem(
    'tendai-profile-state',
    JSON.stringify({
      body: { name: 'Alex', age: 30, sex: 'male', height: 180, weight: 75 },
      lifestyle: {
        sleepDuration: '7-8h',
        sleepQuality: 4,
        dietType: 'omnivore',
        eatingPattern: 'regular',
        physicalActivity: 'moderate',
      },
      health: {
        conditions: ['none'],
        prescriptionMedications: ['none'],
      },
      mind: { stressLevel: 3 },
      goals: { primaryGoals: 'energy' },
    }),
  );
});
await page4.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
await page4.waitForTimeout(1200);
const multi = await page4.evaluate(async () => {
  document.querySelectorAll('.system-onboarding-overlay,.welcome-modal-overlay').forEach((e) => e.remove());
  window.switchView?.('talk');
  await new Promise((r) => setTimeout(r, 800));
  const tc = window.__obriumTalkComponent;
  if (!tc?.askNextProfileQuestion) return { found: false, error: 'no talk component' };
  await tc.askNextProfileQuestion({
    sectionKey: 'health',
    fieldKey: 'supplements',
    path: 'health.supplements',
    fieldLabel: 'Supplements',
    sectionLabel: 'Health',
  });
  await new Promise((r) => setTimeout(r, 400));
  const el = document.querySelector('[data-profile-prompt-path="health.supplements"]');
  return {
    hint: el?.querySelector('[data-talk-type-hint]')?.textContent || '',
    rather: el?.querySelector('[data-talk-rather]')?.textContent || '',
    taps: [...(el?.querySelectorAll('.talk-clarify-tap') || [])].length,
    found: !!el,
  };
});
assert.ok(multi.found, 'supplements question not shown in Talk');
assert.equal(multi.hint, 'Type your answer below.');
assert.equal(multi.rather, 'Rather not say');
assert.equal(multi.taps, 0, 'multi must not invent choice chips');

await ctx4.close();
await browser.close();
console.log('OK verify-task15e-a3');
