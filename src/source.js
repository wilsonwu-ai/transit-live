import { decode, advisories } from "./gtfs";
import { live, scheduled, network, pathTrains, now } from "./engine";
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
async function read(name) {
  const existing = cache.get(name);
  if (existing && now() - existing.start < 18) return existing.value;
  const value = (async () => {
    const r = await fetch(
      upstream ? upstream + "/feed/" + name : "./feed/" + name,
      { cache: "no-store", signal: AbortSignal.timeout(17500) },
    );
    if (!r.ok) throw Error("feed " + r.status);
    return name === "path" ? r.json() : decode(await r.arrayBuffer());
  })().catch(() => null);
  cache.set(name, { value, start: now() });
  return value;
}
async function getData(mode) {
  const r = await fetch("./data/" + mode + ".json");
  if (!r.ok) throw Error("Missing transit data");
  return r.json();
}
export async function load(mode) {
  return network(mode, await getData(mode));
}
export async function update(net) {
  const mode = net.mode;
  const files = await Promise.all(feeds[mode].map(read));
  const fresh = files.filter(
    (f) => f?.rows?.length && Math.abs(now() - f.header.time) < 180,
  );
  const active =
    mode === "path" ? pathTrains(net, files[0] || {}) : live(net, fresh);
  const lines = new Set(active.map((v) => v.line.id));
  if (lines.size < Object.keys(net.routes).length) {
    net.timetable ??= await getData(mode + "-times");
    for (const v of scheduled(net, net.timetable))
      if (!lines.has(v.line.id)) active.push(v);
  }
  net.vehicles = active;
  net.stamp = Math.max(
    0,
    ...fresh.map((f) => f.header.time),
    ...active.map((v) => v.asof || 0),
  );
  net.live = active.filter((v) => v.asof).length;
}
export async function getAlerts(toronto) {
  const data = await read(toronto ? "talerts" : "alerts");
  return data?.header && now() - data.header.time < 7200
    ? { time: data.header.time, rows: advisories(data, now()) }
    : null;
}
