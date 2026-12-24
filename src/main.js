import "./style.css";
import "./reports.css";
import "./underground.css";
import { underground, undergroundHome } from "./underground";
import { riderReports } from "./report-ui";
import { labels, tripKey, visible } from "./reports";
import {
  Building2,
  TrainFront,
  Bus,
  TramFront,
  Bell,
  Navigation,
  ChevronDown,
  ChevronsLeftRight,
  Flag,
  X,
  Radio,
  Clock3,
  MapPin,
  Plus,
  Minus,
  ChevronRight,
  TrainFrontTunnel,
  ChevronUp,
  Layers,
  Search,
  RotateCcw,
  Eye,
  House,
  Map as MapIcon,
  Check,
} from "lucide";
import { position, distance, now, viewTime } from "./engine";
import { createMap, dark } from "./map";
import { load, update, getAlerts, saveRide, takeRide } from "./source";

const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
function icon(paths) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    paths
      .map(
        ([name, a]) =>
          "<" +
          name +
          " " +
          Object.entries(a)
            .map(([k, v]) => k + '="' + v + '"')
            .join(" ") +
          "/>",
      )
      .join("") +
    "</svg>"
  );
}
const params = new URLSearchParams(location.search);
const night = params.get("underground") === "1";
document.body.classList.toggle("night", night);
let sub;
const city =
    new URLSearchParams(location.search).get("city") === "toronto"
      ? "toronto"
      : "nyc",
  to = city === "toronto";
const title = to ? "Toronto" : "New York",
  agency = to ? "TTC" : "MTA",
  repo = "wilsonwu-ai/transit-live";
const networks = to
  ? {
      ttc: ["Subway & LRT", TrainFrontTunnel],
      streetcar: ["Streetcars", TramFront],
      ttcbus: ["Buses", Bus],
    }
  : {
      subway: ["Subway", TrainFrontTunnel],
      bus: ["Buses", Bus],
      lirr: ["LIRR", TrainFront],
      mnr: ["Metro-North", TrainFront],
      path: ["PATH", TrainFront],
    };
const home = to
  ? { center: [-79.3869, 43.6608], zoom: 14.2, bearing: -14, pitch: 46 }
  : { center: [-73.9896, 40.7512], zoom: 14.1, bearing: 27, pitch: 46 };

const prefs = matchMedia("(prefers-reduced-motion: reduce)");
const base = Object.keys(networks)[0];
let mode = base,
  net,
  selected = null,
  line = null,
  riding = false,
  alertData,
  reports = [],
  stationIds,
  expanded = false,
  allStops = false,
  generation = 0,
  refreshing = false,
  toastTimer,
  replayTimer;
const sets = new Map();
const sheet = $("#sheet"),
  info = $("#info"),
  modal = $("#modal");
const when = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Toronto",
  hour: "numeric",
  minute: "2-digit",
});
const clock = (t) => when.format(new Date(t * 1000));
const elapsed = (t) => {
  const sec = Math.max(0, Math.floor(now() - t));
  return sec < 60 ? sec + "s" : Math.floor(sec / 60) + "m";
};
const at = () => viewTime(net);
const eta = (t) =>
  t - at() < 30 ? "Due" : Math.ceil((t - at()) / 60) + " min";
const dist = (m) =>
  to
    ? m < 1000
      ? Math.round(m / 10) * 10 + " m"
      : (m / 1000).toFixed(1) + " km"
    : m < 80
      ? Math.round((m * 3.28084) / 10) * 10 + " ft"
      : (m / 1609).toFixed(1) + " mi";
const badge = (r, small = false) =>
  '<span class="badge ' +
  (r.label.length > 2 ? "wide " : "") +
  (small ? "mini" : "") +
  '" style="background:' +
  r.color +
  ";color:" +
  (dark(r.color) ? "#101918" : "white") +
  '">' +
  esc(r.label) +
  "</span>";
const close =
  '<button class="close" aria-label="Close">' + icon(X) + "</button>";
const head = (s) =>
  '<div class="headline"><h2>' + s + "</h2>" + close + "</div>";
const row = (html, attr = "") =>
  '<button class="row" ' + attr + ">" + html + icon(ChevronRight) + "</button>";
