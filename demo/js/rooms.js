// The seven ambient feeds, plus helpers the live feeds share.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as X from './tex.js?v=3';

const PI = Math.PI;

export function mat(map, rx = 1, ry = 1, o = {}) {
  return new THREE.MeshStandardMaterial({ map: map ? X.rep(map, rx, ry) : null, roughness: 0.85, ...o });
}

export function mesh(geo, m, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = cast; o.receiveShadow = receive;
  return o;
}

export const box = (w, h, d, m, x, y, z, opt) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, opt);
export const rbox = (w, h, d, r, m, x, y, z, opt) => mesh(new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z, opt);

// Inward-facing box room centred on the origin, floor at y = 0.
// wall/floor/ceil are functions (width, height) -> material so textures repeat at real scale.
export function room(w, d, h, { wall, floor, ceil }) {
  const g = new THREE.Group();
  const add = (pw, ph, m, p, r) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), m);
    o.position.set(...p); o.rotation.set(...r); o.receiveShadow = true;
    g.add(o);
  };
  add(w, d, floor(w, d), [0, 0, 0], [-PI / 2, 0, 0]);
  if (ceil) add(w, d, ceil(w, d), [0, h, 0], [PI / 2, 0, 0]);
  add(w, h, wall(w, h), [0, h / 2, -d / 2], [0, 0, 0]);
  add(w, h, wall(w, h), [0, h / 2, d / 2], [0, PI, 0]);
  add(d, h, wall(d, h), [-w / 2, h / 2, 0], [0, PI / 2, 0]);
  add(d, h, wall(d, h), [w / 2, h / 2, 0], [0, -PI / 2, 0]);
  return g;
}

export function newScene(ctx, fogColor, fogDensity, envIntensity = 0.3) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(fogColor);
  s.fog = new THREE.FogExp2(fogColor, fogDensity);
  s.environment = ctx.env;
  s.environmentIntensity = envIntensity;
  return s;
}

// A ceiling camera. Wide by default; `zoom` is the field of view when the feed is focused.
export function cctvCam(fov, pos, look, { zoom = fov, zoomLook = look, pan = 0, panSpeed = 0.08 } = {}) {
  const cam = new THREE.PerspectiveCamera(fov, 1.6, 0.03, 80);
  cam.position.set(...pos);
  const a = new THREE.Vector3(...look), b = new THREE.Vector3(...zoomLook), cur = a.clone();
  let z = 0;
  cam.userData.step = (dt, t, focused) => {
    z += ((focused ? 1 : 0) - z) * (1 - Math.exp(-dt * 1.8));
    cam.fov = fov + (zoom - fov) * z;
    cur.lerpVectors(a, b, z);
    cam.lookAt(cur);
    if (pan) cam.rotateY(Math.sin(t * panSpeed) * pan * (1 - z));
    cam.updateProjectionMatrix();
  };
  cam.userData.step(0, 0, false);
  return cam;
}

const glowPanel = (w, d, intensity, x, y, z) => {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.97, 0.86).multiplyScalar(intensity) });
  const o = mesh(new THREE.PlaneGeometry(w, d), m, x, y, z, { cast: false, receive: false });
  o.rotation.x = PI / 2;
  return o;
};

function flicker(t, seed) {
  const s = Math.sin(t * 13.1 + seed) * Math.sin(t * 7.7 + seed * 3) + Math.sin(t * 31 + seed);
  return s > 1.1 ? 0.15 : (Math.sin(t * 0.7 + seed) > 0.96 ? 0.4 : 1);
}

