import * as T from "three";
import { shopWindows } from "./drive/storefronts.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const local = ([lon, lat]) => [
  (lon + 79.387083) * 80558,
  (43.642556 - lat) * 111320,
];
export async function dataset(name) {
  const r = await fetch(`./toronto/${name}.gz`);
  if (!r.ok) throw Error("Missing Toronto geography");
  const blob = await r.blob();
  const binary = await blob.slice(0, 1).arrayBuffer();
  return new Response(
    new Uint8Array(binary)[0] === 31
      ? blob.stream().pipeThrough(new DecompressionStream("gzip"))
      : blob,
  ).json();
}
const random = (n) =>
  ((Math.sin(n * 12.9898 + 35.73) * 43758.5453) % 1) * 0.5 + 0.5;
const noise = `
float hash(vec2 p){
  vec3 v = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x+v.y)*v.z);
}
float cloud(vec2 p){
 vec2 i=floor(p), f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
`;
export function atmosphere(scene, renderer) {
  const sun = new T.DirectionalLight(),
    fill = new T.HemisphereLight();
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -800,
    right: 800,
    top: 800,
    bottom: -800,
    near: 2,
    far: 4400,
  });
  sun.shadow.camera.updateProjectionMatrix();
  const res =
    innerWidth < 750
      ? 2048
      : Math.min(renderer.capabilities.maxTextureSize, 4096);
  sun.shadow.mapSize.set(res, res);
  sun.shadow.bias = -0.00006;
  sun.shadow.normalBias = 0.27;
  sun.shadow.radius = 2;
  scene.add(fill, sun, sun.target);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const uniforms = {
    horizon: { value: new T.Color() },
    zenith: { value: new T.Color() },
    sunDir: { value: new T.Vector3() },
    glow: { value: new T.Color() },
    night: { value: 0 },
    amber: { value: 0 },
    rain: { value: 0 },
    snow: { value: 0 },
    beams: { value: new T.Vector4(0, 0, 0, 0) },
  };
  const dome = new T.Mesh(
    new T.SphereGeometry(12500, 32, 18),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
      void main(){ray=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
      fragmentShader: `varying vec3 ray;
      uniform vec3 zenith,horizon,sunDir,glow;
      uniform float night,amber,rain,snow;
      ${noise}
      void main(){
        vec3 d=normalize(ray);
        float h=max(d.y,.001);
        vec3 sky=mix(horizon,zenith,pow(smoothstep(0.,.84,h),.43));
        vec2 uv=(d.xz/(h+.022))*vec2(1.4,3.1);
        float c=cloud(uv)*.51 + cloud(uv*2.51)*.25 + cloud(uv*5.1)*.14+cloud(uv*12.)*.07+cloud(uv*31.)*.03;
        float cover=smoothstep(.455,.735,c)*smoothstep(.015,.19,h);
        float disc=max(dot(sunDir,d),0.);
        sky=mix(sky,mix(vec3(1.,.966,.92),glow,.46)*(.73+c*.24),cover*(.79-.76*night));
        sky+=glow*(pow(disc,11.)*.26+pow(disc,380.)*.88+smoothstep(.99987,.9999,disc))*(1.-night);
        sky+=night*step(.9991,hash(floor(d.xy*580.)))*h*.45;
        sky=mix(sky,vec3(.25,.321,.423)*(1.-.93*night)*(.6+c*.65),.85*rain);
        sky=mix(sky,vec3(.59,.66,.75)*(1.-.94*night),.76*snow);
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -100;
  scene.add(dome);
  scene.fog = new T.FogExp2();
  function set(key) {
    const dark = key === "night",
      warm = key === "golden";
    const profile = dark
      ? [0x0a1737, 0x405579, 0x96b6ed, 0x6c86ba, 0x59495e, 0.48, 0.57]
      : warm
        ? [0x4976af, 0xffd8ad, 0xffbf79, 0xffefee, 0xce9794, 3.55, 1.65]
        : [0x276cb7, 0xe4eff8, 0xfff0d9, 0xdbecff, 0xd4c3ad, 2.75, 1.85];
    const [top, low, light, ambient, ground, s, f] = profile;
    uniforms.zenith.value.set(top);
    uniforms.horizon.value.set(low);
    uniforms.night.value = +dark;
    uniforms.amber.value = +warm;
    uniforms.glow.value.set(light);
    scene.fog.color.set(low);
    scene.fog.density = dark ? 0.00043 : 0.00032;
    sun.target.position.set(190, 0, -230);
    uniforms.sunDir.value
      .set(...(warm ? [-1, 0.49, -0.52] : [-0.71, 1, 0.47]))
      .normalize();
    sun.position
      .copy(sun.target.position)
      .addScaledVector(uniforms.sunDir.value, 2400);
    sun.intensity = s;
    sun.color.set(light);
    fill.color.set(ambient);
    fill.groundColor.set(ground);
    fill.intensity = f;
    renderer.shadowMap.needsUpdate = true;
  }
  return { uniforms, set };
}

// Use metre-based UVs for curtain walls, masonry, spandrels and roof membranes.
function windows(uniforms) {
  const shops = shopWindows();
  const m = new T.MeshLambertMaterial();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.uniforms.shops = { value: shops };
    s.vertexShader =
      `attribute vec2 style; varying vec2 facade, cell; varying vec3 coord, norm;
      ` +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
       facade=style; cell=uv; coord=position; norm=normal;`,
      );
    s.fragmentShader =
      `uniform sampler2D shops;uniform float night,amber,snow; varying vec2 facade,cell; varying vec3 coord,norm;
    uniform vec3 horizon,zenith,sunDir;
    ${noise}
    ` +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `
      float kind=facade.x;
      float seed=facade.y;
      float h=coord.y;
      vec3 eye=normalize(coord-cameraPosition);
      float shade=.41+.59*smoothstep(0.,40.,h);
      if(norm.y>.5){
        float grain=hash(floor(cell*3.));
        float tile=hash(floor(cell*.2));
        vec3 roof=mix(vec3(.175,.165,.158),vec3(.59,.61,.63),seed);
        diffuseColor.rgb=mix(roof,vec3(.87,.91,.94),snow)*(.79+.14*grain+.15*tile);
      }else{
        bool brick=kind>3.5;
        bool stone=kind>2.5;
        vec2 grid=cell/vec2(stone?3.1:1.62,3.45);
        vec2 fw=max(fwidth(grid),.001);
        vec2 edges=abs(fract(grid)-.5);
        vec2 mask=1.-smoothstep(vec2(stone?.285:.456,stone?.32:.376)-fw*.45,vec2(stone?.285:.456,stone?.32:.376)+fw*.45,edges);
        float pane=mask.x*mask.y;
        float blind=hash(floor(grid)+seed*256.);
        float floorTint=hash(vec2(floor(grid.y),seed*190.));
        vec3 wall=brick?mix(vec3(.29,.084,.046),vec3(.51,.27,.146),seed):
          kind>2.5?vec3(.63,.56,.477):kind>1.5?vec3(.52,.54,.52):kind>.5?vec3(.08,.096,.12):vec3(.25,.31,.35);
        vec3 reflectDir=reflect(eye,norm);
        vec3 glass=mix(vec3(.064,.128,.17),vec3(.146,.275,.32),seed);
        if(kind>.5 && kind<1.5)glass*=.32;
        float fresnel=pow(1.-abs(dot(norm,eye)),3.);
        float band=1.-smoothstep(.02,.055,abs(fract(grid.y)-.04));
        float sky=smoothstep(-.38,.33,reflectDir.y+.12+min(h*.002,.23));
        float skyline=step(.56,cloud(vec2(reflectDir.x*19.+reflectDir.z*25.,seed*11.)));
        glass*=.43+blind*.45+floorTint*.32;
        float reflection=(.04+.18*sky+.21*fresnel)*(.6+.4*blind)*(1.-.65*skyline*(1.-sky));
        float sunSpot=pow(max(dot(reflectDir,sunDir),0.),95.);
        totalEmissiveRadiance+=pane*(reflection*mix(horizon,zenith,sky*.53)+sunSpot*vec3(1.,.79,.51)*.64)*(1.-night*.83);
        float lit=step(.71,blind*.74+floorTint*.26);
        totalEmissiveRadiance+=pane*lit*mix(vec3(1.,.535,.22),vec3(.93,.94,1.),floorTint)*(.036+.7*night+.15*amber);
        diffuseColor.rgb=mix(wall*(.84+.16*floorTint),glass,pane)*shade;
        if(kind==2.) diffuseColor.rgb+=band*.19;
        if(h<4.1){
          vec2 origin=coord.xz-vec2(-norm.z,norm.x)*cell.x;
          float shop=mod(floor(hash(floor(origin+.125))*32.)+floor(cell.x/14.)*3.,8.);
          vec3 storefront=texture2D(shops,vec2(1.-fract(cell.x/14.),(7.-shop+clamp(h/4.1,.005,.995))/8.)).rgb;
          float close=(1.-smoothstep(65.,175.,length(cameraPosition-coord)))*.86;
          diffuseColor.rgb=mix(diffuseColor.rgb*.6,storefront,close);
          totalEmissiveRadiance=mix(totalEmissiveRadiance,storefront*(.29+.68*night+.16*amber)+vec3(.007,.023,.036),close);
        }
      }`,
      );
  };
  return m;
}

