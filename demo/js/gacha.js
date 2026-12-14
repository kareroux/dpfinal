// Live feed 2: 뽑기. Set in the aquarium's dark gift hall after closing.
// Turning the real machine raises or lowers `level` (0..1), lighting the warm bulbs in order
// (machine ring → overhead brass exhibit ring → gift hall ceiling strings).
// At 100%, confetti rains gently from the ceiling, the machine shakes, and a capsule rolls into
// the clear acrylic funnel and shoots up the pneumatic pipe toward the main tank wall.
import * as THREE from 'three';
import * as X from './tex.js?v=3';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { box, mesh, newScene, cctvCam } from './rooms.js?v=4';

const PI = Math.PI;
const WARM = [0xffdca0, 0xffc878, 0xffe8bd];
const PALETTE = [0xff4d6d, 0xffd166, 0x2ec4b6, 0x4cc9f0, 0xff8fab, 0xffaa5a, 0x9b5de5];

// real photo-scanned surfaces (Poly Haven, CC0), matching CAM 03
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

// Crystal-clear blown acrylic shader: nearly invisible straight-on, crisp glassy Fresnel edges + specular streaks.
function makeAcrylicMat(tint = 0xc8ecff, edgeBoost = 1.0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTint: { value: new THREE.Color(tint) },
      uWarm: { value: new THREE.Color(0xffd296) },
      uWarmAmt: { value: 0.0 },
      uEdge: { value: edgeBoost },
      uCapPos: { value: new THREE.Vector3(0, -99, 0) },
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
      uniform vec3 uTint, uWarm, uCapPos, uCapCol;
      uniform float uWarmAmt, uEdge, uCapGlow;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vPosW);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 2.35);

        vec3 L1 = normalize(vec3(0.25, 0.85, 0.45));
        vec3 L2 = normalize(vec3(-0.75, 0.35, 0.55));
        float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 72.0);
        float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 42.0);

        float dCap = distance(vPosW, uCapPos);
        float capHit = exp(-dCap * dCap * 9.5) * uCapGlow;

        vec3 glassCol = mix(uTint * 0.65, vec3(0.84, 0.96, 1.0), fres);
        glassCol += uTint * spec1 * 1.15 + mix(uTint, uWarm, uWarmAmt * 0.65) * spec2 * 0.55;
        glassCol += uCapCol * capHit * (0.45 + fres * 1.35);

        float alpha = clamp((0.045 + fres * 0.54 * uEdge) + (spec1 * 0.65 + spec2 * 0.25) + capHit * 0.28, 0.0, 0.88);
        gl_FragColor = vec4(glassCol, alpha);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// Animated underwater panoramic tank window shader matching CAM 03's deep teal-blue atmosphere.
