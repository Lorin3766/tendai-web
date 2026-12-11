/**
 * Base URL of the static PWA server for test/screenshot scripts.
 * OBRIUM_URL wins; legacy SERRON_URL / TENDAI_URL still work but print a one-time warning.
 */
/** Default matches `npm run serve` (mobile-app as web root on 5501). */
const DEFAULT_BASE_URL = 'http://127.0.0.1:5501';

function resolveBaseUrl() {
  if (process.env.OBRIUM_URL) return process.env.OBRIUM_URL;
  for (const legacy of ['SERRON_URL', 'TENDAI_URL']) {
    if (process.env[legacy]) {
      console.warn(`[obrium] ${legacy} is deprecated — set OBRIUM_URL instead.`);
      return process.env[legacy];
    }
  }
  return DEFAULT_BASE_URL;
}

export const baseUrl = resolveBaseUrl();

/**
 * AGENTS.md: use `npm run serve` only. If Live Server is still bound to 5501, it injects a
 * WebSocket that reloads on any write under mobile-app/ (including audit screenshots).
 * Call from page.addInitScript so tests keep a stable document.
 */
export function liveReloadNeutralizerSource() {
  return `(() => {
  try {
    const Orig = window.WebSocket;
    window.WebSocket = function (url, protocols) {
      const href = String(url || '');
      if (/\\/ws\\/?$/.test(href) || href.includes('/ws')) {
        return {
          readyState: 1,
          bufferedAmount: 0,
          extensions: '',
          protocol: '',
          url: href,
          binaryType: 'blob',
          close() {},
          send() {},
          addEventListener() {},
          removeEventListener() {},
          dispatchEvent() { return false; },
          onopen: null,
          onmessage: null,
          onclose: null,
          onerror: null,
        };
      }
      return protocols !== undefined ? new Orig(url, protocols) : new Orig(url);
    };
    window.WebSocket.prototype = Orig.prototype;
    window.WebSocket.CONNECTING = Orig.CONNECTING;
    window.WebSocket.OPEN = Orig.OPEN;
    window.WebSocket.CLOSING = Orig.CLOSING;
    window.WebSocket.CLOSED = Orig.CLOSED;
  } catch (_) {}
})();`;
}

/** @param {import('playwright').Page} page */
export async function neutralizeLiveReload(page) {
  await page.addInitScript(liveReloadNeutralizerSource());
}
