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

export function flicker(t, seed) {
  const s = Math.sin(t * 13.1 + seed) * Math.sin(t * 7.7 + seed * 3) + Math.sin(t * 31 + seed);
  return s > 1.1 ? 0.15 : (Math.sin(t * 0.7 + seed) > 0.96 ? 0.4 : 1);
}

// ── Shared marine helpers for ambient aquarium feeds ──────────
function makeTankGlassMat(seed, uTime, { fogColor = 0x06151e, fogDensity = 0.06, tunnel = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uSeed: { value: seed },
      uFogColor: { value: new THREE.Color(fogColor) },
      uFogDensity: { value: fogDensity },
      uTunnel: { value: tunnel ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vFogDepth;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime, uSeed, uFogDensity, uTunnel;
      uniform vec3 uFogColor;
      varying vec2 vUv;
      varying float vFogDepth;

      float fishSil(vec2 uv, vec2 pos, float len, float dir, float ph) {
        vec2 d = uv - pos;
        d.x *= dir;
        d.y += sin(d.x * 24.0 / len - uTime * 3.2 + ph) * 0.004 * smoothstep(0.0, -len, d.x);
        vec2 b = vec2(d.x / (len * 0.55), d.y / (len * 0.21));
        float body = smoothstep(1.0, 0.45, length(b));
        vec2 t = d - vec2(-len * 0.52, 0.0);
        float tw = max(0.001, -t.x * 0.58);
        float tail = step(t.x, 0.0) * step(-len * 0.34, t.x) * smoothstep(tw, tw * 0.35, abs(t.y));
        return clamp(max(body, tail * 0.85), 0.0, 1.0);
      }

      void main() {
        float t = uTime;
        float sd = uSeed;
        // For tunnel cylinder: vUv.x wraps left(0)->zenith(0.5)->right(1), vUv.y runs along tunnel length
        float h = mix(vUv.y, sin(vUv.x * 3.14159265), uTunnel);
        float along = mix(vUv.x, vUv.y * 3.2, uTunnel);

        vec3 deepCol = vec3(0.03, 0.15, 0.23);
        vec3 midCol  = vec3(0.09, 0.38, 0.52);
        vec3 topCol  = vec3(0.42, 0.80, 0.88);
        vec3 col = mix(deepCol, midCol, smoothstep(0.0, 0.55, h));
        col = mix(col, topCol, smoothstep(0.52, 1.0, h));

        // Slanted drifting sunlight shafts
        float slant = along * 5.0 + (1.0 - h) * 0.9;
        float s1 = pow(0.5 + 0.5 * sin(slant * 2.2 + t * 0.22 + sd * 3.1), 4.0);
        float s2 = pow(0.5 + 0.5 * sin(slant * 3.6 - t * 0.16 + sd * 5.3), 5.0);
        float rays = (s1 * 0.55 + s2 * 0.40) * smoothstep(0.10, 0.96, h);
        col += vec3(0.32, 0.64, 0.72) * rays * 0.52;

        // Shimmering surface caustic ripples high in the water
        float c1 = sin(along * 20.0 + t * 0.85 + sin(h * 11.0 - t * 0.55 + sd));
        float c2 = cos(along * 14.0 - t * 0.65 + sin(along * 8.0 + h * 13.0 + sd * 2.0));
        float caus = pow(max(0.0, 0.5 + 0.5 * c1 * c2), 5.0) * smoothstep(0.50, 0.98, h);
        col += vec3(0.38, 0.78, 0.86) * caus * 0.32;

        // Low reef + swaying kelp silhouettes in corridor windows
        if (uTunnel < 0.5) {
          float reefH = 0.14 + 0.06 * sin(vUv.x * 6.2 + sd * 3.7) + 0.032 * sin(vUv.x * 14.5 + sd * 1.9);
          float reef = 1.0 - smoothstep(reefH - 0.015, reefH + 0.025, vUv.y);
          // Swaying kelp fronds rising from left/right edges of reef
          float kelp = 0.0;
          for (int k = 0; k < 5; k++) {
            float fk = float(k);
            float kx = fract(0.11 + fk * 0.21 + sd * 0.29);
            float kh = 0.28 + 0.30 * fract(sin(fk * 19.7 + sd * 7.1) * 43.0);
            float sway = sin(t * 0.75 + vUv.y * 8.0 + fk * 2.1 + sd) * 0.028 * smoothstep(0.0, kh, vUv.y);
            float kw = mix(0.028, 0.006, clamp(vUv.y / kh, 0.0, 1.0));
            float blade = (1.0 - smoothstep(kw * 0.45, kw, abs(vUv.x - (kx + sway)))) * (1.0 - smoothstep(kh - 0.04, kh, vUv.y));
            kelp = max(kelp, blade);
          }
          col = mix(col, vec3(0.015, 0.075, 0.115), max(reef * 0.90, kelp * 0.78));
        }

        // Calm distant fish silhouettes (high-contrast enough to read clearly in monochrome CCTV)
        vec2 fuv = vec2(fract(along * 0.5), h);
        float silFar = 0.0;
        for (int i = 0; i < 5; i++) {
          float fi = float(i);
          float dir = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
          float spd = 0.018 + 0.009 * fract(sin(fi * 17.3 + sd) * 91.7);
          float px = fract(0.12 + fi * 0.21 + sd * 0.31 + t * spd * dir);
          float py = 0.28 + 0.48 * fract(sin(fi * 31.1 + sd * 4.7) * 43.2) + sin(t * 0.45 + fi * 2.1) * 0.025;
          silFar = max(silFar, fishSil(fuv, vec2(px, py), 0.095 + 0.035 * fract(fi * 0.7), dir, fi * 2.0 + sd));
        }
        col = mix(col, vec3(0.015, 0.09, 0.14), silFar * 0.72);

        // Micro-bubbles
        for (int i = 0; i < 4; i++) {
          float fi = float(i);
          float bx = fract(0.14 + fi * 0.23 + sd * 0.41) + sin(t * 1.1 + fi * 3.0) * 0.008;
          float by = fract(t * (0.045 + fi * 0.01) + fi * 0.37 + sd);
          float bd = length((fuv - vec2(bx, by)) * vec2(1.4, 1.0));
          col += vec3(0.45, 0.86, 0.94) * smoothstep(0.009, 0.001, bd) * 0.28;
        }

        if (uTunnel < 0.5) {
          float ex = smoothstep(0.0, 0.06, vUv.x) * smoothstep(0.0, 0.06, 1.0 - vUv.x);
          float ey = smoothstep(0.0, 0.08, vUv.y) * smoothstep(0.0, 0.08, 1.0 - vUv.y);
          col *= 0.65 + 0.35 * ex * ey;
        }

        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: tunnel ? THREE.BackSide : THREE.FrontSide,
  });
}

// Streamlined 3D fish geometry (nose at +z, tail at -z)
function makeFishGeo() {
  const sh = new THREE.Shape();
  sh.moveTo(0.50, 0.0);
  sh.quadraticCurveTo(0.18, 0.19, -0.22, 0.09);
  sh.lineTo(-0.46, 0.20);
  sh.lineTo(-0.36, 0.0);
  sh.lineTo(-0.46, -0.19);
  sh.lineTo(-0.22, -0.09);
  sh.quadraticCurveTo(0.18, -0.18, 0.50, 0.0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 2 });
  g.translate(0, 0, -0.03);
  g.rotateY(-PI / 2); // +x nose -> +z
  g.computeVertexNormals();
  return g;
}

// Swept manta / eagle ray silhouette (nose at +z, long whip tail at -z)
function makeRayGeo() {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0.42);
  sh.quadraticCurveTo(0.24, 0.30, 0.88, -0.05);
  sh.quadraticCurveTo(0.36, -0.20, 0.08, -0.34);
  sh.lineTo(0.02, -1.10);
  sh.lineTo(-0.02, -1.10);
  sh.lineTo(-0.08, -0.34);
  sh.quadraticCurveTo(-0.36, -0.20, -0.88, -0.05);
  sh.quadraticCurveTo(-0.24, 0.30, 0, 0.42);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 });
  g.translate(0, 0, -0.02);
  g.rotateX(PI / 2); // +y nose -> +z
  g.computeVertexNormals();
  return g;
}

