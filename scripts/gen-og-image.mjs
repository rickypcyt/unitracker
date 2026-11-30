// Renders scripts/og/og-image.html to public/assets/og-image.png (1200x630), the
// preview image shown when a UniTracker link is shared. Edit the HTML, then run:
//   node scripts/gen-og-image.mjs
import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'og');
const out = path.join(dir, '..', '..', 'public', 'assets', 'og-image.png');

// Falls back to the system Edge/Chrome when Playwright's own browser isn't downloaded
const launch = async () => {
  for (const opts of [{}, { channel: 'msedge' }, { channel: 'chrome' }]) {
    try { return await chromium.launch(opts); } catch { /* try next */ }
  }
  throw new Error('No browser found: run `npx playwright install chromium`');
};

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(path.join(dir, 'og-image.html')).href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out, type: 'png' });
await browser.close();
console.log('wrote', out);
