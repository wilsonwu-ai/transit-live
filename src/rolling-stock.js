import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function signTexture(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"), width, height);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function paintSide(ctx, w, h, v, ttc) {
  const color = v.line.color;
  const steel = ctx.createLinearGradient(0, 0, 0, h);
  for (const [offset, c] of [
    [0, "#7a859b"],
    [0.12, "#e5e7e9"],
    [0.3, "#8b9daa"],
    [0.68, "#a2b0bc"],
    [0.76, "#f7f4ed"],
    [1, "#758598"],
  ])
    steel.addColorStop(offset, c);
  function rect(x, y, a, b, c, r = 0) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.roundRect(x, y, a, b, r);
    ctx.fill();
  }
  function window(x, y, width, height, i) {
    rect(x - 5, y - 5, width + 10, height + 10, "#465261", 12);
    rect(x, y, width, height, "#101d2d", 10);
    rect(
      x + 6,
      y + 6,
      width - 12,
      height - 12,
      i % 3 === 0 ? "#fae1ab" : "#ffefd3",
      6,
    );
    rect(x + 7, y + 9, width - 14, 6, "#fffaf3");
    rect(x + width * 0.6, y + 6, 3, height - 12, "#9d978d");
    rect(x + 7, y + height - 24, width - 14, 15, "#758487");
    if (width > 78) {
      rect(x + 19, y + 14, 35, 10, "#bf7952");
      rect(x + 22, y + 17, 28, 2, "#ffe8d8");
      rect(x + 9, y + height * 0.65, 24, height * 0.3, "#635450", 6);
      rect(x + 13, y + height * 0.5, 16, height * 0.2, "#463f40", 7);
    }
  }
  rect(0, 0, w, h, steel);
  rect(0, 0, w, 18, ttc ? "#c5223d" : "#384153");
  rect(0, 30, w, 168, "#263442");
  rect(0, 200, w, 9, color);
  for (let i = 0; i < 8; i++) rect(0, 224 + i * 11, w, 3, "#505e7070");
  for (let i = 0; i < 4; i++) {
    const x = 169 + i * 505;
    rect(x - 1, 24, 186, 299, "#253343", 5);
    for (let a = 0; a < 2; a++) {
      const u = x + a * 91;
      rect(u + 3, 27, 87, 293, steel, 3);
      window(u + 13, 56, 66, 120, a);
      rect(u + 4, 198, 85, 9, color);
      rect(u + 36, 186, 26, 3, "#ca384e");
    }
    for (const j of [-1, 1])
      window(x + (j === 1 ? 202 : -146), 50, 128, 124, i + j);
    rect(x + 86, 8, 18, 6, "#f19f42", 2);
    if (i !== 3) {
      rect(x + 350, 60, 35, 80, "#0e1e31");
      rect(x + 357, 70, 21, 21, color, 10);
      rect(x + 356, 100, 24, 9, "#c3d0db");
    }
  }
  rect(866, 1, 308, 41, "#11191b", 4);
  ctx.font = "bold 23px sans-serif";
  ctx.fillStyle = "#ffd172";
  ctx.textAlign = "center";
  ctx.fillText(v.line.label + "   " + v.dest.toUpperCase(), 1020, 29, 295);
  ctx.fillStyle = "#1e2731";
  ctx.font = "bold 25px sans-serif";
  ctx.fillText(ttc ? "TTC" : "NYC", 93, 254);
  rect(0, h - 8, w, 8, "#233242");
}
function endFace(ctx, w, h, v, rear, ttc) {
  ctx.fillStyle = "#172536";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ttc ? "#b9263a" : "#a2aebb";
  ctx.fillRect(0, h * 0.69, w, h * 0.31);
  ctx.fillStyle = "#496077";
  for (const x of [14, 181]) {
    ctx.beginPath();
    ctx.roundRect(x, 80, 126, 118, 12);
    ctx.fill();
  }
  ctx.fillStyle = v.line.color;
  ctx.beginPath();
  ctx.arc(160, 40, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = "bold 42px sans-serif";
  ctx.fillStyle = v.line.color === "#F7C817" ? "black" : "white";
  ctx.textAlign = "center";
  ctx.fillText(v.line.label, 160, 54, 53);
  ctx.fillStyle = "#1e2531";
  ctx.fillRect(131, 76, 58, 227);
  for (const x of [39, 281]) {
    ctx.fillStyle = rear ? "#ff2a38" : "#fffde0";
    ctx.shadowBlur = 22;
    ctx.shadowColor = ctx.fillStyle;
    ctx.beginPath();
    ctx.arc(x, 247, 13, 0, Math.PI * 2);
    ctx.fill();
  }
}
export function makeTrain(v, ttc) {
  const lightRail = ttc && ["5", "6"].includes(v.line.id);
  const n = lightRail ? 3 : ttc ? 6 : 9;
  const len = lightRail ? 11 : ttc ? 22.6 : 18.4;
  const width = lightRail ? 2.6 : ttc ? 3.05 : 2.94;
  const root = new T.Group();
  const body = new RoundedBoxGeometry(width, 3.15, len - 0.36, 2, 0.23);
  const metal = new T.MeshLambertMaterial({ color: 0xb6c8d5 });
  const side = new T.MeshBasicMaterial({
    map: signTexture(2048, 334, (...args) => paintSide(...args, v, ttc)),
    color: 0xe4edff,
  });
  const sideGeo = new T.PlaneGeometry(len - 0.8, 2.81);
  const cabGeo = new T.PlaneGeometry(width - 0.21, 2.8);
  const roof = signTexture(256, 1536, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, "#798993");
    g.addColorStop(0.45, "#c4d0d8");
    g.addColorStop(1, "#647c97");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 36; i++) {
      c.fillStyle = "#33465b73";
      c.fillRect(9 + i * 7, 0, 2, h);
    }
    c.fillStyle = "#293543";
    for (let y = 0; y < h; y += 174) c.fillRect(0, y, w, 2);
  });
  const roofGeo = new T.PlaneGeometry(width - 0.42, len - 0.85);
  const roofMat = new T.MeshBasicMaterial({ map: roof });
  const dark = new T.MeshLambertMaterial({ color: 0x233049 });
  const box = new T.BoxGeometry(1, 1, 1);
  const ventMat = new T.MeshBasicMaterial({
    map: signTexture(128, 272, (c, w, h) => {
      c.fillStyle = "#82919f";
      c.fillRect(0, 0, w, h);
      for (const y of [72, 197]) {
        c.fillStyle = "#293442";
        c.beginPath();
        c.arc(64, y, 49, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = "#7b8790";
        c.lineWidth = 2;
        for (let r = 4; r < 50; r += 5) {
          c.beginPath();
          c.arc(64, y, r, 0, Math.PI * 2);
          c.stroke();
        }
        c.fillStyle = "#697984";
        c.fillRect(13, y - 2, 102, 4);
        c.fillRect(62, y - 50, 4, 100);
      }
    }),
  });
  const ventGeo = new T.PlaneGeometry(1.22, 2.65);
  const lampTexture = signTexture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.19, "#ffffff9a");
    g.addColorStop(1, "#ffffff00");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const cars = [];
  for (let index = 0; index < n; index++) {
    const car = new T.Group();
    cars.push(car);
    root.add(car);
    function part(geo, m, x, y, z, rx = 0, ry = 0) {
      const o = new T.Mesh(geo, m);
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, 0);
      car.add(o);
      return o;
    }
    part(body, metal, 0, 2.34, 0);
    part(box, dark, 0, 0.59, 0).scale.set(width - 0.38, 0.76, len - 0.65);
    part(box, dark, 0, 1.88, 0).scale.set(width - 0.6, 2.86, len + 0.01);
    part(roofGeo, roofMat, 0, 3.92, 0, -Math.PI / 2);
    for (const j of [-1, 1]) {
      part(
        sideGeo,
        side,
        j * (width / 2 + 0.005),
        2.26,
        0,
        0,
        (j * Math.PI) / 2,
      );
      part(box, dark, 0, 0.43, j * len * 0.325).scale.set(
        width - 0.29,
        0.74,
        2.52,
      );
      part(box, metal, 0, 3.98, j * len * 0.284).scale.set(1.26, 0.17, 2.7);
      part(ventGeo, ventMat, 0, 4.074, j * len * 0.284, -Math.PI / 2);
    }
    if (index === 0 || index === n - 1) {
      const rear = index > 0;
      const sign = new T.MeshBasicMaterial({
        map: signTexture(320, 310, (...args) => endFace(...args, v, rear, ttc)),
      });
      const z = (rear ? 1 : -1) * (len / 2 - 0.17);
      part(cabGeo, sign, 0, 2.27, z, 0, rear ? 0 : Math.PI);
      const glow = new T.SpriteMaterial({
        map: lampTexture,
        color: rear ? 0xff2020 : 0xffe5a7,
        blending: T.AdditiveBlending,
        depthWrite: false,
      });
      for (const x of [-1, 1]) {
        const s = new T.Sprite(glow);
        s.scale.setScalar(1.65);
        s.position.set(
          x * (width - 0.21) * 0.378,
          1.45,
          z + (rear ? 0.12 : -0.12),
        );
        car.add(s);
      }
    }
  }
  return { root, cars, len };
}
