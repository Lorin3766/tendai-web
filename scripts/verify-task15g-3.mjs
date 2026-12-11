/**
 * Task 15g-3 — color budget by pixel share, contrast, and text size.
 * Pixel share on viewport screenshots of Feed (empty, after a tap, with a TIP), Talk (pending, with a link)
 * and Profile at 390 and 1280 px, browser and standalone: turquoise ≤ 3%, gold ≤ 10%.
 * Contrast: gold text on card ≥ 7:1, gold-tint active switch text ≥ 7:1, chip border (area tone, 15i) ≥ 3:1 on
 * card, main text (--fg) ≥ 7:1, every other visible text (area-tone TIP / value / selected chip included) ≥ 4.5:1.
 * Text under 14 px: the v11e-21 sizes listed in KNOWN_UNDER_14 are reported (this task is colors-only, no
 * layout change); any other visible text under 14 px fails.
 */
import assert from 'assert';
import { PNG } from 'pngjs';
import { chromium } from './lib/pw.mjs';
import { GOLD, PAGE_HELPERS, TURQ, walkStates } from './lib/states15g.mjs';

const LIMIT = { turquoise: 3, gold: 10 };
const NEAR = 40; // RGB distance that still counts as the color (anti-aliased edges)
const SHARE_STATES = ['feed-empty', 'feed-after-tap', 'feed-tip', 'talk', 'talk-link', 'profile'];

/** Visible text already under 14 px at v11e-21 (build obrium-shell-v11e-21). Resizing is a layout change. */
const KNOWN_UNDER_14 = [
  '.today-block__greeting',
  '.today-block__text',
  '.today-block__btn',
  '.uac-chip',
  '.uac-compact__rather',
  '.agent-feed-add-panel__label',
  '.nav-item-label',
  '.uac-compact__meta',
  '.uac-compact__payoff-inline',
  '.uac-compact__library',
  '.date-separator-text',
  '.talk-clarify-tap',
  '.message-time',
  '.talk-see-feed',
  '.talk-type-answer-hint',
  '.service-flat-row__soon',
  '.profile-menu-status',
  '#profileHeader div, #mobileProfileHeader div, [data-collapse-body] > div > div',
];

