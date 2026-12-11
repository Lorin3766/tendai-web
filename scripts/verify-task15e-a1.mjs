/**
 * Task 15e-A1 — one "Your profile" title; silhouette avatar; no Guest/dash/◉.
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
await page.route('**/api/**', (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
);
await page.addInitScript(() => {
  localStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_welcome_accepted', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep']));
  localStorage.setItem('tendai-profile-state', JSON.stringify({ body: {} }));
});
await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1200);
await page.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
  window.switchView?.('profile');
  window.updateProfileUI?.();
  window.updateProfileCompletenessDisplay?.();
});
await page.waitForTimeout(500);

const info = await page.evaluate(() => {
  const view = document.getElementById('profile-view');
  const text = view?.innerText || '';
  const titles = [...text.matchAll(/Your profile/gi)].length;
  const avatar = document.getElementById('mobileProfileAvatar');
  return {
    titles,
    hasYourProfileH3: !!document.querySelector('#mobileProfileCard .profile-header-card__profile-title'),
    hasGuest: /\bGuest\b/.test(text),
    hasDash: /—|–/.test(document.getElementById('mobileProfileAge')?.textContent || ''),
    ageHidden: !!document.querySelector('#mobileProfileHeader .profile-meta')?.hidden,
    avatarText: (avatar?.textContent || '').replace(/\s+/g, ''),
    hasSilhouette: !!avatar?.querySelector('.profile-avatar__silhouette'),
    neutral: avatar?.classList.contains('profile-avatar--neutral'),
    hasNameDot: !!document.querySelector('#mobileProfileName [data-obrium-core-status]'),
    readout: document.getElementById('profileCompletenessMobile')?.textContent || '',
  };
});

assert.equal(info.titles, 1, `expected one "Your profile", got ${info.titles}`);
assert.equal(info.hasYourProfileH3, false, 'inner Your Profile heading still present');
assert.equal(info.hasGuest, false);
assert.equal(info.hasDash, false);
assert.equal(info.ageHidden, true);
assert.equal(info.avatarText.includes('◉'), false, 'avatar still shows ◉');
assert.ok(info.hasSilhouette, 'missing person silhouette');
assert.ok(info.neutral);
assert.equal(info.hasNameDot, false, 'relay LED must not sit beside the name');
assert.ok(/Obrium knows/i.test(info.readout), info.readout);

console.log('15e-A1', JSON.stringify(info));
await browser.close();
console.log('OK verify-task15e-a1');
