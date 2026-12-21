/**
 * Batch 3 step 3/5 — Talk sends lang only for ru; retries once if an old relay rejects lang.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';
import { normalizeTalkLang, validateTalkBody } from '../tendai-backend/lib/validate.js';
import { buildSystemPrompt } from '../tendai-backend/services/talkSystemPrompt.js';

assert.equal(normalizeTalkLang('ru'), 'ru');
assert.equal(normalizeTalkLang('en'), 'en');
assert.equal(normalizeTalkLang('de'), 'en');
assert.equal(normalizeTalkLang(''), 'en');
assert.equal(validateTalkBody({ message: 'hi', lang: 'ru' }).ok, true);
assert.equal(validateTalkBody({ message: 'hi', extra: 1 }).ok, false);
assert.match(buildSystemPrompt({ lang: 'ru' }), /Reply in Russian/);
assert.match(buildSystemPrompt({ lang: 'en' }), /Reply in English/);
assert.match(buildSystemPrompt({ lang: 'de' }), /Reply in English/);

const browser = await chromium.launch({ headless: true });

async function openTalk(lang) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const posts = [];
  await page.route('**/api/talk', async (route) => {
    const body = JSON.parse(route.request().postData() || '{}');
    posts.push(body);
    if (body.lang) {
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Error', code: 'bad_request', message: 'Unexpected field: lang' }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ reply: 'English fallback reply' }),
    });
  });
  await page.addInitScript((language) => {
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
      JSON.stringify({
        lifestyle: { sleepDuration: '7-8h' },
        explicit: { 'lifestyle.sleepDuration': true },
      }),
    );
    localStorage.setItem('tendai_settings', JSON.stringify({ language }));
  }, lang);
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1400);
  await page.evaluate(() => {
    document.querySelectorAll('.system-onboarding-overlay,.welcome-modal-overlay').forEach((el) => el.remove());
    window.switchView?.('talk');
  });
  await page.waitForTimeout(800);
  return { page, posts };
}

{
  const { page, posts } = await openTalk('en');
  await page.fill('#chatInput', 'How is my sleep looking?');
  await page.click('#sendBtn');
  await page.waitForTimeout(1600);
  const talkPosts = posts.filter((b) => b.message === 'How is my sleep looking?');
  assert.ok(talkPosts.length >= 1, 'EN talk post missing');
  assert.equal(talkPosts[0].lang, undefined, 'EN must not send lang');
  await page.close();
}

{
  const { page, posts } = await openTalk('ru');
  await page.fill('#chatInput', 'Как мой сон?');
  await page.click('#sendBtn');
  await page.waitForTimeout(2000);
  const talkPosts = posts.filter((b) => String(b.message || '').includes('Как мой сон'));
  assert.ok(talkPosts.length >= 2, `RU should retry without lang, got ${talkPosts.length}`);
  assert.equal(talkPosts[0].lang, 'ru');
  assert.equal(talkPosts[1].lang, undefined);
  const reply = await page.evaluate(() => document.getElementById('chatLog')?.innerText || '');
  assert.match(reply, /English fallback reply/);
  assert.doesNotMatch(reply, /Unexpected field: lang/);
  await page.close();
}

await browser.close();
console.log('OK verify-i18n-talk-lang');
