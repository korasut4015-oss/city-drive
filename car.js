// A drawn 3D car: x is forward, y up, z sideways, in metres. Panels, glass and lamps are painted by position.
const BODIES = {
  sedan: {
    // x, top, bottom, half width
    body: [[2.27, .60, .27, .56], [2.22, .69, .21, .70], [2.05, .79, .17, .80], [1.7, .88, .17, .855], [1.2, .95, .17, .872], [.85, .99, .17, .875], [0, 1, .17, .875],
      [-1.2, 1.03, .17, .872], [-1.7, 1.06, .18, .855], [-2.05, 1.08, .2, .81], [-2.2, 1.04, .24, .765], [-2.28, .88, .3, .70]],
    // x, roof height, half width at the roof
    cabin: [[1.02, .97, .70], [.65, 1.2, .64], [.25, 1.40, .60], [-.3, 1.467, .59], [-.8, 1.44, .585], [-1.15, 1.36, .58], [-1.55, 1.2, .60], [-1.9, 1.04, .64]],
    rearGlass: -1.08, sideEnd: -1.42
  },
  hatch: {
    body: [[2.27, .60, .27, .56], [2.22, .69, .21, .70], [2.05, .79, .17, .80], [1.7, .88, .17, .855], [1.2, .95, .17, .872], [.85, .99, .17, .875], [0, 1, .17, .875],
      [-1.2, 1.02, .17, .872], [-1.6, 1.02, .18, .855], [-1.88, 1.01, .2, .82], [-2.0, .97, .24, .79], [-2.08, .84, .3, .74]],
    cabin: [[1.02, .97, .70], [.65, 1.2, .64], [.25, 1.40, .60], [-.3, 1.475, .59], [-.9, 1.47, .59], [-1.45, 1.43, .585], [-1.66, 1.33, .60], [-1.82, 1.17, .66], [-1.95, .97, .72]],
    rearGlass: -1.55, sideEnd: -1.58
  }
};
const AXLES = [1.39, -1.20], WHEEL = .315;

