export const safety = {
  threat: "Yelling or threatening",
  exposure: "Indecent exposure",
  fight: "People are brawling",
  harassment: "Catcalling or harassment",
  theft: "Theft or pickpocket",
  medical: "Medical emergency",
};
export const conditions = {
  cold: "Freezing",
  smell: "Smells bad",
  packed: "Packed",
  hot: "Too hot",
  mess: "Cleaning needed",
  blocked: "Blocked access",
  delay: "Service delay",
  lift: "Elevator out",
  lighting: "Poor lighting",
};
export const labels = { ...safety, ...conditions };
export const sections = {
  back: "Back",
  middle: "Middle",
  front: "Front",
  platform: "Platform",
  entrance: "Entrance",
  concourse: "Concourse",
  stairs: "Stairs",
  elevator: "Elevator",
  shelter: "Shelter",
};
export const isStreet = (mode) => ["streetcar", "bus", "ttcbus"].includes(mode);
export function vehicleName(mode) {
  return mode === "streetcar" ? "streetcar" : isStreet(mode) ? "bus" : "train";
}
export function places(mode, trip) {
  return trip
    ? ["back", "middle", "front"]
    : isStreet(mode)
      ? ["shelter", "platform"]
      : ["platform", "entrance", "concourse", "stairs", "elevator"];
}
export function options(mode, trip) {
  if (trip)
    return ["cold", "smell", "packed", "hot", "mess", "blocked", "delay"];
  return [
    "packed",
    "blocked",
    "mess",
    "smell",
    "delay",
    "lighting",
    ...(!isStreet(mode) ? ["lift"] : []),
  ];
}
// Stable, compact lookup key across refreshes. Include source type so a
// timetable estimate can never be mistaken for an observed trip.
export function tripKey(v) {
  const value = [
    v.line.id,
    v.source === "Scheduled" ? "schedule" : "feed",
    v.key,
  ].join("/");
  let a = 2166136261,
    b = 5381;
  for (let i = 0; i < value.length; i++) {
    a = Math.imul(a ^ value.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ value.charCodeAt(i);
  }
  return [a, b].map((n) => (n >>> 0).toString(16).padStart(8, "0")).join("");
}
export const lifetime = 30 * 60000;
export const expires = (report) => report.confirmed + lifetime;
export function visible(report, time = Date.now()) {
  return (
    time < expires(report) && !(report.gone >= 2 && report.gone > report.yes)
  );
}
export function describe(report) {
  const place = sections[report.section];
  return (
    labels[report.kind] +
    (place
      ? " · " +
        place.toLowerCase() +
        (report.trip && !isStreet(report.mode) ? " cars" : "")
      : "")
  );
}
