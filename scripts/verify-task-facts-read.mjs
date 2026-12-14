/**
 * One read point for facts: Feed answer counts in "Obrium knows N" and is not re-asked in Talk; reverse too.
 * Also reports profile vs structured-ledger value conflicts.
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
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep', 'move']));
  localStorage.setItem('tendai_talk_intro_ever_v1', '1');
  localStorage.setItem(
    'tendai-profile-state',
    JSON.stringify({
      body: {},
      mind: {},
      health: {},
      lifestyle: {},
      goals: {},
      explicit: {},
    }),
  );
});

await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2200);
await page.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
});

await page.evaluate(async () => {
  const { deployOnboardingFocusAreas } = await import('/js/features/settings/system-onboarding.js');
  deployOnboardingFocusAreas(['sleep', 'move']);
  if (typeof window.renderAgentReportsSection === 'function') window.renderAgentReportsSection();
  if (typeof window.updateSystemIntegrityDisplay === 'function') window.updateSystemIntegrityDisplay();
});
await page.waitForTimeout(600);

// --- Feed answers sleepQuality → known count + Talk must not re-ask it ---
const afterFeed = await page.evaluate(async () => {
  const { saveCardTapAnswer } = await import('/js/features/feed/card-tap-answer.js');
  const { getNextProfileQuestion } = await import('/js/features/profile/profile-schema.js');
  const { getKnownFacts, findConflictingFacts, isKnownFact } = await import(
    '/js/features/facts/facts-read.js'
  );
  const { countKnownProfileFacts } = await import('/js/features/talk/talk-payoff.js');
  const { profileState } = await import('/js/state.js');

  saveCardTapAnswer('sleep', 'lifestyle', 'sleepQuality', 4, '4');
  if (typeof window.updateSystemIntegrityDisplay === 'function') window.updateSystemIntegrityDisplay();

  const profile = profileState.get();
  const next = getNextProfileQuestion(profile);
  const facts = getKnownFacts();
  const readout =
    document.getElementById('profileCompletenessMobile')?.textContent?.trim() ||
    document.getElementById('profileCompletenessDesktop')?.textContent?.trim() ||
    '';
  return {
    sleepQuality: profile?.lifestyle?.sleepQuality ?? null,
    known: countKnownProfileFacts(),
    factKnown: isKnownFact('lifestyle.sleepQuality'),
    factKeys: facts.map((f) => f.key),
    nextPath: next?.path || null,
    readout,
    conflicts: findConflictingFacts(),
  };
});
console.log('after Feed sleepQuality', JSON.stringify(afterFeed));
assert.equal(afterFeed.sleepQuality, 4);
assert.ok(afterFeed.factKnown, 'getKnownFacts includes sleepQuality');
assert.ok(afterFeed.known >= 1, `known count ${afterFeed.known}`);
assert.notEqual(afterFeed.nextPath, 'lifestyle.sleepQuality', 'Talk must not re-ask Feed answer');
assert.ok(/Obrium knows \d+ things?/.test(afterFeed.readout), `readout: ${afterFeed.readout}`);

// Clear sleepQuality, answer via Talk path, then Feed must not ask it again
const afterTalk = await page.evaluate(async () => {
  const { applyProfileTalkAnswer } = await import('/js/features/talk/profile-answer-parser.js');
  const { nextCardQuestion } = await import('/js/features/feed/card-tap-answer.js');
  const { getNextProfileQuestion } = await import('/js/features/profile/profile-schema.js');
  const { isKnownFact, getKnownFacts, findConflictingFacts } = await import(
    '/js/features/facts/facts-read.js'
  );
  const { countKnownProfileFacts } = await import('/js/features/talk/talk-payoff.js');
  const { profileState } = await import('/js/state.js');

  // Reset field then answer through Talk write path
  const p = profileState.get() || {};
  if (!p.lifestyle) p.lifestyle = {};
  delete p.lifestyle.sleepQuality;
  if (p.explicit) delete p.explicit['lifestyle.sleepQuality'];
  profileState.save(p);

  applyProfileTalkAnswer('lifestyle', 'sleepQuality', 5);
  if (typeof window.updateSystemIntegrityDisplay === 'function') window.updateSystemIntegrityDisplay();

  const profile = profileState.get();
  const cardQ = nextCardQuestion(profile, 'sleep');
  const next = getNextProfileQuestion(profile);
  return {
    sleepQuality: profile?.lifestyle?.sleepQuality ?? null,
    known: countKnownProfileFacts(),
    factKnown: isKnownFact('lifestyle.sleepQuality'),
    cardPath: cardQ?.path || null,
    nextPath: next?.path || null,
    factCount: getKnownFacts().length,
    conflicts: findConflictingFacts(),
  };
});
console.log('after Talk sleepQuality', JSON.stringify(afterTalk));
assert.equal(afterTalk.sleepQuality, 5);
assert.ok(afterTalk.factKnown);
assert.ok(afterTalk.known >= 1);
assert.notEqual(afterTalk.cardPath, 'lifestyle.sleepQuality', 'Feed must not re-ask Talk answer');
assert.notEqual(afterTalk.nextPath, 'lifestyle.sleepQuality');

// Visible-list check: computeDueFollowUp / opening already on visible ids (smoke)
const visibleWiring = await page.evaluate(async () => {
  const { getVisibleFocusAreaIds, getSelectedFocusAreaIds, hideFocusAreaId } = await import(
    '/js/features/human-os/focus-areas.js'
  );
  hideFocusAreaId('move');
  const talk = window.__obriumTalkComponent;
  const due = talk?.computeDueFollowUp?.({ persist: false });
  const areasInDue = due?.areaId || due?.focusArea || null;
  return {
    selected: getSelectedFocusAreaIds(),
    visible: getVisibleFocusAreaIds(),
    dueArea: areasInDue,
    dueUsesHiddenMove: areasInDue === 'move',
  };
});
console.log('visible wiring', JSON.stringify(visibleWiring));
assert.ok(visibleWiring.visible.includes('sleep'));
assert.ok(!visibleWiring.visible.includes('move'));
assert.equal(visibleWiring.dueUsesHiddenMove, false);

// Part B §5 — conflicts report (inject structured ledger fact that differs)
const conflictReport = await page.evaluate(async () => {
  const { getCommonLedger, setCommonLedger } = await import('/js/features/human-os/common-ledger.js');
  const { findConflictingFacts, getKnownFacts } = await import('/js/features/facts/facts-read.js');
  const ledger = getCommonLedger();
  const row = (ledger.agent_insights || []).find((r) => /sleep/i.test(String(r.agent || ''))) ||
    ledger.agent_insights?.[0];
  if (row) {
    row.path = 'lifestyle.sleepQuality';
    row.value = 1; // differs from profile 5
    row.updatedAt = new Date().toISOString();
    setCommonLedger(ledger);
  }
  return {
    conflicts: findConflictingFacts(),
    known: getKnownFacts().filter((f) => f.key === 'lifestyle.sleepQuality'),
  };
});
console.log('CONFLICT_REPORT', JSON.stringify(conflictReport.conflicts));
console.log('merged sleepQuality facts', JSON.stringify(conflictReport.known));
assert.ok(
  conflictReport.conflicts.some((c) => c.key === 'lifestyle.sleepQuality'),
  'expected conflict when ledger path/value differs',
);
// latest wins: ledger has timestamp → merged value should be ledger's 1
assert.equal(conflictReport.known[0]?.value, 1);
assert.equal(conflictReport.known[0]?.source, 'ledger');

await browser.close();
console.log('OK verify-task-facts-read');
