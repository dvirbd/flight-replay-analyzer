# Changelog

## v1.9.0 — GPS-based navigation suggestions

- Added editable reporting-point suggestions from GPS, with editable planned groundspeed (default 90 kt), without a NavAid file.
- Recovered all directional altitude fields and source notes for 275 GIS routes from the original geodatabase.
- Generated plans use GIS geometry distances where available, flag direct fallback legs, and support the existing debrief and local bundles.
- Keep GPS gap notices within automatic calculation; repeated creation replaces current plans, and directional GIS altitude is filled when unambiguous; multiple numeric heights are inferred from the recorded leg median and labelled accordingly; missing evidence and outdated references stay unknown.
- Split suggestions at observed airport stops, retain airport endpoints and time windows, and allow editing one navigation per line; high airport overflights do not split plans.
- Expose long GPS outages with precise duration/UTC bounds; separate partial route proposals across outages without inferring a landing. Retain partial-section notices in bundles and PDF.
- Preserve repeated point visits; avoid inferring passages across missing GPS; require review before creating a plan.


## v1.8.3 — Bundled CVFR GIS with safe XTE fallback (2026-11-07)

- Ship the 275 official-reference centerlines from the user-provided CVFR2026 GIS file with every Cloudflare deployment. The public site loads the data once, with no user-provided JSON required.
- Enable vector routes, map comparison and GIS XTE by default; replace the source dropdown with a checkbox and remove verbose, duplicated settings text.
- For planned legs with no corresponding published route, report current, average and maximum XTE to the straight planned line, with an explicit source label and no red 1 km corridor warning.
- Preserve simple independent opt-out settings. Migrate pre-v1.8.3 implicit off defaults, without changing GPS recordings or waypoint passage times.
- Display GIS provenance and loading errors in the navigation panel instead of the settings menu.


## v1.8.2 — Live XTE coordinate and source consistency (2026-11-06)

- Fix live current-XTE not showing because the replay state uses `lon`, whereas the original distance function used `lng`; accept both without mutating recorded positions.
- For GPS recoveries that identify a leg spatially but not its crossing times, display current XTE while keeping unmeasurable full-leg metrics blank.
- Tag computed per-leg summaries with their calculation source and refresh when a restored or imported reference changes method.
- Align the three deviation cards under the three timing cards with identical grid sizes and two-line km/NM values; keep map sizing responsive.


## v1.8.1 — CVFR deviation calculation as optional source (2026-11-06)

- Move published-CVFR file import, map visibility, comparison overlay and restore button to Settings.
- Select normal NavAid straight-line XTE or the matching published CVFR centerline independently of map layer visibility.
- Update the ordinary current-XTE readout, per-leg average/max and printable summaries without altering times, crossings or the original GPS recording. Missing published legs remain unavailable.
- Add a compact live-leg row for current, mean and maximum deviation in km/NM, including an informational ±1 km reference range. Preserve a one-click return to legacy behavior.


## v1.8.0 — Experimental vector CVFR overlay and published-route comparison (2026-11-06)

- Add a strictly opt-in route-reference layer using the 275 geometries extracted from the user-supplied CVFR2026 File Geodatabase (converted to a local browser-importable JSON).
- Compare the current recorded GPS position to the matching published polyline for the identified active NavAid leg, rather than the closest unrelated route; show current distance and observed-sample summaries.
- Keep the original NavAid straight-line calculations, CVFR raster tiles, PDF output and GPS track unchanged. A dedicated reset button immediately disables the experiment.
- Keep the reference file on the user's device using localStorage where permitted. Detect the CVFR vector JSON through ordinary smart file drag/drop as well as the dedicated button. Display caution about current AIP/NOTAM; this tool is for post-flight review, not legal/operational determinations.


## v1.7.3 — Accurate route fitting on narrow mobile maps (2026-11-02)

- Compute map-fit zoom from the full Web Mercator track bounds at the real canvas width/height; remove the old artificial 1px projected extent.
- Fill the available map dimension while allowing slight, device-aware room for the aircraft icon and controls.
- Fit against current layout dimensions, center in the safe map region, and disable camera-follow when the user presses fit.
- Add regression checks for portrait/landscape phones, desktop, local tracks and stationary flights.


## v1.7.2 — Restore slide-out mobile tools (2026-11-02)

- Remove the compact bottom panel, which was obscured by the live-leg playback area on phones.
- Restore a dismissible right-side navigation/search/import drawer with map-first viewing by default; close by its header, backdrop or Escape.
- Preserve the mobile Safari canvas aspect-ratio fix, stable aircraft heading, replay dock, and touch pinch-to-zoom.


## v1.7.1 — Fix distorted mobile map and restore simultaneous map/tools layout (2026-11-01)

