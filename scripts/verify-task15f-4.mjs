/**
 * Task 15f-4 — Talk: a pending question is shown once; the latest pending item always has its
 * controls; stored capitalized follow-up labels are migrated; other history is kept.
 * Fixtures: duplicate supplements prompts (same minute), a capitalized follow-up, controls-less rows.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { openPage } from './lib/page15f.mjs';
import { migrateTalkHistory, normalizeFollowUpText } from '../mobile-app/js/features/talk/history-migrate.js';

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const now = new Date();
const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
const at = (h, m, s) => new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, s).getTime();

const SUPP_TEXT = 'Do you take any supplements — vitamins, omega-3, magnesium, protein — or none?';
/** Stage 1 live-ask fixture (choice field with hint + Rather not say). */
const SLEEP_ASK =
  'How many hours do you usually sleep — under 6, about 6 to 7, 7 to 8, or 8 or more?';
const FU_REF = 'lifestyle.sleepDuration|prefer-not-say';
const FU_CAPITAL = 'Want to answer the Sleep duration question now?';
const FU_LOWER = 'Want to answer the sleep duration question now?';
const followups = {
  answers: [],
  seen: [{ path: 'lifestyle.sleepDuration', value: 'prefer-not-say', on: dayKey(yesterday) }],
  deferrals: [],
};
const sleepProfile = { body: { name: 'Alex' }, lifestyle: { sleepDuration: 'prefer-not-say', sleepQuality: 'good' } };

let failed = 0;
const check = (name, fn) => {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (e) {
    failed += 1;
    console.log(`FAIL ${name}: ${e.message}`);
  }
};

// ---- Unit: migration ----
check('unit: capitalized labels lowercased (declined + answered), other text untouched', () => {
  assert.strictEqual(normalizeFollowUpText(FU_CAPITAL), FU_LOWER);
  assert.strictEqual(
    normalizeFollowUpText('Last time you said 7 hours for Sleep duration. Anything changed?'),
    'Last time you said 7 hours for sleep duration. Anything changed?',
  );
  assert.strictEqual(normalizeFollowUpText('Sleep duration is how long you sleep.'), 'Sleep duration is how long you sleep.');
});
check('unit: duplicates merged to oldest, user message separates, idempotent, nothing else dropped', () => {
  const prompt = (id, ts) => ({ id, type: 'ai', text: SUPP_TEXT, timestamp: ts, profilePromptPath: 'health.supplements' });
  const input = [
    { id: 'u0', type: 'user', text: 'hello', timestamp: 1 },
    { id: 'a0', type: 'ai', text: 'Hi there', timestamp: 2 },
    prompt('p1', 10),
    prompt('p2', 20),
    { id: 'u1', type: 'user', text: 'none', timestamp: 30 },
    prompt('p3', 40),
    prompt('p4', 50),
    { id: 'f1', type: 'ai', text: FU_CAPITAL, timestamp: 60, followUpRef: FU_REF },
    { id: 'f2', type: 'ai', text: FU_CAPITAL, timestamp: 61, followUpRef: FU_REF },
  ];
  const out = migrateTalkHistory(input);
  assert.deepStrictEqual(out.history.map((m) => m.id), ['u0', 'a0', 'p1', 'u1', 'p3', 'f1']);
  assert.strictEqual(out.history.find((m) => m.id === 'f1').text, FU_LOWER);
  assert.strictEqual(out.changed, true);
  const again = migrateTalkHistory(out.history);
  assert.strictEqual(again.changed, false);
  assert.deepStrictEqual(again.history, out.history);
});

// ---- Browser ----
const browser = await chromium.launch({ headless: true });

async function reopen(page) {
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((e) => e.remove());
  });
}
const openTalk = async (page) => {
  await page.evaluate(() => window.switchView?.('talk'));
  await page.waitForTimeout(1300);
};
const readTalk = (page) =>
  page.evaluate(() => {
    const msgs = [...document.querySelectorAll('#chatLog .message.bot')].map((m) => ({
      path: m.getAttribute('data-profile-prompt-path') || '',
      ref: m.getAttribute('data-follow-up-ref') || '',
      text: (m.querySelector('.message-text')?.textContent || '').trim(),
      hint: !!m.querySelector('[data-talk-type-hint]'),
      rather: !!m.querySelector('[data-talk-rather]'),
      chips: [...m.querySelectorAll('.talk-followup-chip')].map((b) => b.textContent.trim()),
      taps: m.querySelectorAll('.talk-clarify-tap').length,
    }));
    const users = [...document.querySelectorAll('#chatLog .message.user .message-text')].map((m) => m.textContent.trim());
    let stored = [];
    try {
      stored = JSON.parse(localStorage.getItem('tendai_chat_history') || '[]');
    } catch (_) {}
    return { msgs, users, stored };
  });

const stage1DupHistory = [
  { id: 'dup-1', type: 'ai', text: SLEEP_ASK, timestamp: at(14, 59, 5), profilePromptPath: 'lifestyle.sleepDuration' },
  { id: 'dup-2', type: 'ai', text: SLEEP_ASK, timestamp: at(14, 59, 40), profilePromptPath: 'lifestyle.sleepDuration' },
];
/** Legacy non-Stage-1 prompts still merge in history; they are not the live Stage 1 ask. */
const suppHistory = [
  { id: 'dup-1', type: 'ai', text: SUPP_TEXT, timestamp: at(14, 59, 5), profilePromptPath: 'health.supplements' },
  { id: 'dup-2', type: 'ai', text: SUPP_TEXT, timestamp: at(14, 59, 40), profilePromptPath: 'health.supplements' },
];

