/**
 * Task 9 Part 1 checks. 9b is always run; 9a/9c sections are added in later commits.
 * Usage: node scripts/verify-task9-part1.mjs
 */
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  getLibraryEntries,
  getEntries,
  isContentPreviewEnabled,
  validateLibrary,
  libraryEntryText,
} from '../mobile-app/js/features/feed/content-library.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = false;
const fail = (msg) => {
  console.error('FAIL:', msg);
  failed = true;
};

const FORBIDDEN = [
  /diagnos/i,
  /\bcure\b/i,
  /\btreat/i,
  /prevent\w*\s+disease/i,
  /\bdose\b/i,
  /\bdosage\b/i,
  /\bmedication\b/i,
  /repeat the test/i,
];

const entries = getLibraryEntries();
const schemaErrors = validateLibrary(entries);
for (const err of schemaErrors) fail(err);
console.log(`[9b] ${entries.length} entries, schema errors: ${schemaErrors.length}`);

const texts = entries.map((e) => libraryEntryText(e, 'en'));
if (new Set(texts).size !== texts.length) fail('duplicate entry text');
/** Task 15a verified pack may ship reviewed + sourceVerified; legacy 62 stay false. */
const VERIFIED_15A = new Set([
  'sleep-duration-7h',
  'sleep-consistent-wake',
  'sleep-caffeine-late',
  'sleep-screens-evening',
  'sleep-light-cues',
  'sleep-bedroom',
  'sleep-evening-eating',
  'move-weekly-aerobic',
  'move-strength-2days',
  'move-some-better',
  'move-limit-sitting',
  'move-feel-sleep',
  'stress-breathe-stretch',
  'stress-talk',
  'stress-news-breaks',
  'stress-body-basics',
  'stress-relax-regular',
  'act-sleep-same-wake',
  'act-sleep-screens',
  'act-sleep-caffeine',
  'act-sleep-bedroom',
  'act-stress-breathe',
  'act-stress-talk',
  'act-stress-news-break',
  'act-move-walk',
  'act-move-strength',
  'act-move-sit-less',
]);
for (const e of entries) {
  for (const re of FORBIDDEN) {
    if (re.test(libraryEntryText(e, 'en'))) fail(`${e.id} forbidden: ${re}`);
  }
  if (VERIFIED_15A.has(e.id)) {
    if (e.sourceVerified !== true) fail(`${e.id} 15a pack must be sourceVerified`);
  } else if (e.reviewed !== false || e.sourceVerified !== false) {
    fail(`${e.id} shipped reviewed or source-verified`);
  }
}

const profile = { body: { name: 'Ada', birthYear: 1983 } };
const strict = getEntries({ focusArea: 'sleep', profile }, { hostname: '127.0.0.1', search: '' });
console.log('[9b] strict mode:', strict?.id, strict?.reviewed);
if (!strict || strict.reviewed !== true) fail('strict mode should return a reviewed 15a sleep fact');
if (!VERIFIED_15A.has(strict.id)) fail('strict mode returned a non-15a entry');

const prodPreview = getEntries(
  { focusArea: 'sleep', profile },
  { hostname: 'obrium.app', search: '?contentPreview=1' },
);
// Off-loopback: contentPreview ignored; reviewed entries still show in strict mode.
if (!prodPreview || prodPreview.reviewed !== true) fail('prod strict should still show reviewed library');
if (isContentPreviewEnabled({ hostname: 'obrium.app', search: '?contentPreview=1' }) !== false) {
  fail('preview enabled off localhost');
}
if (isContentPreviewEnabled({ hostname: 'localhost', search: '?contentPreview=1' }) !== true) {
  fail('localhost preview guard');
}
if (isContentPreviewEnabled({ hostname: '127.0.0.1', search: '?contentPreview=0' }) !== false) {
  fail('preview flag must be exactly 1');
}

const day = new Date(2026, 9, 16);
const a = getEntries({ focusArea: 'sleep', profile, now: day }, { hostname: 'localhost', search: '?contentPreview=1' });
const b = getEntries({ focusArea: 'sleep', profile, now: day }, { hostname: 'localhost', search: '?contentPreview=1' });
const other = getEntries(
  { focusArea: 'sleep', profile: { body: { name: 'Other', birthYear: 1999 } }, now: day },
  { hostname: 'localhost', search: '?contentPreview=1' },
);
console.log('[9b] preview fact:', a?.id, 'stable', a?.id === b?.id);
if (!a || a.id !== b.id) fail('fact not stable for the same profile and date');
const previewText = libraryEntryText(a, 'en');
if (!previewText || previewText.length > 220) fail('preview fact missing or too long');
if (other && other.focusArea !== 'sleep') fail('wrong area');

