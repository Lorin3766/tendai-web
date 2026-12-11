/**
 * Playwright entry for Obrium verifies.
 * Re-exports chromium with Live Server reload neutralized on every new context
 * (AGENTS.md: npm run serve only — Live Server on 5501 must not wipe pages mid-test).
 */
import { chromium as rawChromium, devices } from 'playwright';
import { liveReloadNeutralizerSource } from './base-url.mjs';

async function guardContext(context) {
  await context.addInitScript(liveReloadNeutralizerSource());
  await context.route('**/*', async (route) => {
    const req = route.request();
    if (req.resourceType() !== 'document') {
      await route.continue();
      return;
    }
    try {
      const res = await route.fetch();
      const ct = String(res.headers()['content-type'] || '');
      if (!ct.includes('text/html')) {
        await route.fulfill({ response: res });
        return;
      }
      let body = await res.text();
      body = body.replace(
        /<script>\s*\/\/\s*<!\[CDATA\[[\s\S]*?IsThisFirstTime_Log_From_LiveServer[\s\S]*?<\/script>\s*/gi,
        '',
      );
      body = body.replace(
        /<script>[\s\S]*?IsThisFirstTime_Log_From_LiveServer[\s\S]*?<\/script>\s*/gi,
        '',
      );
      const headers = { ...res.headers() };
      delete headers['content-length'];
      await route.fulfill({ status: res.status(), headers, body });
    } catch (_) {
      await route.continue();
    }
  });
  return context;
}

function patchBrowser(browser) {
  const origNewContext = browser.newContext.bind(browser);
  browser.newContext = async function patchedNewContext(...args) {
    return guardContext(await origNewContext(...args));
  };
  return browser;
}

export const chromium = {
  launch: async (...args) => patchBrowser(await rawChromium.launch(...args)),
  launchPersistentContext: async (...args) =>
    guardContext(await rawChromium.launchPersistentContext(...args)),
  connect: rawChromium.connect.bind(rawChromium),
  connectOverCDP: rawChromium.connectOverCDP.bind(rawChromium),
  executablePath: rawChromium.executablePath.bind(rawChromium),
};

export { devices };
