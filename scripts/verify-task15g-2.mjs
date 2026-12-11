/**
 * Task 15g-2, updated by Task 15i — turquoise (--accent-ui) is the keyboard focus ring only.
 * No element's color, border, fill, svg paint or pseudo-element may resolve to --accent-ui, except the
 * outline of the focused element. Answer chips (Feed card chip row, Talk profile-question taps) use their
 * own area tone: 1.5px tone border, normal text; selected chip: tone text.
 * Widths 360/390/412/1280/1440/1920, browser and standalone.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { ALL_WIDTHS } from './lib/page15f.mjs';
import { PAGE_HELPERS, TURQ, pool, walkStates } from './lib/states15g.mjs';

const browser = await chromium.launch({ headless: true });
// Phones run at DPR 3 (real devices; the 1.5px chip border renders), desktops at DPR 1.
const configs = ALL_WIDTHS.flatMap((width) =>
  [false, true].map((standalone) => ({ width, standalone, deviceScaleFactor: width <= 430 ? 3 : 1 })),
);
const summary = [];

await pool(configs, 3, async ({ width, standalone, deviceScaleFactor }) => {
  const tag = `${standalone ? 'standalone' : 'browser'} ${width}px`;
  await walkStates(browser, {
    width,
    standalone,
    deviceScaleFactor,
    check: async (page, state) => {
      const res = await page.evaluate(
        ({ helpers, turq }) => {
          if (!window.__c15g) (0, eval)(helpers);
          const { is, parse, visible, uses, label } = window.__c15g;
          const bad = [];
          for (const el of document.querySelectorAll('body *')) {
            if (!visible(el)) continue;
            for (const u of uses(el)) {
              if (!is(u.value, turq)) continue;
              if (u.prop === 'outline' && el.matches(':focus-visible')) continue;
              bad.push(`${label(el)} ${u.prop}=${u.value} "${(el.textContent || '').trim().slice(0, 30)}"`);
            }
          }
          // Answer chips: border = own area tone, normal (not tone) text; selected = tone text.
          const chipText = [];
          let chips = 0;
          // The engine may floor 1.5px borders (Chromium renders 1px); compare to a 1.5px reference box.
          const ref = document.createElement('div');
          ref.style.cssText = 'position:absolute;border:1.5px solid transparent;';
          document.body.appendChild(ref);
          const want = parseFloat(getComputedStyle(ref).borderTopWidth);
          ref.remove();
          const same = (a, b) => a && b && a.r === b.r && a.g === b.g && a.b === b.b;
          for (const c of document.querySelectorAll('.uac-chip:not(.uac-chip--talk), .talk-clarify-taps .talk-clarify-tap')) {
            if (!visible(c)) continue;
            chips++;
            const cs = getComputedStyle(c);
            const toneVar = cs.getPropertyValue('--area-tone').trim();
            if (!toneVar) {
              chipText.push(`${label(c)} has no area tone`);
              continue;
            }
            const probe = document.createElement('span');
            probe.style.color = toneVar;
            document.body.appendChild(probe);
            const tone = parse(getComputedStyle(probe).color);
            probe.remove();
            const selected = c.classList.contains('is-selected') || c.getAttribute('aria-pressed') === 'true';
            const border = parse(cs.borderTopColor);
            // Hover: color-mix(tone 85%, #fff 15%).
            const mix = { r: tone.r * 0.85 + 38.25, g: tone.g * 0.85 + 38.25, b: tone.b * 0.85 + 38.25 };
            const hoverMix =
              c.matches(':hover') && border && ['r', 'g', 'b'].every((k) => Math.abs(border[k] - mix[k]) <= 1.5);
            if (!(same(border, tone) || hoverMix) || Math.abs(parseFloat(cs.borderTopWidth) - want) > 0.01) {
              chipText.push(`${label(c)} border ${cs.borderTopWidth} ${cs.borderTopColor} (tone ${toneVar})`);
            }
            if (!selected && same(parse(cs.color), tone)) chipText.push(`${label(c)} unselected text is the tone`);
            if (selected && !same(parse(cs.color), tone)) chipText.push(`${label(c)} selected text ${cs.color}`);
          }
          return { bad, chipText, chips };
        },
        { helpers: PAGE_HELPERS, turq: TURQ },
      );
      const t = `${tag} ${state}`;
      assert.deepEqual(res.bad, [], `${t}: turquoise outside the focus ring:\n  ${res.bad.join('\n  ')}`);
      assert.deepEqual(res.chipText, [], `${t}: answer chip styling:\n  ${res.chipText.join('\n  ')}`);
      summary.push({ where: t, answerChips: res.chips });
    },
  });
});

// Keyboard focus ring: Tab onto a chip — the ring is turquoise.
for (const width of [390, 1280]) {
  const { openSetup, SETUP_EMPTY, showFeed } = await import('./lib/states15g.mjs');
  const { context, page } = await openSetup(browser, SETUP_EMPTY, { width });
  await showFeed(page);
  const chip = page.locator('.universal-agent-card [data-uac-chip]').first();
  await chip.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(700);
  const ring = await page.evaluate(() => {
    const el = document.activeElement;
    const cs = getComputedStyle(el);
    return { cls: el.className, visible: el.matches(':focus-visible'), style: cs.outlineStyle, color: cs.outlineColor, w: cs.outlineWidth };
  });
  assert.ok(ring.visible, `${width}: chip focus-visible`);
  assert.equal(ring.style, 'solid', `${width}: focus ring style`);
  assert.equal(ring.color, `rgb(${TURQ.join(', ')})`, `${width}: focus ring color ${ring.color}`);
  await context.close();
}

await browser.close();
summary.sort((a, b) => a.where.localeCompare(b.where));
console.table(summary);
assert.ok(summary.some((s) => s.answerChips > 0), 'no answer chips seen — fixture no longer covers them');
console.log('OK verify-task15g-2');
