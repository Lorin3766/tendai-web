/**
 * Task 15i — area colors across card content. One area tone per card.
 * Feed (Stage 1 Focus Areas; chips, a selected chip, the Saved check, value, TIP), Talk answer taps,
 * My System Focus Area picker and the Add Focus wizard, at 390 and 1280 px.
 *  - Every chromatic color inside a card is that card's tone, its glyph color (glyph / tag only),
 *    or gold on the gold controls (Talk pill, Answer in Talk, View source). Nothing else: no turquoise,
 *    no other area's color.
 *  - Tone on: chip borders, selected chip text + check (fill = glyph color at 14%), Saved check, value, TIP.
 *  - Titles, body text and source lines stay neutral.
 *  - Pickers: the selected item's border, check and fill use that area's tone / fill.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';
import { openPage } from './lib/page15f.mjs';
import { PAGE_HELPERS, showFeed, showTalk } from './lib/states15g.mjs';
import { AREA_FILL_ALPHA, FOCUS_AREA_COLORS } from '../mobile-app/js/features/human-os/focus-area-visuals.js';
import { STAGE1_FOCUS_AREA_IDS } from '../mobile-app/js/features/human-os/focus-areas.js';

/** Stage 1 Feed / picker offer list (Task 4). */
const STAGE1 = [...STAGE1_FOCUS_AREA_IDS];
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const AREAS = Object.fromEntries(
  Object.entries(FOCUS_AREA_COLORS).map(([id, v]) => [id, { glyph: rgbOf(v.hex), tone: rgbOf(v.tone) }]),
);
const GOLD_CONTROLS = '.uac-compact__talk, .uac-chip--talk, .uac-compact__library-link';
const NEUTRAL_TEXT = '.uac-compact__title, .uac-compact__ask-text, .uac-compact__library, .uac-compact__library-source, .uac-compact__meta';

/** In-page: audit every visible card. Returns { cards: [...], bad: [...] }. */
const auditCards = ({ helpers, areas, goldControls, neutralText, fillAlpha }) => {
  if (!window.__c15g) (0, eval)(helpers);
  const { parse, visible, uses, label } = window.__c15g;
  const eq = (p, rgb) => !!p && p.r === rgb[0] && p.g === rgb[1] && p.b === rgb[2];
  const chroma = (p) => Math.max(p.r, p.g, p.b) - Math.min(p.r, p.g, p.b);
  const GOLD = [246, 195, 106];
  const bad = [];
  const cards = [];
  for (const card of document.querySelectorAll('.universal-agent-card')) {
    if (!visible(card)) continue;
    const id = card.dataset.focusAreaId;
    const a = areas[id];
    if (!a) {
      bad.push(`card without a known area: ${id}`);
      continue;
    }
    const seen = { chips: 0, selected: 0, saved: 0, value: 0, tip: 0 };
    for (const el of [card, ...card.querySelectorAll('*')]) {
      if (!visible(el)) continue;
      for (const u of uses(el)) {
        const p = parse(u.value);
        if (!p || p.a === 0 || chroma(p) < 45) continue; // warm neutrals, transparent
        if (u.prop === 'outline' && el.matches(':focus-visible')) continue;
        if (eq(p, a.tone)) continue;
        if (eq(p, a.glyph) && (el.closest('.focus-area-glyph, .uac-compact__glyph, .uac-compact__tag') || u.prop === 'bg')) continue;
        if (eq(p, GOLD) && el.closest(goldControls)) continue;
        bad.push(`${id}: ${label(el)} ${u.prop}=${u.value} "${(el.textContent || '').trim().slice(0, 24)}"`);
      }
    }
    for (const c of card.querySelectorAll('.uac-chip:not(.uac-chip--talk)')) {
      if (!visible(c)) continue;
      seen.chips++;
      const cs = getComputedStyle(c);
      if (!eq(parse(cs.borderTopColor), a.tone)) bad.push(`${id}: chip border ${cs.borderTopColor}`);
      const selected = c.getAttribute('aria-pressed') === 'true' || c.classList.contains('is-selected');
      if (selected) {
        seen.selected++;
        const bg = parse(cs.backgroundColor);
        if (!eq(parse(cs.color), a.tone)) bad.push(`${id}: selected chip text ${cs.color}`);
        if (!eq(bg, a.glyph) || Math.abs(bg.a - fillAlpha) > 0.005) bad.push(`${id}: selected chip fill ${cs.backgroundColor}`);
        if (!eq(parse(getComputedStyle(c, '::before').color), a.tone)) bad.push(`${id}: selected chip check`);
      } else if (eq(parse(cs.color), a.tone)) {
        bad.push(`${id}: unselected chip text is the tone`);
      }
    }
    const saved = card.querySelector('.uac-compact__payoff-inline');
    if (saved && visible(saved)) {
      seen.saved++;
      if (!eq(parse(getComputedStyle(saved, '::before').color), a.tone)) bad.push(`${id}: Saved check ${getComputedStyle(saved, '::before').color}`);
    }
    const value = card.querySelector('[data-uac-value]');
    if (value && visible(value) && value.textContent.trim()) {
      seen.value++;
      if (!eq(parse(getComputedStyle(value).color), a.tone)) bad.push(`${id}: value ${getComputedStyle(value).color}`);
    }
    for (const tip of card.querySelectorAll('.uac-compact__tip-label')) {
      if (!visible(tip)) continue;
      seen.tip++;
      if (!eq(parse(getComputedStyle(tip).color), a.tone)) bad.push(`${id}: TIP ${getComputedStyle(tip).color}`);
    }
    for (const t of card.querySelectorAll(neutralText)) {
      if (!visible(t)) continue;
      const p = parse(getComputedStyle(t).color);
      if (p && chroma(p) >= 45) bad.push(`${id}: ${label(t)} text should be neutral, is ${getComputedStyle(t).color}`);
    }
    cards.push({ id, ...seen });
  }
  return { cards, bad };
};