// Lightweight reef shark group (nose at +z)
function makeShark(m) {
  const grp = new THREE.Group();
  const prof = [
    new THREE.Vector2(0.0, 0.95), new THREE.Vector2(0.11, 0.72), new THREE.Vector2(0.18, 0.32),
    new THREE.Vector2(0.17, -0.08), new THREE.Vector2(0.10, -0.52), new THREE.Vector2(0.04, -0.92), new THREE.Vector2(0.0, -1.0),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 14), m);
  body.rotation.x = PI / 2;
  body.scale.set(0.95, 1.0, 0.82);
  grp.add(body);
  // Dorsal fin
  const dsh = new THREE.Shape();
  dsh.moveTo(0.16, 0); dsh.quadraticCurveTo(-0.02, 0.34, -0.22, 0.30); dsh.lineTo(-0.14, 0); dsh.closePath();
  const dgeo = new THREE.ExtrudeGeometry(dsh, { depth: 0.025, bevelEnabled: false });
  dgeo.translate(0, 0, -0.0125); dgeo.rotateY(-PI / 2);
  const dorsal = new THREE.Mesh(dgeo, m); dorsal.position.set(0, 0.11, 0.1); grp.add(dorsal);
  // Crescent tail fin
  const tsh = new THREE.Shape();
  tsh.moveTo(0.08, 0.04); tsh.lineTo(-0.28, 0.36); tsh.lineTo(-0.14, 0.0); tsh.lineTo(-0.24, -0.26); tsh.lineTo(0.08, -0.04); tsh.closePath();
  const tgeo = new THREE.ExtrudeGeometry(tsh, { depth: 0.02, bevelEnabled: false });
  tgeo.translate(0, 0, -0.01); tgeo.rotateY(-PI / 2);
  const tail = new THREE.Mesh(tgeo, m); tail.position.set(0, 0, -0.92); grp.add(tail);
  // Swept pectoral fins
  const psh = new THREE.Shape();
  psh.moveTo(0, 0.18); psh.lineTo(0.46, -0.18); psh.lineTo(0.10, -0.18); psh.closePath();
  const pgeo = new THREE.ExtrudeGeometry(psh, { depth: 0.02, bevelEnabled: false });
  pgeo.translate(0, 0, -0.01); pgeo.rotateX(PI / 2);
  for (const sx of [-1, 1]) {
    const fin = new THREE.Mesh(pgeo, m);
    fin.scale.x = sx; fin.position.set(sx * 0.10, -0.04, 0.25); fin.rotation.z = -sx * 0.18;
    grp.add(fin);
  }
  return grp;
}

// ── 01 메인 수조 B (high corner CCTV of the live main tank) ──

// ── lightweight shadowy CCTV visitors for ambient feeds (permanently depart on capsule) ──
function visitorMats() {
  const bodyM = new THREE.MeshStandardMaterial({ color: 0x6a7c8a, emissive: 0x5a6c7a, roughness: 0.92, metalness: 0.04 });   // lifted so the silhouettes read in the dim grey feeds
  const shM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false });
  return { bodyM, shM };
}

function buildPerson(bodyM, shM, sc) {
  const g = new THREE.Group();
  g.scale.setScalar(sc);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16), shM);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.015; g.add(sh);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), bodyM); head.position.y = 1.58; g.add(head);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.66, 10), bodyM); torso.position.y = 1.14; g.add(torso);
  const legGeo = new THREE.CylinderGeometry(0.058, 0.046, 0.78, 8);
  legGeo.translate(0, -0.39, 0);
  const lLeg = new THREE.Mesh(legGeo, bodyM); lLeg.position.set(-0.085, 0.80, 0); g.add(lLeg);
  const rLeg = new THREE.Mesh(legGeo, bodyM); rLeg.position.set(0.085, 0.80, 0); g.add(rLeg);
  const armGeo = new THREE.CylinderGeometry(0.042, 0.036, 0.56, 8);
  armGeo.translate(0, -0.28, 0);
  const lArm = new THREE.Mesh(armGeo, bodyM); lArm.position.set(-0.20, 1.40, 0); g.add(lArm);
  const rArm = new THREE.Mesh(armGeo, bodyM); rArm.position.set(0.20, 1.40, 0); g.add(rArm);
  return { g, lLeg, rLeg, lArm, rArm };
}

// The person who left the tank hall shows up standing still in a small feed: one slot per capsule,
// the first in the farthest room, then a room nearer the hall, then closer to that camera.
// Same model and material as the walking visitors. `slots` = [{ stage, x, z, yaw, scale }].
export function addStander(s, ctx, roomName, slots) {
  const { bodyM, shM } = visitorMats();
  const { g } = buildPerson(bodyM, shM, 1);
  g.visible = false;
  s.add(g);
  if (!ctx._standers) ctx._standers = {};
  ctx._standers[roomName] = {
    show(stage) {
      const sl = slots.find((q) => q.stage === stage);
      g.visible = !!sl;
      if (!sl) return;
      g.scale.setScalar(sl.scale || 1);
      g.position.set(sl.x, 0, sl.z);
      g.rotation.y = sl.yaw;
      g.userData.base = sl.scale || 1;
    },
  };
  return (t) => {
    if (!g.visible) return;
    const b = g.userData.base || 1;
    g.scale.y = b * (1 + Math.sin(t * 1.3) * 0.004);   // barely breathing
  };
}

// capsule n: move the single standing person; the room that does not hold him hides it
export function placeStander(ctx, n) {
  if (!ctx._standers) return;
  for (const r of Object.values(ctx._standers)) r.show(-1);
  const stage = Math.min(n, 4);
  ctx._standers[stage <= 1 ? 'garage' : 'exhibitCorridor']?.show(stage);
}

export function addRoomVisitors(s, ctx, roomName, specs) {
  if (!ctx._vPool) {
    ctx._vPool = [];
    ctx._vPick = 0;
    ctx.registerVisitor = (entry) => ctx._vPool.push(entry);
    ctx.dismissVisitor = () => {
      const alive = ctx._vPool.filter(e => !e.departed);
      if (!alive.length) return;
      const preferAq = (ctx._vPick++ % 2) === 0;
      const pool = alive.filter(e => preferAq ? e.room === 'aq' : e.room !== 'aq');
      const list = pool.length ? pool : alive;
      const vis = list.filter(e => e.isVisible && e.isVisible());
      const pick = (vis.length ? vis : list)[Math.floor(Math.random() * (vis.length ? vis.length : list.length))];
      pick.departed = true;
      pick.depart();
    };
  }
  const { bodyM, shM } = visitorMats();
  const list = specs.map((sp, i) => {
    const sc = sp.scale || (0.94 + (i % 3) * 0.05);
    const { g, lLeg, rLeg, lArm, rArm } = buildPerson(bodyM, shM, sc);
    const x0 = sp.pts[0][0], z0 = sp.pts[0][1];
    g.position.set(x0, 0, z0);
    s.add(g);
    const v = {
      g, lLeg, rLeg, lArm, rArm,
      pts: sp.pts, exit: sp.exit, idx: 0,
      x: x0, z: z0, yaw: sp.yaw || 0,
      state: 'gaze', timer: 2 + i * 2.3, phase: i * 1.9,
      speed: 0.72 + (i % 2) * 0.14, departed: false,
    };
    ctx.registerVisitor({
      room: roomName,
      departed: false,
      isVisible: () => v.state !== 'gone',
      depart: () => { v.departed = true; v.state = 'exit'; },
    });
    return v;
  });
  return (dt, t) => {
    for (const v of list) {
      if (v.state === 'gone') continue;
      let walking = false;
      if (v.state === 'gaze') {
        v.timer -= dt;
        if (v.timer <= 0) { v.idx = (v.idx + 1) % v.pts.length; v.state = 'walk'; }
      } else {
        const tgt = v.state === 'exit' ? v.exit : v.pts[v.idx];
        const dx = tgt[0] - v.x, dz = tgt[1] - v.z, dist = Math.hypot(dx, dz);
        if (dist < 0.22) {
          if (v.state === 'exit') { v.state = 'gone'; v.g.visible = false; continue; }
          v.state = 'gaze'; v.timer = 4.5 + Math.random() * 6.5;
        } else {
          walking = true;
          const want = Math.atan2(dx, dz);
          let dy = want - v.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          v.yaw += THREE.MathUtils.clamp(dy, -2.4 * dt, 2.4 * dt);
          const sp = v.state === 'exit' ? v.speed * 1.15 : v.speed;
          v.x += (dx / dist) * sp * dt; v.z += (dz / dist) * sp * dt;
        }
      }
      const sw = walking ? Math.sin(t * 5.2 + v.phase) * 0.36 : 0;
      v.lLeg.rotation.x = sw; v.rLeg.rotation.x = -sw;
      v.lArm.rotation.x = -sw * 0.65; v.rArm.rotation.x = sw * 0.65;
      v.g.position.set(v.x, walking ? Math.abs(Math.sin(t * 5.2 + v.phase)) * 0.025 : 0, v.z);
      v.g.rotation.y = v.yaw;
    }
  };
}

