import * as T from "three";
import {
  ArrowLeft,
  ArrowRight,
  CarFront,
  CarTaxiFront,
  Truck,
  Bike,
  Siren,
  BusFront,
  CloudSun,
  CloudRain,
  Flower2,
  Leaf,
  Snowflake,
  Video,
  ChevronDown,
  TramFront,
  Sun,
  Sunset,
  Moon,
  Footprints,
  Plane,
  MapPin,
  CircleHelp,
  X,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  createIcons,
} from "lucide";
import {
  atmosphere,
  cityBlocks,
  terrain,
  dataset,
  walkable,
} from "./city-world";
import { landmarks, stationPoint } from "./landmarks";
import { transit } from "./city-transit";
import { driving } from "./drive/drive";
import "./toronto.css";
import "./drive/drive.css";

const places = {
  skyline: {
    title: "Toronto skyline",
    eye: [-610, 428, 606],
    at: [215, 204, -47],
    fov: 49,
  },
  union: {
    title: "Union Station",
    eye: stationPoint(0, 2.1, -34),
    at: stationPoint(0, 7.48, 0),
    walk: true,
    fov: 74,
  },
  plaza: {
    title: "CN Tower plaza",
    eye: [0, 2.03, 60.5],
    at: [0, 7.05, 35],
    walk: true,
    fov: 68,
  },
  tower: {
    title: "CN Tower lookout",
    eye: [25, 438, 121],
    at: [3, 329, -17],
    fov: 51,
  },
  rogers: {
    title: "Rogers Centre",
    eye: [-295, 173, 345],
    at: [-138, 51, 80],
    fov: 50,
  },
  harbour: {
    title: "Harbourfront",
    eye: [245, 295, 1130],
    at: [185, 108, -80],
    fov: 51,
  },
};
const $ = (s) => document.querySelector(s);
const icon = (name) => `<i data-lucide="${name}"></i>`;
const clamp = T.MathUtils.clamp;

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

