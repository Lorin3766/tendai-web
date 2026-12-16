/**
 * English UI snapshot of Stage 1 main screens.
 * Used to generate the pre-i18n baseline and to compare after string extraction.
 */
import { chromium } from './pw.mjs';
import { baseUrl, neutralizeLiveReload } from './base-url.mjs';

const CLOCK = '2026-11-18T09:30:00';

const STAGE1 = ['sleep', 'move', 'nutrition', 'stress'];

function norm(text) {
  return String(text || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const COLLECT = () => {
  const vis = (el) => {
    if (!el) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (el.closest('[hidden]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const walk = (root) => {
    const texts = [];
    const attrs = [];
    if (!root) return { texts, attrs };
    const nodes = [root, ...root.querySelectorAll('*')];
    for (const el of nodes) {
      if (!vis(el)) continue;
      if (el instanceof SVGElement) continue;
      for (const name of ['aria-label', 'placeholder', 'title', 'alt']) {
        const v = el.getAttribute?.(name);
        if (v && String(v).trim()) attrs.push(`${name}:${String(v).trim()}`);
      }
      if (el.childNodes) {
        for (const n of el.childNodes) {
          if (n.nodeType === 3) {
            const t = String(n.textContent || '').replace(/\s+/g, ' ').trim();
            if (t) texts.push(t);
          }
        }
      }
    }
    return { texts, attrs };
  };
  return { vis, walk };
};

async function openSeeded(browser, { width = 390, skipOnboarding = true } = {}) {
  const mobile = width <= 430;
  const context = await browser.newContext({
    viewport: mobile ? { width, height: 844 } : { width, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  const page = await context.newPage();
  await neutralizeLiveReload(page);
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
  );
  await page.addInitScript(
    ({ clock, skip, focus }) => {
      localStorage.clear();
      sessionStorage.clear();
      window.__obriumClockOverride = clock;
      if (skip) {
        localStorage.setItem('tendai_system_onboarding_v1', '1');
        localStorage.setItem('tendai_welcome_accepted', '1');
        localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
        localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
        localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(focus));
        localStorage.setItem('tendai_talk_intro_ever_v1', '1');
        localStorage.setItem('tendai-profile-state', JSON.stringify({ body: { name: 'Alex' } }));
        localStorage.setItem('tendai_settings', JSON.stringify({ language: 'en' }));
      }
    },
    { clock: CLOCK, skip: skipOnboarding, focus: STAGE1 },
  );
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1600);
  if (skipOnboarding) {
    await page.evaluate(() => {
      document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
    });
  }
  return { context, page };
}

async function snapshotRoot(page, selector) {
  return page.evaluate(
    ({ sel, helpersSrc }) => {
      const { walk } = (0, eval)(`(${helpersSrc})()`);
      const root = document.querySelector(sel);
      if (!root) return { missing: sel };
      const data = walk(root);
      return { selector: sel, ...data };
    },
    { sel: selector, helpersSrc: COLLECT.toString() },
  );
}

async function snapshotVisibleApp(page) {
  return page.evaluate((helpersSrc) => {
    const { walk, vis } = (0, eval)(`(${helpersSrc})()`);
    const roots = [
      '.brand-header',
      '#col-left',
      '#centerTabs',
      '#feed-view',
      '#talk-view',
      '#services-view',
      '#profile-view',
      '#col-right',
      '#bottomNav',
      '#systemOnboardingOverlay',
      '#settingsModalOverlay.is-active, #settingsModalOverlay[style*="flex"], #settingsModal',
      '#obrium-ultimate-agent-creator-overlay',
      '#dayCheckinModalOverlay',
      '#profileModalOverlay',
    ];
    const screens = {};
    for (const sel of roots) {
      const el = document.querySelector(sel);
      if (!el || !vis(el) && !el.classList?.contains('is-active')) {
        const overlayActive = el && (el.classList.contains('is-active') || el.classList.contains('active'));
        if (!overlayActive && sel.includes('Modal')) continue;
        if (!el) continue;
        if (!vis(el) && !overlayActive) continue;
      }
      screens[sel] = walk(el);
    }
    screens.htmlLang = document.documentElement.getAttribute('lang') || '';
    screens.languageOptions = [...document.querySelectorAll('#settingsLanguage option')].map((o) => ({
      value: o.value,
      label: (o.textContent || '').trim(),
    }));
    return screens;
  }, COLLECT.toString());
}

function stabilize(obj) {
  const json = JSON.stringify(obj);
  return JSON.parse(
    json
      .replace(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[^"]{0,40}202[0-9]\b/g, 'DATE')
      .replace(/\b\d{1,2}:\d{2}\s*(?:AM|PM)?\b/gi, 'TIME')
      .replace(/\b\d{1,3}°[FC]\b/g, 'TEMP')
      .replace(/obrium-shell-v11e-\d+/g, 'BUILD')
      .replace(/Self-check[\s\S]{0,80}/g, (m) => m.replace(/✓|OK|PASS|FAIL|[A-Za-z0-9._-]{8,}/g, 'CHECK')),
  );
}

export async function captureEnglishSnapshot() {
  const browser = await chromium.launch({ headless: true });
  const out = { clock: CLOCK, widths: {} };
  try {
    // Onboarding (fresh user)
    {
      const { context, page } = await openSeeded(browser, { skipOnboarding: false, width: 390 });
      await page.waitForTimeout(800);
      const welcome = await snapshotRoot(page, '#systemOnboardingOverlay');
      await page.locator('[data-os-next]').click();
      await page.waitForTimeout(400);
      const consent = await snapshotRoot(page, '#systemOnboardingOverlay');
      await page.locator('[data-os-ack-ai]').click();
      await page.waitForTimeout(400);
      const focus = await snapshotRoot(page, '#systemOnboardingOverlay');
      out.onboarding390 = stabilize({ welcome, consent, focus });
      await context.close();
    }

    for (const width of [360, 390, 1280]) {
      const { context, page } = await openSeeded(browser, { skipOnboarding: true, width });
      await page.evaluate(async () => {
        try {
          (await import('/js/features/settings/system-onboarding.js')).ensureOnboardingFocusAreasInFeed?.();
        } catch (_) {}
        window.switchView?.('feed');
        window.renderAgentReportsSection?.();
        window.renderTodayBlock?.();
      });
      await page.waitForTimeout(1200);
      const feed = await snapshotVisibleApp(page);

      await page.evaluate(() => window.switchView?.('talk'));
      await page.waitForTimeout(1600);
      const talk = await snapshotVisibleApp(page);

      await page.evaluate(() => window.switchView?.(window.innerWidth >= 900 ? 'feed' : 'profile'));
      await page.waitForTimeout(600);
      await page.evaluate(() => {
        const btn = document.getElementById(window.innerWidth >= 900 ? 'profileSettingsButton' : 'mobileProfileSettingsButton');
        btn?.click();
      });
      await page.waitForTimeout(700);
      const settings = await snapshotVisibleApp(page);
      const settingsPanel = await snapshotRoot(page, '#settingsModal');

      await page.keyboard.press('Escape');
      await page.evaluate(() => {
        document.getElementById('settingsModalClose')?.click();
        document.getElementById('settingsModalOverlay')?.classList.remove('is-active');
      });
      await page.waitForTimeout(300);

      await page.evaluate(() => window.switchView?.('feed'));
      await page.waitForTimeout(400);
      await page.locator('#agentFeedAddBtn').click({ timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(800);
      const addFocus = await snapshotRoot(page, '#obrium-ultimate-agent-creator-overlay');

      await page.evaluate(() => {
        document.getElementById('obrium-ultimate-agent-creator-overlay')?.remove();
      });

      await page.evaluate(() => {
        document.querySelector('[data-open-checkin]')?.click();
        document.getElementById('dayCheckinModalOverlay')?.classList.add('is-active');
      });
      await page.waitForTimeout(400);
      const checkin = await snapshotRoot(page, '#dayCheckinModal');

      out.widths[width] = stabilize({ feed, talk, settings, settingsPanel, addFocus, checkin });
      await context.close();
    }
  } finally {
    await browser.close();
  }
  return out;
}

export function flattenSnapshot(snap) {
  const lines = [];
  const walk = (prefix, node) => {
    if (node == null) {
      lines.push(`${prefix}=`);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(`${prefix}[${i}]`, v));
      return;
    }
    if (typeof node === 'object') {
      for (const k of Object.keys(node).sort()) walk(prefix ? `${prefix}.${k}` : k, node[k]);
      return;
    }
    lines.push(`${prefix}=${String(node)}`);
  };
  walk('', snap);
  return lines;
}