function loop(coords) {
  const arr = [];
  for (let j = 0; j < coords.length; j += 2)
    arr.push(new T.Vector2(coords[j] / 4, coords[j + 1] / 4));
  return arr;
}

export function cityBlocks(scene, blocks, uniforms) {
  const batches = new Map(),
    material = windows(uniforms);
  const roofs = new Map();
  for (const [id, h, ...ring] of blocks) {
    const x = ring[0] / 4,
      z = ring[1] / 4;
    if (
      h > 28 &&
      Math.hypot(x, z) < 1900 &&
      (!roofs.has(id) || roofs.get(id).h < h)
    ) {
      const shape = loop(ring);
      const mid = new T.Box2().setFromPoints(shape).getCenter(new T.Vector2());
      // Limit equipment to rooftops with a clear patch inside the outline.
      const clear = shape.every((a, i) => {
        const b = shape[(i + 1) % shape.length];
        const edge = b.clone().sub(a),
          rel = mid.clone().sub(a);
        return (
          edge.cross(rel) * Math.sign(T.ShapeUtils.area(shape)) >
          edge.length() * 6
        );
      });
      if (clear) roofs.set(id, { mid, h });
    }
    const tile = Math.floor(x / 470) + "," + Math.floor(z / 470);
    if (!batches.has(tile))
      batches.set(tile, { p: [], n: [], u: [], style: [], indices: [] });
    const { p, n, u, style, indices } = batches.get(tile);
    const seed = random(id);
    const kind =
      id === 2565
        ? 2
        : h > 48
          ? Math.floor(random(id + 1) * 3)
          : h > 28
            ? 3
            : seed < 0.48
              ? 4
              : 3;
    const shape = loop(ring);
    if (T.ShapeUtils.isClockWise(shape)) shape.reverse();
    // Step taller envelopes back by a few centimetres where the source
    // places two faces on the same wall. This avoids flickering up close.
    const center = new T.Box2().setFromPoints(shape).getCenter(new T.Vector2());
    for (const corner of shape) corner.lerp(center, Math.sqrt(h) * 0.00047);
    const top = p.length / 3;
    for (const v of shape) {
      p.push(v.x, h, v.y);
      n.push(0, 1, 0);
      u.push(v.x, v.y);
      style.push(kind, seed);
    }
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(shape, []))
      indices.push(top + c, top + b, top + a);
    for (let j = 0; j < shape.length; j++) {
      const a = shape[j],
        b = shape[(j + 1) % shape.length],
        d = b.distanceTo(a);
      if (!d) continue;
      const start = p.length / 3;
      p.push(a.x, 0, a.y, a.x, h, a.y, b.x, h, b.y, b.x, 0, b.y);
      u.push(0, 0, 0, h, d, h, d, 0);
      for (let k = 0; k < 4; k++) {
        n.push((b.y - a.y) / d, 0, (a.x - b.x) / d);
        style.push(kind, seed);
      }
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
  }
  const plant = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshLambertMaterial(),
    roofs.size * 4,
  );
  const unit = new T.Object3D();
  let i = 0;
  for (const { mid, h } of roofs.values()) {
    for (const [dx, dy, w, height, d, color] of [
      [0, 1.25, 7, 2.5, 5, 0xa49f95],
      [0, 2.59, 7.18, 0.18, 5.18, 0xd0cfbf],
      [-1.6, 2.89, 1.9, 0.45, 2.7, 0x525b60],
      [1.6, 2.89, 1.9, 0.45, 2.7, 0x525b60],
    ]) {
      unit.position.set(mid.x + dx, h + dy, mid.y);
      unit.rotation.y = 0.279;
      unit.scale.set(w, height, d);
      unit.updateMatrix();
      plant.setMatrixAt(i, unit.matrix);
      plant.setColorAt(i++, new T.Color(color));
    }
  }
  plant.castShadow = plant.receiveShadow = true;
  scene.add(plant);
  for (const { p, n, u, style, indices } of batches.values()) {
    const g = new T.BufferGeometry();
    for (const [name, arr, d] of [
      ["position", p, 3],
      ["normal", n, 3],
      ["uv", u, 2],
      ["style", style, 2],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(arr, d));
    g.setIndex(indices);
    const mesh = new T.Mesh(g, material);
    mesh.receiveShadow = mesh.castShadow = true;
    scene.add(mesh);
  }
}

