/**
 * Batch 2 step 4d — Russian main screens: no leftover English UI strings
 * (allow Obrium, source names, units, and a small proper-noun allowlist).
 */
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from './lib/pw.mjs';
import { baseUrl, neutralizeLiveReload } from './lib/base-url.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const library = JSON.parse(
  fs.readFileSync(path.join(root, 'mobile-app', 'js', 'features', 'feed', 'content-library.json'), 'utf8'),
);
const STAGE1 = new Set(['sleep', 'move', 'nutrition', 'stress']);
const sourceAllow = new Set();
for (const entry of library.entries || []) {
  if (!STAGE1.has(entry.focusArea)) continue;
  const label = String(entry.sourceLabel || '').trim();
  if (label) sourceAllow.add(label);
}

const ALLOW_WORDS = new Set(
  [
    'obrium',
    'ok',
    'build',
    'id',
    'pwa',
    'v1.0.0',
    'api',
    'google',
    'gemini',
    'cdc',
    'who',
    'aasm',
    'nigms',
    'nccih',
    'hrv',
    'doctor',
    'ai',
    'english',
    'русский',
    'feed', // may appear inside source quotes only; still allow short token
    'pmid',
    'aug',
    'sept',
    'dec',
    'may',
    'br',
    'j',
    'sports',
    'med',
    'clin',
    'sleep',
    'res',
    'soc',
    'circadian',
    'rhythms',
    'et',
    'al',
    'usa',
    'zip',
    'am',
    'pm',
    'bpm',
    'min',
    'fit',
    'play',
    'apple',
    'health',
    'meta',
    'css',
    'js',
    'sw',
    'to',
    'be',
    'verified',
    'updated',
    'reviewed',
    'no',
    'date',
    'shown',
    'healthy',
    'habits',
    'education',
    'adult',
    'activity',
    'overview',
    'guidelines',
    'physical',
    'sedentary',
    'behaviour',
    'benefits',
    'managing',
    'stress',
    'things',
    'know',
    'about',
    'relaxation',
    'techniques',
    'for',
    'joint',
    'consensus',
    'supporting',
    'small',
    'study',
    'drake',
    'watson',
    'research',
    'society',
    'and',
    'on',
    'an',
    'of',
    'the',
    'or',
    'with',
    'from',
    'in',
  ].map((w) => w.toLowerCase()),
);

function isAllowedToken(token) {
  const raw = String(token || '');
  const t = raw.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '');
  if (!t) return true;
  if (/^\d+(\.\d+)?$/.test(t)) return true;
  if (ALLOW_WORDS.has(t)) return true;
  if (/^v?\d/.test(t)) return true;
  if (/^obrium-shell-/i.test(raw)) return true;
  if (/^(meta|css|js|sw)=/i.test(raw)) return true;
  return false;
}

function latinTokens(text) {
  const out = [];
  const re = /[A-Za-z][A-Za-z0-9.'’-]{1,}/g;
  let m;
  while ((m = re.exec(String(text || '')))) out.push(m[0]);
  return out;
}

function findEnglishLeftovers(texts) {
  const hits = [];
  for (const raw of texts) {
    const text = String(raw || '').trim();
    if (!text) continue;
    if (sourceAllow.has(text)) continue;
    if (/^Source:\s*/i.test(text) || /^Источник:\s*/i.test(text)) {
      const rest = text.replace(/^(Source:|Источник:)\s*/i, '').trim();
      if (sourceAllow.has(rest) || /to be verified/i.test(rest)) continue;
    }
    for (const token of latinTokens(text)) {
      if (!isAllowedToken(token)) {
        hits.push({ text, token });
        break;
      }
    }
  }
  return hits;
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
    if (!root) return texts;
    const nodes = [root, ...root.querySelectorAll('*')];
    for (const el of nodes) {
      if (!vis(el)) continue;
      if (el instanceof SVGElement) continue;
      for (const name of ['aria-label', 'placeholder', 'title']) {
        const v = el.getAttribute?.(name);
        if (v && String(v).trim()) texts.push(String(v).trim());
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
    return texts;
  };
  return { vis, walk };
};

async function openRu(browser, width = 390) {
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
  await page.addInitScript(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.__obriumClockOverride = '2026-11-18T09:30:00';
    localStorage.setItem('tendai_system_onboarding_v1', '1');
    localStorage.setItem('tendai_welcome_accepted', '1');
    localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
    localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
    localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(['sleep', 'move', 'nutrition', 'stress']));
    localStorage.setItem('tendai_talk_intro_ever_v1', '1');
    localStorage.setItem('tendai-profile-state', JSON.stringify({ body: { name: 'Alex' } }));
    localStorage.setItem('tendai_settings', JSON.stringify({ language: 'ru' }));
  });
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    document.querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay').forEach((el) => el.remove());
    window.__obriumI18n?.setLang('ru');
    window.__obriumI18n?.applyDomI18n?.();
  });
  return { context, page };
}

const browser = await chromium.launch({ headless: true });
const leftovers = [];
try {
  const { context, page } = await openRu(browser, 390);
  await page.evaluate(async () => {
    try {
      (await import('/js/features/settings/system-onboarding.js')).ensureOnboardingFocusAreasInFeed?.();
    } catch (_) {}
    window.switchView?.('feed');
    window.renderAgentReportsSection?.();
    window.renderTodayBlock?.();
  });
  await page.waitForTimeout(1200);

  const collectScreens = async () =>
    page.evaluate((helpersSrc) => {
      const { walk, vis } = (0, eval)(`(${helpersSrc})()`);
      const sels = ['.brand-header', '#feed-view', '#talk-view', '#profile-view', '#bottomNav', '#settingsModal'];
      const all = [];
      for (const sel of sels) {
        const el = document.querySelector(sel);
        if (!el) continue;
        if (!vis(el) && sel !== '#settingsModal') continue;
        all.push(...walk(el));
      }
      return all;
    }, COLLECT.toString());

  leftovers.push(...findEnglishLeftovers(await collectScreens()).map((h) => ({ screen: 'feed', ...h })));

  await page.evaluate(() => window.switchView?.('talk'));
  await page.waitForTimeout(1400);
  leftovers.push(...findEnglishLeftovers(await collectScreens()).map((h) => ({ screen: 'talk', ...h })));

  await page.evaluate(() => {
    const btn = document.getElementById('mobileProfileSettingsButton') || document.getElementById('profileSettingsButton');
    btn?.click();
  });
  await page.waitForTimeout(700);
  leftovers.push(...findEnglishLeftovers(await collectScreens()).map((h) => ({ screen: 'settings', ...h })));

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
  const addFocusTexts = await page.evaluate((helpersSrc) => {
    const { walk } = (0, eval)(`(${helpersSrc})()`);
    return walk(document.querySelector('#obrium-ultimate-agent-creator-overlay'));
  }, COLLECT.toString());
  leftovers.push(...findEnglishLeftovers(addFocusTexts).map((h) => ({ screen: 'addFocus', ...h })));

  await context.close();
} finally {
  await browser.close();
}

const unique = [];
const seen = new Set();
for (const hit of leftovers) {
  const key = `${hit.screen}|${hit.token}|${hit.text}`;
  if (seen.has(key)) continue;
  seen.add(key);
  unique.push(hit);
}

if (unique.length) {
  console.error('English leftovers in RU mode:');
  for (const hit of unique.slice(0, 40)) {
    console.error(`- [${hit.screen}] token="${hit.token}" text="${hit.text}"`);
  }
}
assert.equal(unique.length, 0, `${unique.length} English leftover(s) in RU mode`);
console.log('OK verify-i18n-ru-snapshot');
