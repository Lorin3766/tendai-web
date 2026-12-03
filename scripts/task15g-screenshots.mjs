/** Task 15g screenshots at 390 and 1280 -> mobile-app/_audit/accent-review/task15g-*.png */
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import {
  SETUP_EMPTY,
  SETUP_TIP,
  openSetup,
  showFeed,
  showTalk,
  showView,
  tapFeedChip,
  tapTalkChip,
} from './lib/states15g.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'mobile-app', '_audit', 'accent-review');
const browser = await chromium.launch({ headless: true });
const shot = async (target, file, opts = {}) => {
  await target.screenshot({ path: path.join(OUT, file), ...opts });
  console.log('saved', file);
};

for (const width of [390, 1280]) {
  const desktop = width > 430;
  const a = await openSetup(browser, SETUP_EMPTY, { width, deviceScaleFactor: 2 });
  const p = a.page;
  await showFeed(p);
  await p.mouse.move(0, 0);
  await shot(p, `task15g-feed-empty-${width}.png`);
  if (desktop) {
    await shot(p.locator('.center-tabs').first(), `task15g-top-switch-feed-active-${width}.png`);
  } else {
    await shot(p.locator('#bottomNav'), `task15g-bottom-nav-feed-active-${width}.png`);
  }
  await tapFeedChip(p);
  await p.mouse.move(0, 0);
  await shot(p, `task15g-feed-after-tap-${width}.png`);
  await showTalk(p);
  if (desktop) await shot(p.locator('.center-tabs').first(), `task15g-top-switch-talk-active-${width}.png`);
  else await shot(p.locator('#bottomNav'), `task15g-bottom-nav-talk-active-${width}.png`);
  await tapTalkChip(p);
  await p.mouse.move(0, 0);
  await shot(p, `task15g-talk-with-link-${width}.png`);
  await showView(p, 'profile');
  if (!desktop) {
    const toggle = p.locator('[aria-controls="mobileProfileMenu"]');
    if ((await toggle.count()) && (await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    await p.waitForTimeout(1200);
  }
  await p.mouse.move(0, 0);
  await shot(p, `task15g-profile-${width}.png`);
  await a.context.close();

  const b = await openSetup(browser, SETUP_TIP, { width, deviceScaleFactor: 2 });
  await showFeed(b.page);
  await b.page.mouse.move(0, 0);
  await shot(b.page, `task15g-feed-chips-and-tip-${width}.png`);
  await b.context.close();
}
await browser.close();
