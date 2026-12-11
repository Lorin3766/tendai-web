/**
 * Task 15h — answer hints in Talk belong to the pending question only.
 * Once a question is answered or declined, its chips, "Type your answer below" and "Rather not say"
 * disappear, the "Saved:" / "Okay, skipped." reply carries none, and they do not return after reload.
 * The pending question (including a new question and a due follow-up) still shows its controls.
 * Also covers histories stored by older builds, where the reply carried the next question's path.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { openPage } from './lib/page15f.mjs';
import { showTalk } from './lib/states15g.mjs';

const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
const at = (m) => now.getTime() - m * 60000;

/** Every Talk message with its control flags; `pending` marks the item that may keep controls. */
async function readTalk(page) {
  return page.evaluate(() => {
    const msgs = [...document.querySelectorAll('.talk-view .message:not(.typing-indicator)')];
    let pendingIdx = -1;
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      if (!msgs[i].classList.contains('bot')) break;
      if (msgs[i].getAttribute('data-profile-prompt-path') || msgs[i].getAttribute('data-follow-up-ref')) {
        pendingIdx = i;
        break;
      }
    }
    return msgs.map((m, i) => ({
      i,
      bot: m.classList.contains('bot'),
      path: m.getAttribute('data-profile-prompt-path') || '',
      ref: m.getAttribute('data-follow-up-ref') || '',
      text: (m.querySelector('.message-text')?.textContent || '').trim(),
      taps: m.querySelectorAll('.talk-clarify-tap').length,
      hint: m.querySelectorAll('[data-talk-type-hint]').length,
      rather: m.querySelectorAll('[data-talk-rather]').length,
      followChips: m.querySelectorAll('.talk-followup-chip:not(:disabled)').length,
      pending: i === pendingIdx,
    }));
  });
}

const isReaction = (t) => /^(Saved: |Okay, skipped\.)/.test(t);

function assertOnlyPendingHasControls(list, tag) {
  for (const m of list) {
    const controls = m.taps + m.hint + m.rather;
    if (isReaction(m.text)) {
      assert.equal(controls, 0, `${tag}: reply "${m.text.slice(0, 40)}" shows answer controls`);
      assert.equal(m.path, '', `${tag}: reply "${m.text.slice(0, 40)}" carries question path ${m.path}`);
    }
    if (!m.pending) {
      assert.equal(controls, 0, `${tag}: answered/old message #${m.i} "${m.text.slice(0, 40)}" still shows controls`);
    }
  }
  const pending = list.find((m) => m.pending);
  if (pending && pending.path) {
    assert.ok(pending.rather === 1, `${tag}: pending question "${pending.text.slice(0, 40)}" lost Rather not say`);
    assert.ok(pending.taps > 0 || pending.hint === 1, `${tag}: pending question has no chips and no type hint`);
  }
  return pending;
}

const browser = await chromium.launch({ headless: true });
const report = [];

