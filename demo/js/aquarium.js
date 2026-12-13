// Live feed 1: 어항. A public aquarium's big tank seen from low in the dark hall, looking up;
// the water fades out into blue with no back wall, so the tank seems endless.
// Fish are a real scanned model (Barramundi, Microsoft, CC0, Khronos glTF sample set), loaded from the CDN.
// The 12 orange fish follow the hand the lamp's 4 IR sensors see, as on the lamp's LED panel:
// they gather at the glass above the hand, and scatter for 1.1 s when it leaves.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import * as X from './tex.js?v=3';
import { box, mesh, newScene, cctvCam } from './rooms.js?v=3';

const FISH_URL = 'https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/BarramundiFish/glTF-Binary/BarramundiFish.glb';
const PI = Math.PI;
const FISH = 12;                              // as on the lamp
const PLAT = 0.22;                            // viewing platform height; the glass starts here
const TOP = 10, CEIL = 10;                     // glass top (out of frame), hall ceiling
const CX = 2.7, SX = 4.5, SZ = -2.7;          // centre pane half-width; side panes run to (±SX, SZ)
const RW = 6.6, RD = 6.5;                     // hall half-width, hall back wall z

const zFront = (x) => { const a = Math.abs(x); return a < CX ? -1 : -1 - (a - CX) * (1.7 / 1.8); };

// a flat plane standing on the line (x1,z1) → (x2,z2); its face points to the left of that direction
function seg(x1, z1, x2, z2, y0, y1, m) {
  const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
  const o = mesh(new THREE.PlaneGeometry(len, y1 - y0), m, (x1 + x2) / 2, (y0 + y1) / 2, (z1 + z2) / 2, { cast: false, receive: true });
  o.rotation.y = Math.atan2(-dz, dx);
  return o;
}

function rockGeo(r, seed) {
  const g = new THREE.SphereGeometry(r, 14, 9);          // low-poly, as the console could afford
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const k = 1 + 0.25 * Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 + seed * 1.3) + 0.14 * Math.sin(v.z * 7 + v.x * 5 + seed * 2) + 0.07 * Math.sin(v.y * 13 + v.z * 11 + seed)
      + 0.05 * Math.abs(Math.sin(v.x * 21 + v.z * 17 + seed * 4)) + 0.035 * Math.sin(v.y * 31 + v.x * 27 + seed * 5) + 0.02 * Math.sin(v.z * 53 + v.y * 47);
    p.setXYZ(i, v.x * r * k, Math.max(v.y, -0.2) * r * k * 0.6, v.z * r * k);
  }
  g.computeVertexNormals();
  return g;
}



// real photo-scanned surfaces (Poly Haven, CC0), loaded from their CDN and shrunk to PS1 size:
// small textures, nearest-neighbour, no mipmaps, no normal or roughness maps
const PH = (n, m) => `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${n}/${n}_${m}_1k.jpg`;
const TEXSZ = 128;
const phCache = new Map();
function crunch(t) {
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function psTex(name) {
  if (!phCache.has(name)) {
    const c = document.createElement('canvas'); c.width = c.height = TEXSZ;
    const t = crunch(new THREE.CanvasTexture(c));
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => { c.getContext('2d').drawImage(img, 0, 0, TEXSZ, TEXSZ); t.needsUpdate = true; };
    img.src = PH(name, 'diff');
    phCache.set(name, t);
  }
  return phCache.get(name);
}
function photo(name, rx, ry, o = {}) {
  const map = psTex(name).clone(); map.repeat.set(rx, ry);    // shares the canvas; updates when the image arrives
  delete o.normalScale;
  return new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0, ...o });
}

// PS1 rasteriser habits on any built-in material: vertices snap to a coarse screen grid (the wobble),
// and textures are interpolated in screen space, not perspective-correct (the warp).
const SNAP = { value: new THREE.Vector2(160, 120) };
function ps1(m) {
  if (!m || m.isShaderMaterial || m.userData.ps1) return;
  m.userData.ps1 = true;
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r);
    sh.uniforms.uSnap = SNAP;
    sh.vertexShader = 'uniform vec2 uSnap;\nvarying float vPsW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      gl_Position.xy = floor(gl_Position.xy / gl_Position.w * uSnap + 0.5) / uSnap * gl_Position.w;
      vPsW = gl_Position.w;
      #ifdef USE_MAP
      vMapUv *= gl_Position.w;
      #endif`);
    sh.fragmentShader = 'varying float vPsW;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
      vec4 sampledDiffuseColor = texture2D( map, vMapUv / vPsW );
      diffuseColor *= sampledDiffuseColor;
      #endif`);
  };
  m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + 'ps1';
  m.needsUpdate = true;
}

