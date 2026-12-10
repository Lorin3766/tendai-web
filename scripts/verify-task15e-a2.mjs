/**
 * Task 15e-A2 — Services: › on tappable rows only; rows ≥48px.
 */
import assert from 'assert';
import { chromium } from 'playwright';
import { baseUrl } from './lib/base-url.mjs';

function relLuminance(rgb) {
  const m = String(rgb).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!m) return null;
  const toLin = (c) => {
    const s = Number(c) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [toLin(m[1]), toLin(m[2]), toLin(m[3])];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(fg, bg) {
  const L1 = relLuminance(fg);
  const L2 = relLuminance(bg);
  if (L1 == null || L2 == null) return 0;
  const light = Math.max(L1, L2);
  const dark = Math.min(L1, L2);
  return (light + 0.05) / (dark + 0.05);
}

const browser = await chromium.launch({ headless: true });
for (const w of [390, 1280]) {
  const context = await browser.newContext({
    viewport: { width: w, height: w >= 1280 ? 800 : 844 },
    isMobile: w < 900,
    hasTouch: w < 900,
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
  });
  await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
    window.renderServices?.();
    if (window.innerWidth < 900) window.switchView?.('services');
  });
  await page.waitForTimeout(400);

  const info = await page.evaluate((mobile) => {
    if (mobile) {
      document.getElementById('services-view')?.classList.remove('hidden');
      window.switchView?.('services');
    }
    const root = mobile
      ? document.querySelector('#servicesFlatList')
      : document.querySelector('#servicesFlatListDesktop');
    return [...(root?.querySelectorAll('.service-flat-row') || [])].map((row) => {
      const cs = getComputedStyle(row);
      const chev = row.querySelector('.service-flat-row__chevron');
      const chevCs = chev ? getComputedStyle(chev) : null;
      return {
        name: row.querySelector('.service-flat-row__name')?.textContent || '',
        soon: row.classList.contains('service-flat-row--soon'),
        h: Math.round(row.getBoundingClientRect().height),
        hasChevron: !!chev,
        chevron: chev?.textContent || '',
        chevronColor: chevCs?.color || '',
        rowBg: cs.backgroundColor,
        borderPx: parseFloat(cs.borderTopWidth) || 0,
      };
    });
  }, w < 900);

  // SHOW_COMING_SOON_SERVICES = false: Labs row code kept but not rendered.
  assert.equal(info.length, 2, `${w}: row count`);
  const labs = info.find((r) => r.name === 'Labs');
  const programs = info.find((r) => r.name === 'Programs');
  const focus = info.find((r) => r.name === 'Focus Areas');
  assert.equal(labs, undefined, `${w}: Labs should be hidden`);
  assert.ok(programs && !programs.soon && programs.hasChevron && programs.chevron === '›', `${w}: Programs chevron`);
  assert.ok(focus && !focus.soon && focus.hasChevron && focus.chevron === '›', `${w}: Focus Areas chevron`);
  for (const r of info) {
    assert.ok(r.h >= 48, `${w}: ${r.name} height ${r.h}`);
    assert.ok(r.borderPx >= 0.5 && r.borderPx <= 1.5, `${w}: ${r.name} border`);
  }
  const ratio = contrast(programs.chevronColor, programs.rowBg);
  assert.ok(ratio >= 4.5, `${w}: chevron contrast ${ratio.toFixed(2)}`);
  console.log(`15e-A2 ${w}:`, info.map((r) => `${r.name}${r.hasChevron ? '›' : ''} ${r.h}px`).join(' | '), `contrast=${ratio.toFixed(2)}`);
  await context.close();
}
await browser.close();
console.log('OK verify-task15e-a2');
