/**
 * Task 15f-2 — avatar tile is dark (card surface), 1px muted border, muted glyph, no gold.
 * Sidebar header (desktop) and profile screen header (mobile), with and without a name.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { ALL_WIDTHS, openPage } from './lib/page15f.mjs';

function parse(c) {
  const m = String(c).match(/rgba?\(([^)]+)\)/);
  assert.ok(m, `color ${c}`);
  const p = m[1].split(',').map((s) => parseFloat(s));
  return { r: p[0], g: p[1], b: p[2], a: p[3] == null ? 1 : p[3] };
}
function lum({ r, g, b }) {
  const f = (v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const browser = await chromium.launch({ headless: true });
const rows = [];
for (const width of ALL_WIDTHS) {
  const desktop = width > 430;
  for (const named of [false, true]) {
    const { context, page } = await openPage(browser, {
      width,
      standalone: width === 390 || width === 1280,
      profile: { body: named ? { name: 'Maria' } : {} },
    });
    if (!desktop) {
      await page.evaluate(() => window.switchView?.('profile'));
      await page.waitForTimeout(400);
    }
    const id = desktop ? 'profileAvatar' : 'mobileProfileAvatar';
    const info = await page.evaluate((avatarId) => {
      const el = document.getElementById(avatarId);
      const cs = getComputedStyle(el);
      const glyph = el.querySelector('.profile-avatar__silhouette');
      const surface = getComputedStyle(document.documentElement).getPropertyValue('--bg-elevated').trim();
      return {
        bg: cs.backgroundColor,
        bgImage: cs.backgroundImage,
        borderW: cs.borderTopWidth,
        borderStyle: cs.borderTopStyle,
        borderColor: cs.borderTopColor,
        shadow: cs.boxShadow,
        color: cs.color,
        glyphColor: glyph ? getComputedStyle(glyph).color : null,
        text: (el.textContent || '').trim(),
        w: el.getBoundingClientRect().width,
        h: el.getBoundingClientRect().height,
        surface,
      };
    }, id);
    const tag = `${width}px ${named ? 'named' : 'neutral'}`;
    const bg = parse(info.bg);
    assert.deepEqual([bg.r, bg.g, bg.b], [28, 26, 23], `${tag}: tile must be card surface #1c1a17, got ${info.bg}`);
    assert.equal(bg.a, 1, `${tag}: tile opaque`);
    assert.equal(info.bgImage, 'none', `${tag}: no gradient`);
    assert.equal(info.shadow, 'none', `${tag}: no glow/shadow`);
    assert.equal(info.borderW, '1px', `${tag}: border 1px`);
    assert.equal(info.borderStyle, 'solid');
    const bc = parse(info.borderColor);
    assert.ok(bc.a > 0 && bc.a <= 0.3, `${tag}: muted border alpha ${bc.a}`);
    const glyphCol = parse(info.glyphColor || info.color);
    assert.deepEqual([glyphCol.r, glyphCol.g, glyphCol.b], [201, 194, 184], `${tag}: glyph muted text color`);
    const cr = ratio(glyphCol, bg);
    assert.ok(cr >= 3, `${tag}: glyph contrast ${cr.toFixed(2)} < 3`);
    // Never brighter than the gold buttons: tile luminance stays at card level.
    assert.ok(lum(bg) < 0.02, `${tag}: tile too bright`);
    if (named) assert.equal(info.text, 'M', `${tag}: initial`);
    else assert.equal(info.glyphColor != null, true, `${tag}: silhouette glyph present`);
    rows.push({ tag, bg: info.bg, glyph: info.glyphColor || info.color, contrast: +cr.toFixed(2), size: `${info.w}x${info.h}` });
    await context.close();
  }
}
await browser.close();
console.table(rows);
console.log('OK verify-task15f-2');
