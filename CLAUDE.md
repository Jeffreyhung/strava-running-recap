# Running Recap

A static, single-file web tool: a runner picks their Strava bulk-export ZIP (or loose activity files) and gets a "Running Recap" poster (Post 1080×1350, Story 1080×1920, or Square 1080×1080) of every run's route shape, yearly stats, race days and monthly mileage, saved as PNG. Everything runs in the browser; no file ever leaves the device. Deployed on GitHub Pages (branch `main`, root) at `https://jeffreyhung.github.io/strava-running-recap/`, with no analytics. `.nojekyll` turns off Jekyll processing.

## Layout

- `index.html` — the whole app: HTML, CSS and one inline `<script>` block. No build step, no dependencies. Fonts come from Google Fonts (Inter, Figtree).
- The canonical and `og:url` tags in `<head>` are absolute URLs on the Pages domain; update them if it changes. There is no share image (`og.png` was never in this fork).
- `tools/update_csp_hash.py` — the `Content-Security-Policy` meta tag in `<head>` allows only the inline script, by SHA-256 hash, plus inline styles, Google Fonts and `blob:`/`data:` images, with `connect-src 'none'`. **Run `python3 tools/update_csp_hash.py` after every edit to the script block**, or the browser will refuse to run it. Inline event handlers (`onclick=` etc.) and external scripts are blocked; use `addEventListener`.
- `tools/make_test_export.py` — builds a fake Strava export (`tools/export_test.zip`) with GPX/TCX/FIT (+ .gz) runs, a ride, a treadmill run and race-named activities. Run `python3 tools/make_test_export.py` from the repo root.

## Script sections (inside `index.html`, in order)

1. `THEMES` — poster palettes. Keys: `bg`, `ink` (text), `mut` (labels/grid lines), `route` (normal route stroke), `acc` (race cell fill + accent), `rs` (route stroke inside a race cell), `ha` (race cell fill alpha), `rd` (race-day date colour, falls back to `acc`), `bar` (monthly bars), optional `gbg` (grid cell background), `gl` (grid line colour) and `clear` (transparent background: `draw()` clears the canvas; no shadows anywhere (the owner doesn't want them), legibility comes from the Text colour toggle instead; it also uses `rw` (route width multiplier) and `lt` (label font weight); the preview `<img>` gets a checkerboard via `.chk`, or a light one via `.chkl`). With `clear`, a Text colour toggle (`ink`: `light` | `dark` | `orange`, localStorage `poster-ink`) applies the overrides in `INKS` (black text for bright photos, orange for photos that are bright in parts); `curTheme()` returns the theme object with those overrides and is what `render()` passes to `draw()`. Default theme is `black`.
2. Race state — `marks` (race on/off), `names` (custom race names), `times` (custom finish times), each in localStorage keyed by the activity start timestamp (`String(+date)`). Keys: `poster-races`, `poster-race-names`, `poster-race-times`. Keep these keys stable so people's saved edits keep loading.
3. ZIP reader — reads only the central directory and the needed entries via `Blob.slice`, inflates with `DecompressionStream('deflate-raw')`. ZIP64 supported.
4. Parsers — `parseGPX`, `parseTCX` (regex based, fast on big files) and `parseFIT` (binary: record msg 20, session 18, sport 12; handles compressed timestamp headers and chained FIT files).
5. `csvMeta` — reads `activities.csv`: activity type, name, date, distance (prefers the metres column), moving time (`secs`) and elapsed time (`el`). Running is decided by `RUN_RE` on the CSV type, else the file's sport.
6. `load()` — merges CSV metadata with parsed files; runs without GPS (treadmill) count in totals but get no route tile. `raceGuess` auto-marks races from names (`RACE_RE`) or a Workout Type column.
7. `draw()` — paints the poster on `#cv`, sized from `SIZES[size]`; vertical layout hangs from `T` (top, after the size's safe margin) and `B` (bottom). Sections top to bottom: title (`#title`, default "Running Recap") + year (Inter 800), first–latest run range, 4 stats (label above number), route grid with cell lines and race highlight, Race days list (`7 Jan` date · name · moving time · km; 1 column ≤4 races, else 2 columns filled top-to-bottom; up to 16 races (two even columns of 8), `maxR` 8 on Square; more than 8 races switch to compact rows; overflow shows "+N more"), Monthly mileage bars with km labels and MMM months.
8. Controls + `render()` — preview is an `<img>` from `canvas.toBlob` so phones can long-press save; the Save button downloads a PNG; the Copy button (shown when `ClipboardItem` exists) writes the PNG to the clipboard so it can be pasted into an IG Story as a sticker.

## Conventions

- Distances in metres internally, shown in km. Times in seconds; race time uses moving time (`secs`) unless the user typed one.
- Dates on the poster and in the race lists are day + short month, e.g. `7 Jan` (`dm()`, month names from `MMM`), local time. Not `d/m`: US readers took `7/1` for July 1. The race search box still accepts `17/10`.
- Values from files (activity names) are escaped with `esc()` before going into HTML.
- UI copy is English only (the Thai translation and language toggle from upstream were removed). All UI strings live in the `L.en` dictionary at the top of the script: static elements carry `data-i` (innerHTML), `data-ip` (placeholder) or `data-ia` (alt) keys; dynamic text uses `t(key, ...args)` with `{0}` placeholders, and errors are thrown as `E(key, ...args)`. `applyLang()` writes the strings into the page at startup.

## Testing

Use Playwright: open `index.html` via `file://`, `setInputFiles('#file', 'tools/export_test.zip')`, then read `#cv.toDataURL()` to inspect the poster. Check the console for errors.
