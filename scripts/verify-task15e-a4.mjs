/**
 * Task 15e-A4 — Talk "+" quick actions: 3 items, a11y, local-only, fits 360.
 */
import assert from 'assert';
import { chromium } from './lib/pw.mjs';
import { baseUrl } from './lib/base-url.mjs';

const browser = await chromium.launch({ headless: true });

async function openTalk(page) {
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    document.querySelectorAll('.system-onboarding-overlay,.welcome-modal-overlay').forEach((e) => e.remove());
    window.switchView?.('talk');
  });
  await page.waitForTimeout(800);
}

for (const width of [360, 390, 1280]) {
  const context = await browser.newContext({
    viewport: { width, height: width >= 1280 ? 800 : 844 },
    isMobile: width < 900,
    hasTouch: width < 900,
  });
  const page = await context.newPage();
  const geminiHits = [];
  page.on('request', (req) => {
    const u = req.url();
    if (/generativelanguage|gemini|\/api\/.*chat|\/api\/.*llm/i.test(u)) {
      geminiHits.push(u);
    }
  });
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
  );
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('tendai_system_onboarding_v1', '1');
    localStorage.setItem('tendai_welcome_accepted', '1');
    localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
    localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
    localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep']));
    localStorage.setItem('tendai_talk_intro_ever_v1', '1');
    localStorage.setItem(
      'tendai-profile-state',
      JSON.stringify({ body: { name: 'Alex' }, lifestyle: {} }),
    );
    localStorage.setItem('tendai_data_sent_log_v1', '[]');
  });

  await openTalk(page);

  const layout = await page.evaluate(() => {
    const plus = document.getElementById('talkPlusBtn');
    const send = document.getElementById('sendBtn');
    const input = document.getElementById('chatInput');
    const pill = document.querySelector('.talk-input-pill');
    const menu = document.getElementById('talkPlusMenu');
    const pr = pill?.getBoundingClientRect();
    return {
      plus: plus
        ? {
            w: Math.round(plus.getBoundingClientRect().width),
            h: Math.round(plus.getBoundingClientRect().height),
            label: plus.getAttribute('aria-label'),
            haspopup: plus.getAttribute('aria-haspopup'),
            expanded: plus.getAttribute('aria-expanded'),
          }
        : null,
      sendVisible: !!send && send.getBoundingClientRect().width > 0,
      inputVisible: !!input && input.getBoundingClientRect().width > 20,
      pillOverflow: pr ? pr.right > window.innerWidth + 1 || pr.left < -1 : true,
      hOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      fileInputs: document.querySelectorAll('input[type="file"]').length,
      menuHidden: menu?.hidden !== false && !menu?.classList.contains('is-open'),
    };
  });

  assert.ok(layout.plus, `+ missing @${width}`);
  assert.ok(layout.plus.w >= 44 && layout.plus.h >= 44, `+ size ${layout.plus.w}x${layout.plus.h} @${width}`);
  assert.equal(layout.plus.haspopup, 'menu');
  assert.equal(layout.plus.expanded, 'false');
  assert.ok(layout.sendVisible, `Send must fit @${width}`);
  assert.ok(layout.inputVisible, `textarea must fit @${width}`);
  assert.equal(layout.fileInputs, 0);
  assert.ok(!layout.hOverflow, `horizontal overflow @${width}`);
  assert.ok(!layout.pillOverflow, `pill overflow @${width}`);

  await page.click('#talkPlusBtn');
  await page.waitForTimeout(200);

  const openState = await page.evaluate(() => {
    const menu = document.getElementById('talkPlusMenu');
    const plus = document.getElementById('talkPlusBtn');
    const items = [...(menu?.querySelectorAll('[data-plus-action]') || [])];
    const tabBar = document.querySelector('.bottom-nav, .mobile-nav, #bottomNav, nav.tab-bar');
    const menuBox = menu?.getBoundingClientRect();
    const tabBox = tabBar?.getBoundingClientRect();
    const overlapsTab =
      menuBox && tabBox
        ? !(menuBox.bottom <= tabBox.top + 1 || menuBox.top >= tabBox.bottom - 1)
        : false;
    return {
      expanded: plus?.getAttribute('aria-expanded'),
      openClass: plus?.classList.contains('is-open'),
      hidden: menu?.hidden,
      labels: items.map((el) => el.textContent.trim()),
      heights: items.map((el) => Math.round(el.getBoundingClientRect().height)),
      focusInMenu: menu?.contains(document.activeElement),
      overlapsTab,
      menuBottom: menuBox?.bottom ?? null,
      vh: window.innerHeight,
    };
  });

  assert.equal(openState.expanded, 'true');
  assert.ok(openState.openClass);
  assert.equal(openState.hidden, false);
  assert.deepEqual(openState.labels, ['Log my day', 'Answer a question', 'Choose a focus area']);
  assert.ok(
    openState.heights.every((h) => h >= 48),
    `menu item heights ${openState.heights.join(',')} @${width}`,
  );
  assert.ok(openState.focusInMenu, `focus should move into menu @${width}`);
  assert.ok(!openState.overlapsTab, `menu overlaps tab bar @${width}`);

  // Keyboard: Escape closes and returns focus to +
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  const afterEsc = await page.evaluate(() => ({
    expanded: document.getElementById('talkPlusBtn')?.getAttribute('aria-expanded'),
    focusPlus: document.activeElement?.id === 'talkPlusBtn',
    hidden: document.getElementById('talkPlusMenu')?.hidden,
  }));
  assert.equal(afterEsc.expanded, 'false');
  assert.ok(afterEsc.hidden);
  assert.ok(afterEsc.focusPlus, `Escape should return focus to + @${width}`);

  // Re-open and choose Answer a question — local only
  const logBefore = await page.evaluate(() => localStorage.getItem('tendai_data_sent_log_v1') || '[]');
  await page.click('#talkPlusBtn');
  await page.waitForTimeout(150);
  await page.click('[data-plus-action="answer-question"]');
  await page.waitForTimeout(900);
  const afterAnswer = await page.evaluate(() => {
    const prompt = document.querySelector('[data-profile-prompt-path]');
    return {
      hasPrompt: !!prompt,
      taps: [...(prompt?.querySelectorAll('.talk-clarify-tap, [data-talk-rather], [data-talk-type-hint]') || [])]
        .length,
      log: localStorage.getItem('tendai_data_sent_log_v1') || '[]',
      menuHidden: document.getElementById('talkPlusMenu')?.hidden !== false,
    };
  });
  assert.ok(afterAnswer.hasPrompt, `Answer a question should show a profile prompt @${width}`);
  assert.ok(afterAnswer.taps >= 1, `prompt needs controls @${width}`);
  assert.equal(afterAnswer.log, logBefore, `data-sent-log changed after Answer a question @${width}`);
  assert.ok(afterAnswer.menuHidden, `menu should close after choose @${width}`);

  // Log my day opens check-in
  await page.click('#talkPlusBtn');
  await page.waitForTimeout(150);
  await page.click('[data-plus-action="log-day"]');
  await page.waitForTimeout(500);
  const checkin = await page.evaluate(() => {
    const overlay = document.getElementById('dayCheckinModalOverlay');
    const openish = !!overlay?.classList.contains('is-active');
    return {
      openish,
      log: localStorage.getItem('tendai_data_sent_log_v1') || '[]',
    };
  });
  assert.ok(checkin.openish, `Log my day must open check-in @${width}`);
  assert.equal(checkin.log, logBefore, `data-sent-log changed after Log my day @${width}`);

  // Close check-in, then focus area
  await page.evaluate(() => {
    document.getElementById('dayCheckinModalOverlay')?.classList.remove('is-active');
    document.body.style.overflow = '';
  });
  await page.waitForTimeout(150);

  await page.click('#talkPlusBtn');
  await page.waitForTimeout(150);
  await page.click('[data-plus-action="focus-area"]');
  await page.waitForTimeout(600);
  const focusPicker = await page.evaluate(() => {
    // Stage 1: same Add Focus wizard as Feed / My System (not the legacy blueprint store).
    const modal = document.getElementById('obrium-ultimate-agent-creator-overlay');
    const panel = modal?.querySelector('.obrium-modal-overlay, .deploy-cyan');
    const visible = !!panel && panel.getBoundingClientRect().height > 0;
    const tiles = [...(modal?.querySelectorAll('.deploy-tile[data-focus-area-id]') || [])].map((el) =>
      el.getAttribute('data-focus-area-id'),
    );
    return {
      visible,
      tiles,
      log: localStorage.getItem('tendai_data_sent_log_v1') || '[]',
    };
  });
  assert.ok(focusPicker.visible, `Choose a focus area must open picker @${width}`);
  const stage1 = ['sleep', 'move', 'nutrition', 'stress'];
  assert.ok(
    focusPicker.tiles.length >= 1 && focusPicker.tiles.every((id) => stage1.includes(id)),
    `Stage 1 Add Focus tiles only @${width}: ${JSON.stringify(focusPicker.tiles)}`,
  );
  assert.ok(
    !focusPicker.tiles.some((id) => ['labs', 'longevity', 'skin', 'cardio', 'mental'].includes(id)),
    `non-Stage-1 tiles @${width}: ${JSON.stringify(focusPicker.tiles)}`,
  );
  assert.equal(focusPicker.log, logBefore, `data-sent-log changed after focus picker @${width}`);
  assert.equal(geminiHits.length, 0, `Gemini requests from + menu @${width}: ${geminiHits.join(', ')}`);

  await context.close();
}

await browser.close();
console.log('OK verify-task15e-a4');
