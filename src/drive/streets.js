import * as T from "three";
import { signTexture } from "../rolling-stock";

// Batches of simple roadside objects keep the draw count independent of the
// number of blocks in view. The ground centreline stays clear for driving.
export function streets(world, roads, trees) {
  const foliage = trees.slice();
  const group = new T.Group();
  world.add(group);
  const solid = [],
    lit = [],
    signs = [],
    paint = [],
    windows = [];
  const transform = new T.Object3D();
  const painted = new T.Color();
  const junctions = new Map();
  const key = (x, z) => Math.round(x) + "/" + Math.round(z);
  for (const s of roads.segments) {
    if (s.w < 7 || s.raised || !s.name) continue;
    for (const [x, z] of [
      [s.x, s.z],
      [s.bx, s.bz],
    ]) {
      const k = key(x, z);
      if (!junctions.has(k)) junctions.set(k, new Set());
      junctions.get(k).add(s.name);
    }
  }
  const named = new Set();
  const lamp = 0x414652;
  for (const s of roads.segments) {
    const { x, z, dx, dz, w, len } = s;
    if (
      Math.abs(x) > 2550 ||
      z < -2700 ||
      z > 1000 ||
      (w < 7 && s.name !== "Roundhouse Park")
    )
      continue;
    const angle = Math.atan2(-dz, dx);
    function at(bucket, c, u, v, y, l, h, d) {
      transform.position.set(x + u * dx - v * dz, y, z + u * dz + v * dx);
      transform.rotation.set(0, angle, 0);
      transform.scale.set(l, h, d);
      transform.updateMatrix();
      bucket.push([transform.matrix.clone(), c]);
    }
    if (s.name === "Roundhouse Park") {
      at(paint, 0x9c8a76, len * 0.5, 0, 0.097, len + 1, 0.025, 3.51);
      if (len > 80) {
        for (let t = 5; t < len; t += 32) {
          at(solid, 0x303038, t, -3.14, 1.69, 0.071, 3.38, 0.071);
          at(solid, 0x373b40, t, -3.14, 3.54, 0.55, 0.109, 0.55);
          at(lit, 0xffefbd, t, -3.14, 3.327, 0.265, 0.32, 0.265);
          at(solid, 0x6f472e, t, 3.25, 0.55, 2.28, 0.13, 0.63);
          at(solid, 0x6f472e, t, 3.54, 0.83, 2.28, 0.58, 0.072);
          for (const b of [-0.85, 0.85])
            at(solid, 0x282528, t + b, 3.25, 0.28, 0.091, 0.55, 0.59);
        }
        for (let d = 3; d < len; d += 3)
          at(paint, 0xede2be, d, 0, 0.124, 1.26, 0.01, 0.066);
        for (let d = 3; d < len; d += 10) {
          for (const k of [-1, 1]) {
            const u = d + (k === 1 ? 3.5 : 0),
              v = k * (5.32 + 0.64 * Math.sin(d));
            const x0 = x + dx * u - dz * v,
              z0 = z + dz * u + dx * v;
            foliage.push(x0 * 4, z0 * 4, 33 + 9 * Math.cos(d * 2));
            at(solid, 0x5e4934, u, v, 2.08, 0.32, 4.16, 0.34);
            at(solid, 0x8e8a80, u, -k * 1.84, 0.099, 9.94, 0.052, 0.19);
          }
        }
      }
      continue;
    }
    if (s.raised) {
      at(solid, 0x6a7072, len * 0.5, 0, 6.81, len + 0.8, 1.32, w + 0.51);
      for (const side of [-1, 1]) {
        at(
          solid,
          0x8e8981,
          len * 0.5,
          (side * w) / 2,
          7.91,
          len + 0.52,
          0.814,
          0.31,
        );
        at(
          solid,
          0x636369,
          len * 0.5,
          (side * w) / 2,
          8.39,
          len + 0.52,
          0.117,
          0.32,
        );
      }
      for (let d = 15; d < len; d += 33) {
        at(solid, 0x878785, d, 0, 3.1, 1.3, 6.2, 2.66);
        at(solid, lamp, d, -w / 2, 11.95, 0.136, 8.91, 0.136);
        at(solid, lamp, d, -w / 2 + 1.58, 16.4, 0.124, 0.12, 3.24);
        at(lit, 0xfff5cc, d, -w / 2 + 3.14, 16.33, 0.64, 0.16, 1.25);
      }
      continue;
    }
    if (len < 18 || w < 10) continue;
    const transit =
      /^(King St|Queen St|Spadina Ave|Queens Quay|Dundas St|Bathurst St|College St)/.test(
        s.name,
      );
    const side = w * 0.5 + 1.45;
    for (let k = 0; k < len - 13; k += 37) {
      const sign = (k / 37) % 2 ? -1 : 1,
        offset = sign * side,
        d = k + 9;
      at(solid, lamp, d, offset, 3.97, 0.113, 7.93, 0.113);
      at(solid, lamp, d, offset, 0.61, 0.27, 1.18, 0.27);
      at(solid, lamp, d, offset - sign * 1.33, 7.98, 0.134, 0.114, 2.81);
      at(lit, 0xffefc6, d, offset - sign * 2.73, 7.91, 0.43, 0.115, 1.31);
      if (k === 0) {
        at(solid, 0x952633, d, offset - sign * 0.58, 5.81, 0.051, 1.68, 0.928);
        at(lit, 0xffd9ba, d, offset - sign * 0.58, 6.59, 0.065, 0.045, 0.918);
      }
    }
    if (transit) {
      for (const sign of [-1, 1]) {
        for (const rail of [-0.747, 0.747])
          at(
            paint,
            0x999795,
            len / 2,
            sign * 1.6 + rail,
            0.122,
            len,
            0.015,
            0.091,
          );
        at(solid, 0x45454b, len / 2, sign * 1.6, 5.845, len, 0.029, 0.021);
      }
      for (let u = 16; u < len; u += 39)
        at(solid, 0x555048, u, 0, 5.96, 0.021, 0.023, w + 8);
    }
    for (const end of [false, true]) {
      const ix = end ? s.bx : x,
        iz = end ? s.bz : z;
      const others = junctions.get(key(ix, iz));
      if (!others || others.size < 2 || len < 39) continue;
      const other = [...others].find((n) => n !== s.name);
      const dir = end ? 1 : -1;
      const u = end ? len - 10.3 : 10.3;
      for (let r = -w / 2 + 0.52; r < w / 2; r += 0.88)
        at(paint, 0xd9d9ce, u, r, 0.123, 2.415, 0.014, 0.43);
      at(
        paint,
        0xe9e5d8,
        u - dir * 2.48,
        dir * w * 0.25,
        0.123,
        0.358,
        0.014,
        w / 2,
      );
      at(solid, lamp, u + dir * 1.15, dir * side, 3.18, 0.14, 6.29, 0.14);
      at(
        solid,
        lamp,
        u + dir * 1.15,
        dir * (side - 2.05),
        6.29,
        0.112,
        0.122,
        4.21,
      );
      at(
        solid,
        0xf1a432,
        u + dir * 1.15,
        dir * (side - 4.05),
        5.78,
        0.34,
        1.21,
        0.462,
      );
      at(
        solid,
        0x191f20,
        u + dir * 0.933,
        dir * (side - 4.05),
        5.78,
        0.12,
        1.115,
        0.345,
      );
      at(
        lit,
        0x32de92,
        u + dir * 0.85,
        dir * (side - 4.05),
        5.449,
        0.078,
        0.217,
        0.217,
      );
      const k = key(ix, iz) + s.name;
      if (!named.has(k) && other && Math.hypot(ix, iz) < 2530) {
        named.add(k);
        signs.push({
          x: x + dx * u - dz * dir * (side - 1.2),
          z: z + dz * u + dx * dir * (side - 1.2),
          angle: angle - (dir * Math.PI) / 2,
          name: other,
        });
      }
    }
    if (len > 65 && !/Front St|Bremner/.test(s.name)) {
      const lane = -side - 0.28;
      for (let k = 21; k < len - 17; k += 68) {
        at(solid, 0x181d21, k, lane, 1.33, 4.74, 0.097, 0.41);
        at(solid, 0x25252b, k, lane, 2.798, 5, 0.16, 1.92);
        for (const a of [-2.25, 0, 2.25])
          at(solid, lamp, k + a, lane - 0.72, 1.414, 0.09, 2.66, 0.09);
        at(windows, 0x7fa9b5, k, lane - 0.72, 1.48, 4.48, 2.44, 0.04);
        at(solid, 0x9c9990, k, lane, 0.58, 3.75, 0.17, 0.566);
        at(solid, 0x212732, k + 2.51, lane, 1.69, 0.11, 2.22, 1.68);
        at(solid, 0xbd2032, k + 2.51, lane, 2.22, 0.16, 0.55, 1.57);
        at(windows, 0x86aeb5, k + 2.51, lane, 1.319, 0.14, 1.2, 1.45);
        at(lit, 0xffeacc, k + 2.586, lane, 2.17, 0.038, 0.21, 1.47);
      }
    }
  }
  function add(batch, material) {
    const m = new T.InstancedMesh(new T.BoxGeometry(), material, batch.length);
    for (let i = 0; i < batch.length; i++) {
      m.setMatrixAt(i, batch[i][0]);
      m.setColorAt(i, painted.setHex(batch[i][1]));
    }
    group.add(m);
  }
  add(solid, new T.MeshLambertMaterial());
  add(
    paint,
    new T.MeshLambertMaterial({
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -19,
    }),
  );
  add(lit, new T.MeshBasicMaterial());
  add(
    windows,
    new T.MeshLambertMaterial({
      transparent: true,
      opacity: 0.39,
      depthWrite: false,
    }),
  );
  const labels = new Map(),
    plates = [];
  function sign(name) {
    if (!labels.has(name)) {
      const map = signTexture(512, 96, (ctx, w, h) => {
        ctx.fillStyle = "#235b9f";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "white";
        ctx.lineWidth = 4;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.textAlign = "center";
        ctx.fillStyle = "white";
        ctx.font = "bold 61px Arial";
        ctx.fillText(name, w / 2, 69, 469);
      });
      labels.set(name, new T.MeshBasicMaterial({ map }));
    }
    return labels.get(name);
  }
  const shade = signTexture(128, 128, (ctx, W, H) => {
    const g = ctx.createRadialGradient(64, 64, 5, 64, 64, 64);
    g.addColorStop(0, "#10162477");
    g.addColorStop(1, "#10162400");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  });
  const shadeGeo = new T.PlaneGeometry(1, 1);
  shadeGeo.rotateX(-Math.PI / 2);
  const shadows = new T.InstancedMesh(
    shadeGeo,
    new T.MeshBasicMaterial({
      transparent: true,
      map: shade,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    256,
  );
  shadows.frustumCulled = false;
  group.add(shadows);
  const clusters = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshLambertMaterial({ flatShading: true }),
    11200,
  );
  clusters.frustumCulled = false;
  group.add(clusters);
  function treeDetails(v, weather) {
    let n = 0,
      visible = 0;
    for (let i = 0; i < foliage.length; i += 3) {
      const x = foliage[i] / 4,
        z = foliage[i + 1] / 4;
      if ((v.x - x) ** 2 + (v.z - z) ** 2 > 100 ** 2) continue;
      const size = 4.31 + Math.min(9, foliage[i + 2] * 0.14);
      if (visible < 256) {
        transform.rotation.set(0, 0, 0);
        transform.position.set(x, 0.087, z);
        transform.scale.set(0.99 * size, 1, 0.94 * size);
        transform.updateMatrix();
        shadows.setMatrixAt(visible++, transform.matrix);
      }
      const count = i >= trees.length ? 109 : 54;
      const seed = (i * 0.7539) % 1;
      const hue =
        weather === "fall" ? 0.019 + 0.094 * seed : 0.204 + 0.075 * seed;
      for (let j = 0; j < count && n < clusters.instanceMatrix.count; j++) {
        const a = j * 2.39996,
          y = (j / count) * 2 - 1,
          r = Math.sqrt(1 - y * y) * size * (0.298 + 0.074 * Math.sin(j * i));
        transform.position.set(
          x + r * Math.cos(a),
          size * (0.68 + 0.329 * y),
          z + r * Math.sin(a),
        );
        transform.rotation.set(a, y * i, j);
        transform.scale.setScalar(size * (0.12 + 0.04 * Math.sin(j)));
        transform.updateMatrix();
        clusters.setMatrixAt(n, transform.matrix);
        const winter = weather === "snow",
          spring = weather === "spring" && seed < 0.28;
        const l = 0.112 + 0.047 * y + 0.026 * Math.sin(j * i);
        painted.setHSL(
          winter ? 0.571 : spring ? 0.97 : hue,
          winter ? 0.08 : spring ? 0.41 : 0.71,
          winter
            ? 0.5 + l
            : spring
              ? 0.45 + l
              : weather === "fall"
                ? l * 2.1
                : l,
        );
        clusters.setColorAt(n++, painted);
      }
    }
    shadows.count = visible;
    shadows.instanceMatrix.needsUpdate = true;
    clusters.count = n;
    clusters.instanceMatrix.needsUpdate = true;
    if (n) clusters.instanceColor.needsUpdate = true;
  }
  let oldX = -9999,
    oldZ = -9999,
    season;
  function update(v, weather) {
    group.visible = !!v;
    if (!v || (season === weather && Math.hypot(v.x - oldX, v.z - oldZ) < 19))
      return;
    season = weather;
    treeDetails(v, weather);
    oldX = v.x;
    oldZ = v.z;
    let i = 0;
    for (const s of signs) {
      if (Math.hypot(s.x - v.x, s.z - v.z) > 126) continue;
      if (!plates[i]) {
        plates[i] = new T.Mesh(new T.PlaneGeometry(2.74, 0.529), sign(s.name));
        group.add(plates[i]);
      }
      const m = plates[i++];
      m.visible = true;
      m.material = sign(s.name);
      m.position.set(s.x, 5.818, s.z);
      m.rotation.y = s.angle;
    }
    while (i < plates.length) plates[i++].visible = false;
  }
  return update;
}
