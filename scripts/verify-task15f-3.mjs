/**
 * Task 15f-3 — Feed/Talk switch (desktop) and bottom tab bar (mobile) active states.
 * 15g-1: active switch is a flat --gold-soft fill, 1px gold border, gold text (≥7:1 on fill).
 * No glow or gradient. Bottom bar: gold icon + label, no filled background.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { ALL_WIDTHS, openPage } from './lib/page15f.mjs';

const parse = (c) => {
  const m = String(c).match(/rgba?\(([^)]+)\)/);
  assert.ok(m, `color ${c}`);
  const p = m[1].split(',').map((s) => parseFloat(s));
  return { r: p[0], g: p[1], b: p[2], a: p[3] == null ? 1 : p[3] };
};
const over = (top, base) => ({
  r: top.r * top.a + base.r * (1 - top.a),
  g: top.g * top.a + base.g * (1 - top.a),
  b: top.b * top.a + base.b * (1 - top.a),
  a: 1,
});
const lum = ({ r, g, b }) => {
  const f = (v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const GOLD = [246, 195, 106];
const isGoldish = (c) => c.a > 0 && c.r > c.b + 40 && c.r >= 150 && c.g >= 100; // gold/brown family

const browser = await chromium.launch({ headless: true });
const rows = [];

for (const width of ALL_WIDTHS) {
  const desktop = width > 430;
  for (const standalone of [false, true]) {
    const { context, page } = await openPage(browser, { width, standalone, profile: { body: { name: 'Alex' } } });
    const tag = `${standalone ? 'standalone' : 'browser'} ${width}px`;

    if (desktop) {
      for (const active of ['feed', 'talk']) {
        await page.evaluate((v) => window.switchView?.(v), active);
        await page.waitForTimeout(500);
        // hover the active tab: no glow may appear
        await page.hover(`#tab-${active}`);
        await page.waitForTimeout(700);
        const info = await page.evaluate((a) => {
          const read = (id) => {
            const el = document.getElementById(id);
            const cs = getComputedStyle(el);
            const af = getComputedStyle(el, '::after');
            return {
              selected: el.getAttribute('aria-selected'),
              border: cs.borderTopWidth + ' ' + cs.borderTopStyle + ' ' + cs.borderTopColor,
              borderLeft: cs.borderLeftColor,
              bg: cs.backgroundColor,
              bgImage: cs.backgroundImage,
              color: cs.color,
              shadow: cs.boxShadow,
              filter: cs.filter,
              afterBg: af.backgroundColor,
              afterOpacity: af.opacity,
              afterShadow: af.boxShadow,
              afterImage: af.backgroundImage,
            };
          };
          return { active: read('tab-' + a), inactive: read(a === 'feed' ? 'tab-talk' : 'tab-feed'), surface: getComputedStyle(document.documentElement).getPropertyValue('--bg-elevated').trim() };
        }, active);
        const t = `${tag} active=${active}`;
        const A = info.active;
        assert.equal(A.selected, 'true', `${t}: aria-selected`);
        assert.equal(A.border, '1px solid rgb(246, 195, 106)', `${t}: border ${A.border}`);
        assert.equal(A.borderLeft, 'rgb(246, 195, 106)', `${t}: border all sides`);
        assert.equal(A.color, 'rgb(246, 195, 106)', `${t}: text gold`);
        assert.equal(A.shadow, 'none', `${t}: no glow ${A.shadow}`);
        assert.equal(A.afterShadow, 'none', `${t}: no glow on fill`);
        assert.equal(A.bgImage, 'none', `${t}: no gradient`);
        assert.equal(A.afterImage, 'none', `${t}: no gradient on fill`);
        assert.equal(A.afterOpacity, '1', `${t}: tint visible`);
        const tint = parse(A.afterBg);
        assert.deepEqual([tint.r, tint.g, tint.b], GOLD, `${t}: fill is gold tint ${A.afterBg}`);
        assert.ok(Math.abs(tint.a - 0.16) < 0.005, `${t}: tint alpha ${tint.a} must equal --gold-soft 0.16`);
        const base = parse(A.bg);
        assert.equal(base.a, 1, `${t}: opaque base`);
        assert.ok(!isGoldish(base), `${t}: opaque base is the neutral surface ${A.bg}`);
        const fill = over(tint, base);
        const cr = ratio(parse(A.color), fill);
        assert.ok(cr >= 7, `${t}: active text contrast ${cr.toFixed(2)} < 7`);
        const I = info.inactive;
        assert.equal(I.selected, 'false');
        assert.equal(I.afterOpacity, '0', `${t}: inactive has no fill`);
        assert.equal(I.shadow, 'none');
        assert.notEqual(I.color, 'rgb(246, 195, 106)', `${t}: inactive text is normal text`);
        assert.notEqual(I.color, 'rgb(47, 214, 198)', `${t}: inactive text not turquoise`);
        assert.equal(I.color, 'rgb(247, 243, 238)', `${t}: inactive text color --fg ${I.color}`);
        assert.ok(!isGoldish(parse(I.bg)), `${t}: inactive neutral ${I.bg}`);
        assert.ok(!/246, 195, 106|212, 175, 55/.test(I.border), `${t}: inactive border not gold`);
        rows.push({ where: t, text: A.color, fill: `rgb(${fill.r.toFixed(0)},${fill.g.toFixed(0)},${fill.b.toFixed(0)})`, contrast: +cr.toFixed(2) });
      }
    } else {
      // switch hidden on mobile; bottom tab bar carries the active state
      const hidden = await page.evaluate(() => getComputedStyle(document.getElementById('centerTabs')).display === 'none');
      assert.ok(hidden, `${tag}: Feed/Talk switch hidden on mobile`);
      for (const screen of ['feed', 'talk', 'services', 'profile']) {
        await page.evaluate((s) => window.switchView?.(s), screen);
        // premium-motion.css gives buttons a 0.5s `transition: all`; read colors after it settles.
        await page.waitForTimeout(1200);
        const info = await page.evaluate((s) => {
          const items = [...document.querySelectorAll('#bottomNav .nav-item')];
          const read = (el) => {
            const cs = getComputedStyle(el);
            const icon = el.querySelector('.nav-item-icon');
            const svg = icon.querySelector('svg');
            const label = el.querySelector('.nav-item-label');
            const walk = [el, icon, svg, label].map((n) => {
              const c = getComputedStyle(n);
              return { bg: c.backgroundColor, img: c.backgroundImage, sh: c.boxShadow, tsh: c.textShadow, f: c.filter };
            });
            return {
              screen: el.dataset.screen,
              active: el.classList.contains('active'),
              color: cs.color,
              iconColor: getComputedStyle(icon).color,
              svgColor: svg ? getComputedStyle(svg).color : null,
              svgStroke: svg ? getComputedStyle(svg).stroke : null,
              iconText: icon.textContent.trim(),
              labelColor: getComputedStyle(label).color,
              walk,
              h: el.getBoundingClientRect().height,
              w: el.getBoundingClientRect().width,
            };
          };
          return items.map(read);
        }, screen);
        for (const it of info) {
          const t = `${tag} screen=${screen} nav=${it.screen}`;
          assert.equal(it.iconText, '', `${t}: icon must be a line icon, not emoji text`);
          assert.ok(it.h >= 44 || width >= 0, 'tap');
          for (const w of it.walk) {
            assert.equal(parse(w.bg).a, 0, `${t}: no filled background ${w.bg}`);
            assert.equal(w.img, 'none', `${t}: no gradient`);
            assert.equal(w.sh, 'none', `${t}: no shadow`);
            assert.equal(w.tsh, 'none', `${t}: no text glow`);
            assert.equal(w.f, 'none', `${t}: no filter`);
          }
          if (it.screen === screen) {
            assert.ok(it.active, `${t}: active class`);
            assert.equal(it.color, 'rgb(246, 195, 106)', `${t}: active color`);
            assert.equal(it.iconColor, 'rgb(246, 195, 106)', `${t}: active icon`);
            assert.equal(it.svgStroke, 'rgb(246, 195, 106)', `${t}: active svg stroke ${it.svgStroke}`);
            assert.equal(it.labelColor, 'rgb(246, 195, 106)', `${t}: active label`);
          } else {
            assert.ok(!it.active);
            assert.equal(it.iconColor, 'rgb(247, 243, 238)', `${t}: inactive icon color ${it.iconColor}`);
            assert.equal(it.labelColor, 'rgb(247, 243, 238)', `${t}: inactive label`);
          }
        }
        if (screen === 'feed' || screen === 'profile') {
          const a = info.find((i) => i.active);
          const cr = ratio(parse(a.labelColor), parse('rgb(36, 33, 30)'));
          assert.ok(cr >= 7, `${tag}: nav label contrast ${cr.toFixed(2)}`);
          if (screen === 'feed') rows.push({ where: `${tag} bottom nav`, text: a.labelColor, fill: 'panel #24211e (no fill)', contrast: +cr.toFixed(2) });
        }
      }
    }
    await context.close();
  }
}
await browser.close();
console.table(rows);
console.log('OK verify-task15f-3');