const raw = readFileSync(path.join(root, 'mobile-app/js/features/feed/content-library.json'), 'utf8');
if (!raw.includes('"reviewed": false')) fail('library JSON missing reviewed false');

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const { getNextProfileQuestion } = await import('../mobile-app/js/features/profile/profile-schema.js');
const { signalProgress, calibrationLine, displayMaturityStage, FOCUS_AREA_SIGNALS } = await import(
  '../mobile-app/js/features/profile/focus-area-signals.js'
);
store.set('tendai_focus_areas_v1', JSON.stringify(['sleep', 'move']));
const fresh = {};
const q = getNextProfileQuestion(fresh);
console.log('[9a] priority question', q?.path);
if (q?.path !== 'lifestyle.sleepDuration') fail(`priority question ${q?.path}`);
const sleep = signalProgress(fresh, 'sleep');
if (sleep.n !== 0 || sleep.m !== 2) fail(`sleep progress ${sleep.n}/${sleep.m}`);
// Task 12b: user-visible copy dropped "Calibration: N of M signals"
if (!/^Answer a quick question in Talk to personalize this\.?$/.test(calibrationLine(fresh, 'sleep'))) {
  fail(`calibration text: ${calibrationLine(fresh, 'sleep')}`);
}
if (displayMaturityStage(0, fresh, 'sleep') !== 0) fail('stage floor 0');
if (displayMaturityStage(2, fresh, 'sleep') !== 2) fail('stored stage 2 must win');
const withSleep = { lifestyle: { sleepDuration: '7-8h' } };
if (displayMaturityStage(0, withSleep, 'sleep') !== 1) fail('one signal should floor stage at 1');
if (getNextProfileQuestion(withSleep)?.path !== 'body.physicalActivity') fail('next area after sleep has a signal');
if (!FOCUS_AREA_SIGNALS.mental.every((s) => s.echo === 'generic')) fail('mental fields must be generic echo');
const { payoffEcho, visibleCardSnapshot, focusAreasForField } = await import(
  '../mobile-app/js/features/profile/focus-area-signals.js'
);
const slept = { lifestyle: { sleepDuration: '7-8h' } };
if (payoffEcho(slept, 'sleep') !== 'You noted 7 to 8 hours of sleep.') fail(`sleep echo ${payoffEcho(slept, 'sleep')}`);
const anxious = { mind: { anxietyFrequency: 'often' } };
if (!payoffEcho(anxious, 'stress').startsWith('Your ') || /often/.test(payoffEcho(anxious, 'stress'))) {
  fail(`generic echo leaked a value: ${payoffEcho(anxious, 'stress')}`);
}
if (focusAreasForField('body', 'height').length) fail('height should not map to a Focus Area');
const beforeSnap = visibleCardSnapshot({}, 'sleep', 0);
const afterSnap = visibleCardSnapshot(slept, 'sleep', 0);
if (beforeSnap === afterSnap) fail('snapshot did not change after a sleep answer');
if (!afterSnap.startsWith('1|')) fail(`stage floor missing in snapshot ${afterSnap}`);
if (getNextProfileQuestion(withSleep) && calibrationLine(withSleep, 'sleep').includes('one more answer')) {
  console.log('[9a] calibration after one signal:', calibrationLine(withSleep, 'sleep'));
}

