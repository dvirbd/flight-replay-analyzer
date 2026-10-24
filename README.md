# Flight Debrief — Navigation Analyzer / תחקור טיסות

A **browser-only** aviation GPS replay and navigation-debrief application for NavAid flight plans. The UI is in Hebrew, with a map, synthetic demonstration, and local JSON/GPX imports.

**Live deployment:** https://debrief.dvirbd.com/ (access may be restricted by Cloudflare Access).

## Features

- Import GPS **JSON** or **GPX**, or use the built-in synthetic route demonstration.
- Play/scrub recordings in a bottom dock, with a **left-to-right** timeline and altitude profile.
- **Live leg timing in the player**: the currently replayed plan and leg, planned duration, full actual duration, and difference remain visible without opening the leg-detail drawer. Moving the timeline switches automatically between navigation plans (including scrubbing backwards); gaps outside plans show no active leg.
- Load **multiple NavAid navigation plan JSON files for one recording**. Each plan has its own leg and cumulative clock.
- When a waypoint ends an incoming plan and begins an outgoing plan, a later second passage is recognized after a ground stop; stationary time is excluded. Continuous in-flight turns may share one passage. Ambiguous departures require manual passage correction.
- Plan-versus-actual leg and cumulative time comparisons using each leg's `flightSpeed`, without wind/TAS correction in the planning calculation.
- Planned GPS track overlay, waypoint passage detection (abeam/closest approach), estimated passage quality, and manual time/skip/reset controls.
- Planned leg altitude vs **GPS altitude** only; displayed for debrief, **not** as evidence of a regulatory altitude deviation.
- Departure/arrival airport exclusion **only** when the respective first/last waypoint is identified as an aerodrome (`ARP`) in the bundled point table. This does not model CTR boundaries.
- Responsive side-by-side map and expandable leg cards; labels spread across the map at medium zoom.
- CVFR aviation chart overlays and optional Esri/Carto base maps.
- First-load defaults: **follow aircraft off** and **waypoint names off** (including planned-route labels). Both can be enabled manually; their state is maintained while changing recordings in the open page.

## Deployment to Cloudflare Workers

This is a static site; there is no backend, framework or npm dependency to install.

Cloudflare Workers settings for the connected GitHub repository:

| Setting | Value |
| --- | --- |
| Build command | `node scripts/build.mjs` |
| Deploy command | `npx wrangler deploy` |
| Production branch | `main` |
| Root directory | `/` |

`wrangler.jsonc` points Worker static assets to `./dist`; the build script copies the **five runtime files only**, including `assets/debrief.js`.

To test locally: `python3 -m http.server 8000`, then visit http://localhost:8000/ . Running `node scripts/build.mjs` creates `dist/` for a deployment preview. Check with `node --test tests/static.test.mjs`.

## Privacy and accuracy

**No personal GPS recordings are included in this repository.** The sample route is algorithmically generated over real public reporting-point coordinates to demonstrate the tool. Imported flights and navigation plans are read locally by the browser, not uploaded to an application backend. Selecting an online map provider triggers third-party tile requests (which reveal your IP and approximate displayed region).

**Do not publish this site without enabling appropriate access restrictions if you need it to remain private.** A private GitHub repository does not, by itself, make the deployed website private.

Passage times and point classification are algorithmic estimates. GPS altitude is not equivalent to a QNH-corrected altimeter indication. Airports are detected from the bundled aerodrome table; CTR exit/entry is not currently detected. **Not for operational navigation or compliance evaluation.** Chart imagery and waypoint data belong to their respective providers and may be outdated.
