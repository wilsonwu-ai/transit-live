import { nightStyle, nightLights } from "./night-map";
import { tripKey } from "./reports";
import maplibregl from "maplibre-gl";
import { viewTime, clip, position, track } from "./engine";
const zoom = (...steps) => ["interpolate", ["linear"], ["zoom"], ...steps];
const collection = (features) => ({ type: "FeatureCollection", features });
const vector = (id, type, source, paint, layout = {}, extra = {}) => ({
  id,
  type,
  source,
  paint,
  layout,
  ...extra,
});
const base = (id, type, layer, paint, layout = {}, extra = {}) =>
  vector(id, type, "basemap", paint, layout, {
    "source-layer": layer,
    ...extra,
  });
const labels = {
  "text-font": ["Noto Sans Regular"],
  "text-field": ["coalesce", ["get", "name:en"], ["get", "name"]],
  "text-size": 11,
};
const halo = { "text-halo-color": "#f8f8f5", "text-halo-width": 1.6 };
const baseStyle = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    basemap: {
      type: "vector",
      url: "https://tiles.openfreemap.org/planet",
      attribution:
        '<a href="https://openfreemap.org">OpenFreeMap</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>',
    },
    rail: { type: "geojson", data: collection([]) },
    stations: { type: "geojson", data: collection([]) },
  },
  layers: [
    {
      id: "land",
      type: "background",
      paint: { "background-color": "#e6e4dd" },
    },
    base("parks", "fill", "park", { "fill-color": "#bbd6b9" }),
    base(
      "woods",
      "fill",
      "landcover",
      { "fill-color": "#c6daba" },
      {},
      { filter: ["in", "class", "wood", "grass", "forest"] },
    ),
    base("lakes", "fill", "water", { "fill-color": "#a4cbd8" }),
    base("river", "line", "waterway", {
      "line-color": "#a4cbd8",
      "line-width": zoom(10, 0.5, 16, 4),
    }),
    base(
      "roads",
      "line",
      "transportation",
      {
        "line-color": "#faf9f5",
        "line-width": zoom(10, 0.5, 13, 1.6, 16, 8, 19, 55),
      },
      {},
      { filter: ["!in", "class", "rail", "transit", "path", "ferry"] },
    ),
    base(
      "avenues",
      "line",
      "transportation",
      {
        "line-color": "#fffefa",
        "line-width": zoom(10, 1, 13, 3, 16, 13, 19, 92),
      },
      {},
      {
        filter: [
          "in",
          "class",
          "motorway",
          "primary",
          "trunk",
          "secondary",
          "tertiary",
        ],
      },
    ),
    base(
      "blocks",
      "fill",
      "building",
      { "fill-color": "#d8d5ce", "fill-outline-color": "#cfcdc5" },
      {},
      { minzoom: 13 },
    ),
    base(
      "borough",
      "symbol",
      "place",
      { "text-color": "#656962", ...halo },
      {
        ...labels,
        "text-transform": "uppercase",
        "text-letter-spacing": 0.15,
        "text-size": zoom(10, 10, 15, 12),
      },
      {
        filter: ["in", "class", "suburb", "neighbourhood", "quarter"],
        minzoom: 10,
        maxzoom: 16,
      },
    ),
    base(
      "streets",
      "symbol",
      "transportation_name",
      { "text-color": "#747570", ...halo },
      { ...labels, "symbol-placement": "line", "symbol-spacing": 345 },
      { minzoom: 14 },
    ),
    base(
      "city",
      "fill-extrusion",
      "building",
      {
        "fill-extrusion-color": "#ece9e1",
        "fill-extrusion-height": zoom(
          14,
          0,
          16,
          ["min", 16, ["*", 0.2, ["coalesce", ["get", "render_height"], 7]]],
          18,
          ["min", 28, ["*", 0.4, ["coalesce", ["get", "render_height"], 7]]],
        ),
        "fill-extrusion-opacity": 0.72,
      },
      {},
      { minzoom: 14 },
    ),
    vector(
      "underlay",
      "line",
      "rail",
      {
        "line-color": "#fffdf8",
        "line-width": zoom(9, 3, 13, 8, 15, 12, 18, 44, 21, 300),
        "line-opacity": ["get", "opacity"],
      },
      { "line-join": "round", "line-cap": "round" },
    ),
    vector(
      "colour",
      "line",
      "rail",
      {
        "line-color": ["get", "color"],
        "line-width": zoom(9, 1.8, 13, 4.6, 15, 7.5, 18, 37, 21, 285),
        "line-opacity": ["get", "opacity"],
      },
      { "line-join": "round", "line-cap": "round" },
    ),
    vector(
      "bed",
      "line",
      "rail",
      {
        "line-color": "#464b4f",
        "line-width": zoom(15, 0, 16, 7, 18, 31, 21, 274),
        "line-opacity": ["get", "opacity"],
      },
      { "line-join": "round" },
      { minzoom: 15 },
    ),
    ...[-1, 1].map((n) =>
      vector(
        "track" + n,
        "line",
        "rail",
        {
          "line-color": "#c5c4bc",
          "line-width": zoom(16, 0.5, 19, 2.5),
          "line-offset": zoom(16, 2 * n, 18, 8 * n, 21, 68 * n),
          "line-opacity": ["get", "opacity"],
        },
        { "line-join": "round" },
        { minzoom: 16 },
      ),
    ),
    vector(
      "dots",
      "circle",
      "stations",
      {
        "circle-radius": zoom(11, 2, 14, 4, 17, 6),
        "circle-stroke-width": 1.65,
        "circle-stroke-color": "#303939",
        "circle-color": "white",
      },
      {},
      { minzoom: 11.3 },
    ),
    vector(
      "names",
      "symbol",
      "stations",
      { "text-color": "#262b2a", ...halo, "text-halo-width": 2 },
      {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Bold"],
        "text-variable-anchor": ["right", "left", "bottom", "top"],
        "text-radial-offset": 0.8,
        "text-size": zoom(11, 10, 14, 12, 18, 15),
        "text-padding": 8,
        "text-max-width": 10,
      },
      { minzoom: 11.7 },
    ),
  ],
};
export const dark = (c) =>
  ["#F7C817", "#F6BC26", "#FF9900", "#FCCC0A"].includes(c.toUpperCase());
