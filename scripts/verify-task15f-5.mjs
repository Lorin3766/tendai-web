/**
 * Task 15f-5 — sidebar / profile section rows.
 * N of M on the right when N > 0; a muted "›" when 0 (muted text color, never turquoise);
 * rows are at least 48px; every row opens something (none is dead, so none hides its affordance);
 * no row text is clipped.
 */
import assert from 'assert';
import { chromium } from 'playwright';
import { ALL_WIDTHS, findClipped, openPage } from './lib/page15f.mjs';

const FG_MUTED = 'rgb(201, 194, 184)';
const browser = await chromium.launch({ headless: true });
let failed = 0;
const check = (name, fn) => {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (e) {
    failed += 1;
    console.log(`FAIL ${name}: ${e.message}`);
  }
};

for (const width of ALL_WIDTHS) {
  const desktop = width > 430;
  for (const standalone of [false, true]) {
    const tag = `${standalone ? 'standalone' : 'browser'} ${width}px`;
    const { context, page } = await openPage(browser, {
      width,
      standalone,
      profile: {
        body: { name: 'Alex', sexAtBirth: 'male' },
        health: {},
        mind: {},
        lifestyle: { sleepDuration: '7-8h' },
      },
    });
    if (!desktop) {
      await page.evaluate(() => window.switchView?.('profile'));
      await page.waitForTimeout(700);
    }
    const root = desktop ? '#profileMenu' : '#mobileProfileMenu';
    if (!desktop) {
      // the mobile menu sits in a collapsible card; make sure it is open
      await page.evaluate(() => {
        const m = document.getElementById('mobileProfileMenu');
        m?.removeAttribute('hidden');
        m?.closest('.card-body-collapsible')?.classList.remove('collapsed');
      });
    }
    await page.waitForTimeout(300);

    const rows = await page.evaluate((sel) => {
      const out = [];
      for (const btn of document.querySelectorAll(`${sel} button`)) {
        const status = btn.querySelector('.profile-menu-status');
        const after = status ? getComputedStyle(status, '::after') : null;
        const r = btn.getBoundingClientRect();
        out.push({
          label: btn.querySelector('span')?.textContent.trim(),
          section: btn.getAttribute('data-section'),
          text: status ? status.textContent.trim() : '',
          afterContent: after ? after.content : 'none',
          afterColor: after ? after.color : '',
          statusColor: status ? getComputedStyle(status).color : '',
          h: Math.round(r.height),
          visible: r.width > 0 && r.height > 0,
        });
      }
      return out;
    }, root);

    check(`${tag} six rows visible`, () => {
      assert.strictEqual(rows.length, 6, JSON.stringify(rows));
      assert.ok(rows.every((r) => r.visible), 'row not visible');
    });
    check(`${tag} rows at least 48px`, () => {
      for (const r of rows) assert.ok(r.h >= 48, `${r.label} ${r.h}px`);
    });
    check(`${tag} count on the right when > 0, muted chevron when 0`, () => {
      const counted = rows.filter((r) => r.text);
      const empty = rows.filter((r) => !r.text);
      assert.ok(counted.length >= 1, 'a row with a count');
      assert.ok(empty.length >= 1, 'a row without a count');
      for (const r of counted) {
        assert.match(r.text, /^\d+ of \d+$/, `${r.label}: ${r.text}`);
        assert.ok(/^(none|normal)$/.test(r.afterContent), `${r.label} counted row has chevron ${r.afterContent}`);
      }
      for (const r of empty) {
        assert.ok(r.afterContent.includes('\u203A'), `${r.label} chevron ${r.afterContent}`);
        assert.strictEqual(r.afterColor, FG_MUTED, `${r.label} chevron color ${r.afterColor}`);
        assert.notStrictEqual(r.afterColor, 'rgb(47, 214, 198)');
      }
    });
    check(`${tag} Body row shows its count, Health row shows a chevron`, () => {
      assert.match(rows.find((r) => r.section === 'body').text, /^\d+ of \d+$/);
      assert.strictEqual(rows.find((r) => r.section === 'health').text, '');
    });
    const clipped = await findClipped(page, root);
    check(`${tag} no clipped text in rows`, () => assert.deepStrictEqual(clipped, []));

    // every row opens something
    if (width === 390 || width === 1280) {
      for (const section of ['body', 'health', 'mind', 'lifestyle', 'goals', 'settings']) {
        await page.evaluate(() => {
          document.querySelectorAll('[class*="modal-overlay"].is-active').forEach((el) => el.classList.remove('is-active'));
          document.body.style.overflow = '';
        });
        await page.locator(`${root} button[data-section="${section}"]`).click();
        await page.waitForTimeout(500);
        const opened = await page.evaluate(
          () => document.querySelectorAll('[class*="modal-overlay"].is-active').length,
        );
        check(`${tag} row "${section}" opens a screen`, () => assert.ok(opened >= 1, 'opened nothing'));
      }
    }
    await context.close();
  }
}

await browser.close();
if (failed) {
  console.log(`\n${failed} FAIL`);
  process.exit(1);
}
console.log('\nverify-task15f-5: all checks passed');
