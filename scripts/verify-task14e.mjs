/**
 * Task 14e / 15e-B — turquoise --accent-ui, area palette distinctness, token lint.
 */
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';
import { deltaE2000 } from './lib/ciede2000.mjs';
import {
  ACCENT_UI,
  AREA_FILL_ALPHA,
  AREA_SURFACE,
  FOCUS_AREA_COLORS,
  GOLD,
  contrastRatio,
} from '../mobile-app/js/features/human-os/focus-area-visuals.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const theme = fs.readFileSync(path.join(root, 'mobile-app/styles/theme.css'), 'utf8');
const components = fs.readFileSync(path.join(root, 'mobile-app/styles/components.css'), 'utf8');

// --- Token lint ---
const accentDefs = theme.match(/--accent-ui\s*:/g) || [];
assert.equal(accentDefs.length, 1, `--accent-ui must be defined once, found ${accentDefs.length}`);
assert.match(theme, /--accent-ui:\s*#2FD6C6/i);
assert.match(theme, /--accent-ui-soft:\s*rgba\(47,\s*214,\s*198,\s*0\.14\)/);

// Turquoise must not appear as solid background fills except the 16% soft tint token / selected chip fill.
const turquoiseBgFills = [
  ...components.matchAll(/background(?:-color)?\s*:\s*([^;{]+)/gi),
].map((m) => m[1].trim());
for (const val of turquoiseBgFills) {
  if (/#2FD6C6|rgb\(\s*47\s*,\s*214\s*,\s*198\s*\)/i.test(val) && !/rgba?\(\s*47\s*,\s*214\s*,\s*198\s*,\s*0\.16\)|accent-ui-soft/i.test(val)) {
    throw new Error(`turquoise used as solid background fill: ${val}`);
  }
  if (/linear-gradient|radial-gradient/i.test(val) && /accent-ui|#2FD6C6/i.test(val)) {
    throw new Error(`turquoise gradient fill forbidden: ${val}`);
  }
}
if (/box-shadow:[^;]*#2FD6C6|box-shadow:[^;]*accent-ui/i.test(components)) {
  throw new Error('turquoise glow/box-shadow forbidden');
}

// Area tokens match JS
for (const [id, { hex }] of Object.entries(FOCUS_AREA_COLORS)) {
  const re = new RegExp(`--area-${id}:\\s*${hex}`, 'i');
  assert.match(theme, re, `theme missing --area-${id}: ${hex}`);
}

// --- Contrast + CIEDE2000 ---
const palette = {
  ...Object.fromEntries(Object.entries(FOCUS_AREA_COLORS).map(([id, v]) => [id, v.hex])),
  turquoise: ACCENT_UI,
  gold: GOLD,
};
const contrastTable = [];
for (const [id, { hex }] of Object.entries(FOCUS_AREA_COLORS)) {
  const ratio = contrastRatio(hex, AREA_SURFACE);
  assert.ok(ratio >= 3, `${id} glyph contrast ${ratio}`);
  contrastTable.push({ id, hex, role: 'area', ratio: Number(ratio.toFixed(2)) });
}
const turqRatio = contrastRatio(ACCENT_UI, AREA_SURFACE);
assert.ok(turqRatio >= 7, `turquoise text contrast ${turqRatio}`);
contrastTable.push({ id: 'turquoise', hex: ACCENT_UI, role: 'accent-ui', ratio: Number(turqRatio.toFixed(2)) });
contrastTable.push({
  id: 'gold',
  hex: GOLD,
  role: 'primary-action',
  ratio: Number(contrastRatio(GOLD, AREA_SURFACE).toFixed(2)),
});

// Selected chip: turquoise text on 16% tint over surface ≈ blend
function blend(fgHex, bgHex, alpha) {
  const parse = (h) => {
    const s = h.replace('#', '');
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  };
  const [fr, fg, fb] = parse(fgHex);
  const [br, bg, bb] = parse(bgHex);
  const mix = (f, b) => Math.round(f * alpha + b * (1 - alpha));
  const toHex = (n) => n.toString(16).padStart(2, '0');
  return `#${toHex(mix(fr, br))}${toHex(mix(fg, bg))}${toHex(mix(fb, bb))}`;
}
const tintSurface = blend(ACCENT_UI, AREA_SURFACE, 0.14);
const selectedRatio = contrastRatio(ACCENT_UI, tintSurface);
assert.ok(selectedRatio >= 7, `selected chip text contrast ${selectedRatio}`);
contrastTable.push({
  id: 'turquoise-on-tint',
  hex: ACCENT_UI,
  role: 'selected-chip',
  surface: tintSurface,
  ratio: Number(selectedRatio.toFixed(2)),
});

const keys = Object.keys(palette);
const pairwise = [];
let minD = Infinity;
for (let i = 0; i < keys.length; i++) {
  for (let j = i + 1; j < keys.length; j++) {
    const d = deltaE2000(palette[keys[i]], palette[keys[j]]);
    pairwise.push({ a: keys[i], b: keys[j], d: Number(d.toFixed(2)) });
    if (d < minD) minD = d;
    assert.ok(d >= 15, `CIEDE2000 ${keys[i]}↔${keys[j]} = ${d.toFixed(2)} < 15`);
  }
}
// --- 15i area tones: token lint, contrast on card and on own 14% fill, distinctness ---
const toneTable = [];
for (const [id, { hex, tone }] of Object.entries(FOCUS_AREA_COLORS)) {
  assert.match(theme, new RegExp(`--area-${id}-tone:\\s*${tone}`, 'i'), `theme missing --area-${id}-tone: ${tone}`);
  const onCard = contrastRatio(tone, AREA_SURFACE);
  const onFill = contrastRatio(tone, blend(hex, AREA_SURFACE, AREA_FILL_ALPHA));
  assert.ok(onCard >= 4.5, `${id} tone ${tone} on card ${onCard.toFixed(2)} < 4.5`);
  assert.ok(onFill >= 4.5, `${id} tone ${tone} on its 14% fill ${onFill.toFixed(2)} < 4.5`);
  toneTable.push({ id, tone, onCard: +onCard.toFixed(2), onFill: +onFill.toFixed(2), dEgold: +deltaE2000(tone, GOLD).toFixed(1) });
}
const tones = { ...Object.fromEntries(Object.entries(FOCUS_AREA_COLORS).map(([id, v]) => [id, v.tone])), turquoise: ACCENT_UI, gold: GOLD };
const toneKeys = Object.keys(tones);
for (let i = 0; i < toneKeys.length; i++) {
  for (let j = i + 1; j < toneKeys.length; j++) {
    const d = deltaE2000(tones[toneKeys[i]], tones[toneKeys[j]]);
    assert.ok(d >= 15, `tone CIEDE2000 ${toneKeys[i]}↔${toneKeys[j]} = ${d.toFixed(2)} < 15`);
  }
}
// Founder floors for the 15i Nutrition retune.
const nutri = FOCUS_AREA_COLORS.nutrition.tone;
assert.ok(deltaE2000(nutri, GOLD) >= 25, `nutrition ↔ gold ${deltaE2000(nutri, GOLD).toFixed(2)} < 25`);
assert.ok(deltaE2000(nutri, FOCUS_AREA_COLORS.cardio.tone) >= 15, 'nutrition ↔ cardio < 15');
console.log('TONE_TABLE', JSON.stringify(toneTable, null, 2));

console.log('CONTRAST_TABLE', JSON.stringify(contrastTable, null, 2));
console.log('PAIRWISE_MIN', Number(minD.toFixed(2)));
console.log('PAIRWISE', JSON.stringify(pairwise.sort((x, y) => x.d - y.d).slice(0, 12)));

// --- Computed-style UI checks ---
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
  localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep', 'move', 'labs']));
  localStorage.setItem('tendai_talk_intro_ever_v1', '1');
  localStorage.setItem(
    'tendai-profile-state',
    JSON.stringify({ body: { name: 'Alex', age: 34 }, lifestyle: { sleepDuration: '7-8h' } }),
  );
});
await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1400);
await page.evaluate(() => {
  document.querySelectorAll('.system-onboarding-overlay,.welcome-modal-overlay').forEach((e) => e.remove());
  window.switchView?.('feed');
  window.renderAgentReportsSection?.();
});
await page.waitForTimeout(900);

