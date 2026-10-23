# Flight Replay Analyzer / תחקור טיסות

A simple browser-based tool for replaying recorded GPS flights, with aviation charts and altitude-coloured trails.

**[Open the app](./index.html)** by opening `index.html` in Chrome or Edge. Alternatively host these files on a static server or GitHub Pages.

## What it does

- Import a NavAid GPS recording in **JSON** or a standard **GPX** track/route (drag and drop supported).
- Play/pause, scrub the timeline, change replay speed, and follow the aircraft.
- View altitude, estimated groundspeed, distance, and an altitude profile.
- Colour the flown track by GPS altitude, with a per-flight legend.
- Show Israeli CVFR reporting points and search by Hebrew name or ICAO waypoint code.
- Choose an Esri/Carto base map and optional CVFR / Navigation / Low Altitude / Helicopters overlay, with opacity and quality controls.
- For a non-Israeli route, turn off the Israeli aviation chart automatically.

## Privacy

The initial example is **entirely synthetic**. No personal recordings are stored in this repository.

Flight files are opened locally by your browser. They are not uploaded to an application backend. **Map providers still receive tile requests (including IP address and approximate map area)** when online maps are selected. Do not commit personal GPX/JSON logs to a public repository unless you mean to publish those flights.

## Using locally

Open `index.html` directly. No package installation, compilation, API key, or third-party JavaScript CDN is required. Internet is needed for ordinary or aviation map tiles.

A local development server also works:

```bash
python3 -m http.server 8000
# visit http://localhost:8000/
```

## Code structure

```
index.html                 UI layout
assets/styles.css          UI styles
assets/app.js              replay, rendering, loading JSON/GPX, map tiles
assets/cvfr-points.js      reporting-point reference locations
docs/DEPLOY.md             GitHub Pages and repository setup
CHANGELOG.md               version history
```

## Development / versioning

Version `1.0.0` is the first generic reusable edition of the analyzer. Use branches and pull requests for changes, and tag releases (`v1.0.1`, `v1.1.0`, etc.) once reviewed. Verify locally with:

```bash
node --check assets/app.js
node --check assets/cvfr-points.js
```

## Data and legal

Not certified for flight planning or operational navigation. GPS altitude is not automatically equivalent to indicated altitude. Charts and tile data retain their own copyrights/terms: CAAI / flight-maps.com / NavAid tile mirror, Esri, Carto and OpenStreetMap contributors. Verify current AIP/NOTAMs for real operations.

Code is provided as-is for analysis and illustration. The bundled CVFR point locations were extracted from public aviation chart materials; they are not warranted up-to-date.