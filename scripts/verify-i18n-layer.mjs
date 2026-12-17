/**
 * Batch 1 step 1 — i18n layer: EN/RU only, persist language, html lang, no data loss.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';
import {
  getLang,
  setLang,
  t,
  tp,
  russianPluralForm,
  normalizeLang,
} from '../mobile-app/js/i18n/index.js';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

assert.equal(normalizeLang('ru'), 'ru');
assert.equal(normalizeLang('en'), 'en');
assert.equal(normalizeLang('uk'), 'en');
assert.equal(getLang(), 'en');
assert.equal(t('settings.language'), 'Language');
assert.equal(t('settings.language.ru'), 'Русский');
assert.equal(t('missing.key.for.fallback'), 'missing.key.for.fallback');

assert.equal(russianPluralForm(1), 'one');
assert.equal(russianPluralForm(2), 'few');
assert.equal(russianPluralForm(5), 'many');
assert.equal(russianPluralForm(11), 'many');
assert.equal(russianPluralForm(21), 'one');
assert.equal(russianPluralForm(22), 'few');
assert.equal(russianPluralForm(25), 'many');

store.set(
  'tendai_settings',
  JSON.stringify({ language: 'en', dailyCheckinsEnabled: false, remindersEnabled: true }),
);
store.set('tendai-profile-state', JSON.stringify({ body: { name: 'Alex', age: 34 } }));
store.set('tendai_focus_areas_v1', JSON.stringify(['sleep', 'move']));

setLang('ru');
assert.equal(getLang(), 'ru');
const after = JSON.parse(store.get('tendai_settings'));
assert.equal(after.language, 'ru');
assert.equal(after.dailyCheckinsEnabled, false);
assert.equal(after.remindersEnabled, true);
assert.deepEqual(JSON.parse(store.get('tendai-profile-state')), { body: { name: 'Alex', age: 34 } });
assert.deepEqual(JSON.parse(store.get('tendai_focus_areas_v1')), ['sleep', 'move']);

setLang('en');
assert.equal(getLang(), 'en');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.addInitScript(() => {
  if (sessionStorage.getItem('__i18n_seeded') === '1') return;
  sessionStorage.setItem('__i18n_seeded', '1');
  localStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_welcome_accepted', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep', 'move']));
  localStorage.setItem('tendai_talk_intro_ever_v1', '1');
  localStorage.setItem(
    'tendai-profile-state',
    JSON.stringify({
      body: { name: 'Alex', physicalActivity: 'moderate' },
      explicit: { 'body.physicalActivity': true },
    }),
  );
  localStorage.setItem('tendai_settings', JSON.stringify({ language: 'en' }));
});
await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1600);
await page.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
});

const before = await page.evaluate(() => ({
  lang: document.documentElement.getAttribute('lang'),
  options: [...document.querySelectorAll('#settingsLanguage option')].map((o) => o.value + ':' + o.textContent.trim()),
  profile: localStorage.getItem('tendai-profile-state'),
  focus: localStorage.getItem('tendai_focus_areas_v1'),
  knows: document.getElementById('profileCompletenessMobile')?.textContent
    || document.getElementById('profileCompletenessDesktop')?.textContent,
}));
assert.equal(before.lang, 'en');
assert.deepEqual(before.options, ['en:English', 'ru:Русский']);

await page.evaluate(() => {
  const btn = document.getElementById('mobileProfileSettingsButton') || document.getElementById('profileSettingsButton');
  btn?.click();
});
await page.waitForTimeout(500);
await page.selectOption('#settingsLanguage', 'ru');
await page.waitForTimeout(300);

const afterUi = await page.evaluate(() => ({
  htmlLang: document.documentElement.getAttribute('lang'),
  stored: JSON.parse(localStorage.getItem('tendai_settings') || '{}').language,
  profile: localStorage.getItem('tendai-profile-state'),
  focus: localStorage.getItem('tendai_focus_areas_v1'),
  knows: document.getElementById('profileCompletenessMobile')?.textContent
    || document.getElementById('profileCompletenessDesktop')?.textContent,
  select: document.getElementById('settingsLanguage')?.value,
}));
assert.equal(afterUi.htmlLang, 'ru');
assert.equal(afterUi.stored, 'ru');
assert.equal(afterUi.select, 'ru');
assert.equal(afterUi.profile, before.profile);
assert.equal(afterUi.focus, before.focus);
// Count stays; labels switch once RU dictionary is filled (Batch 2).
const beforeN = Number(/(\d+)/.exec(before.knows || '')?.[1] || -1);
const afterN = Number(/(\d+)/.exec(afterUi.knows || '')?.[1] || -2);
assert.equal(afterN, beforeN, `knows count changed: ${before.knows} → ${afterUi.knows}`);
assert.match(String(afterUi.knows || ''), /Obrium знает/);

await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1400);
const persisted = await page.evaluate(() => ({
  htmlLang: document.documentElement.getAttribute('lang'),
  stored: JSON.parse(localStorage.getItem('tendai_settings') || '{}').language,
  profile: localStorage.getItem('tendai-profile-state'),
}));
assert.equal(persisted.htmlLang, 'ru');
assert.equal(persisted.stored, 'ru');
assert.equal(persisted.profile, before.profile);

await browser.close();
console.log('OK verify-i18n-layer');
