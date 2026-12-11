/**
 * Shared page helper for Task 15f verifies and screenshots.
 * Widths: mobile 360/390/412, desktop 1280/1440/1920; browser or standalone.
 */
import { baseUrl, neutralizeLiveReload } from './base-url.mjs';

export const MOBILE_WIDTHS = [360, 390, 412];
export const DESKTOP_WIDTHS = [1280, 1440, 1920];
export const ALL_WIDTHS = [...MOBILE_WIDTHS, ...DESKTOP_WIDTHS];

export function viewportFor(width) {
  return width <= 430 ? { width, height: 844 } : { width, height: 900 };
}

export async function openPage(browser, opts = {}) {
  const {
    width = 390,
    standalone = false,
    profile = { body: {} },
    focusAreas = ['sleep', 'move'],
    extraStorage = {},
    after = null,
    deviceScaleFactor = 1,
    contextOptions = {},
    beforeGoto = null,
  } = opts;
  const mobile = width <= 430;
  const context = await browser.newContext({
    viewport: viewportFor(width),
    deviceScaleFactor,
    isMobile: mobile,
    hasTouch: mobile,
    ...contextOptions,
  });
  const page = await context.newPage();
  await neutralizeLiveReload(page);
  if (beforeGoto) await beforeGoto(page);
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
  );
  if (standalone) {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: (q) => ({
          matches: String(q).includes('display-mode: standalone'),
          media: q,
          addListener() {},
          removeListener() {},
          addEventListener() {},
          removeEventListener() {},
          dispatchEvent() {
            return false;
          },
        }),
      });
    });
  }
  await page.addInitScript(
    ({ profileState, focus, extra }) => {
      if (sessionStorage.getItem('__15f_seeded') === '1') return;
      sessionStorage.setItem('__15f_seeded', '1');
      localStorage.clear();
      localStorage.setItem('tendai_system_onboarding_v1', '1');
      localStorage.setItem('tendai_welcome_accepted', '1');
      localStorage.setItem('tendai_quick_setup_v1', JSON.stringify({ completed: true, skipped: true }));
      localStorage.setItem('tendai_ai_consent_v1', new Date().toISOString());
      localStorage.setItem('tendai_focus_areas_v1', JSON.stringify(focus));
      localStorage.setItem('tendai_talk_intro_ever_v1', '1');
      localStorage.setItem('tendai-profile-state', JSON.stringify(profileState));
      for (const [k, v] of Object.entries(extra || {})) {
        localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      }
    },
    { profileState: profile, focus: focusAreas, extra: extraStorage },
  );
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    document
      .querySelectorAll('.system-onboarding-overlay, .welcome-modal-overlay')
      .forEach((el) => el.remove());
  });
  if (after) await after(page);
  return { context, page };
}

/** Elements whose content is wider than their box (clipped or overflowing). */
export async function findClipped(page, rootSelector) {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return [{ error: `missing ${sel}` }];
    const out = [];
    const els = [root, ...root.querySelectorAll('*')];
    for (const el of els) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (el.closest('[hidden]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (el.scrollWidth > el.clientWidth + 0) {
        // Ignore replaced/SVG elements (no text), inline elements report 0 clientWidth.
        if (el.clientWidth === 0) continue;
        if (el instanceof SVGElement) continue;
        out.push({
          tag: el.tagName.toLowerCase(),
          id: el.id || '',
          cls: String(el.className || '').slice(0, 60),
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          text: (el.textContent || '').trim().slice(0, 50),
        });
      }
    }
    return out;
  }, rootSelector);
}
