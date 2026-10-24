# Changelog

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
