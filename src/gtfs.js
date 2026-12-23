// Minimal read-only decoder. Field numbers follow gtfs-realtime.proto.
// Unrecognized agency extensions are skipped by pbf.
import Pbf from "pbf";
const num = (p) => p.readVarint(),
  str = (p) => p.readString(),
  float = (p) => p.readFloat();
function message(schema) {
  return (p, root = false) => {
    const read = (tag, out, b) => {
      const field = schema[tag];
      if (!field) return;
      const [key, fn, many] = field;
      if (many) (out[key] ??= []).push(fn(b));
      else out[key] = fn(b);
    };
    return root ? p.readFields(read, {}) : p.readMessage(read, {});
  };
}
const trip = message({
  1: ["id", str],
  4: ["status", num],
  5: ["route", str],
  6: ["dir", num],
});
const time = message({ 2: ["time", num] });
const stop = message({
  1: ["seq", num],
  2: ["arr", time],
  3: ["dep", time],
  4: ["stop", str],
  5: ["status", num],
});
const identity = message({ 1: ["id", str], 2: ["label", str] });
const pos = message({
  1: ["lat", float],
  2: ["lon", float],
  3: ["bearing", float],
  5: ["speed", float],
});
const update = message({
  1: ["trip", trip],
  2: ["times", stop, true],
  3: ["car", identity],
  4: ["time", num],
});
const vehicle = message({
  1: ["trip", trip],
  2: ["pos", pos],
  3: ["seq", num],
  4: ["status", num],
  5: ["time", num],
  7: ["stop", str],
  8: ["car", identity],
});
const translated = message({
  1: ["texts", message({ 1: ["text", str], 2: ["lang", str] }), true],
});
const alert = message({
  1: ["periods", message({ 1: ["start", num], 2: ["end", num] }), true],
  5: [
    "targets",
    message({ 1: ["agency", str], 2: ["route", str], 5: ["stop", str] }),
    true,
  ],
  7: ["effect", num],
  10: ["headline", translated],
  11: ["body", translated],
});
const entity = message({
  1: ["id", str],
  3: ["update", update],
  4: ["vehicle", vehicle],
  5: ["alert", alert],
});
const feed = message({
  1: ["header", message({ 3: ["time", num] })],
  2: ["rows", entity, true],
});
export const decode = (buf) => feed(new Pbf(buf), true);

export function advisories(data, now) {
  const english = (x) =>
    x?.texts?.find((t) => !t.lang || t.lang === "en")?.text ||
    x?.texts?.[0]?.text ||
    "";
  const list = [];
  for (const { alert: a } of data.rows || []) {
    if (
      !a ||
      (a.periods?.length &&
        !a.periods.some(
          (p) => (!p.start || now >= p.start) && (!p.end || now < p.end),
        ))
    )
      continue;
    const title = english(a.headline),
      body = english(a.body);
    if (title || body)
      list.push({
        title: title || body,
        body: title && body !== title ? body : "",
        routes: [...new Set(a.targets?.map((t) => t.route).filter(Boolean))],
        effect: a.effect,
      });
  }
  return list.sort((a, b) => (a.effect || 10) - (b.effect || 10));
}
