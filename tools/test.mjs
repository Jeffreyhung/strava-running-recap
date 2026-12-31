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
import { gzipSync } from 'node:zlib';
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

/* ---- files built to hang or crash the page ---- */
const GPX = (name, body) => `<?xml version="1.0"?><gpx><trk><name>${name}</name><type>running</type><trkseg>${body}</trkseg></trk></gpx>`;
const PT = i => `<trkpt lat="${37 + i * 1e-4}" lon="-122"><ele>5</ele><time>2026-03-0${1 + (i >> 4)}T20:00:${10 + i}Z</time></trkpt>`;
const good = path.join(tmp, 'good.gpx');
writeFileSync(good, GPX('Good run', Array.from({ length: 20 }, (_, i) => PT(i)).join('')));

await test('gzip that unpacks to 1 GB is refused, the other file still loads', async page => {
  const bomb = path.join(tmp, 'bomb.gpx.gz');
  writeFileSync(bomb, gzipSync(Buffer.alloc(1 << 30), { level: 9 }));
  const r = await loadFiles(page, [bomb, good]);
  eq(r.status, 'Found 1 runs (1 files unreadable)', 'status');
});

await test('track points that never close do not hang the parsers', async page => {
  const g = path.join(tmp, 'open.gpx'), x = path.join(tmp, 'open.tcx');
  writeFileSync(g, GPX('Open', '<trkpt lat="1" lon="1">'.repeat(1500000)));
  writeFileSync(x, '<TrainingCenterDatabase><Activity Sport="Running">' + '<Trackpoint>'.repeat(3000000));
  const t0 = Date.now(), r = await loadFiles(page, [g, x, good]);
  eq(r.status.startsWith('Found '), true, 'finished: ' + r.status);
  eq(Date.now() - t0 < 20000, true, 'under 20 s');
});

await test('a huge activity name is cut and escaped', async page => {
  const f = path.join(tmp, 'name.gpx');
  writeFileSync(f, GPX('&lt;img src=x onerror=alert(1)&gt;' + 'W'.repeat(3000000), PT(1) + PT(2)));
  const r = await loadFiles(page, f);
  eq(r.status, 'Found 1 runs', 'status');
  await page.click('#rl button'); await page.waitForTimeout(600); // mark it as a race so the poster draws the name
  eq(await page.$eval('#rl button span:nth-child(2)', e => [e.textContent.length, e.children.length, e.textContent.slice(0, 5)]), [200, 0, '<img '], 'name in the list');
});

await test('dates that are not dates are skipped', async page => {
  const f = path.join(tmp, 'nodate.gpx');
  writeFileSync(f, GPX('No date', PT(1).replace(/<time>[^<]*/, '<time>yesterday') + PT(2).replace(/<time>[^<]*/, '<time>later')));
  const r = await loadFiles(page, [f, good]);
  eq(r.status, 'Found 1 runs', 'status'); eq(r.years, '2026', 'years');
});

{ // saved edits that are not what the page wrote
  const o = await open();
  try {
    await o.page.evaluate(() => { localStorage.setItem('poster-races', 'null'); localStorage.setItem('poster-race-names', '[1]');
      localStorage.setItem('poster-race-times', '"x"'); localStorage.setItem('poster-stats', '{"a":1}'); localStorage.setItem('poster-ink', '__proto__'); localStorage.setItem('poster-units', 'constructor'); });
    await o.page.reload(); await o.page.waitForFunction(() => document.querySelector('#out').src);
    const r = await loadFiles(o.page, 'tools/health_test.zip');
    eq(r.status, 'Found 8 runs', 'status'); if (o.bad.length) throw new Error(o.bad.join('; '));
    console.log('ok   damaged saved settings are ignored');
  } catch (e) { failed++; console.log('FAIL damaged saved settings are ignored\n     ' + e.message); }
  await o.ctx.close();
}

rmSync(tmp, { recursive: true, force: true });
await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
