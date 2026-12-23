import * as T from "three";
import { along, position, track, project as snap, distance } from "./engine";
import { profile } from "./levels";
import { frame } from "./tunnel-world";
import { makeTrain } from "./rolling-stock";

const known = new WeakMap();
function elevation(p, t, sample, stations) {
  if (!known.has(p)) known.set(p, profile(p, t, sample, stations));
  return known.get(p);
}
// Add the other corridors at the corresponding vertical levels. Shared
// tracks are represented once, even when multiple services use them.
export function corridors(v, pos, project, sample, stations) {
  const root = new T.Group(),
    seen = new Set(),
    main = v.track;
  const mainPoints = [];
  for (
    let d = Math.max(pos.d - 1050, 0);
    d < Math.min(pos.d + 1050, main.length);
    d += 12
  )
    mainPoints.push(project(along(main, d)));
  const overlaps = (p) =>
    mainPoints.some(
      (q) => Math.abs(q.x - p.x) < 15 && Math.abs(q.z - p.z) < 15,
    );
  for (const line of Object.values(v.p.net.routes)) {
    if (line === v.line) continue;
    for (const pattern of line.patterns.slice(0, 3)) {
      if (seen.has(line.color)) break;
      const t = track(pattern);
      const nearest = snap(t, pos.xy);
      if (distance(along(t, nearest), pos.xy) > 825) continue;
      const pose = frame(t, elevation(pattern, t, sample, stations), project);
      const xyz = [],
        ends = [];
      let prev;
      for (
        let d = Math.max(0, nearest - 860);
        d <= Math.min(nearest + 860, t.length);
        d += 10
      ) {
        const f = pose(d);
        if (overlaps(f.pos)) {
          prev = null;
          continue;
        }
        const a = f.offset(-2.6, 0),
          b = f.offset(2.6, 0);
        if (prev) {
          const [c, e] = prev;
          for (const p of [c, a, b, b, e, c]) xyz.push(p.x, p.y, p.z);
          ends.push(c.x, c.y, c.z, a.x, a.y, a.z);
        }
        prev = [a, b];
      }
      if (xyz.length < 144) continue;
      seen.add(line.color);
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
      const mesh = new T.Mesh(
        geo,
        new T.MeshBasicMaterial({
          color: line.color,
          side: T.DoubleSide,
          transparent: true,
          opacity: 0.64,
          depthWrite: false,
        }),
      );
      root.add(mesh);
      const border = new T.BufferGeometry();
      border.setAttribute("position", new T.Float32BufferAttribute(ends, 3));
      root.add(
        new T.LineSegments(
          border,
          new T.LineBasicMaterial({
            color: new T.Color(line.color).lerp(new T.Color("white"), 0.35),
            transparent: true,
            opacity: 0.77,
          }),
        ),
      );
    }
  }
  return root;
}
export function passingTrains(
  initial,
  project,
  pose,
  sample,
  stations,
  release,
) {
  const root = new T.Group(),
    active = new Map();
  let checked = -Infinity;
  function sync(v, pos, at) {
    if (Math.abs(at - checked) < 2) return;
    checked = at;
    const candidates = [];
    for (const other of v.p.net.vehicles) {
      if (other.key === v.key) continue;
      const p = position(other, at);
      if (distance(p.xy, pos.xy) > 440) continue;
      const offset = snap(v.track, p.xy, Math.max(0, pos.d - 480), pos.d + 480);
      const separation = distance(p.xy, along(v.track, offset));
      const opposing =
        Math.cos(((p.angle - pos.angle) * Math.PI) / 180) < -0.65;
      if (separation < 19 && !opposing) continue;
      candidates.push({
        other,
        near: separation < 19,
        range: distance(p.xy, pos.xy),
      });
    }
    const chosen = candidates
      .sort((a, b) => Number(b.near) - Number(a.near) || a.range - b.range)
      .slice(0, 3);
    for (const [id, obj] of active)
      if (!chosen.some((c) => c.other.key === id)) {
        release(obj.train.root);
        active.delete(id);
      }
    for (const { other, near } of chosen) {
      let obj = active.get(other.key);
      if (!obj) {
        const train = makeTrain(other, other.line.mode === "ttc");
        obj = { train };
        active.set(other.key, obj);
        root.add(train.root);
      }
      obj.v = other;
      obj.near = near;
      obj.pose = frame(
        other.track,
        elevation(other.p, other.track, sample, stations),
        project,
      );
    }
  }
  function update(v, pos, at) {
    sync(v, pos, at);
    for (const { train, near, v: other, pose: otherFrame } of active.values()) {
      const p = position(other, at);
      const d = near
        ? snap(v.track, p.xy, Math.max(0, pos.d - 520), pos.d + 520)
        : p.d;
      for (let i = 0; i < train.cars.length; i++) {
        const car = train.cars[i];
        const f = near
          ? pose(d + i * train.len)
          : otherFrame(d - i * train.len);
        car.position.copy(f.offset(near ? -2 : 2, 0.18));
        car.rotation.set(
          near ? -f.pitch : f.pitch,
          f.yaw + (near ? Math.PI : 0),
          0,
          "YXZ",
        );
      }
    }
  }
  return { root, update };
}