function createCar(canvas) {
  const T = THREE, linear = c => new T.Color(c).convertSRGBToLinear(), renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, .1, 200), car = new T.Group();
  scene.add(car);
  const upper = new T.Group(); car.add(upper); // everything that sinks when the car is lowered

  // Studio softboxes, only seen as reflections in the paint
  const studio = new T.Scene(), box = (c, k, w, h, x, y, z) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m);
  };
  studio.background = new T.Color(0x30363c);
  box(0xffffff, 5, 9, 3, 0, 7, 0); box(0xdde9ff, 2.4, 10, 2, 0, 3, 9); box(0xdde9ff, 2.4, 10, 2, 0, 3, -9); box(0xffffff, 1.8, 6, 2.5, -9, 3.5, 0); box(0x08090a, 1, 40, 40, 0, -3, 0);
  scene.environment = new T.PMREMGenerator(renderer).fromScene(studio, .03).texture;
  const sun = new T.DirectionalLight(0xffffff, 1.1); sun.position.set(-3, 7, 4); scene.add(sun);

  const u = { uBrake: { value: 0 }, uRear: { value: 0 }, uSide: { value: 0 }, uEnd: { value: 0 }, uRoof: { value: 0 } };
  const paint = cabin => {
    const m = new T.MeshStandardMaterial({ metalness: .35, roughness: .3, side: T.DoubleSide });
    m.onBeforeCompile = s => {
      for (const k of ['uBrake', 'uRear', 'uSide', 'uEnd', 'uRoof']) s.uniforms[k] = u[k];
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vP; uniform float uBrake, uRear, uSide, uEnd, uRoof;
float line(float d, float w) { return 1. - smoothstep(w * .5, w, abs(d)); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
vec3 glow = vec3(0.); float gloss = 0., z = abs(vP.z), x = vP.x, y = vP.y;
` + (cabin ? `
float edge = mix(.80, .59, clamp((y - 1.) / .42, 0., 1.));
bool front = x > .30 && z < edge - .10 && y > 1.0, rear = x < uRear && z < edge - .12 && y > 1.09;
float roof = x > .25 ? mix(1.40, .97, (x - .25) / .77) : x < uRear ? mix(1.40, 1.04, clamp((uRear - x) / .85, 0., 1.)) : 1.42;
bool side = z > edge - .085 && y < roof - .05 && y > 1.03 && x > uSide && x < .82;
if (front || rear || side) { diffuseColor.rgb = vec3(.012, .016, .02); gloss = 1.; }
else if (uRoof > .5) { diffuseColor.rgb = vec3(.012); gloss = .8; }
if (rear) glow += vec3(.5, 0., 0.) * uBrake * line(y - 1.355, .02) * step(z, .16);
` : `
for (int i = 0; i < 2; i++) { float a = i == 0 ? 1.39 : -1.20; if (z > .45 && distance(vec2(x, y), vec2(a, .325)) < .375) discard; }
float seam = max(max(line(x - .98, .009), line(x + .10, .009)), line(x + 1.02, .009)) * step(.3, y) * step(y, .99) * step(.7, z);
diffuseColor.rgb *= 1. - .8 * seam;
if (y < .27) diffuseColor.rgb = vec3(.02);
// front: lamps, bright bar, grille
if (x > 1.86 && z > .40 && y > .60 + (2.2 - x) * .12 && y < .715 + (2.2 - x) * .26) { diffuseColor.rgb = vec3(.75); glow = vec3(.75, .85, 1.) * .6; gloss = 1.; }
if (x > 2.1 && z < .42 && y > .60 && y < .66) { diffuseColor.rgb = vec3(.02); gloss = 1.; }
if (x > 2.1 && z < .56 && y > .30 && y < .50) diffuseColor.rgb = vec3(.012);
// rear: lamps, plate, lower bumper
if (x < uEnd + .34 && z > .43 && y > .76 && y < .955 && z > .43 + (.955 - y) * .3) {
  diffuseColor.rgb = vec3(.25, .004, .004); gloss = 1.;
  float bar = max(line(y - .80, .028), max(line(y - .915, .028), line(z - .53, .03)));
  glow = vec3(1., .006, .004) * (bar * (.5 + 1.1 * uBrake) + .45 * uBrake);
}
if (x < uEnd + .3 && y < .40) { diffuseColor.rgb = vec3(.018); if (z > .52 && y > .34 && y < .375) glow = vec3(.3, 0., 0.); }
if (x < uEnd + .2 && z < .19 && y > .60 && y < .71) diffuseColor.rgb = vec3(.72);
if (x < uEnd + .25) diffuseColor.rgb *= 1. - .75 * max(line(y - .555, .01) * step(z, .60), line(z - .60, .01) * step(.555, y));
if (z > .7 && (distance(x, -.02 - .0) < .085 || distance(x, -.92) < .085) && abs(y - .875) < .014) diffuseColor.rgb *= .35;
`)).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .06, gloss);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glow;');
    };
    m.customProgramCacheKey = () => cabin ? 'cabin' : 'body';
    return m;
  };
  const skins = [paint(false), paint(true)];

  const smooth = (rows, n) => { // Catmull-Rom through the stations
    const out = [], last = rows.length - 1;
    for (let i = 0; i <= n; i++) {
      const p = i / n * last, k = Math.min(last - 1, Math.floor(p)), t = p - k, at = j => rows[Math.max(0, Math.min(last, j))];
      out.push(rows[0].map((_, c) => { const a = at(k - 1)[c], b = at(k)[c], d = at(k + 1)[c], e = at(k + 2)[c];
        return b + .5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))) }));
    }
    return out;
  };
  function loft(rings, caps) { // each ring runs from the left side over to the right
    const pos = [], idx = [], n = rings[0].length;
    for (const r of rings) for (const p of r) pos.push(...p);
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n) }
    if (caps) for (const r of [rings[0], rings[rings.length - 1]]) {
      const s = pos.length / 3; for (const p of r) pos.push(...p);
      for (let j = 0; j < n >> 1; j++) { const a = s + j, b = s + n - 1 - j; if (b - a > 1) idx.push(a, a + 1, b, a + 1, b - 1, b) }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const mirror = half => half.concat(half.slice(0, -1).reverse().map(p => [p[0], p[1], -p[2]]));
  const shell = new T.Group(); upper.add(shell);

  function setBody(name) {
    const b = BODIES[name] || BODIES.sedan;
    for (const m of shell.children) m.geometry.dispose();
    shell.clear();
    const lower = smooth(b.body, 90), topAt = x => { let r = lower[0]; for (const q of lower) if (Math.abs(q[0] - x) < Math.abs(r[0] - x)) r = q; return r };
    shell.add(new T.Mesh(loft(lower.map(([x, t, bo, w]) => {
      const h = t - bo, s = smooth([[bo, .80], [bo + h * .05, .93], [bo + h * .28, .985], [bo + h * .52, .985], [bo + h * .74, 1], [bo + h * .9, .965], [t - .005, .87], [t + .008, .6], [t + .014, 0]], 26);
      return mirror(s.map(([y, k]) => [x, y, k * w]));
    }), true), skins[0]));
    shell.add(new T.Mesh(loft(smooth(b.cabin, 70).map(([x, h, wr]) => {
      const [, t, , w] = topAt(x), base = Math.min(t - .05, h - .01), wb = w * .925, H = h - base;
      return mirror(smooth([[base, wb], [base + H * .4, wb + (wr - wb) * .42], [base + H * .8, wb + (wr - wb) * .9], [h - .035 * Math.min(1, H * 3), wr * .93], [h - .008, wr * .7], [h, 0]], 22).map(([y, z]) => [x, y, z]));
    })), skins[1]));
    u.uRear.value = b.rearGlass; u.uSide.value = b.sideEnd; u.uEnd.value = b.body[b.body.length - 1][0];
  }

  const std = (color, metalness, roughness) => new T.MeshStandardMaterial({ color: linear(color), metalness, roughness });
  const add = (g, m, x, y, z, parent) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); (parent || car).add(o); return o };
  const black = std(0x08090a, 0, .9), rubber = std(0x101113, 0, .85), alloy = std(0xb9bec4, .9, .3), wheels = [];
  add(new T.BoxGeometry(3.9, .4, 1.1), black, 0, .42, 0, upper);
  for (const x of AXLES) for (const side of [1, -1]) {
    const w = new T.Group(); w.position.set(x, WHEEL, side * .765); car.add(w); wheels.push(w);
    add(new T.CylinderGeometry(WHEEL, WHEEL, .19, 40).rotateX(Math.PI / 2), rubber, 0, 0, 0, w);
    add(new T.TorusGeometry(.215, .014, 8, 40), alloy, 0, 0, side * .098, w);
    add(new T.CircleGeometry(.21, 32).rotateY(side < 0 ? Math.PI : 0), black, 0, 0, side * .0965, w);
    for (let i = 0; i < 5; i++) for (const d of [-.13, .13]) {
      const a = i / 5 * Math.PI * 2 + d;
      add(new T.BoxGeometry(.19, .022, .02), alloy, Math.cos(a) * .115, Math.sin(a) * .115, side * .1, w).rotation.z = a;
    }
    add(new T.CylinderGeometry(.04, .04, .03, 20).rotateX(Math.PI / 2), alloy, 0, 0, side * .1, w);
  }
  const mirrorPaint = std(0xffffff, .35, .3);
  for (const s of [1, -1]) add(new T.SphereGeometry(1, 20, 14).scale(.075, .065, .115), mirrorPaint, .62, 1.06, s * .93, upper);
  add(new T.BoxGeometry(.16, .06, .012), mirrorPaint, -.82, 1.47, 0, upper).rotation.z = -.35;
  const spoiler = add(new T.BoxGeometry(.2, .028, 1), mirrorPaint, 0, 0, 0, upper);

  // The real City RS (see README for credit). Until it has loaded, or if it cannot, the drawn car stands in.
  const real = new T.Group(), realUp = new T.Group(), realWheels = []; let realSpoiler = null, styled = null;
  real.visible = false; real.add(realUp); scene.add(real);
  const roof = { value: 0 }, coat = new T.MeshPhysicalMaterial({ metalness: .3, roughness: .38, clearcoat: 1, clearcoatRoughness: .06, side: T.DoubleSide });
  coat.onBeforeCompile = s => {
    s.uniforms.uRoof = roof;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vN; uniform float uRoof;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (uRoof > .5 && vP.y > 1.2 && (abs(vN.y) > .72 || vP.y > 1.44)) diffuseColor.rgb = vec3(.008);');
  };
  const both = m => { m.side = T.DoubleSide; return m };
  const rubberSide = both(std(0x131416, 0, .85)), rimPaint = both(std(0xc9ced3, .85, .28)), tailLamp = both(std(0x7d0008, .1, .12)), headLamp = both(std(0xf4f8ff, .1, .1));
  tailLamp.emissive = new T.Color(1, 0, .004); headLamp.emissive = new T.Color(.75, .87, 1);
  const PARTS = { paint: coat, mark: both(std(0xc4000f, .2, .3)), spoiler: coat, glass: both(std(0x0b0e11, .2, .05)), black: both(std(0x0c0d0f, .1, .45)), chrome: both(std(0xd6dade, 1, .12)), lamp: headLamp, tail: tailLamp, rim: rimPaint, edge: rubberSide, tyre: rubberSide };
  fetch('city.bin').then(r => { if (!r.ok) throw Error('city.bin ' + r.status); return r.arrayBuffer() }).then(buf => {
    const size = new DataView(buf).getUint32(0, true); let at = 4 + size;
    for (const p of JSON.parse(String.fromCharCode.apply(null, new Uint8Array(buf, 4, size)))) {
      const g = new T.BufferGeometry(), q = new Int16Array(buf, at, p.v * 4), pos = new Float32Array(p.v * 3); at += p.v * 8;
      for (let i = 0; i < p.v; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = q[i * 4 + k] / 8000;
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Int8Array(buf, at, p.v * 4), 4), 3, 0, true)); at += p.v * 4;
      g.setIndex(new T.BufferAttribute(new Uint16Array(buf, at, p.i), 1)); at += (p.i + p.i % 2) * 2;
      const m = new T.Mesh(g, PARTS[p.at ? p.name.slice(0, -2) : p.name]);
      if (p.at) { m.position.set(p.at[0], p.at[1], p.at[2]); real.add(m); realWheels.push(m) } else realUp.add(m);
      if (p.name === 'spoiler') realSpoiler = m;
    }
    reflect(); if (styled) api.style(styled);
  }).catch(e => console.warn('Detailed car unavailable', e));

  // Turntable for the parked car: glossy disc with a lit rim and the car mirrored in it
  const stand = new T.Group(), twins = []; scene.add(stand); let mirrored = null, twinTail = null, twinSpoiler = null;
  const DISC = 2.75, disc = new T.Mesh(new T.CircleGeometry(DISC, 96).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: linear(0x0d0a18), transparent: true, opacity: .8, depthWrite: false }));
  const hole = new T.Mesh(disc.geometry, new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilZPass: T.ReplaceStencilOp }));
  hole.renderOrder = -3; disc.renderOrder = 0; disc.position.y = -.002; stand.add(hole, disc);
  add(new T.CylinderGeometry(DISC, DISC * .985, .11, 96, 1, true), std(0x1d1828, .8, .3), 0, -.06, 0, stand);
  const light = c => new T.MeshBasicMaterial({ color: new T.Color(c), toneMapped: false });
  add(new T.TorusGeometry(DISC, .016, 8, 128).rotateX(Math.PI / 2), light(0xff2a3f), 0, 0, 0, stand);
  const halo = document.createElement('canvas'); halo.width = halo.height = 256;
  const h2 = halo.getContext('2d'), ring = h2.createRadialGradient(128, 128, 0, 128, 128, 128);
  [[0, 0], [.55, 0], [.735, .75], [.80, .28], [1, 0]].forEach(([p, a]) => ring.addColorStop(p, `rgba(255,30,60,${a})`)); h2.fillStyle = ring; h2.fillRect(0, 0, 256, 256);
  const glowRing = add(new T.PlaneGeometry(DISC * 2.7, DISC * 2.7).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(halo), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }), 0, .003, 0, stand);
  glowRing.renderOrder = 1;
  function reflect() {
    const copies = new Map(), twin = m => {
      if (!copies.has(m)) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.color = m.color; c.stencilWrite = true; c.stencilRef = 1; c.stencilFunc = T.EqualStencilFunc; copies.set(m, c) }
      return copies.get(m);
    };
    mirrored = new T.Group(); mirrored.scale.y = -1;
    const upperTwin = new T.Group(); mirrored.add(upperTwin); mirrored.upper = upperTwin;
    for (const [from, to] of [[realUp, upperTwin], [real, mirrored]]) for (const o of from.children) if (o.isMesh) {
      const c = new T.Mesh(o.geometry, twin(o.material)); c.position.copy(o.position); c.renderOrder = -2; to.add(c);
      if (o === realSpoiler) twinSpoiler = c; if (o.material === tailLamp) twinTail = c.material;
    }
    stand.add(mirrored);
  }

  // Ground: soft shadow and lane marks that slide past
  const blob = document.createElement('canvas'); blob.width = blob.height = 128;
  const g2 = blob.getContext('2d'), grad = g2.createRadialGradient(64, 64, 18, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,.9)'); grad.addColorStop(.6, 'rgba(0,0,0,.6)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g2.fillStyle = grad; g2.fillRect(0, 0, 128, 128);
  const shadow = add(new T.PlaneGeometry(5.6, 2.7).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(blob), transparent: true, depthWrite: false }), 0, .004, 0, scene); shadow.renderOrder = 2;
  const marks = [], GAP = 6, COUNT = 12;
  for (let i = 0; i < COUNT; i++) for (const z of [-1.75, 1.75])
    marks.push(add(new T.PlaneGeometry(2.6, .11).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }), i * GAP, .002, z, scene));

  let shape = '', speed = 0, target = 0, brake = 0, braking = false, road = 0, yaw = 2.52, turn = 0, tilt = .17, rest = 0, idle = true, area = null, raf = 0, then = 0, dirty = 2, on = false;
  const DIST = 9, still = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
  function layout(rect) { area = rect; dirty = 2; kick() }
  function render() {
    const W = innerWidth, H = innerHeight, k = Math.min(1.75, devicePixelRatio || 1);
    if (canvas.width !== Math.floor(W * k) || canvas.height !== Math.floor(H * k)) { renderer.setPixelRatio(k); renderer.setSize(W, H, false) }
    if (!area || !area.width) return;
    const yawNow = yaw + turn, si = Math.abs(Math.sin(yawNow)), co = Math.abs(Math.cos(yawNow)), wide = idle ? 6.1 : 1.12 * (4.4 * si + 1.95 * co), tall = idle ? 2.75 : 1.08 * (1.45 + .3 * (4.4 * co + 1.8 * si));
    const focal = Math.min(area.width / wide, area.height / tall) * DIST;
    camera.fov = 2 * Math.atan(H / 2 / focal) * 180 / Math.PI; camera.aspect = W / H;
    camera.position.set(-Math.cos(yawNow) * DIST * .97, .62 + DIST * tilt, Math.sin(yawNow) * DIST * .97); camera.lookAt(0, .55, 0);
    camera.setViewOffset(W, H, W / 2 - area.left - area.width / 2, H / 2 - area.top - area.height / 2, W, H);
    marks.forEach((m, i) => { const x = ((Math.floor(i / 2) * GAP - road) % (COUNT * GAP) + COUNT * GAP) % (COUNT * GAP) - 9; m.position.x = x; m.visible = !idle; m.material.opacity = .6 * Math.max(0, 1 - Math.abs(x) / 20) * Math.max(0, Math.min(1, (x + 5) / 4)) });
    for (const w of wheels) w.rotation.z = -road / WHEEL;
    for (const w of realWheels) w.rotation.z = -road / .305;
    stand.visible = idle; shadow.material.opacity = idle ? .55 : 1; if (mirrored) mirrored.visible = real.visible; if (twinTail) twinTail.emissiveIntensity = .16;
    u.uBrake.value = brake; tailLamp.emissiveIntensity = .16 + .75 * brake; headLamp.emissiveIntensity = .7;
    renderer.render(scene, camera);
  }
  function frame(now) {
    raf = 0;
    if (!on || document.hidden) return;
    if (now - then < 30) return kick(); // about 30 pictures a second is enough and keeps the phone cooler
    const dt = Math.min(.1, (now - then) / 1000); then = now;
    speed += (target - speed) * Math.min(1, dt * 2.5); if (Math.abs(target - speed) < .02) speed = target;
    const b = braking ? 1 : 0, aim = idle ? 2.52 : .5, lean = idle ? .17 : .29, settle = Math.abs(aim - yaw) > .002 || (!idle && Math.abs(turn) > .001);
    brake += (b - brake) * Math.min(1, dt * 12); if (Math.abs(b - brake) < .01) brake = b;
    yaw += (aim - yaw) * Math.min(1, dt * 3.5); tilt += (lean - tilt) * Math.min(1, dt * 3.5);
    if (!idle) turn *= Math.max(0, 1 - dt * 4);
    else if (!still && now > rest) turn += dt * .16; // slow showroom turn
    road = (road + speed * dt) % (COUNT * GAP * WHEEL * 2 * Math.PI * 100);
    render();
    if (speed || brake !== b || settle || (idle && !still) || --dirty > 0) kick();
  }
  function kick() { if (!raf && on) raf = requestAnimationFrame(frame) }
  const api = {
    layout,
    style(s) {
      styled = s; car.visible = !(real.visible = s.body === 'sedan' && !!realSpoiler);
      coat.color.copy(linear(s.color)); roof.value = s.roof === 'black' ? 1 : 0;
      rimPaint.color.copy(linear(s.wheels === 'black' ? 0x1b1d20 : 0xc9ced3)); realUp.position.y = s.height === 'low' ? -.05 : 0;
      if (realSpoiler) realSpoiler.visible = s.spoiler === 'on';
      if (mirrored) { twinSpoiler.visible = realSpoiler.visible; mirrored.upper.position.y = realUp.position.y }
      if (s.body !== shape) setBody(shape = s.body);
      for (const m of skins.concat(mirrorPaint)) m.color.copy(linear(s.color));
      alloy.color.copy(linear(s.wheels === 'black' ? 0x17191b : 0xc9ced3)); alloy.metalness = s.wheels === 'black' ? .4 : .9;
      u.uRoof.value = s.roof === 'black' ? 1 : 0;
      upper.position.y = s.height === 'low' ? -.055 : 0;
      spoiler.visible = s.spoiler === 'on';
      const hatch = s.body === 'hatch';
      spoiler.position.set(hatch ? -1.66 : -2.13, hatch ? 1.425 : 1.115, 0); spoiler.rotation.z = hatch ? .1 : -.3; spoiler.scale.z = hatch ? 1.12 : 1.35;
      dirty = 2; kick();
    },
    drive(v, isBraking, running) { target = v; braking = isBraking; if (idle === running) { turn = Math.atan2(Math.sin(turn), Math.cos(turn)); dirty = 2 } idle = !running; kick() },
    spin(d) { if (idle) { turn += d; rest = performance.now() + 5000; dirty = 2; kick() } },
    show(v) { on = v; canvas.hidden = !v; dirty = 2; if (v) kick() }
  };
  return api;
}