export function mainTankAngle(ctx) {
  const aq = ctx.aquarium;
  const s = aq.scene;
  const refl = s.children.find((o) => typeof o.getRenderTarget === 'function');
  const camera = cctvCam(60, [-5.6, 5.1, 5.0], [0.55, 2.35, -2.8], { pan: 0.05, panSpeed: 0.05 });
  return {
    scene: s, camera, exposure: 1.0,
    beforeRender() { if (refl) refl.visible = false; },
    afterRender() { if (refl) refl.visible = true; },
    update(dt, t, inp, focused) {
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 02 해저 터널 (underwater curved acrylic tunnel) ─────────
export function underwaterTunnel(ctx) {
  const s = newScene(ctx, 0x061a24, 0.052, 0.22);
  const uTime = { value: 0 };
  const R = 2.35, KNEE = 0.85, D = 22, Z0 = -4; // z runs from -15 to +7

  // Outer backlit water dome (slightly beyond the acrylic so 3D fish glide overhead inside the water!)
  const waterDome = mesh(
    new THREE.CylinderGeometry(R + 2.4, R + 2.4, D + 2, 40, 1, true, -PI / 2, PI),
    makeTankGlassMat(2.7, uTime, { fogColor: 0x061a24, fogDensity: 0.052, tunnel: true }),
    0, KNEE, Z0, { cast: false, receive: false }
  );
  waterDome.rotation.x = -PI / 2;
  s.add(waterDome);

  // Inner curved acrylic tunnel shell (subtle glass tint)
  const acrylicM = new THREE.MeshStandardMaterial({
    color: 0x9de6ff, transparent: true, opacity: 0.12, roughness: 0.08, metalness: 0.1,
    side: THREE.BackSide, depthWrite: false,
  });
  const acrylic = mesh(
    new THREE.CylinderGeometry(R, R, D, 36, 1, true, -PI / 2, PI),
    acrylicM, 0, KNEE, Z0, { cast: false, receive: false }
  );
  acrylic.rotation.x = -PI / 2;
  s.add(acrylic);

  // Dark steel structural arch ribs + longitudinal purlins
  const steelM = new THREE.MeshStandardMaterial({ color: 0x1e2c34, metalness: 0.72, roughness: 0.36 });
  const chromeM = new THREE.MeshStandardMaterial({ color: 0x98b0bc, metalness: 0.85, roughness: 0.26 });
  const ribGeo = new THREE.TorusGeometry(R - 0.03, 0.065, 8, 36, PI);
  for (let z = -14; z <= 6; z += 2.5) {
    s.add(mesh(ribGeo, steelM, 0, KNEE, z, { cast: false }));
  }
  for (const ang of [-1.05, -0.52, 0.52, 1.05]) {
    const px = Math.sin(ang) * (R - 0.02), py = KNEE + Math.cos(ang) * (R - 0.02);
    const purlin = mesh(new THREE.CylinderGeometry(0.026, 0.026, D, 8), steelM, px, py, Z0, { cast: false });
    purlin.rotation.x = PI / 2; s.add(purlin);
  }

  // Floor, moving walkway (travelator), concrete knee-walls, handrails, baseboard strips
  const floorM = mat(X.concrete('tunf', '#2c3d46'), 3, 12, { roughness: 0.42 });
  const fl = mesh(new THREE.PlaneGeometry(R * 2, D), floorM, 0, 0, Z0, { cast: false });
  fl.rotation.x = -PI / 2; s.add(fl);
  const beltM = mat(X.stripes('belt', '#161e24', '#212c34', 48), 1, 14, { roughness: 0.65 });
  const belt = mesh(new THREE.PlaneGeometry(1.5, D), beltM, 0, 0.012, Z0, { cast: false });
  belt.rotation.x = -PI / 2; s.add(belt);
  for (const sx of [-1, 1]) {
    s.add(box(0.08, 0.04, D, chromeM, sx * 0.78, 0.02, Z0, { cast: false }));
    s.add(box(0.28, KNEE, D, mat(X.concrete('tunk', '#22313a'), 1, 8, { roughness: 0.78 }), sx * (R - 0.05), KNEE / 2, Z0, { cast: false }));
    s.add(box(0.32, 0.06, D, steelM, sx * (R - 0.05), KNEE + 0.02, Z0, { cast: false }));
    // Stainless handrail + stanchions
    const rail = mesh(new THREE.CylinderGeometry(0.022, 0.022, D, 10), chromeM, sx * 1.85, 0.92, Z0, { cast: false });
    rail.rotation.x = PI / 2; s.add(rail);
    for (let z = -13; z <= 5; z += 2.5) {
      s.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 8), chromeM, sx * 1.85, 0.46, z, { cast: false }));
    }
    // Subtle low-level guide LED strip
    s.add(box(0.02, 0.03, D, new THREE.MeshBasicMaterial({ color: 0x7ad4ff }), sx * (R - 0.2), 0.14, Z0, { cast: false, receive: false }));
  }

  // Animated water caustics dancing across the tunnel floor
  const causMat = X.causticMaterial(0x88dcff, 0.42, 3.4);
  const causFloor = mesh(new THREE.PlaneGeometry(R * 1.9, D), causMat, 0, 0.018, Z0, { cast: false, receive: false });
  causFloor.rotation.x = -PI / 2; s.add(causFloor);

  // Far end concrete portal bulkhead + exit sign
  const portalM = mat(X.concrete('tunp', '#1b2830'), 2, 2, { roughness: 0.85 });
  s.add(box(1.7, 3.8, 0.3, portalM, -1.85, 1.9, -15, { cast: false }));
  s.add(box(1.7, 3.8, 0.3, portalM, 1.85, 1.9, -15, { cast: false }));
  s.add(box(2.0, 1.4, 0.3, portalM, 0, 3.1, -15, { cast: false }));
  s.add(mesh(new THREE.PlaneGeometry(2.0, 2.4), new THREE.MeshBasicMaterial({ color: 0x051018 }), 0, 1.2, -15.2, { cast: false }));
  const exitSign = mesh(new THREE.BoxGeometry(0.48, 0.18, 0.04), [0, 0, 0, 0, new THREE.MeshBasicMaterial({ map: X.label('texit', '비상구'), color: new THREE.Color(1.9, 1.9, 1.9) }), 0].map(m => m || new THREE.MeshBasicMaterial({ color: 0x0c3b1e })), 0, 2.58, -14.8, { cast: false });
  s.add(exitSign);

  // 3D marine silhouettes gliding overhead OUTSIDE the acrylic arch (crisp dark backlit silhouettes)
  const silM = new THREE.MeshBasicMaterial({ color: 0x091e2a });
  const fishGeo = makeFishGeo();
  const NF = 32;
  const fishIM = new THREE.InstancedMesh(fishGeo, silM, NF);
  fishIM.frustumCulled = false; s.add(fishIM);
  const fishData = Array.from({ length: NF }, (_, i) => ({
    ang: -1.15 + Math.random() * 2.3,
    rad: R + 0.35 + Math.random() * 1.15,
    z: -14 + Math.random() * 18,
    sp: (0.45 + Math.random() * 0.55) * (i % 3 === 0 ? -1 : 1),
    sz: 0.45 + Math.random() * 0.42,
    ph: Math.random() * 6.3,
  }));
  const ray = mesh(makeRayGeo(), new THREE.MeshBasicMaterial({ color: 0x071924 }), 0, KNEE + R + 0.55, -3.5, { cast: false });
  ray.scale.setScalar(1.65); s.add(ray);
  const shark = makeShark(new THREE.MeshBasicMaterial({ color: 0x081c28 }));
  shark.scale.setScalar(1.38); s.add(shark);

  // Cool top-down lighting from the water overhead
  for (const z of [-10, -4, 2]) {
    const l = new THREE.RectAreaLight(0x82ddff, 3.6, 2.4, 4.2);
    l.position.set(0, KNEE + R - 0.15, z); l.lookAt(0, 0, z); s.add(l);
  }
  s.add(new THREE.HemisphereLight(0x8ee2ff, 0x091a24, 0.75));

  const dummy = new THREE.Object3D(), m4 = new THREE.Matrix4(), sc = new THREE.Vector3();
  const p = new THREE.Vector3(), nxt = new THREE.Vector3();
  const camera = cctvCam(68, [1.2, 2.35, 5.2], [-0.2, 1.15, -6.5], { pan: 0.05, panSpeed: 0.05 });

  const stepVisitors = addRoomVisitors(s, ctx, 'underwaterTunnel', [
    { pts: [[-0.45, -1.5], [-0.35, -5.2], [0.25, -3.4]], exit: [0.0, 7.8], yaw: 3.0 },
    { pts: [[0.55, -6.4], [0.35, -2.6], [-0.25, -7.8]], exit: [0.0, -16.5], yaw: 0.2 }
  ]);
  return {
    scene: s, camera, exposure: 1.08,
    update(dt, t, inp, focused) {
      uTime.value = t;
      causMat.uniforms.uTime.value = t;
      // Overhead fish school
      for (let i = 0; i < NF; i++) {
        const f = fishData[i];
        let z = f.z + t * f.sp;
        z = ((((z + 15) % 22) + 22) % 22) - 15;
        const a = f.ang + Math.sin(t * 0.3 + f.ph) * 0.12;
        p.set(Math.sin(a) * f.rad, KNEE + Math.cos(a) * f.rad, z);
        nxt.set(Math.sin(a) * f.rad, KNEE + Math.cos(a) * f.rad, z + Math.sign(f.sp) * 0.5);
        dummy.position.copy(p); dummy.lookAt(nxt);
        fishIM.setMatrixAt(i, m4.compose(p, dummy.quaternion, sc.setScalar(f.sz)));
      }
      fishIM.instanceMatrix.needsUpdate = true;
      // Sweeping manta ray arching cleanly across the visible upper tunnel dome
      const ra = Math.sin(t * 0.14 - 0.4) * 0.95;
      const rz = -3.8 + Math.cos(t * 0.14 - 0.4) * 3.8;
      const ra2 = Math.sin((t + 0.25) * 0.14 - 0.4) * 0.95, rz2 = -3.8 + Math.cos((t + 0.25) * 0.14 - 0.4) * 3.8;
      ray.position.set(Math.sin(ra) * (R + 0.58), KNEE + Math.cos(ra) * (R + 0.58), rz);
      ray.lookAt(Math.sin(ra2) * (R + 0.58), KNEE + Math.cos(ra2) * (R + 0.58), rz2);
      // Reef shark cruising along the side/upper arch
      const sa = t * 0.12 + 0.8;
      const spx = Math.sin(Math.sin(sa) * 0.92) * (R + 0.85), spy = KNEE + Math.cos(Math.sin(sa) * 0.92) * (R + 0.85), spz = -3.2 + Math.cos(sa) * 4.8;
      const sa2 = (t + 0.25) * 0.12 + 0.8;
      shark.position.set(spx, spy, spz);
      shark.lookAt(Math.sin(Math.sin(sa2) * 0.92) * (R + 0.85), KNEE + Math.cos(Math.sin(sa2) * 0.92) * (R + 0.85), -3.2 + Math.cos(sa2) * 4.8);
      stepVisitors(dt, t);
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 04 수조 상부 (open-top main tank & maintenance catwalk) ──
export function tankCatwalk(ctx) {
  const s = newScene(ctx, 0x07151d, 0.036, 0.24);
  const W = 12, D = 15, H = 5.4;
  // Tank opening: x -3.6..3.6, z -5.6..2.2, depth 3.4
  const TX = 3.6, TZ0 = -5.6, TZ1 = 2.2, TD = 3.4;
  const deckM = (w, h) => mat(X.concrete('catd', '#495860'), w / 2.2, h / 2.2, { roughness: 0.72 });
  const wallM = (w, h) => mat(X.concrete('catw', '#36444c'), w / 2.6, h / 2.6, { roughness: 0.85 });
  const tankWallM = (w, h) => mat(X.concrete('cattw', '#1d4658'), w / 2, h / 2, { roughness: 0.65 });
  const plane = (w, h, m, x, y, z, rx, ry) => {
    const o = mesh(new THREE.PlaneGeometry(w, h), m, x, y, z, { cast: false });
    o.rotation.set(rx, ry, 0); s.add(o);
  };

  // Concrete service deck surrounding open tank
  plane(W / 2 - TX, D, deckM(W / 2 - TX, D), -(W / 2 + TX) / 2, 0, 0, -PI / 2, 0);
  plane(W / 2 - TX, D, deckM(W / 2 - TX, D), (W / 2 + TX) / 2, 0, 0, -PI / 2, 0);
  plane(TX * 2, D / 2 + TZ0, deckM(TX * 2, D / 2 + TZ0), 0, 0, (-D / 2 + TZ0) / 2, -PI / 2, 0);
  plane(TX * 2, D / 2 - TZ1, deckM(TX * 2, D / 2 - TZ1), 0, 0, (D / 2 + TZ1) / 2, -PI / 2, 0);
  // Concrete tank coping curb around water opening
  const curbM = mat(X.concrete('catcurb', '#5d6e78'), 2, 1, { roughness: 0.65 });
  s.add(box(TX * 2 + 0.4, 0.14, 0.22, curbM, 0, 0.07, TZ0 - 0.11, { cast: false }));
  s.add(box(TX * 2 + 0.4, 0.14, 0.22, curbM, 0, 0.07, TZ1 + 0.11, { cast: false }));
  s.add(box(0.22, 0.14, TZ1 - TZ0, curbM, -TX - 0.11, 0.07, (TZ0 + TZ1) / 2, { cast: false }));
  s.add(box(0.22, 0.14, TZ1 - TZ0, curbM, TX + 0.11, 0.07, (TZ0 + TZ1) / 2, { cast: false }));
  // Submerged tank walls & luminous floor
  plane(TX * 2, TD, tankWallM(TX * 2, TD), 0, -TD / 2, TZ0, 0, 0);
  plane(TX * 2, TD, tankWallM(TX * 2, TD), 0, -TD / 2, TZ1, 0, PI);
  plane(TZ1 - TZ0, TD, tankWallM(TZ1 - TZ0, TD), -TX, -TD / 2, (TZ0 + TZ1) / 2, 0, PI / 2);
  plane(TZ1 - TZ0, TD, tankWallM(TZ1 - TZ0, TD), TX, -TD / 2, (TZ0 + TZ1) / 2, 0, -PI / 2);
  plane(TX * 2, TZ1 - TZ0, new THREE.MeshBasicMaterial({ color: 0x2c86a4 }), 0, -TD, (TZ0 + TZ1) / 2, -PI / 2, 0);
  // Outer industrial room shell
  plane(W, H, wallM(W, H), 0, H / 2, -D / 2, 0, 0);
  plane(W, H, wallM(W, H), 0, H / 2, D / 2, 0, PI);
  plane(D, H, wallM(D, H), -W / 2, H / 2, 0, 0, PI / 2);
  plane(D, H, wallM(D, H), W / 2, H / 2, 0, 0, -PI / 2);
  plane(W, D, mat(X.concrete('catc', '#1a2328'), 4, 4, { roughness: 0.95 }), 0, H, 0, PI / 2, 0);

  // Industrial galvanized safety railings around the open tank
  const railM = new THREE.MeshStandardMaterial({ color: 0x8ea4b0, metalness: 0.78, roughness: 0.34 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x222c33, metalness: 0.65, roughness: 0.45 });
  const addRail = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, ry = Math.atan2(x2 - x1, z2 - z1);
    for (const y of [0.55, 1.05]) {
      const b = mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 8), railM, cx, y, cz, { cast: false });
      b.rotation.set(PI / 2, 0, -ry); s.add(b);
    }
    const n = Math.max(2, Math.round(len / 1.5));
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      s.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.08, 8), railM, x1 + (x2 - x1) * u, 0.54, z1 + (z2 - z1) * u, { cast: false }));
    }
  };
  addRail(-TX - 0.15, TZ0 - 0.15, TX + 0.15, TZ0 - 0.15);
  addRail(-TX - 0.15, TZ1 + 0.15, TX + 0.15, TZ1 + 0.15);
  addRail(-TX - 0.15, TZ0 - 0.15, -TX - 0.15, TZ1 + 0.15);
  addRail(TX + 0.15, TZ0 - 0.15, TX + 0.15, TZ1 + 0.15);

  // Cantilevered steel feeding grate platform + buckets on the right deck
  s.add(box(1.6, 0.08, 1.8, darkSteel, -TX + 0.75, 0.12, -1.6, { cast: false }));
  const bucketM = new THREE.MeshStandardMaterial({ color: 0x3b7898, roughness: 0.45 });
  s.add(mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.38, 16), bucketM, 4.45, 0.19, 1.4, { cast: false }));
  s.add(mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.38, 16), bucketM, 4.82, 0.19, 0.95, { cast: false }));
  s.add(box(0.75, 0.42, 0.48, mat(null, 1, 1, { color: 0x7b8a92, roughness: 0.55 }), 4.65, 0.21, -0.4, { cast: false }));

  // Heavy back-of-house PVC filtration manifold pipes along back & left walls
  const pipeM = new THREE.MeshStandardMaterial({ color: 0x667d8a, roughness: 0.38, metalness: 0.25 });
  const valveM = new THREE.MeshStandardMaterial({ color: 0x9c3228, roughness: 0.45, metalness: 0.4 });
  for (let i = 0; i < 3; i++) {
    const y = 1.45 + i * 0.56;
    const p = mesh(new THREE.CylinderGeometry(0.14, 0.14, W - 0.6, 14), pipeM, 0, y, -D / 2 + 0.25, { cast: false });
    p.rotation.z = PI / 2; s.add(p);
    const p2 = mesh(new THREE.CylinderGeometry(0.12, 0.12, D - 2, 12), pipeM, -W / 2 + 0.25, y, 0, { cast: false });
    p2.rotation.x = PI / 2; s.add(p2);
  }
  for (const x of [-2.4, 0.4, 2.8]) {
    s.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.0, 12), pipeM, x, 1.5, -D / 2 + 0.25, { cast: false }));
    const wheel = mesh(new THREE.TorusGeometry(0.18, 0.028, 8, 18), valveM, x, 1.25, -D / 2 + 0.46, { cast: false });
    s.add(wheel);
  }

  // Overhead steel ceiling trusses + suspended metal-halide aquarium light rigs (visible along top of frame)
  const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.5, 2.6) });
  for (const z of [-4.2, -1.7, 0.8]) {
    s.add(box(W, 0.20, 0.14, darkSteel, 0, H - 0.55, z, { cast: false }));
    for (const x of [-2.0, 0, 2.0]) {
      s.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.6, 6), darkSteel, x, H - 1.35, z, { cast: false }));
      s.add(box(0.85, 0.14, 0.48, darkSteel, x, H - 2.15, z, { cast: false }));
      const diff = mesh(new THREE.PlaneGeometry(0.76, 0.40), lampM, x, H - 2.23, z, { cast: false, receive: false });
      diff.rotation.x = PI / 2; s.add(diff);
    }
  }

  // Underwater caustics + rippling translucent water surface
  const causMat = X.causticMaterial(0x9beaff, 0.85, 3.6);
  const caust = mesh(new THREE.PlaneGeometry(TX * 2, TZ1 - TZ0), causMat, 0, -TD + 0.04, (TZ0 + TZ1) / 2, { cast: false, receive: false });
  caust.rotation.x = -PI / 2; s.add(caust);

  const waterGeo = new THREE.PlaneGeometry(TX * 2, TZ1 - TZ0, 32, 32);
  const water = mesh(waterGeo, new THREE.MeshStandardMaterial({
    color: 0x5ab8cc, transparent: true, opacity: 0.30, roughness: 0.05, metalness: 0.22, envMapIntensity: 1.6,
  }), 0, -0.32, (TZ0 + TZ1) / 2, { cast: false });
  water.rotation.x = -PI / 2; s.add(water);

  // Submerged sharks, manta ray, and circling fish school swimming just below the rippling surface
  const subM = new THREE.MeshBasicMaterial({ color: 0x061924 });
  const sharks = [
    { obj: makeShark(subM), rx: 2.2, rz: 2.4, y: -0.78, sp: 0.22, ph: 0.5, sz: 1.45 },
    { obj: makeShark(subM), rx: 1.6, rz: 1.9, y: -1.15, sp: -0.17, ph: 3.4, sz: 1.15 },
  ];
  sharks.forEach((sh) => { sh.obj.scale.setScalar(sh.sz); s.add(sh.obj); });
  const ray = mesh(makeRayGeo(), subM, 0, -0.95, -1.8, { cast: false });
  ray.scale.setScalar(1.38); s.add(ray);

  const NS = 24;
  const schoolIM = new THREE.InstancedMesh(makeFishGeo(), new THREE.MeshBasicMaterial({ color: 0x0c2c3c }), NS);
  schoolIM.frustumCulled = false; s.add(schoolIM);
  const sFish = Array.from({ length: NS }, () => ({ r: 0.65 + Math.random() * 1.9, a: Math.random() * PI * 2, y: -0.65 - Math.random() * 0.7, sp: 0.32 + Math.random() * 0.25, sz: 0.38 + Math.random() * 0.22 }));

  // Overhead halide fill + cyan glow rising from tank water
  const hl = new THREE.RectAreaLight(0xd8f8ff, 4.4, 6.2, 6.2);
  hl.position.set(0, H - 2.3, -1.7); hl.lookAt(0, -1, -1.7); s.add(hl);
  const upGlow = new THREE.PointLight(0x6ad6ff, 3.6, 13, 1.6);
  upGlow.position.set(0, 0.45, -1.7); s.add(upGlow);
  s.add(new THREE.HemisphereLight(0xa4d2e4, 0x0b1d26, 0.45));

  const wp = waterGeo.attributes.position;
  const dummy = new THREE.Object3D(), m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), p = new THREE.Vector3(), nxt = new THREE.Vector3();
  let frame = 0;
  const camera = cctvCam(64, [4.55, 3.25, 4.35], [-0.35, -0.35, -1.7], { pan: 0.05, panSpeed: 0.05 });

  return {
    scene: s, camera, exposure: 0.96,
    update(dt, t, inp, focused) {
      causMat.uniforms.uTime.value = t;
      if ((frame++ & 1) === 0) {
        for (let i = 0; i < wp.count; i++) {
          const x = wp.getX(i), y = wp.getY(i);
          wp.setZ(i, Math.sin(x * 1.9 + t * 1.1) * 0.028 + Math.sin(y * 2.3 - t * 0.85) * 0.022);
        }
        wp.needsUpdate = true; waterGeo.computeVertexNormals();
      }
      const cz = (TZ0 + TZ1) / 2;
      for (const sh of sharks) {
        const a = t * sh.sp + sh.ph, a2 = (t + 0.2) * sh.sp + sh.ph;
        sh.obj.position.set(Math.cos(a) * sh.rx, sh.y + Math.sin(a * 2) * 0.08, cz + Math.sin(a) * sh.rz);
        sh.obj.lookAt(Math.cos(a2) * sh.rx, sh.y + Math.sin(a2 * 2) * 0.08, cz + Math.sin(a2) * sh.rz);
      }
      const ra = -t * 0.15 + 1.1, ra2 = -(t + 0.2) * 0.15 + 1.1;
      ray.position.set(Math.cos(ra) * 1.9, -0.95 + Math.sin(t * 0.6) * 0.08, cz + Math.sin(ra) * 2.1);
      ray.lookAt(Math.cos(ra2) * 1.9, -0.95 + Math.sin((t + 0.2) * 0.6) * 0.08, cz + Math.sin(ra2) * 2.1);
      for (let i = 0; i < NS; i++) {
        const f = sFish[i];
        const a = f.a + t * f.sp, a2 = a + 0.15;
        p.set(Math.cos(a) * f.r, f.y, cz + Math.sin(a) * f.r * 1.1);
        nxt.set(Math.cos(a2) * f.r, f.y, cz + Math.sin(a2) * f.r * 1.1);
        dummy.position.copy(p); dummy.lookAt(nxt);
        schoolIM.setMatrixAt(i, m4.compose(p, dummy.quaternion, sc.setScalar(f.sz)));
      }
      schoolIM.instanceMatrix.needsUpdate = true;
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 05 해파리관 (dark jellyfish gallery with kreisel & cylinder tanks) ──
export function jellyfishGallery(ctx) {
  const s = newScene(ctx, 0x040b12, 0.045, 0.18);
  const uTime = { value: 0 };
  const W = 7.4, D = 7.4, H = 3.4;

  s.add(room(W, D, H, {
    wall: (w, h) => mat(X.concrete('jfw', '#17212a'), w / 2, h / 2, { roughness: 0.9 }),
    floor: (w, d) => mat(X.concrete('jff', '#1b262f'), w / 2, d / 2, { roughness: 0.35 }),
    ceil: () => mat(null, 1, 1, { color: 0x0c1218, roughness: 0.95 }),
  }));

  // Deep radial swirling water shader for circular Kreisel jellyfish tanks (controlled brightness so jellyfish pop)
  const makeKreiselMat = (seed) => new THREE.ShaderMaterial({
    uniforms: { uTime, uSeed: { value: seed } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform float uTime, uSeed;
      varying vec2 vUv;
      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float r = length(c);
        float a = atan(c.y, c.x);
        float swirl = sin(a * 3.0 - uTime * 0.55 + r * 4.5 + uSeed) * 0.5 + 0.5;
        float shimmer = sin(r * 10.0 - uTime * 0.9 + a * 2.0 + uSeed) * 0.5 + 0.5;
        vec3 col = mix(vec3(0.14, 0.42, 0.60), vec3(0.02, 0.10, 0.18), smoothstep(0.0, 1.0, r));
        col += vec3(0.10, 0.28, 0.38) * swirl * (1.0 - r * 0.6) * 0.32;
        col += vec3(0.16, 0.44, 0.58) * pow(shimmer, 3.0) * 0.15;
        col *= 1.0 - smoothstep(0.76, 1.02, r) * 0.72;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });

  // Reusable pulsing jellyfish factory (translucent glowing bell + bright core + trailing tentacles)
  const bellProf = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * PI / 2;
    bellProf.push(new THREE.Vector2(Math.sin(a) * 0.42, Math.cos(a) * 0.34 - 0.04 * Math.sin(a * 2)));
  }
  const bellG = new THREE.LatheGeometry(bellProf, 24);
  const bellM = new THREE.MeshStandardMaterial({
    color: 0xeaf8ff, emissive: 0xbce8ff, emissiveIntensity: 1.05, transparent: true, opacity: 0.62, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false,
  });
  const coreM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  const tentM = new THREE.LineBasicMaterial({ color: 0xd4f0ff, transparent: true, opacity: 0.62, depthWrite: false });
  const TENT = 7, TSEG = 9;
  const jellies = [];
  const spawnJelly = (scale, opts) => {
    const grp = new THREE.Group();
    const bell = new THREE.Mesh(bellG, bellM); grp.add(bell);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8, 0, PI * 2, 0, PI / 2), coreM);
    core.position.y = 0.02; grp.add(core);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TENT * TSEG * 2 * 3), 3));
    const tl = new THREE.LineSegments(tg, tentM); tl.frustumCulled = false; grp.add(tl);
    grp.scale.setScalar(scale); s.add(grp);
    jellies.push({ grp, bell, core, tg, scale, ph: Math.random() * 6.3, ...opts });
  };

  // Back wall: 3 circular glowing Kreisel tanks in brushed steel bezels (cleanly framed to the right of the cylinder)
  const bezelM = new THREE.MeshStandardMaterial({ color: 0x6c808e, metalness: 0.82, roughness: 0.26 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x101a22, roughness: 0.62 });
  const kreisels = [[-1.95, 1.70, 0.68], [0.15, 1.72, 0.84], [2.25, 1.70, 0.68]];
  kreisels.forEach(([kx, ky, kr], idx) => {
    const disc = mesh(new THREE.CircleGeometry(kr, 36), makeKreiselMat(idx * 2.3 + 1.0), kx, ky, -D / 2 + 0.05, { cast: false, receive: false });
    s.add(disc);
    s.add(mesh(new THREE.TorusGeometry(kr + 0.03, 0.068, 12, 36), bezelM, kx, ky, -D / 2 + 0.07, { cast: false }));
    const l = new THREE.PointLight(0x6acaff, 1.9, 5.5, 2);
    l.position.set(kx, ky, -D / 2 + 0.45); s.add(l);
    // 3 jellyfish gently orbiting inside each circular kreisel window
    for (let j = 0; j < 3; j++) {
      spawnJelly(0.28 + Math.random() * 0.14, {
        mode: 'kreisel', cx: kx, cy: ky, cz: -D / 2 + 0.18,
        or: kr * (0.26 + j * 0.18), oa: (j / 3) * PI * 2 + idx, osp: 0.22 + j * 0.06,
      });
    }
  });

  // Left wall: wide recessed horizontal moon-jelly exhibit window (subtler depth so it doesn't overpower)
  s.add(box(0.08, 1.22, 2.44, bezelM, -W / 2 + 0.04, 1.62, -0.35, { cast: false }));
  const sideWin = mesh(new THREE.PlaneGeometry(2.3, 1.08), makeTankGlassMat(5.4, uTime, { fogColor: 0x040b12, fogDensity: 0.045 }), -W / 2 + 0.09, 1.62, -0.35, { cast: false, receive: false });
  sideWin.rotation.y = PI / 2; s.add(sideWin);
  const sideL = new THREE.PointLight(0x64c4ff, 1.5, 5, 2);
  sideL.position.set(-W / 2 + 0.45, 1.62, -0.35); s.add(sideL);

  // Centerpiece freestanding floor-to-ceiling cylindrical jellyfish tank (offset left-front so all 3 back kreisels stay clear)
  const CX = -1.15, CZ = 0.05, CR = 0.68;
  s.add(mesh(new THREE.CylinderGeometry(CR + 0.07, CR + 0.09, 0.56, 36), darkM, CX, 0.28, CZ, { cast: false }));
  s.add(mesh(new THREE.CylinderGeometry(CR + 0.08, CR + 0.08, 0.52, 36), darkM, CX, H - 0.26, CZ, { cast: false }));
  s.add(mesh(new THREE.TorusGeometry(CR + 0.03, 0.042, 10, 36), bezelM, CX, 0.57, CZ, { cast: false }).rotateX(PI / 2));
  s.add(mesh(new THREE.TorusGeometry(CR + 0.03, 0.045, 10, 36), bezelM, CX, H - 0.50, CZ, { cast: false }).rotateX(PI / 2));
  // Glowing internal water column + crisp outer acrylic shell
  const colWater = mesh(
    new THREE.CylinderGeometry(CR - 0.04, CR - 0.04, H - 1.06, 32, 1, true),
    new THREE.MeshBasicMaterial({ map: X.vGradient('jfcyl2', '#52b4d6', '#0c3650'), transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false }),
    CX, 0.56 + (H - 1.06) / 2, CZ, { cast: false, receive: false }
  );
  s.add(colWater);
  const colGlass = mesh(
    new THREE.CylinderGeometry(CR, CR, H - 1.06, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xbef0ff, transparent: true, opacity: 0.16, roughness: 0.06, metalness: 0.15, depthWrite: false }),
    CX, 0.56 + (H - 1.06) / 2, CZ, { cast: false, receive: false }
  );
  s.add(colGlass);
  // Top & bottom LED ring diffusers inside the cylinder
  const ringM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.9, 2.2) });
  s.add(mesh(new THREE.RingGeometry(0.1, CR - 0.04, 32), ringM, CX, H - 0.52, CZ, { cast: false, receive: false }).rotateX(PI / 2));
  s.add(mesh(new THREE.RingGeometry(0.1, CR - 0.04, 32), ringM, CX, 0.58, CZ, { cast: false, receive: false }).rotateX(-PI / 2));
  const cylLight = new THREE.PointLight(0x7ad8ff, 3.6, 8.5, 1.7);
  cylLight.position.set(CX, 1.85, CZ); s.add(cylLight);

  // 6 pulsing jellyfish rising & swirling inside the freestanding cylinder
  for (let j = 0; j < 6; j++) {
    spawnJelly(0.28 + Math.random() * 0.15, {
      mode: 'cyl', cx: CX, cz: CZ,
      or: 0.12 + Math.random() * 0.30, oa: (j / 6) * PI * 2, osp: 0.25 + Math.random() * 0.12,
      y: 0.9 + (j / 6) * 1.75, rise: 0.07 + Math.random() * 0.05,
    });
  }

  // Rising micro-bubbles inside the cylinder tank
  const NB = 42, bubP = new Float32Array(NB * 3);
  for (let i = 0; i < NB; i++) {
    const a = Math.random() * PI * 2, r = Math.random() * (CR - 0.12);
    bubP.set([CX + Math.cos(a) * r, 0.65 + Math.random() * 2.1, CZ + Math.sin(a) * r], i * 3);
  }
  const bubG = new THREE.BufferGeometry(); bubG.setAttribute('position', new THREE.BufferAttribute(bubP, 3));
  s.add(new THREE.Points(bubG, new THREE.PointsMaterial({ color: 0xc8f4ff, size: 0.025, transparent: true, opacity: 0.65, depthWrite: false })));

  // Soft glow pool on the dark gallery floor under the cylinder + viewing bench
  const glowPool = mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: X.glow(), color: 0x5cc4f0, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }), CX, 0.008, CZ, { cast: false, receive: false });
  glowPool.rotation.x = -PI / 2; s.add(glowPool);
  // Minimalist dark gallery bench in foreground
  const benchM = new THREE.MeshStandardMaterial({ color: 0x26323c, roughness: 0.52 });
  s.add(rbox(1.75, 0.10, 0.54, 0.03, benchM, 1.45, 0.42, 0.95, { cast: false }));
  s.add(box(0.08, 0.38, 0.44, darkM, 0.75, 0.19, 0.95, { cast: false }));
  s.add(box(0.08, 0.38, 0.44, darkM, 2.15, 0.19, 0.95, { cast: false }));
  // Glowing exhibit info plaques beside kreisel tanks
  const plaqueM = new THREE.MeshBasicMaterial({ color: 0x4ba8cc });
  for (const x of [-0.95, 1.25]) s.add(mesh(new THREE.PlaneGeometry(0.24, 0.34), plaqueM, x, 1.25, -D / 2 + 0.03, { cast: false, receive: false }));

  s.add(new THREE.HemisphereLight(0x5da4c4, 0x050a10, 0.28));
  const camera = cctvCam(66, [3.05, 2.75, 3.15], [-0.25, 1.45, -1.4], { pan: 0.05, panSpeed: 0.05 });

  const stepVisitors = addRoomVisitors(s, ctx, 'jellyfishGallery', [
    { pts: [[-1.1, -0.4], [-0.4, -1.8], [0.9, -1.2]], exit: [-4.6, 1.8], yaw: 2.5 },
    { pts: [[1.25, 0.2], [0.55, -2.0], [-0.6, -0.9]], exit: [4.6, 2.2], yaw: -2.2 }
  ]);
  return {
    scene: s, camera, exposure: 1.02,
    update(dt, t, inp, focused) {
      uTime.value = t;
      for (const jf of jellies) {
        const beat = Math.max(0, Math.sin(t * 1.65 + jf.ph));
        if (jf.mode === 'cyl') {
          jf.y += dt * (jf.rise + beat * 0.09);
          if (jf.y > H - 0.72) jf.y = 0.82;
          const a = jf.oa + t * jf.osp;
          jf.grp.position.set(jf.cx + Math.cos(a) * jf.or, jf.y, jf.cz + Math.sin(a) * jf.or);
        } else {
          const a = jf.oa + t * jf.osp;
          jf.grp.position.set(jf.cx + Math.cos(a) * jf.or, jf.cy + Math.sin(a) * jf.or, jf.cz);
        }
        jf.grp.rotation.z = Math.sin(t * 0.4 + jf.ph) * 0.18;
        jf.bell.scale.set(1 - beat * 0.18, 1 + beat * 0.12, 1 - beat * 0.18);
        jf.core.scale.set(1 - beat * 0.18, 0.85, 1 - beat * 0.18);
        const pa = jf.tg.attributes.position.array; let n = 0;
        for (let i = 0; i < TENT; i++) {
          const a = (i / TENT) * PI * 2, r0 = 0.34 * (1 - beat * 0.18);
          let px = Math.cos(a) * r0, py = 0, pz = Math.sin(a) * r0;
          for (let k = 0; k < TSEG; k++) {
            const u = (k + 1) / TSEG, sw = Math.sin(t * 1.3 - u * 4.5 + i + jf.ph) * 0.11 * u;
            const nx = Math.cos(a) * r0 * (1 - u * 0.5) + sw, ny = -u * 1.25, nz = Math.sin(a) * r0 * (1 - u * 0.5) + Math.cos(t * 0.9 - u * 4 + i) * 0.07 * u;
            pa[n++] = px; pa[n++] = py; pa[n++] = pz; pa[n++] = nx; pa[n++] = ny; pa[n++] = nz;
            px = nx; py = ny; pz = nz;
          }
        }
        jf.tg.attributes.position.needsUpdate = true;
      }
      const bp = bubG.attributes.position;
      for (let i = 0; i < NB; i++) {
        let y = bp.getY(i) + dt * 0.24;
        if (y > H - 0.58) y = 0.65;
        bp.setY(i, y);
      }
      bp.needsUpdate = true;
      stepVisitors(dt, t);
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
  const stepVisitors = addRoomVisitors(s, ctx, 'garage', [
    { pts: [[-1.2, 3.8], [0.8, 1.4], [-2.2, 0.6]], exit: [-11.5, 2.5], yaw: 1.8 }
  ]);
  const stand = addStander(s, ctx, 'garage', [{ stage: 1, x: -1.3, z: 2.4, yaw: 0.35, scale: 1.2 }]);
  return {
    scene: s, camera, exposure: 1.2,
    update(dt, t, inp, focused) {
      stand(t);
      const f = flicker(t, 8.4);
      bad.l.intensity = 5 * f;
      bad.tube.material.color.setRGB(2.4 * f, 2.5 * f, 2.4 * f);
      stepVisitors(dt, t);
      camera.userData.step(dt, t, focused);
    },
  };
}

// ── 09 전시 복도 (aquarium gallery corridor with panoramic reef tanks) ──
export function exhibitCorridor(ctx) {
  const s = newScene(ctx, 0x06131c, 0.064, 0.18);
  const uTime = { value: 0 };
  const W = 4.6, D = 22, H = 3.3;

  const wallM = (w, h) => mat(X.concrete('exw', '#23323b'), w / 2.2, h / 2.2, { roughness: 0.85 });
  const floorM = mat(X.concrete('exf', '#25353f'), 3, 12, { roughness: 0.36 });
  const ceilM = mat(X.concrete('exc', '#121b21'), 3, 10, { roughness: 0.92 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x111a20, roughness: 0.65, metalness: 0.25 });
  const chromeM = new THREE.MeshStandardMaterial({ color: 0x92aab8, metalness: 0.85, roughness: 0.28 });

  // Floor, ceiling, right wall, near back wall
  s.add(mesh(new THREE.PlaneGeometry(W, D), floorM, 0, 0, 0, { cast: false }).rotateX(-PI / 2));
  s.add(mesh(new THREE.PlaneGeometry(W, D), ceilM, 0, H, 0, { cast: false }).rotateX(PI / 2));
  s.add(mesh(new THREE.PlaneGeometry(D, H), wallM(D, H), W / 2, H / 2, 0, { cast: false }).rotateY(-PI / 2));
  s.add(mesh(new THREE.PlaneGeometry(W, H), wallM(W, H), 0, H / 2, D / 2, { cast: false }).rotateY(PI));
  // Left wall backing (piers & sill frame the recessed panoramic tank windows)
  s.add(mesh(new THREE.PlaneGeometry(D, H), wallM(D, H), -W / 2, H / 2, 0, { cast: false }).rotateY(PI / 2));

  // Far end wall with dark open turn-off gallery on the right + hanging exit sign
  s.add(box(2.5, H, 0.24, wallM(2.5, H), -1.05, H / 2, -D / 2, { cast: false }));
  s.add(box(2.1, 0.9, 0.24, wallM(2.1, 0.9), 1.25, H - 0.45, -D / 2, { cast: false }));
  s.add(mesh(new THREE.PlaneGeometry(2.4, 2.5), new THREE.MeshBasicMaterial({ color: 0x164a62 }), 1.25, 1.25, -D / 2 - 1.2, { cast: false }));
  const farSpill = new THREE.PointLight(0x52bce8, 3.2, 7.5, 2);
  farSpill.position.set(1.2, 1.4, -D / 2 + 0.6); s.add(farSpill);
  const exitSign = mesh(new THREE.BoxGeometry(0.46, 0.18, 0.05), [0, 0, 0, 0, new THREE.MeshBasicMaterial({ map: X.label('exexit', '비상구'), color: new THREE.Color(2.0, 2.0, 2.0) }), 0].map(m => m || new THREE.MeshBasicMaterial({ color: 0x0c3b1e })), 1.1, 2.68, -D / 2 + 0.3, { cast: false });
  s.add(exitSign);

  // Left wall: 4 massive recessed panoramic reef/kelp tank bays + structural piers + viewing rail
  const bayZs = [-7.5, -2.5, 2.5, 7.5];
  const caustics = [];
  bayZs.forEach((bz, idx) => {
    // Glowing animated underwater exhibit window
    const win = mesh(
      new THREE.PlaneGeometry(3.8, 2.3),
      makeTankGlassMat(idx * 3.1 + 1.4, uTime, { fogColor: 0x06131c, fogDensity: 0.064 }),
      -W / 2 + 0.05, 1.72, bz, { cast: false, receive: false }
    );
    win.rotation.y = PI / 2; s.add(win);
    // Dark recessed steel window trim (top, bottom sill, left/right mullions)
    s.add(box(0.24, 0.10, 3.92, darkM, -W / 2 + 0.12, 0.54, bz, { cast: false }));
    s.add(box(0.24, 0.10, 3.92, darkM, -W / 2 + 0.12, 2.90, bz, { cast: false }));
    // Concrete structural pier between bays
    s.add(box(0.32, H, 1.12, wallM(1.1, H), -W / 2 + 0.16, H / 2, bz + 2.5, { cast: false }));
    // Tank glow illuminating the corridor across from each bay
    const tl = new THREE.RectAreaLight(0x72d8ff, 4.2, 3.6, 2.1);
    tl.position.set(-W / 2 + 0.12, 1.72, bz); tl.lookAt(W / 2, 1.3, bz); s.add(tl);
    // Caustic shimmer spilling out onto the concrete floor in front of each tank
    const cm = X.causticMaterial(0x76d6ff, 0.34, 2.8);
    const cp = mesh(new THREE.PlaneGeometry(2.6, 3.6), cm, -0.95, 0.008, bz, { cast: false, receive: false });
    cp.rotation.x = -PI / 2; s.add(cp);
    caustics.push(cm);
  });
  s.add(box(0.32, H, 1.12, wallM(1.1, H), -W / 2 + 0.16, H / 2, -10.0, { cast: false }));

  // Continuous stainless viewing handrail along the left tank wall
  const rail = mesh(new THREE.CylinderGeometry(0.022, 0.022, D - 1.5, 10), chromeM, -W / 2 + 0.55, 0.88, 0, { cast: false });
  rail.rotation.x = PI / 2; s.add(rail);
  for (let z = -9.5; z <= 9.5; z += 2.5) {
    s.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.88, 8), chromeM, -W / 2 + 0.55, 0.44, z, { cast: false }));
  }

  // Right wall: pilasters, illuminated exhibit info plaques, minimalist viewing benches
  const benchM = new THREE.MeshStandardMaterial({ color: 0x384a55, roughness: 0.48 });
  const plaqueTex = X.canvasTex('explaque', 128, 80, (g, w, h) => {
    g.fillStyle = '#071c28'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2fa2c6'; g.fillRect(10, 12, 36, 36);
    g.fillStyle = '#6ec8e6'; g.fillRect(54, 15, 62, 6); g.fillRect(54, 28, 48, 5); g.fillRect(54, 39, 54, 5);
    g.fillStyle = '#265c74'; g.fillRect(10, 58, 104, 6);
  });
  const plaqueM = new THREE.MeshBasicMaterial({ map: plaqueTex });
  for (const z of [-5, 0, 5]) {
    s.add(box(0.22, H, 0.36, wallM(0.4, H), W / 2 - 0.11, H / 2, z + 2.5, { cast: false }));
    const pl = mesh(new THREE.PlaneGeometry(0.56, 0.34), plaqueM, W / 2 - 0.03, 1.48, z, { cast: false, receive: false });
    pl.rotation.y = -PI / 2; s.add(pl);
    // Viewing bench facing the left tank windows
    s.add(rbox(0.52, 0.09, 2.0, 0.03, benchM, W / 2 - 0.58, 0.43, z, { cast: false }));
    s.add(box(0.44, 0.39, 0.08, darkM, W / 2 - 0.58, 0.195, z - 0.72, { cast: false }));
    s.add(box(0.44, 0.39, 0.08, darkM, W / 2 - 0.58, 0.195, z + 0.72, { cast: false }));
  }

  // Dark ceiling transverse ribs + subtle pin-spot downlights (one far downlight flickers)
  const spots = [];
  for (let z = -9; z <= 9; z += 3) {
    s.add(box(W, 0.16, 0.18, darkM, 0, H - 0.08, z, { cast: false }));
    const lamp = mesh(new THREE.CircleGeometry(0.08, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 2.2, 2.3) }), 0.75, H - 0.02, z + 1.5, { cast: false, receive: false });
    lamp.rotation.x = PI / 2; s.add(lamp);
    const l = new THREE.PointLight(0xbce8ff, 1.2, 5, 2);
    l.position.set(0.75, H - 0.15, z + 1.5); s.add(l);
    spots.push({ lamp, l });
  }
  s.add(new THREE.HemisphereLight(0x64aac8, 0x061018, 0.28));

  const bad = spots[1];
  const camera = cctvCam(62, [1.85, 2.85, 9.6], [-0.55, 1.25, -3.5], { pan: 0.04, panSpeed: 0.05 });
  const stepVisitors = addRoomVisitors(s, ctx, 'exhibitCorridor', [
    { pts: [[-0.55, 2.2], [-0.65, -2.8], [0.45, -0.4]], exit: [0.0, 12.2], yaw: 3.1 },
    { pts: [[0.6, -4.5], [-0.45, -1.2], [0.5, -6.2]], exit: [0.0, -13.0], yaw: 0.1 }
  ]);
  const stand = addStander(s, ctx, 'exhibitCorridor', [
    { stage: 2, x: 0.25, z: -6.8, yaw: 0.1, scale: 1.1 },
    { stage: 3, x: 0.3, z: -1.0, yaw: 0.2, scale: 1.1 },
    { stage: 4, x: -0.2, z: 3.6, yaw: 0.3, scale: 1.1 },
  ]);
  return {
    scene: s, camera, exposure: 1.08,
    update(dt, t, inp, focused) {
      stand(t);
      uTime.value = t;
      for (const cm of caustics) cm.uniforms.uTime.value = t;
      const f = flicker(t, 2.7);
      bad.l.intensity = 1.2 * f;
      bad.lamp.material.color.setRGB(1.9 * f, 2.2 * f, 2.3 * f);
      stepVisitors(dt, t);
      camera.userData.step(dt, t, focused);
    },
  };
}