// Ground paths share one planar mesh per surface. Distances along each segment
// provide continuous dashed lane markings without individual line meshes.
function strips(scene, roads, uniforms) {
  const layers = new Map();
  function layer(color, height, mark = 0) {
    const key = [color, height, mark].join();
    if (!layers.has(key))
      layers.set(key, { color, height, mark, p: [], uv: [], index: [] });
    return layers.get(key);
  }
  const concrete = layer(0xc7c2b6, 0.052),
    railBed = layer(0x716963, 0.07),
    steel = layer(0xa49d95, 0.084);
  for (const [w, raised, ...path] of roads) {
    const pts = loop(path);
    let length = 0;
    for (let j = 1; j < pts.length; j++) {
      const a = pts[j - 1],
        b = pts[j],
        d = a.distanceTo(b);
      if (d < 0.05) continue;
      const x = (b.x - a.x) / d,
        z = (b.y - a.y) / d;
      function quad(batch, width, offset = 0) {
        const { p, uv, index, height } = batch;
        const c = p.length / 3,
          r = width * 0.5;
        for (const v of [a, b])
          for (const side of [-r, r]) {
            p.push(
              v.x - z * (side + offset),
              height,
              v.y + x * (side + offset),
            );
            uv.push(side, length + (v === a ? 0 : d));
          }
        index.push(c, c + 1, c + 2, c + 1, c + 3, c + 2);
      }
      if (w < 0) {
        quad(railBed, 21);
        for (let r = -8; r <= 8; r += 4) {
          quad(steel, 0.22, r - 0.8);
          quad(steel, 0.22, r + 0.8);
        }
      } else {
        if (w > 5 && !raised) quad(concrete, w + 5);
        const express = raised;
        quad(
          layer(
            w === 3 ? 0xb39f8a : w < 6 ? 0x89857f : 0x55555a,
            express ? 7.5 : 0.105,
            w >= 12 ? 2 : w >= 9 ? 1 : 0,
          ),
          w,
        );
      }
      length += d;
    }
  }
  for (const { p, uv, index, color, mark, height } of layers.values()) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const mat = new T.MeshLambertMaterial({
      color,
      polygonOffset: true,
      polygonOffsetFactor: -height * 20,
      polygonOffsetUnits: -Math.round(height * 100),
    });
    if (height >= 0.1) {
      mat.defines = { USE_UV: 1, LANES: mark };
      mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uniforms);
        s.vertexShader =
          "varying vec3 roadPos;\n" +
          s.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nroadPos=position;",
          );
        s.fragmentShader =
          "uniform float rain,snow,night;uniform vec4 beams;varying vec3 roadPos;\n" +
          noise +
          s.fragmentShader.replace(
            "#include <color_fragment>",
            `
      float dash=step(4.,mod(vUv.y,7.));
      float edge=abs(vUv.x);
      float aa=max(fwidth(vUv.x),.012);
      float asphalt=hash(floor(roadPos.xz*78.));
      float worn=cloud(roadPos.xz*.42);
      diffuseColor.rgb*=(.58+.46*asphalt+.25*worn)*(.93+.12*sin(edge*3.7));
      vec2 car=roadPos.xz-beams.xy;
      float head=dot(car,beams.zw);
      float side=dot(car,vec2(beams.w,-beams.z));
      float shine=smoothstep(.3,2.1,head)*(1.-smoothstep(3.,24.,head))*(1.-smoothstep(.4,2.+head*.21,abs(side)));
      totalEmissiveRadiance+=vec3(.86,.89,1.)*shine*(.013+.156*night);
      if(LANES>0)
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.68,.33),(1.-smoothstep(.06,.06+aa,edge))*min(1.,.145/aa));
      if(LANES==2) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86),dash*(1.-smoothstep(.06,.06+aa,abs(edge-3.3)))*min(1.,.16/aa));
      if(snow>.5){
       float track=abs(fract((edge+.26*worn)/3.25)-.5);
       float cover=smoothstep(.04,.21,abs(track-.25)+.08*worn);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.79,.86)*(.8+.19*asphalt),cover*.92);
      }
      if(rain>.5){
        float glare=pow(1.-abs(normalize(vViewPosition).y),4.);
        float stripe=cloud(vec2(edge*2.+asphalt*.21,vUv.y*.131));
        diffuseColor.rgb*=.42+.47*worn;
        totalEmissiveRadiance+=glare*(.4+.6*stripe)*(.23+step(.72,stripe)*.34)*mix(vec3(.61,.74,.91),vec3(.31,.17,.102),night);
      }
      `,
          );
      };
    }
    const mesh = new T.Mesh(geo, mat);
    if (height === 0.052) mesh.name = "pavement";
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