export async function start(query) {
  const root = $("#city-scene");
  document.title = "Toronto 3D · Trackside TTC";
  document.querySelector('meta[name="theme-color"]').content = "#1f2732";

  const renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
    logarithmicDepthBuffer: true,
  });
  const canvas = renderer.domElement;
  canvas.setAttribute(
    "aria-label",
    "Interactive downtown Toronto. Drag to look around, use arrows to move.",
  );
  canvas.tabIndex = 0;
  root.prepend(canvas);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(50, 1, 0.22, 18000);
  scene.add(camera);
  const light = atmosphere(scene, renderer);
  const [land, blocks] = await Promise.all([
    dataset("terrain"),
    dataset("blocks"),
  ]);
  const canStep = walkable(blocks);
  terrain(scene, land, light.uniforms);
  cityBlocks(scene, blocks, light.uniforms);
  landmarks(scene, light.uniforms);
  root.insertAdjacentHTML(
    "beforeend",
    `
 <div id="markers"></div>
 <div class="top-left">
 <a class="pill" href="?city=toronto">${icon("arrow-left")} TTC map</a>
 <button id="toggle-ttc" class="pill" aria-pressed="true" title="Show or hide TTC vehicles and stations">${icon("tram-front")} TTC</button>
 </div>
 <div id="heading" aria-hidden="true"><div id="bearing"></div><div class="ticks"></div><span></span></div>
 <div class="top-right">
 <div class="pill" id="light" role="group" aria-label="Time of day">
 ${[
   ["day", "sun", "Day"],
   ["golden", "sunset", "Golden hour"],
   ["night", "moon", "Night"],
 ]
   .map(
     ([k, i, n]) =>
       `<button data-light="${k}" aria-label="${n}" title="${n}">${icon(i)}<span>${n}</span></button>`,
   )
   .join("")}
 </div>
 <button class="pill" id="help" aria-label="Controls and credits">${icon("circle-help")}<span>Controls</span></button>
 </div>
 <div id="caption"><div id="mode"></div><h1></h1>
 <a href="?city=toronto&stop=13815" id="union-link" hidden>Union arrivals ↗</a>
 <small id="service">Loading streetcars…</small></div>
 <div id="dock" class="pill">
 <button id="places" aria-expanded="false" aria-controls="destinations">${icon("map-pin")} Go to ${icon("chevron-down")}</button>
 <button id="fly">${icon("plane")} Fly</button>
 <button id="walk">${icon("footprints")} Walk</button>
 <button id="drive">${icon("car-front")} Drive</button>
 <button id="bike">${icon("bike")} Bike</button>
 </div>
 <nav id="destinations" class="pill" aria-label="Destinations" hidden>
 ${Object.entries(places)
   .map(
     ([k, p]) =>
       `<button data-place="${k}">${icon(p.walk ? "footprints" : "plane")}${p.title}</button>`,
   )
   .join("")}
 </nav>
 <div id="steer">
 <button class="pill" id="reset" title="Reset viewpoint" aria-label="Reset viewpoint">${icon("rotate-ccw")}</button>
 <div class="pill"><button id="forward" aria-label="Move forward">${icon("arrow-up")}</button><button id="back" aria-label="Move back">${icon("arrow-down")}</button></div>
 </div>
 <dialog><button class="pill" id="dismiss" aria-label="Close">${icon("x")}</button>
 <h2>Explore Toronto</h2>
 <p>Drag to orbit in Fly or look around in Walk. Scroll or pinch to move closer. Move with WASD, arrow keys or the on-screen arrows. Q and E change altitude in Fly.</p>
 <p>Choose Drive or Bike. Hold ↑ to accelerate, ↓ to brake or reverse and ← or → to steer. WASD and the on-screen arrows work too. Space brakes, C changes camera and R resets your vehicle.</p>
 <p>Tap a passing car to take the wheel. Use Vehicles to switch rides, Go to for a different street, and the weather button to change seasons. Drive and Bike are simulations for exploring downtown. The mini-map shows nearby TTC streetcars in red. Traffic, storefronts and the cycling path in Roundhouse Park are illustrative.</p>
 <p>Pick a place to reset the camera. Select a station or streetcar in Fly to open its TTC details. The clock symbol marks scheduled trips.</p>
 <p>Streetcars use the TTC map’s feed and timetable fallback. Positions are estimates. The downtown model uses simplified buildings and illustrative materials.</p>
 <small>Contains information licensed under the <a href="https://open.toronto.ca/open-data-licence/" target="_blank" rel="noopener">Open Government Licence – Toronto</a>. Inspired by <a href="https://x.com/div8k/status/2135876050848530511" target="_blank" rel="noopener">Div’s Toronto Explorer</a> and <a href="https://x.com/thirdchillest/status/2136312669745651720" target="_blank" rel="noopener">Toronto Simulator’s driving and cycling</a>.</small></dialog>`,
  );
  const traffic = transit(scene, $("#markers"));
  const center = new T.Vector3(),
    focus = new T.Vector3(),
    dir = new T.Vector3();
  let yaw = 0,
    pitch = 0,
    distance = 0,
    walk = false,
    place,
    dirty = true,
    enabled = true,
    previous = 0,
    lastMove = 0;
  const keys = new Set(),
    touches = new Map();
  const drive = driving({
    scene,
    camera,
    land,
    light,
    query,
    canStep,
    keys,
    traffic,
    menu,
    redraw,
    save,
    onMode: renderMode,
  });
  createIcons({
    icons: {
      ArrowLeft,
      ArrowRight,
      CarFront,
      CarTaxiFront,
      Truck,
      Bike,
      Siren,
      BusFront,
      CloudSun,
      CloudRain,
      Flower2,
      Leaf,
      Snowflake,
      Video,
      ChevronDown,
      TramFront,
      Sun,
      Sunset,
      Moon,
      Footprints,
      Plane,
      MapPin,
      CircleHelp,
      X,
      RotateCcw,
      ArrowUp,
      ArrowDown,
    },
  });
  function redraw() {
    dirty = true;
  }
  function save(key, value) {
    query.set(key, value);
    history.replaceState(null, "", "?" + query);
  }
  function setTime(key) {
    for (const b of document.querySelectorAll("[data-light]"))
      b.setAttribute("aria-pressed", String(b.dataset.light === key));
    light.set(key);
    save("light", key);
    redraw();
  }
  function renderMode() {
    const vehicle = drive.current;
    $("#fly").setAttribute("aria-pressed", String(!vehicle && !walk));
    $("#walk").setAttribute("aria-pressed", String(!vehicle && walk));
    $("#drive").setAttribute(
      "aria-pressed",
      String(!!vehicle && vehicle.kind !== "bike"),
    );
    $("#bike").setAttribute("aria-pressed", String(vehicle?.kind === "bike"));
    $("#mode").textContent = walk ? "On foot" : "In flight";
  }
  function choose(key) {
    drive.end();
    place = key;
    const p = places[key];
    walk = !!p.walk;
    const eye = new T.Vector3(...p.eye),
      at = new T.Vector3(...p.at);
    if (key === "plaza" && innerWidth < innerHeight) {
      eye.z = 68;
      at.x = 1.8;
    }
    dir.subVectors(at, eye).normalize();
    yaw = Math.atan2(dir.x, -dir.z);
    pitch = Math.asin(dir.y);
    distance = walk ? 0 : eye.distanceTo(at);
    center.copy(walk ? eye : at);
    camera.fov = p.fov + (innerWidth < innerHeight ? (walk ? 15 : 10) : 0);
    camera.updateProjectionMatrix();
    $("h1").textContent = p.title;
    $("#union-link").hidden = key !== "union";
    for (const b of document.querySelectorAll("[data-place]"))
      b.setAttribute("aria-current", String(b.dataset.place === key));
    renderMode();
    menu(false);
    save("place", key);
    redraw();
  }
  function menu(state) {
    $("#destinations").hidden = !state;
    $("#places").setAttribute("aria-expanded", String(state));
  }
  function setMode(onFoot) {
    const v = drive.end();
    if (v) {
      if (v.raised && onFoot) return choose("plaza");
      walk = onFoot;
      yaw = v.angle;
      pitch = walk ? 0 : -0.68;
      distance = walk ? 0 : 420;
      center.set(v.x, walk ? 1.83 : 16, v.z);
      camera.fov = walk ? 75 : 56;
      camera.updateProjectionMatrix();
      $("#union-link").hidden = true;
      $("h1").textContent = v.name || "Toronto";
      save("place", place);
      renderMode();
      redraw();
      return;
    }
    if (walk === onFoot) return;
    if (onFoot) {
      choose(
        place === "rogers" || place === "plaza" || place === "tower"
          ? "plaza"
          : "union",
      );
    } else choose(place === "union" ? "skyline" : "tower");
  }
  function move(x, z, y = 0) {
    const speed = walk ? 1 : clamp(distance / 70, 1, 24);
    const nextX = center.x + speed * (Math.cos(yaw) * x + Math.sin(yaw) * z);
    const nextZ = center.z + speed * (Math.sin(yaw) * x - Math.cos(yaw) * z);
    if (!walk || canStep(nextX, center.z)) center.x = nextX;
    if (!walk || canStep(center.x, nextZ)) center.z = nextZ;
    if (!walk) center.y = clamp(center.y + y * speed, 2, 650);
    center.x = clamp(center.x, -1600, 1700);
    center.z = clamp(center.z, -1900, 630);
    redraw();
  }
  function zoom(delta) {
    if (drive.current) return drive.zoom(delta);
    if (walk) move(0, clamp(-delta * 9, -2, 2));
    else distance = clamp(distance * Math.exp(delta), 12, 2380);
    redraw();
  }
  function resize() {
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, innerWidth < 760 ? 1.65 : 1.45),
    );
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    if (drive.current) drive.resize();
    else if (place)
      camera.fov =
        places[place].fov + (camera.aspect < 1 ? (walk ? 15 : 10) : 0);
    camera.updateProjectionMatrix();
    redraw();
  }
  function draw(t) {
    requestAnimationFrame(draw);
    const step = Math.min(0.12, (t - lastMove) * 0.001);
    lastMove = t;
    if (document.hidden || $("dialog").open) return;
    const vehicle = drive.update(t, step);
    if (vehicle.animate) dirty = true;
    if (!drive.current && keys.size) {
      const held = (a, b) => Number(keys.has(a) || keys.has(b));
      const s = step * (keys.has("shift") ? 19 : 6);
      move(
        (held("d", "arrowright") - held("a", "arrowleft")) * s,
        (held("w", "arrowup") - held("s", "arrowdown")) * s,
        (held("e") - held("q")) * s,
      );
    }
    if (
      !dirty &&
      ((!enabled && !drive.current) ||
        t - previous < (reduce ? 900 : drive.current ? 65 : walk ? 900 : 180))
    )
      return;
    previous = t;
    dirty = false;
    if (!drive.current) {
      dir.set(
        Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        -Math.cos(yaw) * Math.cos(pitch),
      );
      camera.position.copy(center).addScaledVector(dir, -distance);
      focus.copy(camera.position).add(dir);
      camera.lookAt(focus);
    }
    camera.updateMatrixWorld();
    const heading =
      ((Math.round(((vehicle.yaw ?? yaw) * 180) / Math.PI) % 360) + 360) % 360;
    $("#bearing").textContent =
      ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
        Math.round(heading / 45) % 8
      ] +
      "  " +
      heading +
      "°";
    traffic.animate(drive.current, camera);
    traffic.project(camera, !walk && !drive.current);
    renderer.render(scene, camera);
  }
  $("#places").onclick = () =>
    drive.current ? drive.panel("routes") : menu($("#destinations").hidden);
  $("#drive").onclick = () => {
    if (drive.current && drive.current.kind !== "bike")
      return drive.panel("fleet");
    drive.begin(
      "coupe",
      drive.current?.street ||
        {
          union: "union",
          harbour: "quay",
          tower: "tower",
          plaza: "tower",
          rogers: "tower",
        }[place] ||
        "king",
    );
  };
  $("#bike").onclick = () => {
    if (drive.current?.kind === "bike") return drive.panel("fleet");
    drive.begin(
      "bike",
      drive.current?.street || (place === "union" ? "union" : "park"),
    );
  };
  $("#reset").onclick = () => choose(place);
  $("#fly").onclick = () => setMode(false);
  $("#walk").onclick = () => setMode(true);
  $("#help").onclick = () => {
    menu(false);
    drive.release();
    drive.panel();
    $("dialog").showModal();
  };
  $("#dismiss").onclick = () => $("dialog").close();
  $("#toggle-ttc").onclick = (e) => {
    enabled = !enabled;
    e.currentTarget.setAttribute("aria-pressed", String(enabled));
    traffic.set(enabled);
    redraw();
  };
  for (const b of document.querySelectorAll("[data-place]"))
    b.onclick = () => choose(b.dataset.place);
  for (const b of document.querySelectorAll("[data-light]"))
    b.onclick = () => setTime(b.dataset.light);
  for (const [id, k] of [
    ["forward", "w"],
    ["back", "s"],
  ]) {
    const b = $("#" + id);
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId);
      keys.add(k);
      move(0, k === "w" ? 0.85 : -0.85);
    };
    b.onlostpointercapture = () => keys.delete(k);
    b.onclick = (e) => {
      if (!e.detail) move(0, k === "w" ? 1 : -1);
    };
  }
  let tap;
  canvas.onpointerdown = (e) => {
    tap = touches.size ? null : [e.clientX, e.clientY];
    menu(false);
    drive.panel();
    drive.drag(true);
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, new T.Vector2(e.clientX, e.clientY));
  };
  canvas.onpointerup = (e) => {
    if (tap && Math.hypot(tap[0] - e.clientX, tap[1] - e.clientY) < 5)
      drive.take(e.clientX, e.clientY);
    tap = null;
  };
  canvas.onlostpointercapture = (e) => {
    touches.delete(e.pointerId);
    if (!touches.size) drive.drag(false);
  };
  canvas.onpointermove = (e) => {
    const pos = touches.get(e.pointerId);
    if (!pos) return;
    const other = [...touches.values()].find((v) => v !== pos);
    const before = other ? pos.distanceTo(other) : 0;
    const dx = e.clientX - pos.x,
      dy = e.clientY - pos.y;
    pos.set(e.clientX, e.clientY);
    if (other)
      zoom(Math.log(Math.max(1, before) / Math.max(1, pos.distanceTo(other))));
    else {
      if (drive.current) return drive.look(dx, dy);
      yaw -= dx * (walk ? 0.004 : 0.005);
      pitch = clamp(
        pitch + dy * 0.004,
        walk ? -1.37 : -1.5,
        walk ? 1.48 : -0.035,
      );
      redraw();
    }
  };
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(clamp(e.deltaY * 0.00135, -0.53, 0.53));
    },
    { passive: false },
  );
  window.addEventListener("keydown", (e) => {
    if ($("dialog").open || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "escape") menu(false);
    if (drive.current) {
      if (!e.repeat) drive.key(k);
      if (
        k === " " &&
        (drive.current.speed !== 0 ||
          e.target.tagName !== "BUTTON" ||
          !e.target.matches(":focus-visible") ||
          keys.has(" "))
      ) {
        e.preventDefault();
        keys.add(k);
        return;
      }
    }
    if (
      [
        "arrowup",
        "arrowdown",
        "arrowright",
        "arrowleft",
        "a",
        "s",
        "d",
        "w",
        "q",
        "e",
        "shift",
      ].includes(k)
    ) {
      if (k !== "shift") e.preventDefault();
      keys.add(k);
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => {
    keys.clear();
    touches.clear();
  });
  window.addEventListener("resize", resize);
  resize();
  setTime(
    ["night", "golden", "day"].includes(query.get("light"))
      ? query.get("light")
      : query.get("place") === "union"
        ? "golden"
        : "day",
  );
  choose(
    Object.hasOwn(places, query.get("place")) ? query.get("place") : "skyline",
  );
  if (
    ["coupe", "pickup", "bus", "bike", "taxi", "patrol"].includes(
      query.get("vehicle"),
    )
  )
    drive.begin(query.get("vehicle"), query.get("street"));
  draw(performance.now());
  $("#loading").remove();
}
