/**
 * Batch 2 step 4b — switching language keeps facts and "Obrium knows N" count.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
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
      lifestyle: { sleepDuration: '7-8h', sleepQuality: 4 },
      mind: { stressLevel: 2 },
      explicit: {
        'body.physicalActivity': true,
        'lifestyle.sleepDuration': true,
        'lifestyle.sleepQuality': true,
        'mind.stressLevel': true,
      },
    }),
  );
  localStorage.setItem(
    'tendai_settings',
    JSON.stringify({ language: 'en', dailyCheckinsEnabled: false, remindersEnabled: true }),
  );
});
await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1600);
await page.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
  window.updateProfileCompletenessDisplay?.();
});

const before = await page.evaluate(() => {
  const knows =
    document.getElementById('profileCompletenessMobile')?.textContent ||
    document.getElementById('profileCompletenessDesktop')?.textContent ||
    '';
  return {
    language: JSON.parse(localStorage.getItem('tendai_settings') || '{}').language,
    profile: localStorage.getItem('tendai-profile-state'),
    focus: localStorage.getItem('tendai_focus_areas_v1'),
    knows,
    knowsMatch: /Obrium knows (\d+)/i.exec(knows)?.[1] || null,
  };
});
assert.equal(before.language, 'en');
assert.ok(before.knowsMatch, `expected knows count in ${before.knows}`);
const n = Number(before.knowsMatch);
assert.ok(n >= 3, `expected several known facts, got ${n} from ${before.knows}`);

await page.evaluate(() => {
  window.__obriumI18n.setLang('ru');
  window.updateProfileCompletenessDisplay?.();
});
await page.waitForTimeout(400);

const afterRu = await page.evaluate(() => {
  const knows =
    document.getElementById('profileCompletenessMobile')?.textContent ||
    document.getElementById('profileCompletenessDesktop')?.textContent ||
    '';
  return {
    language: JSON.parse(localStorage.getItem('tendai_settings') || '{}').language,
    htmlLang: document.documentElement.getAttribute('lang'),
    profile: localStorage.getItem('tendai-profile-state'),
    focus: localStorage.getItem('tendai_focus_areas_v1'),
    settings: localStorage.getItem('tendai_settings'),
    knows,
    knowsMatch: /(\d+)/.exec(knows)?.[1] || null,
  };
});
assert.equal(afterRu.language, 'ru');
assert.equal(afterRu.htmlLang, 'ru');
assert.equal(afterRu.profile, before.profile);
assert.equal(afterRu.focus, before.focus);
assert.equal(Number(afterRu.knowsMatch), n, `count changed: ${before.knows} → ${afterRu.knows}`);
assert.match(afterRu.knows, /Obrium знает/);

await page.evaluate(() => {
  window.__obriumI18n.setLang('en');
  window.updateProfileCompletenessDisplay?.();
});
await page.waitForTimeout(300);

const afterEn = await page.evaluate(() => {
  const knows =
    document.getElementById('profileCompletenessMobile')?.textContent ||
    document.getElementById('profileCompletenessDesktop')?.textContent ||
    '';
  return {
    language: JSON.parse(localStorage.getItem('tendai_settings') || '{}').language,
    profile: localStorage.getItem('tendai-profile-state'),
    knows,
    knowsMatch: /Obrium knows (\d+)/i.exec(knows)?.[1] || null,
    settings: JSON.parse(localStorage.getItem('tendai_settings') || '{}'),
  };
});
assert.equal(afterEn.language, 'en');
assert.equal(afterEn.profile, before.profile);
assert.equal(Number(afterEn.knowsMatch), n);
assert.equal(afterEn.settings.dailyCheckinsEnabled, false);
assert.equal(afterEn.settings.remindersEnabled, true);

await browser.close();
console.log('OK verify-i18n-facts-preserve', { n, ru: afterRu.knows, en: afterEn.knows });
