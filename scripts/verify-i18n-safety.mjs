/**
 * Batch 3 step 4/5 — wellness disclaimer + fixed alarming-symptoms reply in EN/RU.
 */
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const disclaimer = fs.readFileSync(path.join(root, 'mobile-app', 'disclaimer.html'), 'utf8');
assert.match(disclaimer, /This is not medical advice/);
assert.match(disclaimer, /Это не медицинский совет/);
assert.match(disclaimer, /call 911/);
assert.match(disclaimer, /вызовите скорую/);

const store = {};
globalThis.localStorage = {
  getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
  setItem: (k, v) => {
    store[k] = String(v);
  },
  removeItem: (k) => {
    delete store[k];
  },
};
const { setLang, t } = await import('../mobile-app/js/i18n/index.js');
const { looksLikeAlarmingSymptoms, alarmingSymptomsReply } = await import(
  '../mobile-app/js/features/talk/safety-reply.js'
);

assert.equal(looksLikeAlarmingSymptoms('I have chest pain'), true);
assert.equal(looksLikeAlarmingSymptoms('боль в груди'), true);
assert.equal(looksLikeAlarmingSymptoms('How did I sleep?'), false);

setLang('en');
assert.match(t('feed.today.disclaimer'), /not medical advice/i);
assert.match(alarmingSymptomsReply(), /see a doctor/i);
assert.match(alarmingSymptomsReply(), /emergency services/i);

setLang('ru');
assert.match(t('feed.today.disclaimer'), /не медицинский совет/);
assert.match(alarmingSymptomsReply(), /к врачу/);
assert.match(alarmingSymptomsReply(), /скорую/);

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.route('**/api/**', (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ reply: 'SHOULD_NOT_APPEAR' }) }),
);
await page.addInitScript(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_welcome_accepted', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep', 'move', 'stress']));
  localStorage.setItem('tendai_talk_intro_ever_v1', '1');
  localStorage.setItem(
    'tendai-profile-state',
    JSON.stringify({
      body: { name: 'Alex', physicalActivity: 'moderate' },
      lifestyle: { sleepDuration: '7-8h', sleepQuality: 4, eatingPattern: 'regular', dietType: 'balanced' },
      mind: { stressLevel: 2 },
      explicit: {
        'body.physicalActivity': true,
        'lifestyle.sleepDuration': true,
        'lifestyle.sleepQuality': true,
        'lifestyle.eatingPattern': true,
        'lifestyle.dietType': true,
        'mind.stressLevel': true,
      },
    }),
  );
  localStorage.setItem('tendai_settings', JSON.stringify({ language: 'en' }));
});
await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1400);
await page.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay,.welcome-modal-overlay').forEach((el) => el.remove());
  window.switchView?.('talk');
});
await page.waitForTimeout(800);
await page.waitForSelector('#chatInput', { timeout: 10000 });
await page.fill('#chatInput', 'I have chest pain');
// Pending profile questions must not swallow the safety reply.
await page.click('#sendBtn');
await page.waitForFunction(
  () => /see a doctor/i.test(document.getElementById('chatLog')?.innerText || ''),
  null,
  { timeout: 15000 },
);
const enReply = await page.evaluate(() => document.getElementById('chatLog')?.innerText || '');
assert.match(enReply, /see a doctor/i, `EN safety reply missing: ${enReply}`);
assert.doesNotMatch(enReply, /SHOULD_NOT_APPEAR/, 'alarming message was sent to the relay');

await page.evaluate(() => window.__obriumI18n.setLang('ru'));
await page.waitForTimeout(300);
await page.fill('#chatInput', 'боль в груди');
await page.click('#sendBtn');
await page.waitForFunction(
  () => /скорую/.test(document.getElementById('chatLog')?.innerText || ''),
  null,
  { timeout: 15000 },
);
const ruReply = await page.evaluate(() => document.getElementById('chatLog')?.innerText || '');
assert.match(ruReply, /скорую/, `RU safety reply missing: ${ruReply}`);
assert.doesNotMatch(ruReply, /SHOULD_NOT_APPEAR/, 'RU alarming message was sent to the relay');

await browser.close();
console.log('OK verify-i18n-safety');