const args = { helpers: PAGE_HELPERS, areas: AREAS, goldControls: GOLD_CONTROLS, neutralText: NEUTRAL_TEXT, fillAlpha: AREA_FILL_ALPHA };
const browser = await chromium.launch({ headless: true });
const table = [];
const failures = [];
const record = (where, res) => {
  failures.push(...res.bad.map((b) => `${where}: ${b}`));
  for (const c of res.cards) table.push({ where, ...c });
};

for (const width of [390, 1280]) {
  // Feed, every area: chips, one chip marked selected, then a real tap (Saved check + value).
  {
    const { context, page } = await openPage(browser, { width, profile: { body: { name: 'Alex' } }, focusAreas: STAGE1, extraStorage: { tendai_talk_intro_ever_v1: '1' } });
    await showFeed(page);
    const n = await page.locator('.universal-agent-card').count();
    assert.equal(n, STAGE1.length, `${width}: expected ${STAGE1.length} cards, got ${n}`);
    await page.evaluate(() => {
      for (const card of document.querySelectorAll('.universal-agent-card')) {
        card.querySelector('[data-uac-chip]')?.setAttribute('aria-pressed', 'true');
      }
    });
    await page.mouse.move(0, 0);
    await page.waitForTimeout(700);
    record(`${width} feed chips+selected`, await page.evaluate(auditCards, args));

    await page.evaluate(() => document.querySelectorAll('[data-uac-chip][aria-pressed]').forEach((c) => c.removeAttribute('aria-pressed')));
    for (const id of STAGE1) {
      const chip = page.locator(`.universal-agent-card[data-focus-area-id="${id}"] [data-uac-chip]`).first();
      if (await chip.count()) await chip.click();
      await page.waitForTimeout(250);
    }
    await page.mouse.move(0, 0);
    await page.waitForTimeout(1300);
    record(`${width} feed after taps`, await page.evaluate(auditCards, args));
    await context.close();
  }

  // Talk: answer taps take the tone of the user's focus area the question feeds.
  {
    const { context, page } = await openPage(browser, { width, profile: { body: { name: 'Alex' } }, focusAreas: ['sleep', 'move', 'stress'], extraStorage: { tendai_talk_intro_ever_v1: '1' } });
    await showFeed(page);
    await showTalk(page);
    const talk = await page.evaluate(async ({ areas }) => {
      const { focusAreasForField } = await import('/js/features/profile/focus-area-signals.js');
      const { getSelectedFocusAreaIds } = await import('/js/features/human-os/focus-areas.js');
      const selected = getSelectedFocusAreaIds();
      const out = { taps: 0, bad: [] };
      for (const wrap of document.querySelectorAll('.talk-view .talk-clarify-taps')) {
        const path = wrap.closest('.message')?.getAttribute('data-profile-prompt-path') || '';
        const [section, ...rest] = path.split('.');
        const fieldAreas = focusAreasForField(section, rest.join('.'));
        const want = fieldAreas.find((id) => selected.includes(id)) || fieldAreas[0];
        for (const tap of wrap.querySelectorAll('.talk-clarify-tap')) {
          out.taps++;
          const m = getComputedStyle(tap).borderTopColor.match(/\d+/g).map(Number);
          if (!want || m.slice(0, 3).join() !== areas[want].tone.join()) {
            out.bad.push(`${path} tap "${tap.textContent.trim()}" border ${m.join(',')} want ${want}`);
          }
        }
      }
      return out;
    }, { areas: AREAS });
    failures.push(...talk.bad.map((b) => `${width} talk: ${b}`));
    table.push({ where: `${width} talk`, id: 'taps', chips: talk.taps });
    if (!talk.taps) failures.push(`${width} talk: no answer taps — fixture no longer covers Talk`);
    await context.close();
  }

  // Feed with a TIP (Sleep answered).
  {
    const { context, page } = await openPage(browser, {
      width,
      profile: { body: { name: 'Alex' }, lifestyle: { sleepDuration: '7-8h', sleepQuality: 4 } },
      focusAreas: ['sleep', 'move', 'nutrition'],
      extraStorage: { tendai_talk_intro_ever_v1: '1' },
    });
    await showFeed(page);
    await page.mouse.move(0, 0);
    record(`${width} feed tip`, await page.evaluate(auditCards, args));
    await context.close();
  }
}

