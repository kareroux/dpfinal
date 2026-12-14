// Live feed 2: 뽑기. Turning the real machine raises or lowers `level` (0..1).
// The warm exhibit bulbs come on in order (machine ring → sign border → string lights);
// at 100%, the machine shakes, releases a capsule into the clear acrylic spiral funnel,
// and sends it up the pneumatic riser pipe down the corridor toward the main tank.
import * as THREE from 'three';
import * as X from './tex.js?v=3';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { box, mesh, newScene, cctvCam } from './rooms.js?v=3';

const PI = Math.PI;
const WARM = [0xffdca0, 0xffc878, 0xffe8bd];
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

        // Specular streaks from corridor overhead cool light and warm machine light
        vec3 L1 = normalize(vec3(0.25, 0.85, 0.45));
        vec3 L2 = normalize(vec3(-0.75, 0.35, 0.55));
        float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 72.0);
        float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 42.0);

        // Local glow inside the acrylic wall as the capsule glides past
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

// Animated underwater tank window shader matching CAM 03's deep teal-blue atmosphere,
// volumetric shafts, caustics, faint reef silhouette, and calm drifting fish silhouettes.
function makeTankWindowMat(seed, uTime) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uSeed: { value: seed },
      uFogColor: { value: new THREE.Color(0x0b2a38) },
      uFogDensity: { value: 0.085 },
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

      // Smooth silhouette of a distant fish swimming horizontally
      float fishSil(vec2 uv, vec2 pos, float len, float dir, float ph) {
        vec2 d = uv - pos;
        d.x *= dir;
        d.y += sin(d.x * 26.0 / len - uTime * 3.5 + ph) * 0.004 * smoothstep(0.0, -len, d.x);
        // Body oval
        vec2 b = vec2(d.x / (len * 0.55), d.y / (len * 0.20));
        float body = smoothstep(1.0, 0.45, length(b));
        // Forked tail fin behind body
        vec2 t = d - vec2(-len * 0.52, 0.0);
        float tailW = max(0.001, -t.x * 0.58);
        float tail = step(t.x, 0.0) * step(-len * 0.34, t.x) * smoothstep(tailW, tailW * 0.35, abs(t.y));
        return clamp(max(body, tail * 0.85), 0.0, 1.0);
      }

      void main() {
        float t = uTime;
        float sd = uSeed;

        // Vertical ocean depth gradient (matching CAM 03's sunlit surface to deep abyss)
        vec3 deepCol = vec3(0.035, 0.165, 0.255);
        vec3 midCol  = vec3(0.085, 0.390, 0.540);
        vec3 topCol  = vec3(0.380, 0.770, 0.840);
        vec3 col = mix(deepCol, midCol, smoothstep(0.0, 0.58, vUv.y));
        col = mix(col, topCol, smoothstep(0.55, 1.0, vUv.y));

        // Slanted drifting sunlight shafts from above
        float slant = vUv.x * 5.2 + (1.0 - vUv.y) * 0.85;
        float s1 = pow(0.5 + 0.5 * sin(slant * 2.3 + t * 0.22 + sd * 3.1), 4.0);
        float s2 = pow(0.5 + 0.5 * sin(slant * 3.7 - t * 0.16 + sd * 5.7), 5.0);
        float s3 = pow(0.5 + 0.5 * sin(slant * 1.4 + t * 0.11 + sd * 1.9), 3.0);
        float shaftMask = smoothstep(0.12, 0.96, vUv.y);
        float rays = (s1 * 0.45 + s2 * 0.35 + s3 * 0.25) * shaftMask;
        col += vec3(0.28, 0.56, 0.62) * rays * 0.48;

        // Subtle shimmering caustic ripples near top water surface
        float c1 = sin(vUv.x * 22.0 + t * 0.8 + sin(vUv.y * 12.0 - t * 0.6 + sd));
        float c2 = cos(vUv.x * 15.0 - t * 0.65 + sin(vUv.x * 9.0 + vUv.y * 14.0 + sd * 2.0));
        float caus = pow(max(0.0, 0.5 + 0.5 * c1 * c2), 5.0) * smoothstep(0.55, 0.98, vUv.y);
        col += vec3(0.35, 0.72, 0.78) * caus * 0.28;

        // Distant rock / reef silhouette low in the tank
        float reefH = 0.11 + 0.055 * sin(vUv.x * 6.5 + sd * 4.0) + 0.03 * sin(vUv.x * 15.0 + sd * 2.3) + 0.015 * cos(vUv.x * 29.0 + sd);
        float reef = 1.0 - smoothstep(reefH - 0.015, reefH + 0.025, vUv.y);
        col = mix(col, vec3(0.028, 0.115, 0.175), reef * 0.82);

        // Calm distant fish silhouettes gliding at two depth layers
        float silFar = 0.0;
        for (int i = 0; i < 4; i++) {
          float fi = float(i);
          float dir = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
          float spd = 0.018 + 0.008 * fract(sin(fi * 17.3 + sd) * 91.7);
          float px = fract(0.15 + fi * 0.27 + sd * 0.31 + t * spd * dir);
          float py = 0.28 + 0.46 * fract(sin(fi * 31.1 + sd * 4.7) * 43.2) + sin(t * 0.45 + fi * 2.1) * 0.025;
          silFar = max(silFar, fishSil(vUv, vec2(px, py), 0.065 + 0.025 * fract(fi * 0.7), dir, fi * 2.0 + sd));
        }
        float silNear = 0.0;
        for (int i = 0; i < 2; i++) {
          float fi = float(i) + 10.0;
          float dir = i == 0 ? 1.0 : -1.0;
          float px = fract(0.3 + float(i) * 0.5 + sd * 0.61 + t * (0.026 + float(i) * 0.01) * dir);
          float py = 0.34 + float(i) * 0.24 + sin(t * 0.38 + fi) * 0.03;
          silNear = max(silNear, fishSil(vUv, vec2(px, py), 0.11, dir, fi + sd));
        }
        // Soft water-fogged silhouettes (deep blue, never stark black stickers)
        col = mix(col, vec3(0.04, 0.21, 0.31), silFar * 0.38);
        col = mix(col, vec3(0.03, 0.15, 0.23), silNear * 0.52);

        // Faint drifting micro-bubbles
        for (int i = 0; i < 5; i++) {
          float fi = float(i);
          float bx = fract(0.12 + fi * 0.21 + sd * 0.47) + sin(t * 1.1 + fi * 3.0) * 0.008;
          float by = fract(t * (0.045 + fi * 0.009) + fi * 0.37 + sd);
          float bd = length((vUv - vec2(bx, by)) * vec2(1.4, 1.0));
          col += vec3(0.45, 0.85, 0.92) * smoothstep(0.008, 0.001, bd) * 0.28;
        }

        // Thick acrylic edge tint & subtle glass diagonal sheen
        float edgeX = smoothstep(0.0, 0.07, vUv.x) * smoothstep(0.0, 0.07, 1.0 - vUv.x);
        float edgeY = smoothstep(0.0, 0.09, vUv.y) * smoothstep(0.0, 0.09, 1.0 - vUv.y);
        col *= 0.68 + 0.32 * edgeX * edgeY;
        float sheen = smoothstep(0.16, 0.0, abs((vUv.x * 0.7 - vUv.y) + 0.12)) * 0.055;
        col += vec3(0.55, 0.85, 0.95) * sheen;

        // Match scene exponential squared fog so far corridor windows recede naturally
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// Refined museum-grade enamel sign texture for the hanging 뽑기 marquee
const marqueeTex = () => X.canvasTex('gsign_v2', 512, 192, (g, w, h) => {
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#680c17'); bg.addColorStop(0.5, '#7c101e'); bg.addColorStop(1, '#540912');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  // Subtle recessed gold inner pinstripe frame
  g.strokeStyle = 'rgba(232, 196, 122, 0.55)';
  g.lineWidth = 3;
  g.strokeRect(18, 16, w - 36, h - 32);
  g.strokeStyle = 'rgba(232, 196, 122, 0.22)';
  g.lineWidth = 1.5;
  g.strokeRect(24, 22, w - 48, h - 44);
  // Crisp warm ivory-gold typography with subtle drop shadow
  g.font = '700 108px Pretendard, system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(22, 2, 6, 0.55)';
  g.fillText('뽑기', w / 2 + 2, h / 2 + 6);
  g.fillStyle = '#f5dc9d';
  g.fillText('뽑기', w / 2, h / 2 + 3);
});

export function createGacha(ctx) {
  const s = newScene(ctx, 0x0b2a38, 0.085, 0.16);
  const uTime = { value: 0 };

  // ── the hallway: an aquarium gallery corridor after closing, animated tank windows down both walls ──
  const HW = 2.4, HH = 3.6, HBACK = -16, HFRONT = 5;
  const floorM = photo('concrete_floor_worn_001', 3, 8, { color: 0x5c7c8a, roughness: 0.48, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.72 });
  const fl = mesh(new THREE.PlaneGeometry(HW * 2, HFRONT - HBACK), floorM, 0, 0.004, (HFRONT + HBACK) / 2, { cast: false });
  fl.rotation.x = -PI / 2; s.add(fl);
  // real mirror under semi-transparent floor: bulbs & animated tank windows reflect smoothly in the polished concrete
  const refl = new Reflector(new THREE.PlaneGeometry(HW * 2, HFRONT - HBACK), { textureWidth: 1024, textureHeight: 1024, color: 0x8aa4b0, clipBias: 0.003 });
  refl.rotation.x = -PI / 2; refl.position.set(0, 0, (HFRONT + HBACK) / 2); s.add(refl);

  const wallM = photo('plastered_wall_04', 6, 1.2, { color: 0x3b5f6f });
  const darkM = photo('plastered_wall_04', 2, 6, { color: 0x1b323c });
  for (const sx of [-1, 1]) {
    const w = mesh(new THREE.PlaneGeometry(HFRONT - HBACK, HH), wallM, sx * HW, HH / 2, (HFRONT + HBACK) / 2, { cast: false });
    w.rotation.y = -sx * PI / 2; s.add(w);
  }
  const ceil = mesh(new THREE.PlaneGeometry(HW * 2, HFRONT - HBACK), darkM, 0, HH, (HFRONT + HBACK) / 2, { cast: false });
  ceil.rotation.x = PI / 2; s.add(ceil);
  const endWall = mesh(new THREE.PlaneGeometry(HW * 2, HH), darkM, 0, HH / 2, HBACK, { cast: false }); s.add(endWall);
  // subtle green emergency exit sign at the far corridor end
  s.add(box(0.46, 0.16, 0.04, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.18, 1.05, 0.48) }), 0, 2.9, HBACK + 0.05, { cast: false }));

  // skirting and architectural trim lines along the corridor
  const trimM = new THREE.MeshStandardMaterial({ color: 0x6f8994, roughness: 0.42, metalness: 0.35 });
  const steelDarkM = new THREE.MeshStandardMaterial({ color: 0x101d25, roughness: 0.52, metalness: 0.45 });
  for (const sx of [-1, 1]) {
    s.add(box(0.03, 0.11, HFRONT - HBACK, trimM, sx * (HW - 0.015), 0.055, (HFRONT + HBACK) / 2, { cast: false }));
    s.add(box(0.04, 0.06, HFRONT - HBACK, steelDarkM, sx * (HW - 0.02), HH - 0.03, (HFRONT + HBACK) / 2, { cast: false }));
  }

  // animated underwater tank windows recessed in heavy steel frames down both walls
  const winMats = [];
  let winIdx = 0;
  for (const z of [-1.6, -6.2, -10.8]) {
    for (const sx of [-1, 1]) {
      const wm = makeTankWindowMat(winIdx++ * 2.37 + 1.1, uTime);
      winMats.push(wm);
      const w = mesh(new THREE.PlaneGeometry(3.2, 2.3), wm, sx * (HW - 0.015), 1.65, z, { cast: false, receive: false });
      w.rotation.y = -sx * PI / 2; s.add(w);
      // heavy recessed aquarium mullions & sill lip
      s.add(box(0.10, 2.48, 0.11, steelDarkM, sx * (HW - 0.045), 1.65, z - 1.64, { cast: false }));
      s.add(box(0.10, 2.48, 0.11, steelDarkM, sx * (HW - 0.045), 1.65, z + 1.64, { cast: false }));
      s.add(box(0.13, 0.10, 3.38, steelDarkM, sx * (HW - 0.055), 0.46, z, { cast: false }));
      s.add(box(0.10, 0.10, 3.38, steelDarkM, sx * (HW - 0.045), 2.84, z, { cast: false }));
      // subtle brushed stainless sill edge catching cool tank light
      s.add(box(0.02, 0.02, 3.24, trimM, sx * (HW - 0.115), 0.505, z, { cast: false }));
    }
  }
  // subtle animated water caustics cast on the corridor floor beside the front tank windows (same shader as CAM 03)
  const floorCaus = X.causticMaterial(0x7fdcff, 0.22, 3.2);
  for (const [x, z, w, d] of [[-1.65, -1.6, 1.35, 3.1], [1.65, -1.6, 1.35, 3.1], [-1.65, -6.2, 1.2, 2.8], [1.65, -6.2, 1.2, 2.8]]) {
    const o = mesh(new THREE.PlaneGeometry(w, d), floorCaus, x, 0.008, z, { cast: false, receive: false });
    o.rotation.x = -PI / 2; s.add(o);
  }
  // nearest pair of windows light the corridor and machine with cool aquarium blue
  for (const sx of [-1, 1]) {
    const l = new THREE.RectAreaLight(0x7fdcff, 2.5, 3.2, 2.3);
    l.position.set(sx * (HW - 0.06), 1.65, -1.6); l.lookAt(0, 1.65, -1.6); s.add(l);
  }

  // ── display platform: concrete museum plinth with dark toe-kick & clear acrylic spiral funnel ──
  const PLINTH = 0.26;
  const FC = new THREE.Vector3(-0.62, PLINTH, 0.72), FR = 0.30, FD = 0.185;
  const stainless = new THREE.MeshStandardMaterial({ color: 0xcbd5dc, metalness: 0.92, roughness: 0.22 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x162028, metalness: 0.65, roughness: 0.42 });
  const wellMat = new THREE.MeshStandardMaterial({ color: 0x050b10, roughness: 0.9, metalness: 0.08, side: THREE.DoubleSide });
  {
    // Recessed dark toe-kick base aligned directly beneath the plinth (z ∈ [-0.62, 1.12], center +0.25)
    s.add(box(1.56, 0.045, 1.62, darkMetal, -0.215, 0.0225, 0.25, { cast: false }));
    const sh = new THREE.Shape([new THREE.Vector2(-1.05, 0.62), new THREE.Vector2(0.62, 0.62), new THREE.Vector2(0.62, -1.12), new THREE.Vector2(-1.05, -1.12)]);
    const hole = new THREE.Path(); hole.absarc(FC.x, -FC.z, FR + 0.008, 0, PI * 2, true); sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: PLINTH - 0.04, bevelEnabled: false, curveSegments: 48 });
    g.rotateX(-PI / 2);
    { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.6, uv.getY(i) * 0.6); }
    s.add(mesh(g, photo('concrete_floor_worn_001', 1, 1, { color: 0x6f8c98, roughness: 0.58 }), 0, 0.04, 0, { cast: false }));
    // Crisp brushed-steel top perimeter trim on all 4 edges
    s.add(box(1.69, 0.018, 0.02, stainless, -0.215, PLINTH, 1.13, { cast: false }));
    s.add(box(1.69, 0.018, 0.02, stainless, -0.215, PLINTH, -0.63, { cast: false }));
    s.add(box(0.02, 0.018, 1.76, stainless, -1.06, PLINTH, 0.25, { cast: false }));
    s.add(box(0.02, 0.018, 1.76, stainless, 0.63, PLINTH, 0.25, { cast: false }));
  }

  // Dark recessed well inside the plinth under the funnel — masks the bright floor reflector so depth reads immediately
  const wellGroup = new THREE.Group();
  wellGroup.position.set(FC.x, 0, FC.z);
  const wellWall = mesh(new THREE.CylinderGeometry(FR + 0.012, FR + 0.012, PLINTH - 0.01, 48, 1, true), wellMat, 0, PLINTH / 2, 0, { cast: false });
  const wellBot = mesh(new THREE.CircleGeometry(FR + 0.015, 40), wellMat, 0, PLINTH - FD - 0.015, 0, { cast: false });
  wellBot.rotation.x = -PI / 2;
  // Machined stainless throat collar at the bottom drain of the funnel
  const throatCollar = mesh(new THREE.TorusGeometry(0.084, 0.012, 12, 40), stainless, 0, PLINTH - FD, 0, { cast: false });
  throatCollar.rotation.x = PI / 2;
  const throatHole = mesh(new THREE.CircleGeometry(0.076, 32), new THREE.MeshBasicMaterial({ color: 0x020406 }), 0, PLINTH - FD - 0.004, 0, { cast: false });
  throatHole.rotation.x = -PI / 2;
  // Subtle recessed cool architectural rim inside the outer lip to catch the curved acrylic bowl
  const wellGlowM = new THREE.MeshBasicMaterial({ color: 0x5bc6e8, transparent: true, opacity: 0.36 });
  const wellGlow = mesh(new THREE.TorusGeometry(FR - 0.005, 0.004, 8, 56), wellGlowM, 0, PLINTH - 0.018, 0, { cast: false, receive: false });
  wellGlow.rotation.x = PI / 2;
  wellGroup.add(wellWall, wellBot, throatCollar, throatHole, wellGlow);
  s.add(wellGroup);

  // Curved hyperbolic-vortex clear acrylic funnel (like a real aquarium spiral funnel)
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
    // Two delicate etched concentric contour lines inside the clear bowl so curvature reads from CCTV angle
    const etchM = new THREE.MeshBasicMaterial({ color: 0xc2eeff, transparent: true, opacity: 0.28, depthWrite: false });
    for (const r of [0.225, 0.145]) {
      const ring = mesh(new THREE.TorusGeometry(r, 0.0022, 6, 56), etchM, FC.x, FC.y + funnelY(r) + 0.002, FC.z, { cast: false, receive: false });
      ring.rotation.x = PI / 2; s.add(ring);
    }
    // Beveled brushed-stainless top bezel rim
    const rim = mesh(new THREE.TorusGeometry(FR + 0.012, 0.014, 12, 64), stainless, FC.x, FC.y + 0.004, FC.z);
    rim.rotation.x = PI / 2; s.add(rim);
  }

  // ── the clear pneumatic delivery pipe: hidden under plinth, rises cleanly on the left, runs along upper-left wall ──
  const PX = -1.34, PZ = -0.68, CEX = -1.96;
  const pipe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(FC.x, 0.015, FC.z - 0.14),
    new THREE.Vector3(FC.x - 0.12, 0.02, 0.05),
    new THREE.Vector3(-1.04, 0.05, -0.34),
    new THREE.Vector3(PX + 0.14, 0.09, PZ + 0.08),
    new THREE.Vector3(PX, 0.24, PZ),
    new THREE.Vector3(PX, 1.55, PZ),
    new THREE.Vector3(PX, 2.94, PZ),
    new THREE.Vector3(PX - 0.25, 3.24, PZ - 0.28),
    new THREE.Vector3(CEX, 3.32, PZ - 0.95),
    new THREE.Vector3(CEX, 3.32, -5.8),
    new THREE.Vector3(CEX, 3.32, HBACK + 0.5),
  ], false, 'centripetal');
  const acrylicPipe = makeAcrylicMat(0xc8ecff, 1.3);
  const pipeMesh = mesh(new THREE.TubeGeometry(pipe, 420, 0.088, 20), acrylicPipe, 0, 0, 0, { cast: false, receive: false });
  pipeMesh.renderOrder = 2;
  s.add(pipeMesh);

  // Machined stainless pipe couplings + clean vertical floor-to-ceiling support stanchion (never pierces the tank glass!)
  const addPipeRing = (x, y, z, rx = 0, ry = 0, rz = 0) => {
    const grp = new THREE.Group();
    grp.position.set(x, y, z); grp.rotation.set(rx, ry, rz);
    const collar = mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.042, 24, 1, false), stainless, 0, 0, 0, { cast: false });
    const gasket = mesh(new THREE.CylinderGeometry(0.094, 0.094, 0.056, 24, 1, false), darkMetal, 0, 0, 0, { cast: false });
    grp.add(gasket, collar);
    s.add(grp);
  };
  // Slim floor-to-ceiling brushed-steel support mast tucked just behind-left of the clear riser
  const postX = PX - 0.145, postZ = PZ - 0.04;
  s.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, HH, 12), stainless, postX, HH / 2, postZ, { cast: false }));
  s.add(mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.024, 20), darkMetal, postX, 0.012, postZ, { cast: false }));
  s.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 18), darkMetal, postX, HH - 0.01, postZ, { cast: false }));
  for (const y of [0.58, 1.48, 2.38, 2.86]) {
    addPipeRing(PX, y, PZ);
    s.add(box(0.14, 0.02, 0.024, stainless, (PX + postX) / 2, y, (PZ + postZ) / 2, { cast: false }));
  }
  // Ceiling hanger clamps receding cleanly down the upper-left wall clear of the sign
  for (const z of [-2.2, -5.2, -8.8]) {
    addPipeRing(CEX, 3.32, z, PI / 2, 0, 0);
    s.add(box(0.02, HH - 3.41, 0.02, stainless, CEX, (HH + 3.41) / 2, z, { cast: false }));
  }

  // ── premium museum-grade gachapon machine ──
  const machine = new THREE.Group();
  machine.position.y = PLINTH;
  s.add(machine);

  const red = new THREE.MeshPhysicalMaterial({ color: 0x961022, metalness: 0.18, roughness: 0.24, clearcoat: 1.0, clearcoatRoughness: 0.06 });
  const darkRed = new THREE.MeshPhysicalMaterial({ color: 0x640a16, metalness: 0.22, roughness: 0.30, clearcoat: 0.8 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4aa54, metalness: 0.92, roughness: 0.24 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe0e6ec, metalness: 0.96, roughness: 0.14 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.85, metalness: 0.05 });

  // Sculpted cast-metal LatheGeometry body (stepped base skirt, tapered torso, recessed waist, flared collar)
  const bodyProf = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.435, 0.0),
    new THREE.Vector2(0.435, 0.032),
    new THREE.Vector2(0.415, 0.058),
    new THREE.Vector2(0.405, 0.075),
    new THREE.Vector2(0.392, 0.24),
    new THREE.Vector2(0.370, 0.56),
    new THREE.Vector2(0.362, 0.65),
    new THREE.Vector2(0.382, 0.685),
    new THREE.Vector2(0.376, 0.745),
    new THREE.Vector2(0.335, 0.805),
    new THREE.Vector2(0.285, 0.825),
    new THREE.Vector2(0.0, 0.825),
  ];
  machine.add(mesh(new THREE.LatheGeometry(bodyProf, 64), red, 0, 0, 0));
  // Rubber isolation pad at bottom + machined brass trim rings + globe seat bezel
  machine.add(mesh(new THREE.CylinderGeometry(0.442, 0.448, 0.018, 56), rubber, 0, 0.009, 0));
  for (const [y, r, tr] of [[0.062, 0.414, 0.015], [0.682, 0.384, 0.014], [0.752, 0.374, 0.013], [0.818, 0.326, 0.018]]) {
    const ring = mesh(new THREE.TorusGeometry(r, tr, 12, 64), brass, 0, y, 0);
    ring.rotation.x = PI / 2; machine.add(ring);
  }
  // Tiny brass collar rivets around the upper bezel for authentic cast-metal craft
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI * 2;
    machine.add(mesh(new THREE.SphereGeometry(0.008, 8, 6), brass, Math.cos(a) * 0.372, 0.718, Math.sin(a) * 0.372, { cast: false }));
  }

  // Front coin-mech escutcheon, recessed coin slot, and sculpted winged chrome crank handle
  const esc = new THREE.Group();
  esc.position.set(0, 0.47, 0.368);
  esc.add(box(0.25, 0.25, 0.026, brass, 0, 0, 0));
  esc.add(box(0.222, 0.222, 0.032, chrome, 0, 0, 0.004));
  // Recessed circular crank well
  const crankWell = mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.014, 32), darkMetal, 0, -0.01, 0.02);
  crankWell.rotation.x = PI / 2; esc.add(crankWell);
  const crankRing = mesh(new THREE.TorusGeometry(0.075, 0.008, 10, 32), brass, 0, -0.01, 0.024);
  esc.add(crankRing);
  // Coin slot bezel above crank
  esc.add(box(0.056, 0.022, 0.014, brass, 0, 0.082, 0.022, { cast: false }));
  esc.add(box(0.007, 0.032, 0.016, rubber, 0, 0.082, 0.024, { cast: false }));
  // Corner rivets on escutcheon
  for (const cx of [-0.095, 0.095]) for (const cy of [-0.095, 0.095]) {
    esc.add(mesh(new THREE.SphereGeometry(0.006, 8, 6), brass, cx, cy, 0.022, { cast: false }));
  }
  machine.add(esc);

  // Winged cast-chrome crank knob (rotates smoothly with inp.level)
  const knob = new THREE.Group();
  knob.position.set(0, 0.46, 0.402);
  const hub = mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.028, 28), chrome, 0, 0, 0.006);
  hub.rotation.x = PI / 2; knob.add(hub);
  const hubCap = mesh(new THREE.SphereGeometry(0.032, 20, 12, 0, PI * 2, 0, PI / 2), brass, 0, 0, 0.018);
  hubCap.rotation.x = PI / 2; knob.add(hubCap);
  // Sculpted ergonomic wings
  knob.add(box(0.175, 0.026, 0.034, chrome, 0, 0, 0.018));
  for (const sx of [-1, 1]) {
    const tip = mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.034, 14), chrome, sx * 0.088, 0, 0.018);
    tip.rotation.x = PI / 2; knob.add(tip);
  }
  machine.add(knob);

  // Dispenser chute: cast-chrome arched frame, recessed dark cavity, hinged flap door, and lipped brass tray
  machine.add(box(0.22, 0.175, 0.035, chrome, 0, 0.175, 0.378));
  machine.add(box(0.175, 0.135, 0.06, rubber, 0, 0.172, 0.372, { cast: false }));
  const flapPivot = new THREE.Group();
  flapPivot.position.set(0, 0.236, 0.402);
  flapPivot.add(box(0.164, 0.122, 0.01, chrome, 0, -0.061, 0, { cast: false }));
  flapPivot.add(box(0.12, 0.012, 0.016, brass, 0, -0.105, 0.006, { cast: false }));
  machine.add(flapPivot);
  // Lipped brass catch tray guiding the capsule forward
  machine.add(box(0.25, 0.026, 0.15, brass, 0, 0.088, 0.445));
  for (const sx of [-1, 1]) machine.add(box(0.018, 0.042, 0.15, brass, sx * 0.118, 0.104, 0.445, { cast: false }));

  // Glass globe + internal chrome center rod + stepped cast-crimson & brass crown cap
  const GY = 0.82 + 0.405, GR = 0.42;
  const globeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4fbff,
    transmission: 0.92,
    thickness: 0.045,
    roughness: 0.04,
    ior: 1.48,
    metalness: 0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.3,
    transparent: true,
  });
  const globe = mesh(new THREE.SphereGeometry(GR, 64, 40), globeMat, 0, GY, 0, { cast: false, receive: false });
  machine.add(globe);
  // Internal central brushed-chrome tie rod (classic gachapon machine hardware)
  machine.add(mesh(new THREE.CylinderGeometry(0.016, 0.016, GR * 1.9, 14), chrome, 0, GY, 0, { cast: false }));
  // Stepped top crown lid + brass clamping ring + turned finial
  const crownProf = [
    new THREE.Vector2(0.19, 0.0),
    new THREE.Vector2(0.185, 0.026),
    new THREE.Vector2(0.145, 0.058),
    new THREE.Vector2(0.095, 0.074),
    new THREE.Vector2(0.0, 0.074),
  ];
  machine.add(mesh(new THREE.LatheGeometry(crownProf, 48), darkRed, 0, GY + GR - 0.042, 0));
  const crownRim = mesh(new THREE.TorusGeometry(0.188, 0.011, 10, 48), brass, 0, GY + GR - 0.036, 0);
  crownRim.rotation.x = PI / 2; machine.add(crownRim);
  machine.add(mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.024, 24), brass, 0, GY + GR + 0.04, 0));
  machine.add(mesh(new THREE.SphereGeometry(0.046, 24, 16), brass, 0, GY + GR + 0.076, 0));

  // Two-tone gachapon capsules inside the globe (colored glossy top half + creamy ivory bottom half + equatorial seam!)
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
    if (Math.hypot(p.x, p.z) < 0.072) continue; // keep clear of center rod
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

  // ── bulbs ── STRICT ORDER preserved: machine ring → sign border → string lights
  const bulbPos = [], bulbBase = [], bulbSockPos = [];
  const addBulb = (v, c = 0xffd698, sockOffset = null) => {
    bulbPos.push(v);
    bulbBase.push(new THREE.Color(c));
    bulbSockPos.push(sockOffset ? v.clone().add(sockOffset) : v.clone().add(new THREE.Vector3(0, 0.022, 0)));
  };

  // 1. Machine collar ring (24 bulbs, tucked cleanly along the brass waist collar)
  for (let i = 0; i < 24; i++) {
    const a = PI / 2 - (i / 24) * PI * 2;
    const bx = Math.cos(a) * 0.398, bz = Math.sin(a) * 0.398;
    addBulb(new THREE.Vector3(bx, PLINTH + 0.682, bz), i % 2 ? 0xffdfa2 : 0xffb878, new THREE.Vector3(-Math.cos(a) * 0.016, 0, -Math.sin(a) * 0.016));
  }

  // 2. Hanging framed enamel & brass 뽑기 marquee sign
  const sign = new THREE.Group(); sign.position.set(0.05, 2.52, -0.82);
  const signTex = marqueeTex();
  const signM = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffe0b2, emissiveIntensity: 0.04, roughness: 0.36, metalness: 0.1 });
  // Deep cabinet body + brass outer frame molding
  sign.add(box(1.48, 0.55, 0.075, [darkMetal, darkMetal, darkMetal, darkMetal, signM, darkMetal], 0, 0, 0, { cast: false }));
  sign.add(box(1.54, 0.032, 0.09, brass, 0, 0.285, 0.005, { cast: false }));
  sign.add(box(1.54, 0.032, 0.09, brass, 0, -0.285, 0.005, { cast: false }));
  sign.add(box(0.032, 0.60, 0.09, brass, -0.755, 0, 0.005, { cast: false }));
  sign.add(box(0.032, 0.60, 0.09, brass, 0.755, 0, 0.005, { cast: false }));
  s.add(sign);
  // Twin brushed-steel ceiling suspension rods + ceiling rosettes
  for (const x of [-0.55, 0.65]) {
    s.add(mesh(new THREE.CylinderGeometry(0.009, 0.009, HH - 2.81, 10), stainless, x, (HH + 2.81) / 2, -0.82, { cast: false }));
    s.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.016, 16), darkMetal, x, HH - 0.008, -0.82, { cast: false }));
  }
  const sw = 0.755, sh = 0.285;
  const border = [];
  for (let i = 0; i <= 10; i++) border.push([-sw + i * (sw * 2 / 10), sh]);
  for (let i = 1; i <= 4; i++) border.push([sw, sh - i * (sh * 2 / 4)]);
  for (let i = 1; i <= 10; i++) border.push([sw - i * (sw * 2 / 10), -sh]);
  for (let i = 1; i <= 3; i++) border.push([-sw, -sh + i * (sh * 2 / 4)]);
  border.forEach(([x, y]) => addBulb(new THREE.Vector3(0.05 + x, 2.52 + y, -0.768), 0xffe4b0, new THREE.Vector3(0, 0, -0.016)));

  // 3. Corridor string lights draped gracefully down the dark hallway
  const strings = [
    [new THREE.Vector3(-HW + 0.06, 3.44, 0.7), new THREE.Vector3(HW - 0.06, 3.44, 0.7), 0.42, 13],
    [new THREE.Vector3(-HW + 0.06, 3.44, -2.5), new THREE.Vector3(HW - 0.06, 3.44, -2.5), 0.42, 13],
    [new THREE.Vector3(-HW + 0.09, 3.38, 2.2), new THREE.Vector3(-HW + 0.09, 3.38, -8.8), 0.28, 20],
    [new THREE.Vector3(HW - 0.09, 3.38, 2.2), new THREE.Vector3(HW - 0.09, 3.38, -8.8), 0.28, 20],
  ];
  const wireM = new THREE.LineBasicMaterial({ color: 0x161a1e });
  strings.forEach(([a, b, sag, n], si) => {
    const pts = catenary(a, b, sag, n);
    s.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
    pts.slice(1, -1).forEach((p, i) => addBulb(p.clone().add(new THREE.Vector3(0, -0.048, 0)), WARM[(i + si) % WARM.length], new THREE.Vector3(0, 0.022, 0)));
  });

  const NB = bulbPos.length;
  // Physical brass sockets behind every bulb so unlit fixtures read as real lamps
  const sockets = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.011, 0.013, 0.024, 10), brass, NB);
  bulbSockPos.forEach((p, i) => sockets.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
  s.add(sockets);

  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.020, 12, 8), new THREE.MeshBasicMaterial(), NB);
  bulbPos.forEach((p, i) => bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
  s.add(bulbs);

  // Soft optical radial sprite halos around each bulb (smooth real glow, zero dot artifacts)
  const haloGeo = new THREE.BufferGeometry().setFromPoints(bulbPos);
  const haloCol = new Float32Array(NB * 3);
  haloGeo.setAttribute('color', new THREE.BufferAttribute(haloCol, 3));
  const halos = new THREE.Points(haloGeo, new THREE.PointsMaterial({
    size: 0.17,
    map: X.glow(),
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  }));
  s.add(halos);

  // ── balanced night-museum lighting: cool aquarium baseline + warm tungsten crank progression ──
  s.add(new THREE.HemisphereLight(0x7ac2d8, 0x091820, 0.34));
  const inner = new THREE.PointLight(0xffbe72, 0.15, 2.2, 2); inner.position.set(0, GY + 0.04, 0.05); machine.add(inner);
  const key = new THREE.SpotLight(0xffd8a2, 0.8, 7.5, 0.62, 0.78, 1.5);
  key.position.set(0.65, 3.45, 1.85); key.target.position.set(-0.05, 0.85, 0.05);
  s.add(key, key.target);
  const fills = [[-1.9, 2.5, 0.25, 0xff9a5c], [1.9, 2.5, 0.25, 0xffd088], [0.1, 1.55, 1.25, 0xffe0a8]].map(([x, y, z, c]) => {
    const l = new THREE.PointLight(c, 0, 5.5, 2); l.position.set(x, y, z); s.add(l); return l;
  });
  // Overhead gallery downlight always on the exhibit plinth (casts the single crisp scene shadow)
  const down = new THREE.SpotLight(0xd2efff, 1.85, 0, 0.36, 0.72, 0);
  down.position.set(-0.05, HH - 0.05, 0.45); down.target.position.set(-0.1, 0.55, 0.15);
  down.castShadow = true; down.shadow.mapSize.set(1024, 1024); down.shadow.bias = -0.0005;
  s.add(down, down.target);
  // Subtle recessed architectural ceiling fixture trim
  s.add(box(0.32, 0.03, 0.32, darkMetal, -0.05, HH - 0.015, 0.45, { cast: false }));
  s.add(box(0.24, 0.02, 0.24, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 1.05, 1.12) }), -0.05, HH - 0.026, 0.45, { cast: false }));

  // ── prize capsule, subtle colored glow aura, pneumatic trail, and metallic foil confetti ──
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

  // Subtle trailing glow motes behind the capsule as it zips up the clear pipe
  const TRAIL = 14, trailP = new Float32Array(TRAIL * 3).fill(-99);
  const trailG = new THREE.BufferGeometry(); trailG.setAttribute('position', new THREE.BufferAttribute(trailP, 3));
  const trailM = new THREE.PointsMaterial({ color: pc, size: 0.065, map: X.glow(), transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const trail = new THREE.Points(trailG, trailM);
  trail.frustumCulled = false; trail.visible = false; s.add(trail);

  // Tasteful metallic foil confetti (warm gold, ivory, coral, teal — catches light, never unlit neon blowout)
  const CONF = 140;
  const CONF_PAL = [0xe8c470, 0xf6ebd2, 0xd86c7a, 0x56b8c4, 0xf0aa64, 0xd4a448];
  const conf = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.028, 0.014),
    new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.72, side: THREE.DoubleSide }),
    CONF
  );
  const cf = Array.from({ length: CONF }, () => ({
    p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(),
    w: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9),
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
  let sent = false;

  function startJackpot() {
    jt = 0; fired = true; fade = 1; rearmed = false; sent = false;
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

  function burst() {
    conf.visible = true;
    // Gentle celebratory foil fountain erupting from around the upper machine collar (doesn't obscure the capsule chute)
    cf.forEach((c) => {
      const a = Math.random() * PI * 2;
      c.p.set(Math.cos(a) * 0.34, PLINTH + 0.72, Math.sin(a) * 0.34);
      const up = 1.15 + Math.random() * 1.45, out = 0.55 + Math.random() * 0.95;
      c.v.set(Math.cos(a) * out, up, Math.sin(a) * out);
      c.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    });
  }

  // Framing keeps the funnel (bottom-left), machine (center), sign (top), and clear riser pipe (left) cleanly inside frame
  const camera = cctvCam(56, [1.02, 1.76, 3.55], [-0.18, 1.18, -0.9], { zoom: 51, zoomLook: [-0.20, 1.32, -0.15] });

  return {
    scene: s, camera, exposure: 1.0, bloom: 0.52, clean: 1, vignette: 1.12,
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

      // Bulbs: strict lighting order (machine ring → sign border → string lights), restrained warm tungsten glow
      for (let i = 0; i < NB; i++) {
        const th = i / NB;
        let on = THREE.MathUtils.smoothstep(L, th, th + 0.025 + 0.6 / NB);
        if (party) {
          // Smooth celebratory marquee wave (rewarding, never a harsh flashbang strobe)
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
      inner.intensity = 0.08 + glowAll * 1.65;
      key.intensity = 0.25 + glowAll * 9.2;
      fills.forEach((f, i) => { f.intensity = glowAll * (2.2 + 0.45 * Math.sin(t * 2.4 + i)); });
      down.intensity = 1.48 + (1 - glowAll) * 0.22;
      signM.emissiveIntensity = 0.03 + THREE.MathUtils.smoothstep(L, 0.25, 0.58) * 0.52;
      acrylicPipe.uniforms.uWarmAmt.value = glowAll;
      acrylicFunnel.uniforms.uWarmAmt.value = glowAll;

      knob.rotation.z = -L * PI * 6;

      // Machine mechanical shudder + two-tone capsule tumble inside the glass globe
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

      // Reset acrylic local capsule glow unless active below
      acrylicPipe.uniforms.uCapGlow.value = 0;
      acrylicFunnel.uniforms.uCapGlow.value = 0;

      // Jackpot capsule journey (exact 0 → 7 s timing preserved)
      if (jt >= 0) {
        jt += dt;
        flapPivot.rotation.x = jt > 1.3 && jt < 2.0 ? -0.95 * Math.sin((jt - 1.3) / 0.7 * PI) : 0;
        if (jt > 1.35) {
          const u = jt - 1.35;
          let hidden = false;
          let inPipe = false;
          let inFunnel = false;
          let pipeU = 0;

          if (u < 0.3) {                                   // drops out of the chute onto the brass tray
            const k = u / 0.3;
            prize.position.set(0, EXIT.y - 0.086 * k * k, EXIT.z + 0.19 * k);
          } else if (u < 0.95) {                           // rolls across the concrete plinth to the funnel rim
            const k = (u - 0.3) / 0.65, e = k * k * (3 - 2 * k), a = 1 - e;
            prize.position.set(
              a * a * rollA.x + 2 * a * e * rollMid.x + e * e * entry.x,
              CY + Math.abs(Math.sin(e * PI * 2)) * 0.018 * (1 - e),
              a * a * rollA.z + 2 * a * e * rollMid.z + e * e * entry.z
            );
            spin.rotation.x = e * 7;
          } else if (u < 3.0) {                            // spirals clearly down the curved acrylic funnel
            inFunnel = true;
            const k = (u - 0.95) / 2.05;
            const rr = (FR - 0.025) - ((FR - 0.025) - 0.075) * Math.pow(k, 1.15);
            const a = a0 - PI * 2 * 3.1 * Math.pow(k, 1.35);
            const yb = PLINTH + funnelY(rr);
            prize.position.set(FC.x + Math.cos(a) * rr, yb + 0.056, FC.z + Math.sin(a) * rr);
            spin.rotation.x += dt * (7 + 28 * k); spin.rotation.z = -0.45 * k;
          } else if (u < 4.9) {                            // glides under plinth, shoots visibly up the clear riser, off down ceiling
            inPipe = true;
            const k = (u - 3.0) / 1.9;
            // Spend 76% of pipe time on the visible riser & upper bend so viewers clearly follow it from across the room
            pipeU = k < 0.76 ? 0.30 * Math.pow(k / 0.76, 1.12) : 0.30 + 0.70 * Math.pow((k - 0.76) / 0.24, 1.45);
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
          if (u >= 0.25 && !orb.visible && !sent) { orb.visible = true; burst(); }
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
              const tu = Math.max(0.01, pipeU - (i + 1) * 0.0045);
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
          // turned by direction (arrow keys or T lines), not by an absolute G level:
          // drop the level back to 0 once the capsule is out, so the next turn can fire again
          if (!rearmed && inp.serialLevel === null) { rearmed = true; inp.setLevel(0); }
        }
      }
      if (!fired && fade > 0) {
        fade = Math.max(0, fade - dt * 0.8);
        prize.scale.setScalar(fade); orb.scale.setScalar(fade); orbLight.intensity = 2.6 * fade;
        if (fade === 0) { prize.visible = orb.visible = conf.visible = trail.visible = false; prize.scale.setScalar(1); orb.scale.setScalar(1); jt = -1; }
      }
      if (conf.visible) {
        for (let i = 0; i < CONF; i++) {
          const c = cf[i];
          if (c.p.y > 0.005) {
            c.v.y -= 2.1 * dt; c.v.multiplyScalar(1 - dt * 1.65);
            c.p.addScaledVector(c.v, dt);
            c.p.x += Math.sin(t * 4.5 + i) * 0.14 * dt;
            c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
          } else { c.p.y = 0.005; c.r.x = -PI / 2; }
          conf.setMatrixAt(i, m4.compose(c.p, q.setFromEuler(c.r), one));
        }
        conf.instanceMatrix.needsUpdate = true;
      }

      camera.userData.step(dt, t, focused);
    },
  };
}