function makeTankWindowMat(seed, uTime) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uSeed: { value: seed },
      uFogColor: { value: new THREE.Color(0x0a2634) },
      uFogDensity: { value: 0.055 },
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
      uniform float uTime, uSeed, uFogDensity;
      uniform vec3 uFogColor;
      varying vec2 vUv;
      varying float vFogDepth;

      float fishSil(vec2 uv, vec2 pos, float len, float dir, float ph) {
        vec2 d = uv - pos;
        d.x *= dir;
        d.y += sin(d.x * 26.0 / len - uTime * 3.5 + ph) * 0.004 * smoothstep(0.0, -len, d.x);
        vec2 b = vec2(d.x / (len * 0.55), d.y / (len * 0.20));
        float body = smoothstep(1.0, 0.45, length(b));
        vec2 t = d - vec2(-len * 0.52, 0.0);
        float tailW = max(0.001, -t.x * 0.58);
        float tail = step(t.x, 0.0) * step(-len * 0.34, t.x) * smoothstep(tailW, tailW * 0.35, abs(t.y));
        return clamp(max(body, tail * 0.85), 0.0, 1.0);
      }

      void main() {
        float t = uTime, sd = uSeed;
        vec3 deepCol = vec3(0.032, 0.155, 0.245);
        vec3 midCol  = vec3(0.082, 0.380, 0.530);
        vec3 topCol  = vec3(0.360, 0.760, 0.830);
        vec3 col = mix(deepCol, midCol, smoothstep(0.0, 0.58, vUv.y));
        col = mix(col, topCol, smoothstep(0.55, 1.0, vUv.y));

        // Slanted drifting sunlight shafts
        float slant = vUv.x * 6.0 + (1.0 - vUv.y) * 0.85;
        float s1 = pow(0.5 + 0.5 * sin(slant * 2.1 + t * 0.20 + sd * 3.1), 4.0);
        float s2 = pow(0.5 + 0.5 * sin(slant * 3.5 - t * 0.14 + sd * 5.7), 5.0);
        float s3 = pow(0.5 + 0.5 * sin(slant * 1.3 + t * 0.10 + sd * 1.9), 3.0);
        float rays = (s1 * 0.45 + s2 * 0.35 + s3 * 0.25) * smoothstep(0.12, 0.96, vUv.y);
        col += vec3(0.28, 0.56, 0.62) * rays * 0.48;

        // Shimmering surface caustics
        float c1 = sin(vUv.x * 24.0 + t * 0.75 + sin(vUv.y * 12.0 - t * 0.55 + sd));
        float c2 = cos(vUv.x * 16.0 - t * 0.60 + sin(vUv.x * 9.0 + vUv.y * 14.0 + sd * 2.0));
        float caus = pow(max(0.0, 0.5 + 0.5 * c1 * c2), 5.0) * smoothstep(0.55, 0.98, vUv.y);
        col += vec3(0.35, 0.72, 0.78) * caus * 0.28;

        // Distant reef silhouette low down
        float reefH = 0.11 + 0.055 * sin(vUv.x * 7.2 + sd * 4.0) + 0.03 * sin(vUv.x * 16.0 + sd * 2.3) + 0.015 * cos(vUv.x * 31.0 + sd);
        float reef = 1.0 - smoothstep(reefH - 0.015, reefH + 0.025, vUv.y);
        col = mix(col, vec3(0.025, 0.108, 0.168), reef * 0.82);

        // Calm distant fish silhouettes at two depth layers
        float silFar = 0.0;
        for (int i = 0; i < 5; i++) {
          float fi = float(i);
          float dir = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
          float spd = 0.016 + 0.007 * fract(sin(fi * 17.3 + sd) * 91.7);
          float px = fract(0.12 + fi * 0.22 + sd * 0.31 + t * spd * dir);
          float py = 0.26 + 0.48 * fract(sin(fi * 31.1 + sd * 4.7) * 43.2) + sin(t * 0.42 + fi * 2.1) * 0.025;
          silFar = max(silFar, fishSil(vUv, vec2(px, py), 0.055 + 0.022 * fract(fi * 0.7), dir, fi * 2.0 + sd));
        }
        float silNear = 0.0;
        for (int i = 0; i < 3; i++) {
          float fi = float(i) + 10.0;
          float dir = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
          float px = fract(0.25 + float(i) * 0.35 + sd * 0.61 + t * (0.022 + float(i) * 0.006) * dir);
          float py = 0.32 + float(i) * 0.18 + sin(t * 0.36 + fi) * 0.028;
          silNear = max(silNear, fishSil(vUv, vec2(px, py), 0.09, dir, fi + sd));
        }
        col = mix(col, vec3(0.04, 0.21, 0.31), silFar * 0.38);
        col = mix(col, vec3(0.03, 0.15, 0.23), silNear * 0.52);

        // Faint rising micro-bubbles
        for (int i = 0; i < 6; i++) {
          float fi = float(i);
          float bx = fract(0.1 + fi * 0.18 + sd * 0.47) + sin(t * 1.1 + fi * 3.0) * 0.008;
          float by = fract(t * (0.042 + fi * 0.008) + fi * 0.37 + sd);
          float bd = length((vUv - vec2(bx, by)) * vec2(1.5, 1.0));
          col += vec3(0.45, 0.85, 0.92) * smoothstep(0.007, 0.001, bd) * 0.26;
        }

        float edgeX = smoothstep(0.0, 0.05, vUv.x) * smoothstep(0.0, 0.05, 1.0 - vUv.x);
        float edgeY = smoothstep(0.0, 0.08, vUv.y) * smoothstep(0.0, 0.08, 1.0 - vUv.y);
        col *= 0.70 + 0.30 * edgeX * edgeY;
        float sheen = smoothstep(0.16, 0.0, abs((vUv.x * 0.65 - vUv.y) + 0.14)) * 0.05;
        col += vec3(0.55, 0.85, 0.95) * sheen;

        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

export function createGacha(ctx) {
  const s = newScene(ctx, 0x0a2634, 0.055, 0.18);
  const uTime = { value: 0 };

  // ── aquarium gift hall: wide open after-hours museum gallery shop, zero text ──
  const RW = 4.4, HH = 4.1, ZBACK = -5.6, ZFRONT = 5.2;
  const floorM = photo('concrete_floor_worn_001', 5, 6, { color: 0x5c7c8a, roughness: 0.46, normalScale: new THREE.Vector2(0.45, 0.45), transparent: true, opacity: 0.72 });
  const fl = mesh(new THREE.PlaneGeometry(RW * 2, ZFRONT - ZBACK), floorM, 0, 0.004, (ZFRONT + ZBACK) / 2, { cast: false });
  fl.rotation.x = -PI / 2; s.add(fl);
  // polished concrete floor reflector matching CAM 03
  const refl = new Reflector(new THREE.PlaneGeometry(RW * 2, ZFRONT - ZBACK), { textureWidth: 256, textureHeight: 256, color: 0x8aa4b0, clipBias: 0.003 });
  refl.rotation.x = -PI / 2; refl.position.set(0, 0, (ZFRONT + ZBACK) / 2); s.add(refl);

  const wallM = photo('plastered_wall_04', 5, 1.8, { color: 0x355868 });
  const darkM = photo('plastered_wall_04', 4, 4, { color: 0x172c36 });
  const steelDarkM = new THREE.MeshStandardMaterial({ color: 0x0e1b23, roughness: 0.5, metalness: 0.48 });
  const trimM = new THREE.MeshStandardMaterial({ color: 0x6f8994, roughness: 0.4, metalness: 0.35 });
  const walnutM = new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.62, metalness: 0.06 });
  const darkWalnutM = new THREE.MeshStandardMaterial({ color: 0x261912, roughness: 0.68, metalness: 0.05 });
  const shelfLightM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.05, 0.82, 0.56) });

  // Gallery walls & acoustic ceiling with subtle architectural dark beams
  for (const sx of [-1, 1]) {
    const w = mesh(new THREE.PlaneGeometry(ZFRONT - ZBACK, HH), wallM, sx * RW, HH / 2, (ZFRONT + ZBACK) / 2, { cast: false });
    w.rotation.y = -sx * PI / 2; s.add(w);
    s.add(box(0.04, 0.12, ZFRONT - ZBACK, trimM, sx * (RW - 0.02), 0.06, (ZFRONT + ZBACK) / 2, { cast: false }));
  }
  s.add(mesh(new THREE.PlaneGeometry(RW * 2, HH), wallM, 0, HH / 2, ZBACK, { cast: false }));
  s.add(box(RW * 2, 0.12, 0.04, trimM, 0, 0.06, ZBACK + 0.02, { cast: false }));
  const ceil = mesh(new THREE.PlaneGeometry(RW * 2, ZFRONT - ZBACK), darkM, 0, HH, (ZFRONT + ZBACK) / 2, { cast: false });
  ceil.rotation.x = PI / 2; s.add(ceil);
  for (const z of [-4.4, -2.4, -0.4, 1.6]) {
    s.add(box(RW * 2, 0.14, 0.12, steelDarkM, 0, HH - 0.07, z, { cast: false }));
  }

  // Panoramic main-tank viewing window along the back-left & left gallery walls (ties directly to CAM 03!)
  const backWinM = makeTankWindowMat(1.7, uTime);
  const sideWinM = makeTankWindowMat(4.3, uTime);
  // Wide back-wall aquarium feature window (x: -4.1 .. +0.7)
  s.add(mesh(new THREE.PlaneGeometry(4.6, 2.7), backWinM, -1.75, 1.85, ZBACK + 0.02, { cast: false, receive: false }));
  s.add(box(4.78, 0.12, 0.14, steelDarkM, -1.75, 0.45, ZBACK + 0.06, { cast: false }));
  s.add(box(4.78, 0.12, 0.14, steelDarkM, -1.75, 3.25, ZBACK + 0.06, { cast: false }));
  s.add(box(0.12, 2.92, 0.14, steelDarkM, -4.08, 1.85, ZBACK + 0.06, { cast: false }));
  s.add(box(0.12, 2.92, 0.14, steelDarkM, 0.58, 1.85, ZBACK + 0.06, { cast: false }));
  s.add(box(4.64, 0.025, 0.03, trimM, -1.75, 0.52, ZBACK + 0.13, { cast: false }));

  // Secondary left-wall aquarium viewing window
  const lWin = mesh(new THREE.PlaneGeometry(4.8, 2.55), sideWinM, -RW + 0.02, 1.82, -1.6, { cast: false, receive: false });
  lWin.rotation.y = PI / 2; s.add(lWin);
  s.add(box(0.14, 0.12, 4.96, steelDarkM, -RW + 0.06, 0.49, -1.6, { cast: false }));
  s.add(box(0.14, 0.12, 4.96, steelDarkM, -RW + 0.06, 3.15, -1.6, { cast: false }));
  s.add(box(0.14, 2.78, 0.12, steelDarkM, -RW + 0.06, 1.82, -4.04, { cast: false }));
  s.add(box(0.14, 2.78, 0.12, steelDarkM, -RW + 0.06, 1.82, 0.84, { cast: false }));

  // Cool blue aquarium glow spilling from both panoramic tank windows into the gift hall
  const backWinLight = new THREE.RectAreaLight(0x76d8ff, 0.95, 4.6, 2.7);
  backWinLight.position.set(-1.75, 1.85, ZBACK + 0.15); backWinLight.lookAt(-1.2, 1.5, 0); s.add(backWinLight);
  const leftWinLight = new THREE.RectAreaLight(0x76d8ff, 0.72, 4.8, 2.55);
  leftWinLight.position.set(-RW + 0.15, 1.82, -1.6); leftWinLight.lookAt(0, 1.5, -1.6); s.add(leftWinLight);

  // Subtle animated water caustics dancing on the concrete floor near the aquarium glass
  const floorCaus = X.causticMaterial(0x7fdcff, 0.20, 3.4);
  for (const [x, z, w, d] of [[-2.0, -3.7, 3.8, 2.6], [-3.2, -1.2, 1.9, 3.6]]) {
    const o = mesh(new THREE.PlaneGeometry(w, d), floorCaus, x, 0.008, z, { cast: false, receive: false });
    o.rotation.x = -PI / 2; s.add(o);
  }

  // ── Gift Hall Architecture: curated museum-shop shelving alcoves, display tables & counter (NO text) ──
  const souvenirPal = [0x3b7a94, 0xd8b98a, 0xc96c5a, 0x86b8c4, 0xe8e2d4, 0x4c6078, 0xdca560];
  const souvenirMats = souvenirPal.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.08 }));
  const glassCaseM = new THREE.MeshPhysicalMaterial({ color: 0xdcf4ff, roughness: 0.08, transparent: true, opacity: 0.26, depthWrite: false, clearcoat: 1 });

  // Procedural museum ocean art prints for framed posters & exhibition books (no text)
  const makeArtTex = (variant) => {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 160;
    const c = cv.getContext('2d');
    c.fillStyle = '#e8e3d8'; c.fillRect(0, 0, 128, 160);
    const grd = c.createLinearGradient(0, 14, 0, 146);
    if (variant === 0) { grd.addColorStop(0, '#0f3045'); grd.addColorStop(1, '#2f7c94'); }
    else if (variant === 1) { grd.addColorStop(0, '#162436'); grd.addColorStop(1, '#4c6d82'); }
    else { grd.addColorStop(0, '#1d3a44'); grd.addColorStop(1, '#8eaeb4'); }
    c.fillStyle = grd; c.fillRect(14, 14, 100, 132);
    c.globalAlpha = 0.85;
    if (variant === 0) {
      // Minimalist jellyfish silhouette
      c.fillStyle = '#f2d9b8'; c.beginPath(); c.arc(64, 62, 22, PI, 0); c.fill();
      c.strokeStyle = '#f2d9b8'; c.lineWidth = 2;
      for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(64 + i * 7, 62); c.quadraticCurveTo(64 + i * 9, 96, 64 + i * 5, 128); c.stroke(); }
    } else if (variant === 1) {
      // Coral / sea botanicals
      c.strokeStyle = '#d98a6c'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(64, 132); c.lineTo(64, 52); c.moveTo(64, 96); c.lineTo(40, 68); c.moveTo(64, 82); c.lineTo(88, 56); c.stroke();
    } else {
      // Layered ocean horizon & moon
      c.fillStyle = '#efe5cf'; c.beginPath(); c.arc(82, 46, 14, 0, PI * 2); c.fill();
      c.fillStyle = '#102836'; c.beginPath(); c.moveTo(14, 102); c.quadraticCurveTo(64, 84, 114, 106); c.lineTo(114, 146); c.lineTo(14, 146); c.fill();
    }
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tx, roughness: 0.42, metalness: 0.04 });
  };
  const artMats = [makeArtTex(0), makeArtTex(1), makeArtTex(2)];
  const ceramicMats = [0xe4dfd4, 0x264859, 0xbd735c, 0x5c7d88, 0xcab693].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.34, metalness: 0.06 }));
  const bookMats = [0x1c3144, 0x8f4f3e, 0xd8cdb8, 0x355763, 0x2a2d34].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.72, metalness: 0.04 }));
  const bagMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c3, roughness: 0.84, metalness: 0.02 });
  const trackBulbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.22, 0.18, 0.14) });
  const shopLights = [];

  // Built-in walnut retail shelving bays with curated museum gift-shop merchandise
  const makeShelfBay = (cx, cz, ry = 0, w = 2.4) => {
    const grp = new THREE.Group();
    grp.position.set(cx, 0, cz); grp.rotation.y = ry;
    grp.add(box(w, 3.05, 0.44, darkWalnutM, 0, 1.525, 0, { cast: false }));
    grp.add(box(w - 0.14, 2.78, 0.36, new THREE.MeshStandardMaterial({ color: 0x132028, roughness: 0.82 }), 0, 1.55, 0.05, { cast: false }));

    const shelfYs = [0.64, 1.22, 1.80, 2.38];
    shelfYs.forEach((sy, si) => {
      grp.add(box(w - 0.12, 0.036, 0.38, walnutM, 0, sy, 0.05, { cast: false }));
      grp.add(box(w - 0.22, 0.012, 0.018, shelfLightM, 0, sy + 0.52, 0.18, { cast: false }));

      const slots = 4;
      for (let k = 0; k < slots; k++) {
        const ix = -w * 0.36 + (k / (slots - 1)) * w * 0.72;
        const kind = (si * 2 + k) % 4;
        if (si === 0 && k % 2 === 0) {
          // Minimalist museum shopping bags on bottom shelf
          grp.add(box(0.20, 0.26, 0.11, bagMat, ix - 0.05, sy + 0.15, 0.07, { cast: false }));
          grp.add(box(0.16, 0.22, 0.09, ceramicMats[1], ix + 0.14, sy + 0.13, 0.08, { cast: false }));
        } else if (kind === 0) {
          // Leaning framed ocean art print
          const fr = new THREE.Group();
          fr.position.set(ix, sy + 0.21, 0.02); fr.rotation.x = -0.14;
          fr.add(box(0.28, 0.36, 0.022, walnutM, 0, 0, 0, { cast: false }));
          fr.add(mesh(new THREE.PlaneGeometry(0.24, 0.31), artMats[(si + k) % 3], 0, 0, 0.013, { cast: false }));
          grp.add(fr);
        } else if (kind === 1) {
          // Stacked exhibition art books + small ceramic accent on top
          for (let b = 0; b < 3; b++) {
            const bw = 0.26 - b * 0.025, bd = 0.20 - b * 0.015;
            grp.add(box(bw, 0.034, bd, bookMats[(si + k + b) % bookMats.length], ix, sy + 0.035 + b * 0.035, 0.06, { cast: false }));
          }
          grp.add(mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.11, 14), ceramicMats[(si + k) % ceramicMats.length], ix + 0.02, sy + 0.18, 0.06, { cast: false }));
        } else if (kind === 2) {
          // Glass display cloche on walnut base with golden/coral specimen
          grp.add(mesh(new THREE.CylinderGeometry(0.082, 0.09, 0.026, 18), darkWalnutM, ix, sy + 0.03, 0.07, { cast: false }));
          grp.add(mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.16, 18, 1, true), glassCaseM, ix, sy + 0.12, 0.07, { cast: false, receive: false }));
          grp.add(mesh(new THREE.SphereGeometry(0.072, 16, 10, 0, PI * 2, 0, PI / 2), glassCaseM, ix, sy + 0.20, 0.07, { cast: false, receive: false }));
          grp.add(mesh(new THREE.OctahedronGeometry(0.042, 0), ceramicMats[(si + k + 2) % ceramicMats.length], ix, sy + 0.10, 0.07, { cast: false }));
        } else {
          // Curated pair of minimalist matte ceramic vessels / bottles
          grp.add(mesh(new THREE.CylinderGeometry(0.036, 0.064, 0.24, 16), ceramicMats[(si + k) % ceramicMats.length], ix - 0.06, sy + 0.14, 0.06, { cast: false }));
          grp.add(mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.15, 16), ceramicMats[(si + k + 1) % ceramicMats.length], ix + 0.07, sy + 0.095, 0.09, { cast: false }));
        }
      }
    });
    const sl = new THREE.PointLight(0xffcf92, 0.14, 4.4, 1.8);
    sl.position.set(0, 1.95, 0.65); grp.add(sl);
    shopLights.push(sl);
    s.add(grp);
  };
  makeShelfBay(2.55, ZBACK + 0.22, 0, 2.85);
  makeShelfBay(RW - 0.22, -2.55, -PI / 2, 2.85);
  makeShelfBay(RW - 0.22, 0.55, -PI / 2, 2.55);

  // Sleek museum ceiling track-lighting rail with warm spots for high ON/OFF contrast
  {
    const rail = new THREE.Group();
    rail.add(box(5.6, 0.035, 0.045, steelDarkM, 0.5, HH - 0.18, -1.65, { cast: false }));
    rail.add(box(0.045, 0.035, 4.2, steelDarkM, 1.85, HH - 0.18, -1.85, { cast: false }));
    const spots = [[-0.6, -1.65], [1.25, -1.65], [2.45, -2.4], [1.85, -0.4]];
    for (const [sx, sz] of spots) {
      rail.add(mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.16, 14), steelDarkM, sx, HH - 0.29, sz, { cast: false }));
      rail.add(mesh(new THREE.CircleGeometry(0.044, 14), trackBulbM, sx, HH - 0.372, sz, { cast: false, receive: false })).rotation.x = PI / 2;
      const pl = new THREE.PointLight(0xffd29a, 0.06, 7.2, 1.6);
      pl.position.set(sx, HH - 0.45, sz);
      rail.add(pl);
      shopLights.push(pl);
    }
    s.add(rail);
  }

  // Sleek dark-walnut & glass gift-shop display table / checkout counter in the back-right mid-ground
  {
    const ctr = new THREE.Group();
    ctr.position.set(2.35, 0, -2.15);
    ctr.add(box(1.55, 0.86, 0.72, darkWalnutM, 0, 0.43, 0, { cast: false }));
    ctr.add(box(1.62, 0.045, 0.78, walnutM, 0, 0.88, 0, { cast: false }));
    // Recessed glass vitrine top with a few curated collectibles inside
    ctr.add(box(1.15, 0.24, 0.52, glassCaseM, 0, 1.02, 0, { cast: false, receive: false }));
    for (let i = 0; i < 4; i++) {
      ctr.add(mesh(new THREE.SphereGeometry(0.058, 12, 10), souvenirMats[i % souvenirMats.length], -0.36 + i * 0.24, 0.96, 0, { cast: false }));
    }
    // Subtle warm toe-kick underglow beneath the shop counter
    ctr.add(box(1.48, 0.018, 0.02, shelfLightM, 0, 0.03, 0.37, { cast: false }));
    s.add(ctr);
  }

  // Low circular island display ottoman/pedestal on the far left by the tank window (adds gallery depth)
  {
    const isl = new THREE.Group();
    isl.position.set(-2.95, 0, -2.6);
    isl.add(mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.52, 32), darkWalnutM, 0, 0.26, 0, { cast: false }));
    isl.add(mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.035, 32), trimM, 0, 0.535, 0, { cast: false }));
    for (let i = 0; i < 3; i++) {
      const a = i * (PI * 2 / 3) + 0.4;
      isl.add(box(0.20, 0.16, 0.18, souvenirMats[(i + 1) % souvenirMats.length], Math.cos(a) * 0.24, 0.63, Math.sin(a) * 0.24, { cast: false }));
    }
    s.add(isl);
  }

  // ── display platform: concrete museum plinth with dark toe-kick & clear acrylic spiral funnel ──
  const PLINTH = 0.26;
  const FC = new THREE.Vector3(-0.62, PLINTH, 0.72), FR = 0.30, FD = 0.185;
  const stainless = new THREE.MeshStandardMaterial({ color: 0xcbd5dc, metalness: 0.92, roughness: 0.22 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x162028, metalness: 0.65, roughness: 0.42 });
  const wellMat = new THREE.MeshStandardMaterial({ color: 0x050b10, roughness: 0.9, metalness: 0.08, side: THREE.DoubleSide });
  {
    s.add(box(1.56, 0.045, 1.62, darkMetal, -0.215, 0.0225, 0.25, { cast: false }));
    const sh = new THREE.Shape([new THREE.Vector2(-1.05, 0.62), new THREE.Vector2(0.62, 0.62), new THREE.Vector2(0.62, -1.12), new THREE.Vector2(-1.05, -1.12)]);
    const hole = new THREE.Path(); hole.absarc(FC.x, -FC.z, FR + 0.008, 0, PI * 2, true); sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: PLINTH - 0.04, bevelEnabled: false, curveSegments: 48 });
    g.rotateX(-PI / 2);
    { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.6, uv.getY(i) * 0.6); }
    s.add(mesh(g, photo('concrete_floor_worn_001', 1, 1, { color: 0x6f8c98, roughness: 0.58 }), 0, 0.04, 0, { cast: false }));
    s.add(box(1.69, 0.018, 0.02, stainless, -0.215, PLINTH, 1.13, { cast: false }));
    s.add(box(1.69, 0.018, 0.02, stainless, -0.215, PLINTH, -0.63, { cast: false }));
    s.add(box(0.02, 0.018, 1.76, stainless, -1.06, PLINTH, 0.25, { cast: false }));
    s.add(box(0.02, 0.018, 1.76, stainless, 0.63, PLINTH, 0.25, { cast: false }));
  }

  // Dark recessed well inside the plinth under the funnel
  const wellGroup = new THREE.Group();
  wellGroup.position.set(FC.x, 0, FC.z);
  const wellWall = mesh(new THREE.CylinderGeometry(FR + 0.012, FR + 0.012, PLINTH - 0.01, 48, 1, true), wellMat, 0, PLINTH / 2, 0, { cast: false });
  const wellBot = mesh(new THREE.CircleGeometry(FR + 0.015, 40), wellMat, 0, PLINTH - FD - 0.015, 0, { cast: false });
  wellBot.rotation.x = -PI / 2;
  const throatCollar = mesh(new THREE.TorusGeometry(0.084, 0.012, 12, 40), stainless, 0, PLINTH - FD, 0, { cast: false });
  throatCollar.rotation.x = PI / 2;
  const throatHole = mesh(new THREE.CircleGeometry(0.076, 32), new THREE.MeshBasicMaterial({ color: 0x020406 }), 0, PLINTH - FD - 0.004, 0, { cast: false });
  throatHole.rotation.x = -PI / 2;
  const wellGlowM = new THREE.MeshBasicMaterial({ color: 0x5bc6e8, transparent: true, opacity: 0.36 });
  const wellGlow = mesh(new THREE.TorusGeometry(FR - 0.005, 0.004, 8, 56), wellGlowM, 0, PLINTH - 0.018, 0, { cast: false, receive: false });
  wellGlow.rotation.x = PI / 2;
  wellGroup.add(wellWall, wellBot, throatCollar, throatHole, wellGlow);
  s.add(wellGroup);

  // Curved hyperbolic-vortex clear acrylic funnel
  const funnelY = (r) => {
    const t = THREE.MathUtils.clamp((r - 0.078) / (FR - 0.078), 0, 1);
    return -FD * (1 - Math.pow(t, 0.58));
  };
  const acrylicFunnel = makeAcrylicMat(0xbce8ff, 1.15);
  {
    const prof = [new THREE.Vector2(0.078, -FD - 0.01)];
    for (let i = 0; i <= 24; i++) {
      const r = 0.078 + (FR - 0.078) * (i / 24);
      prof.push(new THREE.Vector2(r, funnelY(r)));
    }
    const bowl = mesh(new THREE.LatheGeometry(prof, 64), acrylicFunnel, FC.x, FC.y, FC.z, { cast: false, receive: false });
    bowl.renderOrder = 2;
    s.add(bowl);
    const etchM = new THREE.MeshBasicMaterial({ color: 0xc2eeff, transparent: true, opacity: 0.28, depthWrite: false });
    for (const r of [0.225, 0.145]) {
      const ring = mesh(new THREE.TorusGeometry(r, 0.0022, 6, 56), etchM, FC.x, FC.y + funnelY(r) + 0.002, FC.z, { cast: false, receive: false });
      ring.rotation.x = PI / 2; s.add(ring);
    }
    const rim = mesh(new THREE.TorusGeometry(FR + 0.012, 0.014, 12, 64), stainless, FC.x, FC.y + 0.004, FC.z);
    rim.rotation.x = PI / 2; s.add(rim);
  }

  // ── clear pneumatic delivery pipe: climbs behind-left of the machine and heads straight over the big main-tank wall ──
  const PX = -1.32, PZ = -0.68, CEX = -1.72;
  const pipe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(FC.x, 0.015, FC.z - 0.14),
    new THREE.Vector3(FC.x - 0.12, 0.02, 0.05),
    new THREE.Vector3(-1.04, 0.05, -0.34),
    new THREE.Vector3(PX + 0.14, 0.09, PZ + 0.08),
    new THREE.Vector3(PX, 0.24, PZ),
    new THREE.Vector3(PX, 1.65, PZ),
    new THREE.Vector3(PX, 3.12, PZ),
    new THREE.Vector3(PX - 0.18, 3.46, PZ - 0.28),
    new THREE.Vector3(CEX, 3.55, PZ - 0.95),
    new THREE.Vector3(CEX, 3.55, -3.5),
    new THREE.Vector3(CEX, 3.55, ZBACK + 0.08),
  ], false, 'centripetal');
  const acrylicPipe = makeAcrylicMat(0xc8ecff, 1.3);
  const pipeMesh = mesh(new THREE.TubeGeometry(pipe, 420, 0.088, 20), acrylicPipe, 0, 0, 0, { cast: false, receive: false });
  pipeMesh.renderOrder = 2;
  s.add(pipeMesh);

  // Machined stainless pipe couplings, vertical floor-to-ceiling mast, ceiling hangers, and wall flange into tank wall
  const addPipeRing = (x, y, z, rx = 0, ry = 0, rz = 0) => {
    const grp = new THREE.Group();
    grp.position.set(x, y, z); grp.rotation.set(rx, ry, rz);
    const collar = mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.042, 24, 1, false), stainless, 0, 0, 0, { cast: false });
    const gasket = mesh(new THREE.CylinderGeometry(0.094, 0.094, 0.056, 24, 1, false), darkMetal, 0, 0, 0, { cast: false });
    grp.add(gasket, collar);
    s.add(grp);
  };
  const postX = PX - 0.145, postZ = PZ - 0.04;
  s.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, HH, 12), stainless, postX, HH / 2, postZ, { cast: false }));
  s.add(mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.024, 20), darkMetal, postX, 0.012, postZ, { cast: false }));
  s.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 18), darkMetal, postX, HH - 0.01, postZ, { cast: false }));
  for (const y of [0.62, 1.58, 2.54, 3.04]) {
    addPipeRing(PX, y, PZ);
    s.add(box(0.14, 0.02, 0.024, stainless, (PX + postX) / 2, y, (PZ + postZ) / 2, { cast: false }));
  }
  for (const z of [-2.2, -3.9]) {
    addPipeRing(CEX, 3.55, z, PI / 2, 0, 0);
    s.add(box(0.02, HH - 3.64, 0.02, stainless, CEX, (HH + 3.64) / 2, z, { cast: false }));
  }
  // Stainless bulkhead flange where the delivery pipe enters the upper main-tank wall
  addPipeRing(CEX, 3.55, ZBACK + 0.06, PI / 2, 0, 0);

  // ── premium museum-grade gachapon machine ──
  const machine = new THREE.Group();
  machine.position.y = PLINTH;
  s.add(machine);

  const red = new THREE.MeshPhysicalMaterial({ color: 0x961022, metalness: 0.18, roughness: 0.24, clearcoat: 1.0, clearcoatRoughness: 0.06 });
  const darkRed = new THREE.MeshPhysicalMaterial({ color: 0x640a16, metalness: 0.22, roughness: 0.30, clearcoat: 0.8 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4aa54, metalness: 0.92, roughness: 0.24 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe0e6ec, metalness: 0.96, roughness: 0.14 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.85, metalness: 0.05 });

  const bodyProf = [
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.435, 0.0), new THREE.Vector2(0.435, 0.032),
    new THREE.Vector2(0.415, 0.058), new THREE.Vector2(0.405, 0.075), new THREE.Vector2(0.392, 0.24),
    new THREE.Vector2(0.370, 0.56), new THREE.Vector2(0.362, 0.65), new THREE.Vector2(0.382, 0.685),
    new THREE.Vector2(0.376, 0.745), new THREE.Vector2(0.335, 0.805), new THREE.Vector2(0.285, 0.825), new THREE.Vector2(0.0, 0.825),
  ];
  machine.add(mesh(new THREE.LatheGeometry(bodyProf, 64), red, 0, 0, 0));
  machine.add(mesh(new THREE.CylinderGeometry(0.442, 0.448, 0.018, 56), rubber, 0, 0.009, 0));
  for (const [y, r, tr] of [[0.062, 0.414, 0.015], [0.682, 0.384, 0.014], [0.752, 0.374, 0.013], [0.818, 0.326, 0.018]]) {
    const ring = mesh(new THREE.TorusGeometry(r, tr, 12, 64), brass, 0, y, 0);
    ring.rotation.x = PI / 2; machine.add(ring);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI * 2;
    machine.add(mesh(new THREE.SphereGeometry(0.008, 8, 6), brass, Math.cos(a) * 0.372, 0.718, Math.sin(a) * 0.372, { cast: false }));
  }

  // Front coin-mech escutcheon, coin slot, and sculpted winged chrome crank
  const esc = new THREE.Group();
  esc.position.set(0, 0.47, 0.368);
  esc.add(box(0.25, 0.25, 0.026, brass, 0, 0, 0));
  esc.add(box(0.222, 0.222, 0.032, chrome, 0, 0, 0.004));
  const crankWell = mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.014, 32), darkMetal, 0, -0.01, 0.02);
  crankWell.rotation.x = PI / 2; esc.add(crankWell);
  esc.add(mesh(new THREE.TorusGeometry(0.075, 0.008, 10, 32), brass, 0, -0.01, 0.024));
  esc.add(box(0.056, 0.022, 0.014, brass, 0, 0.082, 0.022, { cast: false }));
  esc.add(box(0.007, 0.032, 0.016, rubber, 0, 0.082, 0.024, { cast: false }));
  for (const cx of [-0.095, 0.095]) for (const cy of [-0.095, 0.095]) {
    esc.add(mesh(new THREE.SphereGeometry(0.006, 8, 6), brass, cx, cy, 0.022, { cast: false }));
  }
  machine.add(esc);

  const knob = new THREE.Group();
  knob.position.set(0, 0.46, 0.402);
  const hub = mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.028, 28), chrome, 0, 0, 0.006);
  hub.rotation.x = PI / 2; knob.add(hub);
  const hubCap = mesh(new THREE.SphereGeometry(0.032, 20, 12, 0, PI * 2, 0, PI / 2), brass, 0, 0, 0.018);
  hubCap.rotation.x = PI / 2; knob.add(hubCap);
  knob.add(box(0.175, 0.026, 0.034, chrome, 0, 0, 0.018));
  for (const sx of [-1, 1]) {
    const tip = mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.034, 14), chrome, sx * 0.088, 0, 0.018);
    tip.rotation.x = PI / 2; knob.add(tip);
  }
  machine.add(knob);

  // Dispenser chute & lipped brass tray
  machine.add(box(0.22, 0.175, 0.035, chrome, 0, 0.175, 0.378));
  machine.add(box(0.175, 0.135, 0.06, rubber, 0, 0.172, 0.372, { cast: false }));
  const flapPivot = new THREE.Group();
  flapPivot.position.set(0, 0.236, 0.402);
  flapPivot.add(box(0.164, 0.122, 0.01, chrome, 0, -0.061, 0, { cast: false }));
  flapPivot.add(box(0.12, 0.012, 0.016, brass, 0, -0.105, 0.006, { cast: false }));
  machine.add(flapPivot);
  machine.add(box(0.25, 0.026, 0.15, brass, 0, 0.088, 0.445));
  for (const sx of [-1, 1]) machine.add(box(0.018, 0.042, 0.15, brass, sx * 0.118, 0.104, 0.445, { cast: false }));

  // Glass globe + internal chrome rod + stepped cast-crimson & brass crown cap
  const GY = 0.82 + 0.405, GR = 0.42;
  const globeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4fbff, transparent: true, opacity: 0.18, depthWrite: false, clearcoat: 1, roughness: 0.04, ior: 1.48,
    metalness: 0, clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.3, transparent: true,
  });
  machine.add(mesh(new THREE.SphereGeometry(GR, 64, 40), globeMat, 0, GY, 0, { cast: false, receive: false }));
  machine.add(mesh(new THREE.CylinderGeometry(0.016, 0.016, GR * 1.9, 14), chrome, 0, GY, 0, { cast: false }));
  const crownProf = [
    new THREE.Vector2(0.19, 0.0), new THREE.Vector2(0.185, 0.026), new THREE.Vector2(0.145, 0.058),
    new THREE.Vector2(0.095, 0.074), new THREE.Vector2(0.0, 0.074),
  ];
  machine.add(mesh(new THREE.LatheGeometry(crownProf, 48), darkRed, 0, GY + GR - 0.042, 0));
  const crownRim = mesh(new THREE.TorusGeometry(0.188, 0.011, 10, 48), brass, 0, GY + GR - 0.036, 0);
  crownRim.rotation.x = PI / 2; machine.add(crownRim);
  machine.add(mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.024, 24), brass, 0, GY + GR + 0.04, 0));
  machine.add(mesh(new THREE.SphereGeometry(0.046, 24, 16), brass, 0, GY + GR + 0.076, 0));

  // Two-tone capsules inside the globe
  const CAPS = 48, CR = 0.058;
  const capInstMat = new THREE.MeshPhysicalMaterial({ roughness: 0.16, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.06 });
  capInstMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vCapY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCapY = position.y;');
    sh.fragmentShader = 'varying float vCapY;\n' + sh.fragmentShader.replace('#include <color_fragment>',
      `#include <color_fragment>
      vec3 ivory = vec3(0.93, 0.91, 0.86);
      float topMask = smoothstep(-0.002, 0.004, vCapY);
      diffuseColor.rgb = mix(ivory, diffuseColor.rgb, topMask);
      float seam = 1.0 - smoothstep(0.001, 0.005, abs(vCapY));
      diffuseColor.rgb *= (1.0 - seam * 0.28);`);
  };
  capInstMat.customProgramCacheKey = () => 'twotone_cap';
  const capsMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(CR, 20, 14), capInstMat, CAPS);
  capsMesh.castShadow = true;
  const caps = [];
  const col = new THREE.Color();
  for (let tries = 0; caps.length < CAPS && tries < 6000; tries++) {
    const p = new THREE.Vector3((Math.random() - 0.5) * 2, -Math.random(), (Math.random() - 0.5) * 2).multiplyScalar(GR - CR - 0.015);
    if (p.length() > GR - CR - 0.015 || p.y > 0.06) continue;
    if (Math.hypot(p.x, p.z) < 0.072) continue;
    if (caps.some(c => c.base.distanceTo(p) < CR * 1.92)) continue;
    caps.push({
      base: p,
      rot: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28)),
      ph: Math.random() * 6.28,
    });
  }
  caps.forEach((c, i) => capsMesh.setColorAt(i, col.set(PALETTE[i % PALETTE.length])));
  capsMesh.position.y = GY;
  machine.add(capsMesh);

  // ── bulbs ── progressive hardware turn order: 1) machine ring → 2) overhead brass halo chandelier (no sign/text!) → 3) gift hall ceiling strings
  const bulbPos = [], bulbBase = [], bulbSockPos = [];
  const addBulb = (v, c = 0xffd698, sockOffset = null) => {
    bulbPos.push(v);
    bulbBase.push(new THREE.Color(c));
    bulbSockPos.push(sockOffset ? v.clone().add(sockOffset) : v.clone().add(new THREE.Vector3(0, 0.022, 0)));
  };

  // 1. Machine collar ring (24 bulbs)
  for (let i = 0; i < 24; i++) {
    const a = PI / 2 - (i / 24) * PI * 2;
    const bx = Math.cos(a) * 0.398, bz = Math.sin(a) * 0.398;
    addBulb(new THREE.Vector3(bx, PLINTH + 0.682, bz), i % 2 ? 0xffdfa2 : 0xffb878, new THREE.Vector3(-Math.cos(a) * 0.016, 0, -Math.sin(a) * 0.016));
  }

  // 2. Architectural brushed-brass overhead halo ring suspended above the exhibit (replaces 뽑기 sign, zero text)
  const HALO_Y = 2.66, HALO_R = 0.88, HALO_X = -0.14, HALO_Z = 0.08;
  const haloRing = mesh(new THREE.TorusGeometry(HALO_R, 0.022, 14, 64), brass, HALO_X, HALO_Y, HALO_Z, { cast: false });
  haloRing.rotation.x = PI / 2; s.add(haloRing);
  const haloInner = mesh(new THREE.TorusGeometry(HALO_R - 0.04, 0.008, 10, 64), darkMetal, HALO_X, HALO_Y + 0.014, HALO_Z, { cast: false });
  haloInner.rotation.x = PI / 2; s.add(haloInner);
  for (let i = 0; i < 3; i++) {
    const a = i * (PI * 2 / 3) + 0.5;
    const rx = HALO_X + Math.cos(a) * HALO_R, rz = HALO_Z + Math.sin(a) * HALO_R;
    s.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, HH - HALO_Y, 8), stainless, rx, (HH + HALO_Y) / 2, rz, { cast: false }));
    s.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 14), darkMetal, rx, HH - 0.007, rz, { cast: false }));
  }
  for (let i = 0; i < 24; i++) {
    const a = PI / 2 - (i / 24) * PI * 2;
    addBulb(new THREE.Vector3(HALO_X + Math.cos(a) * HALO_R, HALO_Y - 0.036, HALO_Z + Math.sin(a) * HALO_R), 0xffe4b0, new THREE.Vector3(0, 0.022, 0));
  }

  // 3. Warm gallery string lights draped across the open aquarium gift hall ceiling
  const strings = [
    [new THREE.Vector3(-RW + 0.15, 3.72, 0.8), new THREE.Vector3(RW - 0.15, 3.72, 0.8), 0.52, 16],
    [new THREE.Vector3(-RW + 0.15, 3.72, -1.6), new THREE.Vector3(RW - 0.15, 3.72, -1.6), 0.56, 16],
    [new THREE.Vector3(-RW + 0.15, 3.72, -3.9), new THREE.Vector3(RW - 0.15, 3.72, -3.9), 0.52, 16],
  ];
  const wireM = new THREE.LineBasicMaterial({ color: 0x161a1e });
  strings.forEach(([a, b, sag, n], si) => {
    const pts = catenary(a, b, sag, n);
    s.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
    pts.slice(1, -1).forEach((p, i) => addBulb(p.clone().add(new THREE.Vector3(0, -0.048, 0)), WARM[(i + si) % WARM.length], new THREE.Vector3(0, 0.022, 0)));
  });

  const NB = bulbPos.length;
  const sockets = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.011, 0.013, 0.024, 10), brass, NB);
  bulbSockPos.forEach((p, i) => sockets.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
  s.add(sockets);

  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.020, 12, 8), new THREE.MeshBasicMaterial(), NB);
  bulbPos.forEach((p, i) => bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
  s.add(bulbs);

  const haloGeo = new THREE.BufferGeometry().setFromPoints(bulbPos);
  const haloCol = new Float32Array(NB * 3);
  haloGeo.setAttribute('color', new THREE.BufferAttribute(haloCol, 3));
  const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial({
    size: 0.18, map: X.glow(), vertexColors: true, transparent: true, opacity: 0.65,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  s.add(halos);

  // ── balanced night-museum lighting: cool aquarium gallery baseline + warm tungsten turn progression ──
  s.add(new THREE.HemisphereLight(0x5ea6c4, 0x050e14, 0.08));
  const inner = new THREE.PointLight(0xffbe72, 0.12, 2.3, 2); inner.position.set(0, GY + 0.04, 0.05); machine.add(inner);
  const key = new THREE.SpotLight(0xffd8a2, 0.25, 8.5, 0.65, 0.78, 1.4);
  key.position.set(0.65, 3.85, 1.95); key.target.position.set(-0.08, 0.85, 0.05);
  s.add(key, key.target);
  const fills = [[-2.0, 2.7, 0.2, 0xffa060], [2.2, 2.7, -0.3, 0xffd088], [0.1, 1.55, 1.35, 0xffe0a8]].map(([x, y, z, c]) => {
    const l = new THREE.PointLight(c, 0, 6.5, 2); l.position.set(x, y, z); s.add(l); return l;
  });
  // Overhead museum spotlight highlighting the gacha pedestal
  const down = new THREE.SpotLight(0xd2efff, 1.55, 0, 0.36, 0.72, 0);
  down.position.set(-0.08, HH - 0.05, 0.35); down.target.position.set(-0.1, 0.55, 0.15);
  down.castShadow = true; down.shadow.mapSize.set(1024, 1024); down.shadow.bias = -0.0005;
  s.add(down, down.target);

  // ── prize capsule, colored glow aura, pipe trail, and ceiling confetti rain ──
  const prize = new THREE.Group();
  const pc = PALETTE[Math.floor(Math.random() * PALETTE.length)];
  const topHalfMat = new THREE.MeshPhysicalMaterial({ color: pc, emissive: pc, emissiveIntensity: 0.42, roughness: 0.14, clearcoat: 1.0, clearcoatRoughness: 0.05, side: THREE.DoubleSide });
  const botHalfMat = new THREE.MeshPhysicalMaterial({ color: 0xf4f0e8, emissive: pc, emissiveIntensity: 0.16, roughness: 0.20, clearcoat: 0.9, side: THREE.DoubleSide });
  const topHalf = mesh(new THREE.SphereGeometry(0.074, 32, 16, 0, PI * 2, 0, PI / 2), topHalfMat, 0, 0, 0);
  const botHalf = mesh(new THREE.SphereGeometry(0.074, 32, 16, 0, PI * 2, PI / 2, PI / 2), botHalfMat, 0, 0, 0);
  const seamBand = mesh(new THREE.TorusGeometry(0.0745, 0.0045, 8, 32), chrome, 0, 0, 0, { cast: false });
  seamBand.rotation.x = PI / 2;
  const spin = new THREE.Group(); spin.add(topHalf, botHalf, seamBand); prize.add(spin);
  prize.visible = false; s.add(prize);

  const orb = new THREE.Group();
  const orbHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: X.glow(), color: pc, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  orbHalo.scale.setScalar(0.38); orb.add(orbHalo);
  const orbLight = new THREE.PointLight(pc, 0, 3.2, 2); orb.add(orbLight);
  orb.visible = false; s.add(orb);

  const TRAIL = 14, trailP = new Float32Array(TRAIL * 3).fill(-99);
  const trailG = new THREE.BufferGeometry(); trailG.setAttribute('position', new THREE.BufferAttribute(trailP, 3));
  const trailM = new THREE.PointsMaterial({ color: pc, size: 0.065, map: X.glow(), transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const trail = new THREE.Points(trailG, trailM);
  trail.frustumCulled = false; trail.visible = false; s.add(trail);

  // Metallic foil confetti raining smoothly down from the ceiling across the gift hall
  const CONF = 200;
  const CONF_PAL = [0xe8c470, 0xf6ebd2, 0xd86c7a, 0x56b8c4, 0xf0aa64, 0xd4a448];
  const conf = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.036, 0.018),
    new THREE.MeshStandardMaterial({ roughness: 0.26, metalness: 0.72, side: THREE.DoubleSide }),
    CONF
  );
  const cf = Array.from({ length: CONF }, () => ({
    p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(),
    w: new THREE.Vector3(2 + Math.random() * 5, 2 + Math.random() * 5, 2 + Math.random() * 5),
    sway: 0.25 + Math.random() * 0.4,
    ph: Math.random() * 6.28,
    fall: 0.65 + Math.random() * 0.55,
  }));
  cf.forEach((_, i) => conf.setColorAt(i, new THREE.Color(CONF_PAL[i % CONF_PAL.length])));
  conf.visible = false; s.add(conf);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), v3 = new THREE.Vector3(), cc = new THREE.Color();
  const tmpQ = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0);
  let prevLevel = 0, motion = 0, jt = -1, fired = false, swirl = 0, fade = 0, rearmed = false;

  const EXIT = new THREE.Vector3(0, PLINTH + 0.16, 0.42), CY = PLINTH + 0.074;
  const rollA = new THREE.Vector3(0, CY, EXIT.z + 0.19), rollMid = new THREE.Vector3(-0.14, CY, 0.88), entry = new THREE.Vector3(), pp = new THREE.Vector3();
  const a0 = Math.atan2(0.88 - FC.z, -0.14 - FC.x) - 0.32;
  entry.set(FC.x + Math.cos(a0) * (FR - 0.02), CY, FC.z + Math.sin(a0) * (FR - 0.02));
  let sent = false, raining = false;

  function startCeilingRain() {
    conf.visible = true;
    raining = true;
    // Spread ribbons right below the ceiling across the exhibit area so they flutter down naturally over ~5 seconds
    cf.forEach((c) => {
      c.p.set((Math.random() - 0.5) * 4.4 - 0.1, HH - 0.05 + Math.random() * 2.2, (Math.random() - 0.5) * 3.4 - 0.2);
      c.v.set((Math.random() - 0.5) * 0.25, -(c.fall), (Math.random() - 0.5) * 0.25);
      c.r.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
    });
  }

  function startJackpot() {
    jt = 0; fired = true; fade = 1; rearmed = false; sent = false; raining = false;
    const c = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    topHalfMat.color.set(c); topHalfMat.emissive.set(c);
    botHalfMat.emissive.set(c);
    orbHalo.material.color.set(c); orbLight.color.set(c); trailM.color.set(c);
    acrylicPipe.uniforms.uCapCol.value.set(c);
    acrylicFunnel.uniforms.uCapCol.value.set(c);
    topHalf.position.set(0, 0, 0); topHalf.rotation.set(0, 0, 0);
    spin.rotation.set(0, 0, 0);
    prize.visible = false; orb.visible = false; conf.visible = false; trail.visible = false;
  }

  // Open gift-hall framing: machine & funnel foreground, overhead brass ring, clear riser pipe to back tank, gift-shop shelves on right
  const camera = cctvCam(46, [-0.82, 1.48, 2.30], [-0.02, 1.14, -0.38], { zoom: 42, zoomLook: [-0.04, 1.18, -0.20] });

  return {
    scene: s, camera, exposure: 1.0, bloom: 0.52, clean: 1, vignette: 1.10,
    get busy() { return jt >= 0 && jt < 7; },
    update(dt, t, inp, focused) {
      dt = Math.min(dt, 0.05);
      uTime.value = t;
      floorCaus.uniforms.uTime.value = t;
      const L = inp.level;
      motion += (Math.min(1, Math.abs(L - prevLevel) / Math.max(dt, 1e-3) * 4) - motion) * (1 - Math.exp(-dt * 6));
      prevLevel = L;

      if (!fired && L >= 0.995) startJackpot();
      if (fired && L < 0.6 && !(jt >= 0 && jt < 7)) { fired = false; }
      const party = jt >= 0 && jt < 7;

      // Bulbs: strict lighting order (machine ring → overhead brass ring → gift hall strings)
      for (let i = 0; i < NB; i++) {
        const th = i / NB;
        let on = THREE.MathUtils.smoothstep(L, th, th + 0.025 + 0.6 / NB);
        if (party) {
          on = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 7.5 - i * 0.65));
        } else if (L >= 0.995) {
          on = 0.82 + 0.18 * Math.sin(t * 5.0 + i * 0.5);
        }
        cc.copy(bulbBase[i]);
        const k = 0.07 + on * 1.24;
        bulbs.setColorAt(i, cc.setRGB(cc.r * k, cc.g * k, cc.b * k));
        cc.copy(bulbBase[i]);
        const hk = on * 0.72;
        haloCol[i * 3] = cc.r * hk; haloCol[i * 3 + 1] = cc.g * hk; haloCol[i * 3 + 2] = cc.b * hk;
      }
      bulbs.instanceColor.needsUpdate = true;
      haloGeo.attributes.color.needsUpdate = true;

      const glowAll = party ? 1 : L;
      inner.intensity = 0.04 + glowAll * 3.1;
      key.intensity = 0.05 + glowAll * 16.5;
      fills.forEach((f, i) => { f.intensity = glowAll * (4.4 + 0.6 * Math.sin(t * 2.4 + i)); });
      down.intensity = 0.18 + glowAll * 2.35;
      shopLights.forEach((l, i) => { l.intensity = 0.06 + glowAll * (3.6 + 0.35 * Math.sin(t * 2.0 + i)); });
      shelfLightM.color.setRGB(0.16 + glowAll * 1.25, 0.13 + glowAll * 0.94, 0.10 + glowAll * 0.60);
      trackBulbM.color.setRGB(0.15 + glowAll * 1.9, 0.12 + glowAll * 1.5, 0.10 + glowAll * 1.0);
      acrylicPipe.uniforms.uWarmAmt.value = glowAll;
      acrylicFunnel.uniforms.uWarmAmt.value = glowAll;

      knob.rotation.z = -L * PI * 6;

      // Machine shudder + capsule tumble inside the glass globe
      const shake = party && jt < 1.35 ? 1 : 0;
      machine.position.x = Math.sin(t * 52) * 0.0055 * shake;
      machine.rotation.z = Math.sin(t * 39) * 0.0055 * shake;
      swirl += ((party && jt < 1.35 ? 1 : 0) - swirl) * (1 - Math.exp(-dt * 4));
      for (let i = 0; i < caps.length; i++) {
        const c = caps[i];
        v3.copy(c.base);
        tmpQ.copy(c.rot);
        if (swirl > 0.01) {
          const a = t * 4.2 * swirl + c.ph;
          v3.applyAxisAngle(yAxis, a * 0.28 * swirl);
          v3.y += Math.abs(Math.sin(a * 1.3)) * 0.10 * swirl;
          tmpQ.premultiply(q.setFromAxisAngle(yAxis, a * 0.4 * swirl));
        }
        const j = 0.002 + motion * 0.014;
        v3.x += Math.sin(t * 13 + c.ph) * j; v3.y += Math.abs(Math.sin(t * 11 + c.ph * 2)) * j; v3.z += Math.cos(t * 12 + c.ph) * j;
        capsMesh.setMatrixAt(i, m4.compose(v3, tmpQ, one));
      }
      capsMesh.instanceMatrix.needsUpdate = true;

      acrylicPipe.uniforms.uCapGlow.value = 0;
      acrylicFunnel.uniforms.uCapGlow.value = 0;

      // Jackpot capsule journey (exact 0 → 7 s timing preserved)
      if (jt >= 0) {
        jt += dt;
        if (!raining && jt > 0.25) startCeilingRain();
        flapPivot.rotation.x = jt > 1.3 && jt < 2.0 ? -0.95 * Math.sin((jt - 1.3) / 0.7 * PI) : 0;
        if (jt > 1.35) {
          const u = jt - 1.35;
          let hidden = false, inPipe = false, inFunnel = false, pipeU = 0;

          if (u < 0.3) {
            const k = u / 0.3;
            prize.position.set(0, EXIT.y - 0.086 * k * k, EXIT.z + 0.19 * k);
          } else if (u < 0.95) {
            const k = (u - 0.3) / 0.65, e = k * k * (3 - 2 * k), a = 1 - e;
            prize.position.set(
              a * a * rollA.x + 2 * a * e * rollMid.x + e * e * entry.x,
              CY + Math.abs(Math.sin(e * PI * 2)) * 0.018 * (1 - e),
              a * a * rollA.z + 2 * a * e * rollMid.z + e * e * entry.z
            );
            spin.rotation.x = e * 7;
          } else if (u < 3.0) {
            inFunnel = true;
            const k = (u - 0.95) / 2.05;
            const rr = (FR - 0.025) - ((FR - 0.025) - 0.075) * Math.pow(k, 1.15);
            const a = a0 - PI * 2 * 3.1 * Math.pow(k, 1.35);
            const yb = PLINTH + funnelY(rr);
            prize.position.set(FC.x + Math.cos(a) * rr, yb + 0.056, FC.z + Math.sin(a) * rr);
            spin.rotation.x += dt * (7 + 28 * k); spin.rotation.z = -0.45 * k;
          } else if (u < 4.9) {
            inPipe = true;
            const k = (u - 3.0) / 1.9;
            pipeU = k < 0.76 ? 0.34 * Math.pow(k / 0.76, 1.12) : 0.34 + 0.66 * Math.pow((k - 0.76) / 0.24, 1.45);
            pipe.getPointAt(Math.min(1, pipeU), pp);
            prize.position.copy(pp);
            spin.rotation.x += dt * 22;
            hidden = pp.y < PLINTH - 0.015 && pp.x > -1.03 && pp.z > -0.60;
          } else {
            hidden = true;
            if (!sent) { sent = true; ctx.bus?.dispatchEvent(new CustomEvent('capsule', { detail: { color: topHalfMat.color.getHex() } })); }
          }

          prize.visible = !hidden;
          topHalfMat.emissiveIntensity = inPipe ? 0.68 : 0.42;
          if (u >= 0.25 && !orb.visible && !sent) orb.visible = true;
          if (orb.visible) {
            orb.position.copy(prize.position);
            const ramp = Math.min(1, (u - 0.25) / 0.25);
            orbLight.intensity = (hidden ? 0 : (inPipe ? 5.2 : 2.8)) * ramp;
            orbHalo.material.opacity = hidden ? 0 : (inPipe ? 0.85 : 0.48) * ramp;
            orbHalo.scale.setScalar(inPipe ? 0.52 : 0.36);
            if (sent) orb.visible = false;
          }
          if (inFunnel && !hidden) {
            acrylicFunnel.uniforms.uCapPos.value.copy(prize.position);
            acrylicFunnel.uniforms.uCapGlow.value = 1.0;
          }
          if (inPipe && !hidden) {
            acrylicPipe.uniforms.uCapPos.value.copy(prize.position);
            acrylicPipe.uniforms.uCapGlow.value = 1.25;
            trail.visible = true;
            for (let i = 0; i < TRAIL; i++) {
              const tu = Math.max(0.01, pipeU - (i + 1) * 0.005);
              pipe.getPointAt(tu, v3);
              trailP.set([
                v3.x + Math.sin(t * 14 + i * 2.1) * 0.028,
                v3.y + Math.cos(t * 12 + i * 1.7) * 0.028,
                v3.z + Math.sin(t * 11 + i * 2.9) * 0.028,
              ], i * 3);
            }
            trailG.attributes.position.needsUpdate = true;
          } else {
            trail.visible = false;
          }
        }
        if (jt > 7) {
          jt = 7.0001;
          if (!rearmed && inp.serialLevel === null) { rearmed = true; inp.setLevel(0); }
        }
      }
      if (!fired && fade > 0) {
        fade = Math.max(0, fade - dt * 0.8);
        prize.scale.setScalar(fade); orb.scale.setScalar(fade); orbLight.intensity = 2.6 * fade;
        if (fade === 0) { prize.visible = orb.visible = conf.visible = trail.visible = false; prize.scale.setScalar(1); orb.scale.setScalar(1); jt = -1; }
      }
      // Graceful fluttering confetti rain drifting down from the ceiling and settling on the floor/plinth
      if (conf.visible) {
        for (let i = 0; i < CONF; i++) {
          const c = cf[i];
          const onPlinth = c.p.x > -1.04 && c.p.x < 0.61 && c.p.z > -0.61 && c.p.z < 1.11;
          const floorY = onPlinth ? PLINTH + 0.006 : 0.006;
          if (c.p.y > floorY) {
            c.p.y -= c.fall * dt;
            c.p.x += (c.v.x + Math.sin(t * 2.6 + c.ph) * c.sway) * dt;
            c.p.z += (c.v.z + Math.cos(t * 2.1 + c.ph * 1.3) * c.sway * 0.7) * dt;
            c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
          } else {
            c.p.y = floorY;
            c.r.x = -PI / 2;
          }
          conf.setMatrixAt(i, m4.compose(c.p, q.setFromEuler(c.r), one));
        }
        conf.instanceMatrix.needsUpdate = true;
      }

      camera.userData.step(dt, t, focused);
    },
  };
}
