import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { signTexture } from "./rolling-stock";
import { grove } from "./city-world";

const cream = 0xd9c4a1,
  pale = 0xe9dec6,
  stone = 0xb59f82,
  red = 0xcb182f,
  steel = 0xb7bec3,
  dark = 0x23232b,
  glass = 0x193247,
  white = 0xe9e8e2,
  gold = 0xffe3ae;
const tau = Math.PI * 2;
// Local station axes follow Front Street. Its public entrance looks towards -Z.
export function stationPoint(x, y, z) {
  return [
    514 + x * Math.cos(0.279) + z * Math.sin(0.279),
    y,
    -323 + z * Math.cos(0.279) - x * Math.sin(0.279),
  ];
}

function builder(scene, x, z, angle = 0) {
  const group = new T.Group(),
    batches = new Map();
  group.position.set(x, 0, z);
  group.rotation.y = angle;
  scene.add(group);
  function add(geo, c, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(x, y, z);
    const mat =
      c === gold || c === 0xff2736
        ? "lamp"
        : c === glass
          ? "window"
          : c === cream || c === stone || c === pale
            ? "stone"
            : "shell";
    if (!batches.has(mat)) batches.set(mat, []);
    const rgb = new T.Color(c),
      color = new Float32Array(g.attributes.position.count * 3);
    for (let j = 0; j < color.length; j += 3) rgb.toArray(color, j);
    g.setAttribute("color", new T.BufferAttribute(color, 3));
    batches.get(mat).push(g);
  }
  function box(c, x, y, z, w, h, d, rx, ry, rz) {
    add(new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  }
  function column(c, x, y, z, r, h, r2 = r, n = 20) {
    add(new T.CylinderGeometry(r2, r, h, n), c, x, y, z);
  }
  function sign(label, x, y, z, w, h, back, color = "#fff", direction = 1) {
    const map = signTexture(
      1024,
      Math.max(48, Math.round((1024 * h) / w)),
      (ctx, W, H) => {
        if (back) {
          ctx.fillStyle = back;
          ctx.fillRect(0, 0, W, H);
        }
        ctx.fillStyle = color;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `bold ${H * 0.76}px Arial`;
        ctx.fillText(label, W / 2, H * 0.54, W * 0.96);
      },
    );
    const surface = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    );
    if (direction < 0) surface.rotation.y = Math.PI;
    surface.position.set(x, y, z);
    group.add(surface);
  }
  function finish(uniforms, isTower = false) {
    for (const [mat, geo] of batches) {
      const m =
        mat === "lamp"
          ? new T.MeshBasicMaterial({ vertexColors: true })
          : new T.MeshPhongMaterial({
              vertexColors: true,
              shininess: mat === "window" ? 62 : 5,
              specular: mat === "window" ? 0x999da0 : 0x090909,
            });
      if (mat === "stone")
        m.onBeforeCompile = (s) => {
          s.uniforms.amber = uniforms.amber;
          s.uniforms.night = uniforms.night;
          s.vertexShader =
            "varying vec3 masonry;\n" +
            s.vertexShader.replace(
              "#include <begin_vertex>",
              `#include <begin_vertex>
       masonry=position;`,
            );
          s.fragmentShader =
            "uniform float amber,night;varying vec3 masonry;\n" +
            s.fragmentShader.replace(
              "#include <emissivemap_fragment>",
              `#include <emissivemap_fragment>
        vec2 tile=vec2(masonry.x+masonry.z,masonry.y)*vec2(.68,1.42);
        tile.x+=.5*mod(floor(tile.y),2.);
        vec2 f=fract(tile);
        float grit=fract(sin(dot(floor(tile),vec2(43.37,77.57)))*1348.2);
        float fleck=fract(sin(dot(floor(masonry*32.),vec3(12.91,7.2,22.3)))*2314.);
        diffuseColor.rgb*=.85+.102*grit+.15*fleck-.18*step(min(f.x,f.y),.016);
        float front=1.-smoothstep(1.,11.,masonry.z);
        vec3 n=transformNormalByInverseViewMatrix(normal,viewMatrix);
        float sunlit=pow(max(dot(n,normalize(vec3(.77,.48,-.68))),0.),1.3);
        float column=1.-smoothstep(1.6,2.,abs(masonry.z+.56));
        float base=1.-smoothstep(.05,4.,masonry.y);
        totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.68,.33)*front*(.13+.85*amber)*(.14+sunlit)*(.7+.38*column);
        totalEmissiveRadiance+=night*front*(.12+sunlit)*vec3(.88,.42,.13)*(.3+base*.81);`,
            );
        };
      if (mat === "shell" || mat === "window") {
        m.onBeforeCompile = (s) => {
          Object.assign(s.uniforms, uniforms);
          s.vertexShader =
            "varying vec3 site;\n" +
            s.vertexShader.replace(
              "#include <begin_vertex>",
              `#include <begin_vertex>
          site=position;`,
            );
          s.fragmentShader =
            "uniform float night,amber;varying vec3 site;\n" +
            s.fragmentShader.replace(
              "#include <emissivemap_fragment>",
              `#include <emissivemap_fragment>
          float grit=fract(sin(dot(floor(site*27.),vec3(9.21,41.12,12.19)))*1554.7);
          diffuseColor.rgb*=.914+.135*grit;
          vec3 n=transformNormalByInverseViewMatrix(normal,viewMatrix);
          vec3 refl=reflect(-transformDirectionByInverseViewMatrix(normalize(vViewPosition),viewMatrix),n);
          #ifdef GLAZED
          float band=step(.025,fract(site.y*1.5));
          float reflected=.032+.15*smoothstep(-.42,.44,refl.y);
          float towerBlock=step(.47,fract(sin(floor((site.x+refl.x*17.)*.53)*17.32)*552.7));
          totalEmissiveRadiance+=vec3(.55,.71,.85)*band*reflected*(.9-towerBlock*.41)*(1.-night*.81);
          #else
          diffuseColor.rgb*=1.-.13*step(.959,fract(site.y*.57))*(1.-abs(n.y));
          #endif
          #ifdef CN
          float h=site.y;
          float ring=step(345.5,h)*step(h,346.5)+step(352.,h)*step(h,353.6)+step(361.9,h)*step(h,363.7);
          float shaft=smoothstep(22.,170.,h)*(1.-smoothstep(310.,335.,h));
          float upper=smoothstep(368.,375.,h);
          totalEmissiveRadiance+=night*(vec3(1.,.022,.045)*ring+vec3(.86,.029,.061)*shaft*diffuseColor.r+upper*vec3(.87,.19,.22)*diffuseColor.r);
          if(h<12.&&site.z>36.&&diffuseColor.r>diffuseColor.g*4.)totalEmissiveRadiance+=vec3(.17,.008,.012)*(.46+night);
          #endif
          #ifdef STATION
          if(site.z>7. && site.z<8.5 && diffuseColor.r>diffuseColor.b*2.)totalEmissiveRadiance+=vec3(1.,.53,.139)*(.17+.24*amber+.63*night);
          #endif`,
            );
        };
        m.defines = {
          ...(mat === "window" ? { GLAZED: 1 } : {}),
          ...(isTower ? { CN: 1 } : x === 514 ? { STATION: 1 } : {}),
        };
      }
      const mesh = new T.Mesh(mergeGeometries(geo), m);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return { group, add, box, column, sign, finish };
}

function union(scene, uniforms) {
  const { box, column, add, sign, finish } = builder(scene, 514, -323, 0.279);
  box(cream, 0, 11.6, 32, 232, 23.2, 44);
  box(stone, 0, 6, 66, 228, 12, 30);
  box(steel, 0, 25.2, 28, 98, 4, 32);
  box(0x837563, 0, 27.7, 28, 94, 1, 29);
  for (const side of [-1, 1]) {
    box(cream, side * 80, 12, 11, 70, 24, 21);
    box(stone, side * 80, 1.8, 0, 70, 3.6, 2);
    for (let i = 0; i < 14; i++) {
      const x = side * (48 + 4.9 * i);
      for (let j = 0; j < 3; j++) {
        box(stone, x, 6 + j * 5, 0.32, 2.56, 4.2, 0.53);
        box(glass, x, 6 + j * 5, 0.018, 2.16, 3.8, 0.12);
        box(cream, x, 6 + j * 5, -0.085, 0.12, 3.87, 0.12);
        box(cream, x, 6.6 + j * 5, -0.085, 2.2, 0.13, 0.12);
      }
    }
    for (const h of [3.5, 18.8, 22.9, 24])
      box(pale, side * 80, h, 9.3, 71, 0.44, 21);
  }
  box(cream, 0, 17.5, 4, 92, 4.6, 13);
  box(stone, 0, 14.98, 4, 92, 0.58, 13);
  box(pale, 0, 19.1, 4, 93, 0.55, 14);
  box(cream, 0, 20.77, 4, 92, 2.8, 13);
  box(pale, 0, 22.2, 4, 92.4, 0.45, 13.7);
  for (let i = -57; i <= 57; i++)
    box(pale, i * 0.8, 18.64, -2.67, 0.38, 0.44, 0.64);
  for (let j = 0; j < 8; j++)
    box(cream, 0, 0.115 + j * 0.207, 2 + j * 0.43, 93, 0.26, 14 - j * 0.86);
  for (let j = 0; j < 22; j++) {
    const x = (j - 10.5) * 4.12;
    box(pale, x, 1.81, -0.56, 2.17, 0.35, 2.17);
    column(pale, x, 2.11, -0.56, 1.02, 0.27);
    column(cream, x, 8.22, -0.56, 0.9, 11.97, 0.76, 28);
    column(pale, x, 14.13, -0.56, 0.86, 0.27, 1.12);
    box(pale, x, 14.49, -0.56, 2.14, 0.44, 2.14);
    box(cream, x, 14.73, 4.3, 0.62, 0.65, 10.7);
  }
  for (let j = -4; j <= 4; j++) {
    const x = j * 9.62;
    box(stone, x, 5.07, 9.1, 6.59, 7, 1.5);
    box(0xd4a05c, x, 5.05, 8.24, 6, 6.84, 0.3);
    add(
      new T.CircleGeometry(3, 32, 0, Math.PI),
      0xd4a05c,
      x,
      8.46,
      8.06,
      0,
      Math.PI,
    );
    for (const radius of [1.68, 2.48, 3]) {
      add(
        new T.TorusGeometry(radius, 0.072, 6, 28, Math.PI),
        dark,
        x,
        8.46,
        7.99,
      );
    }
    for (let i = -4; i <= 4; i++) {
      const theta = (i * Math.PI) / 10;
      box(
        dark,
        x + 1.48 * Math.sin(theta),
        8.46 + 1.48 * Math.cos(theta),
        7.91,
        0.076,
        2.98,
        0.11,
        0,
        0,
        -theta,
      );
    }
    for (const y of [4.86, 6.53, 8.46]) box(dark, x, y, 8, 6.25, 0.105, 0.13);
    for (let k = -2; k <= 2; k++)
      box(dark, x + k * 1.49, 5.1, 8, 0.084, 6.86, 0.21);
    for (let k = -1; k <= 1; k++) {
      box(dark, x + 1.65 * k, 3.09, 7.95, 1.64, 2.9, 0.29);
      box(glass, x + 1.65 * k, 3.24, 7.73, 1.46, 2.27, 0.19);
      box(steel, x + 1.65 * k, 3.1, 7.61, 0.087, 2.5, 0.15);
      box(gold, x + 1.65 * k, 4.72, 7.6, 1.46, 0.09, 0.09);
    }
  }
  for (const [text, x, w, h] of [
    ["U N I O N   S T A T I O N", 0, 17, 1.65],
    ["CANADIAN PACIFIC RAILWAY", 28, 17, 1.27],
    ["GRAND TRUNK RAILWAY", -28, 17, 1.27],
  ])
    sign(text, x, 17, -2.54, w, h, null, "#2a2420", -1);
  for (let i = -12; i <= 12; i++) {
    const x = i * 3.68;
    column(dark, x, 0.75, -8.9, 0.125, 1.28);
    column(gold, x, 1.26, -8.9, 0.13, 0.07);
    if (Math.abs(i) % 7 === 1 && Math.abs(i) > 2) {
      column(dark, x, 3.86, -7.25, 0.135, 7.57, 0.068);
      column(gold, x, 7.76, -7.25, 0.24, 0.75, 0.32);
      column(dark, x, 8.23, -7.25, 0.42, 0.28, 0.05);
    }
  }
  // Model a taxi on Front Street for scale.
  const taxi = 0xdc3813;
  const seat = (c, x, y, w, h, d, r) =>
    add(new RoundedBoxGeometry(w, h, d, 3, r), c, x, y, -19);
  seat(dark, 5.9, 0.47, 4.4, 0.32, 1.79, 0.12);
  seat(taxi, 6, 0.79, 4.68, 0.74, 1.88, 0.22);
  const cab = new RoundedBoxGeometry(3.48, 0.78, 1.83, 3, 0.15);
  const corners = cab.attributes.position;
  for (let j = 0; j < corners.count; j++) {
    const t = corners.getY(j) + 0.39;
    corners.setX(j, corners.getX(j) * (1 - t * 0.41) - 0.13 * t);
    corners.setZ(j, corners.getZ(j) * (1 - t * 0.23));
  }
  cab.computeVertexNormals();
  add(cab, glass, 5.78, 1.34, -19);
  seat(taxi, 5.68, 1.715, 2.32, 0.089, 1.49, 0.04);
  seat(0x148358, 6, 0.82, 4.58, 0.14, 1.906, 0.03);
  seat(0x168863, 5.86, 1.843, 0.59, 0.206, 0.52, 0.072);
  seat(white, 5.86, 1.855, 0.37, 0.12, 0.55, 0.01);
  for (const x of [4.5, 7.48]) {
    add(
      new T.CylinderGeometry(0.376, 0.376, 1.95, 24),
      0x15161c,
      x,
      0.49,
      -19,
      Math.PI / 2,
    );
    add(
      new T.CylinderGeometry(0.21, 0.21, 1.98, 24),
      steel,
      x,
      0.49,
      -19,
      Math.PI / 2,
    );
    add(
      new T.CylinderGeometry(0.155, 0.155, 2, 14),
      dark,
      x,
      0.49,
      -19,
      Math.PI / 2,
    );
    for (let i = 0; i < 5; i++)
      box(steel, x, 0.49, -20.01, 0.031, 0.366, 0.021, 0, 0, (i * Math.PI) / 5);
  }
  for (const [x, tilt] of [
    [4.39, -0.72],
    [5.62, -0.12],
    [7.04, 0.89],
  ]) {
    for (const side of [-1, 1])
      box(
        x === 5.62 ? dark : taxi,
        x,
        1.43,
        -19 + 0.837 * side,
        0.077,
        0.752,
        0.04,
        -side * 0.21,
        0,
        tilt,
      );
    if (x !== 7.04) box(dark, x + 0.29, 1.026, -19.917, 0.152, 0.04, 0.029);
  }
  seat(gold, 8.21, 0.97, 0.18, 0.137, 1.64, 0.06);
  seat(red, 3.78, 0.92, 0.19, 0.18, 1.93, 0.08);
  seat(0xede8d7, 3.658, 0.733, 0.06, 0.16, 0.59, 0.01);
  seat(dark, 6.84, 1.257, 0.245, 0.147, 2.06, 0.055);
  box(0x303034, 6, 0.115, -19, 4.4, 0.009, 1.92);
  for (let i = -20; i <= 20; i++) {
    box(stone, i * 1.85, 0.059, -34, 0.018, 0.015, 8);
  }
  for (const x of [-20, 20]) {
    column(dark, x, 4.2, -10, 0.113, 8.25, 0.088);
    column(steel, x, 8.22, -10, 0.19, 0.28);
    column(gold, x, 8.78, -10, 0.24, 1.03, 0.31);
    column(dark, x, 9.39, -10, 0.38, 0.29, 0.21);
  }
  // Platforms and train shed, just south of the headhouse.
  for (let i = 0; i < 12; i++) {
    box(i % 2 ? steel : 0x878a89, 0, 10, 85 + i * 6, 299, 1, 6);
    for (let j = -1; j <= 1; j++)
      box(0x4c4641, j * 80, 5, 85 + i * 6, 0.76, 10, 0.76);
  }
  box(0x738b99, 0, 14, 107, 89, 7, 59);
  for (let j = -14; j <= 14; j++) box(steel, j * 3, 17.6, 107, 0.25, 0.42, 60);
  finish(uniforms);
}

function flag(group, x, y, z) {
  const tex = signTexture(384, 192, (ctx, w, h) => {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#da162c";
    ctx.fillRect(0, 0, 96, h);
    ctx.fillRect(288, 0, 96, h);
    ctx.translate(192, 96);
    ctx.scale(1.25, 1.25);
    ctx.beginPath();
    const side = [
      [0, -57],
      [10, -36],
      [21, -42],
      [17, -12],
      [32, -24],
      [34, -15],
      [51, -18],
      [46, 0],
      [54, 4],
      [26, 26],
      [29, 34],
      [3, 31],
      [2, 53],
    ];
    for (const [a, b] of side) ctx.lineTo(a, b);
    for (const [a, b] of side.reverse()) ctx.lineTo(-a, b);
    ctx.fill();
  });
  const g = new T.PlaneGeometry(2.96, 1.48, 20, 4),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 1.48;
    p.setXYZ(i, u, p.getY(i) - u * 0.16, 0.22 * Math.sin(u * 4) * u * 0.36);
  }
  g.computeVertexNormals();
  const mesh = new T.Mesh(
    g,
    new T.MeshLambertMaterial({ map: tex, side: T.DoubleSide }),
  );
  mesh.position.set(x, y, z);
  group.add(mesh);
}

function tower(scene, uniforms) {
  const { group, add, box, column, sign, finish } = builder(scene, 0, 0);
  column(glass, 0, 165, 0, 14, 330, 7, 9);
  // The three tapered concrete buttresses leave channels for the elevators.
  for (let j = 0; j < 3; j++) {
    const a = ((j + 0.5) * tau) / 3;
    const g = new T.CylinderGeometry(6.2, 15.8, 332, 3);
    g.rotateY(Math.PI);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = (p.getY(i) + 166) / 332;
      p.setXYZ(
        i,
        p.getX(i) * 1.22,
        p.getY(i),
        p.getZ(i) * 0.84 + 16.6 - 9.1 * u,
      );
    }
    g.computeVertexNormals();
    add(g, 0xdad3c4, 0, 166, 0, 0, a);
    for (let k = -1; k <= 1; k += 2) {
      const dx = 3.6 * k;
      box(
        steel,
        dx * Math.cos((j * tau) / 3) + 10.5 * Math.sin((j * tau) / 3),
        165,
        10.5 * Math.cos((j * tau) / 3) - dx * Math.sin((j * tau) / 3),
        0.42,
        330,
        0.62,
        -0.021,
        (j * tau) / 3,
      );
    }
  }
  for (let j = 0; j < 18; j++) {
    const a = (tau * j) / 18;
    box(
      steel,
      11.3 * Math.sin(a),
      371.6,
      11.3 * Math.cos(a),
      1.72,
      1.25,
      1.53,
      0,
      a,
    );
    column(dark, 13.3 * Math.sin(a), 372.73, 13.3 * Math.cos(a), 0.084, 3.7);
  }
  for (let j = 0; j < 9; j++) {
    const a = (tau * j) / 9;
    column(
      0xff2736,
      13.3 * Math.sin(a),
      374.75,
      13.3 * Math.cos(a),
      0.153,
      0.34,
    );
  }
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24;
    box(
      steel,
      6.273 * Math.sin(a),
      401,
      6.273 * Math.cos(a),
      0.21,
      59,
      0.23,
      -0.017,
      a,
    );
  }
  const levels = [
    [320, 329, 11, 17, white],
    [329, 335, 17, 21, 0xc7c2b4],
    [335, 336, 21, 21.7, dark],
    [336, 341, 21.6, 21.4, glass],
    [341, 342.3, 22.1, 22.3, steel],
    [342.3, 345.3, 22.3, 22.5, dark],
    [345.3, 346, 22.6, 22.6, white],
    [346, 348, 22.5, 22.3, glass],
    [348, 349, 22.6, 22.6, dark],
    [349, 352.1, 22.5, 21.9, glass],
    [352.1, 353.3, 22.5, 22.7, steel],
    [353.3, 357, 22.2, 17.6, white],
    [357, 362, 17.7, 14, steel],
    [362, 363.6, 14.7, 14.7, red],
    [363.6, 370, 14.4, 14.4, white],
    [370, 371, 14.9, 14.9, steel],
    [371, 442, 6.45, 5.1, 0xdad3c4],
    [442, 446, 5.25, 7.8, steel],
    [446, 448, 7.9, 7.9, glass],
    [448, 451, 7.9, 6.2, white],
    [451, 456, 6.2, 4.7, steel],
  ];
  for (const [lo, hi, b, t, c] of levels)
    column(c, 0, (lo + hi) * 0.5, 0, b, hi - lo, t, 64);
  for (let j = 0; j < 96; j++) {
    const a = (j * tau) / 96;
    for (const [r, y, h] of [
      [21.55, 338.5, 5],
      [22.5, 349, 6.4],
      [22.3, 354.6, 3],
    ]) {
      box(steel, r * Math.sin(a), y, r * Math.cos(a), 0.088, h, 0.14, 0, a);
    }
    if (j % 4 === 0)
      box(
        dark,
        14.42 * Math.sin(a),
        367,
        14.42 * Math.cos(a),
        1.6,
        1.25,
        0.33,
        0,
        a,
      );
  }
  for (const y of [354.6, 356.1])
    add(new T.TorusGeometry(22.32, 0.108, 6, 96), steel, 0, y, 0, Math.PI / 2);
  for (let j = 0; j < 14; j++) {
    const r = 3.38 - j * 0.205;
    column(
      j % 2 ? red : white,
      0,
      456 + (j + 0.5) * 6.952,
      0,
      r,
      6.952,
      r - 0.2,
    );
  }
  column(0xff2736, 0, 553.1, 0, 0.68, 0.46);
  for (let j = 0; j < 4; j++) {
    const r = 13.61 - j * 0.011;
    box(0x152331, 0, 3 + j * 6, r, 6, 5.94, 0.05);
  }
  // Glass ticket pavilion on the south plaza.
  box(0xbfc2bf, 0, 0.13, 53, 58, 0.24, 59);
  for (let i = -14; i <= 14; i++)
    box(0x9d9e98, i * 1.85, 0.255, 53, 0.016, 0.01, 59);
  for (let i = 0; i < 54; i++)
    box(0x9d9e98, 0, 0.255, 27 + i, 58, 0.011, 0.018);
  box(glass, 0, 4.4, 28, 34, 8.6, 13);
  box(white, 0, 9.6, 33, 39, 1.15, 12);
  for (let i = -8; i <= 8; i++) {
    box(steel, i * 2, 4.6, 34.61, 0.09, 8.7, 0.22);
    box(steel, i * 2, 8.94, 35, 0.105, 0.22, 8.1);
  }
  for (const x of [-17, -6, 6, 17]) column(steel, x, 4.55, 37, 0.16, 9);
  for (const y of [2.55, 4.5, 6.3, 8.1])
    box(steel, 0, y, 34.61, 34, 0.11, 0.16);
  box(0xbe1531, 3.55, 6.08, 37, 17.7, 5.66, 0.4);
  for (let i = -2; i <= 2; i++)
    box(0xa9132d, 3.55 + i * 3.54, 6.08, 37.22, 0.046, 5.66, 0.04);
  sign("LA TOUR   CN   TOWER", 3.55, 5.4, 37.28, 13, 1.72);
  sign("ENTRANCE    ↗    ENTRÉE", 0, 2.93, 34.95, 4, 0.4, "#bb1524");
  for (let j = -3; j <= 3; j++) {
    box(steel, j * 0.91, 1.54, 34.84, 0.068, 2.48, 0.18);
    box(white, j * 0.91, 1.36, 35, 0.047, 0.67, 0.075);
  }
  for (let j = 0; j < 5; j++) box(steel, 0, 8.9, 35 + j, 38, 0.21, 0.097);
  for (let j = -21; j <= 21; j++)
    box(steel, j * 0.88, 9.6, 39.012, 0.031, 1.18, 0.03);
  for (let j = 0; j < 3; j++)
    box(steel, 0, 9.06 + j * 0.5, 39.03, 39, 0.039, 0.045);
  for (const x of [-3.48, 3.48]) {
    for (let j = 0; j < 4; j++)
      box(dark, x + j * 0.09, 0.264, 48, 0.024, 0.013, 25);
    box(steel, x, 1.5, 35, 0.28, 2.57, 0.62);
  }
  for (let j = 0; j < 3; j++)
    box(0xb31b33, 3.55, 4.6 + j * 1.49, 37.23, 17.63, 0.052, 0.034);
  box(red, 4.11, 1.55, 43, 1.53, 2.62, 0.49);
  sign("→  Tickets", 4.11, 2.04, 43.29, 1.52, 0.39, "#141c28");
  sign("←  Billets", 4.11, 1.62, 43.29, 1.52, 0.39, "#141c28");
  box(dark, -8, 3.3, 43, 4.35, 6.3, 0.55);
  sign("CN TOWER", -8, 5.44, 43.32, 3.54, 0.61);
  sign("Entrance   ↗", -8, 3.91, 43.32, 3.25, 0.5);
  sign("Entrée", -8.52, 3.14, 43.32, 2.17, 0.46);
  for (let i = 0; i < 3; i++) {
    const x = 9.07 + i * 3.14;
    column(steel, x, 6.67, 39, 0.064, 13.25);
    flag(group, x, 12.17, 39);
  }
  const trees = [];
  for (let k of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = 41 + i * 9;
      box(stone, k * 15, 0.77, z, 4, 1.16, 8.8);
      box(0x63503e, k * 15, 1.4, z, 4.13, 0.16, 8.9);
      trees.push(k * 60, z * 4, 35, k * 78, z * 4 + 13, 46);
      column(red, k * 11.7, 2.98, z, 0.076, 5.5);
      box(red, k * 11.7, 5.85, z, 1.35, 0.1, 1.35);
      box(gold, k * 11.7, 5.77, z, 0.86, 0.08, 0.86);
    }
    for (let i = 0; i < 4; i++)
      column(dark, k * (4 + i * 1.6), 0.78, 50, 0.12, 1.08);
  }
  grove(scene, trees);
  finish(uniforms, true);
}

