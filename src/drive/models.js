import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { signTexture } from "../rolling-stock";
import { fleet } from "./motion";

const trim = 0x12161d,
  aluminium = 0xb4b9bf,
  black = 0x090b0e;
const paints = {
  coupe: 0xffbb0a,
  taxi: 0xff5016,
  pickup: 0xa9b7c2,
  patrol: 0x1b202b,
  bus: 0xd31e2a,
  bike: 0xff5a28,
};
const pi = Math.PI;
function mesh(group, g, c, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(
    g,
    c.isMaterial
      ? c
      : new T.MeshPhongMaterial({
          color: c,
          specular: 0x222329,
          shininess: 48,
        }),
  );
  m.position.set(x, y, z);
  group.add(m);
  return m;
}
function box(p, c, x, y, z, w, h, d, r = 0) {
  return mesh(
    p,
    r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
    c,
    x,
    y,
    z,
  );
}
function oval(p, c, x, y, z, w, h, d) {
  const m = mesh(p, new T.SphereGeometry(1, 20, 14), c, x, y, z);
  m.scale.set(w, h, d);
  return m;
}
function orient(m, from, to) {
  const a = new T.Vector3(...from),
    b = new T.Vector3(...to);
  m.position.copy(a).lerp(b, 0.5);
  m.scale.y = a.distanceTo(b);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize());
  return m;
}
function rod(parent, c, a, b, r, r2 = r) {
  return orient(mesh(parent, new T.CylinderGeometry(r2, r, 1, 10), c), a, b);
}
function torus(parent, c, x, y, z, r, t) {
  return mesh(parent, new T.TorusGeometry(r, t, 9, 48), c, x, y, z);
}
function text(parent, label, x, y, z, w, h, fg, bg, angle = 0) {
  const map = signTexture(512, Math.round((512 * h) / w), (ctx, W, H) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.font = "bold " + H * 0.78 + "px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = fg;
    ctx.fillText(label, W / 2, H * 0.55, W * 0.92);
  });
  const m = mesh(
    parent,
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map }),
    x,
    y,
    z,
  );
  m.rotation.y = angle;
  return m;
}
// Combine the stationary parts of each assembly into a single draw call.
function batch(parent) {
  const shapes = [];
  for (const m of [...parent.children]) {
    if (
      !m.isMesh ||
      m.material.type !== "MeshPhongMaterial" ||
      m.material.map ||
      m.material.userData.paint
    )
      continue;
    m.updateMatrix();
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    g.applyMatrix4(m.matrix);
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) m.material.color.toArray(a, i);
    g.setAttribute("color", new T.BufferAttribute(a, 3));
    shapes.push(g);
    parent.remove(m);
  }
  if (shapes.length)
    mesh(
      parent,
      mergeGeometries(shapes),
      new T.MeshPhongMaterial({
        vertexColors: true,
        shininess: 37,
        specular: 0x282828,
      }),
    );
}

function finish(c, uniforms, glazed = false) {
  const m = new T.MeshPhongMaterial({
    color: c,
    shininess: 80,
    specular: glazed ? 0x777777 : 0x555555,
  });
  m.userData.paint = true;
  m.defines = { REFLECTION: glazed ? "0.45" : "0.18" };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader =
      "uniform vec3 horizon, zenith; uniform float night;\n" +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
    vec3 ray=transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix);
    float city=fract(sin(floor(atan(ray.z,ray.x)*9.)*17.112)*451.2);
    float sky=smoothstep(.0,.038,ray.y-city*.41);
    float f=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
    vec3 reflection=mix(vec3(.018,.025,.04)+.055*city,mix(horizon,zenith,abs(ray.y)),sky);
    outgoingLight+=reflection*(f*.52+REFLECTION)*(.42+.58*sky);
    outgoingLight+=diffuseColor.rgb*(.14+night*.26);
    #include <opaque_fragment>`,
      );
  };
  return m;
}