for (const width of [390, 1280]) {
  for (const standalone of [false, true]) {
    const tag = `${standalone ? 'standalone' : 'browser'} ${width}px`;

    // 1. Answer with chips, decline, and type-in questions in a row; check after every step and after reload.
    const { context, page } = await openPage(browser, {
      width,
      standalone,
      profile: { body: { name: 'Alex' } },
      // Stage 1: sleep/move/stress only (choice/scale). Longevity multi/type-in is out of Stage 1 asks.
      focusAreas: ['sleep', 'move', 'stress'],
    });
    await showTalk(page);
    let answered = 0;
    let declined = 0;
    let sawHint = 0;
    for (let step = 0; step < 8 && !(answered >= 2 && declined >= 1); step += 1) {
      // After 3 answers Talk asks whether to keep going: choose "Continue now".
      const pace = page.locator('.talk-view .message').last().locator('.talk-pace-continue');
      if (await pace.count()) {
        await pace.click();
        await page.waitForTimeout(1500);
      }
      const before = await readTalk(page);
      const pending = assertOnlyPendingHasControls(before, `${tag} step ${step} before`);
      assert.ok(pending && pending.path, `${tag} step ${step}: a pending profile question is shown`);
      if (pending.hint) sawHint += 1;
      const decline = pending.taps === 0 || (answered >= 1 && declined === 0);
      const scope = page.locator('.talk-view .message').nth(pending.i);
      if (decline) {
        await scope.locator('[data-talk-rather]').click();
        declined += 1;
      } else {
        await scope.locator('.talk-clarify-tap').first().click();
        answered += 1;
      }
      await page.waitForTimeout(1500);
      const after = await readTalk(page);
      assertOnlyPendingHasControls(after, `${tag} step ${step} after ${decline ? 'decline' : 'answer'}`);
      const old = after[pending.i];
      assert.equal(old.taps + old.hint + old.rather, 0, `${tag} step ${step}: answered question keeps controls`);
      const reply = after.slice(pending.i + 1).find((m) => m.bot && isReaction(m.text));
      assert.ok(reply, `${tag} step ${step}: no Saved/skipped reply`);
      if (decline) assert.match(reply.text, /^Okay, skipped\./);
      else assert.match(reply.text, /^Saved: /);
      const next = after.find((m) => m.pending);
      if (next) assert.ok(next.i > reply.i, `${tag} step ${step}: new question is its own bubble after the reply`);
    }
    assert.ok(answered >= 2 && declined >= 1, `${tag}: covered answered=${answered} declined=${declined}`);
    // Stage 1 allowlist is choice/scale only — type-in hint is not required.
    void sawHint;

    const beforeReload = await readTalk(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await showTalk(page);
    const reloaded = await readTalk(page);
    assertOnlyPendingHasControls(reloaded, `${tag} reload`);
    const replies = (l) => l.filter((m) => isReaction(m.text)).map((m) => m.text);
    assert.deepEqual(replies(reloaded), replies(beforeReload), `${tag} reload: Saved/skipped replies kept`);
    await context.close();

    // 2. History stored by an older build: the reply carried the next question's path.
    const legacy = await openPage(browser, {
      width,
      standalone,
      profile: { body: { name: 'Alex' }, lifestyle: { sleepDuration: '8h+' } },
      focusAreas: ['sleep', 'move'],
      extraStorage: {
        tendai_talk_intro_ever_v1: '1',
        tendai_chat_history: [
          { id: 'q1', type: 'ai', text: 'How many hours do you usually sleep — under 6, 6–7, 7–8, or 8+?', timestamp: at(3), profilePromptPath: 'lifestyle.sleepDuration' },
          { id: 'u1', type: 'user', text: '8h+', timestamp: at(2) },
          { id: 'r1', type: 'ai', text: 'Saved: 8h+. I now know 1 thing about your Sleep.', timestamp: at(1), profilePromptPath: 'body.physicalActivity' },
        ],
      },
    });
    await showTalk(legacy.page);
    const legacyList = await readTalk(legacy.page);
    const legacyPending = assertOnlyPendingHasControls(legacyList, `${tag} older history`);
    assert.ok(legacyList.some((m) => m.text.startsWith('Saved: 8h+')), `${tag} older history: Saved reply kept`);
    assert.ok(legacyPending && legacyPending.path && !isReaction(legacyPending.text), `${tag} older history: next question asked in its own bubble`);
    const stored = await legacy.page.evaluate(() => JSON.parse(localStorage.getItem('tendai_chat_history') || '[]'));
    const storedReply = stored.find((m) => String(m.text).startsWith('Saved: 8h+'));
    assert.ok(storedReply && !storedReply.profilePromptPath, `${tag} older history: stored reply migrated (text kept, path dropped)`);
    await legacy.context.close();

    // 3. A due follow-up question still shows its chips.
    const fu = await openPage(browser, {
      width,
      standalone,
      profile: { body: { name: 'Alex' }, lifestyle: { sleepDuration: 'prefer-not-say', sleepQuality: 'good' } },
      focusAreas: ['sleep'],
      extraStorage: {
        tendai_talk_intro_ever_v1: '1',
        tendai_followups_v1: {
          answers: [],
          seen: [{ path: 'lifestyle.sleepDuration', value: 'prefer-not-say', on: dayKey(yesterday) }],
          deferrals: [],
        },
      },
    });
    await showTalk(fu.page);
    const fuList = await readTalk(fu.page);
    const fuPending = assertOnlyPendingHasControls(fuList, `${tag} follow-up`);
    assert.ok(fuPending && fuPending.ref, `${tag} follow-up: a follow-up question is pending`);
    assert.ok(fuPending.followChips > 0, `${tag} follow-up: follow-up chips shown`);
    await fu.context.close();

    report.push({ where: tag, answered, declined, typeInQuestions: sawHint, reloadReplies: replies(reloaded).length });
  }
}
await browser.close();
console.table(report);
console.log('OK verify-task15h');