const ui = await page.evaluate(() => {
  const rgb = (el, prop) => getComputedStyle(el)[prop];
  const toHex = (c) => {
    const m = String(c).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (!m) return c;
    const h = (n) => Number(n).toString(16).padStart(2, '0');
    return `#${h(m[1])}${h(m[2])}${h(m[3])}`.toUpperCase();
  };
  const accent = toHex(getComputedStyle(document.documentElement).getPropertyValue('--accent-ui').trim() || '#2FD6C6');
  const gold = toHex(getComputedStyle(document.documentElement).getPropertyValue('--gold').trim() || '#f6c36a');
  const talk = document.querySelector('.uac-compact__talk');
  const tip = document.querySelector('.uac-compact__tip-label');
  const add = document.querySelector('.agent-feed-add-panel');
  const log = document.querySelector('.today-block__btn--primary, [data-open-checkin]');
  const sleepGlyph = document.querySelector('.universal-agent-card[data-focus-area-id="sleep"] .uac-compact__glyph, .universal-agent-card[data-focus-area-id="sleep"] .focus-area-glyph');
  const moveGlyph = document.querySelector('.universal-agent-card[data-focus-area-id="move"] .uac-compact__glyph, .universal-agent-card[data-focus-area-id="move"] .focus-area-glyph');
  const labsGlyph = document.querySelector('.universal-agent-card[data-focus-area-id="labs"] .uac-compact__glyph, .universal-agent-card[data-focus-area-id="labs"] .focus-area-glyph');
  const chevron = document.querySelector('.service-flat-row__chevron');
  const nav = document.querySelector('.nav-item.active');
  return {
    accent,
    gold,
    talkColor: talk ? toHex(rgb(talk, 'color')) : null,
    tipColor: tip ? toHex(rgb(tip, 'color')) : null,
    addBg: add ? toHex(rgb(add, 'backgroundColor')) : null,
    sleep: sleepGlyph ? toHex(rgb(sleepGlyph, 'color')) : null,
    move: moveGlyph ? toHex(rgb(moveGlyph, 'color')) : null,
    labs: labsGlyph ? toHex(rgb(labsGlyph, 'color')) : null,
    chevron: chevron ? toHex(rgb(chevron, 'color')) : null,
    nav: nav ? toHex(rgb(nav, 'color')) : null,
    logExists: !!log,
  };
});

