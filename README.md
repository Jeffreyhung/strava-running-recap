# Running Recap

Turn your Strava export into a year-in-running poster: every run's route shape, total distance, run count, running time, longest run, race days with finish times, and monthly mileage. Files are read in the browser only.

## Use

1. On strava.com (in a browser, not the app): Settings → My Account → Download or Delete Your Account → Get Started → Request Your Archive.
2. Download `export_….zip` from Strava's email.
3. Open the site and pick the ZIP (no need to unzip).

## Develop

Static site, no build. Open `index.html` in a browser, or run `npx serve .`.

Make test data: `python3 tools/make_test_export.py` → `tools/export_test.zip`.

## Deploy (Vercel)

- Dashboard: New Project → import this GitHub repo → Framework preset "Other", no build command, output directory `.` → Deploy.
- Or CLI: `npm i -g vercel`, then `vercel` (preview) and `vercel --prod`.