if (process.env.OBRIUM_URL || process.env.TENDAI_URL || process.env.SERRON_URL) {
  const { chromium } = await import('playwright');
  const { baseUrl } = await import('./lib/base-url.mjs');
  const outDir = path.join(root, 'mobile-app', '_audit', 'accent-review');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const apiHits = [];
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('request', (req) => {
    if (/\/api\//.test(req.url())) apiHits.push(req.url());
  });
  await page.route('**/api/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.addInitScript(() => {
    localStorage.clear();
  });
  await page.goto(baseUrl + '/?contentPreview=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(2000);
  // Lean 3-step onboarding (Welcome → AI consent → Focus Areas)
  await page.click('[data-os-next]');
  await page.click('[data-os-ack-ai]');
  await page.locator('[data-os-focus-area]').nth(0).click();
  await page.locator('[data-os-focus-area]').nth(1).click();
  await page.evaluate(() => document.querySelector('[data-os-finish]')?.click());
  await page.waitForTimeout(2500);
  const talkText = await page.evaluate(() => {
    const bots = [...document.querySelectorAll('.talk-view .message.bot .message-text, #chatLog .message.bot .message-text')];
    return bots.length ? bots[bots.length - 1].innerText.replace(/\s+/g, ' ').trim() : '';
  });
  const sidebar = await page.evaluate(() => document.getElementById('nextStepMobile')?.textContent?.trim() || '');
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('tendai_data_sent_log_v1') || '[]'));
  console.log('[9a] first Talk:', talkText.slice(0, 220));
  console.log('[9a] sidebar:', sidebar, '| api hits:', apiHits.length, '| log types:', log.map((e) => e.requestType));
  if (!/how many hours do you usually sleep/i.test(talkText)) fail('preview Talk did not ask sleep duration');
  if (sidebar !== 'Add your sleep duration') fail(`sidebar ${sidebar}`);
  if (apiHits.length) fail('profile opening sent an API request');
  if (log.some((e) => String(e.requestType || '').startsWith('B:'))) fail('profile opening wrote a B log entry');
  await page.screenshot({ path: path.join(outDir, 'task9-talk-first-390.png'), clip: { x: 0, y: 0, width: 390, height: 844 } });
  await page.evaluate(() => window.switchView?.('feed'));
  await page.waitForTimeout(1500);
  const feed = await page.evaluate(() => {
    const text = document.getElementById('feed-view')?.innerText || '';
    return {
      around: /around age/i.test(text),
      offline: /Sensor offline/i.test(text),
      cards: document.querySelectorAll('.universal-agent-card').length,
      cal: document.querySelector('[data-uac-calibration]')?.textContent || '',
      facts: [...document.querySelectorAll('[data-uac-content-slot]')].map((el) => el.textContent.trim().slice(0, 90)),
      feedLen: (document.getElementById('feed-view')?.innerHTML || '').length,
    };
  });
  console.log('[9a] feed', JSON.stringify(feed), 'errors', pageErrors.slice(0, 3));
  if (feed.around) fail('rendered Feed still says around age');
  if (feed.offline) fail('Stage 0 card shows Sensor offline');
  if (!/Answer a quick question in Talk|Tell me about your|I know \d+ things? about your/i.test(feed.cal)) {
    fail(`calibration/knowledge line missing on Feed: ${feed.cal}`);
  }
  if (/Calibration:|Adaptive agent feed|Human OS|Manual Baseline/i.test(feed.cal)) {
    fail(`banned Feed vocab still visible: ${feed.cal}`);
  }
  await page.screenshot({ path: path.join(outDir, 'task9-feed-preview-390.png'), clip: { x: 0, y: 0, width: 390, height: 844 } });

  await page.evaluate(() => window.switchView?.('talk'));
  await page.waitForTimeout(400);
  const logBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('tendai_data_sent_log_v1') || '[]').length);
  const apiBefore = apiHits.length;
  await page.fill('#chatInput', '7 hours');
  await page.click('#sendBtn');
  await page.waitForTimeout(1200);
  const afterTalk = await page.evaluate(() => {
    // 15h: the Saved reply is followed by the next question in its own bubble.
    const bots = [...document.querySelectorAll('.talk-view .message.bot .message-text')]
      .map((n) => n.innerText.replace(/\s+/g, ' ').trim())
      .filter((t) => /^Saved: /.test(t));
    const last = bots.length ? bots[bots.length - 1] : '';
    const btn = !!document.querySelector('.talk-see-feed');
    const step = document.getElementById('nextStepMobile')?.textContent?.trim() || '';
    const log = JSON.parse(localStorage.getItem('tendai_data_sent_log_v1') || '[]');
    return { last, btn, step, types: log.map((e) => e.requestType), off: log.map((e) => e.sentOffDevice) };
  });
  console.log('[9c] after answer', JSON.stringify(afterTalk));
  // 14d-4: short Saved + know line (no "Added to your … card"); still names Sleep.
  if (!/Saved:/.test(afterTalk.last) || !/I now know 1 thing about your Sleep/.test(afterTalk.last)) {
    fail(`confirmation did not name the Sleep card: ${afterTalk.last.slice(0, 120)}`);
  }
  if (!afterTalk.btn) fail('See it in Feed button missing');
  if (afterTalk.step !== 'Add your physical activity') fail(`sidebar after answer: ${afterTalk.step}`);
  const newLogs = afterTalk.types.slice(logBefore);
  if (newLogs.some((t) => !String(t).startsWith('profile-answer'))) fail(`card update wrote a data-sent entry: ${newLogs.join(',')}`);
  if (afterTalk.off.slice(logBefore).some(Boolean)) fail('profile answer was marked sent off device');
  if (apiHits.length !== apiBefore) fail('saving an answer called the API');
  await page.screenshot({ path: path.join(outDir, 'task9-talk-after-answer-390.png'), clip: { x: 0, y: 0, width: 390, height: 844 } });
  await page.evaluate(() => {
    const btn = document.querySelector('.talk-see-feed');
    btn?.scrollIntoView({ block: 'center' });
    btn?.click();
  });
  await page.waitForTimeout(600);
  const sleepCard = await page.evaluate(() => {
    const el = document.querySelector('.universal-agent-card[data-focus-area-id="sleep"]');
    return {
      title: el?.querySelector('[data-uac-maturity]')?.textContent || '',
      value: el?.querySelector('[data-uac-value]')?.textContent || '',
      meta: el?.querySelector('[data-uac-meta]')?.textContent || '',
      payoff: el?.querySelector('[data-uac-payoff]')?.textContent || '',
      cal: el?.querySelector('[data-uac-calibration]')?.textContent || '',
      highlight: el?.classList.contains('uac-highlight') || false,
    };
  });
  console.log('[9c] sleep card', JSON.stringify(sleepCard));
  // Task 13a: area title + value headline + meta; knowledge no longer in maturity slot
  if (!/Sleep/.test(sleepCard.title)) fail(`area title missing: ${sleepCard.title}`);
  if (!/7 to 8 hours/i.test(sleepCard.value)) fail(`value headline missing: ${sleepCard.value}`);
  if (!/Based on 1 answer/i.test(sleepCard.meta)) fail(`meta/knowledge did not update: ${sleepCard.meta}`);
  if (!/7 to 8 hours of sleep/.test(sleepCard.payoff)) fail(`payoff missing the answer: ${sleepCard.payoff}`);
  if (!/one more answer in Talk sharpens this card/i.test(sleepCard.cal)) {
    fail(`calibration did not update: ${sleepCard.cal}`);
  }
  if (/Calibration:|Stage \d|0 of 2|1 of 2|On track|AGT-/i.test(`${sleepCard.title} ${sleepCard.meta} ${sleepCard.cal}`)) {
    fail(`banned counters still visible: ${sleepCard.title} / ${sleepCard.meta} / ${sleepCard.cal}`);
  }
  await page.screenshot({ path: path.join(outDir, 'task9-feed-after-answer-390.png'), clip: { x: 0, y: 0, width: 390, height: 844 } });

  await page.evaluate(() => window.openProfileModal?.('lifestyle'));
  await page.waitForTimeout(400);
  await page.click('input[name="lifestyleSleepDuration"][value="8h+"]');
  await page.click('.profile-modal-save');
  await page.waitForTimeout(500);
  const afterModal = await page.evaluate(() => {
    const el = document.querySelector('.universal-agent-card[data-focus-area-id="sleep"]');
    return el?.querySelector('[data-uac-payoff]')?.textContent || '';
  });
  console.log('[9c] after modal', afterModal);
  if (!/8 or more hours of sleep/.test(afterModal)) fail(`modal edit did not reach the card: ${afterModal}`);
  await page.screenshot({ path: path.join(outDir, 'task9-feed-after-modal-390.png'), clip: { x: 0, y: 0, width: 390, height: 844 } });

  await page.evaluate(async () => {
    const { profileState } = await import('/js/state.js');
    const p = profileState.get();
    p.lifestyle = { ...(p.lifestyle || {}), sleepDuration: null, sleepQuality: null };
    profileState.save(p);
  });
  await page.waitForTimeout(400);
  const cleared = await page.evaluate(() => {
    const el = document.querySelector('.universal-agent-card[data-focus-area-id="sleep"]');
    return {
      value: el?.querySelector('[data-uac-value]')?.textContent || '',
      meta: el?.querySelector('[data-uac-meta]')?.textContent || '',
      payoff: el?.querySelector('[data-uac-payoff]')?.textContent || '',
      cal: el?.querySelector('[data-uac-calibration]')?.textContent || '',
    };
  });
  console.log('[9c] after clear', JSON.stringify(cleared));
  // Task 14a: empty cards drop the value headline (show next question instead).
  if (cleared.value && !/Not answered yet/i.test(cleared.value)) {
    fail(`clear did not reset value headline: ${cleared.value}`);
  }
  if (/Based on \d+ answer/i.test(cleared.meta)) {
    fail(`clear left answer count in meta: ${cleared.meta}`);
  }
  if (cleared.payoff) fail('payoff remained after the answer was cleared');
  if (!/answer a quick question in Talk to personalize this/i.test(cleared.cal)) {
    fail(`calibration did not reset: ${cleared.cal}`);
  }
  await page.screenshot({ path: path.join(outDir, 'task9-feed-after-clear-390.png'), clip: { x: 0, y: 0, width: 390, height: 844 } });
  if (pageErrors.length) console.log('[9c] page errors (not failed here):', pageErrors.slice(0, 3));
  await browser.close();
}

if (failed) process.exit(1);
console.log('TASK9_PART1_OK');
