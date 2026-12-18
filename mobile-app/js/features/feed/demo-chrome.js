/**
 * Stage 1 demo / Human-OS chrome. Code kept; hidden when SHOW_DEMO_CHROME is false.
 * @owner: feed
 */

/** Flip to true only for founder demos that need My Day + operational window. */
export const SHOW_DEMO_CHROME = false;

const DEMO_CHROME_IDS = Object.freeze(['myDayCard', 'operationalWindowCard']);

/** Apply visibility for demo chrome cards. Safe to call repeatedly. */
export function applyDemoChromeVisibility() {
  for (const id of DEMO_CHROME_IDS) {
    const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
    if (!el) continue;
    if (SHOW_DEMO_CHROME) {
      el.hidden = false;
      el.removeAttribute('aria-hidden');
      if (el.style.display === 'none') el.style.display = '';
    } else {
      el.hidden = true;
      el.setAttribute('aria-hidden', 'true');
    }
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => applyDemoChromeVisibility(), { once: true });
  } else {
    applyDemoChromeVisibility();
  }
}