export function createMap(initial, choose, station, stopRide, night = false) {
  const map = new maplibregl.Map({
    container: "map",
    style: night ? nightStyle(baseStyle) : baseStyle,
    ...initial,
    minZoom: 7,
    maxZoom: 20,
    maxPitch: 80,
    attributionControl: false,
    canvasContextAttributes: { antialias: true },
    renderWorldCopies: false,
  });
  map.addControl(
    new maplibregl.AttributionControl({ compact: true }),
    "bottom-right",
  );
  const canvas = document.querySelector("#pins"),
    ctx = canvas.getContext("2d");
  let drawerHeight = 0;
  let riderPins = [],
    reportedTrips = new Set(),
    w,
    h,
    vis = [],
    spots = [],
    vehicles = [],
    selected,
    ride = false,
    angle,
    frame = 0,
    models,
    stops = [];
  function resize() {
    const scale = Math.min(devicePixelRatio, 2);
    w = innerWidth;
    h = innerHeight;
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dur = (ms) => (reduced ? 0 : ms);
  const ready = new Promise((resolve) => map.once("load", resolve));
  document.querySelector("#tilt").textContent = "2D";
  map.on("error", (e) => console.warn(e.error?.message));
  function centerOffset() {
    return innerWidth <= 740
      ? [0, -Math.min(65, h * 0.09)]
      : [Math.min(160, w * 0.14), -15];
  }
  function follow(v, close) {
    selected = v;
    ride = close;
    const p = position(v, viewTime(v.p.net));
    angle = p.angle - 33;
    map.easeTo({
      center: p.xy,
      zoom: close ? (w <= 740 ? 18.55 : 18.8) : 15.2,
      bearing: close ? angle : map.getBearing(),
      pitch: close ? 66 : 52,
      offset: centerOffset(),
      duration: dur(1150),
    });
  }
  function stop() {
    if (ride) {
      ride = false;
      stopRide();
    }
  }
  for (const event of ["dragstart", "zoomstart", "rotatestart", "pitchstart"])
    map.on(event, (e) => {
      if (e.originalEvent) stop();
    });
  map.on("rotate", () => {
    document.querySelector("#north svg").style.transform =
      "rotate(" + -map.getBearing() + "deg)";
  });
  map.on("pitch", () => {
    document.querySelector("#tilt").textContent =
      map.getPitch() > 10 ? "2D" : "3D";
  });
  map.on("click", ({ point }) => {
    const hit = spots.find(
      (s) =>
        Math.abs(point.x - s.x) < s.width + 8 &&
        Math.abs(point.y - s.y) < s.r + 8,
    );
    if (hit) {
      if (!night) return choose(hit.v);
      const d = (s) => Math.hypot(point.x - s.x, point.y - s.y);
      return choose(
        spots.reduce((best, s) => (d(s) < d(best) ? s : best), hit).v,
      );
    }
    const features = map.queryRenderedFeatures(
      [
        [point.x - 8, point.y - 8],
        [point.x + 8, point.y + 8],
      ],
      { layers: ["dots", "names"] },
    );
    const s = stops[features[0]?.properties?.index];
    if (s) return station(s);
    const train = vis.find(
      (x) => Math.hypot(x.x - point.x, x.y - point.y) < 30,
    );
    if (train) choose(train.v);
  });
  map.on("mousemove", ({ point }) => {
    map.getCanvas().style.cursor = spots.some(
      (s) => Math.hypot(point.x - s.x, point.y - s.y) < s.r + 6,
    )
      ? "pointer"
      : "";
  });
  async function show(net, line) {
    await ready;
    const ways = [],
      points = [],
      names = new Set(),
      paths = new Set();
    stops = [];
    for (const r of Object.values(net.routes)) {
      if (line && r !== line) continue;
      let patterns = [];
      const covered = new Set();
      for (const p of r.patterns) {
        if (patterns.length >= 7) break;
        const add = p.s.filter((id) => !covered.has(net.stops[id].name)).length;
        if (patterns.length && add < Math.max(1, p.s.length * 0.065)) continue;
        for (const id of p.s) covered.add(net.stops[id].name);
        patterns.push(p);
      }
      for (const p of patterns) {
        if (paths.has(p.g) && net.shapes[p.g]?.length) continue;
        paths.add(p.g);
        const coords = track(p).xy;
        if (!coords || coords.length < 2) continue;
        ways.push({
          type: "Feature",
          properties: {
            color: r.color,
            opacity: net.mode.endsWith("bus") && !line ? 0.28 : 1,
          },
          geometry: { type: "LineString", coordinates: coords },
        });
        if (net.mode.endsWith("bus") && !line) continue;
        for (const id of p.s) {
          const stop = net.stops[id],
            key = stop.name + stop.xy.map((n) => n.toFixed(2)).join(",");
          if (names.has(key)) continue;
          names.add(key);
          points.push({
            type: "Feature",
            properties: { name: stop.name, index: stops.length },
            geometry: { type: "Point", coordinates: stop.xy },
          });
          stops.push(stop);
        }
      }
    }
    map.getSource("rail").setData(collection(ways));
    map.getSource("stations").setData(collection(points));
  }
  function draw(time) {
    requestAnimationFrame(draw);
    if (document.hidden) return;
    if (night && document.body.classList.contains("in-tunnel")) {
      if (spots.length) {
        ctx.clearRect(0, 0, w, h);
        spots = [];
      }
      return;
    }
    if (
      time - frame <
      (ride || map.isMoving() ? 15 : map.getZoom() >= 15 ? 32 : 120)
    )
      return;
    const dt = clip((time - frame) / 1000, 0, 0.2);
    frame = time;
    const at = viewTime(vehicles[0]?.p.net),
      z = map.getZoom(),
      near = z >= 15,
      focus = selected?.key;
    if (selected && ride && !map.isEasing()) {
      const a = position(selected, at);
      const diff = ((((a.angle - 33 - angle + 180) % 360) + 360) % 360) - 180;
      angle += clip(diff, -20 * dt, 20 * dt);
      map.jumpTo({
        center: a.xy,
        bearing: angle,
        padding: {
          left: w > 740 ? Math.min(310, w * 0.25) : 0,
          right: 0,
          bottom:
            w <= 740 ? Math.max(128, Math.min(h - 240, drawerHeight - 153)) : 0,
          top: 0,
        },
      });
    }
    const bounds = map.getBounds(),
      seen = [];
    for (const v of vehicles) {
      const pos = position(v, at),
        active = v.key === focus;
      if (!active && !bounds.contains(pos.xy)) continue;
      const { x, y } = map.project(pos.xy);
      if (x < -90 || x > w + 90 || y < -80 || y > h + 80) continue;
      const marked =
        reportedTrips.size > 0 &&
        reportedTrips.has((v.reportKey ??= tripKey(v)));
      seen.push({ x, y, pos, v, active, marked });
    }
    vis = seen.sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        Number(b.marked) - Number(a.marked),
    );
    if (night && z < 14) {
      ctx.clearRect(0, 0, w, h);
      spots = [];
      nightLights(ctx, vis, spots, z);
      return;
    }
    if (near && !night && models === undefined) {
      models = null;
      import("./models").then(({ rollingStock }) => {
        models = rollingStock(map, () => vis);
        map.addLayer(models);
        map.triggerRepaint();
      });
    }
    if (near && vis.length && models) map.triggerRepaint();
    ctx.clearRect(0, 0, w, h);
    spots = [];
    for (const { x, y, pos, v, active, marked } of vis) {
      const label = v.line.label;
      const r = active ? 17 : z > 13.7 ? 13 : z > 11 ? 11 : 9;
      const cx = x,
        cy = y - (near ? (active ? 50 : 31) : 0);
      const width = Math.max(r, label.length * r * 0.33 + 5);
      if (
        spots.some(
          (s) =>
            Math.abs(s.x - cx) < s.width + width + 4 &&
            Math.abs(s.y - cy) < s.r + r + 5,
        )
      )
        continue;
      spots.push({ x: cx, y: cy, r, width, v });
      ctx.save();
      ctx.translate(cx, cy);
      if (near) {
        ctx.strokeStyle = "#20262688";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, r);
        ctx.lineTo(0, y - cy - 6);
        ctx.stroke();
      }
      ctx.shadowColor = "#17282b77";
      ctx.shadowOffsetY = 2;
      ctx.shadowBlur = 5;
      if (active) {
        ctx.fillStyle = "#182727";
        ctx.beginPath();
        ctx.roundRect(-width - 4, -r - 4, width * 2 + 8, r * 2 + 8, r + 4);
        ctx.fill();
      }
      ctx.fillStyle = "white";
      ctx.beginPath();
      ctx.roundRect(-width - 2, -r - 2, width * 2 + 4, r * 2 + 4, r + 2);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = v.line.color;
      ctx.beginPath();
      ctx.roundRect(-width, -r, width * 2, r * 2, r);
      ctx.fill();
      if (!near) {
        ctx.save();
        ctx.rotate(((pos.angle - map.getBearing()) * Math.PI) / 180);
        ctx.beginPath();
        ctx.moveTo(-4, -r + 1);
        ctx.lineTo(0, -r - 6);
        ctx.lineTo(4, -r + 1);
        ctx.strokeStyle = "white";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = dark(v.line.color) ? "#152020" : "white";
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.font =
        "800 " +
        Math.round(r * (label.length > 2 ? 0.87 : 1.1)) +
        'px "DM Sans Variable", sans-serif';
      ctx.fillText(label, 0, 0.8);
      if (marked) {
        ctx.beginPath();
        ctx.arc(width - 1, -r + 1, 8.5, 0, Math.PI * 2);
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#ffc551";
        ctx.fill();
        ctx.fillStyle = "#172020";
        ctx.font = '900 13px "DM Sans Variable", sans-serif';
        ctx.fillText("!", width - 1, -r + 2);
      }
      if (active && near && ride && (w > 740 || cy > 177)) {
        const m = Math.max(0, pos.next.d - pos.d);
        const metric = ["ttc", "streetcar", "ttcbus"].includes(v.line.mode);
        const distance = metric
          ? m < 1000
            ? Math.round(m / 10) * 10 + " m"
            : (m / 1000).toFixed(1) + " km"
          : (m / 1609).toFixed(1) + " mi";
        const name = pos.next.stop.name;
        const caption =
          (name.length > 27 ? name.slice(0, 25) + "…" : name) +
          " · " +
          (m < 12 ? "At stop" : distance);
        ctx.font = '750 12px "DM Sans Variable", sans-serif';
        const width = Math.min(w - 40, ctx.measureText(caption).width + 24);
        ctx.beginPath();
        ctx.roundRect(-width / 2, -r - 43, width, 27, 14);
        ctx.shadowColor = "#17282b55";
        ctx.fillStyle = "white";
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.fillStyle = "#162120";
        ctx.fillText(caption, 0, -r - 29, width - 18);
      }
      ctx.restore();
    }
  }
  ready.then(() => {
    map.resize();
    requestAnimationFrame(draw);
  });
  return {
    map,
    show,
    ready,
    follow,
    stop,
    centerOffset,
    resizeDrawer(height) {
      drawerHeight = height;
    },
    setVehicles(v, s) {
      vehicles = v;
      selected = s;
    },
    clear() {
      ride = false;
      selected = null;
      map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    },
    showReports(reports, open, trips) {
      reportedTrips = trips;
      for (const m of riderPins) m.remove();
      riderPins = reports.map(({ s, kind }) => {
        const b = document.createElement("button");
        b.className = "report-marker";
        b.textContent = "!";
        b.title = kind + " at " + s.name + " (unverified)";
        b.setAttribute("aria-label", b.title);
        b.onclick = (e) => {
          e.stopPropagation();
          open(s);
        };
        return new maplibregl.Marker({
          element: b,
          anchor: "bottom",
          offset: [0, -15],
        })
          .setLngLat(s.xy)
          .addTo(map);
      });
    },
    setFocus(s) {
      selected = s;
    },
    fit(r) {
      const b = new maplibregl.LngLatBounds();
      for (const p of r.patterns)
        for (const id of p.s) b.extend(p.net.stops[id].xy);
      map.fitBounds(b, {
        padding: {
          top: w <= 740 ? 150 : 170,
          left: w <= 740 ? 38 : Math.min(450, w * 0.4),
          bottom: w <= 740 ? Math.min(395, h * 0.49) : 65,
          right: w <= 740 ? 55 : 85,
        },
        pitch: 0,
        bearing: 0,
        duration: dur(900),
        maxZoom: 15,
      });
    },
  };
}
