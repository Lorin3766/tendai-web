/**
 * Task 15g-2 / 15g-3 — turquoise (--accent-ui) budget, computed styles with an explicit allowlist.
 * The only elements whose color, border, fill, svg paint or pseudo-element resolve to --accent-ui are:
 *   answer chips (Feed card chip row, Talk profile-question taps) and their selected state,
 *   selected Talk follow-up chip, selected area-picker chip and its check,
 *   the "Saved:" check mark, and a keyboard focus ring on the focused element.
 * Per card: at most one turquoise group (its chip row); a card without chips has none.
 * Widths 360/390/412/1280/1440/1920, browser and standalone.
 */
import assert from 'assert';
import { chromium } from 'playwright';
import { ALL_WIDTHS } from './lib/page15f.mjs';
import { PAGE_HELPERS, TURQ, pool, walkStates } from './lib/states15g.mjs';

/** selector → which color uses may be turquoise. `inherit` lets descendants inherit the text color. */
const ALLOW = [
  { sel: '.uac-chip:not(.uac-chip--talk)', props: ['border', 'color', 'bg', '::before.color'] },
  { sel: '.talk-clarify-taps .talk-clarify-tap', props: ['border', 'color', 'bg'] },
  { sel: '.talk-followup-chip.is-selected', props: ['border', 'color', 'bg'] },
  { sel: '.system-onboarding-focus-chip.is-selected', props: ['border', 'color', 'bg'], inherit: true },
  { sel: '.uac-compact__payoff-inline', props: ['::before.color'] },
];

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
        ({ helpers, allow, turq }) => {
          if (!window.__c15g) (0, eval)(helpers);
          const { is, visible, uses, label } = window.__c15g;
          const bad = [];
          const hits = [];
          for (const el of document.querySelectorAll('body *')) {
            if (!visible(el)) continue;
            for (const u of uses(el)) {
              if (!is(u.value, turq)) continue;
              const ok =
                (u.prop === 'outline' && el.matches(':focus-visible')) ||
                allow.some(
                  (a) =>
                    a.props.includes(u.prop) &&
                    (el.matches(a.sel) || (a.inherit && u.prop === 'color' && el.closest(a.sel))),
                );
              if (!ok) bad.push(`${label(el)} ${u.prop}=${u.value} "${(el.textContent || '').trim().slice(0, 30)}"`);
              else if (u.prop !== 'outline') hits.push(el);
            }
          }
          // Unselected answer chips: turquoise border, normal (not turquoise) text.
          const chipText = [];
          // The engine may floor 1.5px borders (Chromium renders 1px); compare to a 1.5px reference box.
          const ref = document.createElement('div');
          ref.style.cssText = 'position:absolute;border:1.5px solid transparent;';
          document.body.appendChild(ref);
          const want = parseFloat(getComputedStyle(ref).borderTopWidth);
          ref.remove();
          for (const c of document.querySelectorAll('.uac-chip:not(.uac-chip--talk), .talk-clarify-taps .talk-clarify-tap')) {
            if (!visible(c)) continue;
            const cs = getComputedStyle(c);
            const selected = c.classList.contains('is-selected') || c.getAttribute('aria-pressed') === 'true';
            const b = window.__c15g.parse(cs.borderTopColor);
            const hoverMix = c.matches(':hover') && b && b.g > 200 && b.b > 190 && b.r < 120;
            if (!(is(cs.borderTopColor, turq) || hoverMix) || Math.abs(parseFloat(cs.borderTopWidth) - want) > 0.01) {
              chipText.push(`${label(c)} border ${cs.borderTopWidth} ${cs.borderTopColor}`);
            }
            if (!selected && is(cs.color, turq)) chipText.push(`${label(c)} unselected text is turquoise`);
            if (selected && !is(cs.color, turq)) chipText.push(`${label(c)} selected text ${cs.color}`);
          }
          // One turquoise group per card (its chip row); the Saved check is the answer receipt, allowed.
          const cards = [];
          for (const card of document.querySelectorAll('.universal-agent-card')) {
            if (!visible(card)) continue;
            const mine = hits.filter((h) => card.contains(h) && !h.matches('.uac-compact__payoff-inline'));
            const groups = new Set(mine.map((h) => h.closest('[data-uac-chips]')));
            const hasChips = !!card.querySelector('[data-uac-chips] [data-uac-chip]');
            cards.push({
              id: card.dataset.focusAreaId,
              hasChips,
              turquoiseEls: mine.length,
              groups: groups.size,
              strayOutsideChipRow: groups.has(null),
            });
          }
          return { bad, chipText, cards, total: hits.length };
        },
        { helpers: PAGE_HELPERS, allow: ALLOW, turq: TURQ },
      );
      const t = `${tag} ${state}`;
      assert.deepEqual(res.bad, [], `${t}: turquoise outside the 15g-2 allowlist:\n  ${res.bad.join('\n  ')}`);
      assert.deepEqual(res.chipText, [], `${t}: answer chip styling:\n  ${res.chipText.join('\n  ')}`);
      for (const c of res.cards) {
        assert.ok(!c.strayOutsideChipRow, `${t}: card ${c.id} has turquoise outside its chip row`);
        assert.ok(c.groups <= 1, `${t}: card ${c.id} has ${c.groups} turquoise groups`);
        if (!c.hasChips) assert.equal(c.turquoiseEls, 0, `${t}: card ${c.id} has no chips but shows turquoise`);
      }
      summary.push({ where: t, turquoiseElements: res.total, cards: res.cards.map((c) => `${c.id}:${c.turquoiseEls}`).join(' ') });
    },
  });
});

// Keyboard focus ring: Tab onto a chip and a nav item — the ring is turquoise.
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
console.log('OK verify-task15g-2');
