// Live feed 1: 어항. A public aquarium's big tank seen from low in the dark hall, looking up;
// the water fades out into blue with no back wall, so the tank seems endless.
// Fish are a real scanned model (Barramundi, Microsoft, CC0, Khronos glTF sample set), loaded from the CDN.
// The 12 orange fish follow the hand the lamp's 4 IR sensors see, as on the lamp's LED panel:
// they gather at the glass above the hand, and scatter for 1.1 s when it leaves.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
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
  const g = new THREE.SphereGeometry(r, 72, 40);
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



// real photo-scanned surfaces (Poly Haven, CC0), loaded from their CDN
const PH = (n, m) => `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${n}/${n}_${m}_1k.jpg`;
const texLoader = new THREE.TextureLoader();
const phCache = new Map();
function photo(name, rx, ry, o = {}) {
  const load = (m, srgb) => {
    const key = name + m;
    if (!phCache.has(key)) {
      const t = texLoader.load(PH(name, m));
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      phCache.set(key, t);
    }
    const c = phCache.get(key).clone(); c.repeat.set(rx, ry);   // shares the image; updates when it arrives
    return c;
  };
  return new THREE.MeshStandardMaterial({ map: load('diff', true), normalMap: load('nor_gl', false), roughnessMap: load('rough', false), ...o });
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
  const s = newScene(ctx, 0x1a6688, 0.034, 0.15);

  // ── the hall ────────────────────────────────────────────
  const navy = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const floorM = photo('concrete_floor_worn_001', 4, 3, { color: 0x5e7e8c, roughness: 0.5, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.7 });
  const fl = mesh(new THREE.PlaneGeometry(RW * 2, RD - SZ), floorM, 0, 0, (RD + SZ) / 2, { cast: false });
  fl.rotation.x = -PI / 2; fl.position.y = 0.004; s.add(fl);
  // a real mirror under the semi-transparent floor: the tank's glow reflects in the polished concrete
  const refl = new Reflector(new THREE.PlaneGeometry(RW * 2, RD - SZ), { textureWidth: 1024, textureHeight: 1024, color: 0x8fa8b4, clipBias: 0.003 });
  refl.rotation.x = -PI / 2; refl.position.set(0, 0, (RD + SZ) / 2); s.add(refl);
  const wallM = photo('plastered_wall_04', 2, 2, { color: 0x3e6474 }), darkM = photo('plastered_wall_04', 4, 2, { color: 0x1e3640 }), trimM = navy(0x7f98a2, 0.45);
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
  const platM = photo('concrete_floor_worn_001', 1, 1, { color: 0x7896a2 });
  { const uv = platG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, uv.getY(i) * 0.4); }
  s.add(mesh(platG, platM, 0, 0, 0, { cast: false }));
  const poolM = new THREE.MeshBasicMaterial({ map: pool(), color: 0xbfeeff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const [x, z, w, d, r] of [[-2.3, 0.45, 2.3, 1.5, 0.1], [0, 0.35, 2.4, 1.5, -0.05], [2.3, 0.45, 2.3, 1.5, -0.1], [-3.9, -0.6, 1.4, 1.0, 0.7], [3.9, -0.6, 1.4, 1.0, -0.7]]) {
    const o = mesh(new THREE.PlaneGeometry(w, d), poolM, x, 0.012, z, { cast: false, receive: false });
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
  const tankWallM = photo('rock_boulder_dry', 8, 2, { color: 0x4a9ab8 });
  s.add(seg(-SX, -40, -SX, SZ, PLAT, TOP, tankWallM), seg(SX, SZ, SX, -40, PLAT, TOP, tankWallM));

  // far backdrop: the water's own glow, brighter up where the light comes in
  s.add(mesh(new THREE.PlaneGeometry(90, 50), new THREE.MeshBasicMaterial({ map: X.vGradient('aqairy', '#9cecf0', '#1f86b8'), fog: false }), 0, 12, -42, { cast: false, receive: false }));

  // sand that fades into the blue, a few dark rocks low down
  const sg = new THREE.PlaneGeometry(SX * 2, 40, 60, 120);
  sg.rotateX(-PI / 2);
  { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, Math.sin(x * 1.8 + Math.sin(z * 0.6) * 2) * 0.03 + Math.sin(x * 0.5 - z * 0.7) * 0.14); } sg.computeVertexNormals(); }
  s.add(mesh(sg, photo('coast_sand_01', 6, 24, { color: 0xdce8ea }), 0, PLAT, -21, { cast: false }));
  const rockM = photo('rock_boulder_dry', 2, 1, { color: 0x6a8894, normalScale: new THREE.Vector2(1.4, 1.4) });
  for (const [x, z, r, sd] of [[-2.9, -4.2, 1.0, 1], [-1.8, -3.4, 0.55, 2], [0.2, -6.5, 1.3, 3], [1.1, -4.0, 0.45, 4], [3.1, -5.2, 1.1, 5], [2.2, -3.2, 0.4, 6], [-3.6, -9, 1.6, 7], [3.4, -11, 1.8, 8]]) {
    const rk = mesh(rockGeo(r, sd), rockM, x, PLAT + 0.02, z);
    rk.rotation.y = sd; s.add(rk);
  }
  // ── plants: tall kelp that sways (Mohabins "Seaweed", CC0) and low coral clumps (MiniPoly "Coral Reef Set", CC0), via poly.pizza
  const KELP_URL = 'https://static.poly.pizza/4286d87e-1ebd-45d5-9863-cc39d845799a.glb';
  const CORAL_URL = 'https://static.poly.pizza/82f664e7-bfae-4e17-a85c-c352db1a9b16.glb';
  const uSway = { value: 0 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const plantSpots = (n, front) => Array.from({ length: n }, () => {
    const side = Math.random() < 0.5 ? -1 : 1;
    return Math.random() < front ? [side * rnd(1.8, SX - 0.3), rnd(-5.5, -2.3)] : [rnd(-SX + 0.3, SX - 0.3), rnd(-14, -5.5)];
  });
  const upright = (g) => { g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(new THREE.Vector3()); g.translate(-c.x, -b.min.y, -c.z); g.computeBoundingBox(); const h = g.boundingBox.max.y; g.scale(1 / h, 1 / h, 1 / h); return g; };
  const placeAll = (geo, mat, spots, size) => {
    const im = new THREE.InstancedMesh(geo, mat, spots.length); const o = new THREE.Object3D();
    spots.forEach(([x, z], i) => { const h = size(); o.position.set(x, PLAT - 0.02, z); o.rotation.set(0, Math.random() * PI * 2, 0); o.scale.set(h * rnd(0.8, 1.2), h, h * rnd(0.8, 1.2)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = true; im.frustumCulled = false; s.add(im); return im;
  };
  const pl = new GLTFLoader();
  pl.load(KELP_URL, (g) => {
    g.scene.updateMatrixWorld(true); let src = null; g.scene.traverse((o) => { if (o.isMesh && !src) src = o; }); if (!src) return;
    const geo = upright(src.geometry.clone().applyMatrix4(src.matrixWorld));
    const spots = plantSpots(34, 0.45);
    geo.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(spots.length).map(() => Math.random() * 6.3), 1));
    const m = new THREE.MeshStandardMaterial({ color: 0x7aae4a, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x3a6a20, emissiveIntensity: 0.9 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uSway;
      sh.vertexShader = 'attribute float aPh;\nuniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
        float hh = transformed.y * transformed.y;
        transformed.x += sin(uTime * 0.7 + aPh + transformed.y * 2.2) * 0.22 * hh;
        transformed.z += cos(uTime * 0.5 + aPh * 1.3 + transformed.y * 1.7) * 0.14 * hh;`);
    };
    m.customProgramCacheKey = () => 'kelp';
    placeAll(geo, m, spots, () => rnd(1.4, 4.6));
  });
  pl.load(CORAL_URL, (g) => {
    g.scene.updateMatrixWorld(true);
    const grey = new THREE.Color(0x8a9aa0);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geo = upright(o.geometry.clone().applyMatrix4(o.matrixWorld));
      const m = o.material.clone(); m.color.lerp(grey, 0.45).multiplyScalar(0.85); m.roughness = 0.8;
      placeAll(geo, m, plantSpots(4, 0.55), () => rnd(0.35, 0.85));
    });
  });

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
    const m = new THREE.MeshBasicMaterial({ map: shaftTex, color: 0xd8fbff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const o = mesh(new THREE.PlaneGeometry(w, 8), m, x, 5.6, z, { cast: false, receive: false });
    o.rotation.y = Math.atan2(camPos.x - x, camPos.z - z); o.rotation.z = tilt;
    shafts.push({ m, ph }); s.add(o);
  }

  // fine particles drifting in the water
  const SNOW = 500, snowP = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) snowP.set([(Math.random() - 0.5) * SX * 2, PLAT + Math.random() * 6, -1.3 - Math.random() * 12], i * 3);
  const snowG = new THREE.BufferGeometry(); snowG.setAttribute('position', new THREE.BufferAttribute(snowP, 3));
  const snow = new THREE.Points(snowG, new THREE.PointsMaterial({ color: 0xa8c8ff, size: 0.012, transparent: true, opacity: 0.3, depthWrite: false }));
  snow.frustumCulled = false; s.add(snow);

  // ── light ───────────────────────────────────────────────
  const sun = new THREE.SpotLight(0xe6fbff, 3.2, 0, 0.55, 0.7, 0);
  sun.position.set(0.5, 18, -5); sun.target.position.set(0, 0, -4.5);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.camera.near = 8; sun.shadow.camera.far = 24;
  s.add(sun, sun.target);
  const out = new THREE.RectAreaLight(0x7fdcff, 7, CX * 2, 5);
  out.position.set(0, PLAT + 2.5, -0.95); out.lookAt(0, PLAT + 2.5, 5); s.add(out);
  // ceiling spots: soft pools of light on the platform
  for (const x of [-2.3, 0, 2.3]) {
    const sp = new THREE.SpotLight(0xdff6ff, 2.6, 0, 0.2, 0.9, 0);
    sp.position.set(x, CEIL - 0.05, 0.4); sp.target.position.set(x * 1.1, 0, 0.2);
    s.add(sp, sp.target);
  }
  s.add(new THREE.HemisphereLight(0x7fc8dc, 0x0a1c24, 0.7));

  // ── fish (added once the model arrives) ────────────────
  const uTime = { value: 0 };
  let heroes = null, school = null, big = null;
  const BX = SX - 0.5, BY0 = PLAT + 0.45, BY1 = 5.6, BZ0 = -9;
  const fishes = Array.from({ length: FISH }, () => ({
    pos: new THREE.Vector3((Math.random() - 0.5) * 2 * (CX - 0.5), BY0 + Math.random() * 2.4, -1.8 - Math.random() * 3),
    vel: new THREE.Vector3(), wander: new THREE.Vector3(), q: new THREE.Quaternion(),
    off: new THREE.Vector3((Math.random() - 0.5) * 1.8, (Math.random() - 0.4) * 1.0, -Math.random() * 0.4),
    cruise: 0.3 + Math.random() * 0.2, len: 0.48 + Math.random() * 0.14, mill: Math.random() * 6.3,
    yaw: Math.random() * PI * 2, pitch: 0, bank: 0, speed: 0.3, e: new THREE.Euler(),
  }));
  const newWander = (f) => f.wander.set((Math.random() - 0.5) * 2 * (CX + 0.6), BY0 + Math.random() * 3.2, -1.8 - Math.random() * 5);
  fishes.forEach(newWander);

  const NB = 160;
  const shoal = Array.from({ length: NB }, () => { const r = 0.3 + Math.pow(Math.random(), 0.5) * 1.1; return { r, a: Math.random() * PI * 2, h: (Math.random() - 0.5) * 2 * Math.sqrt(Math.max(0.05, 1 - (r / 1.45) ** 2)) * 0.9, ph: Math.random() * 6, k: 0.17 + Math.random() * 0.05 }; });
  const ballC = new THREE.Vector3(1.6, 3.6, -5.5), ballGoal = ballC.clone();
  const cruisers = [{ r: 3.2, rz: 1.8, y: 2.6, c: -7, sp: 0.07, ph: 0, len: 1.6 }, { r: 2.6, rz: 1.4, y: 4.4, c: -8.5, sp: -0.055, ph: 2.5, len: 1.3 }, { r: 3.6, rz: 2.2, y: 1.6, c: -10, sp: 0.045, ph: 4.4, len: 1.9 },
    { r: 4.2, rz: 2.0, y: 6.2, c: -9, sp: -0.05, ph: 1.0, len: 1.5 }, { r: 3.0, rz: 1.6, y: 7.0, c: -6.5, sp: 0.06, ph: 3.6, len: 1.2 }, { r: 4.8, rz: 2.6, y: 5.4, c: -12, sp: 0.035, ph: 5.5, len: 2.1 }];

  // stray fish everywhere: ambient, never react to the sensors
  const NS = 48;
  let strayIM = null;
  const strayGoal = (f) => f.goal.set((Math.random() - 0.5) * 2 * (SX - 0.4), BY0 + Math.random() * 7, -2.6 - Math.random() * 11);
  const strays = Array.from({ length: NS }, () => {
    const f = { pos: new THREE.Vector3((Math.random() - 0.5) * 7, BY0 + Math.random() * 7, -2.6 - Math.random() * 11), goal: new THREE.Vector3(),
      yaw: Math.random() * PI * 2, pitch: 0, bank: 0, speed: 0.4, cruise: 0.35 + Math.random() * 0.5, len: 0.22 + Math.random() * 0.3, q: new THREE.Quaternion(), e: new THREE.Euler() };
    strayGoal(f); return f;
  });
  // ── newcomers: every capsule from the 뽑기 drops in from the surface, opens, and a fish in the capsule's colour swims out.
  // They wander the tank like the strays; only the 12 orange fish follow the hand.
  const NEW_MAX = 24;
  let newIM = null;
  const newbies = [];
  const newGoal = (f) => f.goal.set((Math.random() - 0.5) * 2 * (CX + 0.4), BY0 + Math.random() * 3.4, -1.8 - Math.random() * 5);
  const capR = 0.32;
  const capTopM = new THREE.MeshPhysicalMaterial({ color: 0xff4d6d, emissive: 0xff4d6d, emissiveIntensity: 0.22, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, side: THREE.DoubleSide });
  const capBotM = new THREE.MeshPhysicalMaterial({ color: 0xf4f1ea, emissive: 0xff4d6d, emissiveIntensity: 0.08, roughness: 0.22, clearcoat: 1, transparent: true, side: THREE.DoubleSide });
  const capSeamM = new THREE.MeshStandardMaterial({ color: 0xdce4ec, metalness: 0.9, roughness: 0.18, transparent: true });
  const cap = new THREE.Group();
  const capTop = mesh(new THREE.SphereGeometry(capR, 32, 16, 0, PI * 2, 0, PI / 2), capTopM, 0, 0, 0);
  const capBot = mesh(new THREE.SphereGeometry(capR, 32, 16, 0, PI * 2, PI / 2, PI / 2), capBotM, 0, 0, 0);
  const capSeam = mesh(new THREE.TorusGeometry(capR + 0.004, 0.014, 8, 36), capSeamM, 0, 0, 0, { cast: false });
  capSeam.rotation.x = PI / 2;
  cap.add(capTop, capBot, capSeam);
  const capGlow = new THREE.PointLight(0xffb070, 0, 5, 2); cap.add(capGlow);
  const capHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: X.glow(), color: 0xffb070, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending }));
  capHalo.scale.setScalar(1.4); cap.add(capHalo);
  cap.visible = false; s.add(cap);

  // Clear acrylic delivery pipe descending from the ceiling into the top of the tank (connects from CAM 06 뽑기)
  const OUTLET = new THREE.Vector3(-0.22, 4.95, -1.85);
  const outletAcrylic = new THREE.ShaderMaterial({
    uniforms: {
      uCapY: { value: 99.0 },
      uCapCol: { value: new THREE.Color(0xffffff) },
      uCapGlow: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uCapY, uCapGlow;
      uniform vec3 uCapCol;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vPosW);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 2.1);
        vec3 L = normalize(vec3(0.35, 0.75, 0.55));
        float spec = pow(max(dot(N, normalize(L + V)), 0.0), 56.0);
        float dy = vPosW.y - uCapY;
        float capHit = exp(-dy * dy * 2.2) * uCapGlow;
        vec3 col = mix(vec3(0.55, 0.85, 0.96), vec3(0.92, 0.99, 1.0), fres) + vec3(0.85, 0.98, 1.0) * spec * 0.9 + uCapCol * capHit * (0.55 + fres * 1.1);
        float alpha = clamp(0.08 + fres * 0.55 + spec * 0.5 + capHit * 0.25, 0.0, 0.86);
        gl_FragColor = vec4(col, alpha);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const outletSteel = new THREE.MeshStandardMaterial({ color: 0x9cb4c2, metalness: 0.88, roughness: 0.25 });
  const outletDark = new THREE.MeshStandardMaterial({ color: 0x1a303c, metalness: 0.65, roughness: 0.42 });
  const outletGrp = new THREE.Group();
  outletGrp.position.set(OUTLET.x, 0, OUTLET.z);
  const pipeBody = mesh(new THREE.CylinderGeometry(0.24, 0.24, 3.6, 32, 1, true), outletAcrylic, 0, OUTLET.y + 1.85, 0, { cast: false, receive: false });
  pipeBody.renderOrder = 4;
  // Machined stainless compression collar + flared bell nozzle submerged at the top of the view
  const pipeCollar = mesh(new THREE.CylinderGeometry(0.268, 0.268, 0.11, 32), outletSteel, 0, OUTLET.y + 0.62, 0, { cast: false });
  const pipeGasket = mesh(new THREE.CylinderGeometry(0.258, 0.258, 0.145, 32), outletDark, 0, OUTLET.y + 0.62, 0, { cast: false });
  const nozzleProf = [new THREE.Vector2(0.235, 0.16), new THREE.Vector2(0.245, 0.08), new THREE.Vector2(0.295, 0.0), new THREE.Vector2(0.265, -0.025), new THREE.Vector2(0.225, 0.05)];
  const pipeNozzle = mesh(new THREE.LatheGeometry(nozzleProf, 36), outletSteel, 0, OUTLET.y, 0, { cast: false });
  const pipeLip = mesh(new THREE.TorusGeometry(0.28, 0.016, 10, 36), outletDark, 0, OUTLET.y - 0.006, 0, { cast: false });
  pipeLip.rotation.x = PI / 2;
  outletGrp.add(pipeBody, pipeGasket, pipeCollar, pipeNozzle, pipeLip);
  s.add(outletGrp);

  // bubbles that trail the falling capsule and burst out when it opens
  const BUB = 72, bubP = new Float32Array(BUB * 3).fill(-99), bubV = new Float32Array(BUB);
  const bubG = new THREE.BufferGeometry(); bubG.setAttribute('position', new THREE.BufferAttribute(bubP, 3));
  const bubbles = new THREE.Points(bubG, new THREE.PointsMaterial({ color: 0xe8fbff, size: 0.055, transparent: true, opacity: 0.72, depthWrite: false }));
  bubbles.frustumCulled = false; s.add(bubbles);
  let bubI = 0;
  const bubble = (at, spread) => { const i = bubI++ % BUB; bubP.set([at.x + (Math.random() - 0.5) * spread, at.y + (Math.random() - 0.5) * spread, at.z + (Math.random() - 0.5) * spread], i * 3); bubV[i] = 0.5 + Math.random() * 0.8; };
  const drops = [];
  let drop = null;
  ctx.bus?.addEventListener('capsule', (e) => drops.push(e.detail.color));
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
    // the model's nose is already at +z (checked: the thin, tall tail fin sits at −z after normalising)
    geo.computeBoundingBox();
    const L = geo.boundingBox.max.z - geo.boundingBox.min.z;
    geo.scale(1.75 / L, 1.1 / L, 1 / L);                 // fuller-bodied than the lean scan

    const base = src.material;
    const mk = (count, tweak, amp, freq) => {
      const m = wag(base.clone(), uTime, amp, freq);
      m.transparent = false; m.opacity = 1; m.alphaTest = 0; m.depthWrite = true; m.alphaMap = null;
      tweak(m);
      const g = geo.clone();
      g.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(count).map(() => Math.random() * 6.3), 1));
      const im = new THREE.InstancedMesh(g, m, count);
      im.castShadow = true; im.frustumCulled = false;
      s.add(im);
      return im;
    };
    heroes = mk(FISH, (m) => { m.color = new THREE.Color(1.0, 0.55, 0.12); m.emissive = new THREE.Color(0xff6a00); m.emissiveMap = m.map; m.emissiveIntensity = 0.7; }, 0.07, 9);
    school = mk(NB, (m) => { m.color = new THREE.Color(0.75, 0.82, 0.95); m.metalness = 0.35; m.roughness = 0.4; }, 0.08, 15);
    big = mk(cruisers.length, (m) => { m.color = new THREE.Color(0.6, 0.66, 0.78); }, 0.05, 3);
    strayIM = mk(NS, (m) => { m.color = new THREE.Color(1, 1, 1); m.metalness = 0.1; m.roughness = 0.45; m.emissive = new THREE.Color(0x3a4650); m.emissiveIntensity = 1; }, 0.07, 11);
    const pal = [0xf2c640, 0xe8eef4, 0xb8c8d8, 0x5a86d8, 0xd8743a, 0x9ad0c0, 0xf0e0b0];
    strays.forEach((f, i) => strayIM.setColorAt(i, new THREE.Color(pal[i % pal.length])));
    strayIM.instanceColor.needsUpdate = true;
    newIM = mk(NEW_MAX, (m) => { m.color = new THREE.Color(1, 1, 1); m.metalness = 0.1; m.roughness = 0.4; m.emissive = new THREE.Color(0x404040); m.emissiveIntensity = 1; }, 0.07, 10);
    for (let i = 0; i < NEW_MAX; i++) newIM.setColorAt(i, new THREE.Color(1, 1, 1));
    newIM.count = 0;
    fishInfo.loaded = true;
  }, undefined, (e) => { fishInfo.error = String(e); });

  // ── ambient life up top: never reacts to the sensors ──
  // shark and manta rays: Quaternius models (CC0) via poly.pizza, with their own swim animations
  const SHARK_URL = 'https://static.poly.pizza/840dac4f-e6b5-4015-88d7-ceb940a4b90e.glb';
  const MANTA_URL = 'https://static.poly.pizza/32b4e08e-4605-4356-8bd3-e0cf32335a0f.glb';
  const swimmers = [];   // { obj, mixer, path(t) -> position }
  const fitLen = (obj, len) => { obj.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(obj), sz = b.getSize(new THREE.Vector3()); obj.scale.setScalar(len / Math.max(sz.x, sz.y, sz.z)); };
  const addSwimmer = (gltf, len, path, speedAnim, tint) => {
    const obj = skClone(gltf.scene);
    const wrap = new THREE.Group(); fitLen(obj, len); wrap.add(obj); s.add(wrap);
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; if (tint) { o.material = o.material.clone(); o.material.color.multiply(tint); } } });
    const mixer = new THREE.AnimationMixer(obj);
    const clip = gltf.animations.find((c) => /Swim$/.test(c.name) || /\|Swim$/.test(c.name)) || gltf.animations[gltf.animations.length - 1];
    if (clip) { const act = mixer.clipAction(clip); act.timeScale = speedAnim; act.time = Math.random() * clip.duration; act.play(); }
    swimmers.push({ obj: wrap, mixer, path });
  };
  const loop = (cx, y, cz, rx, rz, sp, ph, bob) => (t, out) => { const a = t * sp + ph; return out.set(cx + Math.cos(a) * rx, y + Math.sin(a * 0.7) * bob, cz + Math.sin(a) * rz); };
  const gl = new GLTFLoader();
  gl.load(SHARK_URL, (g) => addSwimmer(g, 3.6, loop(0.5, 6.6, -10, 6.0, 3.2, 0.045, 0.6, 0.35), 0.45));
  gl.load(MANTA_URL, (g) => {
    addSwimmer(g, 2.6, loop(-1.0, 7.6, -7.5, 4.0, 2.2, -0.06, 2.0, 0.5), 0.5, new THREE.Color(0.85, 0.9, 1));
    addSwimmer(g, 2.0, loop(2.0, 5.8, -13, 5.0, 2.6, 0.05, 4.2, 0.4), 0.6, new THREE.Color(0.85, 0.9, 1));
  });

  // jellyfish: translucent glowing bells that pulse and drift upward, trailing tentacles
  const JELLY = 8, TENT = 10, TSEG = 14;
  const bellProfile = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * PI / 2; bellProfile.push(new THREE.Vector2(Math.sin(a) * 0.5, Math.cos(a) * 0.42 - 0.05 * Math.sin(a * 2))); }
  const bellG = new THREE.LatheGeometry(bellProfile, 40);
  const bellM = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, emissive: 0x9fd0ff, emissiveIntensity: 0.55, transparent: true, opacity: 0.32, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false });
  const coreM = new THREE.MeshBasicMaterial({ color: 0xffd8f0, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const tentM = new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.4, depthWrite: false });
  const jellies = Array.from({ length: JELLY }, (_, j) => {
    const grp = new THREE.Group();
    const bell = new THREE.Mesh(bellG, bellM); bell.renderOrder = 3; grp.add(bell);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10, 0, PI * 2, 0, PI / 2), coreM); core.position.y = 0.02; core.scale.y = 0.8; grp.add(core);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TENT * TSEG * 2 * 3), 3));
    const tl = new THREE.LineSegments(tg, tentM); tl.frustumCulled = false; grp.add(tl);
    const k = 0.35 + Math.random() * 0.35; grp.scale.setScalar(k);
    s.add(grp);
    return { grp, bell, core, tg, k, x: (Math.random() - 0.5) * 7, z: -3.5 - Math.random() * 9, y: 4 + Math.random() * 5, ph: Math.random() * 6.3, rise: 0.05 + Math.random() * 0.05, len: 1.4 + Math.random() * 1.0 };
  });

  // ── shadowy visitors meandering in front of the tank (Microsoft Rocketbox, MIT) ──
  const RB_BASE = 'https://ch-bas.github.io/rocketbox-threejs/';
  const visitorInfo = { loaded: 0, active: 0 };
  const visitors = [];
  const footShadowTex = X.canvasTex('aqfootsh', 128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(1,4,8,0.68)');
    gr.addColorStop(0.55, 'rgba(1,5,10,0.34)');
    gr.addColorStop(1, 'rgba(1,5,10,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, false);
  const footShadowGeo = new THREE.PlaneGeometry(0.9, 0.9);
  footShadowGeo.rotateX(-PI / 2);
  const footShadowMat = new THREE.MeshBasicMaterial({ map: footShadowTex, transparent: true, depthWrite: false });

  // Dark matte backlit silhouette shading: preserves real cloth/hair texture and alpha cutouts
  // so silhouettes feel soft and organic rather than flat vector cutouts.
  function shadowizeVisitor(orig, shade, rim) {
    const isAlpha = orig.transparent || /opacity/i.test(orig.name || '');
    const m = new THREE.MeshStandardMaterial({
      color: shade, map: orig.map || null, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.04,
      side: isAlpha ? THREE.DoubleSide : THREE.FrontSide, transparent: false, alphaTest: isAlpha ? 0.42 : 0, depthWrite: true,
    });
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <fog_fragment>',
        `gl_FragColor.rgb *= 0.34;
        vec3 vDir = normalize(vViewPosition);
        float ndv = clamp(abs(dot(normalize(normal), vDir)), 0.0, 1.0);
        float rimAmt = pow(1.0 - ndv, 2.35);
        gl_FragColor.rgb += vec3(0.14, 0.48, 0.72) * rimAmt * ${rim.toFixed(3)};
        #include <fog_fragment>`
      );
    };
    m.customProgramCacheKey = () => 'aq_vis_' + (isAlpha ? 'a_' : 'o_') + rim.toFixed(3);
    return m;
  }

  // Remove horizontal root travel from motion-captured walk loops while keeping natural vertical bob & hip sway.
  function makeInPlace(clip) {
    const out = clip.clone();
    for (const tr of out.tracks) {
      if (tr.name.endsWith('.position') && /Pelvis/i.test(tr.name)) {
        const v = tr.values, n = tr.times.length;
        if (n < 2) continue;
        const t0 = tr.times[0], td = Math.max(1e-5, tr.times[n - 1] - t0);
        const dx = v[(n - 1) * 3] - v[0], dy = v[(n - 1) * 3 + 1] - v[1], dz = v[(n - 1) * 3 + 2] - v[2];
        for (let i = 0; i < n; i++) {
          const u = (tr.times[i] - t0) / td;
          if (Math.abs(dx) > 0.15) v[i * 3] -= dx * u;
          if (Math.abs(dy) > 0.15) v[i * 3 + 1] -= dy * u;
          if (Math.abs(dz) > 0.15) v[i * 3 + 2] -= dz * u;
        }
      }
    }
    return out;
  }

  const minGlassZ = (x) => Math.max(-0.32, zFront(x) + 0.62);
  function pickViewSpot(self) {
    let best = [rnd(-2.8, 2.8), rnd(-0.18, 0.85)], bestScore = -1;
    for (let tries = 0; tries < 10; tries++) {
      const x = rnd(-3.1, 3.1);
      const z = rnd(minGlassZ(x), Math.min(1.05, minGlassZ(x) + 1.05));
      let minD = 99;
      for (const o of visitors) {
        if (o === self || o.state === 'wait') continue;
        minD = Math.min(minD, Math.hypot(x - o.x, z - o.z));
        const g = o.queue[o.queue.length - 1];
        if (g) minD = Math.min(minD, Math.hypot(x - g.x, z - g.z));
      }
      if (minD > bestScore) { bestScore = minD; best = [x, z]; }
      if (minD > 1.25) break;
    }
    return { x: best[0], z: best[1], stop: true };
  }

  function routeTo(v, dst) {
    const q = [];
    // Clear stanchions/counters cleanly when entering from or exiting to the outer wings
    if (Math.abs(v.x) > 3.8 && dst.z < 1.35) q.push({ x: Math.sign(v.x) * 3.35, z: rnd(1.42, 1.85), stop: false });
    if (Math.abs(dst.x) > 3.8 && v.z < 1.35) q.push({ x: Math.sign(dst.x) * 3.35, z: rnd(1.42, 1.9), stop: false });
    q.push(dst);
    v.queue = q;
    v.state = 'walk';
  }

  function sendExit(v) {
    const side = Math.random() < 0.7 ? -v.entrySide : v.entrySide;
    routeTo(v, { x: side * rnd(5.6, 6.5), z: rnd(1.5, 2.15), stop: false, exit: true });
  }

  function spawnFromOffscreen(v) {
    const side = Math.random() < 0.5 ? -1 : 1;
    v.entrySide = side;
    v.x = side * rnd(5.7, 6.4);
    v.z = rnd(1.5, 2.15);
    v.yaw = side < 0 ? PI * 0.5 : -PI * 0.5;
    v.speed = 0;
    v.walkW = 0;
    v.wrap.visible = true;
    v.wrap.position.set(v.x, 0, v.z);
    v.wrap.rotation.y = v.yaw;
    if (Math.random() < 0.32) {
      // Casual passerby drifting across the mid-hall with an optional brief glance
      const midX = rnd(-1.6, 1.6), midZ = rnd(1.1, 2.0);
      v.stopsLeft = Math.random() < 0.5 ? 1 : 0;
      if (v.stopsLeft > 0) routeTo(v, { x: midX, z: midZ, stop: true, brief: true });
      else routeTo(v, { x: -side * rnd(5.7, 6.4), z: rnd(1.45, 2.15), stop: false, exit: true });
    } else {
      v.stopsLeft = 1 + Math.floor(Math.random() * 3);
      routeTo(v, pickViewSpot(v));
    }
  }

  const rbLoader = new GLTFLoader();
  rbLoader.setMeshoptDecoder(MeshoptDecoder);
  const loadRB = (f) => new Promise((res, rej) => rbLoader.load(RB_BASE + f, res, undefined, rej));
  Promise.all([
    loadRB('Female_Adult_01.low.glb'),
    loadRB('Female_Adult_04.low.glb'),
    loadRB('Male_Adult_01.low.glb'),
    loadRB('Male_Adult_05.low.glb'),
    loadRB('animations/rocketbox-anims-female.glb'),
    loadRB('animations/rocketbox-anims-male.glb'),
  ]).then(([f1, f4, m1, m5, fa, ma]) => {
    const pack = (a, baseSpeed) => ({
      idle: a.animations.find((c) => c.name === 'idle'),
      look: a.animations.find((c) => c.name === 'idle_look_around'),
      stroll: makeInPlace(a.animations.find((c) => c.name === 'stroll') || a.animations.find((c) => c.name === 'walk')),
      baseSpeed,
    });
    const fSet = pack(fa, 0.926), mSet = pack(ma, 0.693);
    const roster = [
      // Start with 2 people already naturally in front of the tank and 1 just wandering in from the side
      { src: f1.scene, set: fSet, scale: 0.97, shade: 0x09121b, rim: 0.095, cruise: 0.62, init: { state: 'gaze', x: -1.55, z: -0.08, yaw: PI * 0.92, timer: 5.5, stopsLeft: 2, entrySide: -1 } },
      { src: m5.scene, set: mSet, scale: 1.01, shade: 0x0b1520, rim: 0.105, cruise: 0.64, init: { state: 'walk', x: 0.35, z: 0.95, yaw: PI * 0.68, dst: { x: 1.85, z: 0.08, stop: true }, stopsLeft: 1, entrySide: -1 } },
      { src: f4.scene, set: fSet, scale: 0.95, shade: 0x081018, rim: 0.095, cruise: 0.68, init: { state: 'walk', x: 4.55, z: 1.62, yaw: -PI * 0.55, dst: { x: -0.2, z: 0.35, stop: true }, stopsLeft: 2, entrySide: 1 } },
      { src: m1.scene, set: mSet, scale: 0.99, shade: 0x0a141e, rim: 0.10, cruise: 0.60, init: { state: 'wait', timer: 6.5 } },
      { src: m5.scene, set: mSet, scale: 1.04, shade: 0x08111a, rim: 0.09, cruise: 0.56, init: { state: 'wait', timer: 14.0 } },
    ];
    for (const r of roster) {
      const obj = skClone(r.src);
      obj.traverse((o) => {
        if (!o.isMesh) return;
        o.material = Array.isArray(o.material)
          ? o.material.map((mm) => shadowizeVisitor(mm, r.shade, r.rim))
          : shadowizeVisitor(o.material, r.shade, r.rim);
        o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false;
      });
      obj.scale.setScalar(r.scale);
      const wrap = new THREE.Group();
      wrap.add(obj);
      const shDisc = new THREE.Mesh(footShadowGeo, footShadowMat);
      shDisc.position.y = 0.008;
      wrap.add(shDisc);
      s.add(wrap);

      const mixer = new THREE.AnimationMixer(obj);
      const idleAct = mixer.clipAction(r.set.idle);
      const lookAct = mixer.clipAction(r.set.look);
      const strollAct = mixer.clipAction(r.set.stroll);
      idleAct.time = Math.random() * r.set.idle.duration;
      lookAct.time = Math.random() * r.set.look.duration;
      strollAct.time = Math.random() * r.set.stroll.duration;
      idleAct.play(); lookAct.play(); strollAct.play();

      const v = {
        wrap, mixer, idleAct, lookAct, strollAct,
        baseSpeed: r.set.baseSpeed, scale: r.scale, cruise: r.cruise,
        state: r.init.state, x: r.init.x ?? 6.2, z: r.init.z ?? 1.8, yaw: r.init.yaw ?? PI,
        gazeYaw: r.init.yaw ?? PI, speed: r.init.state === 'walk' ? r.cruise : 0,
        walkW: r.init.state === 'walk' ? 1 : 0, lookW: 0, lookPhase: Math.random() * 6.3,
        timer: r.init.timer ?? 0, stopsLeft: r.init.stopsLeft ?? 1, entrySide: r.init.entrySide ?? 1,
        queue: [],
      };
      if (r.init.state === 'wait') {
        wrap.visible = false;
      } else {
        wrap.position.set(v.x, 0, v.z);
        wrap.rotation.y = v.yaw;
        if (r.init.dst) routeTo(v, r.init.dst);
      }
      idleAct.setEffectiveWeight(1 - v.walkW);
      lookAct.setEffectiveWeight(0);
      strollAct.setEffectiveWeight(v.walkW);
      mixer.update(0.016);
      visitors.push(v);
    }
    visitorInfo.loaded = visitors.length;
  }).catch((e) => { visitorInfo.error = String(e); });

  const target = new THREE.Vector3(), des = new THREE.Vector3(), push = new THREE.Vector3(), dummy = new THREE.Object3D(), m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  let lastSeen = -99, hadTarget = false, wasGathering = false;

  const camera = cctvCam(60, camPos.toArray(), [0, 2.85, -2.5], { zoom: 57, zoomLook: [0.1, 2.0, -2.0] });

  return {
    scene: s, camera, exposure: 1.0, fishInfo, visitorInfo, bloom: 0.6, clean: 1, vignette: 1.3,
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
      // hand just left: give every fish a new spot somewhere in the tank, so after the scatter they spread out
      if (wasGathering && !gathering) fishes.forEach(newWander);
      wasGathering = gathering;

      // Each fish swims forward along its own heading and can only turn so fast, banking into the turn,
      // so it changes direction in an arc instead of spinning on the spot.
      for (const f of fishes) {
        let speed = f.cruise, turn = 1.3;
        if (gathering) {
          // dart to the glass above the hand almost at once, then circle the spot
          push.copy(target).add(f.off).sub(f.pos);
          const d = push.length();
          if (d > 0.7) { des.copy(push); speed = 4.2; turn = 6.0; }
          else { des.set(-push.z, 0, push.x).addScaledVector(push, 1.2); speed = 1.1; turn = 3.5; }
        } else if (scattering) {
          des.copy(f.pos).sub(target); des.y += 0.3; des.z -= 0.8;
          speed = 3.4; turn = 4.5;
        } else {
          if (f.pos.distanceTo(f.wander) < 0.6 || Math.random() < dt * 0.08) newWander(f);
          des.copy(f.wander).sub(f.pos);
        }
        if (des.lengthSq() < 1e-8) des.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
        des.normalize();
        for (const o of fishes) {
          if (o === f) continue;
          push.copy(f.pos).sub(o.pos);
          const d = push.length();
          if (d < 0.55 && d > 1e-5) des.addScaledVector(push, (0.55 - d) * 2.5 / d);
        }
        const zf = zFront(f.pos.x) - 0.45;
        if (f.pos.x > BX) des.x -= 1.2; if (f.pos.x < -BX) des.x += 1.2;
        if (f.pos.y > BY1) des.y -= 0.8; if (f.pos.y < BY0) des.y += 0.8;
        if (f.pos.z > zf) des.z -= 1.5; if (f.pos.z < BZ0) des.z += 1.0;

        // steer heading toward the wanted direction at a limited rate
        const wantYaw = Math.atan2(des.x, des.z);
        const wantPitch = THREE.MathUtils.clamp(Math.atan2(des.y, Math.hypot(des.x, des.z)), -0.45, 0.45);
        let dy = wantYaw - f.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        const yawStep = THREE.MathUtils.clamp(dy, -turn * dt, turn * dt);
        f.yaw += yawStep;
        f.pitch += (wantPitch - f.pitch) * (1 - Math.exp(-dt * 2));
        f.bank += (-(yawStep / Math.max(dt, 1e-3)) * 0.25 - f.bank) * (1 - Math.exp(-dt * 4));
        // slow down a little in tight turns, like a real fish
        const target_speed = speed * (1 - Math.min(0.5, Math.abs(dy) * 0.25));
        f.speed += (target_speed - f.speed) * (1 - Math.exp(-dt * (gathering || scattering ? 7 : 1.8)));

        const cp = Math.cos(f.pitch);
        f.vel.set(Math.sin(f.yaw) * cp, Math.sin(f.pitch), Math.cos(f.yaw) * cp).multiplyScalar(f.speed);
        f.pos.addScaledVector(f.vel, dt);
        f.pos.x = THREE.MathUtils.clamp(f.pos.x, -BX - 0.3, BX + 0.3);
        f.pos.y = THREE.MathUtils.clamp(f.pos.y, BY0 - 0.2, BY1 + 0.2);
        f.pos.z = THREE.MathUtils.clamp(f.pos.z, BZ0 - 0.3, zf + 0.25);
        f.e.set(-f.pitch, f.yaw, f.bank, 'YXZ');
        f.q.setFromEuler(f.e);
      }
      if (heroes) {
        fishes.forEach((f, i) => heroes.setMatrixAt(i, m4.compose(f.pos, f.q, sc.setScalar(f.len))));
        heroes.instanceMatrix.needsUpdate = true;
      }

      // silver shoal: circles slowly on its own; it never reads the sensors (only the 12 orange fish do)
      if (Math.random() < dt * 0.05 || ballGoal.distanceTo(ballC) < 0.2) ballGoal.set((Math.random() - 0.5) * 4, 3.0 + Math.random() * 1.8, -4.5 - Math.random() * 3);
      ballC.lerp(ballGoal, 1 - Math.exp(-dt * 0.22));
      if (school) {
        for (let i = 0; i < NB; i++) {
          const b = shoal[i], r = b.r;
          b.a += dt * (0.9 / b.r);
          p.set(ballC.x + Math.cos(b.a) * r, ballC.y + b.h + Math.sin(b.a * 2 + b.ph) * 0.06, ballC.z + Math.sin(b.a) * r * 0.8);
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

      uSway.value = t;
      if (strayIM) {
        for (let i = 0; i < NS; i++) {
          const f = strays[i];
          if (f.pos.distanceTo(f.goal) < 0.8 || Math.random() < dt * 0.05) strayGoal(f);
          des.copy(f.goal).sub(f.pos);
          if (f.pos.x > SX - 0.4) des.x -= 3; if (f.pos.x < -SX + 0.4) des.x += 3;
          if (f.pos.z > zFront(f.pos.x) - 0.5) des.z -= 3;
          if (f.pos.y < BY0) des.y += 2;
          const wantYaw = Math.atan2(des.x, des.z), wantPitch = THREE.MathUtils.clamp(Math.atan2(des.y, Math.hypot(des.x, des.z)), -0.4, 0.4);
          let dy = wantYaw - f.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          const step = THREE.MathUtils.clamp(dy, -1.1 * dt, 1.1 * dt);
          f.yaw += step;
          f.pitch += (wantPitch - f.pitch) * (1 - Math.exp(-dt * 1.5));
          f.bank += (-(step / Math.max(dt, 1e-3)) * 0.25 - f.bank) * (1 - Math.exp(-dt * 4));
          f.speed += (f.cruise * (1 - Math.min(0.5, Math.abs(dy) * 0.25)) - f.speed) * (1 - Math.exp(-dt * 1.5));
          const cp = Math.cos(f.pitch);
          f.pos.x += Math.sin(f.yaw) * cp * f.speed * dt; f.pos.y += Math.sin(f.pitch) * f.speed * dt; f.pos.z += Math.cos(f.yaw) * cp * f.speed * dt;
          f.e.set(-f.pitch, f.yaw, f.bank, 'YXZ'); f.q.setFromEuler(f.e);
          strayIM.setMatrixAt(i, m4.compose(f.pos, f.q, sc.setScalar(f.len)));
        }
        strayIM.instanceMatrix.needsUpdate = true;
      }
      // capsule from the 뽑기: shoots down the clear acrylic delivery pipe, exits the stainless nozzle with bubbles, sinks rocking, pops open, a fish swims out
      outletAcrylic.uniforms.uCapGlow.value = 0;
      if (!drop && Math.random() < dt * 1.4) bubble(OUTLET, 0.22); // subtle ambient micro-bubble at nozzle rim
      if (!drop && drops.length) {
        drop = { c: drops.shift(), t: 0, x: OUTLET.x + (Math.random() - 0.5) * 1.1, z: OUTLET.z + (Math.random() - 0.5) * 0.25, open: false, exited: false };
        capTopM.color.set(drop.c); capTopM.emissive.set(drop.c); capBotM.emissive.set(drop.c);
        capGlow.color.set(drop.c); capHalo.material.color.set(drop.c); capHalo.material.opacity = 0.6;
        outletAcrylic.uniforms.uCapCol.value.set(drop.c);
        capTop.position.set(0, 0, 0); capTop.rotation.set(0, 0, 0);
        cap.scale.setScalar(0.68);
        capTopM.opacity = capBotM.opacity = capSeamM.opacity = 1; cap.visible = true;
      }
      if (drop) {
        const PIPE_T = 0.55, SINK = 1.95, u = (drop.t += dt);
        if (!drop.open) {
          if (u < PIPE_T) {
            // Sliding briskly down inside the clear vertical acrylic delivery pipe
            const pk = u / PIPE_T;
            const py = 6.75 + (OUTLET.y - 6.75) * (pk * pk * (1.8 - 0.8 * pk));
            cap.position.set(OUTLET.x, py, OUTLET.z);
            cap.rotation.set(u * 4.0, u * 2.5, 0);
            cap.scale.setScalar(0.68);
            capGlow.intensity = 2.4;
            outletAcrylic.uniforms.uCapY.value = py;
            outletAcrylic.uniforms.uCapGlow.value = 1.15;
          } else {
            if (!drop.exited) {
              drop.exited = true;
              for (let i = 0; i < 18; i++) bubble(OUTLET, 0.36);
            }
            const su = u - PIPE_T;
            const k = Math.min(1, su / SINK), e = 1 - Math.pow(1 - k, 2.3);
            const pop = Math.min(1, su / 0.25);
            cap.scale.setScalar(0.68 + 0.32 * (1 - Math.pow(1 - pop, 3)));
            cap.position.set(
              OUTLET.x + (drop.x - OUTLET.x) * e + Math.sin(su * 2.3) * 0.12 * k,
              OUTLET.y + (2.55 - OUTLET.y) * e,
              OUTLET.z + (drop.z - OUTLET.z) * e
            );
            cap.rotation.set(Math.sin(su * 1.9) * 0.5, su * 1.2, Math.cos(su * 1.5) * 0.35);
            capGlow.intensity = 2.2;
            if (su < 0.45) {
              outletAcrylic.uniforms.uCapY.value = OUTLET.y;
              outletAcrylic.uniforms.uCapGlow.value = (1 - su / 0.45) * 0.7;
            }
            if (Math.random() < dt * 24) bubble(cap.position, 0.16);
          }
          if (u > PIPE_T + SINK + 0.22) {
            drop.open = true; drop.ot = u;
            for (let i = 0; i < 28; i++) bubble(cap.position, 0.38);
            const f = { pos: cap.position.clone(), goal: new THREE.Vector3(), col: new THREE.Color(drop.c), born: t,
              yaw: (Math.random() - 0.5) * 1.6, pitch: 0.2, bank: 0, speed: 1.6, cruise: 0.32 + Math.random() * 0.18, len: 0.62 + Math.random() * 0.1,
              q: new THREE.Quaternion(), e: new THREE.Euler() };
            newGoal(f);
            if (newbies.length >= NEW_MAX) newbies.shift();
            newbies.push(f);
          }
        } else {
          const o = Math.min(1, (u - drop.ot) / 0.9), e = 1 - Math.pow(1 - o, 3);
          capTop.position.set(0, 0.28 * e, -0.05 * e); capTop.rotation.x = -1.3 * e;
          capGlow.intensity = 5.5 * (1 - o) * (1 - o);
          capHalo.material.opacity = 0.65 * (1 - o * 0.9) + 0.65 * (1 - o) * (1 - o);
          capHalo.scale.setScalar(1.4 + 2.0 * e);
          cap.position.y -= dt * 0.25;
          const fadeOut = Math.min(1, Math.max(0, (u - drop.ot - 1.2) / 1.6));
          capTopM.opacity = capBotM.opacity = capSeamM.opacity = 1 - fadeOut;
          if (fadeOut >= 1) { cap.visible = false; drop = null; }
        }
      }
      for (let i = 0; i < BUB; i++) {
        if (bubP[i * 3 + 1] < -50) continue;
        bubP[i * 3 + 1] += bubV[i] * dt; bubP[i * 3] += Math.sin(t * 3 + i) * dt * 0.05;
        if (bubP[i * 3 + 1] > 9) bubP[i * 3 + 1] = -99;
      }
      bubG.attributes.position.needsUpdate = true;
      if (newIM) {
        newbies.forEach((f, i) => {
          if (f.pos.distanceTo(f.goal) < 0.7 || Math.random() < dt * 0.06) newGoal(f);
          des.copy(f.goal).sub(f.pos);
          if (f.pos.x > SX - 0.5) des.x -= 3; if (f.pos.x < -SX + 0.5) des.x += 3;
          if (f.pos.z > zFront(f.pos.x) - 0.5) des.z -= 3;
          if (f.pos.y < BY0) des.y += 2; if (f.pos.y > BY1) des.y -= 2;
          const wantYaw = Math.atan2(des.x, des.z), wantPitch = THREE.MathUtils.clamp(Math.atan2(des.y, Math.hypot(des.x, des.z)), -0.4, 0.4);
          let dy = wantYaw - f.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          const step = THREE.MathUtils.clamp(dy, -1.4 * dt, 1.4 * dt);
          f.yaw += step;
          f.pitch += (wantPitch - f.pitch) * (1 - Math.exp(-dt * 1.5));
          f.bank += (-(step / Math.max(dt, 1e-3)) * 0.25 - f.bank) * (1 - Math.exp(-dt * 4));
          f.speed += (f.cruise * (1 - Math.min(0.5, Math.abs(dy) * 0.25)) - f.speed) * (1 - Math.exp(-dt * 0.8));
          const cp = Math.cos(f.pitch);
          f.pos.x += Math.sin(f.yaw) * cp * f.speed * dt; f.pos.y += Math.sin(f.pitch) * f.speed * dt; f.pos.z += Math.cos(f.yaw) * cp * f.speed * dt;
          f.e.set(-f.pitch, f.yaw, f.bank, 'YXZ'); f.q.setFromEuler(f.e);
          const grow = Math.min(1, 0.25 + (t - f.born) * 1.5);
          newIM.setMatrixAt(i, m4.compose(f.pos, f.q, sc.setScalar(f.len * grow)));
          newIM.setColorAt(i, f.col);
        });
        newIM.count = newbies.length;
        newIM.instanceMatrix.needsUpdate = true;
        if (newIM.instanceColor) newIM.instanceColor.needsUpdate = true;
      }

      for (const w of swimmers) {
        w.mixer.update(dt);
        w.path(t, p); w.path(t + 0.25, des);
        w.obj.position.copy(p); w.obj.lookAt(des);
      }
      for (const jf of jellies) {
        const beat = Math.max(0, Math.sin(t * 1.6 + jf.ph));        // contract, then glide
        jf.y += dt * (jf.rise + beat * 0.12);
        if (jf.y > 9.5) { jf.y = 3.2; jf.x = (Math.random() - 0.5) * 7; jf.z = -3.5 - Math.random() * 9; }
        jf.x += Math.sin(t * 0.13 + jf.ph) * dt * 0.05;
        jf.grp.position.set(jf.x, jf.y, jf.z);
        jf.grp.rotation.z = Math.sin(t * 0.3 + jf.ph) * 0.15;
        jf.bell.scale.set(1 - beat * 0.16, 1 + beat * 0.1, 1 - beat * 0.16);
        jf.core.scale.set(1 - beat * 0.16, 0.8, 1 - beat * 0.16);
        const pa = jf.tg.attributes.position.array; let n = 0;
        for (let i = 0; i < TENT; i++) {
          const a = (i / TENT) * PI * 2, r0 = 0.44 * (1 - beat * 0.16);
          let px = Math.cos(a) * r0, py = 0, pz = Math.sin(a) * r0;
          for (let k = 0; k < TSEG; k++) {
            const u = (k + 1) / TSEG, sw = Math.sin(t * 1.2 - u * 5 + i + jf.ph) * 0.12 * u;
            const nx = Math.cos(a) * r0 * (1 - u * 0.5) + sw, ny = -u * jf.len / jf.k * 0.55, nz = Math.sin(a) * r0 * (1 - u * 0.5) + Math.cos(t * 0.9 - u * 4 + i) * 0.08 * u;
            pa[n++] = px; pa[n++] = py; pa[n++] = pz; pa[n++] = nx; pa[n++] = ny; pa[n++] = nz;
            px = nx; py = ny; pz = nz;
          }
        }
        jf.tg.attributes.position.needsUpdate = true;
      }

      const sp2 = snowG.attributes.position;
      for (let i = 0; i < SNOW; i++) {
        let y = sp2.getY(i) - dt * 0.03;
        if (y < PLAT) y = PLAT + 6;
        sp2.setXY(i, sp2.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.02, y);
      }
      sp2.needsUpdate = true;

      // ── meandering shadowy visitors ──
      let activeVisitors = 0;
      for (const v of visitors) {
        if (v.state === 'wait') {
          v.timer -= dt;
          if (v.timer <= 0) spawnFromOffscreen(v);
          continue;
        }
        activeVisitors++;
        if (v.state === 'walk') {
          const wp = v.queue[0];
          if (!wp) {
            v.state = 'gaze'; v.timer = rnd(5, 12);
          } else {
            let dx = wp.x - v.x, dz = wp.z - v.z;
            const dist = Math.hypot(dx, dz);
            const reach = wp.stop ? 0.22 : 0.45;
            if (dist < reach) {
              v.queue.shift();
              if (wp.exit) {
                v.state = 'wait';
                v.wrap.visible = false;
                v.timer = rnd(4, 13);
                continue;
              }
              if (wp.stop) {
                v.state = 'gaze';
                v.timer = wp.brief ? rnd(2.8, 5.5) : rnd(5.5, 13.5);
                // Face naturally toward the glowing tank glass with casual shoulder angle variation
                const lookX = THREE.MathUtils.clamp(v.x * 0.55 + rnd(-1.1, 1.1), -2.4, 2.4);
                v.gazeYaw = Math.atan2(lookX - v.x, -1.6 - v.z);
              }
            } else {
              // Gentle separation so silhouettes meander around each other rather than intersecting
              let sx = dx / dist, sz = dz / dist;
              for (const o of visitors) {
                if (o === v || o.state === 'wait') continue;
                const ox = v.x - o.x, oz = v.z - o.z, od = Math.hypot(ox, oz);
                if (od < 0.95 && od > 1e-4) {
                  const pushAmt = (0.95 - od) * 1.35;
                  sx += (ox / od) * pushAmt;
                  sz += (oz / od) * pushAmt;
                }
              }
              const wantYaw = Math.atan2(sx, sz);
              let dy = wantYaw - v.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
              v.yaw += THREE.MathUtils.clamp(dy, -1.85 * dt, 1.85 * dt);
              const slowNear = wp.stop ? Math.min(1, dist / 0.85) : 1;
              const turnSlow = 1 - Math.min(0.45, Math.abs(dy) * 0.3);
              const wantSp = v.cruise * slowNear * turnSlow;
              v.speed += (wantSp - v.speed) * (1 - Math.exp(-dt * 3.5));
              v.x += Math.sin(v.yaw) * v.speed * dt;
              v.z += Math.cos(v.yaw) * v.speed * dt;
              if (Math.abs(v.x) < 4.2) v.z = Math.max(minGlassZ(v.x), Math.min(2.35, v.z));
              else v.z = Math.max(1.38, Math.min(2.35, v.z));
            }
          }
        } else if (v.state === 'gaze') {
          v.speed += (0 - v.speed) * (1 - Math.exp(-dt * 5.0));
          // Gently glance slightly toward where the orange fish gather if a sensor is active
          let targetYaw = v.gazeYaw;
          if (gathering) {
            const fishYaw = Math.atan2(target.x - v.x, target.z - v.z);
            let dFish = fishYaw - v.gazeYaw; dFish = Math.atan2(Math.sin(dFish), Math.cos(dFish));
            targetYaw = v.gazeYaw + THREE.MathUtils.clamp(dFish, -0.35, 0.35);
          }
          let dy = targetYaw - v.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          v.yaw += THREE.MathUtils.clamp(dy, -1.2 * dt, 1.2 * dt);
          v.timer -= dt;
          if (v.timer <= 0) {
            v.stopsLeft--;
            if (v.stopsLeft > 0) routeTo(v, pickViewSpot(v));
            else sendExit(v);
          }
        }

        const wantWalkW = THREE.MathUtils.clamp(v.speed / (v.cruise * 0.72), 0, 1);
        v.walkW += (wantWalkW - v.walkW) * (1 - Math.exp(-dt * 5.5));
        const wantLookW = v.state === 'gaze' && Math.sin(t * 0.28 + v.lookPhase) > 0.25 ? 0.55 : 0;
        v.lookW += (wantLookW - v.lookW) * (1 - Math.exp(-dt * 1.4));
        const standW = 1 - v.walkW;
        v.idleAct.setEffectiveWeight(standW * (1 - v.lookW));
        v.lookAct.setEffectiveWeight(standW * v.lookW);
        v.strollAct.setEffectiveWeight(v.walkW);
        v.strollAct.timeScale = THREE.MathUtils.clamp(v.speed / (v.baseSpeed * v.scale), 0.35, 1.35);
        v.mixer.update(dt);
        v.wrap.position.set(v.x, 0, v.z);
        v.wrap.rotation.y = v.yaw;
      }
      visitorInfo.active = activeVisitors;

      camera.userData.step(dt, t, focused);
    },
    get busy() { return !!drop || drops.length > 0; },
  };
}
