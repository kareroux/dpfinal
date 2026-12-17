// gwidam-v2: the five feeds that used to show the aquarium are now ordinary rooms of a media building,
// each slightly wrong (a missing ceiling tile, a door that will not stay shut, a screen with nothing on it).
// Only the 어항 feed (03) still shows water. Same feed contract as rooms.js: { scene, camera, exposure, update }.
import * as THREE from 'three';
import * as X from './tex.js?v=3';
import { mat, mesh, box, room, newScene, cctvCam, addRoomVisitors, addStander, flicker } from './rooms.js?v=10';

const PI = Math.PI;

function tube(s, x, y, z, { len = 1.3, on = true, along = 'z', color = 0xe9f2ea, power = 3.2, dist = 8 } = {}) {
  const geo = along === 'z' ? new THREE.BoxGeometry(0.12, 0.05, len) : new THREE.BoxGeometry(len, 0.05, 0.12);
  const m = new THREE.MeshBasicMaterial({ color: on ? new THREE.Color(2.3, 2.4, 2.3) : 0x1d1d1d });
  const t = mesh(geo, m, x, y, z, { cast: false, receive: false });
  s.add(t);
  let l = null;
  if (on) { l = new THREE.PointLight(color, power, dist, 2); l.position.set(x, y - 0.15, z); s.add(l); }
  return { tube: t, l, power };
}
function flick(f, t, seed) {
  const k = flicker(t, seed);
  if (f.l) f.l.intensity = f.power * k;
  f.tube.material.color.setRGB(2.3 * k, 2.4 * k, 2.3 * k);
}
// the ceiling: a dark hole where a tile fell out, the tile hanging by one corner
function ceilingHole(s, x, z, H, size = 0.9) {
  const hole = mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color: 0x020202 }), x, H - 0.012, z, { cast: false, receive: false });
  hole.rotation.x = PI / 2; s.add(hole);
  const tile = box(size, 0.03, size, mat(X.ceilTile(), 1, 1), x + size * 0.45, H - 0.28, z + size * 0.2, { cast: false });
  tile.rotation.set(0.9, 0.2, 0.15); s.add(tile);
}
const doorMat = () => new THREE.MeshStandardMaterial({ color: 0x4a4f4a, roughness: 0.6, metalness: 0.2 });

