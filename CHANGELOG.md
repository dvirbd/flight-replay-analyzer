# Changelog

## v1.2.2 — Repeated waypoint after a stop (2026-10-24)

- Find a second passage of a waypoint after landing or a ground stop instead of recycling the inbound passage as the start of a new navigation.
- Preserve seamless in-flight route transitions; exclude parked time from subsequent navigation timings.
- Where the second passage cannot be determined, request manual correction rather than report a multi-hour leg.
- Add shared-waypoint stop/regression tests to GitHub Actions.


## v1.2.1 — First-open map defaults (2026-10-24)

- Default to no airplane-following and hidden waypoint names at initial load.
- Apply waypoint-name visibility consistently to the planned-route overlay as well as general reporting points.
- Preserve the manually selected follow state when importing or reloading a flight within the page.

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
