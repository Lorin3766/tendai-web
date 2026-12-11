/**
 * Part 3 checkpoint: answer 2–3 Stage 1 Talk questions, confirm save + sidebar + next question.
 * Usage: OBRIUM_URL=http://127.0.0.1:50489 node scripts/verify-talk-part3.mjs
 *
 * Intentional Stage 1 update: catalog walk starts at physicalActivity → stress → anxiety
 * (not sexAtBirth → gender → age).
 */
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { PNG } from 'pngjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '..', 'mobile-app', '_audit', 'accent-review');
const base = baseUrl;
const VW = 390;
const VH = 844;
fs.mkdirSync(outDir, { recursive: true });

function assertWidth(file) {
  const png = PNG.sync.read(fs.readFileSync(file));
  console.log(`DIM ${path.basename(file)} => ${png.width}x${png.height}`);
  if (png.width !== VW) throw new Error(`Expected width ${VW}, got ${png.width}`);
}

async function waitBotIdle(page) {
  await page.waitForFunction(() => {
    const typing = document.querySelector('.talk-view .typing-indicator');
    const bots = [...document.querySelectorAll('.talk-view .message.bot:not(.typing-indicator)')];
    const last = bots[bots.length - 1];
    return !typing && last && !last.classList.contains('message-typing') && (last.querySelector('.message-text')?.textContent || '').trim().length > 0;
  }, { timeout: 45000 });
}

async function sendTalk(page, text) {
  const before = await page.locator('.talk-view .message.bot:not(.typing-indicator)').count();
  await page.fill('#chatInput', text);
  await page.waitForTimeout(150);
  await page.click('#sendBtn');
  await page.waitForFunction((prev) => {
    const typing = document.querySelector('.talk-view .typing-indicator');
    const bots = [...document.querySelectorAll('.talk-view .message.bot:not(.typing-indicator)')];
    const last = bots[bots.length - 1];
    const ready = last && !last.classList.contains('message-typing') && (last.querySelector('.message-text')?.textContent || '').trim().length > 0;
    return !typing && bots.length > prev && ready;
  }, before, { timeout: 45000 });
  await page.waitForTimeout(250);
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: VW, height: VH },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();

await page.addInitScript(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('tendai_system_onboarding_v1', '1');
  localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
  localStorage.setItem('tendai_welcome_accepted', '1');
});

await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2200);
await page.evaluate(() => {
  document
    .querySelectorAll('.profile-modal-overlay, .system-onboarding-overlay, .welcome-modal-overlay')
    .forEach((el) => el.remove());
  localStorage.removeItem('tendai_chat_history');
});

await page.evaluate(() => {
  if (typeof window.switchView === 'function') window.switchView('talk');
});
await waitBotIdle(page);
await page.waitForTimeout(400);

const shot = async (name) => {
  const file = path.join(outDir, name);
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: VW, height: VH } });
  assertWidth(file);
  return file;
};

const snapshot = async (label) => {
  const data = await page.evaluate(() => {
    const last = [...document.querySelectorAll('.talk-view .message.bot:not(.typing-indicator)')].pop();
    const bodyStatus = document.querySelector('#mobileProfileMenu [data-profile-status="body"]')
      || document.querySelector('[data-profile-status="body"]');
    const mindStatus = document.querySelector('#mobileProfileMenu [data-profile-status="mind"]')
      || document.querySelector('[data-profile-status="mind"]');
    return {
      path: last?.getAttribute('data-profile-prompt-path') || null,
      text: (last?.querySelector('.message-text')?.textContent || '').trim(),
      tendai: /TendAI/i.test(last?.innerText || ''),
      profile: JSON.parse(localStorage.getItem('tendai-profile-state') || '{}'),
      bodyStatus: bodyStatus?.textContent || '',
      mindStatus: mindStatus?.textContent || '',
      integrity: (document.getElementById('profileCompletenessMobile')?.textContent || '').trim(),
    };
  });
  console.log(`SNAP ${label}:`, JSON.stringify({
    path: data.path,
    text: data.text.slice(0, 140),
    tendai: data.tendai,
    activity: data.profile?.body?.physicalActivity,
    stress: data.profile?.mind?.stressLevel,
    anxiety: data.profile?.mind?.anxietyFrequency,
    bodyStatus: data.bodyStatus,
    mindStatus: data.mindStatus,
    integrity: data.integrity,
  }));
  return data;
};

await snapshot('open');
await shot('talk-part3-open-390.png');

await sendTalk(page, 'moderate');
const after1 = await snapshot('after-activity');
await shot('talk-part3-after-activity-390.png');

await sendTalk(page, '2');
const after2 = await snapshot('after-stress');
await shot('talk-part3-after-stress-390.png');

await sendTalk(page, 'rarely');
const after3 = await snapshot('after-anxiety');
await shot('talk-part3-after-anxiety-390.png');

await page.evaluate(() => {
  if (typeof window.switchView === 'function') window.switchView('profile');
});
await page.waitForTimeout(600);
const profileHit = page.locator('#mobileProfileCard .profile-card-expand-hit');
if (await profileHit.count()) {
  await profileHit.first().click();
  await page.waitForTimeout(400);
}
await shot('talk-part3-profile-sidebar-390.png');

const sidebar = await page.evaluate(() => ({
  body: document.querySelector('#mobileProfileMenu [data-profile-status="body"]')?.textContent || '',
  mind: document.querySelector('#mobileProfileMenu [data-profile-status="mind"]')?.textContent || '',
  integrity: (document.getElementById('profileCompletenessMobile')?.textContent || '').trim(),
}));
console.log('SIDEBAR', sidebar);

await page.evaluate(() => {
  if (typeof window.openProfileModal === 'function') window.openProfileModal('body');
});
await page.waitForTimeout(700);
const modal = await page.evaluate(() => {
  const activity = document.querySelector('input[name="bodyPhysicalActivity"]:checked')?.value || null;
  return { activity, title: document.getElementById('profileModalTitle')?.textContent || '' };
});
console.log('MODAL', modal);
await shot('talk-part3-body-modal-390.png');

await browser.close();

const ok =
  after1.profile?.body?.physicalActivity === 'moderate' &&
  after2.profile?.mind?.stressLevel === 2 &&
  after3.profile?.mind?.anxietyFrequency === 'rarely' &&
  after1.path === 'mind.stressLevel' &&
  after2.path === 'mind.anxietyFrequency' &&
  !after3.path && /keep going/i.test(after3.text) &&
  !after1.tendai && !after2.tendai && !after3.tendai &&
  modal.activity === 'moderate' &&
  /1 of 11/.test(sidebar.body) &&
  /2 of 7/.test(sidebar.mind);

if (!ok) {
  console.error('PART3_CHECKPOINT_FAILED');
  process.exit(2);
}
console.log('PART3_CHECKPOINT_OK');
