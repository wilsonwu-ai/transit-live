import { along, clip } from "./engine.js";

// OpenStreetMap's layer describes relative order, not metres. These values
// provide room for trains to pass each other in an illustrative section.
export function surface(grid) {
  const cells = new Map();
  for (const [k, keys] of Object.entries(grid.levels))
    for (const key of keys) cells.set(key, Number(k));
  return (xy) => {
    const x = (xy[0] - grid.lon) * grid.sx,
      y = (xy[1] - grid.lat) * grid.sy;
    const a = Math.floor(x),
      b = Math.floor(y);
    let level = cells.get(a * 4096 + b);
    if (level !== undefined) return level;
    let nearest = 1.9;
    for (let i = a - 1; i <= a + 1; i++)
      for (let j = b - 1; j <= b + 1; j++) {
        const d = (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2;
        const l = cells.get(i * 4096 + j);
        if (l !== undefined && d < nearest) {
          level = l;
          nearest = d;
        }
      }
    return level;
  };
}
export function height(level) {
  return level <= -1 ? -14 + (level + 1) * 6 : level === -0.5 ? -5 : level * 8;
}
export function structure(y) {
  return y < -8
    ? "Tunnel"
    : y < -2
      ? "Open cut"
      : y < 4
        ? "Surface"
        : "Elevated";
}
export function profile(pattern, track, sample, stations = {}) {
  const step = 24;
  let k = 0;
  const values = [];
  for (let d = 0; d < track.length + step; d += step) {
    while (
      k + 1 < track.offsets.length &&
      Math.abs(track.offsets[k + 1] - d) < Math.abs(track.offsets[k] - d)
    )
      k++;
    const known = stations[pattern.s[k]?.replace(/[NS]$/, "")];
    const level = sample(along(track, d));
    const fallback =
      known ?? (pattern.r === "6" && pattern.net.mode === "ttc" ? 0 : -1);
    values.push(height(level ?? fallback));
  }
  const smooth = values.map((_, i) => {
    let sum = 0;
    for (let n = -6; n <= 6; n++)
      sum += values[clip(i + n, 0, values.length - 1)] * (7 - Math.abs(n));
    return sum / 49;
  });
  return (d) => {
    const s = clip(d / step, 0, smooth.length - 1),
      i = Math.floor(s);
    return smooth[i] + ((smooth[i + 1] ?? smooth[i]) - smooth[i]) * (s - i);
  };
}
