export const now = () => Date.now() / 1000;
export const viewTime = (net) => now() - (net?.replay || 0);
export const clip = (x, min, max) => Math.max(min, Math.min(max, x));
const lonScale = (y) => 111320 * Math.cos((y * Math.PI) / 180);
export function distance(a, b) {
  return Math.hypot((a[0] - b[0]) * lonScale(b[1]), (a[1] - b[1]) * 111320);
}
export function bearing(a, b) {
  return (
    (Math.atan2((b[0] - a[0]) * lonScale(a[1]), (b[1] - a[1]) * 111320) * 180) /
    Math.PI
  );
}
export function project(track, point, low = 0, high = Infinity) {
  let best = Infinity,
    offset = low;
  const { xy, ds } = track,
    sc = lonScale(point[1]);
  for (let i = 1; i < xy.length; i++) {
    if (ds[i] < low || ds[i - 1] > high) continue;
    const [x, y] = xy[i - 1],
      dx = (xy[i][0] - x) * sc,
      dy = (xy[i][1] - y) * 111320;
    const u = (point[0] - x) * sc,
      v = (point[1] - y) * 111320;
    const t = clip((u * dx + v * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const d = (u - t * dx) ** 2 + (v - t * dy) ** 2;
    if (d < best) {
      best = d;
      offset = ds[i - 1] + t * (ds[i] - ds[i - 1]);
    }
  }
  return clip(offset, low, high);
}
function trackFor(xy) {
  let ds = [0];
  for (let i = 1; i < xy.length; i++)
    ds.push(ds[i - 1] + distance(xy[i - 1], xy[i]));
  return { xy, ds, length: ds.at(-1) };
}
export function along({ xy, ds, length }, meters) {
  let lo = 1,
    hi = xy.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ds[mid] < meters) lo = mid + 1;
    else hi = mid;
  }
  const a = xy[lo - 1],
    b = xy[lo],
    t = (clip(meters, 0, length) - ds[lo - 1]) / (ds[lo] - ds[lo - 1] || 1);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
export function track(p) {
  if (p.track) return p.track;
  const points = p.s.map((id) => p.net.stops[id].xy);
  let xy = p.net.shapes[p.g];
  if (!xy || xy.length < 2) xy = points;
  if (distance(xy[0], points[0]) > distance(xy.at(-1), points[0]))
    xy = xy.slice().reverse();
  let t = trackFor(xy),
    d = 0;
  t.offsets = points.map((v) => (d = project(t, v, d)));
  // Some providers use a single loop shape for short turns in both directions.
  if (
    t.offsets.filter((v, i) => i && v === t.offsets[i - 1]).length >
    points.length / 5
  ) {
    t = trackFor(points);
    t.offsets = t.ds;
  }
  p.track = t;
  return t;
}
export function network(mode, data) {
  const { routes, patterns, shapes } = data,
    stops = {};
  const net = { mode, routes, patterns, shapes, stops, vehicles: [] };
  for (const [id, [name, x, y]] of Object.entries(data.stops))
    stops[id] = {
      id,
      name: name.replace(/ Station - (Subway|LRT) Platform.*/i, ""),
      xy: [x, y],
      mode,
      lines: new Set(),
    };
  for (const r of Object.values(routes)) {
    Object.assign(r, { patterns: [], mode, key: mode + "/" + r.id });
    if (mode === "bus") r.label = r.label.replace("-SBS", "+");
  }
  patterns.forEach((p, i) => {
    Object.assign(p, { net, index: i, line: routes[p.r] });
    p.line.patterns.push(p);
    for (const id of p.s) stops[id].lines.add(p.line);
  });
  for (const r of Object.values(routes)) r.patterns.sort((a, b) => b.n - a.n);
  return net;
}

function match(line, times, dir) {
  let score = -Infinity,
    p;
  for (const candidate of line.patterns) {
    const s = candidate.s;
    let i = s.indexOf(times[0].id);
    if (i === -1) continue;
    let n = dir != null && String(dir) === candidate.d ? 2 : 0;
    for (const t of times.slice(1, 6)) {
      const j = s.indexOf(t.id, i + 1);
      if (j === -1) break;
      n += j === i + 1 ? 4 : 2;
      i = j;
    }
    if (times.length > 5 && times.at(-1).id === s.at(-1)) n += 1;
    if (n > score) {
      score = n;
      p = candidate;
    }
  }
  return p;
}
function attach(p, times) {
  const { offsets } = track(p);
  let last = -1,
    out = [];
  for (const row of times) {
    let i = p.s.indexOf(row.id, last + 1);
    if (i < 0) continue;
    last = i;
    out.push({ ...row, i, d: offsets[i], stop: p.net.stops[row.id] });
  }
  return out;
}
function board(p, times, meta) {
  if (!times.length) return;
  return {
    p,
    line: p.line,
    track: track(p),
    times,
    dest: p.net.stops[p.s.at(-1)].name,
    ...meta,
  };
}
export function position(v, t) {
  const { times, track: tr, gps } = v;
  let d,
    idx = times.findIndex((k) => k.time >= t);
  if (idx === -1) idx = times.length - 1;
  let next = times[idx],
    before = times[idx - 1];
  if (gps && (!before || before.time <= gps.at)) {
    const elapsed = clip(t - gps.at, 0, 180);
    d = gps.d;
    if (next && next.d > d && next.time > gps.at)
      d += (next.d - d) * clip(elapsed / (next.time - gps.at), 0, 1);
    else if (gps.speed) d += Math.min(15, elapsed) * gps.speed;
  } else {
    const i = next.i;
    const start = before?.d ?? tr.offsets[Math.max(i - 1, 0)];
    const duration = before
      ? next.time - before.time
      : clip(v.p.t[i] - v.p.t[i - 1] || 90, 45, 360);
    const f = clip(1 - (next.time - t) / Math.max(1, duration), 0, 1);
    d = start + (next.d - start) * f;
  }
  d = clip(d, 0, tr.length);
  const xy = gps && gps.offRoute ? gps.xy : along(tr, d);
  const angle = gps?.offRoute
    ? gps.bearing
    : bearing(along(tr, d - 4), along(tr, d + 4));
  return { xy, d, angle, idx, next };
}
export function live(net, feeds, at = now()) {
  const updates = new Map(),
    cars = new Map(),
    vehicles = [];
  for (const f of feeds) {
    if (!f?.rows?.length || Math.abs(at - f.header.time) > 180) continue;
    for (const e of f.rows) {
      let u = e.update,
        v = e.vehicle;
      if (u?.trip?.id && u.trip.status !== 3)
        updates.set(u.trip.id, { ...u, at: f.header.time });
      if (v?.trip?.id)
        cars.set(u?.trip?.id || v.trip.id, { ...v, at: f.header.time });
    }
  }
  const surface = ["bus", "ttcbus", "streetcar"].includes(net.mode);
  for (const id of (surface ? cars : updates).keys()) {
    const u = updates.get(id),
      c = cars.get(id);
    const r = net.routes[u?.trip.route || c?.trip.route];
    if (!r || (net.mode === "subway" && !c) || (c?.time && at - c.time > 240))
      continue;
    const raw = (u?.times || [])
      .filter((x) => x.status !== 1 && net.stops[x.stop])
      .map((x) => ({ id: x.stop, time: x.arr?.time || x.dep?.time }))
      .filter((x) => x.time);
    if (!raw.length && !c?.pos) continue;
    if (
      !c?.pos &&
      (!raw.length || raw.at(-1).time < at - 25 || raw[0].time > at + 500)
    )
      continue;
    const upcoming = raw.filter((x) => x.time > at - 25);
    const p = match(
      r,
      upcoming.length ? upcoming : raw.length ? raw : [{ id: c.stop }],
      u?.trip.dir ?? c?.trip.dir,
    );
    if (!p) continue;
    const t = track(p);
    let times = attach(p, raw),
      gps;
    if (c?.pos?.lat && c?.pos?.lon) {
      const xy = [c.pos.lon, c.pos.lat],
        d = project(t, xy);
      gps = {
        xy,
        d,
        at: c.time || c.at,
        speed: c.pos.speed,
        bearing: c.pos.bearing || 0,
        offRoute: distance(xy, along(t, d)) > 55,
      };
      if (!times.length) {
        const start = Math.max(
          0,
          t.offsets.findIndex((x) => x >= d),
        );
        times = attach(
          p,
          p.s.slice(start).map((x, i) => ({
            id: x,
            time:
              gps.at + (t.offsets[start] - d) / 6 + p.t[start + i] - p.t[start],
          })),
        );
      }
    }
    if (!times.length || (!gps && times.at(-1).time < at - 25)) continue;
    const car = c?.car?.label || c?.car?.id || u?.car?.label || u?.car?.id;
    const v = board(p, times, {
      key: net.mode + ":" + id,
      source: gps ? "GPS" : "Estimated",
      gps,
      car: car?.replace(/^MTA (NYCT|BUS)_/i, ""),
      asof: c?.time || u?.at || c?.at,
    });
    if (net.mode === "subway" && raw.length && net.stops[raw.at(-1).id])
      v.dest = net.stops[raw.at(-1).id].name;
    vehicles.push(v);
  }
  return vehicles;
}

const local = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Toronto",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
});
export function scheduled(net, data, at = now()) {
  const parts = Object.fromEntries(
    local
      .formatToParts(new Date(at * 1000))
      .map((p) => [p.type, Number(p.value)]),
  );
  let midnight =
    Math.floor(at) - parts.hour * 3600 - parts.minute * 60 - parts.second;
  const vehicles = [];
  for (let back = 0; back <= 1; back++) {
    const date = new Date(
        Date.UTC(parts.year, parts.month - 1, parts.day - back),
      ),
      ymd = date.toISOString().slice(0, 10).replaceAll("-", "");
    const start = midnight - back * 86400;
    const valid = new Set();
    for (const service of new Set([
      ...Object.keys(data.calendar),
      ...Object.keys(data.exceptions),
    ])) {
      const [from, to, week] = data.calendar[service] || [];
      const ex = data.exceptions[service]?.[ymd];
      if (
        ex === 1 ||
        (!ex &&
          from <= ymd &&
          to >= ymd &&
          week[(date.getUTCDay() + 6) % 7] === "1")
      )
        valid.add(service);
    }
    for (const [service, idx, dep, offsets] of data.schedule) {
      const times = offsets || net.patterns[idx]?.t;
      if (
        !times ||
        !valid.has(service) ||
        start + dep > at ||
        start + dep + times.at(-1) < at
      )
        continue;
      const p = net.patterns[idx];
      if (!p || p.s.length !== times.length) continue;
      vehicles.push(
        board(
          p,
          attach(
            p,
            p.s.map((id, i) => ({ id, time: start + dep + times[i] })),
          ),
          {
            key: net.mode + ":s" + idx + "-" + (start + dep),
            source: "Scheduled",
          },
        ),
      );
    }
  }
  return vehicles;
}

