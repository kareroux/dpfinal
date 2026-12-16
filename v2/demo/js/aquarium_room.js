// gwidam-v2 live feed (11F-C): a small home tank on a cabinet in a dim wallpapered room, nobody there.
// Starts with no fish; each 뽑기 capsule drops one in (up to 12, as on the lamp). Same API as aquarium.js.
// Live feed 1: 어항. The fish follow the hand the lamp's 4 IR sensors see,
// the same way they do on the lamp's LED panel (gather above the hand, scatter for 1.1 s when it leaves).
import * as THREE from 'three';
import * as X from './tex.js?v=3';
import { room, mat, box, mesh, newScene, cctvCam } from './rooms.js?v=10';

const PI = Math.PI;
const TW = 1.2, TH = 0.62, TD = 0.45;            // tank outer size, m
const C = new THREE.Vector3(0, 0.81 + TH / 2, -1.9); // tank centre
const BX = TW / 2 - 0.07, BY0 = -TH / 2 + 0.1, BY1 = TH / 2 - 0.1, BZ = TD / 2 - 0.07;
const FISH = 12;                                  // as on the lamp

function fishBody() {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16;                               // 0 tail → 1 nose
    const r = 0.024 * Math.pow(Math.sin(PI * Math.pow(u, 0.72)), 0.75) + 0.0006;
    pts.push(new THREE.Vector2(r, (u - 0.55) * 0.12));
  }
  const g = new THREE.LatheGeometry(pts, 18);
  g.rotateX(PI / 2);                               // nose to +z
  g.scale(0.55, 1.25, 1);                          // flat sideways, tall
  return g;
}

function fishTail() {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.quadraticCurveTo(0.03, 0.012, 0.05, 0.034);
  sh.quadraticCurveTo(0.038, 0, 0.05, -0.034);
  sh.quadraticCurveTo(0.03, -0.012, 0, 0);
  const g = new THREE.ShapeGeometry(sh, 8);
  g.rotateY(PI / 2);                               // fan points to −z
  return g;
}

function fishFin() {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0); sh.quadraticCurveTo(0.01, 0.022, -0.03, 0.018); sh.lineTo(-0.03, 0); sh.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(sh, 6);
  g.rotateY(PI / 2);
  return g;
}