const text = (s) => '<p class="text">' + s + "</p>";
const tag = (s) => '<span class="tag">' + s + "</span>";
const cityHref = (c) => "?city=" + c + (night ? "&underground=1" : "");
function toast(s, undo) {
  clearTimeout(toastTimer);
  $("#toast").textContent = s;
  $("#toast").classList.toggle("success", !!undo);
  if (undo) {
    const button = document.createElement("button");
    button.textContent = "Undo";
    button.onclick = () => {
      $("#toast").hidden = true;
      undo();
    };
    $("#toast").append(button);
  }
  $("#toast").hidden = false;
  toastTimer = setTimeout(
    () => ($("#toast").hidden = true),
    undo ? 9000 : 3900,
  );
}
function dialog(html) {
  modal.innerHTML = html;
  if (!modal.open) modal.showModal();
  else modal.querySelector(".close")?.focus({ preventScroll: true });
  modal.scrollTop = 0;
  modal.querySelector(".close").onclick = () => modal.close();
}
modal.onclick = (e) => {
  if (e.target === modal) {
    const b = modal.getBoundingClientRect();
    if (
      e.clientX < b.left ||
      e.clientX > b.right ||
      e.clientY < b.top ||
      e.clientY > b.bottom
    )
      modal.close();
  }
};
document.title =
  "Trackside · " + title + " " + agency + (night ? " Underground" : "");
$(".brand").href = cityHref(city);
$("#city").innerHTML = title + icon(ChevronDown);
$("#city").onclick = () =>
  dialog(
    head("Choose a city") +
      [
        ["nyc", "New York", "Subway, buses, commuter rail and PATH"],
        ["toronto", "Toronto", "TTC subway, light rail, streetcars and buses"],
      ]
        .map(
          ([id, n, label]) =>
            '<a class="row" href="' +
            cityHref(id) +
            '">' +
            icon(MapIcon) +
            "<span><b>" +
            n +
            "</b><small>" +
            label +
            "</small></span>" +
            icon(city === id ? Check : ChevronRight) +
            "</a>",
        )
        .join(""),
  );
$("#alerts").innerHTML = icon(Bell);
$("#search").innerHTML = icon(Search) + "<span>Find a line or stop</span>";
$("#near").innerHTML = icon(Navigation) + "Near me";
$("#plus").innerHTML = icon(Plus);
$("#minus").innerHTML = icon(Minus);
$("#home").innerHTML = icon(House);
$("#north").innerHTML =
  '<svg viewBox="0 0 32 32"><path fill="#dc463f" d="M16 2 23 18 16 15 9 18Z"/><path fill="#273332" d="M16 30 9 18 16 21 23 18Z"/></svg>';
$("#modes").innerHTML = Object.entries(networks)
  .map(
    ([key, [label, img]]) =>
      '<button data-mode="' + key + '">' + icon(img) + label + "</button>",
  )
  .join("");
