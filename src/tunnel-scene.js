import * as T from "three";
import { corridors, passingTrains } from "./nearby";
import grid from "./structures.json";
import { surface, profile, structure } from "./levels";
import { clip, position, distance } from "./engine";
import { frame, rails, cityBlocks, space } from "./tunnel-world";
import { makeTrain } from "./rolling-stock";

function release(root) {
  if (!root) return;
  root.removeFromParent();
  const resources = new Set();
  root.traverse((o) => {
    if (o.geometry && !o.isSprite) resources.add(o.geometry);
    if (o.material) {
      resources.add(o.material);
      if (o.material.map) resources.add(o.material.map);
    }
    if (o.isInstancedMesh) resources.add(o);
  });
  for (const r of resources) r.dispose();
}
const samples = {};
export function createScene({
  element,
  map,
  train,
  at,
  city,
  onLevel,
  reduced,
  onManual,
  onFailure,
}) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(55, 1, 0.09, 2000);
  const canvas = renderer.domElement;
  canvas.setAttribute("role", "img");
  canvas.setAttribute(
    "aria-label",
    "3D train and tracks. Drag to orbit the train.",
  );
  element.replaceChildren(canvas);
  function resize() {
    const w = innerWidth,
      h = innerHeight;
    camera.aspect = w / h;
    camera.fov = w < h ? 64 : 51;
    camera.setViewOffset(w, h, 0, Math.min(44, h * 0.045), w, h);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(w, h, false);
  }
  resize();
  const sky = 0x07162f;
  scene.background = new T.Color(sky);
  scene.fog = new T.FogExp2(sky, 0.00345);
  const hemi = new T.HemisphereLight(0xe8f4ff, 0x6986bc, 1.69);
  const sun = new T.DirectionalLight(0xfff6ef, 2.05);
  sun.position.set(120, 270, 87);
  const fill = new T.DirectionalLight(0x84cffd, 0.81);
  fill.position.set(-80, 100, -170);
  scene.add(hemi, sun, fill);
  const lamp = new T.SpotLight(0xffedc3, 180, 94, 0.44, 0.6, 1.35);
  scene.add(lamp, lamp.target);
  const initial = train();
  let p = position(initial, at());
  const project = space(p.xy);
  const sample = (samples[city] ??= surface(grid[city]));
  const level = profile(initial.p, initial.track, sample, grid[city].stations);
  const pose = frame(initial.track, level, project);
  const rolling = makeTrain(initial, city === "toronto");
  scene.add(rolling.root);
  const traffic = passingTrains(
    initial,
    project,
    pose,
    sample,
    grid[city].stations,
    release,
  );
  scene.add(traffic.root);
  const accent = new T.PointLight(initial.line.color, 34, 22, 1.6);
  scene.add(accent);
  const clock = performance.now();
  let current = 0,
    view = 0,
    offset = 0,
    tilt = 0,
    scale = 1,
    cityScene,
    bed,
    bedAt = -Infinity,
    cityAt,
    dirty = true,
    disposed = false;
  let anim,
    dragging = false,
    previous,
    last = 0,
    lastCity = 0,
    lastLevel = "",
    follow = p.d,
    lastTrack = initial.track;
  const focus = new T.Vector3();
  const srcChanged = (e) => {
    if (e.sourceId === "basemap" && e.isSourceLoaded) dirty = true;
  };
  map.on("sourcedata", srcChanged);
  function setView(index) {
    view = index;
    offset = tilt = 0;
    scale = 1;
  }
  function scenery(t, pos, force) {
    if (Math.abs(bedAt - pos.d) > 215) {
      const group = rails(initial, pos.d, pose);
      group.add(corridors(initial, pos, project, sample, grid[city].stations));
      release(bed);
      bed = group;
      bedAt = pos.d;
      scene.add(bed);
    }
    if (!cityAt || distance(pos.xy, cityAt) > 125) {
      cityAt = pos.xy;
      map.jumpTo({ center: pos.xy, zoom: 16.2, bearing: 0, pitch: 0 });
      dirty = true;
    }
    if (force || (dirty && t - lastCity > 850)) {
      lastCity = t;
      dirty = false;
      const parts = cityBlocks(map, project, project(pos.xy));
      if (parts.children.length) {
        release(cityScene);
        cityScene = parts;
        scene.add(parts);
      } else dirty = true;
    }
  }
  function draw(t) {
    if (disposed) return;
    const v = train();
    if (!v) return;
    const dt = clip((t - last) / 1000, 0.001, 0.12);
    last = t;
    p = position(v, at());
    // A changed GTFS pattern has a different distance origin. The parent will
    // rebuild the scene if the vehicle switches its pattern.
    if (v.track !== lastTrack) return;
    const delta = p.d - follow;
    follow += Math.abs(delta) > 80 ? delta : delta * (1 - Math.exp(-dt * 12));
    scenery(t, p, !bed);
    traffic.update(v, p, at());
    for (const [i, car] of rolling.cars.entries()) {
      const f = pose(follow - i * rolling.len);
      car.position.copy(f.offset(2, 0.18));
      car.rotation.set(f.pitch, f.yaw, 0, "YXZ");
    }
    const nose = pose(follow + rolling.len / 2);
    lamp.position.copy(nose.offset(2, 1.58));
    lamp.target.position.copy(
      pose(follow + rolling.len / 2 + 28).offset(2, 0.2),
    );
    accent.position.copy(nose.offset(3, 2.6));
    const mobile = camera.aspect < 0.95;
    const xray = view === 3;
    const cab = view === 2;
    const side = view === 1;
    bed.getObjectByName("cab-only").visible = cab;
    const center = pose(
      follow + (cab ? rolling.len / 2 + 1 : side ? -15 : xray ? -28 : -11),
    );
    const intro = reduced ? 0 : Math.pow(1 - clip((t - clock) / 2300, 0, 1), 3);
    const camOffset = cab
      ? 0
      : side
        ? mobile
          ? 28
          : 31
        : xray
          ? mobile
            ? 116
            : 122
          : mobile
            ? 7
            : 10;
    const camHeight = cab ? 2.69 : side ? 7 : xray ? 152 : mobile ? 8.5 : 7.1;
    const camBack = cab ? 0 : side ? 13 : xray ? 130 : mobile ? 25 : 21;
    const cs = Math.cos(offset),
      sn = Math.sin(offset);
    const span = Math.hypot(camOffset, camBack);
    const desired = center.offset(
      2 + (camOffset * cs + camBack * sn) * scale,
      Math.max(1.7, (camHeight + tilt * span) * scale) + intro * 185,
      (camBack * cs - camOffset * sn) * scale + intro * 98,
    );
    const aim = cab
      ? pose(follow + rolling.len / 2 + 41).offset(2, 2.6)
      : side || xray
        ? center.offset(2, xray ? 1 : 3.7)
        : pose(follow + 9).offset(2, 2.3);
    const smooth = !current || reduced ? 1 : 1 - Math.exp(-dt * 6.1);
    const movement = center.pos.clone().sub(previous || center.pos);
    if (current === view + 1 && movement.length() < 12) {
      camera.position.add(movement);
      focus.add(movement);
    }
    previous = center.pos;
    current = view + 1;
    camera.position.lerp(desired, smooth);
    focus.lerp(aim, smooth);
    scene.fog.density +=
      ((xray ? 0.00195 : 0.00345) - scene.fog.density) * smooth;
    camera.lookAt(focus);
    const label =
      structure(level(follow)) +
      " · " +
      (v.p.net.replay
        ? "Replay"
        : v.source === "Scheduled"
          ? "Scheduled"
          : "Estimated");
    if (lastLevel !== label) {
      onLevel(label);
      lastLevel = label;
    }
    renderer.render(scene, camera);
  }
  function loop(t) {
    if (disposed) return;
    try {
      if (!document.hidden && t - last >= (reduced ? 100 : 22)) draw(t);
      anim = requestAnimationFrame(loop);
    } catch (e) {
      console.warn(e);
      onFailure();
    }
  }
  const events = new AbortController();
  function listen(el, k, fn, opts = {}) {
    el.addEventListener(k, fn, { ...opts, signal: events.signal });
  }
  listen(window, "resize", resize);
  listen(canvas, "webglcontextlost", onFailure);
  listen(canvas, "pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    dragging = { x: e.clientX, y: e.clientY };
    onManual();
  });
  listen(canvas, "pointermove", (e) => {
    if (!dragging) return;

    offset += (e.clientX - dragging.x) * 0.009;
    tilt = clip(tilt + (e.clientY - dragging.y) * 0.005, -0.25, 1.5);
    dragging = { x: e.clientX, y: e.clientY };
  });
  listen(canvas, "lostpointercapture", () => {
    dragging = false;
  });
  listen(
    canvas,
    "wheel",
    (e) => {
      e.preventDefault();
      onManual();
      if (view !== 2)
        scale = clip(scale * Math.exp(e.deltaY * 0.0014), 0.45, 2.5);
    },
    { passive: false },
  );
  function dispose() {
    disposed = true;
    cancelAnimationFrame(anim);
    events.abort();
    map.off("sourcedata", srcChanged);
    release(scene);
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }
  try {
    draw(clock);
    anim = requestAnimationFrame(loop);
  } catch (e) {
    dispose();
    throw e;
  }
  return { dispose, setView };
}