// clean surfaces: flat colour with seams, no noise
const seams = (key, base, line, cols, rows, size = 256) => X.canvasTex(key, size, size, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.strokeStyle = line; g.lineWidth = 2;
  for (let i = 0; i <= cols; i++) { g.beginPath(); g.moveTo(i * w / cols, 0); g.lineTo(i * w / cols, h); g.stroke(); }
  for (let j = 0; j <= rows; j++) { g.beginPath(); g.moveTo(0, j * h / rows); g.lineTo(w, j * h / rows); g.stroke(); }
});

// a pool of light from a ceiling spot with a water-ripple gobo in it
const pool = () => X.canvasTex('aqpool', 256, 256, (g, w, h) => {
  const gr = g.createRadialGradient(128, 128, 20, 128, 128, 126);
  gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = 'rgba(0,0,0,0.55)';
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 34; i++) {
    const x = rnd() * w, y = rnd() * h, r = 10 + rnd() * 26;
    g.beginPath(); g.ellipse(x, y, r, r * (0.6 + rnd() * 0.5), rnd() * 3, 0, PI * 2); g.fill();
  }
}, false);

// side panel with a few lit rows, like an exhibit screen
const panelTex = () => X.canvasTex('aqpanel', 64, 160, (g, w, h) => {
  g.fillStyle = '#050a1e'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = '#1d7f86'; g.fillRect(8, 12 + i * 36, 18, 18);
    g.fillStyle = '#2c5f9a'; g.fillRect(30, 14 + i * 36, 26, 4); g.fillRect(30, 22 + i * 36, 18, 4);
  }
});

