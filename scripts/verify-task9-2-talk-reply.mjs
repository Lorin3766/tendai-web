/**
 * Task 9.2 item 2: a real Talk message is not captured as a profile answer.
 * The two freeform cases POST /api/talk. This script fulfills those locally and counts them.
 * Usage: OBRIUM_URL=http://127.0.0.1:50490 node scripts/verify-task9-2-talk-reply.mjs
 *
 * Intentional Stage 1 update: first catalog ask is physicalActivity (not sexAtBirth).
 */
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';

const base = baseUrl;
const STUB = 'I can stay with how you are feeling today. I cannot diagnose or treat a symptom.';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();
const talkPosts = [];

await page.route('**/api/talk', (route) => {
  talkPosts.push(route.request().postData() || '');
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ reply: STUB }),
  });
});

await page.addInitScript(() => {
  if (sessionStorage.getItem('__boot')) return;
  sessionStorage.setItem('__boot', '1');
  localStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_welcome_accepted', '1');
});

let failed = false;
const fail = (msg) => {
  console.error('FAIL:', msg);
  failed = true;
};

let started = false;
async function boot(profile) {
  if (!started) {
    started = true;
    await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  } else {
    await page.evaluate((nextProfile) => {
      localStorage.clear();
      localStorage.setItem('tendai_system_onboarding_v1', '1');
      localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
      localStorage.setItem('tendai_welcome_accepted', '1');
      if (nextProfile) localStorage.setItem('tendai-profile-state', JSON.stringify(nextProfile));
    }, profile || null);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  }
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
    document.querySelectorAll('.profile-modal-overlay.is-active').forEach((el) => el.classList.remove('is-active'));
    if (typeof window.switchView === 'function') window.switchView('talk');
  });
}

async function waitForPrompt(pattern) {
  await page.waitForFunction(
    (source) => {
      const nodes = [...document.querySelectorAll('.talk-view .message.bot .message-text')];
      const last = nodes.length ? nodes[nodes.length - 1].textContent || '' : '';
      return new RegExp(source, 'i').test(last);
    },
    pattern,
    { timeout: 15000 },
  );
}

async function send(text) {
  const before = await page.locator('.talk-view .message.bot:not(.typing-indicator)').count();
  const postsBefore = talkPosts.length;
  await page.fill('#chatInput', text);
  await page.click('#sendBtn');
  await page.waitForFunction(
    (n) => {
      const nodes = [...document.querySelectorAll('.talk-view .message.bot:not(.typing-indicator)')];
      if (nodes.length <= n) return false;
      return !nodes[nodes.length - 1].classList.contains('message-typing');
    },
    before,
    { timeout: 20000 },
  );
  return talkPosts.length - postsBefore;
}

async function snapshot() {
  return page.evaluate(() => {
    const bots = [...document.querySelectorAll('.talk-view .message.bot:not(.typing-indicator) .message-text')].map((el) =>
      (el.textContent || '').replace(/\s+/g, ' ').trim(),
    );
    const profile = JSON.parse(localStorage.getItem('tendai-profile-state') || '{}');
    return {
      bots,
      activity: profile.body?.physicalActivity ?? null,
      stress: profile.mind?.stressLevel ?? null,
    };
  });
}

const ACTIVITY_PROMPT = 'how active|typical week|sedentary|light|moderate|very.?active|physical activity|activity level';

await boot(null);
await waitForPrompt(ACTIVITY_PROMPT);
let posts = await send('moderate');
let snap = await snapshot();
console.log('MODERATE posts', posts, 'activity', snap.activity, 'last', snap.bots[snap.bots.length - 1]);
if (posts !== 0) fail(`moderate made ${posts} Talk requests`);
if (snap.activity !== 'moderate') fail(`moderate was not saved (${snap.activity})`);
if (/pick one of/i.test(snap.bots[snap.bots.length - 1])) fail('moderate got a clarifier');

await boot(null);
await waitForPrompt(ACTIVITY_PROMPT);
posts = await send("I'd rather not say");
snap = await snapshot();
console.log('RATHER NOT posts', posts, 'activity', snap.activity, 'last', snap.bots[snap.bots.length - 1]);
if (posts !== 0) fail(`rather-not made ${posts} Talk requests`);
if (snap.activity !== 'prefer-not-say') fail(`rather-not was not saved (${snap.activity})`);

await boot(null);
await waitForPrompt(ACTIVITY_PROMPT);
const openingCount = (await snapshot()).bots.filter((text) => new RegExp(ACTIVITY_PROMPT, 'i').test(text)).length;
posts = await send('I have a headache today');
snap = await snapshot();
const activityAsks = snap.bots.filter((text) => new RegExp(ACTIVITY_PROMPT, 'i').test(text)).length;
console.log('HEADACHE posts', posts, 'activity', snap.activity, 'asks', activityAsks, 'last', snap.bots[snap.bots.length - 1]);
if (posts !== 1) fail(`headache made ${posts} Talk requests`);
if (snap.activity != null) fail('headache saved an activity answer');
if (snap.bots[snap.bots.length - 1] !== STUB) fail('headache did not get the normal reply');
if (activityAsks !== openingCount) fail('headache repeated the pending question');
if (/pick one of/i.test(snap.bots.join(' '))) fail('headache was clarified as a form answer');

await boot(null);
await waitForPrompt(ACTIVITY_PROMPT);
posts = await send('why do you ask?');
snap = await snapshot();
console.log('WHY posts', posts, 'activity', snap.activity, 'last', snap.bots[snap.bots.length - 1]);
if (posts !== 1) fail(`why made ${posts} Talk requests`);
if (snap.activity != null) fail('why saved an activity answer');
if (snap.bots[snap.bots.length - 1] !== STUB) fail('why did not get the normal reply');
if (/pick one of/i.test(snap.bots[snap.bots.length - 1])) fail('why repeated the question');

await boot({ body: { physicalActivity: 'moderate' }, explicit: { 'body.physicalActivity': true } });
await waitForPrompt('stressed|1.?5|stress');
posts = await send('2');
snap = await snapshot();
console.log('STRESS posts', posts, 'stress', snap.stress, 'last', snap.bots[snap.bots.length - 1]);
if (posts !== 0) fail(`stress made ${posts} Talk requests`);
if (snap.stress !== 2) fail(`stress was not saved (${snap.stress})`);

console.log('TALK_POSTS_TOTAL', talkPosts.length);
await browser.close();
if (failed) process.exit(1);
console.log('TASK9_2_TALK_REPLY_OK');