// Cross-sections along the wheelbase describe the nose, sill and rear deck.
function shell(p, mat, sections) {
  const points = [],
    indices = [];
  for (const [z, w, b, t, s] of sections) {
    const row = [
      [0, b],
      [-w * 0.87, b],
      [-w, b + 0.1],
      [-w, t - 0.09],
      [-s, t],
      [0, t + 0.025],
      [s, t],
      [w, t - 0.09],
      [w, b + 0.1],
      [w * 0.87, b],
    ];
    for (const [x, y] of row) points.push(x, y, z);
  }
  const count = sections.length;
  for (let i = 0; i < count - 1; i++)
    for (let j = 0; j < 10; j++) {
      const a = i * 10 + j,
        b = i * 10 + ((j + 1) % 10);
      indices.push(a, a + 10, b, b, a + 10, b + 10);
    }
  const last = (count - 1) * 10;
  for (let i = 1; i < 9; i++)
    indices.push(0, i, i + 1, last, last + i + 1, last + i);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  mat.side = T.DoubleSide;
  return mesh(p, g, mat);
}

function wheel(p, x, z, r, side, bike) {
  const pivot = new T.Group(),
    spin = new T.Group();
  p.add(pivot);
  pivot.add(spin);
  pivot.position.set(x, r, z);
  const thick = bike ? 0.03 : r * 0.28;
  torus(spin, trim, 0, 0, 0, r - thick, thick).rotation.y = pi / 2;
  if (!bike) {
    mesh(
      spin,
      new T.CylinderGeometry(r * 0.81, r * 0.81, 0.263, 32),
      black,
    ).rotation.z = pi / 2;
    torus(spin, aluminium, 0.136 * side, 0, 0, r * 0.689, 0.012).rotation.y =
      pi / 2;
    mesh(
      spin,
      new T.CylinderGeometry(r * 0.56, r * 0.56, 0.235, 28),
      0x50555a,
    ).rotation.z = pi / 2;
  } else torus(spin, aluminium, 0, 0, 0, r - 0.045, 0.009).rotation.y = pi / 2;
  for (let i = 0; i < (bike ? 16 : 9); i++) {
    const a = (i * 2 * pi) / (bike ? 16 : 9);
    const l = bike ? r - 0.04 : r * 0.68,
      offset = bike ? 0 : 0.14 * side;
    rod(
      spin,
      bike ? 0x737779 : 0xdee1e3,
      [offset, 0, 0],
      [offset, l * Math.cos(a), l * Math.sin(a)],
      bike ? 0.003 : 0.016,
      bike ? 0.002 : 0.01,
    );
  }
  mesh(
    spin,
    new T.CylinderGeometry(
      bike ? 0.033 : r * 0.165,
      bike ? 0.033 : r * 0.165,
      bike ? 0.108 : 0.3,
      18,
    ),
    0x585b60,
  ).rotation.z = pi / 2;
  batch(spin);
  return { pivot, spin, r };
}