export function grove(scene, trees) {
  const count = trees.length / 3;
  const crowns = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, count < 100 ? 2 : 0),
    new T.MeshLambertMaterial({ flatShading: true }),
    count * 2,
  );
  if (count < 100) {
    const leaves = new T.InstancedMesh(
      new T.IcosahedronGeometry(1, 0),
      new T.MeshLambertMaterial({ flatShading: true }),
      count * 150,
    );
    const twig = new T.Object3D();
    for (let k = 0; k < count * 150; k++) {
      const i = Math.floor(k / 150);
      const h = 3.5 + Math.min(9, trees[i * 3 + 2] * 0.14) + random(i) * 1.9;
      const a = 2 * Math.PI * random(k * 3 + 1),
        t = Math.acos(2 * random(k * 3 + 2) - 1);
      const r = (0.29 + random(k * 3) * 0.054) * h;
      twig.position.set(
        trees[i * 3] / 4 + r * Math.cos(a) * Math.sin(t),
        h * 0.67 + r * 1.15 * Math.cos(t),
        trees[i * 3 + 1] / 4 + r * Math.sin(a) * Math.sin(t),
      );
      twig.scale.set(0.63, 0.94, 0.61).multiplyScalar(0.3 + random(k) * 0.44);
      twig.rotation.set(t, a, k);
      twig.updateMatrix();
      leaves.setMatrixAt(k, twig.matrix);
      leaves.setColorAt(
        k,
        new T.Color().setHSL(
          0.211 + 0.073 * random(i),
          0.39 + 0.21 * random(k * 2),
          0.054 + 0.11 * random(k + 8) + 0.049 * Math.cos(t),
        ),
      );
    }
    leaves.name = "leaves";
    leaves.receiveShadow = leaves.castShadow = true;
    scene.add(leaves);
  }
  const trunks = new T.InstancedMesh(
    new T.CylinderGeometry(0.09, 0.18, 1, 5),
    new T.MeshLambertMaterial({ color: 0x574639 }),
    count,
  );
  const o = new T.Object3D();
  for (let i = 0; i < count; i++) {
    const x = trees[i * 3] / 4,
      z = trees[i * 3 + 1] / 4;
    const height = 3.5 + Math.min(9, trees[i * 3 + 2] * 0.14) + random(i) * 1.9;
    o.position.set(x, height * 0.26, z);
    o.scale.set(1, height * 0.52, 1);
    o.rotation.set(0, 0, 0);
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
    for (let j = 0; j < 2; j++) {
      o.position.set(
        x + (j - 0.5) * height * 0.16,
        height * (j ? 0.73 : 0.61),
        z,
      );
      o.scale.set(0.29, 0.335, 0.26).multiplyScalar(height);
      o.rotation.set(random(i + j) * 0.6, i * 3, 0.33 - j * 0.58);
      o.updateMatrix();
      crowns.setMatrixAt(i * 2 + j, o.matrix);
      crowns.setColorAt(
        i * 2 + j,
        new T.Color().setHSL(
          0.21 + 0.07 * random(i),
          0.34 + 0.21 * random(i * 2),
          0.058 + 0.11 * random(i + 8) + j * 0.042,
        ),
      );
    }
  }
  crowns.name = "leaves";
  for (const mesh of [trunks, crowns]) {
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

export function terrain(scene, { areas, roads, trees }, uniforms) {
  const ground = new T.Mesh(
    new T.PlaneGeometry(24000, 24000),
    new T.MeshLambertMaterial({ color: 0xaaa69a }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.name = "pavement";
  scene.add(ground);
  for (const type of [0, 1]) {
    const sections = [];
    for (const [kind, outline, ...holes] of areas) {
      if (kind !== type) continue;
      const shape = new T.Shape(loop(outline));
      for (const h of holes) shape.holes.push(new T.Path(loop(h)));
      const geo = new T.ShapeGeometry(shape);
      geo.rotateX(Math.PI / 2);
      sections.push(geo);
    }
    const mat = new T.MeshLambertMaterial({
      side: T.DoubleSide,
      color: type ? 0x327a93 : 0x7e9a57,
      polygonOffset: true,
      polygonOffsetFactor: -0.4,
      polygonOffsetUnits: -1,
    });
    if (type)
      mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uniforms);
        s.fragmentShader =
          `uniform vec3 sunDir,horizon;uniform float night;
      ${noise}
      ` +
          s.fragmentShader.replace(
            "#include <color_fragment>",
            `
        vec3 v = inverseTransformDirection(normalize(vViewPosition),viewMatrix);
        vec2 ripple=vUv*vec2(.96,3.);
        float a=cloud(ripple)*.7+cloud(ripple*2.53)*.3;
        float f=pow(1.-abs(v.y),3.);
        diffuseColor.rgb*=.66+.55*a;
        totalEmissiveRadiance+=horizon*(.055+f*.46)+vec3(1.,.86,.58)*pow(max(dot(reflect(-v,normalize(vec3(.02,a*2.+1.,(a-.5)*.36))),sunDir),0.),50.)*(1.-night);
      `,
          );
      };
    if (type) mat.defines = { USE_UV: 1 };
    const mesh = new T.Mesh(mergeGeometries(sections), mat);
    if (!type) {
      mesh.name = "grass";
      mat.defines = { USE_UV: 1 };
      mat.onBeforeCompile = (s) => {
        s.fragmentShader =
          noise +
          s.fragmentShader.replace(
            "#include <color_fragment>",
            `
        float tufts=hash(floor(vUv*17.));
        diffuseColor.rgb*=.71+.24*tufts+.24*cloud(vUv*.39);
       `,
          );
      };
    }
    mesh.position.y = type ? 0.035 : 0.019;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  strips(scene, roads, uniforms);
  grove(scene, trees);
}

// Index the low-altitude footprints once so a walking step only has to check
// the current block. The three custom landmarks have their own ground plans.
export function walkable(blocks) {
  const cells = new Map();
  const index = (x) => Math.floor(x / 80);
  for (const [, , ...ring] of blocks) {
    const vs = loop(ring),
      bounds = new T.Box2().setFromPoints(vs);
    for (let i = index(bounds.min.x); i <= index(bounds.max.x); i++) {
      for (let j = index(bounds.min.y); j <= index(bounds.max.y); j++) {
        const key = i + "," + j;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(vs);
      }
    }
  }
  return (x, z) => {
    if (
      Math.hypot(x, z) < 23 ||
      (Math.abs(x) < 17.1 && z < 35 && z > 18) ||
      Math.hypot(x + 173, z - 96) < 111
    )
      return false;
    const u = (x - 514) * 0.961 - (z + 323) * 0.275,
      v = (x - 514) * 0.275 + (z + 323) * 0.961;
    if (Math.abs(u) < 116 && v > (Math.abs(u) < 46 ? -5.4 : -1.2) && v < 81)
      return false;
    for (const poly of cells.get(index(x) + "," + index(z)) || []) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i],
          b = poly[j];
        if (
          a.y > z !== b.y > z &&
          x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x
        )
          inside = !inside;
      }
      if (inside) return false;
    }
    return true;
  };
}
