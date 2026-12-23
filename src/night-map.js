// The night map uses the same sources, stop indices and selection targets as
// the street map, with a different scale for city-wide train markers.
export function nightStyle(base) {
  const style = structuredClone(base);
  const colors = {
    land: "#111e33",
    parks: "#112c34",
    woods: "#112730",
    lakes: "#030c1c",
    river: "#030d1d",
    roads: "#23334b",
    avenues: "#384458",
    blocks: "#20334d",
    city: "#304b6b",
    borough: "#8195ac",
    streets: "#92a9bf",
    names: "#e4f2ff",
  };
  for (const layer of style.layers) {
    const { id, type, paint } = layer;
    if (colors[id])
      paint[(type === "symbol" ? "text" : type) + "-color"] = colors[id];
    if (type === "symbol") {
      paint["text-halo-color"] = "#0b1628";
      paint["text-halo-width"] = 1.25;
    }
    if (id === "city") paint["fill-extrusion-opacity"] = 0.42;
    if (id === "blocks") paint["fill-outline-color"] = "#47617a";
    if (id === "underlay") {
      paint["line-color"] = ["get", "color"];
      paint["line-width"] = [
        "interpolate",
        ["linear"],
        ["zoom"],
        9,
        6,
        12,
        11,
        17,
        27,
      ];
      paint["line-blur"] = [
        "interpolate",
        ["linear"],
        ["zoom"],
        9,
        6,
        12,
        12,
        17,
        25,
      ];
      paint["line-opacity"] = 0.68;
    }
    if (id === "colour")
      paint["line-width"] = [
        "interpolate",
        ["linear"],
        ["zoom"],
        8,
        0.9,
        11,
        1.7,
        14,
        3,
        17,
        6,
        20,
        34,
      ];
    if (id === "dots") {
      paint["circle-color"] = "#0d1d32";
      paint["circle-stroke-color"] = "#c4d9f4";
      paint["circle-radius"] = [
        "interpolate",
        ["linear"],
        ["zoom"],
        11,
        1.25,
        15,
        4,
      ];
      paint["circle-stroke-width"] = 1.1;
    }
    if (id === "bed" || id.startsWith("track"))
      layer.layout.visibility = "none";
  }
  return style;
}
const lights = new Map();
function glow(color) {
  if (lights.has(color)) return lights.get(color);
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  g.addColorStop(0, "white");
  g.addColorStop(0.14, "#fff9e5");
  g.addColorStop(0.23, color + "f0");
  g.addColorStop(0.46, color + "6c");
  g.addColorStop(1, color + "00");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  lights.set(color, c);
  return c;
}
export function nightLights(ctx, vis, spots, z) {
  const size = Math.max(6, Math.min(22, (z - 7) * 3.3));
  ctx.globalCompositeOperation = "lighter";
  for (const { v, x, y, pos } of vis) {
    ctx.drawImage(glow(v.line.color), x - size, y - size, 2 * size, 2 * size);
    spots.push({ x, y, v, width: 5, r: 5 });
  }
  ctx.globalCompositeOperation = "source-over";
  for (const { x, y, marked } of vis)
    if (marked) {
      ctx.beginPath();
      ctx.arc(x + 5, y - 6, 7, 0, Math.PI * 2);
      ctx.fillStyle = "#ffc551";
      ctx.fill();
      ctx.fillStyle = "#102030";
      ctx.textAlign = "center";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText("!", x + 5, y - 2);
    }
}
