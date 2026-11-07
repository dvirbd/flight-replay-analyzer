# Flight Debrief — Navigation Analyzer / תחקור טיסות

A **browser-only** aviation GPS replay and navigation-debrief application for NavAid flight plans. The UI is in Hebrew, with a map, synthetic demonstration, and local JSON/GPX imports.

**Live deployment:** https://debrief.dvirbd.com/ (access may be restricted by Cloudflare Access).

## Features

- **Bundled CVFR GIS by default:** the site ships with all 275 published centerlines from the supplied CVFR2026 dataset. Vector overlay, comparison marker and GIS-based XTE are enabled by default; three independent checkboxes in Settings toggle them. When a planned NavAid leg lacks a published centerline, straight-line XTE is still shown **without** red 1 km corridor warnings. Disable GIS XTE to restore the legacy method without altering GPS or passage times.
- **Dual-unit XTE strip:** current, mean and maximum leg deviation in km and NM. The 1 km reference highlight applies only to matched GIS segments and is informational, not regulatory; unmatched or user-defined legs retain ordinary straight-line metrics.

- **Precise fit-to-route:** the fit button uses the full projected GPS track bounds and the actual canvas viewport, with slight mobile-safe margins around the aircraft and map controls, and without the former arbitrary 1px geographic minimum.

- **Stationary aircraft icon:** deterministic course display based on sustained movement, avoiding random turning during GPS position jitter at holding points, taxi stops and parking.
- **Mobile slide-out tools:** the map and the live-leg playback panel are unobstructed by default. Open the right-hand drawer for navigation debrief, point search, importing, stats and saved flights; close it from the header or by tapping outside. One-finger pan and two-finger anchored pinch zoom work directly on the canvas, which stays correctly sized on mobile Safari.

- Direct MyFlightbook raw CSV import by drag/drop or file selection alongside existing GPX, GPS JSON, NavAid plans and saved bundles. Converts `DATE + TZOFFSET` to UTC and `PALT` feet to internal meters, retaining `HERROR`, source speed and comments in the local workspace. CSV altitude is labeled PALT.

- Smart browser-local drag/drop: identify NavAid JSON, GPS GPX/JSON and exported `.debrief.json` workspaces by file content; one GPS + several plans can be selected in any order, while complete bundles restore GPS, plans and manual passage corrections.

- **Gap-aware live navigation:** a missing GPS interval is not a measured leg; the player displays an unknown interval and can recover a plausible planned leg from the actual GPS position after reception returns. Ambiguous returns stay unresolved. Manual waypoint corrections still take precedence.

- Import GPS **JSON** or **GPX**, or use the built-in synthetic route demonstration.
- Detect GPS recording gaps **relative to the actual sample cadence** (20–120 second threshold). This keeps sparse JSON logs continuous without changing the treatment of long GPX outages. On reload, re-evaluate old locally stored inferred gap flags.
- Suppress only unmistakable isolated GPS teleports. Break map and debrief data across missing-recording intervals without imputing a track; show an optional dashed connection between valid endpoints. Do not invent GPS accuracy ratings. Originals are retained in local workspaces when points were excluded.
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

## Navigation debrief without NavAid

After importing GPS, open **חשב נתיב אוטומטי מה־GPS** in the navigation panel. Press **זהה נקודות מההקלטה**, review/edit the reporting-point codes in order (one navigation per line), set planned **groundspeed in knots** (90 by default), then press **צור תוכנית לתחקור**. The entered speed applies to all legs. Creating automatic plans replaces the current plan list. Planned altitude uses the source GIS directional fields (N_A/S_A or W_Alt/E_Alt) when exactly one axis and a single numeric altitude are available. Direction comes from the named endpoints, independent of geometry storage orientation. For multiple numeric heights in the selected direction, the closest to the recorded leg altitude median is inferred and labelled as based on actual flight, with at least three altitude samples in a measured, gap-free leg. Ties, missing evidence, conflicting axes and explicitly outdated values remain unknown; LowerALT is never substituted for directional altitude. These are source-file reference values. Detected airport stops split separate navigations automatically. You can edit the suggested line breaks before creating the plans.

The suggested sequence uses closest approaches within 0.8 NM of known reporting points, preserves return visits and checks direct GIS connectivity. Airport arrivals/departures are included as context at plan endpoints and excluded from measured navigation legs. Stops within 0.9 NM are identified from at least 20 seconds of continuous movement below 25 kt, calculated from GPS coordinates. Stops split the suggestion into separate navigations; proximity or a high overflight alone does not. Low approaches are flagged only where the recording supplies a ground-altitude reference for the same airport and shows descent/climb near it. It does not fill missing graph nodes or interpolate across explicit GPS cuts, poor-accuracy samples or intervals over 60 seconds. Ambiguous nearby visits and missing GIS connections are flagged for review. The sequence reflects observed flight, so review it against your intended route before using it as the planned baseline; missed planned points can be inserted manually.

