// Live feed 1: 어항. A public aquarium's big viewing tank, seen from a ceiling camera in the dark hall.
// The 12 orange fish follow the hand the lamp's 4 IR sensors see, as on the lamp's LED panel:
// they gather at the glass above the hand, and scatter for 1.1 s when it leaves.
// Around them: a silver bait ball, a shark and a manta ray cruising, kelp, rockwork, light shafts.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as X from './tex.js?v=3';
import { mat, box, mesh, newScene, cctvCam } from './rooms.js?v=3';

const PI = Math.PI;
const FISH = 12;                              // as on the lamp
const SILL = 0.5, TOP = 4.4, CEIL = 4.8;      // glass from sill to top, hall ceiling
const CX = 2.6, SX = 4.4, SZ = -2.6;          // centre pane half-width; side panes run to (±SX, SZ)
const BACK = -9;                              // tank back wall
const RW = 6, RD = 6;                         // hall half-width, hall back wall z

// front glass z at a given x (centre pane at z = -1, side panes angled back)
const zFront = (x) => { const a = Math.abs(x); return a < CX ? -1 : -1 - (a - CX) * (1.6 / 1.8); };

const lerpC = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);

// colour a geometry from back (top) to belly
function paint(g, top, belly, mid = 0) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  const box3 = new THREE.Box3().setFromBufferAttribute(p), h = box3.max.y - box3.min.y || 1;
  for (let i = 0; i < p.count; i++) {
    const k = THREE.MathUtils.smoothstep((p.getY(i) - box3.min.y) / h, 0.3 + mid, 0.62 + mid);
    col.copy(lerpC(belly, top, k)); c.set([col.r, col.g, col.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

// lathe fish body, nose to +z; r(u) with u 0 at tail → 1 at nose
function body(L, R, sx, sy, shape = 0.65) {
  const pts = [];
  for (let i = 0; i <= 22; i++) {
    const u = i / 22;
    pts.push(new THREE.Vector2(R * Math.pow(Math.sin(PI * Math.pow(u, shape)), 0.85) + 0.0008, (u - 0.55) * L));
  }
  const g = new THREE.LatheGeometry(pts, 20);
  g.rotateX(PI / 2);
  g.scale(sx, sy, 1);
  return g;
}

// flat fin from a 2D outline; x in the outline points backwards
function fin(draw, rot = 'side') {
  const sh = new THREE.Shape(); draw(sh);
  const g = new THREE.ShapeGeometry(sh, 10);
  if (rot === 'side') g.rotateY(PI / 2); else g.rotateX(-PI / 2);
  return g;
}

function rockGeo(r, seed) {
  let g = new THREE.IcosahedronGeometry(r, 4);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3(), c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = 0.2 * Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 + seed * 1.3)
      + 0.12 * Math.sin(v.z * 7 + v.x * 5 + seed * 2) + 0.06 * Math.sin(v.y * 13 + v.z * 11 + seed)
      + 0.03 * Math.sin(v.x * 23 + v.y * 19 + seed * 3);
    const k = 1 + n;
    p.setXYZ(i, v.x * r * k, v.y * r * k * 0.8, v.z * r * k);
    const sh = THREE.MathUtils.clamp(0.55 + n * 1.6 + v.y * 0.15, 0.25, 1);
    c.set([0.16 * sh, 0.19 * sh, 0.23 * sh], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

// a flat plane standing on the line (x1,z1) → (x2,z2); its face points to the left of that direction
function seg(x1, z1, x2, z2, y0, y1, m) {
  const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
  const o = mesh(new THREE.PlaneGeometry(len, y1 - y0), m, (x1 + x2) / 2, (y0 + y1) / 2, (z1 + z2) / 2, { cast: false, receive: true });
  o.rotation.y = Math.atan2(-dz, dx);
  return o;
}

const radial = (key, stops) => X.canvasTex(key, 128, 128, (g, w, h) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}, false);

export function createAquarium(ctx) {
  const s = newScene(ctx, 0x04194a, 0.07, 0.08);

  // ── the hall ────────────────────────────────────────────
  const floorM = new THREE.MeshStandardMaterial({ map: X.rep(X.concrete('aqfloor', '#1a2030'), 4, 4), color: 0x5a6680, roughness: 0.32, metalness: 0.1 });
  const fl = mesh(new THREE.PlaneGeometry(RW * 2, RD - SZ), floorM, 0, 0, (RD + SZ) / 2, { cast: false });
  fl.rotation.x = -PI / 2; s.add(fl);
  const ceil = mesh(new THREE.PlaneGeometry(RW * 2, RD - SZ), new THREE.MeshStandardMaterial({ color: 0x07090f, roughness: 1 }), 0, CEIL, (RD + SZ) / 2, { cast: false });
  ceil.rotation.x = PI / 2; s.add(ceil);
  const wallM = new THREE.MeshStandardMaterial({ color: 0x10172a, roughness: 0.9 });
  const trimM = new THREE.MeshStandardMaterial({ color: 0x06080d, roughness: 0.5, metalness: 0.4 });
  s.add(seg(-RW, SZ, -SX, SZ, 0, CEIL, wallM), seg(SX, SZ, RW, SZ, 0, CEIL, wallM));
  s.add(seg(-RW, RD, -RW, SZ, 0, CEIL, wallM), seg(RW, SZ, RW, RD, 0, CEIL, wallM), seg(RW, RD, -RW, RD, 0, CEIL, wallM));
  // sill under the glass and header above it, on all three panes
  const panes = [[-SX, SZ, -CX, -1], [-CX, -1, CX, -1], [CX, -1, SX, SZ]];
  for (const [a, b, c, d] of panes) {
    s.add(seg(a, b, c, d, 0, SILL, trimM), seg(a, b, c, d, TOP, CEIL, wallM));
    // the tank's own floor edge seen through the glass bottom rail
    s.add(seg(a, b - 0.001, c, d - 0.001, SILL - 0.04, SILL + 0.02, new THREE.MeshBasicMaterial({ color: 0x030408 })));
  }
  // mullions where the panes meet
  for (const [x, z] of [[-SX, SZ], [-CX, -1], [CX, -1], [SX, SZ]]) s.add(box(0.07, TOP - SILL + 0.1, 0.07, trimM, x, (TOP + SILL) / 2, z, { cast: false }));

  // stanchions and velvet rope in front of the glass
  const chrome = new THREE.MeshStandardMaterial({ color: 0x9aa4b8, roughness: 0.25, metalness: 1 });
  const rope = new THREE.MeshStandardMaterial({ color: 0x141a3a, roughness: 0.8 });
  const posts = [[-4.9, -1.1], [-3.4, 0.25], [-1.2, 0.55], [1.2, 0.55], [3.4, 0.25], [4.9, -1.1]];
  for (const [x, z] of posts) {
    s.add(mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.03, 24), chrome, x, 0.015, z));
    s.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 12), chrome, x, 0.49, z));
    s.add(mesh(new THREE.SphereGeometry(0.045, 16, 10), chrome, x, 0.98, z));
  }
  for (let i = 0; i < posts.length - 1; i++) {
    const [x1, z1] = posts[i], [x2, z2] = posts[i + 1];
    const pts = [];
    for (let k = 0; k <= 16; k++) { const u = k / 16; pts.push(new THREE.Vector3(x1 + (x2 - x1) * u, 0.9 - Math.sin(PI * u) * 0.22, z1 + (z2 - z1) * u)); }
    s.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.022, 8), rope, 0, 0, 0));
  }

  // a bench for the viewers, and small exhibit plaques
  const benchM = new THREE.MeshStandardMaterial({ color: 0x1b2030, roughness: 0.7 });
  s.add(box(3.2, 0.12, 0.6, benchM, 0, 0.44, 3.2), box(0.08, 0.38, 0.5, trimM, -1.4, 0.19, 3.2), box(0.08, 0.38, 0.5, trimM, 1.4, 0.19, 3.2));
  const plaqueTex = X.label('aqplaque', '대형 회유 수조', { w: 512, h: 192, bg: '#0b1630', fg: '#bcd4ff', font: '600 64px Pretendard, sans-serif' });
  for (const sx of [-1, 1]) {
    const pl = mesh(new THREE.PlaneGeometry(0.62, 0.24), new THREE.MeshBasicMaterial({ map: plaqueTex, color: 0x6c7fa8 }), sx * 5.2, 1.45, SZ + 0.01, { cast: false, receive: false });
    s.add(pl);
  }
  const exit = mesh(new THREE.PlaneGeometry(0.42, 0.16), new THREE.MeshBasicMaterial({ map: X.label('aqexit', '비상구', { bg: '#0f7a3b' }), color: 0x9fdfae }), -RW + 0.01, 3.9, 4.2, { cast: false, receive: false });
  exit.rotation.y = PI / 2; s.add(exit);

  // ── the tank ────────────────────────────────────────────
  const glassM = new THREE.MeshBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.045, depthWrite: false, side: THREE.DoubleSide });
  for (const [a, b, c, d] of panes) s.add(seg(a, b, c, d, SILL, TOP, glassM));

  // floor: flat sand in front, rippled sand behind
  const sandM = new THREE.MeshStandardMaterial({ color: 0x5e5a4c, roughness: 1 });
  const front = new THREE.Shape([new THREE.Vector2(-SX, -SZ), new THREE.Vector2(-CX, 1), new THREE.Vector2(CX, 1), new THREE.Vector2(SX, -SZ)]);
  const fs = mesh(new THREE.ShapeGeometry(front), sandM, 0, SILL, 0, { cast: false });
  fs.rotation.x = -PI / 2; s.add(fs);
  const sg = new THREE.PlaneGeometry(SX * 2, SZ - BACK, 70, 50);
  sg.rotateX(-PI / 2);
  { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, Math.sin(x * 2.2 + Math.sin(z * 0.7) * 2) * 0.03 + Math.sin(x * 0.6 - z * 0.9) * 0.12 + 0.06); } sg.computeVertexNormals(); }
  s.add(mesh(sg, sandM, 0, SILL, (SZ + BACK) / 2, { cast: false }));

  // rockwork: big clusters at the sides and back, a few stones in front
  const rocks = [
    [-3.7, -5.6, 1.2, 1], [-2.7, -7.4, 1.0, 2], [-3.9, -3.8, 0.6, 3], [3.6, -6.0, 1.3, 4], [2.3, -7.8, 1.0, 5], [3.9, -3.9, 0.55, 6],
    [0.3, -8.3, 1.3, 7], [-1.0, -6.8, 0.55, 8], [1.3, -5.6, 0.4, 9], [-1.7, -2.3, 0.22, 10], [1.9, -2.0, 0.18, 11], [-0.4, -4.2, 0.25, 12],
  ];
  const rockM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  for (const [x, z, r, sd] of rocks) {
    const rk = mesh(rockGeo(r, sd), rockM, x, SILL + r * 0.2, z); rk.scale.y = 0.7;
    rk.rotation.y = sd; s.add(rk);
  }
  // back and side walls of the tank: dark rock face
  const bw = new THREE.PlaneGeometry(SX * 2 + 1, TOP + 1, 60, 30);
  { const p = bw.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * 1.3 + y * 0.7) * 0.35 + Math.sin(x * 3.7 - y * 2.1) * 0.12); } bw.computeVertexNormals(); }
  const backRockM = new THREE.MeshStandardMaterial({ color: 0x141c28, roughness: 1 });
  s.add(mesh(bw, backRockM, 0, (TOP + 1) / 2, BACK, { cast: false }));
  s.add(seg(-SX, BACK, -SX, SZ, 0, TOP + 0.5, backRockM), seg(SX, SZ, SX, BACK, 0, TOP + 0.5, backRockM));

  // the surface seen from below, light shafts, caustics
  const surfM = new THREE.MeshBasicMaterial({ map: radial('aqsurf', [[0, 'rgba(160,240,255,1)'], [0.45, 'rgba(40,150,200,0.85)'], [1, 'rgba(6,40,110,0.0)']]), transparent: true, fog: false, depthWrite: false, color: 0x9fe8ff });
  const surf = mesh(new THREE.PlaneGeometry(SX * 2.4, (SZ - BACK) * 1.6), surfM, 0, TOP + 0.05, -4.2, { cast: false, receive: false });
  surf.rotation.x = PI / 2; s.add(surf);
  const causTop = X.causticMaterial(0xbff4ff, 0.55, 3.2);
  const ct = mesh(new THREE.PlaneGeometry(SX * 2, -1 - BACK), causTop, 0, TOP, (BACK - 1) / 2, { cast: false, receive: false });
  ct.rotation.x = PI / 2; s.add(ct);
  const causFloor = X.causticMaterial(0x8fd6ff, 0.32, 4.5);
  const cf = mesh(new THREE.PlaneGeometry(SX * 2, -1 - BACK), causFloor, 0, SILL + 0.1, (BACK - 1) / 2, { cast: false, receive: false });
  cf.rotation.x = -PI / 2; s.add(cf);
  const causHall = X.causticMaterial(0x7fb4ff, 0.75, 2.2);
  const ch = mesh(new THREE.PlaneGeometry(9, 3.2), causHall, 0, 0.01, 0.6, { cast: false, receive: false });
  ch.rotation.x = -PI / 2; s.add(ch);

  const shaftTex = X.canvasTex('aqshaft', 128, 256, (g, w, h) => {
    for (let i = 0; i < 7; i++) {
      const cx = w * (0.15 + Math.random() * 0.7), bw2 = w * (0.04 + Math.random() * 0.12);
      const gr = g.createLinearGradient(cx - bw2, 0, cx + bw2, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${0.25 + Math.random() * 0.35})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(cx - bw2, 0, bw2 * 2, h);
    }
    g.globalCompositeOperation = 'destination-in';
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(0.55, 'rgba(0,0,0,0.45)'); v.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
  }, false);
  const camPos = new THREE.Vector3(2.7, 2.85, 4.9);
  const shafts = [];
  for (const [x, z, w, tilt, ph] of [[-0.6, -3.2, 2.6, 0.12, 0], [0.9, -4.6, 2.0, 0.18, 1.7], [-2.4, -5.8, 2.2, 0.1, 3.1], [2.6, -6.4, 2.4, 0.2, 4.4], [0.1, -7.4, 3.0, 0.14, 5.2], [-1.2, -2.1, 1.4, 0.16, 2.3]]) {
    const m = new THREE.MeshBasicMaterial({ map: shaftTex, color: 0x6fd6ff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const o = mesh(new THREE.PlaneGeometry(w, TOP - SILL + 0.3), m, x, (TOP + SILL) / 2 + 0.15, z, { cast: false, receive: false });
    o.rotation.y = Math.atan2(camPos.x - x, camPos.z - z); o.rotation.z = tilt;
    shafts.push({ m, ph }); s.add(o);
  }

  // kelp at the sides
  const kelp = [];
  const kelpM = new THREE.MeshStandardMaterial({ color: 0x5f6b2a, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x1a2208, emissiveIntensity: 0.5 });
  const kelpSpots = [[-3.9, -4.2], [-3.6, -4.6], [-4.1, -5.0], [-3.3, -4.0], [3.7, -4.4], [3.9, -4.9], [3.4, -4.1], [4.0, -6.2], [-1.8, -7.6], [-2.1, -7.2], [1.7, -8.0], [-4.0, -2.9], [4.1, -3.0]];
  for (const [x, z] of kelpSpots) {
    const h = 2.6 + Math.random() * 1.2, w = 0.12 + Math.random() * 0.08;
    const g = new THREE.PlaneGeometry(w, h, 1, 18);
    g.translate(0, h / 2, 0);
    const k = mesh(g, kelpM, x, SILL, z, { cast: true, receive: false });
    k.rotation.y = Math.random() * PI;
    kelp.push({ g, base: Float32Array.from(g.attributes.position.array), h, ph: Math.random() * 6 });
    s.add(k);
  }

  // bubbles from a vent in the left rocks
  const BUB = 60;
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.02, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.6, roughness: 0, emissive: 0x6fb6ff, emissiveIntensity: 0.6 }), BUB);
  const bub = Array.from({ length: BUB }, () => ({ y: Math.random() * (TOP - SILL), v: 0.5 + Math.random() * 0.4, ph: Math.random() * 6, k: 0.5 + Math.random() }));
  bubbles.frustumCulled = false; s.add(bubbles);

  // drifting particles in the water
  const SNOW = 700, snowP = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) snowP.set([(Math.random() - 0.5) * SX * 2, SILL + Math.random() * (TOP - SILL), BACK + Math.random() * (-1.2 - BACK)], i * 3);
  const snowG = new THREE.BufferGeometry(); snowG.setAttribute('position', new THREE.BufferAttribute(snowP, 3));
  const snow = new THREE.Points(snowG, new THREE.PointsMaterial({ color: 0xbfe6ff, size: 0.012, transparent: true, opacity: 0.35, depthWrite: false }));
  snow.frustumCulled = false; s.add(snow);

  // ── light ───────────────────────────────────────────────
  const sun = new THREE.SpotLight(0x9fdcff, 1.7, 0, 0.5, 0.6, 0);
  sun.position.set(0.5, 13, -4.6); sun.target.position.set(0, 0, -4.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.camera.near = 6; sun.shadow.camera.far = 16;
  s.add(sun, sun.target);
  const tankFill = new THREE.PointLight(0x2a6cff, 8, 9, 1.6); tankFill.position.set(0, 2.6, -2.6); s.add(tankFill);
  const out = new THREE.RectAreaLight(0x3a78ff, 2.2, CX * 2, TOP - SILL);
  out.position.set(0, (TOP + SILL) / 2, -0.9); out.lookAt(0, (TOP + SILL) / 2, 5); s.add(out);
  s.add(new THREE.HemisphereLight(0x1a3a80, 0x02040a, 0.5));

  // ── the 12 orange fish (interactive) ────────────────────
  const fL = 0.34;
  const fBody = paint(body(fL, 0.075, 0.42, 1.3, 0.62), 0xff4a08, 0xffb45a, 0.04);
  const fTail = fin((sh) => { sh.moveTo(0, 0); sh.quadraticCurveTo(0.05, 0.03, 0.11, 0.085); sh.quadraticCurveTo(0.085, 0, 0.11, -0.085); sh.quadraticCurveTo(0.05, -0.03, 0, 0); });
  const fDorsal = fin((sh) => { sh.moveTo(-0.07, 0); sh.quadraticCurveTo(-0.02, 0.07, 0.07, 0.075); sh.quadraticCurveTo(0.09, 0.03, 0.1, 0); sh.lineTo(-0.07, 0); });
  const fAnal = fin((sh) => { sh.moveTo(0.02, 0); sh.quadraticCurveTo(0.05, -0.045, 0.09, -0.04); sh.lineTo(0.08, 0); sh.lineTo(0.02, 0); });
  const fPec = fin((sh) => { sh.moveTo(0, 0); sh.quadraticCurveTo(0.03, 0.05, 0.06, 0.035); sh.lineTo(0, 0.01); }, 'flat');
  const fBodyM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.05, emissive: 0xff4a00, emissiveIntensity: 0.22 });
  const fFinM = new THREE.MeshStandardMaterial({ color: 0xff8a2a, roughness: 0.5, emissive: 0xff5a10, emissiveIntensity: 0.3, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
  const eyeG = new THREE.SphereGeometry(0.011, 10, 8), eyeM = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.05 });

  const BX = SX - 0.4, BY0 = SILL + 0.3, BY1 = TOP - 0.35, BZ0 = BACK + 0.6;
  const fishes = [];
  for (let i = 0; i < FISH; i++) {
    const g = new THREE.Group();
    g.add(mesh(fBody, fBodyM, 0, 0, 0, { receive: false }));
    const tp = new THREE.Group(); tp.position.z = -fL * 0.53;
    tp.add(mesh(fTail, fFinM, 0, 0, 0, { receive: false }));
    g.add(tp);
    g.add(mesh(fDorsal, fFinM, 0, 0.088, -0.02, { receive: false }), mesh(fAnal, fFinM, 0, -0.07, -0.05, { receive: false }));
    for (const sx of [-1, 1]) {
      const pf = mesh(fPec, fFinM, sx * 0.025, -0.02, 0.05, { receive: false }); pf.scale.x = sx; g.add(pf);
      g.add(mesh(eyeG, eyeM, sx * 0.024, 0.018, 0.11, { cast: false }));
    }
    const k = 1.35 + Math.random() * 0.45;
    g.scale.setScalar(k);
    s.add(g);
    fishes.push({
      g, tp,
      pos: new THREE.Vector3((Math.random() - 0.5) * 2 * (CX - 0.4), BY0 + Math.random() * 1.6, -1.8 - Math.random() * 3),
      vel: new THREE.Vector3(), wander: new THREE.Vector3(),
      off: new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.4) * 0.9, -Math.random() * 0.4),
      cruise: 0.32 + Math.random() * 0.22, phase: Math.random() * 6, mill: Math.random() * 6.3,
    });
  }
  const newWander = (f) => f.wander.set((Math.random() - 0.5) * 2 * (CX + 0.4), BY0 + Math.random() * (BY1 - BY0 - 0.8), -1.8 - Math.random() * 4.2);
  fishes.forEach(newWander);

  // ── silver bait ball ────────────────────────────────────
  const tU = { value: 0 };
  const sBody = paint(body(0.17, 0.02, 0.5, 1.15, 0.7), 0x2c4258, 0xe8f0f6, 0.02);
  const sTail = fin((sh) => { sh.moveTo(0, 0); sh.lineTo(0.04, 0.026); sh.lineTo(0.03, 0); sh.lineTo(0.04, -0.026); sh.lineTo(0, 0); });
  sTail.translate(0, 0, -0.085);
  paint(sTail, 0x3a5068, 0x9fb2c4);
  sBody.deleteAttribute('uv'); sTail.deleteAttribute('uv');
  const sGeo = mergeGeometries([sBody.toNonIndexed(), sTail.toNonIndexed()]);
  const NB = 260;
  const sM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide });
  sM.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = tU;
    sh.vertexShader = 'attribute float aPh;\nuniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
      float tw = smoothstep(0.03, -0.12, transformed.z);
      transformed.x += sin(uTime * 15.0 + aPh - transformed.z * 28.0) * 0.016 * tw;`);
  };
  const ball = new THREE.InstancedMesh(sGeo, sM, NB);
  const aPh = new Float32Array(NB).map(() => Math.random() * 6.3);
  ball.geometry.setAttribute('aPh', new THREE.InstancedBufferAttribute(aPh, 1));
  ball.castShadow = true; ball.frustumCulled = false; s.add(ball);
  const school = Array.from({ length: NB }, () => { const r = 0.25 + Math.pow(Math.random(), 0.5) * 0.85; return { r, a: Math.random() * PI * 2, h: (Math.random() - 0.5) * 2 * Math.sqrt(Math.max(0.05, 1 - (r / 1.15) ** 2)) * 0.75, ph: Math.random() * 6, k: 0.8 + Math.random() * 0.4 }; });
  const ballC = new THREE.Vector3(1.4, 3.0, -4.6), ballGoal = ballC.clone();
  let ballSquash = 1;

  // ── shark ──────────────────────────────────────────────
  const SL = 2.5;
  const shark = new THREE.Group();
  const shM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const shFinM = new THREE.MeshStandardMaterial({ color: 0x5d6b78, roughness: 0.6, side: THREE.DoubleSide });
  shark.add(mesh(paint(body(SL, 0.25, 0.82, 1, 0.55), 0x5a6876, 0xe9edf0, -0.05), shM, 0, 0, 0, { receive: false }));
  shark.add(mesh(fin((sh) => { sh.moveTo(-0.2, 0); sh.quadraticCurveTo(0.0, 0.25, 0.22, 0.42); sh.quadraticCurveTo(0.16, 0.15, 0.3, 0); sh.lineTo(-0.2, 0); }), shFinM, 0, 0.2, 0.05));
  for (const sx of [-1, 1]) {
    const pf = mesh(fin((sh) => { sh.moveTo(0, -0.12); sh.quadraticCurveTo(0.3, 0.05, 0.62, 0.38); sh.quadraticCurveTo(0.35, 0.28, 0, 0.18); sh.lineTo(0, -0.12); }, 'flat'), shFinM, sx * 0.14, -0.1, 0.35);
    pf.scale.x = sx; pf.rotation.z = -sx * 0.25; shark.add(pf);
  }
  const shTail = new THREE.Group(); shTail.position.z = -SL * 0.5;
  shTail.add(mesh(fin((sh) => { sh.moveTo(0, 0); sh.quadraticCurveTo(0.25, 0.15, 0.58, 0.6); sh.quadraticCurveTo(0.42, 0.12, 0.44, 0); sh.quadraticCurveTo(0.36, -0.08, 0.3, -0.32); sh.quadraticCurveTo(0.15, -0.08, 0, 0); }), shFinM, 0, 0, 0));
  shark.add(shTail); s.add(shark);

  // ── manta ray ──────────────────────────────────────────
  const MX = 22, MZ = 9, mantaG = new THREE.BufferGeometry();
  const mBase = [], mIdx = [];
  for (let i = 0; i <= MX; i++) {
    const x = i / MX * 2 - 1, ax = Math.abs(x), chord = 0.62 * Math.pow(1 - Math.pow(ax, 1.6), 0.8) + 0.02, sweep = -Math.pow(ax, 1.5) * 0.45;
    for (let j = 0; j <= MZ; j++) { const v = j / MZ * 2 - 1; mBase.push(x * 1.15, -Math.abs(v) * 0.05 * (1 - ax), sweep + v * chord * (v > 0 ? 0.75 : 1)); }
  }
  for (let i = 0; i < MX; i++) for (let j = 0; j < MZ; j++) { const a = i * (MZ + 1) + j, b = a + MZ + 1; mIdx.push(a, b, a + 1, b, b + 1, a + 1); }
  mantaG.setAttribute('position', new THREE.Float32BufferAttribute(mBase.slice(), 3)); mantaG.setIndex(mIdx); mantaG.computeVertexNormals();
  const manta = new THREE.Group();
  manta.add(mesh(mantaG, new THREE.MeshStandardMaterial({ color: 0x232c38, roughness: 0.7, side: THREE.DoubleSide }), 0, 0, 0, { receive: false }));
  const mt = mesh(new THREE.CylinderGeometry(0.004, 0.02, 1.1, 6), new THREE.MeshStandardMaterial({ color: 0x1c232d }), 0, 0, -0.95, { receive: false });
  mt.rotation.x = PI / 2; manta.add(mt);
  s.add(manta);

  // where the hand is, a faint warm bloom on the glass
  const touch = mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ map: X.glow(), color: 0xffa05a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 0, 1.35, -0.97, { cast: false, receive: false });
  s.add(touch);

  const target = new THREE.Vector3(), des = new THREE.Vector3(), push = new THREE.Vector3(), dummy = new THREE.Object3D(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let lastSeen = -99, hadTarget = false;

  const camera = cctvCam(64, camPos.toArray(), [-0.3, 2.3, -3.0], { zoom: 40, zoomLook: [0, 1.9, -2.0] });

  return {
    scene: s, camera, exposure: 0.95,
    update(dt, t, inp, focused) {
      dt = Math.min(dt, 0.05);
      tU.value = t;
      for (const m of [causTop, causFloor, causHall]) m.uniforms.uTime.value = t;
      shafts.forEach((sh) => { sh.m.opacity = 0.26 + 0.14 * Math.sin(t * 0.4 + sh.ph) + 0.06 * Math.sin(t * 1.3 + sh.ph * 2); });

      // sensors → a point at the centre pane, low, left to right seen from the hall
      let sum = 0, n = 0;
      inp.ir.forEach((v, i) => { if (v) { sum += i; n++; } });
      if (n) { target.set(-1.8 + (sum / n) / 3 * 3.6, SILL + 0.85, -1.55); lastSeen = t; hadTarget = true; }
      const gathering = n > 0;
      const scattering = !gathering && hadTarget && t - lastSeen < 1.1;
      touch.position.x += (target.x - touch.position.x) * (1 - Math.exp(-dt * 8));
      touch.material.opacity += ((gathering ? 0.16 : 0) - touch.material.opacity) * (1 - Math.exp(-dt * 4));

      for (const f of fishes) {
        let max = f.cruise, rate = 1.2;
        if (gathering) {
          des.copy(target).add(f.off).sub(f.pos);
          max = 1.6 * Math.min(1, des.length() / 0.4); rate = 3.0;
          if (des.length() < 0.5) { des.x += Math.sin(t * 0.7 + f.mill) * 0.4; des.z += Math.cos(t * 0.5 + f.mill) * 0.1; max = Math.max(max, 0.35); }
        } else if (scattering) {
          des.copy(f.pos).sub(target); des.y += 0.2; des.z -= 0.6;
          max = 2.4; rate = 4;
        } else {
          if (f.pos.distanceTo(f.wander) < 0.3 || Math.random() < dt * 0.1) newWander(f);
          des.copy(f.wander).sub(f.pos);
        }
        if (des.lengthSq() > 1e-8) des.setLength(max); else des.set(0, 0, 0);
        for (const o of fishes) {
          if (o === f) continue;
          push.copy(f.pos).sub(o.pos);
          const d = push.length();
          if (d < 0.42 && d > 1e-5) des.addScaledVector(push, (0.42 - d) * 5 / d);
        }
        const zf = zFront(f.pos.x) - 0.28;
        if (f.pos.x > BX) des.x -= 0.6; if (f.pos.x < -BX) des.x += 0.6;
        if (f.pos.y > BY1) des.y -= 0.5; if (f.pos.y < BY0) des.y += 0.5;
        if (f.pos.z > zf) des.z -= 0.8; if (f.pos.z < BZ0) des.z += 0.5;
        const hzD = Math.hypot(des.x, des.z);
        des.y = THREE.MathUtils.clamp(des.y, -0.5 * hzD - 0.1, 0.5 * hzD + 0.1);

        f.vel.lerp(des, 1 - Math.exp(-dt * rate));
        f.pos.addScaledVector(f.vel, dt);
        f.pos.x = THREE.MathUtils.clamp(f.pos.x, -BX - 0.1, BX + 0.1);
        f.pos.y = THREE.MathUtils.clamp(f.pos.y, BY0 - 0.1, BY1 + 0.1);
        f.pos.z = THREE.MathUtils.clamp(f.pos.z, BZ0 - 0.1, zf + 0.12);

        f.g.position.copy(f.pos);
        const sp = f.vel.length(), hz = Math.hypot(f.vel.x, f.vel.z);
        if (hz > 0.01) {
          dummy.position.copy(f.pos);
          dummy.lookAt(f.pos.x + f.vel.x, f.pos.y + THREE.MathUtils.clamp(f.vel.y, -0.35 * hz, 0.35 * hz), f.pos.z + f.vel.z);
          f.g.quaternion.slerp(dummy.quaternion, 1 - Math.exp(-dt * 4));
        }
        f.phase += dt * (6 + sp * 9);
        f.tp.rotation.y = Math.sin(f.phase) * (0.3 + Math.min(sp, 1.5) * 0.35);
      }

      // bait ball: drifts slowly; with a hand present it comes forward and tightens above the orange fish
      if (gathering) ballGoal.set(target.x * 0.6, 2.55, -2.6);
      else if (Math.random() < dt * 0.05 || ballGoal.distanceTo(ballC) < 0.2) ballGoal.set((Math.random() - 0.5) * 4, 2.4 + Math.random() * 1.1, -3.6 - Math.random() * 2.4);
      ballC.lerp(ballGoal, 1 - Math.exp(-dt * (gathering ? 0.9 : 0.25)));
      ballSquash += ((gathering ? 0.72 : 1) - ballSquash) * (1 - Math.exp(-dt * 1.5));
      for (let i = 0; i < NB; i++) {
        const b = school[i], r = b.r * ballSquash;
        b.a += dt * (0.95 / b.r);
        p.set(ballC.x + Math.cos(b.a) * r, ballC.y + b.h * ballSquash * 0.8 + Math.sin(b.a * 2 + b.ph) * 0.06, ballC.z + Math.sin(b.a) * r * 0.8);
        dummy.position.copy(p);
        dummy.lookAt(p.x - Math.sin(b.a), p.y + Math.cos(b.a * 2 + b.ph) * 0.12, p.z + Math.cos(b.a) * 0.8);
        sc.setScalar(b.k);
        ball.setMatrixAt(i, m4.compose(p, dummy.quaternion, sc));
      }
      ball.instanceMatrix.needsUpdate = true;

      // shark: a slow loop at the back of the tank
      const sa = t * 0.13;
      shark.position.set(Math.cos(sa) * 3.0, 2.2 + Math.sin(sa * 2.3) * 0.25, -5.4 + Math.sin(sa) * 1.6);
      dummy.position.copy(shark.position);
      dummy.lookAt(shark.position.x - Math.sin(sa) * 3.0, shark.position.y, shark.position.z + Math.cos(sa) * 1.6);
      shark.quaternion.copy(dummy.quaternion);
      shark.rotateY(Math.sin(t * 1.4) * 0.05); shark.rotateZ(0.12);
      shTail.rotation.y = Math.sin(t * 1.4 - 0.6) * 0.32;

      // manta: higher, the other way round, wings flapping
      const ma = -t * 0.1 + 2;
      manta.position.set(Math.cos(ma) * 2.6 + 0.3, 3.55 + Math.sin(t * 0.3) * 0.2, -5.0 + Math.sin(ma) * 1.4);
      dummy.position.copy(manta.position);
      dummy.lookAt(manta.position.x + Math.sin(ma) * 2.6, manta.position.y + Math.cos(t * 0.3) * 0.06, manta.position.z - Math.cos(ma) * 1.4);
      manta.quaternion.copy(dummy.quaternion); manta.rotateZ(-0.12);
      const mp = mantaG.attributes.position;
      for (let i = 0; i < mp.count; i++) {
        const x = mBase[i * 3], ax = Math.abs(x) / 1.15;
        mp.setY(i, mBase[i * 3 + 1] + Math.sin(t * 1.5 - ax * 1.8 + mBase[i * 3 + 2] * 1.2) * 0.32 * Math.pow(ax, 1.6));
      }
      mp.needsUpdate = true; mantaG.computeVertexNormals();

      for (const k of kelp) {
        const a = k.g.attributes.position;
        for (let i = 0; i < a.count; i++) {
          const y = k.base[i * 3 + 1], u = y / k.h;
          a.setX(i, k.base[i * 3] + Math.sin(t * 0.7 + k.ph + y * 1.4) * 0.22 * u * u);
          a.setZ(i, Math.sin(t * 0.5 + k.ph + y * 1.1) * 0.14 * u * u);
        }
        a.needsUpdate = true;
      }

      for (let i = 0; i < BUB; i++) {
        const b = bub[i];
        b.y += b.v * dt;
        if (b.y > TOP - SILL - 0.1) b.y = 0;
        p.set(-3.3 + Math.sin(t * 3 + b.ph) * 0.03 + b.y * 0.05, SILL + 0.6 + b.y, -4.0 + Math.cos(t * 2.4 + b.ph) * 0.03);
        sc.setScalar(b.k * (0.6 + b.y * 0.25));
        bubbles.setMatrixAt(i, m4.compose(p, q.identity(), sc));
      }
      bubbles.instanceMatrix.needsUpdate = true;

      const sp2 = snowG.attributes.position;
      for (let i = 0; i < SNOW; i++) {
        let y = sp2.getY(i) - dt * 0.03, x = sp2.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.02;
        if (y < SILL) y = TOP;
        sp2.setXY(i, x, y);
      }
      sp2.needsUpdate = true;

      camera.userData.step(dt, t, focused);
    },
    get busy() { return false; },
  };
}