function motor(body, kind, uniforms, wheels, brake) {
  const spec = fleet[kind],
    w = spec.width / 2,
    l = spec.length / 2;
  const bus = kind === "bus",
    sports = kind === "coupe",
    suv = kind === "patrol",
    truck = kind === "pickup";
  const paint = finish(paints[kind], uniforms),
    glass = finish(0x0b1c27, uniforms, true);
  const lamps = new T.MeshBasicMaterial({ color: 0xfff6cc });
  const top = bus ? 3.18 : sports ? 1.23 : truck ? 1.83 : suv ? 1.79 : 1.54;
  const belt = bus ? 1.2 : sports ? 0.79 : truck ? 1.18 : suv ? 1.08 : 0.94;
  const radius = bus ? 0.497 : truck ? 0.42 : suv ? 0.386 : 0.345;
  const back = bus
    ? l - 0.11
    : truck
      ? 0.81
      : suv
        ? l - 0.18
        : sports
          ? 1.79
          : 1.65;
  const roof = bus ? back - 0.05 : truck ? 0.61 : suv ? 1.85 : 0.94;
  if (bus) {
    box(body, paint, 0, 1.675, 0, 2 * w, 3.01, 2 * l, 0.13);
    box(body, 0xe7e5df, 0, 1.84, 0, 2 * w + 0.02, 1.9, 2 * l + 0.015, 0.11);
    box(body, glass, 0, 2.107, 0, 2 * w + 0.04, 1.18, 2 * l + 0.03, 0.087);
    box(body, trim, 0, 2.25, l + 0.04, 2.39, 1.46, 0.08, 0.04);
    box(body, 0xb6bfbc, 0, 3.27, 0.6, 1.83, 0.26, 7, 0.09);
    for (let i = 0; i < 8; i++)
      box(body, 0x32353a, 0, 0.63 + i * 0.078, l + 0.01, 1.72, 0.046, 0.025);
    for (let i = 0; i <= 10; i++)
      for (const j of [-1, 1])
        box(
          body,
          trim,
          j * (w + 0.02),
          2.1,
          i * 1.12 - 5.6,
          0.066,
          1.27,
          0.072,
        );
    text(
      body,
      "504   KING",
      0,
      2.54,
      l + 0.095,
      1.75,
      0.344,
      "#ffa928",
      "#10121a",
    );
    text(
      body,
      "TRACKSIDE    2405",
      0,
      1.34,
      l + 0.05,
      1.54,
      0.19,
      "#20222b",
      "#e9e9e5",
    );
  } else {
    shell(body, paint, [
      [-l, w * 0.85, 0.19, belt * 0.78, w * 0.71],
      [-l + 0.37, w * 0.99, 0.146, belt * 0.92, w * 0.85],
      [-spec.base / 2, w, 0.14, belt, w * 0.87],
      [-0.55, w * 0.983, 0.136, belt, w * 0.85],
      [0.56, w * 0.964, 0.14, belt, w * 0.86],
      [spec.base / 2, w * 1.016, 0.14, belt + 0.043, w * 0.88],
      [l - 0.18, w, 0.2, belt + 0.04, w * 0.87],
      [l, w * 0.92, 0.268, belt, w * 0.86],
    ]);
    shell(body, glass, [
      [-1.23, w * 0.82, belt - 0.043, belt + 0.061, w * 0.79],
      [-0.38, w * 0.78, belt - 0.03, top - 0.095, w * 0.69],
      [0.087, w * 0.792, belt - 0.04, top - 0.024, w * 0.71],
      [roof, w * 0.797, belt - 0.04, top - 0.061, w * 0.69],
      [
        back,
        w * 0.81,
        belt - 0.023,
        suv || truck ? top - 0.21 : belt + 0.11,
        w * 0.74,
      ],
    ]);
    box(
      body,
      paint,
      0,
      top - 0.017,
      (roof - 0.28) / 2,
      w * 1.44,
      0.075,
      roof + 0.41,
      0.045,
    );
    if (truck) {
      box(body, trim, 0, belt + 0.046, 1.77, 1.63, 0.035, 1.72);
      for (let i = -6; i <= 6; i++)
        box(body, 0x343740, 0.12 * i, belt + 0.076, 1.79, 0.035, 0.03, 1.58);
    }
    if (sports) {
      box(body, trim, 0, belt + 0.112, l - 0.1, 1.874, 0.047, 0.21, 0.024);
      for (const k of [-1, 1])
        box(body, trim, k * 0.57, belt + 0.058, l - 0.14, 0.047, 0.168, 0.082);
      for (let i = 0; i < 5; i++)
        box(body, trim, 0, belt + 0.046, 1.78 + i * 0.053, 1.28, 0.033, 0.027);
    }
    for (const k of [-1, 1]) {
      rod(
        body,
        paints[kind],
        [k * w * 0.824, belt, -1.21],
        [k * w * 0.683, top - 0.028, -0.32],
        0.048,
      );
      rod(
        body,
        paints[kind],
        [k * w * 0.808, belt, back],
        [k * w * 0.679, top - 0.036, roof],
        sports ? 0.095 : 0.074,
      );
      rod(
        body,
        trim,
        [k * w * 0.799, belt, 0.342],
        [k * w * 0.716, top - 0.023, 0.375],
        0.054,
      );
      box(
        body,
        trim,
        k * w * 0.993,
        0.201,
        0,
        0.058,
        0.118,
        spec.base - 0.45,
        0.022,
      );
      box(
        body,
        paint,
        k * (w + 0.045),
        belt + 0.081,
        -0.592,
        0.24,
        0.118,
        0.23,
        0.055,
      );
      box(
        body,
        0x9babbd,
        k * (w + 0.05),
        belt + 0.084,
        -0.475,
        0.182,
        0.087,
        0.024,
        0.011,
      );
      box(
        body,
        trim,
        k * w * 0.972,
        belt - 0.136,
        0.268,
        0.039,
        0.038,
        0.214,
        0.017,
      );
      if (kind === "taxi" || suv) {
        box(
          body,
          suv ? 0xe0e4e5 : 0x13784b,
          k * w * 0.982,
          belt * 0.64,
          0,
          0.021,
          suv ? 0.562 : 0.15,
          1.913,
        );
        text(
          body,
          suv ? "POLICE" : "TAXI",
          k * w * 1.003,
          belt * 0.64,
          0,
          suv ? 1.32 : 0.38,
          suv ? 0.29 : 0.105,
          suv ? "#142032" : "#fff",
          suv ? "#e0e4e5" : "#13784b",
          (k * pi) / 2,
        );
      }
    }
    if (kind === "taxi") {
      box(body, 0x1b8655, 0, top + 0.133, 0.22, 0.73, 0.21, 0.21, 0.043);
      text(body, "TAXI", 0, top + 0.133, 0.331, 0.61, 0.149, "#fff", "#147744");
    }
    if (suv) {
      box(body, trim, 0, top + 0.071, 0.141, 1.36, 0.072, 0.25, 0.023);
      for (const k of [-1, 1])
        box(
          body,
          new T.MeshBasicMaterial({ color: k < 0 ? 0xf33a2a : 0x257cff }),
          k * 0.328,
          top + 0.139,
          0.14,
          0.64,
          0.088,
          0.215,
          0.027,
        );
      text(body, "POLICE", 0, 0.835, l + 0.058, 1.04, 0.152, "#fff", "#121622");
    }
    box(body, trim, 0, belt - 0.186, l - 0.024, w * 1.761, 0.212, 0.093, 0.043);
    box(body, black, 0, 0.274, l - 0.05, w * 1.735, 0.177, 0.119, 0.052);
    box(body, trim, 0, 0.344, -l + 0.021, 1.45, 0.218, 0.099, 0.034);
    for (const k of [-1, 1]) {
      box(
        body,
        lamps,
        k * w * 0.65,
        belt * 0.624,
        -l - 0.005,
        w * 0.367,
        0.08,
        0.038,
        0.019,
      );
      mesh(
        body,
        new T.CylinderGeometry(0.066, 0.066, 0.143, 18),
        aluminium,
        k * 0.59,
        0.284,
        l + 0.032,
      ).rotation.x = pi / 2;
      mesh(
        body,
        new T.CylinderGeometry(0.047, 0.047, 0.146, 18),
        black,
        k * 0.59,
        0.284,
        l + 0.033,
      ).rotation.x = pi / 2;
    }
  }
  for (const side of [-1, 1]) {
    const x = (w - 0.101) * side;
    for (const z of [-spec.base * 0.5, spec.base * 0.5]) {
      const wh = wheel(body, x, z, radius, side, false);
      wheels.push(wh);
      const arc = mesh(
        body,
        new T.TorusGeometry(radius + 0.026, 0.023, 8, 29, pi),
        trim,
        x + side * 0.137,
        radius,
        z,
      );
      arc.rotation.set(0, pi / 2, 0);
    }
    box(
      body,
      brake,
      side * w * 0.685,
      bus ? 0.941 : belt - 0.165,
      l + 0.042,
      bus ? 0.157 : w * 0.469,
      bus ? 0.68 : sports ? 0.056 : 0.122,
      0.054,
      0.027,
    );
  }
  if (sports) box(body, brake, 0, belt - 0.165, l + 0.043, 0.96, 0.027, 0.049);
  if (sports) {
    for (let j = -5; j <= 5; j++)
      box(body, trim, 0.077 * j, 0.293, l + 0.029, 0.018, 0.086, 0.081);
    box(body, black, 0, 0.218, l - 0.053, 1.824, 0.07, 0.206, 0.031);
    box(body, trim, 0, 0.483, l + 0.033, 0.573, 0.225, 0.043, 0.022);
  }
  const plate = bus ? 0.421 : sports ? 0.467 : 0.54;
  box(body, trim, 0, plate, l + 0.026, 0.422, 0.18, 0.047, 0.019);
  text(
    body,
    "T O  •  4 1 6",
    0,
    plate,
    l + 0.056,
    0.381,
    0.147,
    "#092456",
    "#eeeef6",
  );
  batch(body);
}

