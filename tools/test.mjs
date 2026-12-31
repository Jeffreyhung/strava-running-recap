/* End-to-end checks of the loaders, in a real browser with Playwright.

   Run from the repo root:   python3 tools/make_test_export.py && node tools/test.mjs
   Playwright has to be resolvable (in a parent folder, or point NODE_PATH at
   the node_modules that holds it) with a Chromium installed.

   Each case opens index.html from file://, gives #file a fixture and reads the
   result back from the page: the status line, the year list and the run list.
   Every case also fails on a console error, a dialog (a script that got in
   through file contents) or a request to anything but the page and its fonts. */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url); // honours NODE_PATH
const { chromium } = require('playwright');
const URL0 = pathToFileURL(path.resolve('index.html')).href;
const browser = await chromium.launch();
let failed = 0;

async function open() {
  // en-GB for km, a fixed zone so dates and the time-of-day names do not depend on this machine
  const ctx = await browser.newContext({ locale: 'en-GB', timezoneId: 'America/Los_Angeles', viewport: { width: 1300, height: 1000 } });
  const page = await ctx.newPage(), bad = [];
  page.on('console', m => { if (m.type() === 'error') bad.push('console: ' + m.text()); });
  page.on('pageerror', e => bad.push('error: ' + e.message));
  page.on('dialog', d => { bad.push('dialog: ' + d.message()); d.dismiss(); });
  page.on('request', r => { if (!/^(file|blob|data):|^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(r.url())) bad.push('request: ' + r.url()); });
  await page.goto(URL0);
  await page.waitForFunction(() => document.querySelector('#out').src);
  return { ctx, page, bad };
}
async function loadFiles(page, files) {
  await page.setInputFiles('#file', files);
  await page.waitForFunction(() => { const s = document.querySelector('#status').textContent;
    return s && !/^(Opening|Scanning|Reading)/.test(s) && document.querySelector('#bar').hidden; }, null, { timeout: 120000 });
  await page.waitForTimeout(400); // let render() finish
  return page.evaluate(() => ({
    status: document.querySelector('#status').textContent, err: document.querySelector('#status').className === 'err',
    years: [...document.querySelector('#year').options].map(o => o.value).join(','),
    rows: [...document.querySelectorAll('#rl button')].map(b => [...b.children].map(c => c.textContent).join(' | ')),
    races: document.querySelectorAll('#rl button[aria-pressed=true]').length,
    poster: document.querySelector('#cv').toDataURL().length,
  }));
}
function eq(got, want, what) { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }
async function test(name, fn) {
  const o = await open();
  try { await fn(o.page); if (o.bad.length) throw new Error(o.bad.join('; ')); console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
  await o.ctx.close();
}

const HEALTH = ['10 Jan | Lunch Run | 5.0 km', '10 Feb | Lunch Run | 10.0 km', '10 Mar | Lunch Run | 8.0 km', '10 Apr | Lunch Run | 3.2 km',
  '10 May | Lunch Run | 4.0 km', '10 Jul | Lunch Run | 9.8 km', '10 Aug | Lunch Run | 4.8 km'];
// 10 Jul has a unit the reader does not know, so its distance is measured from the route instead
const tmp = mkdtempSync(path.join(os.tmpdir(), 'recap-test-'));

await test('Strava ZIP', async page => {
  const r = await loadFiles(page, 'tools/export_test.zip');
  eq(r.status, 'Found 38 runs', 'status'); eq(r.years, '2026,2025', 'years');
  eq(r.rows.length, 36, 'runs in 2026'); // 36 files + the treadmill run, less 1 Jan 00:30 UTC, which is 31 Dec in this zone eq(r.races, 2, 'races picked from names');
  eq(r.rows[0], '8 Jan | Morning Run, nice | 5.1 km', 'first run');
});

await test('Apple Health ZIP', async page => {
  const r = await loadFiles(page, 'tools/health_test.zip');
  // not counted: the Strava copy of 10 Feb, the walk, the hike, export_cda.xml, the workout that never closes
  eq(r.status, 'Found 8 runs', 'status'); eq(r.years, '2026,2025', 'years');
  eq(r.rows, HEALTH, 'runs in 2026'); eq(r.races, 0, 'no race is picked without names');
  // finish time is the moving time (45 min), not the 50 min from start to end
  await page.click('#rl button:nth-child(3)');
  eq(await page.getAttribute('#rn input[data-t]', 'placeholder'), '45:00', 'moving time of 10 Mar');
  await page.selectOption('#year', '2025');
  eq(await page.$$eval('#rl button', b => b.map(x => x.textContent)), ['10 DecLunch Run4.8 km'], 'runs in 2025');
});

await test('Apple Health loose files', async page => {
  execFileSync('unzip', ['-q', '-o', 'tools/health_test.zip', '-d', tmp]);
  const d = path.join(tmp, 'apple_health_export');
  const r = await loadFiles(page, [path.join(d, 'export.xml'), ...['route_2026-01-10_1.00pm.gpx', 'route_2026-06-01_1.00pm.gpx'].map(f => path.join(d, 'workout-routes', f))]);
  eq(r.status, 'Found 8 runs', 'status'); eq(r.rows.slice(0, 5), HEALTH.slice(0, 5), 'runs in 2026');
});

await test('Apple Health route files alone are still read as runs', async page => {
  const r = await loadFiles(page, path.join(tmp, 'apple_health_export', 'workout-routes', 'route_2026-01-10_1.00pm.gpx'));
  eq(r.status, 'Found 1 runs', 'status');
});

await test('XML that is not a Health export', async page => {
  const f = path.join(tmp, 'other.xml');
  writeFileSync(f, '<?xml version="1.0"?><rss>' + '<item><Workout workoutActivityType="HKWorkoutActivityTypeRunning" startDate="2026-01-01 10:00:00 +0000"/></item>'.repeat(5000) + '</rss>');
  const r = await loadFiles(page, f);
  eq(r.err, true, 'is an error'); eq(r.status, 'No run activities found. Try the ZIP from Strava or Apple Health.', 'status');
});

await test('Health export with a tag that never closes stays bounded', async page => {
  const f = path.join(tmp, 'export.xml');
  writeFileSync(f, '<?xml version="1.0"?><HealthData locale="en_US">\n <Workout workoutActivityType="HKWorkoutActivityTypeRunning" startDate="2026-01-01 10:00:00 +0000" device="' + 'x'.repeat(40 << 20));
  const r = await loadFiles(page, f);
  eq(r.err, true, 'is an error');
  eq(await page.evaluate(() => performance.memory ? performance.memory.usedJSHeapSize < 200 << 20 : true), true, 'heap under 200 MB');
});

rmSync(tmp, { recursive: true, force: true });
await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
