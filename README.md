# Flight Debrief — Navigation Analyzer / תחקור טיסות

A **browser-only** aviation GPS replay and navigation-debrief application for NavAid flight plans. The UI is in Hebrew, with a map, synthetic demonstration, and local JSON/GPX imports.

**Live deployment:** https://debrief.dvirbd.com/ (access may be restricted by Cloudflare Access).

## Features

- Import GPS **JSON** or **GPX**, or use the built-in synthetic route demonstration.
- Play/scrub recordings in a bottom dock, with a **left-to-right** timeline and altitude profile.
- **Live leg timing in the player**: the currently replayed plan and leg, planned duration, full actual duration, and difference remain visible without opening the leg-detail drawer. Moving the timeline switches automatically between navigation plans (including scrubbing backwards); gaps outside plans show no active leg.
- Load **multiple NavAid navigation plan JSON files for one recording**. Each plan has its own leg and cumulative clock.
- Navigation plans are **automatically ordered by their matched GPS passage times**, regardless of the order selected or uploaded; selected plan follows its identity through sorting. Ambiguous or undetected boundaries remain available for manual passage correction.
- Plan-versus-actual leg and cumulative time comparisons using each leg's `flightSpeed`, without wind/TAS correction in the planning calculation.
- Planned GPS track overlay, waypoint passage detection (abeam/closest approach), estimated passage quality, and manual time/skip/reset controls.
- When a waypoint closes one plan and opens the next, the analyzer detects a **second passage after a landing/stop** instead of starting the next navigation at the inbound passage. Continuous in-flight turns may share a boundary; uncertain restarts require manual confirmation.
- Planned leg altitude vs **GPS altitude** only; displayed for debrief, **not** as evidence of a regulatory altitude deviation.
- Departure/arrival airport exclusion **only** when the respective first/last waypoint is identified as an aerodrome (`ARP`) in the bundled point table. This does not model CTR boundaries.
- Responsive side-by-side map and expandable leg cards; labels spread across the map at medium zoom.
- CVFR aviation chart overlays and optional Esri/Carto base maps.

## Export a navigation debrief PDF

Click **"ייצוא PDF · כל הניווטים"** to prepare a self-contained printable report for every loaded NavAid navigation plan. The generated report includes UTC passage times, whole-flight summaries, individual planned/actual leg and cumulative deltas, status/quality of waypoint passages, XTE, planned altitude vs GPS altitude, a schematic track SVG and altitude profile SVG. The report opens locally in a new browser window: **Print → Save as PDF** (on mobile, choose the browser share/print PDF option). Popups must be allowed. No PDF server, geospatial tile server, cloud file store, or JavaScript PDF dependency is used. Sharing a report shares its GPS track and coordinates; keep reports private as needed.

All displayed calendar dates and time-of-day fields are **UTC**. Flight duration numbers are intervals, not local time-of-day values.

## Deployment to Cloudflare Workers

This is a static site; there is no backend, framework or npm dependency to install.

Cloudflare Workers settings for the connected GitHub repository:

| Setting | Value |
| --- | --- |
| Build command | `node scripts/build.mjs` |
| Deploy command | `npx wrangler deploy` |
| Production branch | `main` |
| Root directory | `/` |

`wrangler.jsonc` points Worker static assets to `./dist`; the build script copies the **six runtime files only**, including `assets/debrief.js`.

To test locally: `python3 -m http.server 8000`, then visit http://localhost:8000/ . Running `node scripts/build.mjs` creates `dist/` for a deployment preview. Check with `node --test tests/*.test.mjs`.

## Recording pauses and playback

The replay slider uses an **active-GPS timeline**. A gap of **15 minutes or more between adjacent GPS samples** is automatically cut from the slider and marked with a dashed yellow break. The altitude profile uses the same compressed axis. Replay jumps to the next recorded sample without inventing positions during a stopped recorder. **Real GPS timestamps and navigation leg/cumulative timing are never changed.** Shorter gaps retain their real duration.

## Privacy and accuracy

**No personal GPS recordings are included in this repository.** The sample route is algorithmically generated over real public reporting-point coordinates to demonstrate the tool. Imported flights and navigation plans are read locally by the browser, not uploaded to an application backend. Selecting an online map provider triggers third-party tile requests (which reveal your IP and approximate displayed region).

**Do not publish this site without enabling appropriate access restrictions if you need it to remain private.** A private GitHub repository does not, by itself, make the deployed website private.

Passage times and point classification are algorithmic estimates. GPS altitude is not equivalent to a QNH-corrected altimeter indication. Airports are detected from the bundled aerodrome table; CTR exit/entry is not currently detected. **Not for operational navigation or compliance evaluation.** Chart imagery and waypoint data belong to their respective providers and may be outdated.