if (!night) {
  $("#find").insertAdjacentHTML(
    "beforeend",
    '<a id="underground" href="?city=' +
      city +
      '&underground=1">' +
      icon(Layers) +
      "Underground</a>",
  );
}
if (to && !night) {
  $("#find").insertAdjacentHTML(
    "beforeend",
    '<a id="city3d" href="?city=toronto&view=3d" aria-label="Explore Toronto in 3D">' +
      icon(Building2) +
      "<span>City 3D</span></a>",
  );
}
const ui = createMap(
  night ? undergroundHome(to) : home,
  (v) => pick(v),
  showStop,
  () => {
    riding = false;
    renderSheet();
  },
  night,
);
const map = ui.map;
function ease(opts) {
  ui.stop();
  map.easeTo({ duration: prefs.matches ? 0 : 750, ...opts });
}
$("#plus").onclick = () => {
  ui.stop();
  map.zoomIn();
};
$("#minus").onclick = () => {
  ui.stop();
  map.zoomOut();
};
$("#tilt").onclick = () => ease({ pitch: map.getPitch() > 10 ? 0 : 60 });
$("#north").onclick = () => ease({ bearing: 0 });
$("#home").onclick = () => {
  reset();
  ease(home);
};
function displayed() {
  return net?.vehicles.filter((v) => !line || v.line === line) || [];
}
function reset() {
  ui.clear();
  stationIds = null;
  selected = line = null;
  riding = false;

  sheet.hidden = info.hidden = true;
  sub?.leave();
  if (net) {
    ui.show(net);
    ui.setVehicles(net.vehicles);
  }
}
const drawerObserver = new ResizeObserver(() => {
  const height = Math.max(sheet.offsetHeight, info.offsetHeight);
  document.body.style.setProperty("--sheet-h", height + "px");
  ui.resizeDrawer(height);
});
drawerObserver.observe(sheet);
drawerObserver.observe(info);
function selectClosest() {
  const here = night ? home.center : map.getCenter().toArray();
  const ordered = displayed()
    .map((v) => ({
      v,
      d:
        distance(position(v, at()).xy, here) +
        (v.times.at(-1).time - at() < 80 ? 1500 : 0),
    }))
    .sort((a, b) => a.d - b.d);
  if (ordered.length) pick(ordered[0].v, false);
}
async function change(key, first = false) {
  clearTimeout(replayTimer);
  const id = ++generation;
  reset();
  mode = key;
  net = null;
  updateReports();
  ui.setVehicles([]);
  refreshing = false;
  for (const b of $("#modes").children) {
    b.classList.toggle("active", b.dataset.mode === key);
    b.setAttribute("aria-pressed", b.dataset.mode === key);
  }
  status();
  if (!first) {
    const cityView =
      key === "lirr"
        ? { center: [-73.872, 40.726], zoom: 11.2 }
        : key === "mnr"
          ? { center: [-73.912, 40.856], zoom: 11.5 }
          : key === "path"
            ? { center: [-74.027, 40.732], zoom: 13.2 }
            : home;
    ease({ ...home, ...cityView });
  }
  try {
    if (!sets.has(key)) sets.set(key, await load(key));
    if (id !== generation) return;
    net = sets.get(key);
    if (first && night) takeRide(net, params.get("trip"));
    net.replay = 0;
    updateReports();
    ui.show(net);
    await refresh(true);
    if (id !== generation || !net) return;
    if (first && to && !night && info.hidden && !selected) {
      const stop = params.get("stop");
      if (stop && Object.hasOwn(net.stops, stop))
        return showStop(net.stops[stop]);
      const trip = params.get("trip");
      if (trip) {
        const vehicle = net.vehicles.find((v) => tripKey(v) === trip);
        if (vehicle) return pick(vehicle);
        toast("That streetcar trip has ended.");
      }
    }
    if (
      !selected &&
      !line &&
      info.hidden &&
      modal.open === false &&
      net.vehicles.length
    ) {
      if (night) {
        const wanted = params.get("trip");
        const match = wanted && net.vehicles.find((v) => tripKey(v) === wanted);
        if (match) pick(match);
        else if (params.get("ride") === "1") selectClosest();
        else if (wanted)
          toast("That trip is no longer available. Choose another train.");
        return;
      }
      selectClosest();
      if (
        first &&
        selected &&
        new URLSearchParams(location.search).get("reports") === "1"
      )
        $("#flag")?.click();
      if (
        first &&
        selected &&
        !prefs.matches &&
        new URLSearchParams(location.search).get("ride") === "1"
      ) {
        ui.ready.then(() => {
          if (id === generation && selected && !riding) $("#ride")?.click();
        });
      }
    } else if (!net.vehicles.length)
      toast("No active vehicles. Explore the route map and stops.");
  } catch (e) {
    console.warn(e);
    toast("Could not load this network. Select it again to retry.");
  }
}
$("#modes").onclick = (e) => {
  const key = e.target.closest("button")?.dataset.mode;
  if (key) change(key);
};
function refreshSheet(vs) {
  if (selected) {
    let fresh = vs.find((v) => v.key === selected.key);
    if (
      !fresh &&
      selected.source !== vs.find((v) => v.line === selected.line)?.source
    ) {
      const center = position(selected, at()).xy;
      const candidates = vs
        .filter((v) => v.line === selected.line && v.p.d === selected.p.d)
        .sort(
          (a, b) =>
            distance(center, position(a, at()).xy) -
            distance(center, position(b, at()).xy),
        );
      if (
        candidates[0] &&
        distance(center, position(candidates[0], at()).xy) < 350
      )
        fresh = candidates[0];
    }
    if (!fresh) {
      ui.clear();
      riding = false;
      sheet.hidden = true;
      selected = null;
      toast("This trip is no longer in the feed.");
    } else selected = fresh;
  }
  ui.setVehicles(vs, selected);
}
async function refresh(force = false) {
  if (!net || refreshing || net.replay || (document.hidden && !force)) return;
  const id = generation;
  refreshing = true;
  try {
    await update(net);
    if (id !== generation) return;
    refreshSheet(displayed());
    sub?.update();
    status();
    renderSheet();
  } catch (e) {
    console.warn(e);
    toast("Refresh failed. Retrying shortly.");
  } finally {
    if (id === generation) refreshing = false;
  }
}
function status() {
  const stamp = net?.stamp,
    live = stamp && now() - stamp < 180;
  $("#status").classList.toggle("online", !!live && now() - stamp <= 60);
  $("#fresh").textContent =
    !net || (refreshing && !net.vehicles.length)
      ? "Loading"
      : live
        ? (now() - stamp > 60 ? "Lag · " : "Live · ") + elapsed(stamp)
        : net?.vehicles.length
          ? "Schedule"
          : "No feed";
  $("#clock").textContent = clock(at());
  if (net?.replay) {
    $("#fresh").textContent = "Replay · " + clock(at()).replace(/ [AP]M/, "");
    $("#status").classList.remove("online");
  }
  $("#alerts").classList.toggle(
    "has",
    !!alertData?.rows.length || reports.length > 0,
  );
}
async function toggleReplay() {
  if (!net || refreshing) return;
  const cur = net;
  clearTimeout(replayTimer);
  const enter = !net.replay;
  reset();
  refreshing = true;
  try {
    await update(cur, enter);
    if (cur !== net) return;
    ui.setVehicles(net.vehicles);
    updateReports();
    if (net.vehicles.length) selectClosest();
    if (enter) {
      toast("Replaying one minute from " + clock(net.snapshot));
      replayTimer = setTimeout(toggleReplay, 60000);
    } else toast("Back to current service");
  } catch {
    toast("Could not load this snapshot.");
  } finally {
    if (cur === net) refreshing = false;
    status();
  }
}
$("#status").onclick = () => {
  dialog(
    head("About Trackside") +
      (net?.snapshot && now() - net.snapshot < 86400
        ? '<div class="actions"><button class="solid" id="replay">' +
          icon(RotateCcw) +
          (net.replay
            ? "Return to now"
            : "Replay snapshot from " + clock(net.snapshot)) +
          "</button></div>"
        : "") +
      text(
        "<strong>" +
          title +
          " · " +
          networks[mode][0] +
          "</strong><br>" +
          (net
            ? net.vehicles.length +
              " vehicles · " +
              (net.live || 0) +
              " using recent observations" +
              (net.stamp ? " · updated " + elapsed(net.stamp) + " ago" : "")
            : "Connecting…"),
      ) +
      (import.meta.env.PROD && !import.meta.env.VITE_RELAY
        ? text(
            "GitHub Pages stores periodic snapshots. Updates are requested every ten minutes and can be delayed. When observations are over three minutes old the map switches to schedules.",
          )
        : "") +
      (night
        ? text(
            'Underground uses route geometry and approximate track levels from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> and station records. Heights are illustrative. Drag to orbit a train or scroll to zoom. Watch changes cameras and trains automatically. Inspired by <a href="https://jakerome.me/underground">Jake’s NYC Underground</a>.',
          )
        : "") +
      text(
        "<b>GPS</b> uses reported coordinates and projects movement between updates. <b>Estimated</b> uses station predictions and track geometry. <b>Scheduled</b> uses published timetables. Bus schedules use typical travel times for each route pattern.",
      ) +
      text(
        "Vehicle positions and times are approximate. Service changes, delays and cancellations may be missing. Feeds older than one minute may no longer reflect current service.",
      ) +
      text(
        to
          ? 'Contains information licensed under the <a href="https://open.toronto.ca/open-data-licence/">Open Government Licence – Toronto</a>. <a href="https://gtfsrt.ttc.ca/">TTC feeds</a>.'
          : 'Data obtained from <a href="https://www.mta.info/developers">MTA</a> and <a href="https://www.panynj.gov/path/en/index.html">PATH</a> and cached separately. PATH positions link independent arrival predictions. Trip continuity is approximate.',
      ) +
      text(
        'Rider reports are public and unverified. Firebase uses a random account ID for your posts and votes. The map shows reports for 30 minutes after the latest confirmation. <a href="https://github.com/' +
          repo +
          '#rider-reports">How reports work</a>.',
      ) +
      text(
        'Independent project, unaffiliated with transit agencies. Inspired by <a href="https://x.com/gritty_grossman/status/2135455337356366126">Subwaze</a>. <a href="https://github.com/' +
          repo +
          '">Source on GitHub</a>.',
      ) +
      '<div class="actions"><button class="secondary" id="retry">' +
      icon(RotateCcw) +
      "Refresh data</button></div>",
  );
  if ($("#replay"))
    $("#replay").onclick = () => {
      modal.close();
      toggleReplay();
    };
  if (net?.replay) $("#retry").hidden = true;
  $("#retry").onclick = () => {
    modal.close();
    refresh(true);
    alerts();
  };
};
function pick(v, fly = true) {
  modal.close();
  info.hidden = true;
  if (night && line && line !== v.line) {
    line = null;
    ui.show(net);
    ui.setVehicles(net.vehicles);
  }
  selected = v;
  stationIds = null;
  expanded = allStops = false;
  sheet.scrollTop = 0;
  ui.setFocus(v);
  riding = false;
  if (night) {
    riding = true;
    ui.clear();
    ui.setFocus(v);
    renderSheet(true);
    sub.enter(v);
    return;
  }
  if (fly) {
    ui.clear();
    ui.follow(v, false);
  }
  renderSheet(true);
}
function remainingStops(next, r) {
  const extra = next.length - 6;
  return `<section class="next-stops" style="--route:${r.color}">
    <span class="tag">Next stops</span>
    ${next
      .slice(0, allStops ? next.length : 6)
      .map(
        (s, i) =>
          `<button data-next="${i}">${esc(s.stop.name)}<small>${eta(s.time)}</small></button>`,
      )
      .join("")}
    ${extra > 0 ? `<button id="more-stops" aria-expanded="${allStops}">${allStops ? "Show fewer stops" : extra + " more stop" + (extra === 1 ? "" : "s") + " to " + esc(next.at(-1).stop.name)}${icon(allStops ? ChevronUp : ChevronDown)}</button>` : ""}
  </section>`;
}
function renderSheet(force = false) {
  if (!selected || (!force && swipe != null)) return;
  const v = selected,
    p = position(v, at()),
    next = v.times.slice(p.idx),
    r = v.line;
  const key = tripKey(v);
  const items = net.replay
    ? []
    : reports.filter((d) => d.mode === mode && d.trip === key);
  const stopped = p.next.time < at() + 12 || Math.abs(p.next.d - p.d) < 12;
  const html = `<button id="expand" aria-expanded="${expanded}" aria-label="${expanded ? "Collapse" : "Expand"} upcoming stops"><span></span></button>
    <div class="headline">${badge(r)}<h2>To ${esc(v.dest)}</h2>
    ${net.replay ? "" : `<button class="secondary" id="flag" title="Report a condition">${icon(Flag)}Report</button>`}${close}</div>
    <div class="status">${icon(v.source === "Scheduled" ? Clock3 : Radio)}
    <span>${net.replay ? "Replay · " : ""}${esc(v.source)}${v.car ? " · #" + esc(v.car) : ""} · ${stopped ? "At stop" : "Moving"}</span>
    ${items.length ? riders.chip(items[0]) : ""}</div>
    <div class="lineup" style="--route:${r.color}">
    ${next
      .slice(0, 3)
      .map(
        (s, i) => `<div class="step">${esc(s.stop.name)}
      <small>${eta(s.time)} · ${!i && !stopped ? dist(Math.max(0, p.next.d - p.d)) : clock(s.time).replace(/ [AP]M/, "")}</small></div>`,
      )
      .join("")}</div>
    ${riders.cards(items)}
    ${!night && r.mode === base && !net.replay ? `<a class="dive-link" href="?city=${city}&underground=1&trip=${key}">${icon(Layers)} Follow underground ${icon(ChevronRight)}</a>` : ""}
    <div class="actions">
    <button class="solid" id="ride">${icon(riding ? MapIcon : Eye)}${riding ? "Stop following" : "Ride along"}</button>
    <button class="secondary" id="whole">${icon(ChevronsLeftRight)}Whole line</button>
    <button class="secondary square" id="expand-arrow" aria-expanded="${expanded}" aria-label="${expanded ? "Hide" : "Show"} next stops">${icon(expanded ? ChevronDown : ChevronUp)}</button></div>
    ${expanded ? remainingStops(next, r) : ""}`;
  if (
    !force &&
    sheet.contains(document.activeElement) &&
    document.activeElement.matches(":focus-visible")
  )
    return;
  sheet.hidden = false;
  if (!force && sheet.dataset.last === html) return;
  const scroll = sheet.scrollTop;
  sheet.dataset.last = html;
  sheet.innerHTML = html;
  sheet.scrollTop = scroll;
  const dive = sheet.querySelector(".dive-link");
  if (dive) dive.onclick = () => saveRide(net, key);
  sheet.querySelector(".close").onclick = () => {
    if (sub?.hasTrip()) return sub.toggleDetails();
    if (night) return sub.network();
    const zoomed = map.getZoom() > 16;
    reset();
    if (zoomed) ease({ zoom: 14.6, pitch: 45 });
  };
  $("#ride").onclick = () => {
    if (night) return sub.network();
    riding = !riding;
    ui.clear();
    ui.follow(selected, riding);
    renderSheet(true);
  };
  $("#whole").onclick = () => showLine(r);
  if ($("#flag"))
    $("#flag").onclick = () => {
      const current = selected;
      riders.picker(
        position(current, at()).next.stop,
        current,
        () => selected && tripKey(selected) === key && !net.replay,
      );
    };
  if ($(".condition-chip"))
    $(".condition-chip").onclick = () =>
      sheet.querySelector(".observation").scrollIntoView({ block: "nearest" });
  $("#expand").onclick = $("#expand-arrow").onclick = () => expand(!expanded);
  if ($("#more-stops"))
    $("#more-stops").onclick = () => {
      allStops = !allStops;
      renderSheet(true);
      if (!allStops) $("#more-stops").scrollIntoView({ block: "nearest" });
    };
  for (const b of sheet.querySelectorAll("[data-next]"))
    b.onclick = () => showStop(next[b.dataset.next].stop);
}
function expand(value) {
  expanded = value;
  if (!value) allStops = false;
  sheet.scrollTop = 0;
  renderSheet(true);
}
// Let taps finish on the original handle. Replacing it on pointerup can
// redirect the subsequent click to whichever control moved under the finger.
let swipe;
sheet.addEventListener(
  "touchstart",
  (e) => {
    swipe =
      e.touches.length === 1 && e.target.closest("#expand")
        ? e.touches[0].clientY
        : null;
  },
  { passive: true },
);
sheet.addEventListener(
  "touchend",
  (e) => {
    if (swipe == null) return;
    const delta = e.changedTouches[0].clientY - swipe;
    swipe = null;
    if (Math.abs(delta) <= 16) return;
    e.preventDefault();
    expand(delta < 0);
  },
  { passive: false },
);
sheet.addEventListener("touchcancel", () => {
  swipe = null;
});
function setInfo(content) {
  stationIds = null;
  selected = null;
  riding = false;
  ui.clear();
  sheet.hidden = true;
  info.hidden = false;
  sub?.leave();
  info.innerHTML = content;
  info.querySelector(".close").onclick = () => {
    reset();
    ease(night ? undergroundHome(to) : home);
  };
}
function showLine(r) {
  modal.close();
  line = r;
  const vs = displayed();
  ui.show(net, r);
  ui.setVehicles(vs);
  const center = map.getCenter().toArray();
  const choices = vs.sort(
    (a, b) =>
      distance(position(a, at()).xy, center) -
      distance(position(b, at()).xy, center),
  );
  setInfo(
    head(badge(r) + " " + esc(r.name)) +
      text(vs.length + " vehicles · Select a trip to see upcoming stops.") +
      '<div class="scroll">' +
      choices
        .map((v, i) =>
          row(
            "<span>To " +
              esc(v.dest) +
              "<small>" +
              esc(position(v, at()).next.stop.name) +
              " · " +
              v.source +
              "</small></span><small>" +
              eta(position(v, at()).next.time) +
              "</small>",
            'data-v="' + i + '"',
          ),
        )
        .join("") +
      "</div>",
  );
  ui.fit(r);
  info
    .querySelectorAll("[data-v]")
    .forEach((b) => (b.onclick = () => pick(choices[b.dataset.v])));
}
function showStop(stop) {
  modal.close();
  line = null;
  ui.show(net);
  ui.setVehicles(net.vehicles);
  const ids = new Set(
    Object.values(net.stops)
      .filter((s) => s.name === stop.name && distance(stop.xy, s.xy) < 400)
      .map((s) => s.id),
  );
  const arrivals = [];
  for (const v of net.vehicles) {
    const t = v.times.find((t) => ids.has(t.id) && t.time > at() - 15);
    if (t) arrivals.push({ v, t });
  }
  arrivals.sort((a, b) => a.t.time - b.t.time);
  const routes = [
    ...new Set([...ids].flatMap((id) => [...net.stops[id].lines])),
  ];
  setInfo(
    head(esc(stop.name)) +
      '<div class="group">' +
      routes
        .map((r, i) => '<button data-r="' + i + '">' + badge(r) + "</button>")
        .join("") +
      "</div>" +
      (to && !night && mode === "ttc" && stop.name === "Union"
        ? '<a class="dive-link" href="?city=toronto&view=3d&place=union&light=golden">' +
          icon(Building2) +
          "Explore Union Station in 3D" +
          icon(ChevronRight) +
          "</a>"
        : "") +
      '<div id="station-reports"></div><div class="actions"><button class="secondary" id="report-stop">' +
      icon(Flag) +
      "Report at this stop</button></div>" +
      tag("Upcoming arrivals") +
      '<div class="scroll">' +
      (arrivals
        .slice(0, 14)
        .map(({ v, t }, i) =>
          row(
            badge(v.line, true) +
              "<span>To " +
              esc(v.dest) +
              "<small>" +
              v.source +
              "</small></span><b>" +
              eta(t.time) +
              "</b>",
            'data-v="' + i + '"',
          ),
        )
        .join("") || text("No predictions available for this stop.")) +
      "</div>",
  );
  info
    .querySelectorAll("[data-v]")
    .forEach((b) => (b.onclick = () => pick(arrivals[b.dataset.v].v)));
  info
    .querySelectorAll("[data-r]")
    .forEach((b) => (b.onclick = () => showLine(routes[b.dataset.r])));
  stationIds = ids;
  showStationReports();
  $("#report-stop").hidden = !!net.replay;
  $("#report-stop").onclick = () =>
    riders.picker(stop, null, () => stationIds === ids && !net.replay);
  ease({ center: stop.xy, offset: ui.centerOffset(), zoom: 15.4, pitch: 43 });
}
function search(near, category) {
  if (!net) return toast("The route map is loading.");
  dialog(
    head(near ? "Stops near you" : category ? "Stations" : networks[mode][0]) +
      '<input id="query" placeholder="' +
      (category ? "Find a station" : "Line, destination or stop") +
      '" type="search" aria-label="Search lines and stops" autocomplete="off"><div id="result"></div>',
  );
  const routes = Object.values(net.routes).sort((a, b) =>
    a.label.localeCompare(b.label, "en", { numeric: true }),
  );
  const normalize = (x) =>
    x
      .toLowerCase()
      .normalize("NFD")
      .replace(/[^a-z0-9]/g, "");
  const center = near || map.getCenter().toArray();
  const sorted = Object.values(net.stops)
    .map((s) => ({ s, d: distance(center, s.xy) }))
    .sort((a, b) => a.d - b.d);
  const searchBox = $("#query");
  function results() {
    const q = normalize(searchBox.value);
    const ls =
      category || (near && !q)
        ? []
        : routes
            .filter(
              (r) =>
                normalize(r.label).includes(q) || normalize(r.name).includes(q),
            )
            .sort(
              (a, b) =>
                Number(normalize(b.label) === q) -
                Number(normalize(a.label) === q),
            );
    const seen = new Set(),
      ss = [];
    for (const { s, d } of sorted) {
      if (seen.has(s.name) || !normalize(s.name).includes(q)) continue;
      seen.add(s.name);
      ss.push({ s, d });
      if (ss.length === 35) break;
    }
    const displayGrid = !q && ls.length < 70;
    $("#result").innerHTML =
      (ls.length
        ? tag("Lines") +
          '<div class="' +
          (displayGrid ? "grid" : "list") +
          '">' +
          ls
            .slice(0, displayGrid ? 70 : q ? 10 : 8)
            .map((r, i) =>
              displayGrid
                ? '<button data-route="' +
                  i +
                  '" aria-label="' +
                  esc(r.label + " " + r.name) +
                  '" title="' +
                  esc(r.name) +
                  '">' +
                  badge(r) +
                  "</button>"
                : row(
                    badge(r) + "<span>" + esc(r.name) + "</span>",
                    'data-route="' + i + '"',
                  ),
            )
            .join("") +
          "</div>"
        : "") +
      (ss.length
        ? tag(q ? "Stops" : near ? "Nearest stops" : "Near map centre") +
          ss
            .map(({ s, d }, i) =>
              row(
                icon(MapPin) +
                  "<span>" +
                  esc(s.name) +
                  "<small>" +
                  [...s.lines].map((r) => esc(r.label)).join(" · ") +
                  "</small></span><small>" +
                  dist(d) +
                  "</small>",
                'data-stop="' + i + '"',
              ),
            )
            .join("")
        : "") +
      (!ss.length && !ls.length
        ? text("No match on this network. Try another line or mode.")
        : "");
    $("#result").scrollTop = 0;
    modal
      .querySelectorAll("[data-route]")
      .forEach((b) => (b.onclick = () => showLine(ls[b.dataset.route])));
    modal
      .querySelectorAll("[data-stop]")
      .forEach((b) => (b.onclick = () => showStop(ss[b.dataset.stop].s)));
  }
  searchBox.oninput = results;
  results();
  if (!near) searchBox.focus();
}
$("#search").onclick = () => search();
$("#near").onclick = () => {
  if (!navigator.geolocation)
    return toast("Location is unavailable. Search for a stop instead.");
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      const xy = [coords.longitude, coords.latitude];
      if (distance(xy, home.center) > 180000)
        return toast(
          "You’re outside the " + title + " region. Try a stop search.",
        );
      search(xy);
    },
    () =>
      toast(
        "Location unavailable. Allow location access or search for a stop.",
      ),
    { timeout: 9000, maximumAge: 60000 },
  );
};
const riders = riderReports({
  city,
  icon,
  esc,
  badge,
  head,
  dialog,
  tag,
  text,
  toast,
  changed: updateReports,
});