function bicycle(body, wheels, brake) {
  const orange = 0xf76222,
    navy = 0x212c44,
    skin = 0xb27856,
    coat = 0xece6d7;
  const joint = [0, 0.329, 0.093],
    seat = [0, 0.941, 0.287],
    handle = [0, 1.024, -0.403];
  for (const z of [-0.56, 0.56]) wheels.push(wheel(body, 0, z, 0.339, 1, true));
  for (const end of [joint, seat]) {
    rod(body, orange, end, [0, 0.821, -0.378], 0.027);
    for (const s of [-1, 1])
      rod(body, orange, end, [s * 0.05, 0.339, 0.56], 0.014);
  }
  rod(body, orange, seat, joint, 0.025);
  rod(body, trim, handle, [0, 0.744, -0.4], 0.024);
  for (const side of [-1, 1]) {
    rod(body, trim, [0, 0.801, -0.389], [side * 0.052, 0.339, -0.56], 0.016);
    rod(body, trim, handle, [side * 0.275, 1.054, -0.354], 0.018);
  }
  oval(body, trim, 0, 0.977, 0.274, 0.119, 0.039, 0.155);
  box(body, 0x263338, 0, 1.044, -0.4, 0.126, 0.078, 0.087, 0.012);
  text(body, "416", 0, 1.052, -0.353, 0.106, 0.055, "#9ef7b8", "#192427");
  const arms = new T.Group();
  body.add(arms);
  for (const k of [-1, 1]) {
    rod(
      arms,
      skin,
      [k * 0.294, 1.136, -0.075],
      [k * 0.247, 1.056, -0.347],
      0.057,
      0.03,
    );
    oval(arms, navy, k * 0.247, 1.059, -0.35, 0.045, 0.041, 0.059);
    rod(
      arms,
      coat,
      [k * 0.331, 1.16, 0.019],
      [k * 0.294, 1.136, -0.075],
      0.072,
      0.061,
    );
  }
  const chain = torus(body, black, 0.092, 0.329, 0.093, 0.103, 0.012);
  chain.rotation.y = pi / 2;
  for (const s of [-1, 1])
    rod(
      body,
      trim,
      [0.092, 0.329 + s * 0.103, 0.093],
      [0.092, 0.339 + s * 0.045, 0.56],
      0.006,
    );
  oval(body, brake, 0, 0.838, 0.433, 0.039, 0.045, 0.036);
  // Pose the torso above the saddle. The two knee positions are solved from
  // fixed thigh and shin lengths each time their opposing cranks turn.
  const rider = new T.Group();
  body.add(rider);
  oval(rider, navy, 0, 1.07, 0.245, 0.17, 0.128, 0.154);
  rod(rider, coat, [0, 1.1, 0.216], [0, 1.533, -0.043], 0.152, 0.203);
  oval(rider, coat, 0, 1.52, -0.037, 0.233, 0.115, 0.15);
  rod(rider, skin, [0, 1.533, -0.059], [0, 1.683, -0.111], 0.077);
  oval(rider, skin, 0, 1.769, -0.133, 0.105, 0.137, 0.12);
  oval(rider, trim, 0, 1.881, -0.113, 0.134, 0.084, 0.177);
  oval(rider, orange, 0, 1.91, -0.098, 0.132, 0.066, 0.169);
  for (let j = -1; j <= 1; j++)
    oval(rider, trim, j * 0.054, 1.963, -0.095, 0.012, 0.015, 0.093);
  box(rider, 0x086482, 0, 1.377, 0.204, 0.302, 0.389, 0.166, 0.071).rotation.x =
    -0.49;
  box(rider, 0xb9ef97, 0, 1.324, 0.32, 0.267, 0.034, 0.016).rotation.x = -0.49;
  const legs = [];
  for (const side of [-1, 1]) {
    const x = side * 0.132;
    rod(
      rider,
      coat,
      [side * 0.183, 1.527, -0.033],
      [side * 0.255, 1.241, -0.085],
      0.08,
      0.058,
    );
    rod(
      rider,
      skin,
      [side * 0.255, 1.243, -0.085],
      [side * 0.259, 1.067, -0.354],
      0.05,
      0.032,
    );
    oval(rider, trim, side * 0.256, 1.067, -0.359, 0.044, 0.045, 0.063);
    legs.push({ side, x });
  }
  batch(body);
  batch(rider);
  for (const leg of legs) {
    leg.crank = mesh(
      body,
      new T.CylinderGeometry(0.014, 0.013, 1, 8),
      aluminium,
    );
    leg.thigh = mesh(rider, new T.CylinderGeometry(0.062, 0.093, 1, 12), navy);
    leg.shin = mesh(
      rider,
      new T.CylinderGeometry(0.039, 0.063, 1, 12),
      0x39475e,
    );
    leg.shoe = box(rider, 0xede7dd, 0, 0, 0, 0.108, 0.078, 0.232, 0.032);
    leg.knee = oval(rider, navy, 0, 0, 0, 0.064, 0.064, 0.064);
  }
  return (phase, cab) => {
    rider.visible = !cab;
    arms.visible = cab;
    for (const { x, side, crank, thigh, shin, shoe, knee } of legs) {
      const y = 0.329 + side * Math.cos(phase) * 0.156,
        z = 0.093 - side * Math.sin(phase) * 0.156;
      orient(crank, [x, 0.329, 0.093], [x, y, z]);
      shoe.position.set(x, y + 0.048, z - 0.012);
      const dy = y + 0.09 - 1.052,
        dz = z - 0.222;
      const d = Math.hypot(dy, dz),
        s = Math.sqrt(Math.max(0, 0.411 ** 2 - (d * d) / 4)) / d;
      const mid = [x, 1.052 + dy * 0.5 - dz * s, 0.222 + dz * 0.5 + dy * s];
      knee.position.set(...mid);
      orient(thigh, [x, 1.052, 0.222], mid);
      orient(shin, mid, [x, y + 0.09, z]);
    }
  };
}

