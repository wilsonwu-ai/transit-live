import * as T from "three";
import { coach } from "./coach";
import { MercatorCoordinate } from "maplibre-gl";
import { along, bearing } from "./engine";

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
