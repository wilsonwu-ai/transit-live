import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { fleet } from "./motion";
import { vehicleModel } from "./models";

// Build a low-cost, single draw version of each vehicle for background traffic.
function geometry(kind, uniforms) {
  const { root } = vehicleModel(kind, uniforms),
    parts = [];
  const color = new T.Color();
  root.updateMatrixWorld();
  root.traverse((m) => {
    if (!m.isMesh || m.material.map) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    const colors = new Float32Array(g.attributes.position.count * 3);
    const rgb = g.getAttribute("color");
    for (let i = 0; i < colors.length; i += 3) {
      if (rgb) color.fromBufferAttribute(rgb, i / 3);
      else color.copy(m.material.color);
      if (m.material.isMeshBasicMaterial) color.multiplyScalar(4.2);
      color.toArray(colors, i);
    }
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    g.deleteAttribute("uv");
    parts.push(g);
  });
  return mergeGeometries(parts);
}

// Link contiguous road sections with the same name into continuous paths.
function lanes(roads) {
  const byPoint = new Map(),
    all = new Set();
  const id = (s, end) =>
    s.name + "/" + (end ? s.bx : s.x) + "/" + (end ? s.bz : s.z);
  for (const s of roads.segments) {
    if (!s.name || s.w < 10) continue;
    all.add(s);
    for (const endpoint of [0, 1]) {
      const k = id(s, endpoint);
      if (!byPoint.has(k)) byPoint.set(k, []);
      byPoint.get(k).push(s);
    }
  }
  const result = [];
  for (const road of all) {
    all.delete(road);
    const path = [road];
    for (const after of [true, false]) {
      let p = id(road, after);
      while (true) {
        const next = byPoint.get(p).find((s) => all.has(s));
        if (!next) break;
        all.delete(next);
        const reverse = (id(next, true) === p) === after;
        const segment = reverse
          ? {
              ...next,
              x: next.bx,
              z: next.bz,
              bx: next.x,
              bz: next.z,
              dx: -next.dx,
              dz: -next.dz,
            }
          : next;
        if (after) path.push(segment);
        else path.unshift(segment);
        p = id(segment, after);
      }
    }
    let length = 0;
    for (const s of path) {
      s.along = length;
      length += s.len;
    }
    if (length > 188) result.push({ path, length });
  }
  return result;
}

export function cityTraffic(scene, roads, uniforms) {
  const kinds = ["taxi", "pickup", "coupe", "patrol", "bus"];
  const group = new T.Group(),
    dummy = new T.Object3D();
  const pool = {},
    nearby = [],
    projection = new T.Vector3();
  for (const k of kinds) {
    const m = new T.InstancedMesh(
      geometry(k, uniforms),
      new T.MeshPhongMaterial({
        vertexColors: true,
        shininess: 55,
        emissive: 0x080a0f,
      }),
      18,
    );
    m.frustumCulled = false;
    pool[k] = m;
    group.add(m);
  }
  scene.add(group);
  const vehicles = [];
  for (const { path, length } of lanes(roads)) {
    const highway = path[0].raised;
    for (const dir of highway
      ? [path[0].name.endsWith(" W") ? -1 : 1]
      : [-1, 1]) {
      const n = Math.max(1, Math.floor(length / (highway ? 95 : 154)));
      for (let j = 0; j < n; j++) {
        const i = vehicles.length;
        const kind = [
          "taxi",
          "pickup",
          "coupe",
          "taxi",
          "patrol",
          "pickup",
          "bus",
          "coupe",
          "pickup",
          "taxi",
          "pickup",
        ][i % 11];
        vehicles.push({
          kind,
          path,
          length,
          dir,
          along: ((j + ((i * 3.74) % 1)) * length) / n,
          index: 0,
          speed: highway ? 18.8 : 8.4,
        });
      }
    }
  }
  function update(v, camera, dt) {
    group.visible = !!v;
    if (!v) return;
    nearby.length = 0;
    for (const m of Object.values(pool)) m.count = 0;
    for (const car of vehicles) {
      const { path, dir, kind, length } = car;
      car.along = (car.along + dir * car.speed * dt + length) % length;
      while (car.index > 0 && car.along < path[car.index].along) car.index--;
      while (
        car.index < path.length - 1 &&
        car.along >= path[car.index + 1].along
      )
        car.index++;
      const s = path[car.index],
        d = car.along - s.along;
      const lane = s.raised ? 0 : s.w > 12 ? 4.92 : s.w * 0.235;
      const x = s.x + s.dx * d - dir * s.dz * lane,
        z = s.z + s.dz * d + dir * s.dx * lane;
      const dist = (x - v.x) ** 2 + (z - v.z) ** 2;
      if (
        dist > 305 ** 2 ||
        dist < (kind === "bus" ? 110 : 45) ||
        Math.hypot(x - camera.position.x, z - camera.position.z) < 8
      )
        continue;
      const m = pool[kind];
      if (m.count >= m.instanceMatrix.count) continue;
      const angle = Math.atan2(dir * s.dx, -dir * s.dz);
      dummy.position.set(x, s.raised ? 7.5 : 0.112, z);
      dummy.rotation.y = -angle;
      dummy.updateMatrix();
      m.setMatrixAt(m.count++, dummy.matrix);
      if (dist < 93 ** 2)
        nearby.push({ x, z, angle, kind, name: s.name, raised: s.raised });
    }
    for (const m of Object.values(pool)) m.instanceMatrix.needsUpdate = true;
  }
  function pick(camera, x, y) {
    let chosen,
      closest = Infinity;
    for (const car of nearby) {
      projection.set(
        car.x,
        (car.raised ? 7.5 : 0.11) + (car.kind === "bus" ? 1.7 : 0.83),
        car.z,
      );
      const d = camera.position.distanceTo(projection);
      projection.project(camera);
      if (projection.z < 0 || projection.z > 1) continue;
      const dx = ((projection.x + 1) * innerWidth) / 2 - x,
        dy = ((1 - projection.y) * innerHeight) / 2 - y;
      const radius = Math.max(16, (innerHeight * 1.1) / d);
      if (
        Math.abs(dx) > radius * fleet[car.kind].width * 0.82 ||
        Math.abs(dy) > radius
      )
        continue;
      const score = Math.hypot(dx, dy);
      if (score < closest) {
        chosen = car;
        closest = score;
      }
    }
    return chosen;
  }
  return { update, pick };
}
