import { decode, advisories } from "./gtfs";
import { live, scheduled, network, pathTrains, now } from "./engine";
import pathTracks from "./path-tracks.json";
const upstream = import.meta.env.VITE_RELAY || "";
export const feeds = {
  subway: ["subway", "ace", "bdfm", "nqrw", "jz", "l", "g", "si"],
  ttc: ["toronto"],
  streetcar: ["vehicles", "trips"],
  ttcbus: ["vehicles", "trips"],
  bus: ["bus", "busTrips"],
  path: ["path"],
  lirr: ["lirr"],
  mnr: ["mnr"],
};
const cache = new Map();
const staticSite = import.meta.env.PROD && !upstream;
let stampPromise,
  checked = 0;
async function version() {
  if (!staticSite) return Math.floor(now() / 20);
  if (!stampPromise || now() - checked > 22) {
    checked = now();
    stampPromise = fetch("./feed/stamp.json", {
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
    })
      .then((r) => r.json())
      .then((data) => data.at)
      .catch(() => Math.floor(now() / 60));
  }
  return stampPromise;
}
async function read(name) {
  const start = await version(),
    existing = cache.get(name);
  if (existing && start === existing.start) return existing.value;
  const value = (async () => {
    const r = await fetch(
      upstream ? upstream + "/feed/" + name : "./feed/" + name,
      { cache: "no-store", signal: AbortSignal.timeout(17500) },
    );
    if (!r.ok) throw Error("feed " + r.status);
    if (name === "path") return r.json();
    const feed = decode(await r.arrayBuffer());
    if (name === "toronto" && !feed.rows?.length && !staticSite) {
      await new Promise((resolve) => setTimeout(resolve, 1250));
      const retry = await fetch(r.url, {
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      });
      if (retry.ok) return decode(await retry.arrayBuffer());
    }
    return feed;
  })().catch(() => null);
  cache.set(name, { value, start });
  return value;
}
async function getData(mode) {
  const r = await fetch("./data/" + mode + ".json");
  if (!r.ok) throw Error("Missing transit data");
  return r.json();
}
export async function load(mode) {
  const data = await getData(mode);
  // The current PATH timetable omits shapes. Use route tracks from its earlier public archive.
  if (mode === "path")
    for (const p of data.patterns)
      if (!data.shapes[p.g]?.length) {
        p.g = "PATH-" + p.r;
        data.shapes[p.g] = pathTracks[p.r];
      }
  return network(mode, data);
}
// A trip deep link can otherwise lose its train between two requests, for
// example when a feed switches between live observations and a timetable.
const handoff = "trackside:underground";
export function saveRide(net, trip) {
  try {
    sessionStorage.setItem(
      handoff,
      JSON.stringify({ trip, mode: net.mode, at: now(), files: net.files }),
    );
  } catch {
    /* Storage can be disabled or full. Fetch fresh feeds instead. */
  }
}
export function takeRide(net, trip) {
  if (!trip) return;
  try {
    const data = JSON.parse(sessionStorage.getItem(handoff));
    sessionStorage.removeItem(handoff);
    if (
      data &&
      data.trip === trip &&
      net.mode === data.mode &&
      Math.abs(now() - data.at) < 20 &&
      Array.isArray(data.files) &&
      data.files.length === feeds[net.mode].length
    ) {
      net.handoff = data.files;
    }
  } catch {
    /* No usable handoff. */
  }
}
export async function update(net, replay = false) {
  const mode = net.mode;
  const files =
    replay && net.files
      ? net.files
      : (net.handoff ?? (await Promise.all(feeds[mode].map(read))));
  delete net.handoff;
  net.files = files;
  const pathTimes =
    files[0]?.results?.flatMap((r) =>
      r.destinations.flatMap((d) =>
        d.messages
          .map((m) => Date.parse(m.lastUpdated) / 1000)
          .filter(Number.isFinite),
      ),
    ) || [];
  net.snapshot = Math.max(
    0,
    ...pathTimes,
    ...files.map((f) => (f?.rows?.length ? f.header.time : 0)),
  );
  const at = replay ? net.snapshot : now();
  const fresh = files.filter(
    (f) => f?.rows?.length && Math.abs(at - f.header.time) < 180,
  );
  const active =
    mode === "path"
      ? pathTrains(net, files[0] || {}, at)
      : live(net, fresh, at);
  const lines = new Set(active.map((v) => v.line.id));
  if (lines.size < Object.keys(net.routes).length) {
    net.timetable ??= await getData(mode + "-times");
    for (const v of scheduled(net, net.timetable, at))
      if (!lines.has(v.line.id)) active.push(v);
  }
  net.vehicles = active;
  net.replay = replay ? now() - at : 0;
  net.stamp = Math.max(
    0,
    ...fresh.map((f) => f.header.time),
    ...(mode === "path" ? active.map((v) => v.asof || 0) : []),
  );
  net.live = active.filter((v) => v.asof).length;
}
export async function getAlerts(toronto) {
  const data = await read(toronto ? "talerts" : "alerts");
  return data?.header && now() - data.header.time < 7200
    ? { time: data.header.time, rows: advisories(data, now()) }
    : null;
}