function stadium(scene, uniforms) {
  const { add, column, box, sign, finish } = builder(scene, -173, 96, 0.279);
  column(0xb7aca1, 0, 18, 0, 110, 36, 117, 96);
  for (const y of [10, 18, 27, 33]) {
    column(glass, 0, y, 0, 111 + y * 0.19, 2, 111 + y * 0.19, 96);
    column(white, 0, y + 1.4, 0, 112 + y * 0.19, 0.84, 112 + y * 0.19, 96);
  }
  for (let j = 0; j < 80; j++) {
    const a = (tau * j) / 80;
    box(
      white,
      114.6 * Math.sin(a),
      18,
      114.6 * Math.cos(a),
      2.2,
      36,
      2,
      0.16,
      a,
    );
  }
  const dome = new T.SphereGeometry(118, 96, 24, 0, tau, 0, Math.PI / 2);
  dome.scale(1, 0.472, 1);
  add(dome, 0xececec, 0, 35, 0);
  for (let j = -8; j <= 8; j++) {
    const x = j * 12.6,
      r = Math.sqrt(118 ** 2 - x * x);
    const rib = new T.TorusGeometry(r, j % 4 ? 0.38 : 1.6, 6, 70, Math.PI);
    rib.scale(1, 0.472, 1);
    add(rib, j % 4 ? 0xd0d3d3 : 0xb2b8bc, x, 35.18, 0, 0, Math.PI / 2);
  }
  box(white, 0, 29, 116, 67, 10, 3);
  sign("ROGERS CENTRE", 0, 29, 117.6, 59, 6.7, null, "#c8172c");
  finish(uniforms);
}
export function landmarks(scene, uniforms) {
  union(scene, uniforms);
  tower(scene, uniforms);
  stadium(scene, uniforms);
}
