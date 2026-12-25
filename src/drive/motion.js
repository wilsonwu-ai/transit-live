// Metres, seconds and clockwise headings from geographic north.
export const fleet = {
  coupe: {
    title: "Sport coupe",
    base: 2.68,
    length: 4.55,
    width: 1.95,
    max: 35,
    accel: 6.9,
  },
  taxi: {
    title: "Toronto taxi",
    base: 2.79,
    length: 4.8,
    width: 1.87,
    max: 28,
    accel: 4.6,
  },
  pickup: {
    title: "Pickup",
    base: 3.32,
    length: 5.52,
    width: 2.07,
    max: 27,
    accel: 4.2,
  },
  patrol: {
    title: "Patrol SUV",
    base: 2.93,
    length: 5.02,
    width: 2,
    max: 31,
    accel: 5.1,
  },
  bus: {
    title: "City bus",
    base: 5.85,
    length: 11.98,
    width: 2.55,
    max: 21,
    accel: 2.6,
  },
  bike: {
    title: "City bike",
    base: 1.12,
    length: 1.85,
    width: 0.64,
    max: 10,
    accel: 2.35,
  },
};
export const starts = {
  king: ["King Street West", 313, -607, 1, 0],
  union: ["Front Street West", 407, -315, 1, 0],
  quay: ["Queens Quay West", -316, 520, 1, 0],
  yonge: ["Yonge Street", 558, -1325, 0.25, 1],
  tower: ["Bremner Boulevard", 190, 35, -1, 0.25],
  gardiner: ["Gardiner Expressway", -733, 508, 1, 0],
};
// Illustrative cycling path through Roundhouse Park, with exits to Bremner.
export const trail = [
  [18, 115],
  [29, 123],
  [48, 125],
  [220, 110],
  [229, 101],
  [231, 85],
  [218, 29],
];
export const limit = (v, a, b) => Math.max(a, Math.min(b, v));
export const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const cell = (v) => Math.floor(v / 60);
const id = (x, z) => x * 1000 + z;
export function roadsFor({ roads, names = [] }) {
  const cells = new Map(),
    segments = [];
  for (let i = 0; i <= roads.length; i++) {
    const park = i === roads.length;
    const path = park ? [3, 0, ...trail.flat().map((n) => n * 4)] : roads[i],
      w = path[0],
      raised = !!path[1];
    if (w < 0) continue;
    for (let j = 2; j + 3 < path.length; j += 2) {
      const x = path[j] / 4,
        z = path[j + 1] / 4,
        bx = path[j + 2] / 4,
        bz = path[j + 3] / 4;
      const len = Math.hypot(bx - x, bz - z);
      if (len < 0.2) continue;
      const dx = (bx - x) / len,
        dz = (bz - z) / len;
      const s = {
        x,
        z,
        bx,
        bz,
        dx,
        dz,
        len,
        w,
        raised,
        name: park ? "Roundhouse Park" : names[i] || "",
      };
      segments.push(s);
      for (
        let a = cell(Math.min(x, bx) - 18);
        a <= cell(Math.max(x, bx) + 18);
        a++
      ) {
        for (
          let b = cell(Math.min(z, bz) - 18);
          b <= cell(Math.max(z, bz) + 18);
          b++
        ) {
          const k = id(a, b);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(s);
        }
      }
    }
  }
  function nearest(x, z, raised, bike, match) {
    let best = null;
    for (const s of cells.get(id(cell(x), cell(z))) || []) {
      if (s.raised !== raised || (s.w < 4 && !bike) || (match && !match(s)))
        continue;
      const l = limit((x - s.x) * s.dx + (z - s.z) * s.dz, 0, s.len);
      const px = s.x + s.dx * l,
        pz = s.z + s.dz * l,
        d = Math.hypot(x - px, z - pz);
      const edge = d - s.w * 0.5;
      if (!best || edge < best.edge) best = { s, px, pz, edge, d };
    }
    return best;
  }
  function nearby(x, z, radius) {
    const list = new Set();
    for (let a = cell(x - radius); a <= cell(x + radius); a++)
      for (let b = cell(z - radius); b <= cell(z + radius); b++)
        for (const s of cells.get(id(a, b)) || []) list.add(s);
    return list;
  }
  return { nearest, nearby, segments };
}

