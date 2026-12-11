/**
 * Task 15g-3 — layout identical to v11e-21 (tag pre-15g) after the color-only change.
 * Each state is rendered twice on the same server: once with the pre-15g components.css + index.html
 * (served from git via request routing), once with the current files. Card heights, chip/tap-target boxes,
 * gutters, nav, switch and the pinned "+ Add Focus" must match within 0.5 px; no new clipped text.
 * Widths 360/390/412/1280/1440/1920, browser and standalone.
 */
import assert from 'assert';
import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from './lib/pw.mjs';
import { ALL_WIDTHS, findClipped } from './lib/page15f.mjs';
import { PAGE_HELPERS, pool, walkStates } from './lib/states15g.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REF = 'pre-15g';
const fromGit = (file) => execSync(`git show ${REF}:${file}`, { cwd: root, maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
const OLD = {
  css: fromGit('mobile-app/styles/components.css'),
  html: fromGit('mobile-app/index.html'),
};

const SELECTORS = [
  '.universal-agent-card',
  '.uac-chip',
  '.uac-compact__talk',
  '.uac-compact__rather',
  '.uac-compact__payoff-inline',
  '#agentFeedAddBtn',
  '.today-block',
  '.today-block__btn',
  '#bottomNav .nav-item',
  '.center-tab',
  '.talk-clarify-tap',
  '.talk-followup-chip',
  '.talk-rather-not-say',
  '.talk-see-feed',
  '.message',
  '.service-flat-row',
  '.profile-menu button',
  '#nextStepDesktop',
  '#nextStepMobile',
];

async function useOld(page) {
  await page.route(/\/styles\/components\.css(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: OLD.css }));
  await page.route(
    (url) => url.pathname === '/' || url.pathname === '/index.html',
    (r) => (r.request().resourceType() === 'document' ? r.fulfill({ status: 200, contentType: 'text/html', body: OLD.html }) : r.continue()),
  );
}

async function capture(browser, { width, standalone, old }) {
  const out = {};
  await walkStates(browser, {
    width,
    standalone,
    contextOptions: { serviceWorkers: 'block' },
    beforeGoto: old ? useOld : null,
    check: async (page, state) => {
      await page.mouse.move(0, 0);
      await page.waitForTimeout(400);
      const boxes = await page.evaluate(
        ({ helpers, sels }) => {
          if (!window.__c15g) (0, eval)(helpers);
          const { visible } = window.__c15g;
          const r2 = (n) => Math.round(n * 100) / 100;
          const res = {};
          const pill = document.querySelector('.uac-compact__talk');
          res.__pillColor = pill ? getComputedStyle(pill).color : null;
          for (const s of sels) {
            res[s] = [...document.querySelectorAll(s)].filter(visible).map((el) => {
              const r = el.getBoundingClientRect();
              return [r2(r.x), r2(r.y), r2(r.width), r2(r.height)];
            });
          }
          return res;
        },
        { helpers: PAGE_HELPERS, sels: SELECTORS },
      );
      const clipped = (await findClipped(page, 'body')).map((c) => `${c.tag}.${c.cls}|${c.text}`);
      out[state] = { boxes, clipped };
    },
  });
  return out;
}

const browser = await chromium.launch({ headless: true });
const configs = ALL_WIDTHS.flatMap((width) => [false, true].map((standalone) => ({ width, standalone })));
const rows = [];
const failures = [];

await pool(configs, 4, async ({ width, standalone }) => {
  const tag = `${standalone ? 'standalone' : 'browser'} ${width}px`;
  const [before, after] = await Promise.all([
    capture(browser, { width, standalone, old: true }),
    capture(browser, { width, standalone, old: false }),
  ]);
  // The reference run must really be v11e-21 (turquoise Talk pill) and the current run gold.
  assert.equal(before['feed-empty'].boxes.__pillColor, 'rgb(47, 214, 198)', `${tag}: ${REF} CSS not applied`);
  assert.equal(after['feed-empty'].boxes.__pillColor, 'rgb(246, 195, 106)', `${tag}: current CSS not applied`);
  let compared = 0;
  let maxDelta = 0;
  for (const state of Object.keys(after)) {
    const a = after[state];
    const b = before[state];
    for (const sel of SELECTORS) {
      const na = a.boxes[sel];
      const nb = b.boxes[sel];
      if (na.length !== nb.length) {
        failures.push(`${tag} ${state} ${sel}: ${nb.length} → ${na.length} elements`);
        continue;
      }
      na.forEach((box, i) => {
        const d = Math.max(...box.map((v, k) => Math.abs(v - nb[i][k])));
        compared++;
        maxDelta = Math.max(maxDelta, d);
        if (d > 0.5) failures.push(`${tag} ${state} ${sel}[${i}]: ${JSON.stringify(nb[i])} → ${JSON.stringify(box)}`);
      });
    }
    const newClip = a.clipped.filter((c) => !b.clipped.includes(c));
    if (newClip.length) failures.push(`${tag} ${state}: newly clipped ${newClip.join('; ')}`);
  }
  rows.push({ where: tag, boxesCompared: compared, maxDeltaPx: maxDelta });
});

await browser.close();
rows.sort((x, y) => x.where.localeCompare(y.where));
console.table(rows);
assert.deepEqual(failures, [], `layout differs from ${REF}:\n  ${failures.join('\n  ')}`);
console.log(`OK verify-task15g-4 (layout identical to ${REF})`);
