// Captures the home page for the README (docs/home.png). Run:
//   node scripts/screenshot-home.mjs                 # production site
//   node scripts/screenshot-home.mjs http://localhost:5173/   # local dev server
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const target = process.argv[2] ?? 'https://unitracker.me/';
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'home.png');

// Falls back to the system Edge/Chrome when Playwright's own browser isn't downloaded
const launch = async () => {
  for (const opts of [{}, { channel: 'msedge' }, { channel: 'chrome' }]) {
    try { return await chromium.launch(opts); } catch { /* try next */ }
  }
  throw new Error('No browser found: run `npx playwright install chromium`');
};

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: 'dark' });
await page.goto(target, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1500); // let entrance animations settle
fs.mkdirSync(path.dirname(out), { recursive: true });
await page.screenshot({ path: out, type: 'png' });
await browser.close();
console.log('wrote', out);
