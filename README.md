# Trackside

A 3D transit map for [New York](https://wilsonwu-ai.github.io/transit-live/?city=nyc) and [Toronto](https://wilsonwu-ai.github.io/transit-live/?city=toronto), inspired by [JG's Subwaze video](https://x.com/gritty_grossman/status/2135455337356366126). Independent implementation built with MapLibre GL JS, Three.js and published GTFS data.

Start with a ride in [New York](https://wilsonwu-ai.github.io/transit-live/?city=nyc&ride=1) or [Toronto](https://wilsonwu-ai.github.io/transit-live/?city=toronto&ride=1). Select the feed status at the top to replay one minute from the last snapshot.

Choose a network. Tap a vehicle for upcoming stops and **Ride along** to follow it. **Whole line** fits the route and shows other trips. Search for a stop or use **Near me** to see arrivals. Location is used in the browser. The bell opens service alerts and recent rider observations.

## Toronto City 3D

Open **City 3D** from the [TTC map](https://wilsonwu-ai.github.io/transit-live/?city=toronto) or start at the [skyline](https://wilsonwu-ai.github.io/transit-live/?city=toronto&view=3d), [Union Station at golden hour](https://wilsonwu-ai.github.io/transit-live/?city=toronto&view=3d&place=union&light=golden) or [CN Tower plaza](https://wilsonwu-ai.github.io/transit-live/?city=toronto&view=3d&place=plaza). This original Three.js model takes inspiration from [Div’s Toronto Explorer](https://x.com/div8k/status/2135876050848530511). Landmark references include the [City’s Union Station history](https://www.toronto.ca/services-payments/venues-facilities-bookings/booking-city-facilities/union-station/history-of-union-station/) and the [CN Tower fact sheet](https://www.cntower.ca/media/2226/download).

* **Go to** opens six viewpoints. Drag to orbit in Fly or turn in Walk. Move with the on-screen arrows, WASD, arrow keys, scroll or pinch. Q and E change flight altitude. The URL remembers the chosen viewpoint and lighting.
* The **TTC** toggle shows or hides moving streetcars and the station and trip links in Fly. Station links open the TTC arrival and report panel. Streetcar links open trip details when the trip is still active. A clock marks timetable estimates.
* The model covers downtown. It uses simplified roof levels, synthetic façades, illustrative lighting and approximate landmark geometry. The scene is for exploring, with no routing or guarantee that walking paths are accessible. It requires WebGL 2 and a browser with gzip DecompressionStream support.

### Drive and Bike

[Drive King Street West](https://wilsonwu-ai.github.io/transit-live/?city=toronto&view=3d&vehicle=coupe&street=king&light=golden) · [Ride through Roundhouse Park](https://wilsonwu-ai.github.io/transit-live/?city=toronto&view=3d&vehicle=bike&street=park&weather=fall) · [Try the driver's view on a rainy night](https://wilsonwu-ai.github.io/transit-live/?city=toronto&view=3d&vehicle=taxi&street=yonge&light=night&camera=cab&weather=rain)

Trackside's original vehicles and driving mechanics are inspired by the [Toronto Simulator driving and cycling video](https://x.com/thirdchillest/status/2136312669745651720). Choose **Drive** or **Bike** in City 3D. Tap an ambient vehicle to take it over, or choose the coupe, taxi, pickup, patrol SUV, city bus or bike in **Vehicles**. **Go to** changes your starting location. The URL shares your starting street, vehicle, camera, weather and lighting. The speed display uses km/h.

* Hold W or Up to accelerate. S or Down brakes and reverses. Steer with A and D or Left and Right. Space brakes. Touchscreens support steering and accelerating together.
* C cycles through Chase, First person and Wide. Drag to look around. R returns you to the start. Choose Walk to get out, or Fly to see the city from above.
* Switch between summer, spring, autumn, snow and rain. Weather changes trees, road surfaces and traction. On the mini-map, red markers represent the existing streetcar estimates, including timetable fallback. Ordinary road traffic and the drivable city bus are simulated.
* Street names and road geometry come from Toronto Centreline. The vehicle simulation simplifies travel lanes, intersections, elevated roads and obstacles. The Roundhouse Park cycling path, roadside furniture and storefronts are illustrative. Do not use the simulation for navigation.

Run `BASE=http://localhost:5173/ node test/drive-browser.mjs` to check desktop keyboard and mobile touch controls, vehicle switching, cameras, weather and returning to Walk and Fly.

### Toronto geography

Contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). The precomputed files under `public/toronto/` are loaded only in City 3D. To regenerate them, use Python 3.12 with NumPy, Shapely 2.1 and GDAL with OpenFileGDB support. Run `python3 scripts/toronto.py INPUT_DIRECTORY` with the following five City downloads in that directory.

* [3D Massing](https://open.toronto.ca/dataset/3d-massing/) as the extracted 2026 Multipatch `.gdb` directory.
* [Toronto Centreline](https://open.toronto.ca/dataset/toronto-centreline-tcl/) version 2 in EPSG 4326 as `roads.csv`.
* [Street Tree Data](https://open.toronto.ca/dataset/street-tree-data/) in EPSG 4326 as `trees.csv`.
* [Green Spaces](https://open.toronto.ca/dataset/green-spaces/) in EPSG 4326 as `parks.geojson`.
* [Waterbodies and Rivers](https://open.toronto.ca/dataset/topographic-mapping-waterbodies-and-rivers/) Water Body in EPSG 4326 as `lake.geojson`.

Run `BASE=http://localhost:5173/ node test/toronto-browser.mjs` to check the TTC handoff, lighting, landmarks and controls in Chrome on desktop and emulated mobile.

## Underground

[New York network](https://wilsonwu-ai.github.io/transit-live/?city=nyc&underground=1) · [Ride in New York](https://wilsonwu-ai.github.io/transit-live/?city=nyc&underground=1&ride=1) · [Toronto network](https://wilsonwu-ai.github.io/transit-live/?city=toronto&underground=1) · [Ride in Toronto](https://wilsonwu-ai.github.io/transit-live/?city=toronto&underground=1&ride=1)

Tap a moving light to follow a train, or enter from the street map with **Follow underground**. A short-lived handoff in session storage keeps the current transit snapshot available during the page switch. Use **View** to cycle through Chase, Side, Cab and Skyline. Drag the train view to orbit, scroll to zoom or tap **Watch** for an automatic tour. Tap the destination for upcoming stops and reports. The X returns to the network.

The original night map and 3D models were inspired by [Jake’s NYC Underground](https://jakerome.me/underground) and [his video](https://x.com/jake_baked_cake/status/2135429538020557126). The ride uses a Three.js cutaway with local street and building geometry from OpenFreeMap, an illustrative train, nearby tracks and other trips. Scene transition and framing techniques draw on [Amir Mušić’s Veyra](https://github.com/amirmushichge/veyra-interactive-car). The count reflects the trips currently displayed, including any schedule estimates.

The vertical profile is illustrative. The renderer smooths relative track levels from OpenStreetMap and uses [MTA station structure types](https://data.ny.gov/Transportation/MTA-Subway-Stations/39hk-dx4f) for New York gaps. Multiple lines may share one grid cell. Depths, track spacing, platforms, consist lengths, tunnel design and lighting are visual approximations. The application does not measure train depth or reproduce individual stations.

### Structure data

The OpenStreetMap track grid in `src/structures.json` is derived from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). It contains 40 m grid cells keyed by relative level, plus a separate MTA structure lookup. The snapshot can be regenerated offline with `python3 scripts/structures.py INPUT_DIRECTORY` from these files.

* `nyc.json` and `toronto.json` are Overpass JSON exports of railway ways using `out geom`. The New York selection covers `railway=subway` within `40.485,-74.27,40.92,-73.69`. Toronto covers `railway=subway` and `railway=light_rail` within `43.59,-79.65,43.82,-79.21`.
* `stations.json` is the [MTA Subway Stations JSON export](https://data.ny.gov/resource/39hk-dx4f.json?$limit=1000).

Use `BASE=http://localhost:5173/ node test/underground-browser.mjs` to check the street map handoff, cameras, report form, search, Watch and navigation with Chrome. Adjust the port to match Vite.

## Rider reports

Open the report picker in [New York](https://wilsonwu-ai.github.io/transit-live/?city=nyc&reports=1) or [Toronto](https://wilsonwu-ai.github.io/transit-live/?city=toronto&reports=1). The design draws on [Subwaze Reports](https://x.com/gritty_grossman/status/2135376893062828216).

* Choose **Report** on a trip or **Report at this stop** on a station. Pick a category, then tap a location to post. **Undo** and **Remove** let you retract your own reports from the same browser. Expand the trip panel to see the remaining stops.
* The live feed shows up to 150 recent reports per city. Reports clear after 30 minutes. **Still there** restarts the clock. Two or more **Gone** votes clear a report when they outnumber confirmations. Each anonymous account can vote once per report and cannot vote on its own report. Votes are community feedback. They do not verify identity, location or accuracy.
* Trip reports follow the selected feed or timetable trip. The vehicle can be uncertain, especially for scheduled and PATH trips. When a trip drops out of the feed, the bell can still show the nearest stop recorded when it was reported. Replay disables posting on historical trips and stops.
* Reports are public. Firebase assigns a random account ID to the browser on the first post or vote. Clearing site data can prevent you from removing a report. Records include category, network, stop, trip reference, route, source, section, timestamps, votes and anonymous IDs. The report form does not collect free text, names, photos or GPS coordinates. IDs can link activity across reports. Firestore restricts public reads to 45 minutes from the last confirmation. Expiry on the map does not delete stored records. Project administrators can access retained data.
* Reports do not reach emergency services or transit staff. For urgent help call 911. See [TTC](https://www.ttc.ca/riding-the-ttc/Students), [MTA](https://www.mta.info/document/76901) and [PATH](https://www.panynj.gov/path/en/rider-info/safety.html) guidance.

## Data and limitations

* **GPS** uses reported coordinates, projected along route shapes between updates. **Estimated** uses station predictions and track distance. **Scheduled** uses GTFS timetables. Bus timing between the first and last stop uses a representative journey on the same route pattern.
* GitHub Pages hosts the map. GitHub Actions requests new agency snapshots every ten minutes and rebuilds the timetables daily. Scheduled jobs can run late. When a vehicle feed is over three minutes old or absent, scheduled trips are used. The status indicator and individual trip cards distinguish data sources. The schedule does not reflect live changes.
* TTC subway and NYC subway locations are estimates. PATH publishes station predictions without stable trip identifiers. PATH rides can end when predictions change. Geometries and 3D vehicle models are illustrative. This is an unofficial map. Verify your trip with the operator.
* New York data was obtained from the [MTA](https://www.mta.info/developers) and cached separately. See [MTA terms](https://www.mta.info/developers/terms-and-conditions). PATH data comes from the [Port Authority](https://www.panynj.gov/path/en/index.html). When the [current timetable](https://www.panynj.gov/content/dam/path/gtfs/PATH_GTFS.zip) omits geometry, the map uses track shapes from the [older Port Authority GTFS](https://rapid.nationalrtap.org/GTFSFileManagement/UserUploadFiles/14843/PATHGTFS.zip).
* Toronto contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). See [merged TTC schedules](https://open.toronto.ca/dataset/merged-gtfs-ttc-routes-and-schedules/) and [TTC real-time feeds](https://gtfsrt.ttc.ca/).
* Base map by [OpenFreeMap](https://openfreemap.org) and [OpenMapTiles](https://openmaptiles.org), with [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Icons by Lucide. Type by DM Sans and Space Grotesk.

## Develop

Use Node 22+, Python 3.10+ and curl. Run the following commands from the project directory.

```sh
npm ci
npm run data
npm test
npm run dev
```

The data compiler stores source archives in the ignored .cache directory. Use a new GTFS_DIR to redownload all feeds. The Vite server handles development feed requests and limits them to the predefined agency endpoints. It polls the selected mode about every 25 seconds.

For a static deployment run `npm run build` then `node scripts/snapshot.mjs` and serve dist over HTTP. The included Actions workflow publishes that directory via GitHub Pages.

## Optional edge cache

The included read-only Worker in `scripts/relay.js` serves only the feeds listed in `src/feeds.json`. To use an independently deployed copy, set the GitHub Actions repository variable `VITE_RELAY` to its HTTPS origin without a trailing slash and run the Pages workflow. With a relay configured, the maps query it approximately every 25 seconds and Pages rebuilds daily. Leaving the variable empty uses GitHub snapshots for vehicle and agency feeds. Rider reports sync independently.

To test the running site with local Chrome, use `node test/browser.mjs`. Set `BASE` to a different base URL ending in a slash to test that deployment. The browser smoke test checks the reporting UI without sending a report.

## Running the report service

The map on Pages connects directly to Firebase Authentication and Cloud Firestore. The project uses anonymous sign-in and a Firestore database with the rules in `firestore.rules`. For a separate deployment, replace the web app identifiers in `src/firebase-public.json` and set `VITE_FIREBASE_API_KEY` in the repository Actions secrets. This browser key is included in the compiled app. Database rules enforce permissions. Never supply a service account key. Deploy rule changes separately using `firebase deploy --only firestore:rules --project YOUR_PROJECT`.

Use the local emulators to test both sides of a report. With the Firebase CLI and Java 21 installed, open three terminals in the project directory and run these commands in order.

1. `firebase emulators:start --only firestore,auth --project demo-trackside`
2. `VITE_EMULATORS=1 npm run dev -- --port 5291 --strictPort`
3. `node test/report-rules.mjs && node test/reports-browser.mjs`

The rules test clears the demo database. The two-browser test blocks requests to production Firebase services and exercises posting, confirming, refuting and removing reports in both cities.
