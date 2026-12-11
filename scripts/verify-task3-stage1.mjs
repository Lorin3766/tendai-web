/**
 * Task 3 — explicit answers, Stage 1 Talk allowlist, no duplicate pending prompt.
 * Usage: OBRIUM_URL=http://127.0.0.1:5501 node scripts/verify-task3-stage1.mjs
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';
import {
  getNextProfileQuestion,
  isProfileFieldAnswered,
  STAGE1_TALK_FIELD_ALLOWLIST,
  isStage1TalkField,
  getProfileQuestionCatalog,
} from '../mobile-app/js/features/profile/profile-schema.js';
import { parseProfileAnswer } from '../mobile-app/js/features/talk/profile-answer-parser.js';
import { getConversationalAsk } from '../mobile-app/js/features/talk/profile-answer-parser.js';

// --- 1. Explicit sentinel answers ---
assert.equal(isProfileFieldAnswered(3, 'stressLevel'), false, 'untouched stress 3');
assert.equal(isProfileFieldAnswered(3, 'stressLevel', { explicit: true }), true, 'explicit stress 3');
assert.equal(isProfileFieldAnswered(2, 'goalsPriority'), false, 'untouched priority 2');
assert.equal(isProfileFieldAnswered(2, 'goalsPriority', { explicit: true }), true, 'explicit priority 2');
assert.equal(isProfileFieldAnswered(3, 'healthVsEnergy'), false, 'untouched healthVsEnergy 3');
assert.equal(isProfileFieldAnswered(3, 'stress'), false, 'untouched legacy stress 3');

const stressQ = { sectionKey: 'mind', fieldKey: 'stressLevel', path: 'mind.stressLevel' };
const parsed3 = parseProfileAnswer(stressQ, '3');
assert.equal(parsed3.ok, true, `stress 3 should parse: ${JSON.stringify(parsed3)}`);
assert.equal(parsed3.value, 3);

const priorityQ = { sectionKey: 'body', fieldKey: 'goalsPriority', path: 'body.goalsPriority' };
const parsed2 = parseProfileAnswer(priorityQ, '2');
assert.equal(parsed2.ok, true, `priority 2 should parse: ${JSON.stringify(parsed2)}`);
assert.equal(parsed2.value, 2);

// --- 2. Stage 1 allowlist on catalog walk ---
assert.ok(STAGE1_TALK_FIELD_ALLOWLIST.includes('body.physicalActivity'));
assert.ok(STAGE1_TALK_FIELD_ALLOWLIST.includes('mind.stressLevel'));
assert.ok(STAGE1_TALK_FIELD_ALLOWLIST.includes('lifestyle.sleepDuration'));
assert.ok(STAGE1_TALK_FIELD_ALLOWLIST.includes('lifestyle.eatingPattern'));

const emptyNext = getNextProfileQuestion({});
assert.equal(emptyNext?.path, 'body.physicalActivity', `fresh → ${emptyNext?.path}`);

const afterMove = getNextProfileQuestion({
  body: { physicalActivity: 'moderate' },
  explicit: { 'body.physicalActivity': true },
});
assert.equal(afterMove?.path, 'mind.stressLevel', `after move → ${afterMove?.path}`);

for (const section of getProfileQuestionCatalog()) {
  for (const field of section.fields) {
    const path = `${section.key}.${field.key}`;
    if (!isStage1TalkField(section.key, field.key)) {
      // Non-allowlist must never be returned once Stage 1 fields are filled (no focus areas).
      continue;
    }
    assert.ok(
      STAGE1_TALK_FIELD_ALLOWLIST.includes(path),
      `${path} in allowlist helper`,
    );
  }
}

const stage1Done = {
  body: { physicalActivity: 'moderate', sexAtBirth: null },
  mind: { stressLevel: 3, anxietyFrequency: 'rarely' },
  lifestyle: {
    eatingPattern: 'regular',
    dietType: 'balanced',
    enoughProtein: 'yes',
    sugarSweets: 'rarely',
    lateEating: 'rarely',
    hydration: 'good',
    sleepDuration: '7-8h',
    sleepQuality: 4,
  },
  health: {},
  goals: { primaryGoals: [] },
  explicit: Object.fromEntries(STAGE1_TALK_FIELD_ALLOWLIST.map((p) => [p, true])),
};
assert.equal(getNextProfileQuestion(stage1Done), null, 'stage 1 complete → null');

// --- 3. Duplicate pending prompt on Talk reopen ---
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
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_welcome_accepted', '1');
  localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
});

await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
await page.evaluate(() => {
  document
    .querySelectorAll('.profile-modal-overlay, .system-onboarding-overlay, .welcome-modal-overlay')
    .forEach((el) => el.remove());
  localStorage.removeItem('tendai_chat_history');
});

await page.evaluate(() => {
  if (typeof window.switchView === 'function') window.switchView('talk');
});

const firstBot = page.locator('.talk-view .message.bot:not(.typing-indicator)').last();
await firstBot.waitFor({ state: 'visible', timeout: 45000 });
await page.waitForTimeout(2500);

const open = await page.evaluate(() => {
  const bots = [...document.querySelectorAll('.talk-view .message.bot:not(.typing-indicator)')];
  const last = bots[bots.length - 1];
  return {
    count: bots.length,
    path: last?.getAttribute('data-profile-prompt-path') || '',
    text: (last?.querySelector('.message-text')?.textContent || '').trim(),
  };
});

assert.equal(open.path, 'body.physicalActivity', `open path ${open.path}`);
assert.ok(open.count >= 1, 'at least one bot message');

await page.evaluate(() => {
  if (typeof window.switchView === 'function') window.switchView('feed');
});
await page.waitForTimeout(400);
await page.evaluate(() => {
  if (typeof window.switchView === 'function') window.switchView('talk');
});
await page.waitForTimeout(1500);

const reopen = await page.evaluate(() => {
  const bots = [...document.querySelectorAll('.talk-view .message.bot:not(.typing-indicator)')];
  const last = bots[bots.length - 1];
  return {
    count: bots.length,
    path: last?.getAttribute('data-profile-prompt-path') || '',
    text: (last?.querySelector('.message-text')?.textContent || '').trim(),
  };
});

assert.equal(reopen.path, open.path, 'same pending path on reopen');
assert.equal(reopen.count, open.count, `no duplicate bot message: open=${open.count} reopen=${reopen.count}`);
assert.equal(reopen.text, open.text, 'same prompt text');

// Explicit stressLevel 3 via Talk chip / apply path
await page.evaluate(() => {
  // Seed so next ask is stress, then answer 3 through the write path.
});
const stressAsk = getConversationalAsk({
  sectionKey: 'mind',
  fieldKey: 'stressLevel',
  path: 'mind.stressLevel',
});
assert.ok(/1–5|1-5/i.test(stressAsk) || /stressed/i.test(stressAsk), stressAsk);

const explicitSave = await page.evaluate(async () => {
  const { applyProfileTalkAnswer } = await import('/js/features/talk/profile-answer-parser.js');
  const { profileState } = await import('/js/state.js');
  const { isSectionFieldAnswered, getNextProfileQuestion } = await import(
    '/js/features/profile/profile-schema.js'
  );
  applyProfileTalkAnswer('body', 'physicalActivity', 'moderate');
  applyProfileTalkAnswer('mind', 'stressLevel', 3);
  const profile = profileState.get();
  return {
    answered: isSectionFieldAnswered(profile, 'mind', 'stressLevel'),
    explicit: profile.explicit?.['mind.stressLevel'] === true,
    value: profile.mind?.stressLevel,
    next: getNextProfileQuestion(profile)?.path || null,
  };
});
assert.equal(explicitSave.value, 3);
assert.equal(explicitSave.explicit, true);
assert.equal(explicitSave.answered, true);
assert.equal(explicitSave.next, 'mind.anxietyFrequency', `next after explicit 3: ${explicitSave.next}`);

await browser.close();
console.log('OK verify-task3-stage1');
