# Trackside

A 3D transit map for [New York](https://wilsonwu-ai.github.io/transit-live/?city=nyc) and [Toronto](https://wilsonwu-ai.github.io/transit-live/?city=toronto), inspired by [JG's Subwaze video](https://x.com/gritty_grossman/status/2135455337356366126). Independent implementation built with MapLibre GL JS, Three.js and published GTFS data.

Start with a ride in [New York](https://wilsonwu-ai.github.io/transit-live/?city=nyc&ride=1) or [Toronto](https://wilsonwu-ai.github.io/transit-live/?city=toronto&ride=1). Select the feed status at the top to replay one minute from the last snapshot.

Choose a network. Tap a vehicle for upcoming stops and **Ride along** to follow it. **Whole line** fits the route and shows other trips. Search for a stop or use **Near me** to see arrivals. Location is used in the browser. The bell opens service alerts and recent rider observations.

## Data and limitations

* **GPS** uses reported coordinates, projected along route shapes between updates. **Estimated** uses station predictions and track distance. **Scheduled** uses GTFS timetables. Bus timing between the first and last stop uses a representative journey on the same route pattern.
* GitHub Pages hosts the map. GitHub Actions requests new agency snapshots every ten minutes and rebuilds the timetables daily. Scheduled jobs can run late. When a vehicle feed is over three minutes old or absent, scheduled trips are used. The status indicator and individual trip cards distinguish data sources. The schedule does not reflect live changes.
* TTC subway and NYC subway locations are estimates. PATH publishes station predictions without stable trip identifiers. PATH rides can end when predictions change. Geometries and 3D vehicle models are illustrative. This is an unofficial map. Verify your trip with the operator.
* The flag opens a prefilled GitHub issue. A signed-in GitHub user must submit the issue. Only recognized stop IDs and categories from open issues created in the last hour appear on the map. GitHub retains public issues and account names. No emergency or dispatch service monitors these reports.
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

The included read-only Worker in `scripts/relay.js` serves only the feeds listed in `src/feeds.json`. To use an independently deployed copy, set the GitHub Actions repository variable `VITE_RELAY` to its HTTPS origin without a trailing slash and run the Pages workflow. With a relay configured, the maps query it approximately every 25 seconds and Pages rebuilds daily. Leaving the variable empty uses GitHub alone.

To test the running site with local Chrome, use `node test/browser.mjs`. Set `BASE` to a different base URL ending in a slash to test that deployment. The report test inspects the prefilled link without creating an issue.
