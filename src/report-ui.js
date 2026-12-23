import {
  ShieldAlert,
  ThermometerSnowflake,
  Wind,
  UsersRound,
  ThermometerSun,
  BrushCleaning,
  Construction,
  Clock3,
  ArrowUpDown,
  Lightbulb,
  ArrowRight,
  ChevronRight,
  Check,
  Phone,
  ChevronLeft,
  MapPin,
} from "lucide";
import {
  safety,
  labels,
  places,
  options,
  sections,
  vehicleName,
  isStreet,
  tripKey,
  visible,
  describe,
  expires,
} from "./reports";

const glyphs = {
  cold: ThermometerSnowflake,
  smell: Wind,
  packed: UsersRound,
  hot: ThermometerSun,
  mess: BrushCleaning,
  blocked: Construction,
  delay: Clock3,
  lift: ArrowUpDown,
  lighting: Lightbulb,
};
export function riderReports({
  city,
  icon,
  esc,
  badge,
  head,
  dialog,
  tag,
  text,
  toast,
  changed,
}) {
  const modal = document.querySelector("#modal");
  let store,
    user,
    synced = false,
    unavailable = false,
    list = [],
    busy = false;
  const symbol = (kind) =>
    `<span class="symbol">${icon(glyphs[kind] || ShieldAlert)}</span>`;
  const urgent = `<div class="urgent">Anyone in danger or hurt? <a href="tel:911">${icon(Phone)}Call 911</a></div>`;

  import("./report-store")
    .then(({ connect }) => {
      store = connect(city, (reports, uid, online) => {
        list = reports.filter(
          (d) =>
            Object.hasOwn(labels, d.kind) &&
            (!d.section || places(d.mode, d.trip).includes(d.section)),
        );
        user = uid;
        synced = online;
        changed();
      });
    })
    .catch(() => {
      unavailable = true;
      changed();
    });

  function advice(item, fromBell) {
    const ttc = city === "toronto",
      path = item.mode === "path";
    const link = ttc
      ? "https://www.ttc.ca/riding-the-ttc/Students"
      : path
        ? "https://www.panynj.gov/path/en/rider-info/safety.html"
        : "https://www.mta.info/document/76901";
    const agency = ttc ? "TTC" : path ? "PATH" : "MTA";
    dialog(
      head("What to do") +
        `<div class="chosen warning">${symbol(item.kind)}${esc(describe(item))}</div>` +
        urgent +
        text(
          "Move to a safer spot if you can. Avoid confronting anyone. Tell transit staff the line, direction, nearest stop and car number if you know it.",
        ) +
        text(
          ttc
            ? "For non-emergencies, you can also use the SafeTTC app to contact TTC staff."
            : path
              ? "At a PATH station, use a passenger assistance phone to reach staff."
              : "Notify a crew member or station employee. Use the onboard intercom if available and follow staff instructions.",
        ) +
        text(
          `Trackside shares rider observations only. It does not contact staff or emergency services. <a href="${link}" target="_blank" rel="noopener">${agency} safety guidance ↗</a>`,
        ) +
        (fromBell
          ? `<div class="actions"><button id="back-reports" class="secondary">${icon(ChevronLeft)} Rider reports</button></div>`
          : ""),
    );
    const back = modal.querySelector("#back-reports");
    if (back) back.onclick = () => document.querySelector("#alerts").click();
  }
  function message(s) {
    const feedback = modal.open && modal.querySelector("[data-feedback]");
    if (feedback) feedback.textContent = s;
    else toast(s);
  }
  async function act(id, action) {
    if (!store || busy) return;
    busy = true;
    try {
      if (action === "remove") {
        await store.remove(id);
        message("Report removed.");
      } else {
        await store.vote(id, action);
        message(
          action === "yes"
            ? "Confirmed. The report stays up for 30 more minutes."
            : "Thanks. You marked this as gone.",
        );
      }
    } catch {
      message(
        "Couldn’t save that change. Check your connection or see if the report has expired.",
      );
    } finally {
      busy = false;
    }
  }
  document.addEventListener("click", (e) => {
    const button = e.target.closest("[data-report-action]");
    if (!button) return;
    const item = list.find(
      (d) => d.id === button.closest("[data-report-id]").dataset.reportId,
    );
    if (!item || !visible(item)) return;
    const action = button.dataset.reportAction;
    if (action === "help") return advice(item, modal.open);
    act(item.id, action);
  });
  function cards(items, location) {
    return items
      .map((d) => {
        const mine = user === d.author;
        const age = Math.max(0, Math.floor((Date.now() - d.created) / 60000));
        const minutes = Math.max(
          1,
          Math.ceil((expires(d) - Date.now()) / 60000),
        );
        const vote = d.votes[user];
        const action = (key, label) =>
          `<button data-report-action="${key}" ${vote ? "disabled" : ""} aria-pressed="${vote === key}">${vote === key ? icon(Check) : ""}${label}</button>`;
        const count = d.yes ? `${d.yes + 1} riders` : "Unconfirmed";
        const safetyReport = Object.hasOwn(safety, d.kind);
        return `<article class="observation ${safetyReport ? "warning" : ""}" data-report-id="${esc(d.id)}">
        ${location ? location(d) : ""}
        <div class="ob-title">${symbol(d.kind)}<b>${esc(describe(d))}</b>
        ${safetyReport ? `<button data-report-action="help">What to do ${icon(ChevronRight)}</button>` : ""}</div>
        <div class="ob-details">
          <small>${mine ? "Yours" : age ? age + " min ago" : "Just now"} · ${count}${d.gone ? ` · ${d.gone} gone` : ""}<br>Clears in ${minutes} min</small>
          <div>${mine ? action("remove", "Remove") : action("yes", "Still there") + action("gone", "Gone")}</div>
        </div>
      </article>`;
      })
      .join("");
  }
  function picker(stop, v, isCurrent) {
    const mode = stop.mode;
    const trip = v ? tripKey(v) : "";
    const vehicle = vehicleName(mode);
    const place = v ? vehicle : isStreet(mode) ? "stop" : "station";
    const title = head(
      (v ? badge(v.line, true) + " " : "") +
        "Report · " +
        (v ? "to " + esc(v.dest) : esc(stop.name)),
    );
    const caution =
      v?.source === "Scheduled"
        ? text(
            "Scheduled trip · vehicle unverified. Check the line and direction before sharing.",
          )
        : "";
    const tiles = (keys) =>
      `<div class="tile-list">${keys.map((k) => `<button data-kind="${k}" class="${safety[k] ? "warning" : ""}">${symbol(k)}${labels[k]}</button>`).join("")}</div>`;
    function categories() {
      dialog(`<div class="report-form">${title}<h3>What’s happening?</h3>
        ${tag("Safety")}${tiles(Object.keys(safety))}
        ${tag(v ? "On the " + vehicle : "At the " + place)}${tiles(options(mode, trip))}
        ${urgent}</div>`);
      modal
        .querySelectorAll("[data-kind]")
        .forEach(
          (button) => (button.onclick = () => where(button.dataset.kind)),
        );
    }
    function where(kind) {
      const buttons = places(mode, trip)
        .map((section) => {
          const cars = section === "middle" ? 4 : 3;
          return `<button data-section="${section}">${v ? `<span class="cars" aria-hidden="true">${"<i></i>".repeat(isStreet(mode) ? 1 : cars)}</span>` : icon(MapPin)}${sections[section]}</button>`;
        })
        .join("");
      const question = v
        ? "Where on the " + vehicle + "?"
        : "Where at this " + place + "?";
      dialog(`<div class="report-form">${title}
        <button id="change-kind" class="chosen ${safety[kind] ? "warning" : ""}">${symbol(kind)}${labels[kind]} <span>Change</span></button>
        <h3>${question}</h3>${caution}
        <p class="share-note">Tap a location to share publicly for 30 minutes. A random ID links your posts and votes. No GPS is shared. This does not alert staff.</p>
        <div class="${v ? "car-list" : "tile-list"}" ${v ? `style="--route:${v.line.color}"` : ""}>${buttons}</div>
        ${v ? `<div class="direction">${badge(v.line, true)} Heading to ${esc(v.dest)} ${icon(ArrowRight)}</div>` : ""}
        <button class="skip" data-section="">Not sure · send without more detail</button>
        <div data-feedback role="status"></div>${urgent}</div>`);
      modal.querySelector("#change-kind").onclick = categories;
      modal.querySelectorAll("[data-section]").forEach(
        (b) =>
          (b.onclick = async () => {
            if (busy) return;
            if (!isCurrent())
              return message(
                "The trip changed. Close this panel and select it again.",
              );
            if (!store || !synced || !navigator.onLine)
              return message(
                "Waiting for a connection to rider reports. Try again shortly.",
              );
            busy = true;
            const form = modal.querySelector(".report-form");
            const controls = form.querySelectorAll("button:not(.close)");
            controls.forEach((c) => (c.disabled = true));
            message("Sharing with riders…");
            try {
              const id = await store.post({
                mode,
                stop: stop.id,
                trip,
                route: v ? String(v.line.id) : "",
                source: v?.source || "stop",
                section: b.dataset.section,
                kind,
              });
              if (modal.open && form.isConnected) modal.close();
              toast("Reported. Riders can see it for 30 min.", () =>
                act(id, "remove"),
              );
            } catch (err) {
              controls.forEach((c) => (c.disabled = false));
              message(
                err.code === "permission-denied"
                  ? "Couldn’t share. Wait 12 seconds between reports and check your device clock."
                  : "Report not sent. Check your connection and try again.",
              );
            } finally {
              busy = false;
            }
          }),
      );
    }
    categories();
  }
  return {
    picker,
    cards,
    active: () => list.filter((d) => visible(d)),
    status: () =>
      synced
        ? ""
        : unavailable || !navigator.onLine
          ? "Rider reports unavailable."
          : "Connecting to rider reports…",
    chip: (d) =>
      `<button class="condition-chip ${safety[d.kind] ? "warning" : ""}">${symbol(d.kind)}${labels[d.kind]}</button>`,
  };
}