export function vehicleModel(kind, uniforms) {
  const root = new T.Group(),
    body = new T.Group(),
    wheels = [];
  const brake = new T.MeshBasicMaterial({ color: 0xe51322 });
  root.add(body);
  const bike = kind === "bike";
  const pedal = bike
    ? bicycle(body, wheels, brake)
    : motor(body, kind, uniforms, wheels, brake);
  const spec = fleet[kind];
  const shade = signTexture(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(64, 64, 23, 64, 64, 64);
    g.addColorStop(0, "#080912bb");
    g.addColorStop(1, "#08091000");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  const shadow = mesh(
    root,
    new T.PlaneGeometry(spec.width * 1.81, spec.length * 1.41),
    new T.MeshBasicMaterial({
      map: shade,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
    }),
    0,
    0.018,
    0,
  );
  shadow.rotation.x = -pi / 2;
  return {
    root,
    update(v, cab) {
      body.visible = bike || !cab;
      body.rotation.z = v.roll;
      brake.color.set(v.braking ? 0xff5850 : 0xe31120);
      pedal?.(v.travel / 1.14, cab);
      for (const { pivot, spin, r } of wheels) {
        spin.rotation.x = -v.travel / r;
        if (pivot.position.z < 0) pivot.rotation.y = -v.steer * 0.36;
      }
    },
  };
}

export function cockpit(camera) {
  const panel = new T.Group(),
    wheel = new T.Group(),
    wipers = [];
  camera.add(panel);
  panel.add(wheel);
  box(panel, 0x171a1f, 0, -0.707, -1.03, 4, 0.57, 0.41, 0.07);
  box(panel, 0x353c44, 0, -0.477, -1.008, 3.7, 0.021, 0.29, 0.01);
  box(panel, 0x171920, 0, -0.398, -0.842, 0.752, 0.261, 0.094, 0.047);
  box(panel, black, 0, -0.394, -0.79, 0.665, 0.214, 0.061, 0.027);
  for (const side of [-1, 1]) {
    rod(
      panel,
      trim,
      [0.97 * side, -0.53, -1.03],
      [1.47 * side, 1.4, -0.78],
      0.087,
    );
    for (let j = 0; j < 6; j++)
      box(
        panel,
        aluminium,
        side * 0.558,
        -0.481 + j * 0.012,
        -0.794,
        0.19,
        0.003,
        0.014,
      );
    const dial = signTexture(256, 256, (ctx, W, H) => {
      ctx.translate(W / 2, H / 2);
      ctx.fillStyle = "#0b0f16";
      ctx.fillRect(-128, -128, 256, 256);
      for (let k = 0; k < 35; k++) {
        const a = -2.3 + k * 0.135;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = k > 29 ? "#ff523c" : "#effaff";
        ctx.fillRect(-1, -114, 3, k % 5 ? 10 : 23);
        if (k % 5 === 0) {
          ctx.font = "bold 18px Arial";
          ctx.textAlign = "center";
          ctx.fillText(String((k / 5) * 20), 0, -70);
        }
        ctx.restore();
      }
    });
    mesh(
      panel,
      new T.PlaneGeometry(0.184, 0.184),
      new T.MeshBasicMaterial({ map: dial }),
      side * 0.214,
      -0.39,
      -0.752,
    );
    const blade = new T.Group();
    panel.add(blade);
    blade.position.set(side * 0.544, -0.431, -1.24);
    box(blade, black, 0.298, 0, 0, 0.61, 0.009, 0.012);
    box(blade, black, 0.684, 0.009, 0, 0.662, 0.016, 0.013);
    blade.rotation.y = side === 1 ? pi : 0;
    wipers.push(blade);
  }
  const mph = signTexture(256, 135, () => {});
  mesh(
    panel,
    new T.PlaneGeometry(0.193, 0.101),
    new T.MeshBasicMaterial({ map: mph }),
    0,
    -0.376,
    -0.746,
  );
  wheel.position.set(0, -0.382, -0.61);
  torus(wheel, 0x20232a, 0, 0, 0, 0.196, 0.021);
  torus(wheel, 0x656975, 0, 0, 0, 0.173, 0.003);
  box(wheel, trim, 0, 0.005, 0, 0.364, 0.064, 0.032, 0.022);
  box(wheel, trim, 0, -0.103, 0, 0.054, 0.175, 0.028, 0.012);
  oval(wheel, 0x2b3037, 0, 0, 0, 0.081, 0.067, 0.046);
  box(wheel, 0xffb120, 0, 0.196, 0.003, 0.014, 0.038, 0.042, 0.004);
  batch(wheel);
  batch(panel);
  let last = -1;
  panel.visible = false;
  return (v, active, weather, t) => {
    panel.visible = active && v.kind !== "bike";
    if (!panel.visible) return;
    panel.scale.setScalar(Math.tan((camera.fov * pi) / 360) / 0.72);
    wheel.rotation.z = -v.steer * 1.56;
    const value = Math.round(Math.abs(v.speed) * 3.6);
    if (last !== value) {
      last = value;
      const c = mph.image.getContext("2d");
      c.fillStyle = "#10151c";
      c.fillRect(0, 0, 256, 135);
      c.textAlign = "center";
      c.font = "bold 94px Arial";
      c.fillStyle = "white";
      c.fillText(value, 128, 88);
      c.font = "bold 24px Arial";
      c.fillStyle = "#9eb1ca";
      c.fillText("km/h", 128, 120);
      mph.needsUpdate = true;
    }
    for (const blade of wipers) {
      blade.visible = weather === "rain" || weather === "snow";
      blade.rotation.z = 0.09 + 0.67 * (1 - Math.cos(t * 0.0046));
    }
  };
}
