// Live feed 2: 뽑기. Turning the real machine raises or lowers `level` (0..1).
// The carnival lights come on bulb by bulb with it; at full, the machine shakes,
// drops a capsule, and the capsule rolls out and opens.
import * as THREE from 'three';
import * as X from './tex.js?v=3';
import { mat, box, mesh, newScene, cctvCam } from './rooms.js?v=3';

const PI = Math.PI;
const PALETTE = [0xff4d6d, 0xffd166, 0x2ec4b6, 0x4cc9f0, 0xff8fab, 0xffaa5a, 0x9b5de5];

function catenary(a, b, sag, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    pts.push(new THREE.Vector3().lerpVectors(a, b, u).add(new THREE.Vector3(0, -sag * 4 * u * (1 - u), 0)));
  }
  return pts;
}

export function createGacha(ctx) {
  const s = newScene(ctx, 0x07040a, 0.07, 0.18);

  // ground and striped tent
  const ground = mesh(new THREE.PlaneGeometry(14, 14), mat(X.wood('boards', [96, 70, 48]), 6, 6, { roughness: 0.7 }), 0, 0, 0, { cast: false });
  ground.rotation.x = -PI / 2; s.add(ground);
  const tentTex = X.stripes('tent', '#b3141f', '#efe3cf', 16);
  const tent = mesh(new THREE.CylinderGeometry(4.2, 4.2, 4.2, 64, 1, true, PI / 2, PI),
    new THREE.MeshStandardMaterial({ map: X.rep(tentTex, 3, 1), side: THREE.BackSide, roughness: 0.95 }), 0, 2.1, 0.6, { cast: false });
  s.add(tent);
  const roof = mesh(new THREE.ConeGeometry(4.25, 1.6, 64, 1, true, PI / 2, PI),
    new THREE.MeshStandardMaterial({ map: X.rep(tentTex, 3, 1), side: THREE.BackSide, roughness: 0.95 }), 0, 5.0, 0.6, { cast: false });
  s.add(roof);

  // bunting
  const flagG = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.09, 0, 0), new THREE.Vector3(0.09, 0, 0), new THREE.Vector3(0, -0.2, 0)]);
  flagG.computeVertexNormals();
  catenary(new THREE.Vector3(-3.4, 3.4, -2.2), new THREE.Vector3(3.4, 3.4, -2.2), 0.7, 22).forEach((p, i) => {
    const f = mesh(flagG, new THREE.MeshStandardMaterial({ color: PALETTE[i % PALETTE.length], side: THREE.DoubleSide, roughness: 0.8 }), p.x, p.y, p.z, { cast: false });
    s.add(f);
  });

  // ── machine ──
  const machine = new THREE.Group();
  s.add(machine);
  const red = new THREE.MeshStandardMaterial({ color: 0xc8102e, metalness: 0.35, roughness: 0.3 });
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
  const capsMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(CR, 20, 14), new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0 }), CAPS);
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
    addBulb(new THREE.Vector3(Math.cos(a) * 0.39, 0.62, Math.sin(a) * 0.39), i % 2 ? 0xffe2a8 : 0xff9f7a);
  }
  // sign
  const sign = new THREE.Group(); sign.position.set(0, 2.35, -1.1);
  const signTex = X.label('gsign', '뽑기', { w: 512, h: 192, bg: '#7c0c18', fg: '#ffe3a3', font: 'bold 120px Pretendard, sans-serif' });
  const signM = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.5 });
  sign.add(box(1.5, 0.56, 0.06, [gold, gold, gold, gold, signM, gold], 0, 0, 0, { cast: false }));
  s.add(sign);
  const sw = 0.8, sh = 0.34;
  const border = [];
  for (let i = 0; i <= 10; i++) border.push([-sw + i * 0.16, sh]);
  for (let i = 1; i <= 4; i++) border.push([sw, sh - i * 0.136]);
  for (let i = 1; i <= 10; i++) border.push([sw - i * 0.16, -sh]);
  for (let i = 1; i <= 3; i++) border.push([-sw, -sh + i * 0.136]);
  border.forEach(([x, y]) => addBulb(new THREE.Vector3(x, 2.35 + y, -1.06), 0xfff0c8));
  // string lights
  const strings = [
    [new THREE.Vector3(-3.4, 3.0, -1.6), new THREE.Vector3(3.4, 3.0, -1.6), 0.55, 20],
    [new THREE.Vector3(-3.2, 3.15, 0.4), new THREE.Vector3(3.2, 3.15, 0.4), 0.7, 18],
    [new THREE.Vector3(-3.6, 2.8, -0.6), new THREE.Vector3(0.2, 3.6, -2.8), 0.35, 12],
    [new THREE.Vector3(3.6, 2.8, -0.6), new THREE.Vector3(-0.2, 3.6, -2.8), 0.35, 12],
  ];
  const wireM = new THREE.LineBasicMaterial({ color: 0x15110c });
  strings.forEach(([a, b, sag, n], si) => {
    const pts = catenary(a, b, sag, n);
    s.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
    pts.slice(1, -1).forEach((p, i) => addBulb(p.clone().add(new THREE.Vector3(0, -0.05, 0)), PALETTE[(i + si) % PALETTE.length]));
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
  s.add(new THREE.HemisphereLight(0x3a2448, 0x050305, 0.3));
  const inner = new THREE.PointLight(0xffc27a, 0, 2.5, 2); inner.position.set(0, GY, 0); machine.add(inner);
  const key = new THREE.SpotLight(0xffe0b8, 0, 7, 0.55, 0.7, 1.6);
  key.position.set(0.6, 3.6, 1.6); key.target.position.set(0, 0.7, 0);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006;
  s.add(key, key.target);
  const fills = [[-2.2, 2.7, 0.2, 0xff8a5a], [2.2, 2.7, 0.2, 0xffd28a], [0, 1.7, 0.9, 0xffe6b0]].map(([x, y, z, c]) => {
    const l = new THREE.PointLight(c, 0, 6, 2); l.position.set(x, y, z); s.add(l); return l;
  });
  const night = new THREE.PointLight(0x5a6cff, 0.6, 6, 2); night.position.set(-1.5, 2.5, 2); s.add(night);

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
  cf.forEach((c, i) => conf.setColorAt(i, new THREE.Color(PALETTE[i % PALETTE.length]).multiplyScalar(1.6)));
  conf.visible = false; s.add(conf);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), v3 = new THREE.Vector3(), cc = new THREE.Color();
  let prevLevel = 0, motion = 0, jt = -1, fired = false, swirl = 0, fade = 0, rearmed = false;

  const EXIT = new THREE.Vector3(0, 0.17, 0.4), REST_Z = 0.85;

  function startJackpot() {
    jt = 0; fired = true; fade = 1; rearmed = false;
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

  const camera = cctvCam(54, [0.95, 2.35, 3.3], [0, 1.05, 0], { zoom: 46, zoomLook: [0, 1.15, 0.1] });

  return {
    scene: s, camera, exposure: 1.15,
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
          prize.visible = true;
          const u = jt - 1.35;
          if (u < 0.3) {
            const k = u / 0.3;
            prize.position.set(0, EXIT.y - 0.1 * k * k, EXIT.z + 0.18 * k);
          } else {
            const k = Math.min(1, (u - 0.3) / 1.2), e = 1 - Math.pow(1 - k, 3);
            prize.position.set(0, 0.07, EXIT.z + 0.18 + (REST_Z - EXIT.z - 0.18) * e);
            spin.rotation.x = e * 9;
            prize.position.y = 0.07 + Math.abs(Math.sin(e * PI * 2)) * 0.03 * (1 - e);
          }
        }
        if (jt > 3.0) {
          const k = Math.min(1, (jt - 3.0) / 0.6), e = 1 - Math.pow(1 - k, 3);
          spin.rotation.x = 9 + (Math.round(9 / (PI * 2)) * PI * 2 - 9) * e;
          topHalf.position.set(0.06 * e, 0.14 * e, -0.02 * e);
          topHalf.rotation.z = -1.2 * e;
          if (!orb.visible) { orb.visible = true; burst(prize.position.clone().add(new THREE.Vector3(0, 0.05, 0))); }
          orb.position.set(prize.position.x, prize.position.y + 0.04 + 0.22 * e + Math.sin(t * 2) * 0.01, prize.position.z);
          orbLight.intensity = 3 * e;
          orbHalo.material.opacity = 0.85 * e;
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
