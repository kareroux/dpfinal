// Live feed 2: 뽑기. Turning the real machine raises or lowers `level` (0..1).
// The carnival lights come on bulb by bulb with it; at full, the machine shakes,
// drops a capsule, and the capsule rolls out and opens.
import * as THREE from 'three';
import * as X from './tex.js?v=3';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { box, mesh, newScene, cctvCam } from './rooms.js?v=3';

const PI = Math.PI;
const WARM = [0xffe2b0, 0xffd08a, 0xfff0d0];
const PALETTE = [0xff4d6d, 0xffd166, 0x2ec4b6, 0x4cc9f0, 0xff8fab, 0xffaa5a, 0x9b5de5];

// real photo-scanned surfaces (Poly Haven, CC0), the same ones the tank feed uses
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
    const c = phCache.get(key).clone(); c.repeat.set(rx, ry);
    return c;
  };
  return new THREE.MeshStandardMaterial({ map: load('diff', true), normalMap: load('nor_gl', false), roughnessMap: load('rough', false), ...o });
}

function catenary(a, b, sag, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    pts.push(new THREE.Vector3().lerpVectors(a, b, u).add(new THREE.Vector3(0, -sag * 4 * u * (1 - u), 0)));
  }
  return pts;
}

export function createGacha(ctx) {
  const s = newScene(ctx, 0x0b2a38, 0.085, 0.15);

  // ── the hallway: one of the aquarium's corridors after closing, tank windows glowing down both walls ──
  const HW = 2.4, HH = 3.6, HBACK = -16, HFRONT = 5;
  const floorM = photo('concrete_floor_worn_001', 3, 8, { color: 0x5e7e8c, roughness: 0.5, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.72 });
  const fl = mesh(new THREE.PlaneGeometry(HW * 2, HFRONT - HBACK), floorM, 0, 0.004, (HFRONT + HBACK) / 2, { cast: false });
  fl.rotation.x = -PI / 2; s.add(fl);
  // a real mirror under the semi-transparent floor, as in the tank feed: the bulbs and tank glow reflect in the concrete
  const refl = new Reflector(new THREE.PlaneGeometry(HW * 2, HFRONT - HBACK), { textureWidth: 1024, textureHeight: 1024, color: 0x8fa8b4, clipBias: 0.003 });
  refl.rotation.x = -PI / 2; refl.position.set(0, 0, (HFRONT + HBACK) / 2); s.add(refl);
  const wallM = photo('plastered_wall_04', 6, 1.2, { color: 0x3e6474 });
  const darkM = photo('plastered_wall_04', 2, 6, { color: 0x1e3640 });
  for (const sx of [-1, 1]) {
    const w = mesh(new THREE.PlaneGeometry(HFRONT - HBACK, HH), wallM, sx * HW, HH / 2, (HFRONT + HBACK) / 2, { cast: false });
    w.rotation.y = -sx * PI / 2; s.add(w);
  }
  const ceil = mesh(new THREE.PlaneGeometry(HW * 2, HFRONT - HBACK), darkM, 0, HH, (HFRONT + HBACK) / 2, { cast: false });
  ceil.rotation.x = PI / 2; s.add(ceil);
  const endWall = mesh(new THREE.PlaneGeometry(HW * 2, HH), darkM, 0, HH / 2, HBACK, { cast: false }); s.add(endWall);
  // green exit sign at the far end
  s.add(box(0.5, 0.18, 0.04, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.6, 0.6) }), 0, 2.9, HBACK + 0.05, { cast: false }));
  // skirting and a ceiling trim line, like the hall
  const trimM = new THREE.MeshStandardMaterial({ color: 0x7f98a2, roughness: 0.45 });
  for (const sx of [-1, 1]) {
    s.add(box(0.03, 0.1, HFRONT - HBACK, trimM, sx * (HW - 0.015), 0.05, (HFRONT + HBACK) / 2, { cast: false }));
  }
  // tank windows: blue glow that fades into the dark down the corridor
  const tankTex = X.vGradient('ghtank', '#9cecf0', '#1f86b8');
  const winM = new THREE.MeshBasicMaterial({ map: tankTex });
  const frameM = new THREE.MeshStandardMaterial({ color: 0x0c1a22, roughness: 0.6 });
  for (const z of [-1.6, -6.2, -10.8]) {
    for (const sx of [-1, 1]) {
      const w = mesh(new THREE.PlaneGeometry(3.2, 2.3), winM, sx * (HW - 0.02), 1.65, z, { cast: false, receive: false });
      w.rotation.y = -sx * PI / 2; s.add(w);
      s.add(box(0.06, 2.45, 0.08, frameM, sx * (HW - 0.03), 1.65, z - 1.64, { cast: false }));
      s.add(box(0.06, 2.45, 0.08, frameM, sx * (HW - 0.03), 1.65, z + 1.64, { cast: false }));
      s.add(box(0.06, 0.08, 3.36, frameM, sx * (HW - 0.03), 0.46, z, { cast: false }));
      s.add(box(0.06, 0.08, 3.36, frameM, sx * (HW - 0.03), 2.84, z, { cast: false }));
    }
  }
  // the nearest pair of windows actually light the corridor (and the machine) blue
  for (const sx of [-1, 1]) {
    const l = new THREE.RectAreaLight(0x7fdcff, 3.2, 3.2, 2.3);
    l.position.set(sx * (HW - 0.05), 1.65, -1.6); l.lookAt(0, 1.65, -1.6); s.add(l);
  }

  // ── display platform: the machine stands on it; a clear funnel is set into its top beside the machine ──
  const PLINTH = 0.25;
  const FC = new THREE.Vector3(-0.62, PLINTH, 0.72), FR = 0.3, FD = 0.13;   // funnel centre (on the platform top), rim radius, depth
  {
    const sh = new THREE.Shape([new THREE.Vector2(-1.05, 0.62), new THREE.Vector2(0.62, 0.62), new THREE.Vector2(0.62, -1.12), new THREE.Vector2(-1.05, -1.12)]);
    const hole = new THREE.Path(); hole.absarc(FC.x, -FC.z, FR + 0.01, 0, PI * 2, true); sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: PLINTH, bevelEnabled: false, curveSegments: 48 });
    g.rotateX(-PI / 2);
    { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.6, uv.getY(i) * 0.6); }
    s.add(mesh(g, photo('concrete_floor_worn_001', 1, 1, { color: 0x7896a2 }), 0, 0, 0, { cast: false }));
    const edgeM = new THREE.MeshStandardMaterial({ color: 0x9fb4bd, roughness: 0.35, metalness: 0.8 });
    s.add(box(1.69, 0.02, 0.02, edgeM, -0.215, PLINTH, 1.13, { cast: false }));
  }
  // the funnel: clear acrylic bowl with a chrome rim, narrowing to the pipe
  const acrylic = new THREE.MeshPhysicalMaterial({ color: 0xa8d8ee, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1 });
  {
    const prof = [new THREE.Vector2(0.075, -FD - 0.22), new THREE.Vector2(0.075, -FD), new THREE.Vector2(FR, 0)];
    s.add(mesh(new THREE.LatheGeometry(prof, 64), acrylic, FC.x, FC.y, FC.z, { cast: false, receive: false }));
    const rim = mesh(new THREE.TorusGeometry(FR + 0.012, 0.012, 10, 64), new THREE.MeshStandardMaterial({ color: 0xdadde2, metalness: 1, roughness: 0.15 }), FC.x, FC.y + 0.004, FC.z);
    rim.rotation.x = PI / 2; s.add(rim);
  }
  // the clear pipe: out of the platform, along the floor, up the wall and away down the corridor toward the tanks
  const PX = -1.3, PZ = -0.95;   // the riser: straight up behind the machine, in view of the camera
  const pipe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(FC.x, PLINTH - FD - 0.2, FC.z), new THREE.Vector3(FC.x, 0.12, FC.z - 0.2), new THREE.Vector3(FC.x, 0.12, -0.4),
    new THREE.Vector3(FC.x - 0.15, 0.12, -0.75), new THREE.Vector3(PX + 0.15, 0.13, PZ), new THREE.Vector3(PX, 0.3, PZ),
    new THREE.Vector3(PX, 1.6, PZ), new THREE.Vector3(PX, 3.05, PZ), new THREE.Vector3(PX + 0.05, 3.3, PZ - 0.3),
    new THREE.Vector3(PX + 0.1, 3.38, PZ - 0.9), new THREE.Vector3(PX + 0.1, 3.38, -6), new THREE.Vector3(PX + 0.1, 3.38, HBACK + 0.5),
], false, 'centripetal');
  s.add(mesh(new THREE.TubeGeometry(pipe, 600, 0.085, 16), acrylic, 0, 0, 0, { cast: false, receive: false }));
  for (const y of [1.2, 2.4]) s.add(box(0.03, 0.03, 0.03, new THREE.MeshStandardMaterial({ color: 0x9fb4bd, metalness: 0.8, roughness: 0.35 }), PX, y, PZ - 0.1, { cast: false }));

  // ── machine ──
  const machine = new THREE.Group();
  machine.position.y = PLINTH;
  s.add(machine);
  const red = new THREE.MeshPhysicalMaterial({ color: 0xb00d24, metalness: 0.15, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd4a640, metalness: 1, roughness: 0.25 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xdadde2, metalness: 1, roughness: 0.15 });
  machine.add(mesh(new THREE.CylinderGeometry(0.36, 0.41, 0.74, 48), red, 0, 0.37, 0));
  for (const y of [0.05, 0.74]) {
    const tr = mesh(new THREE.TorusGeometry(y > 0.5 ? 0.365 : 0.41, 0.016, 10, 64), gold, 0, y, 0); tr.rotation.x = PI / 2; machine.add(tr);
  }
  machine.add(mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.08, 48), red, 0, 0.78, 0));
  // front: coin plate, knob with handle, chute with flap
  const plate = box(0.22, 0.2, 0.03, gold, 0, 0.48, 0.37); machine.add(plate);
  const knob = new THREE.Group(); knob.position.set(0, 0.48, 0.395);
  const disc = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 32), chrome, 0, 0, 0); disc.rotation.x = PI / 2; knob.add(disc);
  knob.add(box(0.16, 0.03, 0.035, chrome, 0, 0, 0.02));
  machine.add(knob);
  machine.add(box(0.17, 0.13, 0.05, new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9 }), 0, 0.17, 0.37, { cast: false }));
  const flapPivot = new THREE.Group(); flapPivot.position.set(0, 0.235, 0.4);
  flapPivot.add(box(0.16, 0.12, 0.01, chrome, 0, -0.06, 0, { cast: false }));
  machine.add(flapPivot);
  const tray = box(0.24, 0.03, 0.16, gold, 0, 0.09, 0.44); machine.add(tray);

  // globe
  const GY = 0.82 + 0.4, GR = 0.42;
  const globe = mesh(new THREE.SphereGeometry(GR, 64, 40),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, thickness: 0.05, roughness: 0.03, ior: 1.45, metalness: 0, envMapIntensity: 1.6, transparent: true }),
    0, GY, 0, { cast: false, receive: false });
  machine.add(globe);
  machine.add(mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.08, 32), red, 0, GY + GR - 0.01, 0));
  machine.add(mesh(new THREE.SphereGeometry(0.05, 24, 16), gold, 0, GY + GR + 0.06, 0));

  // capsules inside the globe
  const CAPS = 46, CR = 0.06;
  const capsMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(CR, 20, 14), new THREE.MeshPhysicalMaterial({ roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }), CAPS);
  capsMesh.castShadow = true;
  const caps = [];
  const col = new THREE.Color();
  for (let tries = 0; caps.length < CAPS && tries < 5000; tries++) {
    const p = new THREE.Vector3((Math.random() - 0.5) * 2, -Math.random(), (Math.random() - 0.5) * 2).multiplyScalar(GR - CR - 0.01);
    if (p.length() > GR - CR - 0.01 || p.y > 0.05) continue;
    if (caps.some(c => c.base.distanceTo(p) < CR * 1.9)) continue;
    caps.push({ base: p, ph: Math.random() * 6 });
  }
  caps.forEach((c, i) => capsMesh.setColorAt(i, col.set(PALETTE[i % PALETTE.length])));
  capsMesh.position.y = GY;
  machine.add(capsMesh);

  // ── bulbs ── order of lighting: machine ring → sign border → string lights
  const bulbPos = [], bulbBase = [];
  const addBulb = (v, c = 0xffd9a0) => { bulbPos.push(v); bulbBase.push(new THREE.Color(c)); };
  for (let i = 0; i < 24; i++) {
    const a = PI / 2 - (i / 24) * PI * 2;
    addBulb(new THREE.Vector3(Math.cos(a) * 0.39, PLINTH + 0.62, Math.sin(a) * 0.39), i % 2 ? 0xffe2a8 : 0xff9f7a);
  }
  // sign
  const sign = new THREE.Group(); sign.position.set(0, 2.55, -0.9);
  const signTex = X.label('gsign', '뽑기', { w: 512, h: 192, bg: '#7c0c18', fg: '#ffe3a3', font: 'bold 120px Pretendard, sans-serif' });
  const signM = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.5 });
  sign.add(box(1.5, 0.56, 0.06, [gold, gold, gold, gold, signM, gold], 0, 0, 0, { cast: false }));
  s.add(sign);
  const cableM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 });
  for (const x of [-0.6, 0.6]) s.add(box(0.008, HH - 2.83, 0.008, cableM, x, (HH + 2.83) / 2, -0.9, { cast: false }));
  const sw = 0.8, sh = 0.34;
  const border = [];
  for (let i = 0; i <= 10; i++) border.push([-sw + i * 0.16, sh]);
  for (let i = 1; i <= 4; i++) border.push([sw, sh - i * 0.136]);
  for (let i = 1; i <= 10; i++) border.push([sw - i * 0.16, -sh]);
  for (let i = 1; i <= 3; i++) border.push([-sw, -sh + i * 0.136]);
  border.forEach(([x, y]) => addBulb(new THREE.Vector3(x, 2.55 + y, -0.86), 0xfff0c8));
  // string lights
  const strings = [
    [new THREE.Vector3(-HW + 0.05, 3.45, 0.6), new THREE.Vector3(HW - 0.05, 3.45, 0.6), 0.45, 14],
    [new THREE.Vector3(-HW + 0.05, 3.45, -2.6), new THREE.Vector3(HW - 0.05, 3.45, -2.6), 0.45, 14],
    [new THREE.Vector3(-HW + 0.08, 3.4, 2.4), new THREE.Vector3(-HW + 0.08, 3.4, -9), 0.3, 22],
    [new THREE.Vector3(HW - 0.08, 3.4, 2.4), new THREE.Vector3(HW - 0.08, 3.4, -9), 0.3, 22],
  ];
  const wireM = new THREE.LineBasicMaterial({ color: 0x15110c });
  strings.forEach(([a, b, sag, n], si) => {
    const pts = catenary(a, b, sag, n);
    s.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
    pts.slice(1, -1).forEach((p, i) => addBulb(p.clone().add(new THREE.Vector3(0, -0.05, 0)), WARM[(i + si) % WARM.length]));
  });
  const NB = bulbPos.length;
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 12, 8), new THREE.MeshBasicMaterial(), NB);
  bulbPos.forEach((p, i) => bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
  s.add(bulbs);
  const haloGeo = new THREE.BufferGeometry().setFromPoints(bulbPos);
  const haloCol = new Float32Array(NB * 3);
  haloGeo.setAttribute('color', new THREE.BufferAttribute(haloCol, 3));
  const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial({ size: 0.16, map: X.glow(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  s.add(halos);

  // lights
  s.add(new THREE.HemisphereLight(0x7fc8dc, 0x0a1c24, 0.35));
  const inner = new THREE.PointLight(0xffc27a, 0, 2.5, 2); inner.position.set(0, GY, 0); machine.add(inner);
  const key = new THREE.SpotLight(0xffe0b8, 0, 7, 0.55, 0.7, 1.6);
  key.position.set(0.6, 3.6, 1.6); key.target.position.set(0, 0.7, 0);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006;
  s.add(key, key.target);
  const fills = [[-2.2, 2.7, 0.2, 0xff8a5a], [2.2, 2.7, 0.2, 0xffd28a], [0, 1.7, 0.9, 0xffe6b0]].map(([x, y, z, c]) => {
    const l = new THREE.PointLight(c, 0, 6, 2); l.position.set(x, y, z); s.add(l); return l;
  });
  // a cool downlight always on the machine, so it stands out in the dark corridor even before anyone turns it
  const down = new THREE.SpotLight(0xd8f2ff, 1.4, 0, 0.32, 0.65, 0);
  down.position.set(0, HH - 0.05, 0.4); down.target.position.set(0, 0.6, 0);
  down.castShadow = true; down.shadow.mapSize.set(1024, 1024); down.shadow.bias = -0.0006;
  s.add(down, down.target);
  s.add(box(0.36, 0.04, 0.36, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.5, 1.6) }), 0, HH - 0.02, 0.4, { cast: false }));

  // prize capsule, confetti, orb
  const prize = new THREE.Group();
  const pc = PALETTE[Math.floor(Math.random() * PALETTE.length)];
  const topHalf = mesh(new THREE.SphereGeometry(0.07, 32, 16, 0, PI * 2, 0, PI / 2), new THREE.MeshStandardMaterial({ color: pc, roughness: 0.2, side: THREE.DoubleSide }), 0, 0, 0);
  const botHalf = mesh(new THREE.SphereGeometry(0.07, 32, 16, 0, PI * 2, PI / 2, PI / 2), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.25, side: THREE.DoubleSide }), 0, 0, 0);
  const spin = new THREE.Group(); spin.add(topHalf, botHalf); prize.add(spin);
  prize.visible = false; s.add(prize);
  const orb = mesh(new THREE.SphereGeometry(0.028, 20, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1.3) }), 0, 0, 0, { cast: false });
  const orbHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: X.glow(), color: 0xffb070, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  orbHalo.scale.setScalar(0.5); orb.add(orbHalo);
  const orbLight = new THREE.PointLight(0xffb070, 0, 3, 2); orb.add(orbLight);
  orb.visible = false; s.add(orb);

  const CONF = 240;
  const conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.03, 0.016), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
  const cf = Array.from({ length: CONF }, (_, i) => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12) }));
  cf.forEach((c, i) => conf.setColorAt(i, new THREE.Color(PALETTE[i % PALETTE.length]).multiplyScalar(0.8)));
  conf.visible = false; s.add(conf);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), v3 = new THREE.Vector3(), cc = new THREE.Color();
  let prevLevel = 0, motion = 0, jt = -1, fired = false, swirl = 0, fade = 0, rearmed = false;

  const EXIT = new THREE.Vector3(0, PLINTH + 0.17, 0.4), CY = PLINTH + 0.07;
  const rollA = new THREE.Vector3(0, CY, EXIT.z + 0.18), rollMid = new THREE.Vector3(-0.08, CY, 0.86), entry = new THREE.Vector3(), pp = new THREE.Vector3();
  const a0 = Math.atan2(0.86 - FC.z, -0.08 - FC.x) - 0.35; entry.set(FC.x + Math.cos(a0) * FR, CY, FC.z + Math.sin(a0) * FR);
  let sent = false;

  function startJackpot() {
    jt = 0; fired = true; fade = 1; rearmed = false; sent = false;
    const c = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    topHalf.material.color.set(c);
    topHalf.position.set(0, 0, 0); topHalf.rotation.set(0, 0, 0);
    spin.rotation.set(0, 0, 0);
    prize.visible = false; orb.visible = false; conf.visible = false;
  }

  function burst(at) {
    conf.visible = true;
    cf.forEach(c => {
      c.p.copy(at);
      const a = Math.random() * PI * 2, up = 1.6 + Math.random() * 1.8, out = 0.4 + Math.random() * 0.9;
      c.v.set(Math.cos(a) * out, up, Math.sin(a) * out);
      c.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    });
  }

  const camera = cctvCam(56, [1.0, 1.7, 3.4], [-0.1, 1.15, -1.0], { zoom: 48, zoomLook: [0, 1.35, -0.2] });

  return {
    scene: s, camera, exposure: 1.0, bloom: 0.6, clean: 1, vignette: 1.3,
    get busy() { return jt >= 0 && jt < 7; },
    update(dt, t, inp, focused) {
      dt = Math.min(dt, 0.05);
      const L = inp.level;
      motion += (Math.min(1, Math.abs(L - prevLevel) / Math.max(dt, 1e-3) * 4) - motion) * (1 - Math.exp(-dt * 6));
      prevLevel = L;

      if (!fired && L >= 0.995) startJackpot();
      if (fired && L < 0.6 && !(jt >= 0 && jt < 7)) { fired = false; }
      const party = jt >= 0 && jt < 7;

      // bulbs
      const chase = party ? Math.floor(t * 10) : 0;
      for (let i = 0; i < NB; i++) {
        const th = i / NB;
        let on = THREE.MathUtils.smoothstep(L, th, th + 0.02 + 0.6 / NB);
        if (party) on = ((i + chase) % 3 === 0) ? 1 : 0.35;
        if (L >= 0.995 && !party) on = 0.85 + 0.15 * Math.sin(t * 9 + i);
        cc.copy(bulbBase[i]);
        const k = 0.06 + on * 2.6;
        bulbs.setColorAt(i, cc.setRGB(cc.r * k, cc.g * k, cc.b * k));
        cc.copy(bulbBase[i]);
        haloCol[i * 3] = cc.r * on * 0.9; haloCol[i * 3 + 1] = cc.g * on * 0.9; haloCol[i * 3 + 2] = cc.b * on * 0.9;
      }
      bulbs.instanceColor.needsUpdate = true;
      haloGeo.attributes.color.needsUpdate = true;

      const glowAll = party ? 1 : L;
      inner.intensity = 0.15 + glowAll * 3.2;
      key.intensity = 2 + glowAll * 38;
      fills.forEach((f, i) => { f.intensity = glowAll * (5 + 2 * Math.sin(t * 3 + i)); });
      signM.emissiveIntensity = 0.04 + THREE.MathUtils.smoothstep(L, 0.35, 0.7) * 0.45;

      knob.rotation.z = -L * PI * 6;

      // machine shake + capsule swirl
      const shake = party && jt < 1.4 ? 1 : 0;
      machine.position.x = Math.sin(t * 55) * 0.006 * shake;
      machine.rotation.z = Math.sin(t * 41) * 0.006 * shake;
      swirl += ((party && jt < 1.4 ? 1 : 0) - swirl) * (1 - Math.exp(-dt * 4));
      for (let i = 0; i < caps.length; i++) {
        const c = caps[i];
        v3.copy(c.base);
        if (swirl > 0.01) {
          const a = t * 4 * swirl + c.ph;
          v3.applyAxisAngle(new THREE.Vector3(0, 1, 0), a * 0.3 * swirl);
          v3.y += Math.abs(Math.sin(a * 1.3)) * 0.12 * swirl;
        }
        const j = 0.003 + motion * 0.018;
        v3.x += Math.sin(t * 13 + c.ph) * j; v3.y += Math.abs(Math.sin(t * 11 + c.ph * 2)) * j; v3.z += Math.cos(t * 12 + c.ph) * j;
        capsMesh.setMatrixAt(i, m4.compose(v3, q.identity(), one));
      }
      capsMesh.instanceMatrix.needsUpdate = true;

      // jackpot sequence
      if (jt >= 0) {
        jt += dt;
        flapPivot.rotation.x = jt > 1.3 && jt < 2.0 ? -0.9 * Math.sin((jt - 1.3) / 0.7 * PI) : 0;
        if (jt > 1.35) {
          const u = jt - 1.35;
          let hidden = false;
          if (u < 0.3) {                                   // drops out of the chute
            const k = u / 0.3;
            prize.position.set(0, EXIT.y - 0.1 * k * k, EXIT.z + 0.18 * k);
          } else if (u < 1.0) {                            // rolls across the platform to the funnel's rim
            const k = (u - 0.3) / 0.7, e = k * k * (3 - 2 * k), a = 1 - e;
            prize.position.set(a * a * rollA.x + 2 * a * e * rollMid.x + e * e * entry.x, CY + Math.abs(Math.sin(e * PI * 2)) * 0.02 * (1 - e), a * a * rollA.z + 2 * a * e * rollMid.z + e * e * entry.z);
            spin.rotation.x = e * 7;
          } else if (u < 3.0) {                            // spirals round and down the funnel, faster as it closes in
            const k = (u - 1.0) / 2.0;
            const rr = FR - (FR - 0.07) * Math.pow(k, 1.15);
            const a = a0 - PI * 2 * 3 * Math.pow(k, 1.4);
            const yb = PLINTH - FD * (FR - rr) / (FR - 0.075);
            prize.position.set(FC.x + Math.cos(a) * rr, yb + 0.062, FC.z + Math.sin(a) * rr);
            spin.rotation.x += dt * (6 + 30 * k); spin.rotation.z = -0.5 * k;
          } else if (u < 4.9) {                            // drops through, climbs the riser where you can see it, then shoots off down the corridor
            const k = (u - 3.0) / 1.9;
            const pu = k < 0.7 ? 0.26 * Math.pow(k / 0.7, 1.2) : 0.26 + 0.74 * Math.pow((k - 0.7) / 0.3, 1.6);
            pipe.getPointAt(Math.min(1, pu), pp);
            prize.position.copy(pp);
            spin.rotation.x += dt * 25;
            hidden = pp.y < PLINTH - 0.02 && pp.x > -1.05 && pp.z > -0.62;   // inside the platform
          } else {
            hidden = true;
            if (!sent) { sent = true; ctx.bus?.dispatchEvent(new CustomEvent('capsule', { detail: { color: topHalf.material.color.getHex() } })); }
          }
          prize.visible = !hidden;
          if (u >= 0.3 && !orb.visible && !sent) { orb.visible = true; burst(prize.position.clone().add(new THREE.Vector3(0, 0.05, 0))); }
          if (orb.visible) {
            orb.position.copy(prize.position);
            orbLight.intensity = (hidden ? 0 : 3) * Math.min(1, (u - 0.3) / 0.3);
            orbHalo.material.opacity = hidden ? 0 : 0.85;
            orb.material.visible = false;   // the glow shines out of the closed capsule
            if (sent) orb.visible = false;
          }
        }
        if (jt > 7) {
          jt = 7.0001;
          // turned by direction (arrow keys or T lines), not by an absolute G level:
          // drop the level back to 0 once the capsule is out, so the next turn can fire again
          if (!rearmed && inp.serialLevel === null) { rearmed = true; inp.setLevel(0); }
        }
      }
      if (!fired && fade > 0) {
        fade = Math.max(0, fade - dt * 0.8);
        prize.scale.setScalar(fade); orb.scale.setScalar(fade); orbLight.intensity = 3 * fade;
        if (fade === 0) { prize.visible = orb.visible = conf.visible = false; prize.scale.setScalar(1); orb.scale.setScalar(1); jt = -1; }
      }
      if (conf.visible) {
        for (let i = 0; i < CONF; i++) {
          const c = cf[i];
          if (c.p.y > 0.004) {
            c.v.y -= 3.2 * dt; c.v.multiplyScalar(1 - dt * 1.4);
            c.p.addScaledVector(c.v, dt);
            c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
          } else { c.p.y = 0.004; c.r.x = -PI / 2; }
          conf.setMatrixAt(i, m4.compose(c.p, q.setFromEuler(c.r), one));
        }
        conf.instanceMatrix.needsUpdate = true;
      }

      camera.userData.step(dt, t, focused);
    },
  };
}