export function createTankRoom(ctx) {
  const s = newScene(ctx, 0x020306, 0.14, 0.12);
  s.add(room(5.6, 5.0, 2.7, {
    wall: (w, h) => mat(X.damask('aqwall', '#2b3242', '#222837'), w / 0.7, h / 0.7),
    floor: (w, d) => mat(X.wood(), w / 1.6, d / 1.6, { roughness: 0.45 }),
    ceil: () => mat(null, 1, 1, { color: 0x15171c }),
  }));

  // cabinet
  const cab = mat(X.wood('aqcab', [44, 32, 26]), 2, 1, { roughness: 0.4 });
  s.add(box(1.4, 0.8, 0.55, cab, C.x, 0.4, C.z));
  s.add(box(0.012, 0.6, 0.01, mat(null, 1, 1, { color: 0x111111 }), C.x, 0.42, C.z + 0.276, { cast: false }));

  // tank: frame, glass, water, back panel, gravel
  const frameM = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.4, metalness: 0.3 });
  const e = 0.018;
  for (const y of [-TH / 2, TH / 2]) for (const z of [-TD / 2, TD / 2]) s.add(box(TW, e, e, frameM, C.x, C.y + y, C.z + z, { cast: false }));
  for (const x of [-TW / 2, TW / 2]) for (const z of [-TD / 2, TD / 2]) s.add(box(e, TH, e, frameM, C.x + x, C.y, C.z + z, { cast: false }));
  for (const x of [-TW / 2, TW / 2]) for (const y of [-TH / 2, TH / 2]) s.add(box(e, e, TD, frameM, C.x + x, C.y + y, C.z, { cast: false }));

  const back = mesh(new THREE.PlaneGeometry(TW - 0.02, TH - 0.02),
    new THREE.MeshBasicMaterial({ map: X.vGradient('aqback', '#2c56c8', '#08123a'), color: new THREE.Color(0.55, 0.62, 0.9) }),
    C.x, C.y, C.z - TD / 2 + 0.012, { cast: false, receive: false });
  s.add(back);
  const water = mesh(new THREE.BoxGeometry(TW - 0.02, TH - 0.06, TD - 0.02),
    new THREE.MeshStandardMaterial({ color: 0x2d74c4, transparent: true, opacity: 0.22, roughness: 0.1, side: THREE.BackSide, depthWrite: false }),
    C.x, C.y - 0.02, C.z, { cast: false, receive: false });
  s.add(water);
  const glass = mesh(new THREE.BoxGeometry(TW, TH, TD),
    new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.035, depthWrite: false }),
    C.x, C.y, C.z, { cast: false, receive: false });
  s.add(glass);

  const gravelY = C.y - TH / 2 + 0.03;
  const gravel = mesh(new THREE.BoxGeometry(TW - 0.02, 0.05, TD - 0.02), mat(X.concrete('gravel', '#b8a88a'), 3, 1, { roughness: 1 }), C.x, gravelY - 0.02, C.z, { cast: false });
  s.add(gravel);
  const pebbles = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.012), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 420);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < pebbles.count; i++) {
    p.set(C.x + (Math.random() - 0.5) * (TW - 0.05), gravelY + 0.008, C.z + (Math.random() - 0.5) * (TD - 0.05));
    q.setFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, 0));
    const k = 0.6 + Math.random() * 0.9; sc.set(k, k * 0.7, k);
    pebbles.setMatrixAt(i, m4.compose(p, q, sc));
    pebbles.setColorAt(i, col.setHSL(0.08 + Math.random() * 0.05, 0.25, 0.35 + Math.random() * 0.35));
  }
  pebbles.receiveShadow = true;
  s.add(pebbles);
  const rockM = mat(null, 1, 1, { color: 0x4d4f54, roughness: 0.9 });
  for (const [x, z, r] of [[-0.38, -0.08, 0.09], [-0.28, 0.02, 0.05], [0.33, -0.1, 0.07]]) {
    const rk = mesh(new THREE.DodecahedronGeometry(r, 1), rockM, C.x + x, gravelY + r * 0.5, C.z + z);
    rk.scale.y = 0.75; s.add(rk);
  }

  // caustics on the gravel and back panel
  const caustM = X.causticMaterial(0xa8d8ff, 0.45, 2.4);
  const c1 = mesh(new THREE.PlaneGeometry(TW - 0.03, TD - 0.03), caustM, C.x, gravelY + 0.012, C.z, { cast: false, receive: false });
  c1.rotation.x = -PI / 2; s.add(c1);
  const c2 = mesh(new THREE.PlaneGeometry(TW - 0.03, TH - 0.08), caustM, C.x, C.y + 0.02, C.z - TD / 2 + 0.016, { cast: false, receive: false });
  s.add(c2);

  // plants that sway
  const plants = [];
  const plantM = new THREE.MeshStandardMaterial({ color: 0x2f7a3a, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x0b2a10, emissiveIntensity: 0.4 });
  for (const [x, z, h] of [[-0.5, -0.14, 0.42], [-0.46, -0.1, 0.34], [-0.42, -0.15, 0.46], [0.42, -0.14, 0.38], [0.47, -0.08, 0.3], [0.1, -0.16, 0.26]]) {
    const g = new THREE.PlaneGeometry(0.035, h, 1, 10);
    g.translate(0, h / 2, 0);
    const pm = mesh(g, plantM, C.x + x, gravelY, C.z + z, { cast: true, receive: false });
    pm.rotation.y = Math.random() * PI;
    plants.push({ g, base: Float32Array.from(g.attributes.position.array), h, ph: Math.random() * 6 });
    s.add(pm);
  }

  // water surface
  const surfGeo = new THREE.PlaneGeometry(TW - 0.02, TD - 0.02, 24, 10);
  const surf = mesh(surfGeo, new THREE.MeshStandardMaterial({ color: 0xa8d8ff, transparent: true, opacity: 0.3, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }), C.x, C.y + TH / 2 - 0.05, C.z, { cast: false, receive: false });
  surf.rotation.x = -PI / 2; s.add(surf);

  // bubbles from a stone at the back left
  const BUB = 36;
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshStandardMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.55, roughness: 0, emissive: 0x3a6a9a, emissiveIntensity: 0.4 }), BUB);
  const bub = Array.from({ length: BUB }, () => ({ y: Math.random() * (TH - 0.1), v: 0.12 + Math.random() * 0.12, ph: Math.random() * 6, k: 0.5 + Math.random() }));
  s.add(bubbles);

  // hood + lights
  s.add(box(TW + 0.02, 0.04, TD + 0.02, frameM, C.x, C.y + TH / 2 + 0.03, C.z, { cast: false }));
  const spot = new THREE.SpotLight(0xfff4e6, 3.5, 1.6, 1.15, 0.8, 1.5);
  spot.position.set(C.x, C.y + TH / 2 - 0.02, C.z);
  spot.target.position.set(C.x, C.y - TH / 2, C.z);
  spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0005;
  s.add(spot, spot.target);
  const spill = new THREE.PointLight(0x3a6cff, 1.6, 4.5, 2);
  spill.position.set(C.x, 0.5, C.z + 0.8); s.add(spill);
  const warm = new THREE.PointLight(0xffb070, 0.9, 6, 2);
  warm.position.set(-2.2, 1.6, 1.2); s.add(warm);
  s.add(new THREE.HemisphereLight(0x22324a, 0x050505, 0.35));

  // fish
  const bodyG = fishBody(), tailG = fishTail(), finG = fishFin(), eyeG = new THREE.SphereGeometry(0.0045, 8, 6);
  const bodyM = new THREE.MeshStandardMaterial({ color: 0xff6a10, roughness: 0.45, emissive: 0xff5500, emissiveIntensity: 0.28 });
  const finM = new THREE.MeshStandardMaterial({ color: 0xff8a30, roughness: 0.5, emissive: 0xff6a10, emissiveIntensity: 0.25, transparent: true, opacity: 0.82, side: THREE.DoubleSide });
  const eyeM = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.1 });
  const fishes = [];
  for (let i = 0; i < FISH; i++) {
    const g = new THREE.Group();
    g.add(mesh(bodyG, bodyM, 0, 0, 0, { receive: false }));
    const tp = new THREE.Group(); tp.position.z = -0.064;
    tp.add(mesh(tailG, finM, 0, 0, 0, { receive: false }));
    g.add(tp);
    g.add(mesh(finG, finM, 0, 0.028, 0.01, { receive: false }));
    for (const sx of [-1, 1]) g.add(mesh(eyeG, eyeM, sx * 0.011, 0.007, 0.04, { cast: false }));
    const k = 0.8 + Math.random() * 0.45;
    g.scale.setScalar(k);
    g.visible = false;
    s.add(g);
    fishes.push({
      g, tp,
      pos: new THREE.Vector3((Math.random() - 0.5) * 2 * BX, BY0 + Math.random() * (BY1 - BY0), (Math.random() - 0.5) * 2 * BZ),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * 0.05),
      wander: new THREE.Vector3(),
      off: new THREE.Vector3((Math.random() - 0.5) * 0.16, (Math.random() - 0.3) * 0.1, (Math.random() - 0.5) * 0.12),
      cruise: 0.06 + Math.random() * 0.06,
      phase: Math.random() * 6, active: false,
    });
  }
  const newWander = (f) => f.wander.set((Math.random() - 0.5) * 2 * BX, BY0 + Math.random() * (BY1 - BY0), (Math.random() - 0.5) * 2 * BZ);
  fishes.forEach(newWander);

  const target = new THREE.Vector3(), des = new THREE.Vector3(), push = new THREE.Vector3(), world = new THREE.Vector3(), dummy = new THREE.Object3D();
  let lastSeen = -99, hadTarget = false;
  let nActive = 0, nowT = 0, curOn = false, curSeen = -99;
  const curP = new THREE.Vector3();
  const flakes = [];
  const flakeGeo = new THREE.SphereGeometry(0.006, 6, 4);
  const flakeM = new THREE.MeshStandardMaterial({ color: 0xd9a35a, roughness: 0.8 });
  // ripple ring where a capsule's fish goes in
  const rings = [];
  const ringM = new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const dropFish = () => {
    if (nActive >= FISH) return;
    const f = fishes[nActive++];
    f.active = true; f.g.visible = true;
    f.pos.set((Math.random() - 0.5) * 1.2 * BX, BY1, (Math.random() - 0.5) * 1.2 * BZ);
    f.vel.set(0, -0.3, 0); newWander(f);
    const r = new THREE.Mesh(new THREE.RingGeometry(0.01, 0.016, 28), ringM.clone());
    r.rotation.x = -PI / 2; r.position.set(C.x + f.pos.x, C.y + TH / 2 - 0.045, C.z + f.pos.z); r.userData.born = nowT; s.add(r); rings.push(r);
  };
  // a capsule reached the tank: one fish in, and someone leaves the building (as aquarium.js did)
  ctx.bus?.addEventListener('capsule', () => { dropFish(); ctx.dismissVisitor?.(); });

  const camera = cctvCam(56, [1.35, 2.25, 0.75], [C.x, C.y - 0.1, C.z], { zoom: 24, zoomLook: [C.x - 0.02, C.y - 0.02, C.z] });

  return {
    scene: s, camera, exposure: 1.25, bloom: 0.4, clean: 1, vignette: 1.45, fishInfo: {}, modelsReady: () => Promise.resolve(),
    update(dt, t, inp, focused) {
      dt = Math.min(dt, 0.05);
      nowT = t;
      caustM.uniforms.uTime.value = t;

      // sensors → a point above the hand, front-bottom of the tank (left to right seen from the front)
      let sum = 0, n = 0;
      inp.ir.forEach((v, i) => { if (v) { sum += i; n++; } });
      if (n) { target.set(-BX * 0.85 + (sum / n) / 3 * BX * 1.7, BY0 + 0.05, BZ * 0.55); lastSeen = t; hadTarget = true; }
      if (!n && curOn && t - curSeen < 3) { target.copy(curP); lastSeen = t; hadTarget = true; n = 1; }
      const gathering = n > 0;
      const scattering = !gathering && hadTarget && t - lastSeen < 1.1;

      for (const f of fishes) {
        if (!f.active) continue;
        let max = f.cruise, rate = 1.4;
        const fl = flakes.length ? flakes[0] : null;
        if (fl && !gathering) {
          des.copy(fl.p).sub(C).sub(f.pos); max = 0.2; rate = 2.5;
        } else if (gathering) {
          des.copy(target).add(f.off).sub(f.pos);
          const d = des.length();
          max = 0.34 * Math.min(1, d / 0.1); rate = 3.2;
        } else if (scattering) {
          des.copy(f.pos).sub(target); des.y += 0.04;
          max = 0.5; rate = 4;
        } else {
          if (f.pos.distanceTo(f.wander) < 0.06 || Math.random() < dt * 0.12) newWander(f);
          des.copy(f.wander).sub(f.pos);
        }
        if (des.lengthSq() > 1e-8) des.setLength(max); else des.set(0, 0, 0);
        for (const o of fishes) {
          if (o === f || !o.active) continue;
          push.copy(f.pos).sub(o.pos);
          const d = push.length();
          if (d < 0.05 && d > 1e-5) des.addScaledVector(push, (0.05 - d) * 4 / d);
        }
        if (f.pos.x > BX - 0.04) des.x -= 0.2; if (f.pos.x < -BX + 0.04) des.x += 0.2;
        if (f.pos.y > BY1 - 0.03) des.y -= 0.15; if (f.pos.y < BY0 + 0.03) des.y += 0.15;
        if (f.pos.z > BZ - 0.03) des.z -= 0.15; if (f.pos.z < -BZ + 0.03) des.z += 0.15;
        des.y = THREE.MathUtils.clamp(des.y, -0.5 * Math.hypot(des.x, des.z) - 0.03, 0.5 * Math.hypot(des.x, des.z) + 0.03);

        f.vel.lerp(des, 1 - Math.exp(-dt * rate));
        f.pos.addScaledVector(f.vel, dt);
        f.pos.x = THREE.MathUtils.clamp(f.pos.x, -BX, BX);
        f.pos.y = THREE.MathUtils.clamp(f.pos.y, BY0, BY1);
        f.pos.z = THREE.MathUtils.clamp(f.pos.z, -BZ, BZ);

        world.copy(C).add(f.pos);
        f.g.position.copy(world);
        const sp = f.vel.length();
        const hz = Math.hypot(f.vel.x, f.vel.z);
        if (hz > 0.003) {
          // fish stay level: pitch limited to about ±20°
          dummy.position.copy(world);
          dummy.lookAt(world.x + f.vel.x, world.y + THREE.MathUtils.clamp(f.vel.y, -0.35 * hz, 0.35 * hz), world.z + f.vel.z);
          f.g.quaternion.slerp(dummy.quaternion, 1 - Math.exp(-dt * 5));
        }
        f.phase += dt * (5 + sp * 70);
        f.tp.rotation.y = Math.sin(f.phase) * (0.3 + Math.min(sp, 0.4) * 1.6);
      }

      for (const pl of plants) {
        const a = pl.g.attributes.position;
        for (let i = 0; i < a.count; i++) {
          const y = pl.base[i * 3 + 1], k = y / pl.h;
          a.setX(i, pl.base[i * 3] + Math.sin(t * 1.1 + pl.ph + y * 7) * 0.025 * k * k);
          a.setZ(i, Math.sin(t * 0.8 + pl.ph + y * 5) * 0.015 * k * k);
        }
        a.needsUpdate = true;
      }

      const sp = surfGeo.attributes.position;
      for (let i = 0; i < sp.count; i++) sp.setZ(i, Math.sin(sp.getX(i) * 18 + t * 2.2) * 0.003 + Math.sin(sp.getY(i) * 22 - t * 1.7) * 0.002);
      sp.needsUpdate = true; surfGeo.computeVertexNormals();

      for (let i = 0; i < BUB; i++) {
        const b = bub[i];
        b.y += b.v * dt;
        if (b.y > TH - 0.1) b.y = 0;
        p.set(C.x - 0.48 + Math.sin(t * 3 + b.ph) * 0.006, C.y - TH / 2 + 0.06 + b.y, C.z - 0.15 + Math.cos(t * 2.4 + b.ph) * 0.006);
        sc.setScalar(b.k * (0.6 + b.y * 1.2));
        bubbles.setMatrixAt(i, m4.compose(p, q.identity(), sc));
      }
      bubbles.instanceMatrix.needsUpdate = true;

      for (let i = flakes.length - 1; i >= 0; i--) {
        const k = flakes[i];
        k.p.y = Math.max(k.p.y - dt * 0.07, C.y - TH / 2 + 0.05); k.life -= dt; k.m.position.copy(k.p);
        let eaten = k.life <= 0;
        for (const f of fishes) if (f.active && !eaten && world.copy(C).add(f.pos).distanceTo(k.p) < 0.035) eaten = true;
        if (eaten) { s.remove(k.m); flakes.splice(i, 1); }
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i], a = t - r.userData.born;
        r.scale.setScalar(1 + a * 7); r.material.opacity = Math.max(0, 0.55 * (1 - a / 1.3));
        if (a > 1.3) { s.remove(r); rings.splice(i, 1); }
      }
      camera.userData.step(dt, t, focused);
    },
    get busy() { return rings.length > 0 || flakes.length > 0; },
    // pointer over the tank tile, tile -1..1 coordinates (y up); null when it leaves
    setPointer(x, y) {
      if (x === null) { curOn = false; return; }
      curP.set(C.x + (Math.max(-1, Math.min(1, x))) * BX, C.y + BY0 + (Math.max(-1, Math.min(1, y)) * 0.5 + 0.5) * (BY1 - BY0), C.z);
      curP.sub(C); curOn = true; curSeen = nowT;
    },
    // a click drops a pinch of food; returns 0..3, the lamp sensor under that spot
    dropFood(x, y) {
      const cx = Math.max(-1, Math.min(1, x));
      for (let i = 0; i < 10 && flakes.length < 30; i++) {
        const m = new THREE.Mesh(flakeGeo, flakeM); s.add(m);
        flakes.push({ m, life: 12, p: new THREE.Vector3(C.x + cx * BX + (Math.random() - 0.5) * 0.12, C.y + TH / 2 - 0.08, C.z + (Math.random() - 0.5) * 0.12) });
      }
      return Math.max(0, Math.min(3, Math.round((cx + 1) / 2 * 3)));
    },
  };
}
