import * as T from "three";
import { along, clip } from "./engine";
import { signTexture } from "./rolling-stock";

// Local metres: +X east, +Y up, -Z north.
export function space(center) {
  const east = 111320 * Math.cos((center[1] * Math.PI) / 180);
  return ([lng, lat], y = 0) =>
    new T.Vector3((lng - center[0]) * east, y, (center[1] - lat) * 111320);
}
export function frame(track, elevation, project) {
  const point = (d) => project(along(track, d), elevation(d));
  return (d) => {
    const c = clip(d, 0, track.length);
    const a = point(c - 5),
      b = point(c + 5),
      pos = point(c);
    const delta = b.sub(a).normalize();
    if (c !== d) pos.addScaledVector(delta, d - c);
    const yaw = Math.atan2(-delta.x, -delta.z);
    const pitch = Math.asin(clip(delta.y, -1, 1));
    const right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    return {
      yaw,
      pitch,
      pos,
      delta,
      right,
      offset(x, y, z = 0) {
        const p = pos
          .clone()
          .addScaledVector(right, x)
          .addScaledVector(delta, -z);
        p.y += y;
        return p;
      },
    };
  };
}

function batches(root) {
  const lit = [],
    flat = [],
    dummy = new T.Object3D();
  function block(f, x, y, width, h, len, color, emissive = false) {
    dummy.position.copy(f.offset(x, y));
    dummy.scale.set(width, h, len);
    dummy.rotation.set(f.pitch, f.yaw, 0, "YXZ");
    dummy.updateMatrix();
    (emissive ? flat : lit).push([dummy.matrix.clone(), color]);
  }
  function finish() {
    for (const [items, material] of [
      [lit, new T.MeshLambertMaterial()],
      [flat, new T.MeshBasicMaterial()],
    ]) {
      const m = new T.InstancedMesh(
        new T.BoxGeometry(),
        material,
        items.length,
      );
      const color = new T.Color();
      items.forEach(([mat, c], i) => {
        m.setMatrixAt(i, mat);
        m.setColorAt(i, color.set(c));
      });
      m.frustumCulled = false;
      root.add(m);
    }
  }
  return { block, finish };
}
function stationSign(root, f, name, color, label) {
  const sign = signTexture(1024, 128, (c, w, h) => {
    c.fillStyle = "#101929";
    c.fillRect(0, 0, w, h);
    c.fillStyle = color;
    c.fillRect(0, 0, w, 8);
    c.beginPath();
    c.arc(66, 67, 45, 0, 2 * Math.PI);
    c.fill();
    c.fillStyle = color === "#F7C817" ? "#101929" : "#fafaff";
    c.font = "bold 66px sans-serif";
    c.textAlign = "center";
    c.fillText(label, 66, 89, 67);
    c.fillStyle = "white";
    c.font = "bold 68px sans-serif";
    c.textAlign = "left";
    c.fillText(name, 142, 92, 844);
  });
  const m = new T.Mesh(
    new T.PlaneGeometry(8.32, 1.04),
    new T.MeshBasicMaterial({ map: sign, side: T.DoubleSide }),
  );
  m.position.copy(f.offset(-7.79, 3.09));
  m.rotation.set(0, f.yaw + Math.PI / 2, 0);
  root.add(m);
}
export function rails(v, at, pose) {
  const root = new T.Group(),
    { block, finish } = batches(root);
  const cab = new T.Group(),
    bore = batches(cab);
  cab.name = "cab-only";
  root.add(cab);
  const start = Math.floor((at - 410) / 6) * 6,
    end = at + 640;
  const color = v.line.color;
  const stops = v.track.offsets
    .map((d, i) => ({ d, name: v.p.net.stops[v.p.s[i]].name }))
    .filter((s) => s.d >= start - 100 && s.d <= end + 100);
  const route = new T.Color(color);
  const luminous = route.clone().lerp(new T.Color("#e3f7ff"), 0.12);
  const dark = route.clone().multiplyScalar(0.18);
  for (let d = start; d < end; d += 6) {
    const f = pose(d),
      y = f.pos.y,
      station = stops.find((s) => Math.abs(s.d - d) < 87);
    const trackEnd = d > v.track.length + 15 || d < -180;
    if (trackEnd) continue;
    block(f, 0, -0.66, 8.4, 0.92, 6.12, 0x26344e);
    for (const sign of [-1, 1]) {
      const lane = sign * 2;
      block(f, sign * 4.04, -0.09, 0.16, 0.37, 6.12, luminous, true);
      block(f, sign * 4.08, -0.47, 0.1, 0.52, 6.12, dark, true);
      for (const edge of [-0.74, 0.74]) {
        block(f, lane + edge, 0.07, 0.115, 0.2, 6.1, 0xb2bfd1);
        block(f, lane + edge, 0.18, 0.08, 0.024, 6.13, 0xd3e0ee, true);
      }
    }
    for (let k = -2.6; k < 3; k += 0.84) {
      const p = pose(d + k);
      block(p, 0, -0.095, 7.7, 0.17, 0.23, 0x4a4a5b);
    }
    if (y > 3 && !station) {
      for (const a of [-1, 1]) {
        block(f, a * 4.09, 0.93, 0.12, 0.09, 6.14, 0x859ab6);
        block(f, a * 4.09, 0.53, 0.1, 0.09, 6.14, 0x596580);
        block(f, a * 4.09, 0.54, 0.16, 1.23, 0.16, 0x8697a8);
      }
    }
    if (y > 3 && d % 24 === 0) {
      block(f, 0, -y / 2 - 1.1, 2.35, y, 2.3, 0x435675);
      block(f, 0, -1.48, 8.1, 0.8, 2.65, 0x597194);
    }
    if (y < -7 && !station) {
      bore.block(f, 4.48, 2.44, 0.35, 5.92, 6.18, 0x162940);
      bore.block(f, 4.18, 2.45, 0.27, 5.32, 0.23, 0x485c79);
      bore.block(f, 4.04, 3.6, 0.25, 0.19, 6.19, 0x4f738b);
      bore.block(f, 4, 1.26, 0.19, 0.09, 6.16, 0xc89649);
      bore.block(f, 0, 5.59, 9.28, 0.48, 6.16, 0x122641);
      bore.block(f, 0, 5.21, 8.8, 0.27, 0.22, 0x486076);
      for (const shift of [-2.8, 2.8])
        bore.block(f, shift, 5.05, 0.21, 0.15, 6.15, 0x354962);
      if (d % 18 === 0)
        bore.block(f, 3.96, 3.3, 0.22, 0.15, 3.2, 0xc2edff, true);
      // The near wall is cut away to expose the moving train and the city overhead.
      block(f, -4.42, 1.94, 0.36, 5.62, 6.14, 0x162b45);
      block(f, -4.17, 2.94, 0.28, 0.19, 6.06, 0x425578);
      block(f, -4.13, 3.68, 0.36, 0.27, 6.07, 0x435e70);
      block(f, -4.04, 2.38, 0.15, 0.08, 6.12, dark, true);
      block(f, -4, 2.02, 0.15, 0.095, 6.13, 0x778fb1);
      block(f, -4.01, 2.37, 0.26, 5.1, 0.2, 0x385271);
      if (d % 18 === 0) {
        block(f, -3.94, 3.33, 0.19, 0.15, 3.65, 0xc2edff, true);
        block(f, 3.95, 0.4, 0.16, 0.24, 0.42, 0xc8ebff, true);
      }
    }
    if (station) {
      for (const a of [-1, 1]) {
        block(f, a * 6.2, 0.15, 4.25, 1.53, 6.18, 0x758598);
        block(f, a * 4.39, 0.944, 0.59, 0.065, 6.16, 0xf5c042, true);
        const canopy = a === 1 ? bore.block : block;
        canopy(f, a * 6, 2.94, 0.22, 4.03, 0.24, 0x4d8398);
        canopy(f, a * 6, 4.88, 3.86, 0.19, 0.28, 0x537087);
        canopy(f, a * 6.21, 4.97, 4.14, 0.21, 6.14, 0x304057);
        canopy(f, a * 4.89, 4.77, 0.18, 0.1, 5.75, 0xfff5cf, true);
      }
      block(f, -8.12, 2.71, 0.49, 4.2, 6.18, 0xa9b9c4);
      block(f, -7.83, 4.2, 0.095, 0.21, 6.16, color, true);
      if (d % 30 === 0) stationSign(root, f, station.name, color, v.line.label);
    }
    if (d % 72 === 0 && !station) {
      block(f, -0.25, 1.28, 0.13, 2.4, 0.19, 0x527089);
      block(f, -0.25, 2.16, 0.36, 0.92, 0.35, 0x182031);
      block(f, -0.25, 2.33, 0.21, 0.21, 0.42, 0x50ffbb, true);
    }
  }
  finish();
  bore.finish();
  return root;
}
function strokes(root, xyz, color, opacity) {
  if (!xyz.length) return;
  const geom = new T.BufferGeometry();
  geom.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  const l = new T.LineSegments(
    geom,
    new T.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  l.frustumCulled = false;
  root.add(l);
}
function segment(arr, a, b) {
  arr.push(a.x, a.y, a.z, b.x, b.y, b.z);
}
export function cityBlocks(map, project, origin) {
  const root = new T.Group(),
    street = [],
    outlines = [],
    walls = [],
    footprints = [],
    avenues = [],
    shore = [],
    lamps = [],
    rivers = [];
  const near = (p) =>
    Math.abs(p.x - origin.x) < 510 && Math.abs(p.z - origin.z) < 510;
  for (const sourceLayer of ["building", "transportation", "water"]) {
    let features = map.querySourceFeatures("basemap", { sourceLayer });
    if (sourceLayer === "building") {
      const used = new Set();
      features = features
        .filter((f) => {
          if (f.id && used.has(f.id)) return false;
          used.add(f.id);
          return f.geometry.type === "Polygon";
        })
        .map((f) => {
          const g = f.geometry,
            anchor = project(g.coordinates[0][0]);
          return {
            geometry: g,
            properties: f.properties,
            rank: origin.distanceToSquared(anchor),
          };
        })
        .sort((a, b) => a.rank - b.rank);
    }
    for (const item of features) {
      const g = item.geometry,
        props = item.properties;
      if (!g || !g.coordinates) continue;
      if (sourceLayer === "building") {
        if (g.type !== "Polygon" || walls.length > 275000) continue;
        const edge = g.coordinates[0];
        if (!edge.length || !near(project(edge[0]))) continue;
        const h = clip(
          Number(props.render_height || props.height) || 11,
          4,
          205,
        );
        const ring = edge.map((p) => project(p));
        for (let i = 1; i < ring.length; i++) {
          const a = ring[i - 1],
            b = ring[i];
          const u = a.clone().setY(h),
            v = b.clone().setY(h);
          segment(footprints, a, b);
          segment(outlines, u, v);
          if (a.distanceTo(b) > 3) segment(outlines, a, u);
          for (const p of [a, b, u, u, b, v]) walls.push(p.x, p.y, p.z);
        }
      } else {
        if (
          sourceLayer === "transportation" &&
          ["path", "rail", "transit", "ferry"].includes(props.class)
        )
          continue;
        const lines =
          g.type === "LineString"
            ? [g.coordinates]
            : g.type === "MultiLineString" || g.type === "Polygon"
              ? g.coordinates
              : g.type === "MultiPolygon"
                ? g.coordinates.flat()
                : [];
        if (sourceLayer === "water") {
          const polygons =
            g.type === "Polygon"
              ? [g.coordinates]
              : g.type === "MultiPolygon"
                ? g.coordinates
                : [];
          for (const [outer, ...holes] of polygons) {
            if (outer.length < 3) continue;
            const ring = (points) =>
              points.map((p) => {
                const q = project(p);
                return new T.Vector2(q.x, q.z);
              });
            const edge = ring(outer),
              islands = holes.map(ring);
            const faces = T.ShapeUtils.triangulateShape(edge, islands);
            const points = edge.concat(...islands);
            for (const face of faces)
              for (const i of face) rivers.push(points[i].x, -0.4, points[i].y);
          }
        }
        const output =
          sourceLayer === "water"
            ? shore
            : ["primary", "trunk", "motorway", "secondary"].includes(
                  props.class,
                )
              ? avenues
              : street;
        for (const path of lines)
          for (let i = 1; i < path.length; i++) {
            const a = project(path[i - 1]),
              b = project(path[i]);
            if (near(a) || near(b)) {
              segment(output, a, b);
              if (output !== shore) {
                const stride = output === avenues ? 21 : 46;
                const len = a.distanceTo(b);
                for (let k = 3; k < len; k += stride) {
                  const pt = a.clone().lerp(b, k / len);
                  if (near(pt)) lamps.push(pt.x, 0.5, pt.z);
                }
              }
            }
          }
      }
    }
  }
  if (rivers.length) {
    const surface = new T.BufferGeometry();
    surface.setAttribute("position", new T.Float32BufferAttribute(rivers, 3));
    root.add(
      new T.Mesh(
        surface,
        new T.MeshBasicMaterial({
          color: 0x0085a9,
          side: T.DoubleSide,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        }),
      ),
    );
  }
  if (lamps.length) {
    const lights = new T.BufferGeometry();
    lights.setAttribute("position", new T.Float32BufferAttribute(lamps, 3));
    const dots = new T.Points(
      lights,
      new T.PointsMaterial({
        size: 0.77,
        color: 0xffc282,
        transparent: true,
        opacity: 0.85,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    root.add(dots);
  }
  strokes(root, street, 0x77bdff, 0.55);
  strokes(root, avenues, 0xfeddb4, 0.8);
  strokes(root, shore, 0x46ccd8, 0.86);
  strokes(root, outlines, 0x7dc6ff, 0.19);
  strokes(root, footprints, 0x75baf6, 0.37);
  if (walls.length) {
    const geom = new T.BufferGeometry();
    geom.setAttribute("position", new T.Float32BufferAttribute(walls, 3));
    const mesh = new T.Mesh(
      geom,
      new T.MeshBasicMaterial({
        color: 0x3378b4,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        opacity: 0.028,
        blending: T.AdditiveBlending,
      }),
    );
    root.add(mesh);
  }
  return root;
}