// ── 01 거실 ───────────────────────────────────────────────
export function livingRoom(ctx) {
  const s = newScene(ctx, 0x0a0908, 0.02, 0.35);
  const W = 5.6, D = 5, H = 2.7;
  s.add(room(W, D, H, {
    wall: () => mat(null, 1, 1, { color: 0xd9d4ca }),
    floor: (w, d) => mat(X.wood(), w / 1.6, d / 1.6, { roughness: 0.45 }),
    ceil: () => mat(null, 1, 1, { color: 0xdedad2 }),
  }));

  // window: bright pane with mullions that throw stripes across the floor
  const pane = mesh(new THREE.PlaneGeometry(2.0, 1.7), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.1, 2.9) }), 0.9, 1.45, -D / 2 + 0.01, { cast: false });
  s.add(pane);
  const frameM = mat(null, 1, 1, { color: 0xf2f0ea, roughness: 0.5 });
  for (const x of [-0.1, 0.9, 1.9]) s.add(box(0.06, 1.75, 0.08, frameM, x, 1.45, -D / 2 + 0.05));
  for (const y of [0.6, 1.45, 2.3]) s.add(box(2.06, 0.06, 0.08, frameM, 0.9, y, -D / 2 + 0.05));

  const curtainGeo = new THREE.PlaneGeometry(0.7, 2.4, 24, 1);
  const cp = curtainGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 26) * 0.04);
  curtainGeo.computeVertexNormals();
  const curtainM = mat(X.shag('linen', '#ece6da'), 2, 2, { side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  s.add(mesh(curtainGeo, curtainM, -0.55, 1.42, -D / 2 + 0.18));
  s.add(mesh(curtainGeo, curtainM, 2.35, 1.42, -D / 2 + 0.18));

  const sun = new THREE.DirectionalLight(0xfff1d8, 5.5);
  sun.position.set(2.6, 4.2, -6.5);
  sun.target.position.set(-0.4, 0, 0.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 16 });
  sun.shadow.bias = -0.0008;
  s.add(sun, sun.target);
  s.add(new THREE.HemisphereLight(0xfff6ea, 0x3a3128, 0.55));

  s.add(mesh(new THREE.PlaneGeometry(2.6, 1.8), mat(X.shag(), 2, 2, { roughness: 1 }), -0.6, 0.006, 0.1, { cast: false }).rotateX(-PI / 2));

  const fabric = mat(X.shag('fabric', '#cfccc6'), 3, 3, { roughness: 0.95 });
  const sofa = new THREE.Group();
  sofa.add(rbox(2.1, 0.42, 0.9, 0.08, fabric, 0, 0.23, 0));
  sofa.add(rbox(2.1, 0.55, 0.24, 0.08, fabric, 0, 0.66, -0.34));
  sofa.add(rbox(0.22, 0.6, 0.9, 0.08, fabric, -1.0, 0.36, 0));
  sofa.add(rbox(0.22, 0.6, 0.9, 0.08, fabric, 1.0, 0.36, 0));
  const chev = mat(X.chevron(), 1, 1, { roughness: 0.9 });
  const c1 = rbox(0.46, 0.46, 0.14, 0.06, chev, -0.55, 0.68, -0.14); c1.rotation.set(-0.25, 0.15, 0.12); sofa.add(c1);
  const c2 = rbox(0.42, 0.42, 0.14, 0.06, chev, 0.6, 0.66, -0.12); c2.rotation.set(-0.3, -0.2, -0.1); sofa.add(c2);
  sofa.position.set(-0.9, 0, -1.25);
  s.add(sofa);

  const woodM = mat(X.wood('wood2', [92, 64, 42]), 1, 1, { roughness: 0.6 });
  s.add(box(0.5, 0.56, 0.45, woodM, 0.75, 0.28, -1.65));
  const bookCols = [0x3c4a5c, 0x8a3b2d, 0x6d6a52];
  bookCols.forEach((c, i) => {
    const b = box(0.3, 0.05, 0.22, mat(null, 1, 1, { color: c }), 0.72, 0.585 + i * 0.05, -1.62);
    b.rotation.y = (i - 1) * 0.25; s.add(b);
  });

  const lampM = mat(null, 1, 1, { color: 0x222222, metalness: 0.6, roughness: 0.4 });
  s.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.5), lampM, -2.2, 0.75, -1.8));
  s.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.02), lampM, -2.2, 0.01, -1.8));
  s.add(mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.3, 24, 1, true), mat(null, 1, 1, { color: 0xf3ead8, emissive: 0xffd8a0, emissiveIntensity: 0.25, side: THREE.DoubleSide }), -2.2, 1.6, -1.8));

  const pot = mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.3), mat(null, 1, 1, { color: 0x6e5a48 }), 1.75, 0.15, -1.9);
  s.add(pot);
  const leafM = mat(null, 1, 1, { color: 0x2f4a2a, roughness: 0.7 });
  for (let i = 0; i < 9; i++) {
    const l = mesh(new THREE.SphereGeometry(0.13, 12, 8), leafM, 1.75 + Math.cos(i * 2.4) * 0.16, 0.5 + (i % 3) * 0.16, -1.9 + Math.sin(i * 2.4) * 0.16);
    l.scale.set(1, 0.25, 0.6); l.rotation.set(Math.random(), i, Math.random()); s.add(l);
  }

  // dreamcore: one red balloon resting against the ceiling
  const balloon = mesh(new THREE.SphereGeometry(0.16, 24, 16), mat(null, 1, 1, { color: 0xc4161c, roughness: 0.25 }), 0.2, 2.42, 0.4);
  balloon.scale.set(1, 1.18, 1);
  const string = mesh(new THREE.CylinderGeometry(0.002, 0.002, 1.1), mat(null, 1, 1, { color: 0xdddddd }), 0.2, 1.75, 0.4, { cast: false });
  s.add(balloon, string);

  const camera = cctvCam(74, [2.55, 2.5, 2.25], [-0.7, 0.45, -1.0], { pan: 0.08 });
  return {
    scene: s, camera, exposure: 1.0,
    update(dt, t, inp, focused) {
      balloon.position.x = 0.2 + Math.sin(t * 0.13) * 0.25;
      balloon.position.y = 2.42 + Math.sin(t * 0.9) * 0.015;
      string.position.x = balloon.position.x;
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 02 복도 B1 (backrooms) ─────────────────────────────────
export function backrooms(ctx) {
  const s = newScene(ctx, 0x2a2410, 0.11, 0.25);
  const W = 16, D = 16, H = 2.6;
  const wallM = (w, h) => mat(X.yellowWall(), w / 1.1, h / 1.1);
  s.add(room(W, D, H, {
    wall: wallM,
    floor: (w, d) => mat(X.carpet(), w / 1.5, d / 1.5, { roughness: 1 }),
    ceil: (w, d) => mat(X.ceilTile(), w / 1.2, d / 1.2),
  }));
  for (const [x, z, w, d] of [[-2.2, -1, 0.18, 6], [1.6, 2.2, 5.2, 0.18], [3.8, -3.2, 0.18, 4.4], [-4.5, 3.3, 4.4, 0.18], [0.2, -4.6, 3.4, 0.18], [-5.5, -3.5, 0.18, 3], [5.2, 4.6, 0.18, 3]]) {
    s.add(box(w, H, d, wallM(Math.max(w, d), H), x, H / 2, z, { cast: false }));
  }
  const panels = [];
  for (let x = -7.2; x <= 7.2; x += 2.4) for (let z = -7.2; z <= 7.2; z += 2.4) {
    if (Math.random() < 0.14) continue;
    const p = glowPanel(0.6, 1.2, 1.7, x, H - 0.005, z);
    s.add(p); panels.push(p);
  }
  const lights = [];
  for (const [x, z] of [[-0.6, 0.6], [2.4, -1.8], [-3.6, -3.0], [1.8, 4.2], [-4.2, 3.0], [4.8, 1.2]]) {
    const l = new THREE.RectAreaLight(0xfff0c2, 3.2, 0.6, 1.2);
    l.position.set(x, H - 0.01, z); l.lookAt(x, 0, z);
    s.add(l); lights.push(l);
  }
  s.add(new THREE.HemisphereLight(0xfff1b6, 0x5b4c1f, 0.45));
  const bad = panels[Math.floor(panels.length * 0.4)];
  const camera = cctvCam(72, [7.6, 2.4, 7.6], [1.5, 0.5, -2.5], { pan: 0.12 });
  return {
    scene: s, camera, exposure: 1.05,
    update(dt, t, inp, focused) {
      const f = flicker(t, 1.3);
      bad.material.color.setRGB(1.7 * f, 1.65 * f, 1.46 * f);
      lights[0].intensity = 3.2 * (0.7 + 0.3 * f);
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 04 수영장 (poolrooms) ──────────────────────────────────
export function poolrooms(ctx) {
  const s = newScene(ctx, 0xd4e6e8, 0.035, 0.6);
  const W = 10, D = 14, H = 4.2;
  const tile = (w, h) => mat(X.tiles('pool', '#eef4f4', '#a9c4c9', 8), w * 1.2, h * 1.2, { roughness: 0.18 });
  const g = new THREE.Group();
  const plane = (w, h, x, y, z, rx, ry) => {
    const o = mesh(new THREE.PlaneGeometry(w, h), tile(w, h), x, y, z, { cast: false });
    o.rotation.set(rx, ry, 0); g.add(o);
  };
  // floor around the pool (pool: x -2.5..2.5, z -5..1.5, depth 1.4)
  plane(2.5, D, -3.75, 0, 0, -PI / 2, 0);
  plane(2.5, D, 3.75, 0, 0, -PI / 2, 0);
  plane(5, 2, 0, 0, -6, -PI / 2, 0);
  plane(5, 5.5, 0, 0, 4.25, -PI / 2, 0);
  plane(5, 6.5, 0, -1.4, -1.75, -PI / 2, 0);
  plane(5, 1.4, 0, -0.7, -5, 0, 0);
  plane(5, 1.4, 0, -0.7, 1.5, 0, PI);
  plane(6.5, 1.4, -2.5, -0.7, -1.75, 0, PI / 2);
  plane(6.5, 1.4, 2.5, -0.7, -1.75, 0, -PI / 2);
  plane(W, H, 0, H / 2, -D / 2, 0, 0);
  plane(W, H, 0, H / 2, D / 2, 0, PI);
  plane(D, H, -W / 2, H / 2, 0, 0, PI / 2);
  plane(D, H, W / 2, H / 2, 0, 0, -PI / 2);
  plane(W, D, 0, H, 0, PI / 2, 0);
  s.add(g);
  // doorway into nothing
  s.add(mesh(new THREE.PlaneGeometry(1.1, 2.3), new THREE.MeshBasicMaterial({ color: 0x0b1416 }), 0, 1.15, -D / 2 + 0.01, { cast: false }));
  for (const [x, z] of [[-4, -4], [4, -4], [-4, 3.5], [4, 3.5]]) s.add(box(0.5, H, 0.5, tile(0.5, H), x, H / 2, z, { cast: false }));

  const sky = mesh(new THREE.PlaneGeometry(4, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.75, 2.8) }), 0, H - 0.01, -1.5, { cast: false });
  sky.rotation.x = PI / 2; s.add(sky);
  const sl = new THREE.RectAreaLight(0xf2fbff, 4.5, 4, 6);
  sl.position.set(0, H - 0.02, -1.5); sl.lookAt(0, 0, -1.5); s.add(sl);
  s.add(new THREE.HemisphereLight(0xffffff, 0x8fbfc4, 1.1));

  const waterGeo = new THREE.PlaneGeometry(5, 6.5, 40, 52);
  const water = mesh(waterGeo, new THREE.MeshStandardMaterial({ color: 0x7ccfd8, transparent: true, opacity: 0.55, roughness: 0.04, metalness: 0.1, envMapIntensity: 1.4 }), 0, -0.22, -1.75, { cast: false });
  water.rotation.x = -PI / 2; s.add(water);
  const caust = mesh(new THREE.PlaneGeometry(5, 6.5), X.causticMaterial(0xd8fbff, 0.55, 3), 0, -1.39, -1.75, { cast: false, receive: false });
  caust.rotation.x = -PI / 2; s.add(caust);

  const wp = waterGeo.attributes.position;
  let frame = 0;
  const camera = cctvCam(70, [4.6, 3.7, 6.6], [-0.6, -0.3, -1.6], { pan: 0.06 });
  return {
    scene: s, camera, exposure: 0.42,
    update(dt, t, inp, focused) {
      caust.material.uniforms.uTime.value = t;
      if ((frame++ & 1) === 0) {
        for (let i = 0; i < wp.count; i++) {
          const x = wp.getX(i), y = wp.getY(i);
          wp.setZ(i, Math.sin(x * 2.1 + t * 0.9) * 0.012 + Math.sin(y * 2.7 - t * 0.7) * 0.01);
        }
        wp.needsUpdate = true; waterGeo.computeVertexNormals();
      }
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 05 놀이방 ─────────────────────────────────────────────
export function nursery(ctx) {
  const s = newScene(ctx, 0x0d1018, 0.05, 0.25);
  const W = 4.6, D = 4.6, H = 2.6;
  s.add(room(W, D, H, {
    wall: (w, h) => mat(X.clouds(), w / 1.4, h / 1.4),
    floor: (w, d) => mat(X.checker('pchk', '#e8c9cf', '#f3efe9', 4), w / 1.2, d / 1.2, { roughness: 0.55 }),
    ceil: () => mat(null, 1, 1, { color: 0xe9ecf2 }),
  }));

  // rocking horse, rocking on its own
  const white = mat(null, 1, 1, { color: 0xf1ede6, roughness: 0.5 });
  const red = mat(null, 1, 1, { color: 0xb3202b, roughness: 0.45 });
  const R = 0.62;
  const pivot = new THREE.Group();
  pivot.position.set(0.1, R, -0.3);
  for (const z of [-0.14, 0.14]) {
    const arc = mesh(new THREE.TorusGeometry(R, 0.022, 8, 40, 1.3), mat(null, 1, 1, { color: 0x8c5a36 }), 0, 0, z);
    arc.rotation.z = -PI / 2 - 0.65; pivot.add(arc);
  }
  const by = -R + 0.42;
  const body = mesh(new THREE.CapsuleGeometry(0.12, 0.42, 6, 14), white, 0, by + 0.18, 0);
  body.rotation.z = PI / 2; pivot.add(body);
  pivot.add(box(0.26, 0.05, 0.2, red, -0.02, by + 0.31, 0));
  const head = mesh(new THREE.CapsuleGeometry(0.07, 0.2, 6, 12), white, 0.3, by + 0.36, 0);
  head.rotation.z = -0.5; pivot.add(head);
  pivot.add(box(0.03, 0.2, 0.05, red, 0.24, by + 0.4, 0));
  for (const [x, z] of [[-0.18, -0.1], [-0.18, 0.1], [0.18, -0.1], [0.18, 0.1]]) {
    const leg = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.24), white, x, by + 0.03, z);
    leg.rotation.z = x > 0 ? -0.25 : 0.25; pivot.add(leg);
  }
  s.add(pivot);

  // bed and mobile
  s.add(box(1.0, 0.3, 1.9, mat(null, 1, 1, { color: 0xe6dccd }), -1.6, 0.15, -1.0));
  s.add(rbox(0.95, 0.16, 1.85, 0.06, mat(null, 1, 1, { color: 0xf7f5f0 }), -1.6, 0.38, -1.0));
  s.add(rbox(0.6, 0.12, 0.32, 0.05, mat(null, 1, 1, { color: 0xbcd3ea }), -1.6, 0.5, -1.7));
  const mobile = new THREE.Group();
  mobile.position.set(-1.6, H - 0.5, -1.0);
  const starM = mat(null, 1, 1, { color: 0xf3d36b, emissive: 0xf3c64b, emissiveIntensity: 0.2 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    mobile.add(mesh(new THREE.OctahedronGeometry(0.06), starM, Math.cos(a) * 0.25, -0.1 - (i % 2) * 0.1, Math.sin(a) * 0.25));
  }
  s.add(mobile);

  const nl = new THREE.PointLight(0xffb979, 2.2, 5, 2);
  nl.position.set(1.9, 0.35, -2.1); nl.castShadow = true; nl.shadow.mapSize.set(512, 512);
  s.add(nl);
  s.add(mesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 1.2) }), 1.9, 0.35, -2.2, { cast: false }));
  const moon = new THREE.DirectionalLight(0x9fb4ff, 0.8);
  moon.position.set(3, 4, 2); s.add(moon);
  s.add(new THREE.HemisphereLight(0x8fa0c8, 0x201818, 0.35));

  const camera = cctvCam(74, [2.05, 2.38, 2.05], [-0.4, 0.35, -0.7]);
  return {
    scene: s, camera, exposure: 0.8,
    update(dt, t, inp, focused) {
      pivot.rotation.z = Math.sin(t * 1.15) * 0.16;
      mobile.rotation.y = t * 0.18;
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 07 비상계단 ───────────────────────────────────────────
export function stairwell(ctx) {
  const s = newScene(ctx, 0x070907, 0.14, 0.2);
  const conc = mat(X.concrete('stairc', '#8f8d86'), 1, 1, { roughness: 0.9 });
  const LEVELS = 4, STEPS = 9, rise = 1.5 / STEPS, run = 2.5 / STEPS;
  const stepGeo = new THREE.BoxGeometry(1.1, rise, run);
  const steps = new THREE.InstancedMesh(stepGeo, conc, LEVELS * STEPS * 2);
  steps.receiveShadow = true;
  const m4 = new THREE.Matrix4();
  let k = 0;
  const rail = mat(null, 1, 1, { color: 0x2e3a30, metalness: 0.5, roughness: 0.5 });
  const railBar = (a, b) => {
    const len = a.distanceTo(b);
    const c = mesh(new THREE.CylinderGeometry(0.02, 0.02, len, 8), rail, 0, 0, 0, { cast: false });
    c.position.copy(a).add(b).multiplyScalar(0.5);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    s.add(c);
  };
  for (let L = 0; L < LEVELS; L++) {
    const y0 = -L * 3.0;
    for (let i = 0; i < STEPS; i++) {
      m4.makeTranslation(-0.65, y0 - (i + 0.5) * rise, 1.3 - (i + 0.5) * run); steps.setMatrixAt(k++, m4);
      m4.makeTranslation(0.65, y0 - 1.5 - (i + 0.5) * rise, -1.2 + (i + 0.5) * run); steps.setMatrixAt(k++, m4);
    }
    s.add(box(3.2, 0.15, 1.0, conc, 0, y0 - 0.075, 1.8, { cast: false }));
    s.add(box(3.2, 0.15, 1.0, conc, 0, y0 - 1.575, -1.7, { cast: false }));
    railBar(new THREE.Vector3(-0.1, y0 + 0.9, 1.3), new THREE.Vector3(-0.1, y0 - 0.6, -1.2));
    railBar(new THREE.Vector3(0.1, y0 - 0.6, -1.2), new THREE.Vector3(0.1, y0 - 2.1, 1.3));
  }
  s.add(steps);
  const wallT = X.twoTone('stairw', '#4c6a55', '#d6d0bb', 0.42);
  const wallM = (w) => new THREE.MeshStandardMaterial({ map: X.rep(wallT, w / 2, LEVELS + 1), roughness: 0.9 });
  const Hh = (LEVELS + 1) * 3, yc = 3 - Hh / 2;
  const wall = (w, x, z, ry) => { const o = mesh(new THREE.PlaneGeometry(w, Hh), wallM(w), x, yc, z, { cast: false }); o.rotation.y = ry; s.add(o); };
  wall(3.2, 0, -2.2, 0); wall(3.2, 0, 2.3, PI); wall(4.5, -1.6, 0.05, PI / 2); wall(4.5, 1.6, 0.05, -PI / 2);

  const sign = mesh(new THREE.BoxGeometry(0.5, 0.2, 0.05), [0, 0, 0, 0, new THREE.MeshBasicMaterial({ map: X.label('exit', '비상구'), color: new THREE.Color(2.2, 2.2, 2.2) }), 0].map(m => m || new THREE.MeshBasicMaterial({ color: 0x0c3b1e })), 0, 2.3, -2.15, { cast: false });
  s.add(sign);
  const exitL = new THREE.PointLight(0x2bff7a, 0.8, 3, 2); exitL.position.set(0, 2.2, -1.9); s.add(exitL);
  const lamps = [];
  for (let L = 0; L < LEVELS; L++) {
    const l = new THREE.PointLight(0xe8f2d6, 4, 7, 2);
    l.position.set(1.45, -L * 3 + 1.6, 1.8); s.add(l); lamps.push(l);
    s.add(mesh(new THREE.BoxGeometry(0.05, 0.12, 0.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.3, 2.0) }), 1.57, -L * 3 + 1.6, 1.8, { cast: false }));
  }
  s.add(new THREE.HemisphereLight(0xd8e2cc, 0x101410, 0.2));
  const camera = cctvCam(72, [1.35, 2.7, 2.15], [-0.25, -2.6, -0.4]);
  return {
    scene: s, camera, exposure: 1.1,
    update(dt, t, inp, focused) {
      lamps[2].intensity = 4 * flicker(t, 4.2);
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 08 주차장 B3 ──────────────────────────────────────────
export function garage(ctx) {
  const s = newScene(ctx, 0x050505, 0.075, 0.2);
  const W = 22, D = 34, H = 2.8;
  s.add(room(W, D, H, {
    wall: (w, h) => mat(X.concrete('gwall', '#7d7c78'), w / 3, h / 3),
    floor: (w, d) => mat(X.concrete('gfloor', '#5d5c58'), w / 3, d / 3, { roughness: 0.75 }),
    ceil: (w, d) => mat(X.concrete('gceil', '#4b4a46'), w / 3, d / 3),
  }));
  const lineM = new THREE.MeshStandardMaterial({ color: 0xd9d6c8, roughness: 0.8 });
  for (const side of [-1, 1]) for (let z = -15; z <= 15; z += 2.6) {
    const l = mesh(new THREE.PlaneGeometry(0.1, 4.6), lineM, side * 6.3, 0.004, z, { cast: false });
    l.rotation.set(-PI / 2, 0, PI / 2); s.add(l);
  }
  const conc = mat(X.concrete('gpil', '#8a8984'), 1, 1);
  const haz = mat(X.hazard(), 1, 2);
  for (const x of [-4, 4]) for (let z = -15; z <= 15; z += 6) {
    s.add(box(0.6, H, 0.6, conc, x, H / 2, z, { cast: false }));
    s.add(box(0.62, 0.9, 0.62, haz, x, 0.45, z, { cast: false }));
  }
  const b3 = mesh(new THREE.PlaneGeometry(0.5, 0.3), new THREE.MeshStandardMaterial({ map: X.label('b3', 'B3', { bg: '#8a8984', fg: '#1b1b1b', font: 'bold 70px Pretendard, sans-serif' }) }), 4, 1.6, 3.31, { cast: false });
  s.add(b3);

  const car = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0x2c3036, metalness: 0.6, roughness: 0.32 });
  car.add(rbox(1.8, 0.62, 4.3, 0.18, paint, 0, 0.56, 0));
  car.add(rbox(1.6, 0.5, 2.2, 0.2, new THREE.MeshStandardMaterial({ color: 0x0c0e12, metalness: 0.2, roughness: 0.1 }), 0, 1.06, -0.2));
  const tyre = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
  for (const [x, z] of [[-0.86, 1.35], [0.86, 1.35], [-0.86, -1.35], [0.86, -1.35]]) {
    const w = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 20), tyre, x, 0.32, z); w.rotation.z = PI / 2; car.add(w);
  }
  car.position.set(-6.3, 0, 0.6);
  s.add(car);

  const tubes = [];
  for (let z = -14; z <= 14; z += 4) {
    const on = z < 10;
    const tube = mesh(new THREE.BoxGeometry(0.1, 0.05, 1.3), new THREE.MeshBasicMaterial({ color: on ? new THREE.Color(2.4, 2.5, 2.4) : 0x222222 }), 0, H - 0.05, z, { cast: false });
    s.add(tube);
    if (!on) continue;
    const l = new THREE.PointLight(0xe6f1ff, 5, 9, 2);
    l.position.set(0, H - 0.2, z); s.add(l);
    tubes.push({ tube, l });
  }
  s.add(new THREE.HemisphereLight(0xb8c4d0, 0x0a0a0a, 0.12));
  const camera = cctvCam(70, [5.2, 2.6, 13.5], [-1.2, 0.3, 0], { pan: 0.1, panSpeed: 0.06 });
  const bad = tubes[1];
  return {
    scene: s, camera, exposure: 1.2,
    update(dt, t, inp, focused) {
      const f = flicker(t, 8.4);
      bad.l.intensity = 5 * f;
      bad.tube.material.color.setRGB(2.4 * f, 2.5 * f, 2.4 * f);
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 09 7층 복도 ───────────────────────────────────────────
export function hotel(ctx) {
  const s = newScene(ctx, 0x050302, 0.08, 0.2);
  const W = 2.2, D = 22, H = 2.5;
  const g = new THREE.Group();
  const wallM = (w, h) => mat(X.damask('dmk', '#b39d7c', '#8f7a5a'), w / 0.6, h / 0.6);
  const add = (geo, m, p, r) => { const o = mesh(geo, m, ...p, { cast: false }); o.rotation.set(...r); g.add(o); };
  add(new THREE.PlaneGeometry(W, D), mat(X.hotelCarpet(), W / 0.9, D / 0.9, { roughness: 1 }), [0, 0, 0], [-PI / 2, 0, 0]);
  add(new THREE.PlaneGeometry(W, D), mat(null, 1, 1, { color: 0xd9cfb9 }), [0, H, 0], [PI / 2, 0, 0]);
  add(new THREE.PlaneGeometry(D, H), wallM(D, H), [-W / 2, H / 2, 0], [0, PI / 2, 0]);
  add(new THREE.PlaneGeometry(D, H), wallM(D, H), [W / 2, H / 2, 0], [0, -PI / 2, 0]);
  add(new THREE.PlaneGeometry(W, H), wallM(W, H), [0, H / 2, D / 2], [0, PI, 0]);
  // far wall with a door left ajar
  add(new THREE.PlaneGeometry(0.65, H), wallM(0.65, H), [-0.775, H / 2, -D / 2], [0, 0, 0]);
  add(new THREE.PlaneGeometry(0.65, H), wallM(0.65, H), [0.775, H / 2, -D / 2], [0, 0, 0]);
  add(new THREE.PlaneGeometry(0.9, H - 2.1), wallM(0.9, 0.4), [0, 2.1 + (H - 2.1) / 2, -D / 2], [0, 0, 0]);
  add(new THREE.PlaneGeometry(1.4, 2.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.6, 1.8) }), [0, 1.2, -D / 2 - 0.6], [0, 0, 0]);
  s.add(g);
  const doorM = new THREE.MeshStandardMaterial({ map: X.rep(X.wood('dwood', [70, 40, 26]), 1, 3), roughness: 0.5 });
  const hinge = new THREE.Group();
  hinge.position.set(-0.45, 0, -D / 2);
  hinge.add(box(0.9, 2.1, 0.05, doorM, 0.45, 1.05, 0));
  hinge.rotation.y = 0.45;
  s.add(hinge);
  const spill = new THREE.PointLight(0xffc98a, 6, 9, 2);
  spill.position.set(0, 1.2, -D / 2 + 0.4); s.add(spill);

  let n = 701;
  for (let z = -9; z <= 9; z += 3) {
    for (const side of [-1, 1]) {
      const d = box(0.05, 2.1, 0.9, doorM, side * (W / 2 - 0.03), 1.05, z, { cast: false });
      s.add(d);
      const plate = mesh(new THREE.PlaneGeometry(0.16, 0.08), new THREE.MeshStandardMaterial({ map: X.label('n' + n, String(n), { w: 128, h: 64, bg: '#b8933f', fg: '#2a1a0a', font: 'bold 40px Pretendard, sans-serif' }), metalness: 0.6, roughness: 0.3 }), side * (W / 2 - 0.06), 1.6, z + 0.6, { cast: false });
      plate.rotation.y = -side * PI / 2; s.add(plate);
      n++;
    }
  }
  const sconces = [];
  for (let z = -7.5; z <= 9; z += 3) {
    for (const side of [-1, 1]) {
      s.add(mesh(new THREE.SphereGeometry(0.07, 16, 8, 0, PI * 2, 0, PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.8, 1.0) }), side * (W / 2 - 0.05), 1.75, z, { cast: false }).rotateX(PI));
    }
    const l = new THREE.PointLight(0xffb26b, 1.6, 4.5, 2);
    l.position.set(0, 1.9, z); s.add(l); sconces.push(l);
  }
  s.add(new THREE.HemisphereLight(0x8a6a4a, 0x0a0604, 0.15));
  const camera = cctvCam(60, [0.85, 2.3, 10.6], [-0.1, 1.0, 0]);
  return {
    scene: s, camera, exposure: 1.15,
    update(dt, t, inp, focused) {
      hinge.rotation.y = 0.45 + Math.sin(t * 0.21) * 0.04;
      sconces[1].intensity = 1.6 * flicker(t, 2.2);
      camera.userData.step(dt, t, focused);
    },
  };
}
