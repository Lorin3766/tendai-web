/**
 * Task 15f-1 — no clipped text in the sidebar and profile screen.
 * Widths 360/390/412 + 1280/1440/1920, browser + standalone,
 * default name / long name, "Obrium knows N things" with N = 0, 1, 2 digits, 3 digits.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { ALL_WIDTHS, openPage } from './lib/page15f.mjs';

const LONG_NAME = 'Alexandra Maximilienne Montgomery-Smith';
const browser = await chromium.launch({ headless: true });
const failures = [];

/** Explicit single-line ellipsis is the allowed way to shorten a long name. */
async function scan(page, rootSelector) {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return [{ error: `missing ${sel}` }];
    if (!root.clientWidth || !document.querySelector(`${sel} .profile-name, ${sel} #profileName`)) {
      return [{ error: `${sel} not visible (test would be vacuous)` }];
    }
    const out = [];
    for (const el of [root, ...root.querySelectorAll('*')]) {
      if (el instanceof SVGElement) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (el.closest('[hidden]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || el.clientWidth === 0) continue;
      if (el.scrollWidth <= el.clientWidth) continue;
      const ellipsis =
        cs.textOverflow === 'ellipsis' && cs.overflow === 'hidden' && cs.whiteSpace === 'nowrap';
      out.push({
        id: el.id || '',
        cls: String(el.className || '').slice(0, 50),
        sw: el.scrollWidth,
        cw: el.clientWidth,
        ellipsis,
        text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40),
      });
    }
    return out;
  }, rootSelector);
}

async function geometry(page, desktop) {
  return page.evaluate((isDesktop) => {
    const sel = isDesktop
      ? { card: '#profileHeader', name: '#profileName', readout: '#profileCompletenessDesktop', gear: '#profileSettingsButton', av: '#profileAvatar', bar: '#dataIntegrityBarDesktop' }
      : { card: '#mobileProfileCard', name: '#mobileProfileName', readout: '#profileCompletenessMobile', gear: '#mobileProfileSettingsButton', av: '#mobileProfileAvatar', bar: '#dataIntegrityBarMobile' };
    const rect = (s) => document.querySelector(s)?.getBoundingClientRect();
    const col = isDesktop ? document.getElementById('col-left') : document.getElementById('profile-view');
    const colRect = col.getBoundingClientRect();
    const cs = getComputedStyle(col);
    const innerRight = colRect.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth || '0');
    const name = document.querySelector(sel.name);
    const ncs = getComputedStyle(name);
    return {
      innerRight,
      colRight: colRect.right,
      card: rect(sel.card),
      gear: rect(sel.gear),
      name: rect(sel.name),
      av: rect(sel.av),
      bar: rect(sel.bar),
      nameRows: Math.round(name.getBoundingClientRect().height / parseFloat(ncs.lineHeight === 'normal' ? ncs.fontSize * 1.3 : ncs.lineHeight)),
      nameLineHeight: ncs.lineHeight,
      nameWhiteSpace: ncs.whiteSpace,
      nameTruncated: name.scrollWidth > name.clientWidth,
      readoutText: document.querySelector(sel.readout)?.textContent || '',
    };
  }, desktop);
}

for (const standalone of [false, true]) {
  for (const width of ALL_WIDTHS) {
    const desktop = width > 430;
    for (const mode of ['default', 'long']) {
      const profile = mode === 'long' ? { body: { name: LONG_NAME } } : { body: {} };
      const { context, page } = await openPage(browser, { width, standalone, profile });
      if (!desktop) {
        await page.evaluate(() => window.switchView?.('profile'));
        await page.waitForTimeout(400);
        // open the section rows too
        await page.evaluate(() => document.querySelector('#mobileProfileCard [data-collapse-trigger]')?.click());
        await page.waitForTimeout(400);
      }
      for (const n of [0, 1, 7, 42, 123]) {
        const text = await page.evaluate(async (count) => {
          const mod = await import('/js/features/profile/profile-completeness.js');
          const t = mod.formatKnowsReadout(count);
          for (const id of ['profileCompletenessDesktop', 'profileCompletenessMobile']) {
            const el = document.getElementById(id);
            if (el) el.textContent = t;
          }
          return t;
        }, n);
        const want = n === 1 ? 'Obrium knows 1 thing' : `Obrium knows ${n} things`;
        const tag = `${standalone ? 'standalone' : 'browser'} ${width}px ${mode} N=${n}`;
        if (text !== want) failures.push(`${tag}: readout "${text}" != "${want}"`);
        const root = desktop ? '#col-left' : '#profile-view';
        const hits = await scan(page, root);
        for (const h of hits) {
          if (h.error) {
            failures.push(`${tag}: ${h.error}`);
            continue;
          }
          const isName = /^(profileName|mobileProfileName)$/.test(h.id);
          if (isName && mode === 'long' && h.ellipsis) continue;
          failures.push(`${tag}: clipped ${h.id || h.cls} sw=${h.sw} cw=${h.cw} "${h.text}"`);
        }
        if (n === 0 || n === 123) {
          const g = await geometry(page, desktop);
          if (g.card && g.card.right > g.innerRight + 0.5) failures.push(`${tag}: card right ${g.card.right} beyond ${g.innerRight}`);
          if (g.gear && g.gear.right > g.card.right + 0.5) failures.push(`${tag}: settings button outside card`);
          if (g.name && g.name.right > g.card.right + 0.5) failures.push(`${tag}: name outside card`);
          if (g.bar && g.bar.right > g.card.right + 0.5) failures.push(`${tag}: bar outside card`);
          const lineHeight = parseFloat(g.nameLineHeight) || 24;
          if (g.name && g.name.height > lineHeight * 1.6) failures.push(`${tag}: name wraps (h=${g.name.height})`);
          if (g.nameWhiteSpace !== 'nowrap') failures.push(`${tag}: name white-space ${g.nameWhiteSpace}`);
          if (mode === 'default' && g.nameTruncated) failures.push(`${tag}: "Your profile" truncated`);
          if (mode === 'long' && !g.nameTruncated) failures.push(`${tag}: long name not shortened with ellipsis`);
        }
      }
      await context.close();
    }
  }
}

await browser.close();
if (failures.length) {
  console.error(failures.slice(0, 40).join('\n'));
  console.error(`15f-1: ${failures.length} failure(s)`);
  process.exit(1);
}
assert.ok(true);
console.log(`15f-1 OK: ${ALL_WIDTHS.length} widths x2 modes x2 names x5 counts, no clipped text`);
console.log('OK verify-task15f-1');
