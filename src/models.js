import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { MercatorCoordinate } from "maplibre-gl";
import { along, bearing } from "./engine";

// Metres, Z up, front towards local +Y. Each coach follows its own section of curve.
function coach(colour, kind, front, back) {
  const shapes = [],
    bus = kind.endsWith("bus"),
    tram = kind === "streetcar",
    len = bus ? 12 : tram ? 9 : 19,
    w = bus || tram ? 2.7 : 3.1;
  function box(c, x, y, z, a, b, h, r = 0) {
    let g = r
      ? new RoundedBoxGeometry(a, b, h, 2, r)
      : new T.BoxGeometry(a, b, h).toNonIndexed();
    g.translate(x, y, z);
    const rgb = new T.Color(c),
      colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    shapes.push(g);
  }
  const steel = 0xd8dad6,
    glass = 0x1f3444,
    trim = 0x303539;
  box(trim, 0, 0, 0.65, w - 0.28, len - 0.24, 0.92, 0.17);
  box(colour, 0, 0, 2.22, w, len - 0.34, 3.08, 0.33);
  box(steel, 0, 0, 2.11, w + 0.015, len - 0.44, 1.9, 0.12);
  box(glass, 0, 0, 2.42, w + 0.04, len - 0.48, 1.09, 0.12);
  box(colour, 0, 0, 3.55, w - 0.06, len - 0.38, 0.57, 0.23);
  for (const i of [-1, 1]) {
    for (let j = 0; j < (bus || tram ? 2 : 4); j++) {
      const y = (j / (bus || tram ? 1 : 3) - 0.5) * (len - 4);
      box(steel, i * w * 0.5, y, 1.96, 0.065, 1.54, 2.55);
      box(glass, i * (w * 0.5 + 0.045), y, 2.4, 0.04, 1.23, 0.99);
      box(trim, i * (w * 0.5 + 0.075), y, 1.94, 0.035, 0.045, 2.45);
    }
    for (let j = 1; j <= (bus || tram ? 2 : 3); j++)
      box(
        steel,
        i * (w * 0.5 + 0.025),
        ((j - 2) * (len - 4)) / 3,
        2.42,
        0.07,
        0.14,
        1.12,
      );
    box(0xa5afae, 0, i * len * 0.225, 3.87, 1.25, len * 0.16, 0.12, 0.05);
    for (let j = -2; j < 3; j++)
      box(0x657274, 0, i * len * 0.225 + j * 0.2, 3.95, 1, 0.08, 0.035);
    const cab = i === 1 ? front : back;
    box(trim, 0, i * (len / 2 - 0.16), 2.12, w - 0.28, 0.21, 2.88, 0.1);
    if (cab) {
      box(0x132532, 0, i * (len / 2 - 0.04), 2.61, w - 0.59, 0.08, 1.39);
      box(0xf7b932, 0, i * (len / 2 + 0.02), 3.06, 0.94, 0.06, 0.14);
      box(colour, 0, i * (len / 2 - 0.01), 1.43, w - 0.31, 0.2, 0.71, 0.07);
      for (let k of [-1, 1])
        box(
          i > 0 ? 0xfffbe9 : 0xf5423d,
          k * 0.96,
          (i * len) / 2 + 0.11 * i,
          1.51,
          0.32,
          0.085,
          0.24,
          0.04,
        );
    } else box(0x212224, 0, (i * len) / 2, 2.1, w - 0.5, 0.32, 2.63);
  }
  const mesh = new T.Mesh(
    mergeGeometries(shapes),
    new T.MeshLambertMaterial({ vertexColors: true }),
  );
  mesh.frustumCulled = false;
  return mesh;
}
export function rollingStock(map, getVisible) {
  let renderer, scene, camera;
  const pool = new Map();
  return {
    id: "rolling-stock",
    type: "custom",
    renderingMode: "3d",
    onAdd(_, gl) {
      scene = new T.Scene();
      camera = new T.Camera();
      renderer = new T.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      renderer.autoClear = false;
      scene.add(new T.AmbientLight(0xffffff, 1.9));
      const sun = new T.DirectionalLight(0xfff5e6, 2.2);
      sun.position.set(-3, 2, 5);
      scene.add(sun);
    },
    render(gl, args) {
      if (map.getZoom() < 14.7) return;
      const center = MercatorCoordinate.fromLngLat(map.getCenter()),
        s = center.meterInMercatorCoordinateUnits();
      const matrix = new T.Matrix4()
        .makeTranslation(center.x, center.y, 0)
        .scale(new T.Vector3(s, -s, s));
      camera.projectionMatrix
        .fromArray(args.defaultProjectionData.mainMatrix)
        .multiply(matrix);
      for (const entry of pool.values()) {
        entry.count = 0;
        for (const m of entry.meshes) m.visible = false;
      }
      const scale = Math.max(1, Math.min(2.6, 2 ** (16.8 - map.getZoom())));
      for (const { v, pos } of getVisible().slice(0, 32)) {
        const kind = v.line.mode,
          colour = v.line.color;
        const n = kind.endsWith("bus") ? 1 : kind === "streetcar" ? 3 : 6;
        const length = n === 1 ? 12 : n === 3 ? 9 : 19;
        for (let j = 0; j < n; j++) {
          const d = pos.d - j * length * scale;
          if (d < 0 && j > 0) break;
          const xy = v.gps?.offRoute ? pos.xy : along(v.track, d);
          const a =
            ((v.gps?.offRoute
              ? pos.angle
              : bearing(along(v.track, d - 5), along(v.track, d + 5))) *
              Math.PI) /
            180;
          const m = MercatorCoordinate.fromLngLat(xy);
          const key = [kind, colour, j === 0, j === n - 1].join("|");
          if (!pool.has(key)) pool.set(key, { meshes: [], count: 0 });
          const entry = pool.get(key);
          let model = entry.meshes[entry.count++];
          if (!model) {
            model = entry.meshes.length
              ? entry.meshes[0].clone()
              : coach(colour, kind, j === 0, j === n - 1);
            scene.add(model);
            entry.meshes.push(model);
          }
          const shift = n === 6 ? 1.82 * scale : 0;
          model.position.set(
            (m.x - center.x) / s + shift * Math.cos(a),
            (center.y - m.y) / s - shift * Math.sin(a),
            0.25,
          );
          model.rotation.z = -a;
          model.scale.setScalar(scale);
          model.visible = true;
          if (v.gps?.offRoute) break;
        }
      }
      renderer.resetState();
      renderer.clearDepth();
      renderer.render(scene, camera);
    },
  };
}