// tail wag for every fish: the model is normalised to length 1 with the nose at +z
function wag(m, uTime, amp, freq) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'attribute float aPh;\nuniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
      float tw = smoothstep(0.15, -0.5, transformed.z);
      transformed.x += sin(uTime * ${freq.toFixed(2)} + aPh - transformed.z * 6.0) * ${amp.toFixed(3)} * tw;`);
  };
  m.customProgramCacheKey = () => 'wag' + amp + freq;
  return m;
}

export function createAquarium(ctx) {
  const s = newScene(ctx, 0x0a1c86, 0.045, 0.05);

  // ── the hall ────────────────────────────────────────────
  const navy = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const floorM = photo('concrete_floor_worn_001', 4, 3, { color: 0x3a4a9a, roughness: 0.6, normalScale: new THREE.Vector2(0.6, 0.6) });
  const fl = mesh(new THREE.PlaneGeometry(RW * 2, RD - SZ), floorM, 0, 0, (RD + SZ) / 2, { cast: false });
  fl.rotation.x = -PI / 2; s.add(fl);
  const wallM = photo('plastered_wall_04', 2, 2, { color: 0x2a3a9a }), darkM = photo('plastered_wall_04', 4, 2, { color: 0x141c60 }), trimM = navy(0x070b26, 0.5);
  s.add(seg(-RW, SZ, -SX, SZ, 0, CEIL, wallM), seg(SX, SZ, RW, SZ, 0, CEIL, wallM));
  s.add(seg(-RW, RD, -RW, SZ, 0, CEIL, wallM), seg(RW, SZ, RW, RD, 0, CEIL, wallM), seg(RW, RD, -RW, RD, 0, CEIL, darkM));
  const ceil = mesh(new THREE.PlaneGeometry(RW * 2, RD - SZ), darkM, 0, CEIL, (RD + SZ) / 2, { cast: false });
  ceil.rotation.x = PI / 2; s.add(ceil);

  // raised viewing platform that follows the glass
  const platShape = new THREE.Shape([
    new THREE.Vector2(-SX - 0.2, -SZ), new THREE.Vector2(-SX + 0.4, 1.4), new THREE.Vector2(-CX - 0.3, 2.4), new THREE.Vector2(CX + 0.3, 2.4),
    new THREE.Vector2(SX - 0.4, 1.4), new THREE.Vector2(SX + 0.2, -SZ), new THREE.Vector2(SX, -SZ), new THREE.Vector2(CX, 1), new THREE.Vector2(-CX, 1), new THREE.Vector2(-SX, -SZ),
  ]);
  const platG = new THREE.ExtrudeGeometry(platShape, { depth: PLAT, bevelEnabled: false });
  platG.rotateX(-PI / 2);
  const platM = photo('painted_concrete', 1, 1, { color: 0x5a6ac8 });
  { const uv = platG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, uv.getY(i) * 0.4); }
  s.add(mesh(platG, platM, 0, 0, 0, { cast: false }));
  const poolM = new THREE.MeshBasicMaterial({ map: pool(), color: 0x6f88e0, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const [x, z, w, d, r] of [[-2.3, 0.45, 2.3, 1.5, 0.1], [0, 0.35, 2.4, 1.5, -0.05], [2.3, 0.45, 2.3, 1.5, -0.1], [-3.9, -0.6, 1.4, 1.0, 0.7], [3.9, -0.6, 1.4, 1.0, -0.7]]) {
    const o = mesh(new THREE.PlaneGeometry(w, d), poolM, x, PLAT + 0.006, z, { cast: false, receive: false });
    o.rotation.set(-PI / 2, 0, r); s.add(o);
  }

  // counters either side of the tank with exhibit panels
  for (const sx of [-1, 1]) {
    s.add(box(RW - SX, 1.5, 3.0, wallM, sx * (SX + RW) / 2, 0.75, SZ + 1.5, { cast: false }));
    s.add(box(RW - SX + 0.08, 0.06, 3.08, trimM, sx * (SX + RW) / 2, 1.53, SZ + 1.5, { cast: false }));
    s.add(mesh(new THREE.PlaneGeometry(0.26, 0.62), new THREE.MeshBasicMaterial({ map: panelTex(), color: 0x8fb0ff }), sx * (SX + 0.8), 0.85, SZ + 3.01, { cast: false, receive: false }));
  }

  // stanchions with chain at the platform corners, handrails down the sides
  const chrome = new THREE.MeshStandardMaterial({ color: 0x8c9ad0, roughness: 0.3, metalness: 1 });
  const chainM = new THREE.MeshStandardMaterial({ color: 0x1a2050, roughness: 0.5, metalness: 0.6 });
  const posts = [[-SX - 0.9, 0.4], [-SX + 0.2, 1.25], [SX - 0.2, 1.25], [SX + 0.9, 0.4]];
  for (const [x, z] of posts) {
    s.add(mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.03, 24), chrome, x, 0.015, z));
    s.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 12), chrome, x, 0.49, z));
    s.add(mesh(new THREE.SphereGeometry(0.045, 16, 10), chrome, x, 0.98, z));
  }
  for (const [a, b] of [[0, 1], [2, 3]]) {
    const [x1, z1] = posts[a], [x2, z2] = posts[b], pts = [];
    for (let k = 0; k <= 16; k++) { const u = k / 16; pts.push(new THREE.Vector3(x1 + (x2 - x1) * u, 0.9 - Math.sin(PI * u) * 0.2, z1 + (z2 - z1) * u)); }
    s.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.014, 6), chainM, 0, 0, 0));
  }
  for (const sx of [-1, 1]) {
    const rail = new THREE.CatmullRomCurve3([new THREE.Vector3(sx * (SX + 0.35), 1.6, SZ + 2.9), new THREE.Vector3(sx * (SX + 0.4), 1.55, SZ + 3.2), new THREE.Vector3(sx * (SX + 0.6), 0.95, 2.4)]);
    s.add(mesh(new THREE.TubeGeometry(rail, 20, 0.022, 8), chrome, 0, 0, 0));
  }

  // ── the tank ────────────────────────────────────────────
  const panes = [[-SX, SZ, -CX, -1], [-CX, -1, CX, -1], [CX, -1, SX, SZ]];
  const glassM = new THREE.MeshBasicMaterial({ color: 0x8fb4ff, transparent: true, opacity: 0.035, depthWrite: false, side: THREE.DoubleSide });
  for (const [a, b, c, d] of panes) {
    s.add(seg(a, b, c, d, PLAT, TOP, glassM));
    s.add(seg(a, b, c, d, PLAT, PLAT + 0.05, trimM));
    s.add(seg(a, b + 0.002, c, d + 0.002, PLAT + 0.05, PLAT + 0.09, new THREE.MeshBasicMaterial({ color: 0x2f8ac0 })));
  }
  for (const [x, z] of [[-SX, SZ], [-CX, -1], [CX, -1], [SX, SZ]]) s.add(box(0.06, TOP - PLAT, 0.06, trimM, x, (TOP + PLAT) / 2, z, { cast: false }));
  // the tank's side walls run back and disappear into the water
  const tankWallM = photo('rock_boulder_dry', 8, 2, { color: 0x1c2c90 });
  s.add(seg(-SX, -40, -SX, SZ, PLAT, TOP, tankWallM), seg(SX, SZ, SX, -40, PLAT, TOP, tankWallM));

  // far backdrop: the water's own glow, brighter up where the light comes in
  s.add(mesh(new THREE.PlaneGeometry(90, 50), new THREE.MeshBasicMaterial({ map: X.vGradient('aqdeep', '#1d8fd8', '#0a1c86'), fog: false }), 0, 12, -42, { cast: false, receive: false }));

  // sand that fades into the blue, a few dark rocks low down
  const sg = new THREE.PlaneGeometry(SX * 2, 40, 60, 120);
  sg.rotateX(-PI / 2);
  { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, Math.sin(x * 1.8 + Math.sin(z * 0.6) * 2) * 0.03 + Math.sin(x * 0.5 - z * 0.7) * 0.14); } sg.computeVertexNormals(); }
  s.add(mesh(sg, photo('aerial_beach_01', 4, 16, { color: 0x8a96d8 }), 0, PLAT, -21, { cast: false }));
  const rockM = photo('rock_boulder_dry', 2, 1, { color: 0x4a5aa8, normalScale: new THREE.Vector2(1.4, 1.4) });
  for (const [x, z, r, sd] of [[-2.9, -4.2, 1.0, 1], [-1.8, -3.4, 0.55, 2], [0.2, -6.5, 1.3, 3], [1.1, -4.0, 0.45, 4], [3.1, -5.2, 1.1, 5], [2.2, -3.2, 0.4, 6], [-3.6, -9, 1.6, 7], [3.4, -11, 1.8, 8]]) {
    const rk = mesh(rockGeo(r, sd), rockM, x, PLAT + 0.02, z);
    rk.rotation.y = sd; s.add(rk);
  }
  const causFloor = X.causticMaterial(0x6fb8ff, 0.28, 5);
  const cf = mesh(new THREE.PlaneGeometry(SX * 2, 10), causFloor, 0, PLAT + 0.16, -6, { cast: false, receive: false });
  cf.rotation.x = -PI / 2; s.add(cf);

  // light coming down from the surface, teal at the top of the glass
  const shaftTex = X.canvasTex('aqshaft2', 128, 256, (g, w, h) => {
    for (let i = 0; i < 9; i++) {
      const cx = w * (0.1 + Math.random() * 0.8), bw2 = w * (0.03 + Math.random() * 0.09);
      const gr = g.createLinearGradient(cx - bw2, 0, cx + bw2, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${0.25 + Math.random() * 0.4})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(cx - bw2, 0, bw2 * 2, h);
    }
    g.globalCompositeOperation = 'destination-in';
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.6, 'rgba(0,0,0,0.3)'); v.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
  }, false);
  const camPos = new THREE.Vector3(0.55, 1.05, 4.8);
  const shafts = [];
  for (const [x, z, w, tilt, ph] of [[-0.3, -3.0, 3.2, 0.04, 0], [0.8, -5.5, 3.0, 0.08, 1.7], [-1.6, -7.5, 3.5, 0.05, 3.1], [1.9, -9.5, 3.4, 0.1, 4.4], [0.2, -13, 5, 0.06, 5.2]]) {
    const m = new THREE.MeshBasicMaterial({ map: shaftTex, color: 0x2fe0d8, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const o = mesh(new THREE.PlaneGeometry(w, 8), m, x, 5.6, z, { cast: false, receive: false });
    o.rotation.y = Math.atan2(camPos.x - x, camPos.z - z); o.rotation.z = tilt;
    shafts.push({ m, ph }); s.add(o);
  }

  // fine particles drifting in the water
  const SNOW = 140, snowP = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) snowP.set([(Math.random() - 0.5) * SX * 2, PLAT + Math.random() * 6, -1.3 - Math.random() * 12], i * 3);
  const snowG = new THREE.BufferGeometry(); snowG.setAttribute('position', new THREE.BufferAttribute(snowP, 3));
  const snow = new THREE.Points(snowG, new THREE.PointsMaterial({ color: 0xa8c8ff, size: 0.012, transparent: true, opacity: 0.3, depthWrite: false }));
  snow.frustumCulled = false; s.add(snow);

  // ── light ───────────────────────────────────────────────
  const sun = new THREE.SpotLight(0x8fe6ff, 2.0, 0, 0.55, 0.7, 0);
  sun.position.set(0.5, 18, -5); sun.target.position.set(0, 0, -4.5);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.camera.near = 8; sun.shadow.camera.far = 24;
  s.add(sun, sun.target);
  const out = new THREE.RectAreaLight(0x3a5cff, 3.2, CX * 2, 5);
  out.position.set(0, PLAT + 2.5, -0.95); out.lookAt(0, PLAT + 2.5, 5); s.add(out);
  // ceiling spots: soft pools of light on the platform
  for (const x of [-2.3, 0, 2.3]) {
    const sp = new THREE.SpotLight(0xa8bcff, 2.6, 0, 0.2, 0.9, 0);
    sp.position.set(x, CEIL - 0.05, 0.4); sp.target.position.set(x * 1.1, 0, 0.2);
    s.add(sp, sp.target);
  }
  s.add(new THREE.HemisphereLight(0x3050d0, 0x060a28, 0.9));

  // ── fish (added once the model arrives) ────────────────
  const uTime = { value: 0 };
  let heroes = null, school = null, big = null;
  const BX = SX - 0.5, BY0 = PLAT + 0.45, BY1 = 5.6, BZ0 = -9;
  const fishes = Array.from({ length: FISH }, () => ({
    pos: new THREE.Vector3((Math.random() - 0.5) * 2 * (CX - 0.5), BY0 + Math.random() * 2.4, -1.8 - Math.random() * 3),
    vel: new THREE.Vector3(), wander: new THREE.Vector3(), q: new THREE.Quaternion(),
    off: new THREE.Vector3((Math.random() - 0.5) * 1.8, (Math.random() - 0.4) * 1.0, -Math.random() * 0.4),
    cruise: 0.3 + Math.random() * 0.2, len: 0.48 + Math.random() * 0.14, mill: Math.random() * 6.3,
  }));
  const newWander = (f) => f.wander.set((Math.random() - 0.5) * 2 * (CX + 0.6), BY0 + Math.random() * 3.2, -1.8 - Math.random() * 5);
  fishes.forEach(newWander);

  const NB = 160;
  const shoal = Array.from({ length: NB }, () => { const r = 0.3 + Math.pow(Math.random(), 0.5) * 1.1; return { r, a: Math.random() * PI * 2, h: (Math.random() - 0.5) * 2 * Math.sqrt(Math.max(0.05, 1 - (r / 1.45) ** 2)) * 0.9, ph: Math.random() * 6, k: 0.17 + Math.random() * 0.05 }; });
  const ballC = new THREE.Vector3(1.6, 3.6, -5.5), ballGoal = ballC.clone();
  let ballSquash = 1;
  const cruisers = [{ r: 3.2, rz: 1.8, y: 2.6, c: -7, sp: 0.07, ph: 0, len: 1.6 }, { r: 2.6, rz: 1.4, y: 4.4, c: -8.5, sp: -0.055, ph: 2.5, len: 1.3 }, { r: 3.6, rz: 2.2, y: 1.6, c: -10, sp: 0.045, ph: 4.4, len: 1.9 }];

  const fishInfo = {};
  new GLTFLoader().load(FISH_URL, (gltf) => {
    let src = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
    if (!src) return;
    const geo = src.geometry.clone().applyMatrix4(src.matrixWorld);
    geo.computeBoundingBox();
    const size = new THREE.Vector3(), mid = new THREE.Vector3();
    geo.boundingBox.getSize(size); geo.boundingBox.getCenter(mid);
    fishInfo.size = size.toArray();
    geo.translate(-mid.x, -mid.y, -mid.z);
    // long axis → z
    if (size.x >= size.y && size.x >= size.z) geo.rotateY(PI / 2);
    else if (size.y >= size.x && size.y >= size.z) geo.rotateX(PI / 2);
    geo.rotateY(PI);                                    // the model's nose is at its −z end
    geo.computeBoundingBox();
    const L = geo.boundingBox.max.z - geo.boundingBox.min.z;
    geo.scale(1 / L, 1 / L, 1 / L);

    const base = src.material;
    let fishTex = null;
    if (base.map && base.map.image) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      c.getContext('2d').drawImage(base.map.image, 0, 0, 128, 128);
      fishTex = crunch(new THREE.CanvasTexture(c)); fishTex.flipY = base.map.flipY;
      fishTex.wrapS = fishTex.wrapT = THREE.ClampToEdgeWrapping;
    }
    const mk = (count, tweak, amp, freq) => {
      const m = wag(base.clone(), uTime, amp, freq);
      m.transparent = false; m.opacity = 1; m.alphaTest = 0; m.depthWrite = true; m.alphaMap = null;
      m.normalMap = null; m.roughnessMap = null; m.metalnessMap = null; m.metalness = 0; m.roughness = 1;
      if (fishTex) { m.map = fishTex; }
      tweak(m);
      const g = geo.clone();
      g.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(count).map(() => Math.random() * 6.3), 1));
      if (m.emissiveMap) m.emissiveMap = m.map;
      ps1(m);
      const im = new THREE.InstancedMesh(g, m, count);
      im.castShadow = true; im.frustumCulled = false;
      s.add(im);
      return im;
    };
    heroes = mk(FISH, (m) => { m.color = new THREE.Color(1.0, 0.55, 0.12); m.emissive = new THREE.Color(0xff6a00); m.emissiveMap = m.map; m.emissiveIntensity = 1.05; }, 0.07, 9);
    school = mk(NB, (m) => { m.color = new THREE.Color(0.75, 0.82, 0.95); m.metalness = 0.35; m.roughness = 0.4; }, 0.08, 15);
    big = mk(cruisers.length, (m) => { m.color = new THREE.Color(0.6, 0.66, 0.78); }, 0.05, 3);
    fishInfo.loaded = true;
  }, undefined, (e) => { fishInfo.error = String(e); });

  const target = new THREE.Vector3(), des = new THREE.Vector3(), push = new THREE.Vector3(), dummy = new THREE.Object3D(), m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  let lastSeen = -99, hadTarget = false;

  s.traverse((o) => { if (o.material) [].concat(o.material).forEach(ps1); });

  const camera = cctvCam(60, camPos.toArray(), [0, 2.85, -2.5], { zoom: 57, zoomLook: [0.1, 2.0, -2.0] });

  return {
    scene: s, camera, exposure: 1.05, fishInfo, lowH: 240, clean: 0.55,
    update(dt, t, inp, focused) {
      dt = Math.min(dt, 0.05);
      uTime.value = t;
      causFloor.uniforms.uTime.value = t;
      shafts.forEach((sh) => { sh.m.opacity = 0.24 + 0.12 * Math.sin(t * 0.4 + sh.ph) + 0.05 * Math.sin(t * 1.3 + sh.ph * 2); });

      // sensors → a point at the centre pane at eye height, left to right seen from the hall
      let sum = 0, n = 0;
      inp.ir.forEach((v, i) => { if (v) { sum += i; n++; } });
      if (n) { target.set(-1.9 + (sum / n) / 3 * 3.8, PLAT + 1.25, -1.7); lastSeen = t; hadTarget = true; }
      const gathering = n > 0;
      const scattering = !gathering && hadTarget && t - lastSeen < 1.1;

      for (const f of fishes) {
        let max = f.cruise, rate = 1.2;
        if (gathering) {
          des.copy(target).add(f.off).sub(f.pos);
          const d = des.length();
          max = 1.5 * Math.min(1, d / 0.5); rate = 3.0;
          if (d < 0.6) { des.x += Math.sin(t * 0.7 + f.mill) * 0.5; des.z += Math.cos(t * 0.5 + f.mill) * 0.12; max = Math.max(max, 0.35); }
        } else if (scattering) {
          des.copy(f.pos).sub(target); des.y += 0.3; des.z -= 0.8;
          max = 2.4; rate = 4;
        } else {
          if (f.pos.distanceTo(f.wander) < 0.4 || Math.random() < dt * 0.1) newWander(f);
          des.copy(f.wander).sub(f.pos);
        }
        if (des.lengthSq() > 1e-8) des.setLength(max); else des.set(0, 0, 0);
        for (const o of fishes) {
          if (o === f) continue;
          push.copy(f.pos).sub(o.pos);
          const d = push.length();
          if (d < 0.5 && d > 1e-5) des.addScaledVector(push, (0.5 - d) * 4 / d);
        }
        const zf = zFront(f.pos.x) - 0.35;
        if (f.pos.x > BX) des.x -= 0.6; if (f.pos.x < -BX) des.x += 0.6;
        if (f.pos.y > BY1) des.y -= 0.5; if (f.pos.y < BY0) des.y += 0.5;
        if (f.pos.z > zf) des.z -= 0.8; if (f.pos.z < BZ0) des.z += 0.5;
        const hzD = Math.hypot(des.x, des.z);
        des.y = THREE.MathUtils.clamp(des.y, -0.45 * hzD - 0.1, 0.45 * hzD + 0.1);
        f.vel.lerp(des, 1 - Math.exp(-dt * rate));
        f.pos.addScaledVector(f.vel, dt);
        f.pos.x = THREE.MathUtils.clamp(f.pos.x, -BX - 0.1, BX + 0.1);
        f.pos.y = THREE.MathUtils.clamp(f.pos.y, BY0 - 0.1, BY1 + 0.1);
        f.pos.z = THREE.MathUtils.clamp(f.pos.z, BZ0 - 0.1, zf + 0.15);
        const hz = Math.hypot(f.vel.x, f.vel.z);
        if (hz > 0.01) {
          dummy.position.copy(f.pos);
          dummy.lookAt(f.pos.x + f.vel.x, f.pos.y + THREE.MathUtils.clamp(f.vel.y, -0.35 * hz, 0.35 * hz), f.pos.z + f.vel.z);
          f.q.slerp(dummy.quaternion, 1 - Math.exp(-dt * 4));
        }
      }
      if (heroes) {
        fishes.forEach((f, i) => heroes.setMatrixAt(i, m4.compose(f.pos, f.q, sc.setScalar(f.len))));
        heroes.instanceMatrix.needsUpdate = true;
      }

      // silver shoal: circles slowly; with a hand present it comes forward above the orange fish
      if (gathering) ballGoal.set(target.x * 0.5, 3.2, -3.4);
      else if (Math.random() < dt * 0.05 || ballGoal.distanceTo(ballC) < 0.2) ballGoal.set((Math.random() - 0.5) * 4, 3.0 + Math.random() * 1.8, -4.5 - Math.random() * 3);
      ballC.lerp(ballGoal, 1 - Math.exp(-dt * (gathering ? 0.8 : 0.22)));
      ballSquash += ((gathering ? 0.75 : 1) - ballSquash) * (1 - Math.exp(-dt * 1.5));
      if (school) {
        for (let i = 0; i < NB; i++) {
          const b = shoal[i], r = b.r * ballSquash;
          b.a += dt * (0.9 / b.r);
          p.set(ballC.x + Math.cos(b.a) * r, ballC.y + b.h * ballSquash + Math.sin(b.a * 2 + b.ph) * 0.06, ballC.z + Math.sin(b.a) * r * 0.8);
          dummy.position.copy(p);
          dummy.lookAt(p.x - Math.sin(b.a), p.y + Math.cos(b.a * 2 + b.ph) * 0.1, p.z + Math.cos(b.a) * 0.8);
          school.setMatrixAt(i, m4.compose(p, dummy.quaternion, sc.setScalar(b.k)));
        }
        school.instanceMatrix.needsUpdate = true;
      }

      // three big fish on slow loops further back
      if (big) {
        cruisers.forEach((c, i) => {
          const a = t * c.sp + c.ph, dir = Math.sign(c.sp);
          p.set(Math.cos(a) * c.r, c.y + Math.sin(a * 1.7) * 0.3, c.c + Math.sin(a) * c.rz);
          dummy.position.copy(p);
          dummy.lookAt(p.x - Math.sin(a) * c.r * dir, p.y, p.z + Math.cos(a) * c.rz * dir);
          big.setMatrixAt(i, m4.compose(p, dummy.quaternion, sc.setScalar(c.len)));
        });
        big.instanceMatrix.needsUpdate = true;
      }

      const sp2 = snowG.attributes.position;
      for (let i = 0; i < SNOW; i++) {
        let y = sp2.getY(i) - dt * 0.03;
        if (y < PLAT) y = PLAT + 6;
        sp2.setXY(i, sp2.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.02, y);
      }
      sp2.needsUpdate = true;

      camera.userData.step(dt, t, focused);
    },
    get busy() { return false; },
  };
}