- Match the map canvas backing bitmap to its current displayed CSS rectangle on every layout size change, with ResizeObserver, visualViewport resize, and a draw-time dimension safeguard. Fixes stretched aircraft, elliptical waypoints and distorted map tiles on mobile Safari.
- Replace the exclusive offscreen tool drawer with a compact bottom sheet visible alongside the map by default. Expand it for editing, collapse it for more map area, or hide it for a full map.
- Place navigation and point search before file storage in the mobile sheet, and preserve touch pan/pinch gestures and stable aircraft headings.


## v1.7.0 — Stable on-ground aircraft heading and mobile map controls (2026-11-01)

- Stabilize the drawn aircraft orientation based on confirmed GPS displacement rather than single jittery stationary samples, deterministically for reverse/forward scrubbing and without modifying track data.
- Support two-finger pinch zoom anchored at the touch midpoint, with simultaneous pan, continuing one-finger pan after a gesture and preventing accidental waypoint selection.
- On phones, show the map by default and move the full import, navigation, search, flight stats and altitude sidebar into a dismissible drawer; keep playback accessible.
- Add regression tests for holding-position GPS jitter, genuine turns, segment boundaries, mobile UI bindings and distribution.


## v1.6.4 — MyFlightbook raw CSV import (2026-11-01)

- Import MyFlightbook CSV alongside existing GPX, GPS JSON, NavAid flight plans and debrief bundles, including mixed CSV + NavAid drops.
- Convert local DATE and TZOFFSET to UTC, pressure-altitude PALT feet to meters, retain HERROR accuracy, source SPEED and COMMENT.
- Preserve original MyFlightbook metadata and PALT source on saving and restoring local debrief bundles. Label the source altitude correctly in the player, navigation drawer and PDF output. Add syntax and synthetic regression tests, without uploading personal recordings.


## v1.6.3 — Restore continuous tracks for sparse JSON GPS logs (2026-11-01)

- Replace the fixed 10-second GPS gap cutoff with a per-recording threshold based on the median sample cadence, bounded to 20–120 seconds.
- Prevent normal 10–70 second intervals in sparse recordings from being drawn as dashed missing-data links.
- Recompute stale auto-generated gap flags from previously saved browser workspaces on reload, while retaining genuine source GPX segment boundaries.
- Preserve conservative GPS teleport filtering, 15-minute playback gap compression, UTC timing, and the optional dashed connection for genuine outages.
- Add regression coverage for sparse JSON and dense GPX recordings, stored workspaces and source segment boundaries.


## v1.6.2 — Smart drag and file import (2026-11-01)

- Identify GPS, NavAid flight-plan JSON and saved debrief bundles by content rather than extension alone.
- Accept one GPS recording plus multiple navigation plans in a single drop or file selection; load GPS first regardless of drag order.
- Route debrief bundles into the existing local workspace restore path to preserve settings and manual corrections.
- Reject bundle mixes or multiple simultaneous GPS recordings instead of silently ignoring files; add regression tests.


## v1.6.1 — Correct live navigation context after GPS gaps (2026-11-01)

- The replay live strip no longer treats a leg that crosses unrecorded GPS time as fully measured: actual leg duration and deviation become unknown until manually corrected.
- During GPS recording breaks, show a neutral no-fix state rather than stale navigation figures.
- On GPS resumption, allow guarded identification of the next planned leg from the recorded position when its corridor is distinct; otherwise show an unresolved transition, never an invented crossing time.
- Keep real UTC timestamps, user-specified waypoint overrides, and the compact time axis unchanged. Add regression tests.


## v1.6.0 — GPS gaps and extreme teleport handling (2026-11-01)

- Exclude isolated impossible GPS jumps from map, speed, distance and altitude calculations while keeping original recorded samples in the saved workspace.
- Break track, height profile and GPS crossing interpolation on gaps of 10 seconds or more; retain 15-minute compressed playback threshold.
- Optionally show a subtle dashed line between valid endpoints; the line does not imply a measured flight path.
- Keep changes silent without any invented GPS-accuracy score; add regression tests.


## v1.5.3 — Shared waypoint editing and replay seek lock (2026-10-26)

- Add a two-step manual waypoint-time picker: arm a specific point, scrub freely while its navigation stays selected, then confirm or cancel.
- At identical adjacent plan endpoints (for example AFULA), explicitly distinguish linked passage times from independently timed repeated passages.
- When linked, a manual time correction updates both plans; when separated, it changes only the chosen plan, allowing an intentional unassigned gap.
- Preserve boundary linkage choices in local workspaces and exported debrief bundles. Show waypoint distance during manual correction and warn on unusually distant selections.
- Add browser-flow and regression checks for linked and separate timing changes.


## v1.5.2 — Seamless GPS trail during fast scrubbing (2026-10-26)

- Paint newly appended trail outlines behind all colored trail pixels instead of over the already-painted prefix. Eliminates dark cross-track seams on fast seeks without invalidating the incremental path cache.
- Add a regression check for the compositing order and verify repeated forward/backward scrubbing in a browser.