export function startTrip(roads, street, kind) {
  if (kind === "bike" && street === "park") {
    return {
      x: 61,
      z: 124,
      angle: Math.atan2(172, 15),
      speed: 0,
      steer: 0,
      travel: 0,
      raised: false,
      kind,
      street,
      name: "Roundhouse Park",
      blocked: false,
      braking: false,
      roll: 0,
    };
  }
  const [, x, z, fx, fz] = starts[street];
  const raised = street === "gardiner";
  const road =
    roads.nearest(
      x,
      z,
      raised,
      false,
      (s) => s.w > 7 && (!raised || s.name.endsWith(" E")),
    ) || roads.nearest(x, z, raised, false);
  const { s, px, pz } = road;
  const sign = s.dx * fx + s.dz * fz > 0 ? 1 : -1;
  const angle = Math.atan2(sign * s.dx, -sign * s.dz);
  const offset = raised
    ? 0
    : kind === "bike"
      ? s.w / 2 - 1.1
      : s.w >= 15
        ? 4.93
        : Math.min(2.08, s.w / 4);
  return {
    x: px + offset * Math.cos(angle),
    z: pz + offset * Math.sin(angle),
    angle,
    speed: 0,
    steer: 0,
    travel: 0,
    raised,
    kind,
    street,
    name: s.name,
    blocked: false,
    braking: false,
    roll: 0,
  };
}

// Advance in short substeps, including at low frame rates. Positive steering
// turns clockwise in forward gear and counterclockwise when reversing.
export function advance(v, input, dt, roads, canStep, weather) {
  const car = fleet[v.kind],
    bike = v.kind === "bike";
  const grip = weather === "snow" ? 0.71 : weather === "rain" ? 0.86 : 1;
  const steps = Math.max(1, Math.ceil(dt * 90));
  const ds = dt / steps;
  for (let k = 0; k < steps; k++) {
    const throttle = input.gas - input.reverse;
    const braking = throttle * v.speed < 0;
    v.braking = input.stop || braking;
    const slow = input.stop
      ? 14
      : braking
        ? 10
        : !throttle
          ? (bike ? 0.76 : 1.62) + v.speed * v.speed * 0.006
          : 0;
    if (slow)
      v.speed =
        Math.sign(v.speed) * Math.max(0, Math.abs(v.speed) - slow * grip * ds);
    else
      v.speed = limit(
        v.speed + throttle * car.accel * grip * ds,
        bike ? -1.6 : -7,
        car.max * grip,
      );
    v.steer = ease(v.steer, input.steer, input.steer ? 5.8 : 9, ds);
    const turn =
      (v.steer * (bike ? 0.58 : 0.53)) /
      (1 + (v.speed * v.speed) / (bike ? 16 : 62));
    const yaw = limit((v.speed * Math.tan(turn)) / car.base, -1.5, 1.5);
    v.roll = ease(
      v.roll,
      limit(
        -yaw * v.speed * (bike ? 0.064 : 0.006),
        bike ? -0.45 : -0.054,
        bike ? 0.45 : 0.054,
      ),
      6,
      ds,
    );
    if (!v.speed) continue;
    const angle = v.angle + yaw * ds;
    const dx = Math.sin(angle),
      dz = -Math.cos(angle);
    const step = v.speed * ds;
    const nx = v.x + dx * step,
      nz = v.z + dz * step;
    const road = roads.nearest(nx, nz, v.raised, bike);
    const allowance = bike ? 2.3 : 0.35;
    const lead = Math.sign(step) * car.length * 0.49;
    const clear = (side) =>
      canStep(nx + dx * lead - dz * side, nz + dz * lead + dx * side);
    if (
      !road ||
      Math.abs(nx) > 2250 ||
      nz < -2400 ||
      nz > 790 ||
      road.edge + car.width / 2 > allowance ||
      (!v.raised &&
        (!clear(0) || !clear(car.width * 0.47) || !clear(-car.width * 0.47)))
    ) {
      v.blocked = true;
      v.speed = 0;
      break;
    }
    v.blocked = false;
    v.x = nx;
    v.z = nz;
    v.angle = angle;
    v.travel += step;
    v.name = road.s.name;
    // Gently follow near-straight road curves when the wheel is released.
    // The driver always chooses at intersections.
    if (Math.abs(v.steer) < 0.075 && step > 0) {
      const s = road.s;
      const diff = wrap(Math.atan2(s.dx, -s.dz) - angle);
      const tangent =
        Math.abs(diff) > Math.PI / 2 ? wrap(diff + Math.PI) : diff;
      if (Math.abs(tangent) < 0.32) {
        const offset = (road.px - nx) * -dz + (road.pz - nz) * dx;
        const correction =
          limit(offset, -3, 3) *
          Math.max(0, road.edge + car.width * 0.5 + 1.3) *
          0.055;
        v.angle += (tangent + correction) * Math.min(0.23, step * 0.32);
      }
    }
  }
  return v;
}
