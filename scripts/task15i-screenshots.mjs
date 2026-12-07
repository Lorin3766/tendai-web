/** Task 15i screenshots at 390 -> mobile-app/_audit/accent-review/task15i-*.png (Feed, Talk, Profile, Add Focus wizard). */
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import { openSetup, showFeed, showTalk, showView } from './lib/states15g.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'mobile-app', '_audit', 'accent-review');
const browser = await chromium.launch({ headless: true });
const shot = async (target, file, opts = {}) => {
  await target.screenshot({ path: path.join(OUT, file), ...opts });
  console.log('saved', file);
};
const width = 390;

// Feed: Sleep answered (value + TIP), Move after a real tap (Saved check), Nutrition with its chip row.
const SETUP_FEED = {
  profile: { body: { name: 'Alex' }, lifestyle: { sleepDuration: '7-8h', sleepQuality: 4 } },
  focusAreas: ['sleep', 'move', 'nutrition'],
};
{
  const { context, page } = await openSetup(browser, SETUP_FEED, { width, deviceScaleFactor: 2 });
  await showFeed(page);
  await page.locator('.universal-agent-card[data-focus-area-id="move"] [data-uac-chip]').first().click();
  await page.waitForTimeout(1300);
  await page.mouse.move(0, 0);
  await shot(page, 'task15i-feed-390.png');
  await context.close();
}

// Talk: pending question with answer taps; Profile.
{
  const { context, page } = await openSetup(
    browser,
    { profile: { body: { name: 'Alex' } }, focusAreas: ['sleep', 'move', 'nutrition'] },
    { width, deviceScaleFactor: 2 },
  );
  await showFeed(page);
  await showTalk(page);
  await page.mouse.move(0, 0);
  await shot(page, 'task15i-talk-390.png');
  await showView(page, 'profile');
  const toggle = page.locator('[aria-controls="mobileProfileMenu"]');
  if ((await toggle.count()) && (await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await page.waitForTimeout(1200);
  await page.mouse.move(0, 0);
  await shot(page, 'task15i-profile-390.png');
  await context.close();
}

// Add Focus wizard: Nutrition selected.
{
  const { context, page } = await openSetup(browser, { profile: { body: { name: 'Alex' } }, focusAreas: ['sleep'] }, { width, deviceScaleFactor: 2 });
  await showFeed(page);
  await page.locator('#agentFeedAddBtn, .agent-feed-add-panel').first().click({ timeout: 10000 });
  await page.waitForSelector('.deploy-cyan .deploy-tile[data-focus-area-id]', { timeout: 15000 });
  await page.locator('.deploy-cyan .deploy-tile[data-focus-area-id="nutrition"]').click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(600);
  await shot(page, 'task15i-add-focus-wizard-390.png');
  await context.close();
}
await browser.close();
