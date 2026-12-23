import {
  Navigation,
  Search,
  Grid2x2,
  Shuffle,
  Play,
  Pause,
  Eye,
  X,
  Flag,
  ChevronUp,
  TrainFront,
  ArrowUpRight,
  Sun,
} from "lucide";
import { position, viewTime } from "./engine";
import { tripKey } from "./reports";

export function undergroundHome(toronto) {
  // Fit the rail network inside the usable screen area, including the dock.
  const span = toronto ? [30200, 22300] : [40400, 49300];
  const ppm = Math.min(
    (innerWidth - 50) / span[0],
    Math.max(260, innerHeight - 232) / span[1],
  );
  return {
    center: toronto ? [-79.432, 43.716] : [-73.966, 40.722],
    zoom: Math.log2(ppm * (toronto ? 56600 : 59300)),
    bearing: toronto ? -10 : 4,
    pitch: 12,
  };
}
const views = ["Chase", "Side", "Cab", "Skyline"];
export function underground({
  city,
  ui,
  getNet,
  getSelected,
  pick,
  reset,
  search,
  showLine,
  dialog,
  head,
  tag,
  badge,
  icon,
  esc,
  toast,
  home,
  prefs,
  reportCount,
}) {
  const $ = (id) => document.getElementById(id);
  const map = ui.map;
  document.body.insertAdjacentHTML(
    "beforeend",
    `
    <div id="sub-scene" hidden></div>
    <a id="daylink" href="?city=${city}">${icon(Sun)} Street map</a>
    <div id="night-overview">
      <div class="night-kicker">${city === "nyc" ? "NYC" : "TTC"} Underground</div>
      <div id="train-count">Connecting…</div>
      <div id="source-count"></div>
      <button id="start-trip">${icon(TrainFront)} Ride a train ${icon(ArrowUpRight)}</button>
    </div>
    <div id="sub-caption" hidden></div>
    <section id="sub-trip" hidden>
      <button id="sub-details" aria-label="Train details and upcoming stops"></button>
      <button id="sub-report" aria-label="Report on this train" title="Report">${icon(Flag)}</button>
      <button id="leave-trip" aria-label="Return to network">${icon(X)}</button>
    </section>
    <nav id="night-nav" aria-label="Underground controls">
      ${[
        ["locate", Navigation, "Near me"],
        ["stations", Search, "Stations"],
        ["lines", Grid2x2, "Lines"],
        ["random", Shuffle, "Random"],
        ["view", Eye, "View"],
        ["watch", Play, "Watch"],
      ]
        .map(
          ([id, img, label]) =>
            `<button id="sub-${id}">${icon(img)}<span>${label}</span></button>`,
        )
        .join("")}
    </nav>`,
  );
  const panel = $("sub-trip"),
    canvas = $("sub-scene");
  let active,
    scene,
    watching = false,
    lastSwitch = 0,
    lastCam = 0,
    generation = 0,
    view = 0,
    lastReportCount = 0;
  const visible = () =>
    !document.hidden &&
    !$("modal").open &&
    !document.body.classList.contains("trip-open");
  const now = () => viewTime(getNet());
  function chooseCamera(index) {
    view = index;
    lastCam = performance.now();
    $("sub-view").innerHTML =
      icon(Eye) + "<span>View<small>" + views[view] + "</small></span>";
    $("sub-view").title =
      "Camera · " +
      views[view] +
      ". Switch to " +
      views[(view + 1) % views.length];
    scene?.setView(view);
  }
  function watch(value) {
    watching = value;
    lastSwitch = lastCam = performance.now();
    $("sub-watch").innerHTML =
      icon(watching ? Pause : Play) +
      "<span>" +
      (watching ? "Pause" : "Watch") +
      "</span>";
    $("sub-watch").setAttribute("aria-pressed", watching);
  }
  function leave() {
    generation++;
    active = null;
    scene?.dispose();
    scene = null;
    document.body.classList.remove(
      "in-tunnel",
      "trip-open",
      "diving",
      "riding-night",
    );
    panel.hidden =
      canvas.hidden =
      $("sub-caption").hidden =
      $("sub-view").hidden =
        true;
    watch(false);
    update();
  }
  function network(fly = true) {
    reset();
    const options = home();
    map.easeTo({ ...options, duration: fly && !prefs.matches ? 1150 : 0 });
  }
  function random(keepWatching = false) {
    const all = getNet()?.vehicles || [];
    if (!all.length) {
      watch(false);
      return toast("No active trains. Try a station or another time.");
    }
    const available = all.filter(
      (v) => v.key !== active?.key && v.times.at(-1).time - now() > 95,
    );
    const others = all.filter((v) => v.key !== active?.key);
    const pool = available.length ? available : others.length ? others : all;
    const next = pool[Math.floor(Math.random() * pool.length)];
    if (!keepWatching) watch(false);
    pick(next);
  }
  async function enter(v) {
    const id = ++generation;
    const oldScene = scene;
    active = v;

    document.body.classList.remove("trip-open");
    document.body.classList.add("riding-night", "diving");
    panel.hidden = $("sub-view").hidden = false;
    $("sub-caption").hidden = true;
    chooseCamera(0);
    lastSwitch = lastCam = performance.now();
    const target = position(v, now());
    update();
    const duration = prefs.matches || oldScene ? 0 : 1550;
    try {
      await ui.ready;
      if (id !== generation || !active) return;
      map.stop();
      map.flyTo({
        center: target.xy,
        zoom: 16.2,
        bearing: target.angle,
        pitch: 30,
        duration,
        essential: false,
      });
      const [{ createScene }] = await Promise.all([
        import("./tunnel-scene"),
        new Promise((resolve) => setTimeout(resolve, duration)),
      ]);
      if (id !== generation || !active) return;
      oldScene?.dispose();
      scene = null;
      canvas.hidden = false;
      scene = createScene({
        element: canvas,
        map,
        train: () => active,
        at: now,
        reduced: prefs.matches,
        city,
        onLevel(label) {
          $("sub-caption").textContent = label;
          $("sub-caption").hidden = false;
        },
        onManual: () => {
          watch(false);
          if (view === 2) chooseCamera(0);
        },
        onFailure: () => fallback(id),
      });
      scene.setView(view);
      document.body.classList.add("in-tunnel");
      document.body.classList.remove("diving");
      lastSwitch = lastCam = performance.now();
    } catch (error) {
      console.warn(error);
      fallback(id);
    }
  }
  function fallback(id) {
    if (id !== generation || !active) return;
    const v = active;
    leave();

    ui.follow(v, true);
    toast("3D ride unavailable. Following the train on the network map.");
    document.body.classList.add("trip-open");
  }
  function update() {
    const net = getNet();
    const v = getSelected();
    const count = net?.vehicles.length || 0;
    const loaded = !!net?.files;
    $("night-overview").hidden = !!v || !$("info").hidden;
    $("train-count").innerHTML = loaded
      ? `<strong>${count}</strong> ${count === 1 ? "train" : "trains"}`
      : "Connecting…";
    const live = net?.live || 0;
    $("source-count").textContent = !loaded
      ? ""
      : net.replay
        ? "Replaying a snapshot"
        : !count
          ? "No trips in service"
          : live
            ? live +
              " feed estimates" +
              (count > live ? " · " + (count - live) + " scheduled" : "")
            : "Scheduled positions";
    $("start-trip").disabled = !count;
    $("sub-random").disabled = $("sub-watch").disabled = !count;
    if (!active) return;
    if (!v) {
      const resume = watching && count;
      leave();
      if (resume) {
        watch(true);
        random(true);
      } else network();
      return;
    }
    const changed = active.key !== v.key || active.track !== v.track;
    active = v;
    if (changed) {
      enter(v);
      return;
    }
    const p = position(v, now());
    const sec = Math.max(0, Math.round(p.next.time - now()));
    const time = sec
      ? Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0")
      : "Due";
    const n = reportCount(tripKey(v));
    $("sub-details").innerHTML =
      badge(v.line) +
      `<span><b>To ${esc(v.dest)}</b><small>Next · ${esc(p.next.stop.name)} · ${time}</small></span>${icon(ChevronUp)}`;
    $("sub-report").hidden = !!net.replay;
    $("sub-report").classList.toggle("marked", !!n);
    $("sub-report").title = n
      ? "See " + n + " rider report" + (n > 1 ? "s" : "")
      : "Report a condition";
    $("sub-report").setAttribute("aria-label", $("sub-report").title);
    lastReportCount = n;
    const t = performance.now();
    if (!watching || !scene || !visible()) {
      lastCam = lastSwitch = t;
      return;
    }
    if (t - lastSwitch > 26000) random(true);
    else if (t - lastCam > 6500) chooseCamera((view + 1) % views.length);
  }
  function toggleDetails() {
    document.body.classList.toggle("trip-open");
    $("sheet").scrollTop = 0;
    if (document.body.classList.contains("trip-open")) watch(false);
  }
  $("sub-report").onclick = () =>
    lastReportCount ? toggleDetails() : $("flag")?.click();
  $("sub-details").onclick = toggleDetails;
  $("leave-trip").onclick = () => network();
  $("sub-view").onclick = () => chooseCamera((view + 1) % views.length);
  $("sub-locate").onclick = () => $("near").click();
  $("sub-stations").onclick = () => search(null, "stations");
  $("sub-lines").onclick = () => {
    const net = getNet();
    if (!net) return;
    const lines = Object.values(net.routes)
      .filter((r) => r.patterns.length)
      .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));
    dialog(
      head("Lines") +
        tag(city === "nyc" ? "New York City subway" : "TTC subway & LRT") +
        lines
          .map((r, i) => {
            const n = net.vehicles.filter((v) => v.line === r).length;
            return `<button class="row" data-night-line="${i}">${badge(r)}<span>${esc(r.name)}</span><small>${n} train${n === 1 ? "" : "s"}</small></button>`;
          })
          .join(""),
    );
    $("modal")
      .querySelectorAll("[data-night-line]")
      .forEach((b) => (b.onclick = () => showLine(lines[b.dataset.nightLine])));
  };
  $("start-trip").onclick = () => random();
  $("sub-random").onclick = () => random();
  $("sub-watch").onclick = () => {
    watch(!watching);
    if (watching && !active) random(true);
  };
  $("sub-view").hidden = true;
  $("home").onclick = () => network();
  document.addEventListener("visibilitychange", () => {
    lastCam = lastSwitch = performance.now();
  });
  window.addEventListener("pagehide", (e) => {
    if (!e.persisted) scene?.dispose();
  });
  setInterval(update, 1000);
  return {
    enter,
    leave,
    network,
    update,
    toggleDetails,
    hasTrip: () => !!active,
  };
}
