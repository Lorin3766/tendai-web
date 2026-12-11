/**
 * Task 15g-1 / 15g-3 — gold is the identity: navigation and actions use the gold tokens.
 * Bottom tab bar, Feed/Talk switch, Talk pill, Answer in Talk, Next step link, Talk inline links → gold.
 * Chevrons stay neutral muted; "Rather not say" is --fg-muted; TIP is the card's area tone (15i); glyphs keep
 * their area color.
 * No filled gold button besides Log/Done, + Add Focus and the calendar Today button.
 * Widths 360/390/412/1280/1440/1920, browser and standalone.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { ALL_WIDTHS } from './lib/page15f.mjs';
import { GOLD, PAGE_HELPERS, TURQ, pool, walkStates } from './lib/states15g.mjs';

const FG_MUTED = [201, 194, 184];
const AREA = { sleep: [107, 124, 255], move: [107, 207, 90], stress: [61, 169, 252] };
const TONE = { sleep: [120, 136, 255], move: [107, 207, 90], stress: [61, 169, 252] };
const FILLED_GOLD_OK = ['.today-block__btn--primary', '#agentFeedAddBtn', '.cal-today-btn'];

const browser = await chromium.launch({ headless: true });
const configs = ALL_WIDTHS.flatMap((width) => [false, true].map((standalone) => ({ width, standalone })));
const seen = {};

await pool(configs, 3, async ({ width, standalone }) => {
  const tag = `${standalone ? 'standalone' : 'browser'} ${width}px`;
  const desktop = width > 430;
  await walkStates(browser, {
    width,
    standalone,
    check: async (page, state) => {
      const r = await page.evaluate(
        ({ helpers, okFilled, state }) => {
          if (!window.__c15g) (0, eval)(helpers);
          const { parse, visible, label } = window.__c15g;
          const rgb = (c) => {
            const p = parse(c);
            return p ? [p.r, p.g, p.b, p.a] : null;
          };
          const all = (sel) => [...document.querySelectorAll(sel)].filter(visible);
          const box = (el) => {
            const cs = getComputedStyle(el);
            return {
              color: rgb(cs.color),
              borders: ['Top', 'Right', 'Bottom', 'Left'].map((s) => rgb(cs['border' + s + 'Color'])),
              borderW: parseFloat(cs.borderTopWidth),
              bg: rgb(cs.backgroundColor),
              underline: /underline/.test(cs.textDecorationLine),
              font: parseFloat(cs.fontSize),
            };
          };
          const filled = [];
          // Buttons and links only: the Profile "knows N things" bar is gold by design (AGENTS.md).
          const CONTROL = 'button, a, [role="button"], [role="tab"], input, select, summary';
          for (const el of document.querySelectorAll('body *')) {
            if (!visible(el) || !el.matches(CONTROL)) continue;
            const p = parse(getComputedStyle(el).backgroundColor);
            if (!p || p.a < 0.6) continue;
            const gold = (p.r === 246 && p.g === 195 && p.b === 106) || (p.r === 212 && p.g === 175 && p.b === 55);
            if (gold && !okFilled.some((s) => el.matches(s))) filled.push(`${label(el)} "${el.textContent.trim().slice(0, 24)}"`);
            if (gold) window.__seenFilled = [...new Set([...(window.__seenFilled || []), label(el)])];
          }
          const activeNav = all('#bottomNav .nav-item.active').map((el) => ({
            item: box(el),
            icon: box(el.querySelector('.nav-item-icon')),
            label: box(el.querySelector('.nav-item-label')),
            svgStroke: rgb(getComputedStyle(el.querySelector('svg')).stroke),
          }));
          const inactiveNav = all('#bottomNav .nav-item:not(.active) .nav-item-label').map((el) => box(el).color);
          const tabs = ['tab-feed', 'tab-talk']
            .map((id) => document.getElementById(id))
            .filter((el) => el && visible(el))
            .map((el) => ({
              selected: el.getAttribute('aria-selected') === 'true',
              ...box(el),
              after: rgb(getComputedStyle(el, '::after').backgroundColor),
              afterOpacity: getComputedStyle(el, '::after').opacity,
            }));
          const nextStep = ['nextStepDesktop', 'nextStepMobile'].map((id) => box(document.getElementById(id)));
          const chevrons = all('[class*="chevron"]').map((el) => ({ l: label(el), c: rgb(getComputedStyle(el).color) }));
          const glyphs = all('.universal-agent-card').map((card) => ({
            id: card.dataset.focusAreaId,
            c: rgb(getComputedStyle(card.querySelector('.uac-compact__glyph, .focus-area-glyph')).color),
          }));
          return {
            state,
            filled,
            activeNav,
            inactiveNav,
            tabs,
            nextStep,
            chevrons,
            glyphs,
            talkPill: all('.uac-compact__talk').map(box),
            answerInTalk: all('.uac-chip--talk').map(box),
            rather: all('.uac-compact__rather, .talk-rather-not-say').map(box),
            tip: all('.uac-compact__tip-label').map((el) => ({
              ...box(el),
              area: el.closest('.universal-agent-card')?.dataset.focusAreaId,
            })),
            libLink: all('.uac-compact__library-link').map(box),
            seeFeed: all('.talk-see-feed').map(box),
            inlineLinks: all('.message-content a, a.talk-inline-link').map(box),
          };
        },
        { helpers: PAGE_HELPERS, okFilled: FILLED_GOLD_OK, state },
      );
      const t = `${tag} ${state}`;
      const isGold = (c) => c && c[0] === GOLD[0] && c[1] === GOLD[1] && c[2] === GOLD[2] && c[3] > 0.99;
      const isTurq = (c) => c && c[0] === TURQ[0] && c[1] === TURQ[1] && c[2] === TURQ[2];
      const isMuted = (c) => c && c[0] === FG_MUTED[0] && c[1] === FG_MUTED[1] && c[2] === FG_MUTED[2];
      const count = (k, n) => {
        seen[k] = (seen[k] || 0) + n;
      };

      assert.deepEqual(r.filled, [], `${t}: filled gold outside Log/Done, + Add Focus, Today:\n  ${r.filled.join('\n  ')}`);

      // 1. Bottom tab bar (mobile): gold icon + label, no filled background.
      if (!desktop) {
        assert.equal(r.activeNav.length, 1, `${t}: one active tab`);
        const n = r.activeNav[0];
        for (const [k, v] of Object.entries({ item: n.item.color, icon: n.icon.color, label: n.label.color, svg: n.svgStroke })) {
          assert.ok(isGold(v), `${t}: active tab ${k} ${v}`);
        }
        assert.equal(n.item.bg[3], 0, `${t}: active tab has no fill`);
        for (const c of r.inactiveNav) assert.ok(!isGold(c) && !isTurq(c), `${t}: inactive tab ${c}`);
        count('bottom-tab', 1);
      }
      // 2. Feed/Talk switch (desktop): gold-soft tint, 1px gold border, gold text; inactive neutral.
      if (desktop && r.tabs.length) {
        for (const tab of r.tabs) {
          if (tab.selected) {
            assert.ok(tab.borders.every(isGold), `${t}: active switch border ${JSON.stringify(tab.borders)}`);
            assert.equal(tab.borderW, 1, `${t}: active switch border width`);
            assert.ok(isGold(tab.color), `${t}: active switch text ${tab.color}`);
            assert.deepEqual(tab.after.slice(0, 3), GOLD, `${t}: active switch tint ${tab.after}`);
            assert.ok(Math.abs(tab.after[3] - 0.16) < 0.005 && tab.afterOpacity === '1', `${t}: --gold-soft tint`);
          } else {
            assert.ok(!isGold(tab.color) && !isTurq(tab.color), `${t}: inactive switch text ${tab.color}`);
            assert.ok(!tab.borders.some(isGold) && !tab.borders.some(isTurq), `${t}: inactive switch border`);
            assert.equal(tab.afterOpacity, '0', `${t}: inactive switch has no tint`);
          }
        }
        count('switch', 1);
      }
      // 3. Talk pill: gold outline + gold text, not filled.
      for (const p of r.talkPill) {
        assert.ok(p.borders.every(isGold) && isGold(p.color), `${t}: Talk pill ${JSON.stringify(p)}`);
        assert.equal(p.bg[3], 0, `${t}: Talk pill must be outlined, not filled`);
      }
      count('talk-pill', r.talkPill.length);
      // 4. Answer in Talk / Open Settings: gold outline + text.
      for (const p of r.answerInTalk) {
        assert.ok(p.borders.every(isGold) && isGold(p.color), `${t}: Answer in Talk ${JSON.stringify(p)}`);
        assert.equal(p.bg[3], 0, `${t}: Answer in Talk not filled`);
      }
      count('answer-in-talk', r.answerInTalk.length);
      // 5. Next step link + inline links in Talk: gold, underlined.
      for (const n of r.nextStep) assert.ok(isGold(n.color) && n.underline, `${t}: Next step ${JSON.stringify(n)}`);
      for (const l of [...r.seeFeed, ...r.inlineLinks, ...r.libLink]) {
        assert.ok(isGold(l.color) && l.underline, `${t}: link ${JSON.stringify(l)}`);
      }
      count('talk-link', r.seeFeed.length + r.inlineLinks.length);
      count('library-link', r.libLink.length);
      // 6. Chevrons neutral muted.
      for (const c of r.chevrons) assert.ok(!isGold(c.c) && !isTurq(c.c), `${t}: chevron ${c.l} ${c.c}`);
      count('chevron', r.chevrons.length);
      // 7. Rather not say: neutral muted. TIP: the card's area tone (15i).
      for (const x of r.rather) assert.ok(isMuted(x.color), `${t}: muted text ${x.color}`);
      for (const x of r.tip) assert.deepEqual(x.color.slice(0, 3), TONE[x.area], `${t}: ${x.area} TIP ${x.color}`);
      count('rather', r.rather.length);
      count('tip', r.tip.length);
      // Area colors stay on the glyphs.
      for (const g of r.glyphs) assert.deepEqual(g.c.slice(0, 3), AREA[g.id], `${t}: ${g.id} glyph ${g.c}`);
      if (state === 'talk-link') assert.ok(r.seeFeed.length >= 1, `${t}: "See it in Feed" link after a Talk answer`);
    },
  });
});

await browser.close();
console.table(seen);
// Stage 1 (Task 4): Feed no longer shows multi-only areas (longevity), so
// `.uac-chip--talk` / Answer in Talk is not required in the fixture. Gold talk
// CTAs are still covered by the Talk pill and Talk links.
for (const k of ['bottom-tab', 'switch', 'talk-pill', 'talk-link', 'chevron', 'rather', 'tip']) {
  assert.ok(seen[k] > 0, `never saw ${k} — fixture no longer covers it`);
}
console.log('OK verify-task15g-1');