const lum = ([r, g, b]) => {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

function share(buf) {
  const png = PNG.sync.read(buf);
  let t = 0;
  let g = 0;
  const n = png.width * png.height;
  const near = (d, c, i) => (d[i] - c[0]) ** 2 + (d[i + 1] - c[1]) ** 2 + (d[i + 2] - c[2]) ** 2 <= NEAR * NEAR;
  for (let i = 0; i < png.data.length; i += 4) {
    if (near(png.data, TURQ, i)) t++;
    else if (near(png.data, GOLD, i)) g++;
  }
  return { turquoise: (100 * t) / n, gold: (100 * g) / n };
}

const browser = await chromium.launch({ headless: true });
const shares = [];
const contrast = new Map();
const under14 = new Map();
const failures = [];

for (const width of [390, 1280]) {
  for (const standalone of [false, true]) {
    const tag = `${standalone ? 'standalone' : 'browser'} ${width}`;
    await walkStates(browser, {
      width,
      standalone,
      check: async (page, state) => {
        if (SHARE_STATES.includes(state)) {
          await page.mouse.move(0, 0);
          await page.waitForTimeout(600);
          const s = share(await page.screenshot());
          shares.push({ where: `${tag} ${state}`, 'turquoise %': +s.turquoise.toFixed(2), 'gold %': +s.gold.toFixed(2) });
          if (s.turquoise > LIMIT.turquoise) failures.push(`${tag} ${state}: turquoise ${s.turquoise.toFixed(2)}% > 3%`);
          if (s.gold > LIMIT.gold) failures.push(`${tag} ${state}: gold ${s.gold.toFixed(2)}% > 10%`);
        }
        const r = await page.evaluate(
          ({ helpers, known }) => {
            if (!window.__c15g) (0, eval)(helpers);
            const { parse, visible, ownText, label } = window.__c15g;
            const bgOf = (el) => {
              const chain = [];
              for (let n = el; n; n = n.parentElement) chain.push(n);
              let base = [20, 18, 16]; // --bg under everything
              for (const n of chain.reverse()) {
                const p = parse(getComputedStyle(n).backgroundColor);
                if (p && p.a > 0) base = [p.r * p.a + base[0] * (1 - p.a), p.g * p.a + base[1] * (1 - p.a), p.b * p.a + base[2] * (1 - p.a)];
              }
              return base;
            };
            const texts = [];
            for (const el of document.querySelectorAll('body *')) {
              if (!visible(el) || !ownText(el)) continue;
              const rect = el.getBoundingClientRect();
              if (rect.width <= 2 || rect.height <= 2) continue; // sr-only
              if (rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) continue;
              const cs = getComputedStyle(el);
              const fg = parse(cs.color);
              const bg = bgOf(el);
              texts.push({
                l: label(el),
                t: el.textContent.trim().slice(0, 24),
                px: parseFloat(cs.fontSize),
                fg: [fg.r * fg.a + bg[0] * (1 - fg.a), fg.g * fg.a + bg[1] * (1 - fg.a), fg.b * fg.a + bg[2] * (1 - fg.a)],
                bg,
                main: fg.r === 247 && fg.g === 243 && fg.b === 238,
                known: known.some((s) => el.matches(s)),
                disabled: !!el.closest(':disabled'),
              });
            }
            const chips = [...document.querySelectorAll('.uac-chip:not(.uac-chip--talk)')].filter(visible).map((c) => {
              const p = parse(getComputedStyle(c).borderTopColor);
              return { border: [p.r, p.g, p.b], bg: bgOf(c.closest('.universal-agent-card') || c) };
            });
            const sw = [...document.querySelectorAll('.center-tab[aria-selected="true"]')].filter(visible).map((el) => {
              const t = parse(getComputedStyle(el, '::after').backgroundColor);
              const base = parse(getComputedStyle(el).backgroundColor);
              const c = parse(getComputedStyle(el).color);
              return { text: [c.r, c.g, c.b], fill: [t.r * t.a + base.r * (1 - t.a), t.g * t.a + base.g * (1 - t.a), t.b * t.a + base.b * (1 - t.a)] };
            });
            const card = document.querySelector('.universal-agent-card');
            return { texts, chips, sw, card: card && visible(card) ? bgOf(card) : null };
          },
          { helpers: PAGE_HELPERS, known: KNOWN_UNDER_14 },
        );
        const put = (k, v, min) => {
          const prev = contrast.get(k);
          if (!prev || v < prev.ratio) contrast.set(k, { check: k, ratio: +v.toFixed(2), min });
          if (v < min) failures.push(`${tag} ${state}: ${k} ${v.toFixed(2)} < ${min}`);
        };
        if (r.card) put('gold text on card surface', ratio(GOLD, r.card), 7);
        for (const s of r.sw) put('gold text on active switch tint', ratio(s.text, s.fill), 7);
        for (const c of r.chips) put('chip border area tone on card', ratio(c.border, c.bg), 3);
        for (const x of r.texts) {
          if (x.disabled) continue;
          const cr = ratio(x.fg, x.bg);
          if (x.main) put('main text (--fg)', cr, 7);
          else put('other text', cr, 4.5);
          if (cr < (x.main ? 7 : 4.5)) failures.push(`${tag} ${state}: ${x.l} "${x.t}" contrast ${cr.toFixed(2)}`);
          if (x.px < 14) {
            if (x.known) under14.set(x.l, `${x.px}px "${x.t}"`);
            else failures.push(`${tag} ${state}: ${x.l} "${x.t}" is ${x.px}px (< 14px, not a v11e-21 size)`);
          }
        }
      },
      states: (await import('./lib/states15g.mjs')).STATES.filter((s) => s.name !== 'services'),
    });
  }
}
await browser.close();

console.log('PIXEL_SHARE (limits: turquoise ≤ 3%, gold ≤ 10% of the viewport)');
console.table(shares);
console.log('CONTRAST (lowest seen)');
console.table([...contrast.values()]);
console.log('UNDER_14PX — v11e-21 sizes kept (colors-only task, no layout change):');
for (const [k, v] of under14) console.log(`  ${k} ${v}`);
assert.deepEqual(failures, [], `15g-3 failures:\n  ${failures.join('\n  ')}`);
console.log('OK verify-task15g-3');
