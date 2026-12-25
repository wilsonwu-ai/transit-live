import * as T from "three";

export const skies = {
  summer: "Summer",
  spring: "Spring",
  fall: "Autumn",
  snow: "Winter",
  rain: "Rain",
};
export function climate(scene, light) {
  const leaves = [],
    ground = [];
  scene.traverse((m) => {
    if (m.name === "leaves") leaves.push([m, m.instanceColor.array.slice()]);
    if (m.name === "pavement" || m.name === "grass")
      ground.push([m, m.material.color.clone()]);
  });
  const color = new T.Color();
  function particles(rain) {
    const g = new T.BufferGeometry();
    const count = rain ? 2800 : 1800;
    const p = new Float32Array(count * (rain ? 6 : 3));
    for (let i = 0; i < count; i++) {
      const k = i * (rain ? 6 : 3);
      p[k] = Math.random() * 46 - 23;
      p[k + 1] = Math.random() * 22;
      p[k + 2] = Math.random() * 46 - 23;
      if (rain) {
        p[k + 3] = p[k] + 0.053;
        p[k + 4] = p[k + 1] + 0.46;
        p[k + 5] = p[k + 2];
      }
    }
    g.setAttribute("position", new T.BufferAttribute(p, 3));
    const opts = {
      color: rain ? 0xb4cfea : 0xffffff,
      transparent: true,
      opacity: rain ? 0.38 : 0.83,
      depthWrite: false,
    };
    const m = rain
      ? new T.LineSegments(g, new T.LineBasicMaterial(opts))
      : new T.Points(g, new T.PointsMaterial({ ...opts, size: 0.049 }));
    const time = { value: 0 };
    m.material.onBeforeCompile = (s) => {
      s.uniforms.time = time;
      s.vertexShader =
        "uniform float time;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          `
      vec3 transformed=position;
      transformed.y=mod(position.y-time*${rain ? "15." : "1.9"},22.)-6.;
      transformed.x+=sin(time*.76+position.z)*.54;
      transformed.xz=mod(transformed.xz-cameraPosition.xz+23.,46.)-23.+cameraPosition.xz;
      transformed.y+=cameraPosition.y;
    `,
        );
    };
    m.frustumCulled = false;
    m.visible = false;
    scene.add(m);
    return { m, time };
  }
  const rain = particles(true),
    snow = particles(false);
  let current = "summer";
  function set(key) {
    current = key;
    light.uniforms.snow.value = +(key === "snow");
    light.uniforms.rain.value = +(key === "rain");
    rain.m.visible = key === "rain";
    snow.m.visible = key === "snow";
    for (const [m, source] of leaves) {
      const a = m.instanceColor.array;
      a.set(source);
      if (key === "fall" || key === "spring" || key === "snow")
        for (let i = 0; i < m.count; i++) {
          const k = i * 3,
            seed = (Math.floor(i / 2) * 0.618) % 1;
          if (key === "snow")
            color.set(0xd8e1ea).multiplyScalar(0.46 + a[k + 1] * 2);
          else if (key === "fall")
            color.setHSL(0.018 + 0.104 * seed, 0.84, 0.155 + a[k + 1] * 1.6);
          else if (seed < 0.27) color.setHSL(0.958, 0.45, 0.61 + a[k + 1]);
          else color.setHSL(0.21, 0.6, 0.19 + a[k + 1]);
          color.toArray(a, k);
        }
      m.instanceColor.needsUpdate = true;
    }
    for (const [m, original] of ground) {
      m.material.color.copy(original);
      if (key === "snow") m.material.color.set(0xd8e2ec);
      if (key === "fall" && m.name === "grass") m.material.color.set(0xa09855);
      if (key === "rain") m.material.color.multiplyScalar(0.62);
    }
  }
  return {
    set,
    tick(t) {
      rain.time.value = snow.time.value = t * 0.001;
      return current === "rain" || current === "snow";
    },
  };
}
