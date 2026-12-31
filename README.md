# Running Recap

Turn your Strava or Apple Health export into a year-in-running poster: every run's route shape, your pick of stats (distance, runs, time, longest run, pace, active days, average run, elevation) in km or miles, race days with finish times, and monthly mileage. Files are read in the browser only.

## Use

1. On strava.com (in a browser, not the app): Settings → My Account → Download or Delete Your Account → Get Started → Request Your Archive.
2. Download `export_….zip` from Strava's email.
3. Open the site and pick the ZIP (no need to unzip).

Apple Health instead: on your iPhone, Health app → profile picture → Export All Health Data, then pick that `export.zip` here.

## Develop

Static site, no build. Open `index.html` in a browser, or run `npx serve .`.

After editing the script in `index.html`, run `python3 tools/update_csp_hash.py` to refresh the hash in the Content-Security-Policy tag; the page will not run without it.

Rebuild the share image and app icons (needs Playwright): `node tools/make_images.mjs` → `og.png`, `icon-192.png`, `icon-512.png`.

Offline support comes from `sw.js` and `manifest.webmanifest`; it only runs over http(s), not from `file://`.

Make test data: `python3 tools/make_test_export.py` → `tools/export_test.zip`.

## Deploy (GitHub Pages)

Repo Settings → Pages → Source "Deploy from a branch" → `main`, folder `/ (root)`. The site is served at https://strava.dante.tw/ (custom domain from `CNAME`). `.nojekyll` makes Pages serve the files as they are.
