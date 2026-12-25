import * as T from "three";
import {
  roadsFor,
  startTrip,
  advance,
  starts,
  fleet,
  limit,
  ease,
  wrap,
} from "./motion";
import { vehicleModel, cockpit } from "./models";
import { cityTraffic } from "./traffic";
import { streets } from "./streets";
import { climate, skies } from "./weather";

const $ = (s) => document.querySelector(s);
const icon = (name) => `<i data-lucide="${name}"></i>`;
const vehicles = {
  coupe: "car-front",
  taxi: "car-taxi-front",
  pickup: "truck",
  patrol: "siren",
  bus: "bus-front",
  bike: "bike",
};
const conditions = {
  summer: "sun",
  spring: "flower-2",
  fall: "leaf",
  snow: "snowflake",
  rain: "cloud-rain",
};
const cameras = { chase: "Chase", cab: "First person", wide: "Wide" };
const label = (s) =>
  s === "F G Gardiner Xy W" || s === "F G Gardiner Xy E"
    ? "Gardiner Expressway"
    : s || "Downtown Toronto";
const valid = (map, k, fallback) => (Object.hasOwn(map, k) ? k : fallback);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

function navigatorMap(canvas, roads) {
  const c = canvas.getContext("2d");
  let previous = -1000;
  return (v, traffic, t) => {
    if (t - previous < 88) return;
    previous = t;
    c.fillStyle = "#101b29";
    c.fillRect(0, 0, 320, 320);
    c.save();
    c.translate(160, 185);
    c.rotate(-v.angle);
    c.translate(-v.x, -v.z);
    c.lineCap = "round";
    for (const s of roads.nearby(v.x, v.z, 245)) {
      c.strokeStyle =
        s.raised === v.raised
          ? s.raised
            ? "#819fc0"
            : s.w >= 10
              ? "#788ba4"
              : "#415368"
          : "#29394f";
      c.lineWidth = s.w;
      c.beginPath();
      c.moveTo(s.x, s.z);
      c.lineTo(s.bx, s.bz);
      c.stroke();
    }
    for (const { x, z } of traffic) {
      c.beginPath();
      c.arc(x, z, 6.6, 0, Math.PI * 2);
      c.fillStyle = "#ff4e57";
      c.fill();
      c.strokeStyle = "white";
      c.lineWidth = 2;
      c.stroke();
    }
    c.restore();
    c.fillStyle = "#77eeff";
    c.strokeStyle = "#092134";
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(160, 159);
    c.lineTo(177, 203);
    c.lineTo(160, 195);
    c.lineTo(143, 203);
    c.closePath();
    c.stroke();
    c.fill();
  };
}