assert.equal(ui.accent, '#2FD6C6');
assert.ok(ui.talkColor === '#F6C36A', `Talk pill color ${ui.talkColor} (15g-1: gold)`);
if (ui.tipColor) {
  assert.notEqual(ui.tipColor, '#2FD6C6', 'TIP must not be turquoise (15i: area tone)');
}
if (ui.move) assert.equal(ui.move, '#6BCF5A', `move glyph ${ui.move}`);
if (ui.labs) assert.equal(ui.labs, '#C9D1D9', `labs glyph ${ui.labs}`);
if (ui.nav) assert.equal(ui.nav, '#F6C36A', `active nav ${ui.nav} (15g-1: gold)`);

// Profile bar stays gold
await page.evaluate(() => {
  window.switchView?.('profile');
  window.updateProfileCompletenessDisplay?.();
});
await page.waitForTimeout(400);
const profileBar = await page.evaluate(() => {
  const seg = document.querySelector('.data-integrity-segment.filled');
  if (!seg) return null;
  const m = getComputedStyle(seg).backgroundColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!m) return getComputedStyle(seg).backgroundColor;
  const h = (n) => Number(n).toString(16).padStart(2, '0');
  return `#${h(m[1])}${h(m[2])}${h(m[3])}`.toUpperCase();
});
if (profileBar) {
  assert.ok(
    profileBar === '#F6C36A' || profileBar === '#D4AF37',
    `profile bar must stay gold, got ${profileBar}`,
  );
}

// Services chevron neutral
await page.evaluate(() => window.switchView?.('services'));
await page.waitForTimeout(300);
const chev = await page.evaluate(() => {
  const el = document.querySelector('.service-flat-row__chevron');
  if (!el) return null;
  const m = getComputedStyle(el).color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  const h = (n) => Number(n).toString(16).padStart(2, '0');
  return m ? `#${h(m[1])}${h(m[2])}${h(m[3])}`.toUpperCase() : null;
});
if (chev) assert.notEqual(chev, '#2FD6C6', 'Services chevron must stay muted');

await browser.close();
console.log('OK verify-task14e');
