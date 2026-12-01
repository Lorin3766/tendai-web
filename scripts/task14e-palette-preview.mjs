/**
 * Build _audit/palette-preview.html (+ PNG). Preview is not tracked.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import {
  ACCENT_UI,
  AREA_SURFACE,
  FOCUS_AREA_COLORS,
  GOLD,
  getFocusAreaVisual,
} from '../mobile-app/js/features/human-os/focus-area-visuals.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '..', 'mobile-app', '_audit');
fs.mkdirSync(outDir, { recursive: true });

const glyphs = Object.keys(FOCUS_AREA_COLORS)
  .map((id) => {
    const v = getFocusAreaVisual(id);
    return `<div class="swatch"><div class="glyph" style="--c:${v.hex}">${v.glyphSvg}</div><div class="meta"><b>${id}</b><code>${v.hex}</code></div></div>`;
  })
  .join('\n');

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><title>Obrium 14e palette</title>
<style>
  body{margin:0;font:14px/1.4 "Plus Jakarta Sans",system-ui,sans-serif;background:${AREA_SURFACE};color:#f7f3ee;padding:24px;}
  h1{font-size:18px;margin:0 0 16px;font-weight:650;}
  .row{display:flex;flex-wrap:wrap;gap:14px;margin-bottom:24px;}
  .swatch{width:96px;text-align:center;}
  .glyph{width:48px;height:48px;margin:0 auto 8px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--c);background:color-mix(in srgb,var(--c) 22%, transparent);border:1px solid color-mix(in srgb,var(--c) 45%, transparent);}
  .glyph svg{width:26px;height:26px;}
  .meta b{display:block;font-size:12px;text-transform:capitalize;}
  .meta code{font-size:11px;color:#c9c2b8;}
  .ui{display:flex;flex-wrap:wrap;gap:12px;align-items:center;}
  .talk{border:1px solid ${ACCENT_UI};color:${ACCENT_UI};background:transparent;border-radius:999px;padding:8px 14px;font-weight:600;}
  .chip{border:1px solid ${ACCENT_UI};color:${ACCENT_UI};background:rgba(47,214,198,.16);border-radius:8px;min-height:44px;padding:8px 12px;}
  .chip::before{content:"✓ ";}
  .gold{background:${GOLD};color:#2c1a00;border:0;border-radius:12px;min-height:44px;padding:10px 16px;font-weight:700;}
  .saved{color:#e6dfd6;}.saved::before{content:"✓ ";color:${ACCENT_UI};font-weight:700;}
  .label{font-size:12px;color:#c9c2b8;margin-bottom:8px;}
</style></head><body>
  <h1>Obrium Task 14e palette</h1>
  <div class="label">Focus area glyphs (identity only)</div>
  <div class="row">${glyphs}</div>
  <div class="label">Turquoise interactive + gold primary</div>
  <div class="ui">
    <button class="talk" type="button">Talk</button>
    <button class="chip" type="button">Selected</button>
    <button class="gold" type="button">Log</button>
    <span class="saved">Saved: 7 to 8 hours.</span>
  </div>
</body></html>`;

const htmlPath = path.join(outDir, 'palette-preview.html');
const pngPath = path.join(outDir, 'accent-review', 'task14e-palette-preview.png');
fs.mkdirSync(path.dirname(pngPath), { recursive: true });
fs.writeFileSync(htmlPath, html, 'utf8');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 900, height: 520 } });
await page.goto(`file://${htmlPath.replace(/\\/g, '/')}`, { waitUntil: 'domcontentloaded' });
await page.screenshot({ path: pngPath, fullPage: true });
await browser.close();
console.log('wrote', htmlPath);
console.log('wrote', pngPath);
