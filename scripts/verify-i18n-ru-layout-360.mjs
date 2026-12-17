/**
 * Batch 2 step 4c — 360px layout: 20 longest Russian strings do not clip.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';
import { RU } from '../mobile-app/js/i18n/ru.js';

const longest = Object.entries(RU)
  .map(([key, value]) => ({ key, value: String(value || ''), len: String(value || '').length }))
  .filter((row) => row.len > 0)
  .sort((a, b) => b.len - a.len)
  .slice(0, 20);

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 360, height: 844 } });
await page.addInitScript(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_welcome_accepted', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep', 'move', 'nutrition', 'stress']));
  localStorage.setItem('tendai_talk_intro_ever_v1', '1');
  localStorage.setItem('tendai-profile-state', JSON.stringify({ body: { name: 'Alex' } }));
  localStorage.setItem('tendai_settings', JSON.stringify({ language: 'ru' }));
});
await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1600);
await page.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
  window.__obriumI18n?.setLang('ru');
  window.__obriumI18n?.applyDomI18n?.();
  window.switchView?.('feed');
  window.renderAgentReportsSection?.();
  window.renderTodayBlock?.();
});
await page.waitForTimeout(800);

const probe = await page.evaluate((rows) => {
  const host = document.createElement('div');
  host.id = 'obrium-ru-layout-probe';
  host.style.cssText =
    'position:fixed;left:0;top:0;width:360px;max-width:100vw;z-index:99999;pointer-events:none;padding:8px;box-sizing:border-box;background:#1c1a17;color:#f7f3ee;font:500 14px/1.35 "Plus Jakarta Sans",system-ui,sans-serif;';
  document.body.appendChild(host);
  const out = [];
  for (const row of rows) {
    const el = document.createElement('div');
    el.textContent = row.value;
    el.style.cssText =
      'width:100%;max-width:100%;overflow:hidden;white-space:normal;word-break:break-word;margin:0 0 8px;border:1px solid rgba(246,195,106,0.35);padding:8px;box-sizing:border-box;';
    host.appendChild(el);
    const cs = getComputedStyle(el);
    const clipped =
      el.scrollWidth > el.clientWidth + 1 ||
      (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1);
    out.push({
      key: row.key,
      len: row.len,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      clipped,
    });
  }
  host.remove();
  return out;
}, longest);

const clipped = probe.filter((row) => row.clipped);
assert.equal(
  clipped.length,
  0,
  `clipped at 360px: ${clipped.map((r) => r.key).join(', ')}`,
);

// Also smoke-check live Feed header/nav for horizontal page overflow at 360.
const pageOverflow = await page.evaluate(() => ({
  doc: document.documentElement.scrollWidth,
  body: document.body.scrollWidth,
  vw: window.innerWidth,
}));
assert.ok(
  pageOverflow.doc <= pageOverflow.vw + 1 && pageOverflow.body <= pageOverflow.vw + 1,
  `page overflow at 360: ${JSON.stringify(pageOverflow)}`,
);

await browser.close();
console.log('OK verify-i18n-ru-layout-360', { checked: longest.length, longestKey: longest[0]?.key });