Outages of **5 minutes or longer** are shown as explicit discontinuities with exact duration and UTC bounds, even before generating a route. Suggestions are split into **partial recorded sections** on either side. The outage does not establish that a landing occurred or how many navigations took place; no airport or missing waypoint is invented. Partial-section metadata and time windows survive bundle storage and appear in the debrief and PDF. Brief GPS breaks still prevent interpolated passages, but do not imply a separate navigation.

Planned distances use GIS centerline geometry when available and direct point-to-point distance otherwise. Planned times use the speed you enter, never measured GPS speed. Generated plans retain their GPS time windows so repeated reporting-point visits are matched to the correct navigation after saving/restoring. They support the normal debrief, manual passage corrections, PDF reports and bundle save/restore. Existing NavAid imports retain their original distance calculation.

## Local flight library, autosave and portable bundles

The **"התחקירים שלי"** panel stores complete debrief workspaces locally, using **IndexedDB** (flight GPS points, all NavAid route plans, and manual waypoint fixes). Each named entry is independent. Click **שמור בספרייה** to create/update a named workspace, **שמור כחדש** to create another copy, or choose a workspace and press **פתח** to restore it. Named workspaces are snapshots; future edits update the **last-opened** automatic recovery slot, while the named copy changes only when you press Save again.

The **last-opened workspace** is automatically restored when the application is reopened in the *same browser profile at the same web origin* (for example `https://debrief.dvirbd.com`). Display preferences are stored separately in `localStorage` for this browser and are never restored from a debrief bundle, including older bundles. The **ייצוא חבילה** button downloads a single `.debrief.json` with the GPS recording, navigation plans, and overrides; **טעינת חבילה** can import it on another device/browser. This bundle is **not the PDF report**; it contains editable source data and exact positions.

**Privacy and backup:** nothing is uploaded to Cloudflare, GitHub or an analytics provider by the local library. Browser data may be cleared, evicted, or unavailable in Private/Incognito mode; changing browser, profile, origin or device does **not** transfer the library automatically. Export JSON backups for important flights. The bundle contains personal location history; handle it as sensitive data. Cloudflare Access restricts site access but does not encrypt local files you explicitly export.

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

`wrangler.jsonc` points Worker static assets to `./dist`; the build script copies only public static runtime files, including `assets/debrief.js`, `assets/report.js`, and `assets/storage.js`.

To test locally: `python3 -m http.server 8000`, then visit http://localhost:8000/ . Running `node scripts/build.mjs` creates `dist/` for a deployment preview. Check with `node --test tests/*.test.mjs`.

## Recording pauses and playback

The replay slider uses an **active-GPS timeline**. A gap of **15 minutes or more between adjacent GPS samples** is automatically cut from the slider and marked with a dashed yellow break. The altitude profile uses the same compressed axis. Replay jumps to the next recorded sample without inventing positions during a stopped recorder. **Real GPS timestamps and navigation leg/cumulative timing are never changed.** Shorter gaps retain their real duration.

## Privacy and accuracy

**No personal GPS recordings are included in this repository.** The sample route is algorithmically generated over real public reporting-point coordinates to demonstrate the tool. Imported flights and navigation plans are read locally by the browser, not uploaded to an application backend. Selecting an online map provider triggers third-party tile requests (which reveal your IP and approximate displayed region).

**Do not publish this site without enabling appropriate access restrictions if you need it to remain private.** A private GitHub repository does not, by itself, make the deployed website private.

Passage times and point classification are algorithmic estimates. GPS altitude is not equivalent to a QNH-corrected altimeter indication. Airports are detected from the bundled aerodrome table; CTR exit/entry is not currently detected. **Not for operational navigation or compliance evaluation.** Chart imagery and waypoint data belong to their respective providers and may be outdated.

## Performance on long recordings

The GPS trail is drawn incrementally into cached canvas layers, and the static altitude profile is cached separately. This avoids re-rendering the full prefix on every replay tick. Viewport changes and backward seeks can still require rebuilding a layer, but routine scrubbing and playback scale to longer tracks. This optimization does not change the stored GPS points or navigation timing logic.

### Manual corrections at shared navigation waypoints

When the same waypoint ends one plan and starts another (e.g., AFULA), open a point and choose **"בחר זמן בנגן"**. The navigation is pinned while you scrub; confirm the UTC time with **"קבע זמן"** or cancel. By default, a single shared crossing is linked between both plans and editing it updates both. Use **"נתק חליפות"** if the pilot passed the waypoint at two separate times, such as after holding or returning to it. A separated boundary keeps independent times, including any gap. The linkage choice and manual corrections persist in the locally saved workspace.
