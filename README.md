# Trackside

A 3D transit map for [New York](https://wilsonwu-ai.github.io/transit-live/?city=nyc) and [Toronto](https://wilsonwu-ai.github.io/transit-live/?city=toronto), inspired by [JG's Subwaze video](https://x.com/gritty_grossman/status/2135455337356366126). Independent implementation built with MapLibre GL JS, Three.js and published GTFS data.

Start with a ride in [New York](https://wilsonwu-ai.github.io/transit-live/?city=nyc&ride=1) or [Toronto](https://wilsonwu-ai.github.io/transit-live/?city=toronto&ride=1). Select the feed status at the top to replay one minute from the last snapshot.

Choose a network. Tap a vehicle for upcoming stops and **Ride along** to follow it. **Whole line** fits the route and shows other trips. Search for a stop or use **Near me** to see arrivals. Location is used in the browser. The bell opens service alerts and recent rider observations.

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
