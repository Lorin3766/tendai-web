/**
 * Batch 2 step 1 — stored uk/es/invalid language displays as English.
 * Other settings and facts stay unchanged; stored language is not rewritten.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';
import { getLang, normalizeLang } from '../mobile-app/js/i18n/index.js';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

for (const invalid of ['uk', 'es', 'fr', 'de', 'EN-US', '', '123', null, undefined]) {
  assert.equal(normalizeLang(invalid), 'en', `normalizeLang(${JSON.stringify(invalid)})`);
}
assert.equal(normalizeLang('ru'), 'ru');
assert.equal(normalizeLang('en'), 'en');

const kept = {
  language: 'uk',
  dailyCheckinsEnabled: false,
  remindersEnabled: true,
  autoProfileQuestionsEnabled: false,
};
store.set('tendai_settings', JSON.stringify(kept));
store.set('tendai-profile-state', JSON.stringify({ body: { name: 'Alex', age: 34 } }));
assert.equal(getLang(), 'en');
assert.deepEqual(JSON.parse(store.get('tendai_settings')), kept);
assert.deepEqual(JSON.parse(store.get('tendai-profile-state')), { body: { name: 'Alex', age: 34 } });

store.set('tendai_settings', JSON.stringify({ ...kept, language: 'es' }));
assert.equal(getLang(), 'en');
assert.equal(JSON.parse(store.get('tendai_settings')).language, 'es');
assert.equal(JSON.parse(store.get('tendai_settings')).dailyCheckinsEnabled, false);
assert.equal(JSON.parse(store.get('tendai_settings')).remindersEnabled, true);

async function bootWithLanguage(page, language) {
  await page.addInitScript(
    ({ language: lang }) => {
      if (sessionStorage.getItem('__i18n_invalid_seeded') === '1') return;
      sessionStorage.setItem('__i18n_invalid_seeded', '1');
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
      localStorage.setItem(
        'tendai_settings',
        JSON.stringify({
          language: lang,
          dailyCheckinsEnabled: false,
          remindersEnabled: true,
          autoProfileQuestionsEnabled: false,
        }),
      );
    },
    { language },
  );
}

const browser = await chromium.launch({ headless: true });

for (const language of ['uk', 'es', 'fr']) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await bootWithLanguage(page, language);
  await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
  });

  const before = await page.evaluate(() => ({
    htmlLang: document.documentElement.getAttribute('lang'),
    settings: JSON.parse(localStorage.getItem('tendai_settings') || '{}'),
    profile: localStorage.getItem('tendai-profile-state'),
    focus: localStorage.getItem('tendai_focus_areas_v1'),
    knows:
      document.getElementById('profileCompletenessMobile')?.textContent ||
      document.getElementById('profileCompletenessDesktop')?.textContent,
    heading: document.body.innerText.includes('Your focus areas'),
    getLang: window.__obriumI18n?.getLang?.(),
  }));
  assert.equal(before.htmlLang, 'en', `${language} html lang`);
  assert.equal(before.getLang, 'en', `${language} getLang`);
  assert.equal(before.settings.language, language, `${language} stored language not rewritten`);
  assert.equal(before.settings.dailyCheckinsEnabled, false);
  assert.equal(before.settings.remindersEnabled, true);
  assert.equal(before.settings.autoProfileQuestionsEnabled, false);
  assert.ok(before.heading, `${language} English Feed heading`);
  assert.match(String(before.knows || ''), /^Obrium knows /);

  await page.evaluate(() => {
    const btn = document.getElementById('mobileProfileSettingsButton') || document.getElementById('profileSettingsButton');
    btn?.click();
  });
  await page.waitForTimeout(500);
  const afterOpen = await page.evaluate(() => ({
    select: document.getElementById('settingsLanguage')?.value,
    stored: JSON.parse(localStorage.getItem('tendai_settings') || '{}'),
    profile: localStorage.getItem('tendai-profile-state'),
    focus: localStorage.getItem('tendai_focus_areas_v1'),
    knows:
      document.getElementById('profileCompletenessMobile')?.textContent ||
      document.getElementById('profileCompletenessDesktop')?.textContent,
    htmlLang: document.documentElement.getAttribute('lang'),
  }));
  assert.equal(afterOpen.select, 'en', `${language} Settings select shows English`);
  assert.equal(afterOpen.htmlLang, 'en');
  assert.equal(afterOpen.stored.language, language, `${language} still stored after Settings open`);
  assert.equal(afterOpen.stored.dailyCheckinsEnabled, false);
  assert.equal(afterOpen.stored.remindersEnabled, true);
  assert.equal(afterOpen.profile, before.profile);
  assert.equal(afterOpen.focus, before.focus);
  assert.equal(afterOpen.knows, before.knows);

  await context.close();
}

await browser.close();
console.log('OK verify-i18n-invalid-lang');