export function driving({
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
  onMode,
}) {
  const node = $("#city-scene");
  const weather = climate(scene, light);
  const cab = cockpit(camera);
  let routes,
    drawRoads,
    background,
    mini,
    model,
    trip,
    weatherKey,
    cameraKey,
    original,
    rotation = 0,
    tilt = 0,
    heading = 0,
    drag = false,
    zoom = 1;
  const models = new Map();
  const presses = new Map();
  node.insertAdjacentHTML(
    "beforeend",
    `
 <div id="instruments" hidden>
   <div class="speed-pill pill"><strong id="speed">0</strong><span>km/h<br><b id="gear">D</b></span><div><b id="street-name"></b><small id="vehicle-name"></small></div></div>
   <canvas id="mini" width="320" height="320" aria-label="Nearby roads and TTC streetcars"></canvas>
   <div id="stuck" class="pill" hidden>Reverse and steer, or reset</div>
   <div id="vehicle-tools">
     <button class="pill" id="garage" aria-label="Choose vehicle" title="Choose vehicle" aria-expanded="false">${icon("car-front")}<span>Vehicles</span></button>
     <button class="pill" id="camera" title="Switch camera (C)" aria-label="Switch camera">${icon("video")}<span></span></button>
     <button class="pill" id="season" aria-label="Weather and season" title="Weather and season" aria-expanded="false">${icon("cloud-sun")}<span></span></button>
     <button class="pill" id="restart" title="Reset vehicle (R)" aria-label="Reset vehicle">${icon("rotate-ccw")}<span>Reset</span></button>
   </div>
   <div class="pill choices" id="fleet" hidden>
    <strong>Choose vehicle</strong>
    ${Object.entries(fleet)
      .map(
        ([key, v]) =>
          `<button data-vehicle="${key}">${icon(vehicles[key])} ${v.title}</button>`,
      )
      .join("")}
   </div>
   <div class="pill choices" id="climate" hidden>
    <strong>Weather and season</strong>
    ${Object.entries(skies)
      .map(
        ([key, k]) =>
          `<button data-weather="${key}">${icon(conditions[key])} ${k}</button>`,
      )
      .join("")}
   </div>
   <nav id="routes" class="pill choices" aria-label="Start on a street" hidden>
    <strong>Start a ride</strong>
    <button data-street="park" hidden>${icon("bike")} Roundhouse Park</button>
    ${Object.entries(starts)
      .map(
        ([key, [title]]) =>
          `<button data-street="${key}">${icon("map-pin")} ${title}</button>`,
      )
      .join("")}
   </nav>
   <div class="drive-pad" id="turn"><button class="pill" data-hold="a" aria-label="Steer left">${icon("arrow-left")}</button><button class="pill" data-hold="d" aria-label="Steer right">${icon("arrow-right")}</button></div>
   <div class="drive-pad" id="pedals"><button class="pill" data-hold="s" aria-label="Brake and reverse">${icon("arrow-down")}</button><button class="pill" data-hold="w" aria-label="Accelerate">${icon("arrow-up")}</button></div>
 </div>`,
  );
  const panels = { routes: "places", climate: "season", fleet: "garage" };
  const readout = $("#speed"),
    gear = $("#gear"),
    street = $("#street-name"),
    blocked = $("#stuck");
  function panel(name) {
    for (const [p, btn] of Object.entries(panels)) {
      const el = $("#" + p),
        show = p === name && el.hidden;
      el.hidden = !show;
      $("#" + btn).setAttribute("aria-expanded", String(show));
    }
    presses.clear();
  }
  function setWeather(k) {
    weatherKey = k;
    weather.set(k);
    for (const b of document.querySelectorAll("[data-weather]"))
      b.setAttribute("aria-pressed", String(b.dataset.weather === k));
    $("#season span").textContent = skies[k];
    $("#season").dataset.season = k;
    if (trip) save("weather", k);
    panel();
    redraw();
  }
  function setCamera(k) {
    cameraKey = k;
    rotation = tilt = 0;
    zoom = 1;
    $("#camera span").textContent = cameras[k];
    $("#camera").dataset.view = k;
    if (trip) save("camera", k);
    resize();
    redraw();
  }
  function resize() {
    if (!trip) return;
    camera.fov =
      (cameraKey === "cab" ? 78 : 59) + (innerHeight > innerWidth ? 14 : 0);
    camera.updateProjectionMatrix();
  }
  function begin(kind, streetKey, keep = false) {
    const key = valid(fleet, kind, "coupe");
    if (!routes) {
      routes = roadsFor(land);
      drawRoads = streets(scene, routes, land.trees);
      background = cityTraffic(scene, routes, light.uniforms);
      mini = navigatorMap($("#mini"), routes);
    }
    const start =
      key === "bike" && streetKey === "park"
        ? "park"
        : valid(starts, streetKey, key === "bike" ? "quay" : "king");
    $('[data-street="park"]').hidden = key !== "bike";
    menu(false);
    panel();
    if (model) model.root.visible = false;
    const same = keep && trip && trip.kind !== "bike" && key !== "bike";
    trip = same
      ? { ...trip, kind: key, speed: 0, steer: 0, roll: 0, blocked: false }
      : startTrip(routes, start, key);
    original = start;
    if (!models.has(key)) {
      const m = vehicleModel(key, light.uniforms);
      scene.add(m.root);
      models.set(key, m);
    }
    model = models.get(key);
    model.root.visible = true;
    heading = trip.angle;
    keys.clear();
    node.classList.add("motoring");
    $("#instruments").hidden = false;
    $("#places").setAttribute("aria-controls", "routes");
    street.textContent = label(trip.name);
    $("#vehicle-name").textContent = fleet[key].title;
    for (const b of document.querySelectorAll("[data-vehicle]"))
      b.setAttribute("aria-pressed", String(b.dataset.vehicle === key));
    for (const b of document.querySelectorAll("[data-street]"))
      b.setAttribute("aria-pressed", String(b.dataset.street === start));
    query.set("street", start);
    query.set("vehicle", key);
    setCamera(cameraKey);
    setWeather(weatherKey);
    onMode();
  }
  function end() {
    if (!trip) return;
    const previous = trip;
    trip = null;
    model.root.visible = false;
    drawRoads(null);
    background.update(null);
    light.uniforms.beams.value.set(0, 0, 0, 0);
    cab(previous, false);
    node.classList.remove("motoring");
    $("#instruments").hidden = true;
    $("#places").setAttribute("aria-controls", "destinations");
    panel();
    keys.clear();
    for (const k of ["street", "vehicle", "camera", "weather"]) query.delete(k);
    weather.set("summer");
    return previous;
  }
  function controls() {
    const values = [...presses.values()];
    const held = (a, b) =>
      Number(keys.has(a) || keys.has(b) || values.includes(a));
    return {
      gas: held("w", "arrowup"),
      reverse: held("s", "arrowdown"),
      steer: held("d", "arrowright") - held("a", "arrowleft"),
      stop: keys.has(" "),
    };
  }
  const look = new T.Vector3();
  function update(t, dt) {
    const animate = weather.tick(t);
    if (!trip) return { animate: animate && !reduce };
    const v = trip,
      bike = v.kind === "bike",
      bus = v.kind === "bus";
    const input = controls();
    const moving = !!(
      v.speed ||
      input.gas ||
      input.reverse ||
      input.steer ||
      Math.abs(v.steer) > 0.01 ||
      Math.abs(v.roll) > 0.001
    );
    advance(v, input, dt, routes, canStep, weatherKey);
    const y = v.raised ? 7.51 : 0.114;
    model.root.position.set(v.x, y, v.z);
    model.root.rotation.y = -v.angle;
    const pov = cameraKey === "cab";
    light.uniforms.beams.value.set(
      v.x,
      v.z,
      Math.sin(v.angle),
      -Math.cos(v.angle),
    );
    model.update(v, pov);
    cab(v, pov, weatherKey, t);
    drawRoads(v, weatherKey);
    if (!drag && moving) {
      rotation = ease(rotation, 0, 4.4, dt);
      tilt = ease(tilt, 0, 4, dt);
    }
    heading += wrap(v.angle - heading) * (1 - Math.exp(-(pov ? 65 : 8) * dt));
    const yaw = heading + rotation,
      dx = Math.sin(yaw),
      dz = -Math.cos(yaw);
    if (pov) {
      const right = bike ? 0 : bus ? -0.62 : -0.368;
      const forward = bus ? 4.65 : bike ? -0.174 : -0.22;
      const h = bike
        ? 1.596
        : bus
          ? 2.28
          : v.kind === "coupe"
            ? 1.061
            : v.kind === "taxi"
              ? 1.287
              : 1.501;
      camera.position.set(
        v.x + Math.sin(v.angle) * forward + Math.cos(v.angle) * right,
        y + h,
        v.z - Math.cos(v.angle) * forward + Math.sin(v.angle) * right,
      );
      look.copy(camera.position);
      look.x += dx;
      look.z += dz;
      look.y += (bike ? -0.355 : -0.092) + tilt;
    } else {
      const wide = cameraKey === "wide";
      let d = (bike ? 4.09 : bus ? 14.7 : 7.63) * (wide ? 1.81 : 1) * zoom;
      if (!v.raised)
        for (let m = 1.1; m < d; m += 0.55)
          if (!canStep(v.x - dx * m, v.z - dz * m)) {
            d = Math.max(bike ? 1.75 : 3.34, m - 0.52);
            break;
          }
      const height = (bike ? 1.92 : bus ? 4.9 : 2.51) * (wide ? 2.24 : 1);
      camera.position.set(
        v.x - dx * d,
        y + Math.max(0.62, height + tilt * d),
        v.z - dz * d,
      );
      look.set(
        v.x + dx * 3,
        y + (bike ? 0.954 : bus ? 2.19 : 1.05),
        v.z + dz * 3,
      );
    }
    camera.lookAt(look);
    background.update(v, camera, dt);
    if (bike && pov && !reduce) camera.rotateZ(v.roll * 0.5);
    readout.textContent = Math.round(Math.abs(v.speed) * 3.6);
    gear.textContent =
      v.speed < 0 ? "R" : v.braking ? "BRAKE" : bike ? "RIDE" : "D";
    street.textContent = label(v.name);
    blocked.hidden = !v.blocked;
    mini(v, traffic.locations(), t);
    return {
      animate:
        moving ||
        Math.abs(wrap(heading - v.angle)) > 0.0001 ||
        (animate && !reduce),
      yaw,
    };
  }
  function cycle() {
    setCamera(
      cameraKey === "chase" ? "cab" : cameraKey === "cab" ? "wide" : "chase",
    );
  }
  $("#camera").onclick = cycle;
  $("#garage").onclick = () => panel("fleet");
  $("#season").onclick = () => panel("climate");
  $("#restart").onclick = () => begin(trip.kind, original);
  for (const b of document.querySelectorAll("[data-weather]"))
    b.onclick = () => setWeather(b.dataset.weather);
  for (const b of document.querySelectorAll("[data-street]"))
    b.onclick = () => begin(trip.kind, b.dataset.street);
  for (const b of document.querySelectorAll("[data-vehicle]"))
    b.onclick = () => begin(b.dataset.vehicle, original, true);
  for (const b of document.querySelectorAll("[data-hold]")) {
    b.onpointerdown = (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      presses.set(e.pointerId, b.dataset.hold);
      b.classList.add("pressed");
    };
    b.onlostpointercapture =
      b.onpointercancel =
      b.onpointerup =
        (e) => {
          presses.delete(e.pointerId);
          b.classList.remove("pressed");
        };
    b.oncontextmenu = (e) => e.preventDefault();
  }
  const release = () => {
    keys.clear();
    presses.clear();
    drag = false;
    if (trip) trip.speed = 0;
  };
  window.addEventListener("blur", release);
  document.addEventListener("visibilitychange", release);
  setWeather(valid(skies, query.get("weather"), "summer"));
  setCamera(valid(cameras, query.get("camera"), "chase"));
  return {
    get current() {
      return trip;
    },
    begin,
    end,
    resize,
    update,
    panel,
    release,
    take(x, y) {
      if (!trip) return;
      const other = background.pick(camera, x, y);
      if (!other) return;
      begin(
        other.kind,
        other.raised ? "gardiner" : trip.raised ? "king" : original,
      );
      Object.assign(trip, other);
      heading = trip.angle;
      redraw();
    },
    key(k) {
      if (k === "c") cycle();
      if (k === "r") begin(trip.kind, original);
      if (k === "escape") panel();
    },
    drag(active) {
      drag = active;
    },
    look(dx, dy) {
      rotation = wrap(rotation - dx * 0.006);
      tilt = limit(tilt + dy * 0.003, -0.24, 0.82);
      redraw();
    },
    zoom(dx) {
      zoom = limit(zoom * Math.exp(dx), 0.72, 1.46);
      redraw();
    },
  };
}
