import * as T from "three";
import { load, update } from "./source";
import { position, viewTime, along } from "./engine";
import { tripKey } from "./reports";
import { coach } from "./coach";
import { local } from "./city-world";

export function transit(scene, container) {
  const layer = new T.Group();
  scene.add(layer);
  const cars = Array.from({ length: 3 }, (_, i) =>
    coach("#d92633", "streetcar", i === 0, i === 2),
  );
  const stops = [],
    vehicles = [],
    pool = [];
  const readout = document.querySelector("#service");
  const xyz = new T.Vector3();
  let streetcars,
    pending = false;
  load("ttc")
    .then((net) => {
      const grouped = new Map();
      for (const s of Object.values(net.stops)) {
        const [x, z] = local(s.xy);
        if (Math.hypot(x, z) > 2160) continue;
        if (!grouped.has(s.name)) grouped.set(s.name, []);
        grouped.get(s.name).push([s, x, z]);
      }
      for (const [name, points] of grouped) {
        const a = document.createElement("a");
        a.href = "?city=toronto&stop=" + encodeURIComponent(points[0][0].id);
        a.className = "station-marker";
        a.textContent = name;
        a.title = "View " + name + " arrivals and reports";
        a.hidden = true;
        container.append(a);
        const mean = (i) =>
          points.reduce((acc, p) => acc + p[i], 0) / points.length;
        stops.push({ a, x: mean(1), y: 16, z: mean(2) });
      }
    })
    .catch(() => {
      readout.textContent = "Station locations unavailable";
    });
  async function refresh() {
    if (pending || document.hidden || !layer.visible) return;
    pending = true;
    try {
      streetcars ??= await load("streetcar");
      await update(streetcars);
      const n = streetcars.vehicles.length,
        live = streetcars.live;
      readout.textContent = !n
        ? "No active streetcars"
        : !live
          ? "Scheduled streetcars"
          : live < n
            ? "Streetcars · Live + scheduled"
            : "Streetcars · Live estimates";
    } catch {
      readout.textContent = "Streetcar updates unavailable";
      if (streetcars) streetcars.vehicles = [];
    } finally {
      pending = false;
    }
  }
  refresh();
  setInterval(refresh, 60000);
  function animate(vehicle, camera) {
    if (!layer.visible || !streetcars) return;
    const time = viewTime(streetcars);
    let index = 0;
    vehicles.length = 0;
    for (const v of streetcars.vehicles) {
      const pos = position(v, time);
      const [x, z] = local(pos.xy);
      if (Math.hypot(x, z) > 2230) continue;
      vehicles.push({ x, y: 6, z, v });
      for (let j = 0; j < 3; j++) {
        if (!pool[index]) {
          const m = cars[j].clone();
          m.rotation.order = "YXZ";
          m.rotation.x = -Math.PI / 2;
          layer.add(m);
          pool.push(m);
        }
        const m = pool[index++],
          angle = (pos.angle * Math.PI) / 180;
        const [cx, cz] =
          j && !v.gps?.offRoute
            ? local(along(v.track, pos.d - j * 9))
            : [x - Math.sin(angle) * 9 * j, z + Math.cos(angle) * 9 * j];
        m.rotation.y = -angle;
        m.position.set(
          cx + 1.54 * Math.cos(angle),
          0.124,
          cz + 1.54 * Math.sin(angle),
        );
        // A GPS update can put a tram right on top of the chase camera.
        // Preserve its mini-map location but hide any intersecting coach.
        m.visible =
          !vehicle ||
          vehicle.raised ||
          (Math.hypot(m.position.x - vehicle.x, m.position.z - vehicle.z) >
            6.6 &&
            Math.hypot(
              m.position.x - camera.position.x,
              m.position.z - camera.position.z,
            ) > 5.55);
      }
    }
    for (; index < pool.length; index++) pool[index].visible = false;
  }
  const labels = Array.from({ length: 5 }, () => {
    const a = document.createElement("a");
    a.className = "car-marker";
    a.hidden = true;
    container.append(a);
    return a;
  });
  function project(camera, show) {
    container.hidden = !layer.visible || !show;
    if (container.hidden) return;
    const px = innerWidth,
      py = innerHeight,
      mobile = px < 700;
    const occupied = [];
    for (const s of stops) s.a.hidden = true;
    for (const a of labels) a.hidden = true;
    let used = 0;
    function place({ x, y, z, v, a }) {
      xyz.set(x, y, z);
      const d = xyz.distanceTo(camera.position);
      if (d > 1750) return;
      xyz.project(camera);
      const sx = Math.round(((1 + xyz.x) * px) / 2),
        sy = Math.round(((1 - xyz.y) * py) / 2);
      if (
        xyz.z > 1 ||
        xyz.z < 0 ||
        sx < 58 ||
        sx > px - 58 ||
        sy < 100 ||
        sy > py - (mobile ? 215 : 163)
      )
        return;
      if (
        occupied.some(
          ([ox, oy]) => Math.abs(ox - sx) < 115 && Math.abs(oy - sy) < 63,
        )
      )
        return;
      if (v) {
        a = labels[used++];
        if (!a) return;
        a.href = "?city=toronto&mode=streetcar&trip=" + tripKey(v);
        a.title = v.source + " · " + v.line.label + " to " + v.dest;
        a.textContent = v.line.label + (v.source === "Scheduled" ? " ◷" : "");
      }
      a.style.transform = `translate(${sx}px,${sy}px) translate(-50%,-100%)`;
      a.hidden = false;
      occupied.push([sx, sy]);
    }
    const byDistance = (a, b) =>
      Math.hypot(a.x - camera.position.x, a.z - camera.position.z) -
      Math.hypot(b.x - camera.position.x, b.z - camera.position.z);
    for (const s of stops.sort(byDistance))
      if (occupied.length < (mobile ? 2 : 4)) place(s);
    for (const s of vehicles.sort(byDistance))
      if (used < (mobile ? 2 : 4)) place(s);
  }
  return {
    animate,
    locations: () => (layer.visible ? vehicles : []),
    project,
    set(enabled) {
      layer.visible = enabled;
      readout.hidden = !enabled;
      if (enabled) refresh();
    },
  };
}