// Pickers at 390 px.
const pickerCheck = async (page, sel, idAttr, checkSel) =>
  page.evaluate(
    ({ sel, idAttr, checkSel, areas, fillAlpha }) => {
      const parse = (c) => {
        const m = String(c).match(/rgba?\(([^)]+)\)/);
        if (!m) return null;
        const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
        return { r: p[0], g: p[1], b: p[2], a: p[3] == null ? 1 : p[3] };
      };
      const eq = (p, rgb) => !!p && p.r === rgb[0] && p.g === rgb[1] && p.b === rgb[2];
      const out = { selected: 0, bad: [] };
      for (const el of document.querySelectorAll(sel)) {
        const id = el.getAttribute(idAttr);
        const a = areas[id];
        const cs = getComputedStyle(el);
        if (!el.classList.contains('is-selected')) {
          if (a && eq(parse(cs.borderTopColor), a.tone)) out.bad.push(`${id}: unselected border is the tone`);
          continue;
        }
        out.selected++;
        const bg = parse(cs.backgroundColor);
        if (!eq(parse(cs.borderTopColor), a.tone)) out.bad.push(`${id}: border ${cs.borderTopColor}`);
        if (!eq(bg, a.glyph) || Math.abs(bg.a - fillAlpha) > 0.005) out.bad.push(`${id}: fill ${cs.backgroundColor}`);
        if (cs.boxShadow !== 'none') out.bad.push(`${id}: glow ${cs.boxShadow}`);
        const check = el.querySelector(checkSel);
        if (!check || !eq(parse(getComputedStyle(check).color), a.tone)) out.bad.push(`${id}: check ${check && getComputedStyle(check).color}`);
      }
      return out;
    },
    { sel, idAttr, checkSel, areas: AREAS, fillAlpha: AREA_FILL_ALPHA },
  );

{
  // My System: first-launch Focus Area picker.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__15i')) return;
    sessionStorage.setItem('__15i', '1');
    localStorage.clear();
  });
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.click('[data-os-next]');
  await page.waitForTimeout(300);
  await page.click('[data-os-ack-ai]');
  await page.waitForSelector('[data-os-focus-area]', { timeout: 10000 });
  const chips = page.locator('[data-os-focus-area]');
  for (let i = 0; i < 3; i++) {
    await chips.nth(i).click();
    await page.waitForTimeout(150);
  }
  await page.mouse.move(0, 0);
  await page.waitForTimeout(700);
  const r = await pickerCheck(page, '[data-os-focus-area]', 'data-os-focus-area', '.system-onboarding-focus-check');
  failures.push(...r.bad.map((b) => `my-system picker: ${b}`));
  if (r.selected !== 3) failures.push(`my-system picker: ${r.selected} selected, expected 3`);
  table.push({ where: '390 my-system picker', id: 'selected', selected: r.selected });
  await context.close();
}

{
  // Add Focus wizard: pick each available area in turn.
  const { context, page } = await openPage(browser, { width: 390, focusAreas: ['sleep'] });
  await showFeed(page);
  await page.locator('#agentFeedAddBtn, .agent-feed-add-panel').first().click({ timeout: 10000 });
  await page.waitForSelector('.deploy-cyan .deploy-tile[data-focus-area-id]', { timeout: 15000 });
  const ids = await page.$$eval('.deploy-cyan .deploy-tile[data-focus-area-id]', (els) => els.map((e) => e.dataset.focusAreaId));
  let selected = 0;
  for (const id of ids) {
    await page.locator(`.deploy-cyan .deploy-tile[data-focus-area-id="${id}"]`).click();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(500);
    const r = await pickerCheck(page, '.deploy-cyan .deploy-tile[data-focus-area-id]', 'data-focus-area-id', '.deploy-tile-check');
    failures.push(...r.bad.map((b) => `wizard (${id}): ${b}`));
    selected += r.selected;
  }
  if (selected < ids.length) failures.push(`wizard: only ${selected} of ${ids.length} picks showed a selected tile`);
  table.push({ where: '390 add-focus wizard', id: `${ids.length} areas`, selected });
  await context.close();
}

await browser.close();
console.table(table);
const covered = (k) => table.some((r) => r[k] > 0);
for (const k of ['chips', 'selected', 'saved', 'value', 'tip']) {
  if (!covered(k)) failures.push(`never saw ${k} — fixture no longer covers it`);
}
assert.deepEqual(failures, [], `15i failures:\n  ${failures.join('\n  ')}`);
console.log('OK verify-task15i');