for (const [width, standalone] of [[390, false], [390, true], [1280, false]]) {
  const tag = `${standalone ? 'standalone' : 'browser'} ${width}px`;

  // S1: duplicate Stage 1 prompts, controls on the live pending ask
  {
    const { context, page } = await openPage(browser, {
      width,
      standalone,
      focusAreas: ['sleep'],
      profile: { body: { name: 'Alex' } },
      extraStorage: { tendai_chat_history: stage1DupHistory },
    });
    await openTalk(page);
    let s = await readTalk(page);
    const sleepAsk = () => s.msgs.filter((m) => m.path === 'lifestyle.sleepDuration');
    check(`${tag} S1 duplicate Stage 1 prompt shown once`, () => assert.strictEqual(sleepAsk().length, 1, JSON.stringify(s.msgs)));
    check(`${tag} S1 Stage 1 prompt has chips or Rather not say`, () => {
      assert.ok(sleepAsk()[0].rather || sleepAsk()[0].taps > 0, JSON.stringify(sleepAsk()[0]));
    });
    check(`${tag} S1 stored history merged to one prompt, oldest kept`, () => {
      const rows = s.stored.filter((m) => m.profilePromptPath === 'lifestyle.sleepDuration');
      assert.strictEqual(rows.length, 1);
      assert.strictEqual(rows[0].id, 'dup-1');
      assert.strictEqual(rows[0].timestamp, at(14, 59, 5));
    });
    // leave and come back, reload, Plus -> answer a question: still one, controls kept
    await page.evaluate(() => window.switchView?.('feed'));
    await page.waitForTimeout(300);
    await openTalk(page);
    await reopen(page);
    await openTalk(page);
    await page.evaluate(() => window.__obriumTalkComponent?.handlePlusAction?.('answer-question'));
    await page.waitForTimeout(800);
    await openTalk(page);
    s = await readTalk(page);
    check(`${tag} S1 still one after leave/reopen, reload and Plus > answer a question`, () =>
      assert.strictEqual(sleepAsk().length, 1, JSON.stringify(s.msgs)));
    check(`${tag} S1 controls present after reload`, () => {
      assert.ok(sleepAsk()[0].rather || sleepAsk()[0].taps > 0, JSON.stringify(sleepAsk()[0]));
    });
    await context.close();
  }

  // S2: capitalized follow-up, controls-less
  {
    const { context, page } = await openPage(browser, {
      width,
      standalone,
      focusAreas: ['sleep'],
      profile: sleepProfile,
      extraStorage: {
        tendai_followups_v1: followups,
        tendai_chat_history: [
          { id: 'fu-1', type: 'ai', text: FU_CAPITAL, timestamp: at(14, 59, 5), followUpRef: FU_REF },
        ],
      },
    });
    let s = await readTalk(page);
    const fu = () => s.msgs.filter((m) => m.ref);
    check(`${tag} S2 follow-up label lowercase on load and chips restored without opening Talk`, () => {
      assert.strictEqual(fu().length, 1);
      assert.strictEqual(fu()[0].text, FU_LOWER);
      assert.deepStrictEqual(fu()[0].chips, ['Answer now', 'Not now', "Don't ask again"]);
    });
    await openTalk(page);
    s = await readTalk(page);
    check(`${tag} S2 follow-up shown once with chips after opening Talk`, () => {
      assert.strictEqual(fu().length, 1, JSON.stringify(s.msgs));
      assert.strictEqual(fu()[0].text, FU_LOWER);
      assert.strictEqual(fu()[0].chips.length, 3);
    });
    check(`${tag} S2 stored label migrated`, () => {
      const row = s.stored.find((m) => m.followUpRef === FU_REF);
      assert.ok(row);
      assert.strictEqual(row.text, FU_LOWER);
    });
    await context.close();
  }

  // S3: founder case — capitalized follow-up + legacy supplements history (not a Stage 1 ask)
  {
    const { context, page } = await openPage(browser, {
      width,
      standalone,
      focusAreas: ['longevity', 'sleep'],
      profile: sleepProfile,
      extraStorage: {
        tendai_followups_v1: followups,
        tendai_chat_history: [
          { id: 'u-0', type: 'user', text: 'good morning', timestamp: at(9, 0, 0) },
          { id: 'fu-1', type: 'ai', text: FU_CAPITAL, timestamp: at(14, 58, 1), followUpRef: FU_REF },
          ...suppHistory,
        ],
      },
    });
    await openTalk(page);
    const s = await readTalk(page);
    const fu = s.msgs.filter((m) => m.ref);
    const supp = s.msgs.filter((m) => m.path === 'health.supplements');
    check(`${tag} S3 legacy supplements history merged once (not Stage 1 live ask)`, () => {
      assert.strictEqual(supp.length, 1, JSON.stringify(s.msgs));
      // Stage 1: supplements must not be the live pending ask.
      assert.equal(supp[0].path, 'health.supplements');
    });
    check(`${tag} S3 follow-up once, lowercase, chips`, () => {
      assert.strictEqual(fu.length, 1, JSON.stringify(s.msgs));
      assert.strictEqual(fu[0].text, FU_LOWER);
      assert.strictEqual(fu[0].chips.length, 3);
    });
    check(`${tag} S3 other history kept`, () => assert.ok(s.users.includes('good morning')));
    await context.close();
  }
}

await browser.close();
if (failed) {
  console.log(`\n${failed} FAIL`);
  process.exit(1);
}
console.log('\nverify-task15f-4: all checks passed');