## v1.5.1 — Replay performance optimization (2026-10-26)

- Cache the recorded GPS path as transparent canvas layers. Forward playback paints only new segments; reverse seeks rebuild the prefix when needed.
- Reuse padded backing canvases while following or panning, avoiding excessive bitmap allocation and redrawing.
- Cache the altitude profile and redraw only its time marker on each seek.
- Reuse the UTC time formatter instead of allocating a formatter on every frame.
- Keep original GPS timestamps, manual corrections, navigation matching, and saved local workspaces unchanged.


## v1.5.0 — Local debrief library & session recovery (2026-10-26)

- Persist the last viewed GPS track, NavAid plans, manual waypoint corrections, selected flight time and map settings in browser IndexedDB; restore on next visit to the same browser/origin.
- Save named, independent debrief sessions; reopen, update, duplicate or delete.
- Export/import a portable `.debrief.json` containing the full editable GPS and navigation plans. No backend upload.
- Mirror visual preferences to localStorage and warn about browser data eviction / sensitive exports.


## v1.4.0 — Export shareable PDF and use UTC everywhere (2026-10-24)

- Add local browser print-to-PDF report for all currently loaded navigation plans; no upload or third-party PDF service.
- Include per-leg / cumulative planned vs actual, waypoint detection confidence, XTE, point distance, GPS and planned altitudes, schematic route and altitude profile graphics.
- Format both the replay clock and the date-of-flight using UTC and visibly label UTC throughout report and app.
- Keep manual waypoint corrections and GPS time-gap compression unchanged in timing computations.


## v1.3.1 — Automatic GPS-based flight-plan sequencing (2026-10-24)

- Identify NavAid navigation plan order from actual GPS waypoint passage times, not file upload order.
- Independently match each route before chronological sorting, then re-run sequential matching to handle shared waypoints and long ground stops correctly.
- Keep the selected plan stable after automatic reordering; the replay slider automatically switches between plans in the correct sequence.
- Drop built-in synthetic navigation plans when the first real GPS or planning file is loaded, avoiding demo data contaminating a real debrief.
- Add regression coverage for arbitrary upload order and plan selection (user GPS fixture tested locally, not committed).

## v1.3.0 — Compressed GPS playback timeline (2026-10-24)

- Automatically remove GPS sample gaps of **15 minutes or longer** from playback and slider time.
- Indicate each removed pause with a dashed marker on the timeline and GPS altitude profile, plus an accessible pause summary.
- Seek/scrub and playback jump directly from the last recorded position before a pause to the first position after it.
- Preserve raw GPS timestamps and use them unchanged for navigation-leg and cumulative timing.
- Avoid inventing interpolated GPS motion, connecting track lines, or waypoint crossings across a large recording gap.


## v1.2.2 — Shared waypoint after a ground stop (2026-10-24)

- Fix reusing the inbound passage time as the start of an outbound navigation after landing and a prolonged stop.
- Seek a distinct departure-side revisit after leaving the waypoint area, and preserve continuous airborne turns without stop.
- If a new passage cannot be identified after a stop, mark the start as unconfirmed for manual correction rather than including ground time.
- Add regression tests for two-hour stops, seamless turns, and stops after the next waypoint.

## v1.2.0 — Live leg timing in the player (2026-10-24)

- Keep planned, actual and difference times of the currently replayed leg visible above the playback controls, even while the detailed leg drawer is closed.
- Automatically switch the selected navigation plan and highlighted route when the timeline enters another plan, forward or backward.
- Treat shared plan boundaries as the start of the next plan, avoid inventing a leg between plans, and display merged legs when intermediate points were skipped.
- Selecting a plan manually seeks to its first measured waypoint to keep replay and debrief synchronized.
- Preserve local-only data import; no user recordings are published.

## v1.1.0 — Navigation debrief and UX (2026-10-24)

- Add support for **multiple NavAid navigation plans per GPS recording**.
- Detect plan waypoint passage and calculate leg/cumulative planned versus actual times, waypoint misses, lateral deviation, and GPS-versus-planned altitude.
- Add manual passage correction, skip and reset, with cumulative timing continuing through missed waypoints.
- Automatically exclude aerodrome endpoints when identified as `ARP` in the waypoint table, while retaining those points on the map.
- Keep the map visible beside compact expandable leg cards; move replay controls to a bottom dock.
- Align time-card columns as **planned → actual → difference**, and show leg times above cumulative times.
- Fix waypoint-label distribution at medium zoom and make the replay timeline left-to-right.
- Replace the unrelated starter track with an entirely **synthetic recording** following two NavAid example navigation routes.
- Add the debrief script to the Cloudflare static build allowlist and expand CI checks.

## v1.0.0 — Universal GPS replay

- Add generic NavAid JSON and GPX imports.
- Provide a browser-based replay map, GPS altitude coloring, waypoint search and aviation chart overlays.
