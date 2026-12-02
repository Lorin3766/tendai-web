/** Task 15f screenshots at 390 and 1280 -> mobile-app/_audit/accent-review/task15f-*.png */
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import { openPage } from './lib/page15f.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'mobile-app', '_audit', 'accent-review');
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const now = new Date();
const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
const at = (h, m, s) => new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, s).getTime();

const profile = {
  body: { name: 'Alexandrina Montgomery-Featherstonehaugh', sexAtBirth: 'male' },
  lifestyle: { sleepDuration: 'prefer-not-say', sleepQuality: 'good' },
};
const talkFixture = {
  tendai_followups_v1: {
    answers: [],
    seen: [{ path: 'lifestyle.sleepDuration', value: 'prefer-not-say', on: dayKey(yesterday) }],
    deferrals: [],
  },
  tendai_chat_history: [
    { id: 'fu-1', type: 'ai', text: 'Want to answer the Sleep duration question now?', timestamp: at(14, 58, 1), followUpRef: 'lifestyle.sleepDuration|prefer-not-say' },
    { id: 'd1', type: 'ai', text: 'Do you take any supplements — vitamins, omega-3, magnesium, protein — or none?', timestamp: at(14, 59, 5), profilePromptPath: 'health.supplements' },
    { id: 'd2', type: 'ai', text: 'Do you take any supplements — vitamins, omega-3, magnesium, protein — or none?', timestamp: at(14, 59, 40), profilePromptPath: 'health.supplements' },
  ],
};

const browser = await chromium.launch({ headless: true });
const shot = async (locatorOrPage, file, opts = {}) => {
  await locatorOrPage.screenshot({ path: path.join(OUT, file), ...opts });
  console.log('saved', file);
};

for (const width of [390, 1280]) {
  const desktop = width > 430;
  const { context, page } = await openPage(browser, { width, profile, deviceScaleFactor: 2 });

  if (desktop) {
    await shot(page.locator('#profileHeader'), `task15f-sidebar-header-${width}.png`);
    const av = await page.locator('#profileAvatar').boundingBox();
    await shot(page, `task15f-avatar-${width}.png`, {
      clip: { x: av.x - 12, y: av.y - 12, width: av.width + 24, height: av.height + 24 },
    });
    for (const v of ['feed', 'talk']) {
      await page.evaluate((x) => window.switchView?.(x), v);
      await page.waitForTimeout(1500);
      await shot(page.locator('.center-tabs').first(), `task15f-feed-talk-switch-${v}-active-${width}.png`);
    }
    await shot(page.locator('#profileMenu'), `task15f-sidebar-rows-${width}.png`);
  } else {
    await page.evaluate(() => window.switchView?.('profile'));
    await page.waitForTimeout(700);
    const toggle = page.locator('[aria-controls="mobileProfileMenu"]');
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    await page.waitForTimeout(1200);
    const first = await page.locator('#mobileProfileMenu button[data-section="body"]').boundingBox();
    const last = await page.locator('#mobileProfileMenu button[data-section="settings"]').boundingBox();
    await shot(page, `task15f-sidebar-rows-${width}.png`, {
      clip: { x: 0, y: Math.max(0, first.y - 12), width, height: last.y + last.height - first.y + 24 },
    });
    await shot(page.locator('#mobileProfileHeader'), `task15f-sidebar-header-${width}.png`);
    const av = await page.locator('#mobileProfileAvatar').boundingBox();
    await shot(page, `task15f-avatar-${width}.png`, {
      clip: { x: Math.max(0, av.x - 12), y: Math.max(0, av.y - 12), width: av.width + 24, height: av.height + 24 },
    });
    await page.evaluate(() => window.switchView?.('talk'));
    await page.waitForTimeout(500);
    await shot(page.locator('#bottomNav'), `task15f-bottom-tab-bar-talk-active-${width}.png`);
    await page.evaluate(() => window.switchView?.('feed'));
    await page.waitForTimeout(500);
    await shot(page.locator('#bottomNav'), `task15f-bottom-tab-bar-feed-active-${width}.png`);
  }
  await context.close();

  // Talk with a pending question and a follow-up (capitalized + duplicates in storage)
  const t = await openPage(browser, {
    width,
    profile,
    focusAreas: ['longevity', 'sleep'],
    extraStorage: talkFixture,
    deviceScaleFactor: 2,
  });
  await t.page.evaluate(() => window.switchView?.('talk'));
  await t.page.waitForTimeout(1500);
  await shot(t.page, `task15f-talk-pending-and-follow-up-${width}.png`);
  await t.context.close();
}
await browser.close();
