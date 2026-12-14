/* Builds the share image (og.png, 1200x630) and the app icons
   (icon-192.png, icon-512.png from icon.svg) with Playwright.

   Run from the repo root:   node tools/make_images.mjs
   Playwright has to be resolvable (in a parent folder, or point NODE_PATH at
   the node_modules that holds it) with a Chromium installed.

   The two posters on the share image are the page's own sample posters, so
   rerun this after a visible change to the poster. */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url); // honours NODE_PATH
const { chromium } = require('playwright');

const browser = await chromium.launch();
// en-GB so the posters come out in km whatever this machine's locale is
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, locale: 'en-GB' });
await page.goto(pathToFileURL(path.resolve('index.html')).href);
await page.fill('#name', 'Alex Runner');

async function poster(theme) {
  const before = await page.getAttribute('#out', 'src');
  await page.click(`#themes button[data-k=${theme}]`);
  await page.waitForFunction(b => document.querySelector('#out').src !== b, before);
  return page.evaluate(() => document.querySelector('#cv').toDataURL('image/png'));
}
await page.waitForFunction(() => document.querySelector('#out').src);
await page.waitForTimeout(600); // the name field re-renders after a short delay
const paper = await poster('paper'), black = await poster('black');

// a fresh page, so the app's Content-Security-Policy does not apply to the card
const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await card.setContent(`<!DOCTYPE html><style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;800&display=swap');
body{margin:0;width:1200px;height:630px;background:#c8432f;color:#fff7f0;font-family:Inter,sans-serif;position:relative;overflow:hidden}
h1{font-size:92px;line-height:.98;font-weight:800;margin:0;letter-spacing:-2px}
.t{position:absolute;left:72px;top:120px;width:520px}
p{font-size:34px;line-height:1.25;margin:28px 0 0}
small{position:absolute;left:72px;bottom:60px;font-size:24px;line-height:1.4;opacity:.9}
img{position:absolute;height:520px;border-radius:8px}
.a{right:236px;top:86px;transform:rotate(-5deg)}
.b{right:52px;top:42px;transform:rotate(3deg)}
</style><div class="t"><h1>Running Recap</h1><p>Your year of running<br>on one poster</p></div>
<small>Free · runs in your browser<br>Nothing is uploaded</small>
<img class="a" src="${paper}"><img class="b" src="${black}">`);
await card.evaluate(() => document.fonts.ready);
await card.waitForTimeout(300);
await card.screenshot({ path: 'og.png' });

const svg = readFileSync('icon.svg', 'utf8');
for (const n of [192, 512]) {
  await card.setViewportSize({ width: n, height: n });
  await card.setContent(`<style>body{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${svg}`);
  writeFileSync(`icon-${n}.png`, await card.screenshot());
}
await browser.close();
console.log('wrote og.png, icon-192.png, icon-512.png');