// PATH publishes independent platform predictions. Group observations by
// destination and approximate origin time, without claiming a vehicle ID.
export function pathTrains(net, data, at = now()) {
  const stations = {
    "09S": "9th Street",
    "14S": "14th Street",
    "23S": "23rd Street",
    "33S": "33rd Street",
    CHR: "Christopher Street",
    EXP: "Exchange Place",
    GRV: "Grove Street",
    HAR: "Harrison",
    HOB: "Hoboken",
    JSQ: "Journal Square",
    NEW: "Newport",
    NWK: "Newark",
    WTC: "World Trade Center",
  };
  const found = [];
  for (const row of data.results || [])
    for (const d of row.destinations)
      for (const m of d.messages) {
        const stamp = Date.parse(m.lastUpdated) / 1000,
          eta = stamp + Number(m.secondsToArrival);
        if (!Number.isFinite(eta) || eta < at - 10 || at - stamp > 240)
          continue;
        const line =
          Object.values(net.routes).find(
            (l) => l.color === "#" + m.lineColor && l.id !== "ATW",
          ) || (m.lineColor?.includes("FF9900") ? net.routes.ATW : null);
        const p = line?.patterns.find(
          (x) => net.stops[x.s.at(-1)].name === stations[m.target],
        );
        if (!p) continue;
        const i = p.s.findIndex(
          (id) => net.stops[id].name === stations[row.consideredStation],
        );
        if (i <= 0 || eta - at > p.t[i] - p.t[i - 1] + 30) continue;
        const dep = eta - p.t[i];
        if (
          found.some((v) => v.p === p && Math.abs(v.times[0].time - dep) < 150)
        )
          continue;
        const times = attach(
          p,
          p.s.map((id, j) => ({ id, time: dep + p.t[j] })),
        );
        found.push(
          board(p, times, {
            key: "path:" + p.index + ":" + Math.round(dep / 180),
            source: "Estimated",
            asof: stamp,
          }),
        );
      }
  return found;
}
