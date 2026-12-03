/**
 * Shared states for Task 15g color-budget verifies and screenshots.
 * Feed (empty, after a tap, chips + TIP), Talk (pending question, after a tap with "See it in Feed"),
 * Profile and Services, at the 15f widths in browser or standalone mode.
 */
import { openPage } from './page15f.mjs';

export const TURQ = [47, 214, 198];
export const GOLD = [246, 195, 106];

/** Empty profile: Sleep + Move show chip rows, Longevity shows "Answer in Talk" (no chips). */
export const SETUP_EMPTY = { profile: { body: { name: 'Alex' } }, focusAreas: ['sleep', 'move', 'longevity'] };
/** Sleep answered: Sleep shows a TIP line, Move keeps its chip row. */
export const SETUP_TIP = {
  profile: { body: { name: 'Alex' }, lifestyle: { sleepDuration: '7-8h', sleepQuality: 4 } },
  focusAreas: ['sleep', 'move'],
};

export async function openSetup(browser, setup, { width, standalone = false, deviceScaleFactor = 1, ...rest } = {}) {
  return openPage(browser, {
    width,
    standalone,
    deviceScaleFactor,
    profile: setup.profile,
    focusAreas: setup.focusAreas,
    extraStorage: { tendai_talk_intro_ever_v1: '1' },
    ...rest,
  });
}

async function settle(page, ms = 1300) {
  // premium-motion.css gives buttons a 0.5s `transition: all`; read colors after it settles.
  await page.waitForTimeout(ms);
}

export async function showFeed(page) {
  await page.evaluate(async () => {
    try {
      (await import('/js/features/settings/system-onboarding.js')).ensureOnboardingFocusAreasInFeed?.();
    } catch (_) {}
    window.switchView?.('feed');
    window.renderAgentReportsSection?.();
    window.renderTodayBlock?.();
  });
  await settle(page);
}

export async function tapFeedChip(page) {
  await page.locator('.universal-agent-card[data-focus-area-id="sleep"] [data-uac-chip]').first().click();
  await settle(page);
}

export async function showTalk(page) {
  await page.evaluate(() => window.switchView?.('talk'));
  await settle(page, 1800);
}

/** Answer the pending Talk question with a real chip tap; the payoff adds "See it in Feed". */
export async function tapTalkChip(page) {
  const tap = page.locator('.talk-view .talk-clarify-tap').last();
  if (await tap.count()) {
    await tap.click();
    await settle(page, 1800);
  }
  await page.evaluate(() => {
    const area = document.querySelector('.talk-view .conversation-area, .talk-view');
    if (area) area.scrollTop = area.scrollHeight;
    const link = document.querySelector('.talk-see-feed');
    link?.scrollIntoView({ block: 'center' });
  });
  await settle(page, 400);
}

export async function showView(page, view) {
  await page.evaluate((v) => window.switchView?.(v), view);
  await settle(page);
}

/** Every state a 15g check walks through, in order, on one context per setup. */
export const STATES = [
  { name: 'feed-empty', setup: 'empty', run: showFeed },
  { name: 'feed-after-tap', setup: 'empty', run: tapFeedChip },
  { name: 'talk', setup: 'empty', run: showTalk },
  { name: 'talk-link', setup: 'empty', run: tapTalkChip },
  { name: 'profile', setup: 'empty', run: (p) => showView(p, 'profile') },
  { name: 'services', setup: 'empty', run: (p) => showView(p, 'services') },
  { name: 'feed-tip', setup: 'tip', run: showFeed },
];

/** Run `check(page, stateName)` for every state at one width/mode. */
export async function walkStates(browser, { width, standalone = false, check, states = STATES, ...rest }) {
  for (const key of ['empty', 'tip']) {
    const list = states.filter((s) => s.setup === key);
    if (!list.length) continue;
    const { context, page } = await openSetup(browser, key === 'tip' ? SETUP_TIP : SETUP_EMPTY, {
      width,
      standalone,
      ...rest,
    });
    for (const s of list) {
      await s.run(page);
      await check(page, s.name);
    }
    await context.close();
  }
}

/** Run async jobs with a small concurrency limit (keeps each verify under the 180s test:all cap). */
export async function pool(items, limit, fn) {
  const out = [];
  let i = 0;
  const workers = Array.from({ length: limit }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

/** In-page color helpers, injected as a string so every verify reads colors the same way. */
export const PAGE_HELPERS = `
  window.__c15g = (() => {
    const parse = (c) => {
      const s = String(c || '').match(/color\\(srgb\\s+([^)]+)\\)/);
      if (s) {
        const p = s[1].split(/[\\s/]+/).filter(Boolean).map(Number);
        return { r: Math.round(p[0] * 255), g: Math.round(p[1] * 255), b: Math.round(p[2] * 255), a: p[3] == null ? 1 : p[3] };
      }
      const m = String(c || '').match(/rgba?\\(([^)]+)\\)/);
      if (!m) return null;
      const p = m[1].split(/[,\\s/]+/).filter(Boolean).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p[3] == null ? 1 : p[3] };
    };
    const is = (c, rgb) => {
      const p = parse(c);
      return !!p && p.a > 0 && p.r === rgb[0] && p.g === rgb[1] && p.b === rgb[2];
    };
    const visible = (el) => {
      if (!el || !el.isConnected) return false;
      if (el.closest('[hidden]')) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      let n = el.parentElement;
      while (n) {
        const s = getComputedStyle(n);
        if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
        n = n.parentElement;
      }
      return true;
    };
    const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const label = (el) => {
      const cls = typeof el.className === 'string' ? el.className : el.getAttribute('class') || '';
      return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls.trim().split(/\\s+/).slice(0, 3).join('.') : '');
    };
    /** Color uses of one element: [{prop, value}] for text, borders, fill, svg, outline, ::before/::after. */
    const uses = (el) => {
      const out = [];
      const cs = getComputedStyle(el);
      if (ownText(el)) out.push({ prop: 'color', value: cs.color });
      if (el instanceof SVGElement) {
        if (cs.stroke && cs.stroke !== 'none') out.push({ prop: 'stroke', value: cs.stroke });
        if (cs.fill && cs.fill !== 'none') out.push({ prop: 'fill', value: cs.fill });
      }
      for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        if (parseFloat(cs['border' + side + 'Width']) > 0 && cs['border' + side + 'Style'] !== 'none') {
          out.push({ prop: 'border', value: cs['border' + side + 'Color'] });
        }
      }
      out.push({ prop: 'bg', value: cs.backgroundColor });
      if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) out.push({ prop: 'outline', value: cs.outlineColor });
      if (cs.textDecorationLine && cs.textDecorationLine !== 'none' && ownText(el)) {
        out.push({ prop: 'decoration', value: cs.textDecorationColor });
      }
      for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(el, pseudo);
        if (!ps.content || ps.content === 'none' || ps.content === 'normal' || ps.display === 'none') continue;
        if (ps.content !== '""' && ps.content !== "''") out.push({ prop: pseudo + '.color', value: ps.color });
        out.push({ prop: pseudo + '.bg', value: ps.backgroundColor });
        if (parseFloat(ps.borderTopWidth) > 0 && ps.borderTopStyle !== 'none') out.push({ prop: pseudo + '.border', value: ps.borderTopColor });
      }
      return out;
    };
    return { parse, is, visible, ownText, label, uses };
  })();
`;