// ── 11F-A 빈 강의실 ───────────────────────────────────────
export function emptyClassroom(ctx) {
  const s = newScene(ctx, 0x070908, 0.07, 0.2);
  const W = 9, D = 11, H = 2.9;
  s.add(room(W, D, H, {
    wall: (w, h) => mat(X.concrete('cw', '#8d9488'), w / 3, h / 3),
    floor: (w, d) => mat(X.tiles('cf', '#6e6a5e', '#3a3830', 6), w / 1.5, d / 1.5, { roughness: 0.5 }),
    ceil: (w, d) => mat(X.ceilTile(), w / 0.6, d / 0.6),
  }));
  const deskM = mat(X.wood('cdesk', [150, 130, 96]), 1, 1);
  const legM = new THREE.MeshStandardMaterial({ color: 0x2c2f2c, metalness: 0.5, roughness: 0.5 });
  // three columns of desks facing the board; a few chairs pushed out or knocked over
  const odd = new Set(['0,2', '1,1', '2,3']);
  for (let c = 0; c < 3; c++) for (let r = 0; r < 4; r++) {
    const x = -2.6 + c * 2.6, z = -2.6 + r * 1.9;
    s.add(box(1.1, 0.05, 0.55, deskM, x, 0.74, z, { cast: false }));
    s.add(box(0.05, 0.72, 0.05, legM, x - 0.5, 0.36, z, { cast: false }));
    s.add(box(0.05, 0.72, 0.05, legM, x + 0.5, 0.36, z, { cast: false }));
    const ch = box(0.42, 0.04, 0.42, legM, x, 0.45, z + 0.62, { cast: false });
    if (odd.has(c + ',' + r)) { ch.position.set(x + 0.5, 0.2, z + 0.9); ch.rotation.set(1.3, 0.5, 0.2); }
    s.add(ch);
    s.add(box(0.42, 0.4, 0.04, legM, ch.position.x, ch.position.y + 0.22, ch.position.z + (odd.has(c + ',' + r) ? 0.2 : 0.2), { cast: false }));
  }
  // board on the front wall, wiped but not clean
  const board = mesh(new THREE.PlaneGeometry(4.2, 1.2), new THREE.MeshStandardMaterial({ map: X.concrete('cboard', '#26382f'), roughness: 0.7 }), 0, 1.65, -D / 2 + 0.02, { cast: false });
  s.add(board);
  const num = mesh(new THREE.PlaneGeometry(0.5, 0.2), new THREE.MeshBasicMaterial({ map: X.label('c11', '11', { bg: '#1c1c1c', fg: '#bdbdb0', font: 'bold 64px sans-serif' }) }), -2.6, 1.9, -D / 2 + 0.03, { cast: false });
  s.add(num);
  ceilingHole(s, 2.2, 0.8, H);
  const f1 = tube(s, -1.8, H - 0.05, -1.5, { len: 1.5, along: 'x' });
  const f2 = tube(s, 1.8, H - 0.05, 2.2, { len: 1.5, along: 'x' });
  const f3 = tube(s, -1.8, H - 0.05, 3.6, { len: 1.5, along: 'x', on: false });
  s.add(new THREE.HemisphereLight(0xaab8aa, 0x0a0a0a, 0.14));
  const camera = cctvCam(72, [4.1, 2.7, 5.2], [-0.6, 0.6, -1.2], { pan: 0.09, panSpeed: 0.06 });
  const stepVisitors = addRoomVisitors(s, ctx, 'classroom', [{ pts: [[-3.3, 3.8], [-0.2, 1.2], [2.8, -3.6]], exit: [3.8, 5.3], yaw: 2.8 }]);
  return {
    scene: s, camera, exposure: 1.7,
    update(dt, t, inp, focused) {
      flick(f1, t, 1.7); flick(f2, t, 5.1); void f3;
      stepVisitors(dt, t);
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 11F-B 복도 ────────────────────────────────────────────
export function hallway11(ctx) {
  const s = newScene(ctx, 0x060807, 0.085, 0.18);
  const W = 3.2, D = 26, H = 2.8;
  s.add(room(W, D, H, {
    wall: (w, h) => mat(X.concrete('hw', '#9a9a8c'), w / 3, h / 3),
    floor: (w, d) => mat(X.tiles('hf', '#7d7a6c', '#3d3b33', 4), w / 1.2, d / 1.2, { roughness: 0.38 }),
    ceil: (w, d) => mat(X.ceilTile(), w / 0.6, d / 0.6),
  }));
  const dm = doorMat();
  for (const side of [-1, 1]) for (let z = -10; z <= 10; z += 5) {
    const d = box(0.06, 2.1, 0.95, dm, side * (W / 2 - 0.03), 1.05, z + (side > 0 ? 1.1 : -0.4), { cast: false });
    s.add(d);
  }
  // one door left open a hand's width, bright slit behind it
  const ajar = box(0.06, 2.1, 0.95, dm, W / 2 - 0.2, 1.05, -2.3, { cast: false });
  ajar.rotation.y = -0.35; s.add(ajar);
  const slit = mesh(new THREE.PlaneGeometry(0.25, 2.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.1, 1.6) }), W / 2 - 0.01, 1.05, -2.0, { cast: false, receive: false });
  slit.rotation.y = -PI / 2; s.add(slit);
  const slitL = new THREE.PointLight(0xffd9a0, 1.6, 4.5, 2); slitL.position.set(W / 2 - 0.5, 1.2, -2.0); s.add(slitL);
  // far end: a floor sign that is not on any plan
  s.add(mesh(new THREE.PlaneGeometry(0.9, 0.35), new THREE.MeshBasicMaterial({ map: X.label('h11', '11F', { bg: '#101010', fg: '#c9c9bd', font: 'bold 80px sans-serif', w: 256, h: 96 }), color: new THREE.Color(0.8, 0.8, 0.8) }), 0, 2.0, -D / 2 + 0.03, { cast: false, receive: false }));
  ceilingHole(s, 0.3, 4, H, 0.8);
  const tubes = [];
  for (let z = -11; z <= 11; z += 4.4) tubes.push(tube(s, 0, H - 0.05, z, { len: 1.1, on: !(z > 5 && z < 6) && z < 9, power: 3.6, dist: 7 }));
  s.add(new THREE.HemisphereLight(0xb7bfae, 0x0a0a0a, 0.12));
  const camera = cctvCam(68, [0.9, 2.55, 12.2], [-0.2, 1.1, -3.5], { pan: 0.05, panSpeed: 0.05 });
  const stepVisitors = addRoomVisitors(s, ctx, 'hallway11', [
    { pts: [[0.2, 6.0], [-0.4, 0.5], [0.3, -6.0]], exit: [0.0, -12.2], yaw: 3.1 },
    { pts: [[-0.4, -4.5], [0.3, 2.5], [0.0, 8.0]], exit: [0.0, 12.4], yaw: 0.1 },
  ]);
  return {
    scene: s, camera, exposure: 1.7,
    update(dt, t, inp, focused) {
      flick(tubes[2], t, 3.3); flick(tubes[4], t, 9.1);
      slitL.intensity = 1.6 * (0.85 + 0.15 * Math.sin(t * 2.3));
      stepVisitors(dt, t);
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 11F-D 엘리베이터 홀 ───────────────────────────────────
export function elevatorHall(ctx) {
  const s = newScene(ctx, 0x070706, 0.09, 0.18);
  const W = 6, D = 6, H = 2.8;
  s.add(room(W, D, H, {
    wall: (w, h) => mat(X.concrete('ew', '#8f8b7d'), w / 3, h / 3),
    floor: (w, d) => mat(X.carpet(), w / 1.5, d / 1.5, { roughness: 0.95 }),
    ceil: (w, d) => mat(X.ceilTile(), w / 0.6, d / 0.6),
  }));
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a0, metalness: 0.85, roughness: 0.35 });
  const gapGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.4) });
  const z0 = -D / 2 + 0.06;
  const gap = mesh(new THREE.PlaneGeometry(0.3, 2.1), gapGlow, 0, 1.05, z0 - 0.02, { cast: false, receive: false });
  s.add(gap);
  const dl = box(1.15, 2.1, 0.05, steel, -0.72, 1.05, z0, { cast: false });
  const dr = box(1.15, 2.1, 0.05, steel, 0.72, 1.05, z0, { cast: false });
  s.add(dl, dr);
  s.add(box(3.2, 0.12, 0.08, steel, 0, 2.22, z0, { cast: false }));
  const disp = mesh(new THREE.PlaneGeometry(0.34, 0.2), new THREE.MeshBasicMaterial({ map: X.label('e11', '11', { bg: '#120808', fg: '#ff5a3c', font: 'bold 84px monospace', w: 128, h: 80 }) }), 0, 2.4, z0 + 0.03, { cast: false, receive: false });
  s.add(disp);
  s.add(box(0.12, 0.3, 0.05, new THREE.MeshStandardMaterial({ color: 0x222222 }), 1.9, 1.1, z0 + 0.02, { cast: false }));
  // a waiting bench facing away from the doors
  const bm = new THREE.MeshStandardMaterial({ color: 0x3a342a, roughness: 0.8 });
  s.add(box(1.8, 0.06, 0.5, bm, -1.4, 0.45, 1.6, { cast: false }));
  s.add(box(1.8, 0.4, 0.05, bm, -1.4, 0.7, 1.85, { cast: false }));
  const gl = new THREE.PointLight(0xffd7a0, 2.2, 6, 2); gl.position.set(0, 1.4, z0 + 0.7); s.add(gl);
  ceilingHole(s, -1.6, -0.4, H, 0.8);
  const f1 = tube(s, 1.2, H - 0.05, 0.6, { len: 1.4, along: 'x', power: 3 });
  s.add(new THREE.HemisphereLight(0xb7b4a4, 0x090909, 0.12));
  const camera = cctvCam(74, [2.6, 2.6, 2.6], [0, 0.9, -2.3], { pan: 0.07, panSpeed: 0.05 });
  return {
    scene: s, camera, exposure: 1.9,
    update(dt, t, inp, focused) {
      // the doors rest a little apart, and breathe
      const open = 0.15 + 0.12 * (Math.sin(t * 0.35) * 0.5 + 0.5);
      dl.position.x = -0.575 - open; dr.position.x = 0.575 + open;
      gap.scale.x = (0.3 + open * 2) / 0.3;
      gl.intensity = 2.2 * (0.9 + 0.1 * Math.sin(t * 1.7));
      flick(f1, t, 2.2);
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 11F-E 스튜디오 ────────────────────────────────────────
export function darkStudio(ctx) {
  const s = newScene(ctx, 0x04050a, 0.08, 0.15);
  const W = 9, D = 9, H = 3.2;
  s.add(room(W, D, H, {
    wall: (w, h) => mat(X.concrete('sw', '#2e3036'), w / 3, h / 3),
    floor: (w, d) => mat(X.concrete('sf', '#25262a'), w / 3, d / 3, { roughness: 0.6 }),
    ceil: (w, d) => mat(X.concrete('sc', '#17181b'), w / 3, d / 3),
  }));
  const tableM = mat(X.wood('stbl', [70, 60, 50]), 1, 1);
  s.add(box(5.2, 0.06, 1.1, tableM, 0, 0.75, -0.8, { cast: false }));
  for (const x of [-2.4, 2.4]) s.add(box(0.06, 0.74, 0.9, new THREE.MeshStandardMaterial({ color: 0x1b1b1b }), x, 0.37, -0.8, { cast: false }));
  // monitors showing static, and one switched off
  const noise = X.canvasTex('snoise', 128, 128, (g, w, h) => {
    const d = g.createImageData(w, h);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255 | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  });
  const screens = [];
  [-2.0, -0.7, 0.6, 1.9].forEach((x, i) => {
    const bez = box(0.62, 0.4, 0.04, new THREE.MeshStandardMaterial({ color: 0x0c0c0c }), x, 1.05, -1.1, { cast: false }); s.add(bez);
    if (i === 2) return;
    const m = new THREE.MeshBasicMaterial({ map: X.rep(noise, 1, 1), color: new THREE.Color(0.55, 0.62, 0.7) });
    const sc = mesh(new THREE.PlaneGeometry(0.56, 0.34), m, x, 1.05, -1.075, { cast: false, receive: false });
    s.add(sc); screens.push(m);
  });
  // projector screen on the back wall, lit with nothing
  const proj = mesh(new THREE.PlaneGeometry(3.2, 1.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.28, 0.3, 0.34) }), 0, 1.9, -D / 2 + 0.03, { cast: false, receive: false });
  s.add(proj);
  // cables across the floor, a chair facing the wall
  const cab = new THREE.MeshStandardMaterial({ color: 0x090909, roughness: 0.5 });
  for (let i = 0; i < 4; i++) {
    const c = mesh(new THREE.CylinderGeometry(0.015, 0.015, 3.5 + i * 0.4, 6), cab, -1.5 + i * 1.0, 0.02, 1.2 + i * 0.3, { cast: false });
    c.rotation.z = PI / 2; c.rotation.y = 0.3 + i * 0.15; s.add(c);
  }
  const chM = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.8 });
  s.add(box(0.5, 0.06, 0.5, chM, 0.6, 0.5, 0.9, { cast: false }));
  s.add(box(0.5, 0.5, 0.05, chM, 0.6, 0.78, 0.65, { cast: false }));
  s.add(box(0.05, 0.5, 0.05, chM, 0.6, 0.25, 0.9, { cast: false }));
  const blue = new THREE.PointLight(0x6f8fff, 2.4, 7, 2); blue.position.set(0, 1.5, -1.2); s.add(blue);
  ceilingHole(s, 2.4, 1.6, H, 0.9);
  const f1 = tube(s, -2.6, H - 0.05, 2.6, { len: 1.4, along: 'x', power: 2.2, on: true });
  s.add(new THREE.HemisphereLight(0x606a88, 0x050506, 0.1));
  const camera = cctvCam(70, [-3.6, 2.9, 3.9], [0.6, 0.9, -1.4], { pan: 0.08, panSpeed: 0.05 });
  const stepVisitors = addRoomVisitors(s, ctx, 'studio', [{ pts: [[2.6, 2.9], [-0.4, 1.7], [-2.4, 0.4]], exit: [3.8, 3.9], yaw: 2.2 }]);
  return {
    scene: s, camera, exposure: 2.2,
    update(dt, t, inp, focused) {
      for (const m of screens) { m.map.offset.set(Math.random(), Math.random()); }
      blue.intensity = 2.4 * (0.8 + 0.2 * Math.random());
      flick(f1, t, 6.6);
      stepVisitors(dt, t);
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 11F-F 전시 복도 (the one where the person who left stands, closer with every capsule) ──
export function dimGallery(ctx) {
  const s = newScene(ctx, 0x070809, 0.06, 0.16);
  const W = 4.6, D = 22, H = 3.3;
  s.add(room(W, D, H, {
    wall: (w, h) => mat(X.concrete('gw', '#9a988c'), w / 3, h / 3),
    floor: (w, d) => mat(X.tiles('gf', '#8b887a', '#403e36', 4), w / 1.5, d / 1.5, { roughness: 0.32 }),
    ceil: (w, d) => mat(X.ceilTile(), w / 0.6, d / 0.6),
  }));
  // blank display panels along the left wall, one with its backlight still on and nothing on it
  const panelOff = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.4, metalness: 0.2 });
  const panelOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 1.2, 1.3) });
  const on = mesh(new THREE.PlaneGeometry(1.8, 1.2), panelOn, -W / 2 + 0.03, 1.5, -1.5, { cast: false, receive: false });
  on.rotation.y = PI / 2; s.add(on);
  [-8, -5, 2, 5, 8].forEach((z) => {
    const p = mesh(new THREE.PlaneGeometry(1.8, 1.2), panelOff, -W / 2 + 0.03, 1.5, z, { cast: false });
    p.rotation.y = PI / 2; s.add(p);
  });
  const pl = new THREE.PointLight(0xcfe0ff, 1.5, 5, 2); pl.position.set(-W / 2 + 0.7, 1.5, -1.5); s.add(pl);
  const bench = new THREE.MeshStandardMaterial({ color: 0x3a3226, roughness: 0.8 });
  s.add(box(0.5, 0.45, 1.8, bench, 1.5, 0.22, -3.5, { cast: false }));
  s.add(box(0.5, 0.45, 1.8, bench, 1.5, 0.22, 5.0, { cast: false }));
  // far end: a glass door, the dark behind it
  s.add(mesh(new THREE.PlaneGeometry(2.0, 2.3), new THREE.MeshBasicMaterial({ color: 0x050709 }), 0, 1.15, -D / 2 + 0.03, { cast: false, receive: false }));
  ceilingHole(s, 0.2, 2.5, H, 0.9);
  const tubes = [];
  for (let z = -9; z <= 9; z += 4.5) tubes.push(tube(s, 0, H - 0.05, z, { len: 1.1, on: z !== 0 && z < 8, power: 2.6, dist: 7 }));
  s.add(new THREE.HemisphereLight(0xb0b4b0, 0x08090a, 0.1));
  const camera = cctvCam(62, [1.85, 2.85, 9.6], [-0.55, 1.25, -3.5], { pan: 0.04, panSpeed: 0.05 });
  const stepVisitors = addRoomVisitors(s, ctx, 'exhibitCorridor', [
    { pts: [[-0.55, 2.2], [-0.65, -2.8], [0.45, -0.4]], exit: [0.0, 12.2], yaw: 3.1 },
    { pts: [[0.6, -4.5], [-0.45, -1.2], [0.5, -6.2]], exit: [0.0, -13.0], yaw: 0.1 },
  ]);
  const stand = addStander(s, ctx, 'exhibitCorridor', [
    { stage: 2, x: 0.25, z: -6.8, yaw: 0.1, scale: 1.1 },
    { stage: 3, x: 0.3, z: -1.0, yaw: 0.2, scale: 1.1 },
    { stage: 4, x: -0.2, z: 3.6, yaw: 0.3, scale: 1.1 },
  ]);
  return {
    scene: s, camera, exposure: 1.7,
    update(dt, t, inp, focused) {
      stand(t);
      flick(tubes[1], t, 2.7); flick(tubes[3], t, 8.8);
      pl.intensity = 1.5 * (0.9 + 0.1 * Math.sin(t * 9));
      stepVisitors(dt, t);
      camera.userData.step(dt, t, focused);
    },
  };
}
