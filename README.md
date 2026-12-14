# Running Recap

Turn your Strava export into a year-in-running poster: every run's route shape, total distance, run count, running time, longest run, race days with finish times, and monthly mileage. Files are read in the browser only.

## Use

1. On strava.com (in a browser, not the app): Settings → My Account → Download or Delete Your Account → Get Started → Request Your Archive.
2. Download `export_….zip` from Strava's email.
3. Open the site and pick the ZIP (no need to unzip).

## Develop

Static site, no build. Open `index.html` in a browser, or run `npx serve .`.

After editing the script in `index.html`, run `python3 tools/update_csp_hash.py` to refresh the hash in the Content-Security-Policy tag; the page will not run without it.

Make test data: `python3 tools/make_test_export.py` → `tools/export_test.zip`.

## Deploy (GitHub Pages)

Repo Settings → Pages → Source "Deploy from a branch" → `main`, folder `/ (root)`. The site is served at https://jeffreyhung.github.io/strava-running-recap/. `.nojekyll` makes Pages serve the files as they are.