function showStationReports() {
  if (!stationIds || !$("#station-reports")) return;
  const items = net?.replay
    ? []
    : reports.filter(
        (d) => d.mode === mode && !d.trip && stationIds.has(d.stop),
      );
  $("#station-reports").innerHTML = riders.cards(items);
}
let markerState = "";
function updateReports() {
  reports = riders.active().filter((d) => {
    const network = sets.get(d.mode);
    return (
      Object.hasOwn(networks, d.mode) &&
      (!network ||
        (Object.hasOwn(network.stops, d.stop) &&
          (!d.trip || Object.hasOwn(network.routes, d.route))))
    );
  });
  const local =
    net && !net.replay
      ? reports.filter(
          (d) => d.mode === mode && Object.hasOwn(net.stops, d.stop),
        )
      : [];
  const state = mode + ":" + local.map((d) => d.id).join(",");
  if (markerState !== state) {
    markerState = state;
    const stops = new Map(),
      trips = new Set();
    for (const d of local) {
      if (d.trip) trips.add(d.trip);
      else stops.set(d.stop, { s: net.stops[d.stop], kind: labels[d.kind] });
    }
    ui.showReports([...stops.values()], showStop, trips);
  }
  showStationReports();
  renderSheet(true);
  refreshBell();
  status();
}
function reportLocation(d) {
  const network = sets.get(d.mode);
  const stop =
    network && Object.hasOwn(network.stops, d.stop) && network.stops[d.stop];
  const route =
    network &&
    Object.hasOwn(network.routes, d.route) &&
    network.routes[d.route];
  const vehicle =
    network &&
    !network.replay &&
    d.trip &&
    network.vehicles.find((v) => tripKey(v) === d.trip);
  let title = esc(networks[d.mode][0]);
  if (stop) {
    title = d.trip
      ? (route ? badge(route, true) : title) +
        " " +
        (vehicle
          ? "To " + esc(vehicle.dest)
          : "Reported near " + esc(stop.name)) +
        (d.source === "Scheduled" ? " · Scheduled" : "")
      : icon(MapPin) + esc(stop.name) + " · " + title;
  }
  return stop
    ? `<button class="where-link" data-location="${esc(d.id)}">${title}${icon(ChevronRight)}</button>`
    : `<small>${title}</small>`;
}
const loadingNetworks = new Set();
function refreshBell() {
  const feed = $("#rider-feed");
  if (!modal.open || !feed) return;
  feed.innerHTML =
    (riders.status() ? text(riders.status()) : "") +
    (reports.length
      ? riders.cards(reports, reportLocation)
      : riders.status()
        ? ""
        : text("No active rider reports in " + title + "."));
  for (const d of reports) {
    if (sets.has(d.mode) || loadingNetworks.has(d.mode)) continue;
    loadingNetworks.add(d.mode);
    load(d.mode)
      .then((data) => {
        if (!sets.has(d.mode)) sets.set(d.mode, data);
        updateReports();
      })
      .catch(() => {})
      .finally(() => loadingNetworks.delete(d.mode));
  }
  feed.querySelectorAll("[data-location]").forEach(
    (b) =>
      (b.onclick = async () => {
        const d = reports.find((i) => i.id === b.dataset.location);
        if (!d) return;
        modal.close();
        if (d.mode !== mode || net?.replay) await change(d.mode);
        if (!net || mode !== d.mode) return;
        if (!d.trip) return showStop(net.stops[d.stop]);
        const target = net.vehicles.find((v) => tripKey(v) === d.trip);
        if (target) {
          reset();
          pick(target);
        } else {
          showStop(net.stops[d.stop]);
          toast(
            "Trip no longer matched. Showing the stop closest to the original report.",
          );
        }
      }),
  );
}
async function alerts() {
  if (document.hidden) return;
  alertData = await getAlerts(to);
  status();
}
$("#alerts").onclick = () => {
  const rows = alertData?.rows || [];
  dialog(
    head("Service alerts") +
      tag("Rider reports · " + title) +
      '<div data-feedback role="status"></div><div id="rider-feed"></div>' +
      text(
        "Select a vehicle or stop to share a condition. Reports are unverified and do not alert transit staff.",
      ) +
      tag(
        agency +
          (alertData ? " · updated " + elapsed(alertData.time) + " ago" : ""),
      ) +
      (rows.length
        ? rows
            .map(
              (a) =>
                "<details><summary>" +
                esc(a.title) +
                "</summary>" +
                text(
                  esc(
                    a.body || a.routes.join(" · ") || "See agency for details.",
                  ),
                ) +
                "</details>",
            )
            .join("")
        : text(
            alertData
              ? "No current alerts in this feed."
              : "Alert feed unavailable.",
          )) +
      text(
        '<a href="' +
          (to
            ? "https://www.ttc.ca/service-alerts"
            : "https://www.mta.info/alerts") +
          '" target="_blank" rel="noopener">View official ' +
          agency +
          " alerts ↗</a>",
      ),
  );
  refreshBell();
};
document.addEventListener("keydown", (e) => {
  if (modal.open) return;
  if (e.key === "Escape") {
    if (night)
      sub.hasTrip() && document.body.classList.contains("trip-open")
        ? sub.toggleDetails()
        : sub.network();
    else if (riding) $("#ride").click();
    else reset();
  }
  if (e.key === "/") {
    e.preventDefault();
    search();
  }
});
if (night)
  sub = underground({
    city,
    ui,
    getNet: () => net,
    getSelected: () => selected,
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
    home: () => undergroundHome(to),
    prefs,
    reportCount: (key) => reports.filter((d) => d.trip === key).length,
  });
change(
  to && !night && params.get("mode") === "streetcar" ? "streetcar" : base,
  true,
);
alerts();
setInterval(() => {
  if (!document.hidden && reports.length) updateReports();
}, 15000);
setInterval(() => {
  if (reports.some((d) => !visible(d))) updateReports();
  status();
  if (!document.hidden) renderSheet();
}, 2000);
setInterval(
  refresh,
  import.meta.env.PROD && !import.meta.env.VITE_RELAY ? 60000 : 25000,
);
setInterval(alerts, 120000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
});
