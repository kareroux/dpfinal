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
import { box, mesh, newScene, cctvCam } from './rooms.js?v=4';

const FISH_URL = 'https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/BarramundiFish/glTF-Binary/BarramundiFish.glb';
const PI = Math.PI;
const FISH = 1;                              // as on the lamp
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

// world-space animated underwater caustics injected into standard PBR materials (sand, rocks, tank walls)
function addCaustics(mat, uTime, { strength = 0.72, scale = 0.78, color = 0x7ceeff, minY = -2, maxY = 8 } = {}) {
  const col = new THREE.Color(color);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCausTime = uTime;
    sh.uniforms.uCausCol = { value: col };
    sh.uniforms.uCausStr = { value: strength };
    sh.uniforms.uCausScale = { value: scale };
    sh.uniforms.uCausMinY = { value: minY };
    sh.uniforms.uCausMaxY = { value: maxY };
    sh.vertexShader = 'varying vec3 vCausWPos;\nvarying vec3 vCausWNorm;\n' + sh.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vec4 cwp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        cwp = instanceMatrix * cwp;
      #endif
      cwp = modelMatrix * cwp;
      vCausWPos = cwp.xyz;
      vCausWNorm = normalize(mat3(modelMatrix) * objectNormal);`
    );
    sh.fragmentShader = `
      uniform float uCausTime, uCausStr, uCausScale, uCausMinY, uCausMaxY;
      uniform vec3 uCausCol;
      varying vec3 vCausWPos, vCausWNorm;
      // crisp ridged interference lattice (classic shallow-to-mid aquarium caustic web)
      float causWeb(vec2 uv, float t) {
        vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
        vec2 i = p;
        float c = 1.0;
        float inten = 0.0055;
        for (int n = 0; n < 3; n++) {
          float tm = t * (1.0 - (3.2 / float(n + 1)));
          i = p + vec2(cos(tm - i.x) + sin(tm + i.y), sin(tm - i.y) + cos(tm + i.x));
          c += 1.0 / length(vec2(p.x / (sin(i.x + tm) / inten), p.y / (cos(i.y + tm) / inten)));
        }
        c /= 3.0;
        c = 1.16 - pow(c, 1.38);
        return clamp(pow(abs(c), 7.0), 0.0, 2.2);
      }
    ` + sh.fragmentShader.replace(
      '#include <dithering_fragment>',
      `{
        vec3 wn = normalize(vCausWNorm);
        float up = pow(max(dot(wn, normalize(vec3(0.08, 1.0, -0.04))), 0.0), 1.35);
        // project along the angled overhead light so rock faces & sand ripples catch dancing ribbons
        vec2 cp = (vCausWPos.xz - vCausWPos.y * vec2(0.09, -0.04)) * uCausScale * 0.24;
        float ct = uCausTime * 0.42;
        // subtle aqua-cyan refractive dispersion
        float cR = causWeb(cp + vec2(0.006, 0.0), ct);
        float cG = causWeb(cp, ct);
        float cB = causWeb(cp - vec2(0.006, 0.004), ct);
        vec3 caus = vec3(cR * 0.82, cG, cB * 1.15) * uCausCol;
        // focused under the overhead light cone, fading gracefully into dark tank corners & depths
        float beam = exp(-pow((vCausWPos.x - 0.1) / 4.2, 2.0)) * exp(-pow((vCausWPos.z + 4.8) / 5.8, 2.0));
        float yf = smoothstep(uCausMinY, uCausMinY + 0.4, vCausWPos.y) * (1.0 - smoothstep(uCausMaxY - 2.0, uCausMaxY, vCausWPos.y));
        gl_FragColor.rgb += caus * up * beam * yf * uCausStr;
      }
      #include <dithering_fragment>`
    );
  };
  mat.customProgramCacheKey = () => `caus2_${strength}_${scale}`;
  return mat;
}

// side panel with a few dim lit rows, like an exhibit screen in a dark hall
const panelTex = () => X.canvasTex('aqpanel2', 64, 160, (g, w, h) => {
  g.fillStyle = '#030812'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = '#15606e'; g.fillRect(8, 12 + i * 36, 18, 18);
    g.fillStyle = '#1d4a78'; g.fillRect(30, 14 + i * 36, 26, 4); g.fillRect(30, 22 + i * 36, 18, 4);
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
  // deep nocturnal marine blue-teal fog so distant silhouettes vanish into an abyss and the hall stays dark
  const s = newScene(ctx, 0x04131f, 0.048, 0.12);
  const uTime = { value: 0 };

  // ── the hall ────────────────────────────────────────────
  const navy = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const floorM = photo('concrete_floor_worn_001', 4, 3, { color: 0x22343e, roughness: 0.4, normalScale: new THREE.Vector2(0.55, 0.55), transparent: true, opacity: 0.62 });
  const fl = mesh(new THREE.PlaneGeometry(RW * 2, RD - SZ), floorM, 0, 0, (RD + SZ) / 2, { cast: false });
  fl.rotation.x = -PI / 2; fl.position.y = 0.004; s.add(fl);
  // a real mirror under the semi-transparent floor: the glowing tank reflects softly in the dark polished concrete
  const refl = new Reflector(new THREE.PlaneGeometry(RW * 2, RD - SZ), { textureWidth: 256, textureHeight: 256, color: 0x486e82, clipBias: 0.003 });
  refl.rotation.x = -PI / 2; refl.position.set(0, 0, (RD + SZ) / 2); s.add(refl);
  const wallM = photo('plastered_wall_04', 2, 2, { color: 0x15252f }), darkM = photo('plastered_wall_04', 4, 2, { color: 0x09121a }), trimM = navy(0x283c48, 0.42);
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
  const platM = photo('concrete_floor_worn_001', 1, 1, { color: 0x2c424e, roughness: 0.55 });
  { const uv = platG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, uv.getY(i) * 0.4); }
  s.add(mesh(platG, platM, 0, 0, 0, { cast: false }));

  // animated underwater-light caustic spill dancing softly across the viewing platform & dark floor in front of the glass
  const hallSpillMat = (opacity, zNear, zFar) => new THREE.ShaderMaterial({
    uniforms: { uTime, uOp: { value: opacity }, uZNear: { value: zNear }, uZFar: { value: zFar } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform float uTime, uOp, uZNear, uZFar;
      varying vec3 vW;
      float ripple(vec2 uv, float t) {
        vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
        vec2 i = p; float c = 1.0; float inten = 0.006;
        for (int n = 0; n < 3; n++) {
          float tm = t * (1.0 - (3.0 / float(n + 1)));
          i = p + vec2(cos(tm - i.x) + sin(tm + i.y), sin(tm - i.y) + cos(tm + i.x));
          c += 1.0 / length(vec2(p.x / (sin(i.x + tm) / inten), p.y / (cos(i.y + tm) / inten)));
        }
        c /= 3.0; c = 1.15 - pow(c, 1.38);
        return clamp(pow(abs(c), 6.0), 0.0, 2.0);
      }
      void main() {
        float ax = abs(vW.x);
        float zGlass = ax < 2.7 ? -1.0 : -1.0 - (ax - 2.7) * (1.7 / 1.8);
        float dz = vW.z - zGlass;
        if (dz < 0.04) discard;
        float fadeZ = smoothstep(0.04, 0.24, dz) * (1.0 - smoothstep(uZNear, uZFar, dz));
        float fadeX = exp(-pow(vW.x / 4.2, 2.0));
        float r = ripple(vW.xz * vec2(0.22, 0.16) + vec2(0.0, -uTime * 0.015), uTime * 0.36);
        float softWash = 0.14 * exp(-dz * 1.1);
        vec3 col = mix(vec3(0.06, 0.32, 0.50), vec3(0.36, 0.85, 0.98), clamp(r * 0.7, 0.0, 1.0));
        gl_FragColor = vec4(col * (softWash + r * 0.55) * fadeZ * fadeX * uOp, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const platSpill = mesh(new THREE.PlaneGeometry(SX * 2 + 0.4, 3.6), hallSpillMat(0.62, 0.5, 2.0), 0, PLAT + 0.008, 0.15, { cast: false, receive: false });
  platSpill.rotation.x = -PI / 2; s.add(platSpill);
  const floorSpill = mesh(new THREE.PlaneGeometry(RW * 1.8, 5.2), hallSpillMat(0.38, 1.4, 4.4), 0, 0.01, 2.3, { cast: false, receive: false });
  floorSpill.rotation.x = -PI / 2; s.add(floorSpill);

  // counters either side of the tank with dim exhibit panels
  for (const sx of [-1, 1]) {
    s.add(box(RW - SX, 1.5, 3.0, wallM, sx * (SX + RW) / 2, 0.75, SZ + 1.5, { cast: false }));
    s.add(box(RW - SX + 0.08, 0.06, 3.08, trimM, sx * (SX + RW) / 2, 1.53, SZ + 1.5, { cast: false }));
    s.add(mesh(new THREE.PlaneGeometry(0.26, 0.62), new THREE.MeshBasicMaterial({ map: panelTex(), color: 0x5c96cc }), sx * (SX + 0.8), 0.85, SZ + 3.01, { cast: false, receive: false }));
  }

  // stanchions with chain at the platform corners, handrails down the sides
  const chrome = new THREE.MeshStandardMaterial({ color: 0x7084a4, roughness: 0.25, metalness: 1 });
  const chainM = new THREE.MeshStandardMaterial({ color: 0x101828, roughness: 0.5, metalness: 0.6 });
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
  // subtle thick-acrylic glass sheen: faint edge/bottom glow and grazing fresnel without obscuring the water
  const glassM = new THREE.ShaderMaterial({
    uniforms: {},
    vertexShader: `
      varying vec2 vUv; varying vec3 vWN, vWPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        vWN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vWN, vWPos;
      void main() {
        vec3 V = normalize(cameraPosition - vWPos);
        float fres = pow(1.0 - abs(dot(normalize(vWN), V)), 3.4);
        float edge = pow(1.0 - smoothstep(0.0, 0.045, min(vUv.x, 1.0 - vUv.x)), 2.2) * 0.10;
        float bot = (1.0 - smoothstep(0.0, 0.055, vUv.y)) * 0.09;
        vec3 col = vec3(0.24, 0.68, 0.88) * (0.012 + fres * 0.12 + edge + bot);
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mullionM = navy(0x13202a, 0.35);
  const sealStripM = new THREE.MeshBasicMaterial({ color: 0x114968 });
  for (const [a, b, c, d] of panes) {
    s.add(seg(a, b, c, d, PLAT, TOP, glassM));
    // offset bottom structural sill slightly toward the hall along pane normal to avoid any z-fighting with glass/platform
    const len = Math.hypot(c - a, d - b), nx = -(d - b) / len * 0.014, nz = (c - a) / len * 0.014;
    s.add(seg(a + nx, b + nz, c + nx, d + nz, PLAT, PLAT + 0.05, mullionM));
    s.add(seg(a + nx * 1.3, b + nz * 1.3, c + nx * 1.3, d + nz * 1.3, PLAT + 0.05, PLAT + 0.08, sealStripM));
  }
  for (const [x, z] of [[-SX, SZ], [-CX, -1], [CX, -1], [SX, SZ]]) s.add(box(0.065, TOP - PLAT, 0.065, mullionM, x, (TOP + PLAT) / 2, z, { cast: false }));
  // the tank's side walls run back and disappear into the deep water
  const tankWallM = addCaustics(photo('rock_boulder_dry', 8, 2, { color: 0x153c50, roughness: 0.85 }), uTime, { strength: 0.3, scale: 0.6, color: 0x52c4e8 });
  s.add(seg(-SX, -40, -SX, SZ, PLAT, TOP, tankWallM), seg(SX, SZ, SX, -40, PLAT, TOP, tankWallM));

  // far backdrop: deep nocturnal abyssal ocean gradient with focused overhead illumination pool
  const backdropM = new THREE.ShaderMaterial({
    uniforms: { uTime },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv; varying vec3 vW;
      void main() {
        float y = clamp((vW.y + 13.0) / 50.0, 0.0, 1.0);
        float x = vW.x / 45.0;
        // deep nocturnal ocean depths: abyssal navy below, rich teal-indigo midwater, cool luminous cyan above
        vec3 abyss = vec3(0.004, 0.018, 0.040);
        vec3 mid = vec3(0.012, 0.072, 0.138);
        vec3 upper = vec3(0.036, 0.205, 0.315);
        vec3 col = mix(abyss, mid, smoothstep(0.08, 0.48, y));
        col = mix(col, upper, smoothstep(0.42, 0.90, y));
        // focused overhead tank lamp pool, darkening dramatically toward left/right flanks
        float pool = exp(-pow((x - 0.02) * 2.9, 2.0)) * smoothstep(0.24, 0.92, y);
        float core = exp(-pow((x - 0.02) * 5.2, 2.0)) * smoothstep(0.55, 1.0, y);
        float wave = 0.93 + 0.07 * sin(x * 10.0 + uTime * 0.45) * cos(y * 6.0 - uTime * 0.32);
        col += vec3(0.06, 0.25, 0.34) * pool * wave;
        col += vec3(0.11, 0.36, 0.44) * core * wave;
        // darken far flanks so the tank feels vast, deep, and after-hours
        col *= 1.0 - 0.68 * smoothstep(0.18, 0.9, abs(x));
        gl_FragColor = vec4(col, 1.0);
      }`,
    fog: false, depthWrite: false,
  });
  s.add(mesh(new THREE.PlaneGeometry(110, 100), backdropM, 0, 37, -42, { cast: false, receive: false }));

  // shimmering overhead water surface (underside refraction ripples visible looking up from the low CCTV camera)
  const surfaceM = new THREE.ShaderMaterial({
    uniforms: { uTime },
    vertexShader: 'varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform float uTime;
      varying vec3 vW; varying vec2 vUv;
      void main() {
        vec2 p = vW.xz * 0.55;
        float w1 = sin(p.x * 2.6 + uTime * 0.95 + cos(p.y * 2.1 - uTime * 0.6));
        float w2 = sin(p.y * 3.1 - uTime * 0.78 + cos(p.x * 2.4 + uTime * 0.55));
        float w3 = sin((p.x - p.y) * 3.8 + uTime * 1.15);
        float rip = pow(clamp((w1 + w2 + w3) * 0.24 + 0.5, 0.0, 1.0), 2.8);
        float spot = exp(-pow((vW.x - 0.25) / 3.1, 2.0)) * exp(-pow((vW.z + 5.2) / 5.2, 2.0));
        float edge = smoothstep(0.0, 0.15, vUv.x) * smoothstep(0.0, 0.15, 1.0 - vUv.x) * smoothstep(0.0, 0.12, vUv.y) * smoothstep(0.0, 0.25, 1.0 - vUv.y);
        vec3 col = mix(vec3(0.08, 0.44, 0.62), vec3(0.72, 0.97, 1.0), rip);
        gl_FragColor = vec4(col * (0.16 + rip * 0.95) * spot * edge * 0.85, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
  });
  const waterSurf = mesh(new THREE.PlaneGeometry(11, 20), surfaceM, 0, 8.75, -10.8, { cast: false, receive: false });
  waterSurf.rotation.x = PI / 2; s.add(waterSurf);

  // sand that fades into the dark blue (front edge tucked cleanly inside the angled side panes), plus craggy rocks
  const sg = new THREE.PlaneGeometry(SX * 2, 40, 60, 120);
  sg.rotateX(-PI / 2);
  {
    const p = sg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const maxLocalZ = zFront(x) - 0.03 + 21; // keep sand strictly behind the angled side glass
      const z = Math.min(p.getZ(i), maxLocalZ);
      p.setZ(i, z);
      p.setY(i, Math.sin(x * 1.8 + Math.sin(z * 0.6) * 2) * 0.03 + Math.sin(x * 0.5 - z * 0.7) * 0.14);
    }
    sg.computeVertexNormals();
  }
  const sandM = addCaustics(photo('coast_sand_01', 6, 24, { color: 0x7c9ca8, roughness: 0.92 }), uTime, { strength: 0.78, scale: 0.85, color: 0x80eeff });
  s.add(mesh(sg, sandM, 0, PLAT, -21, { cast: false }));
  const rockM = addCaustics(photo('rock_boulder_dry', 2, 1, { color: 0x3a5666, roughness: 0.88, normalScale: new THREE.Vector2(1.75, 1.75) }), uTime, { strength: 0.68, scale: 0.95, color: 0x72e6ff });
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
  // every model load is tracked so the wall can wait for all of them (see modelsReady)
  const pendingLoads = [];
  const loadP = (loader, url, onLoad, _prog, onErr) => {
    pendingLoads.push(new Promise((res) => {
      loader.load(url, (g) => { try { onLoad(g); } catch (e) { console.warn('model', url, e); } res(); }, undefined, (e) => { try { onErr?.(e); } catch (_) {} res(); });
    }));
  };
  const pl = new GLTFLoader();
  loadP(pl, KELP_URL, (g) => {
    g.scene.updateMatrixWorld(true); let src = null; g.scene.traverse((o) => { if (o.isMesh && !src) src = o; }); if (!src) return;
    const geo = upright(src.geometry.clone().applyMatrix4(src.matrixWorld));
    const spots = plantSpots(34, 0.45);
    geo.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(spots.length).map(() => Math.random() * 6.3), 1));
    const m = new THREE.MeshStandardMaterial({ color: 0x3b6e3c, roughness: 0.72, side: THREE.DoubleSide, emissive: 0x0c2416, emissiveIntensity: 0.28 });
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
  loadP(pl, CORAL_URL, (g) => {
    g.scene.updateMatrixWorld(true);
    const grey = new THREE.Color(0x4b6a78);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geo = upright(o.geometry.clone().applyMatrix4(o.matrixWorld));
      const m = o.material.clone(); m.color.lerp(grey, 0.45).multiplyScalar(0.75); m.roughness = 0.85;
      placeAll(geo, m, plantSpots(4, 0.55), () => rnd(0.35, 0.85));
    });
  });

  // volumetric animated underwater light shafts (distinct silky diagonal crepuscular rays slicing down through dark water)
  const camPos = new THREE.Vector3(0.55, 1.05, 4.8);
  const makeShaftMat = (ph, strength, tint) => new THREE.ShaderMaterial({
    uniforms: { uTime, uPh: { value: ph }, uStr: { value: strength }, uCol: { value: new THREE.Color(tint) } },
    vertexShader: `
      varying vec2 vUv; varying vec3 vWN, vWPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        vWN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uTime, uPh, uStr;
      uniform vec3 uCol;
      varying vec2 vUv; varying vec3 vWN, vWPos;
      void main() {
        // fan outward softly as rays descend from overhead surface ripples
        float spread = mix(0.68, 1.32, 1.0 - vUv.y);
        float x = (vUv.x - 0.5) / spread;
        float env = exp(-x * x * 13.5);
        // distinct silky refracted shafts that slowly drift & shimmer
        float r1 = sin(x * 19.0 + uPh + uTime * 0.28) * 0.5 + 0.5;
        float r2 = sin(x * 37.0 - uPh * 1.9 - uTime * 0.19) * 0.5 + 0.5;
        float r3 = sin(x * 11.0 + uPh * 0.7 + uTime * 0.14) * 0.5 + 0.5;
        float ribbons = pow(r1 * 0.52 + r2 * 0.30 + r3 * 0.18, 2.35);
        float rays = 0.05 + 0.95 * ribbons;
        // bright & defined near upper water, softly diffusing down toward the seabed
        float vert = pow(smoothstep(0.02, 0.84, vUv.y), 1.15) * smoothstep(1.0, 0.90, vUv.y);
        vec3 V = normalize(cameraPosition - vWPos);
        float facing = pow(abs(dot(normalize(vWN), V)), 0.75);
        float breathe = 0.85 + 0.15 * sin(uTime * 0.45 + uPh);
        vec3 c = mix(uCol * vec3(0.45, 0.82, 1.0), uCol * vec3(1.12, 1.14, 1.1), vUv.y);
        gl_FragColor = vec4(c * env * rays * vert * facing * breathe * uStr, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
  });
  for (const [x, z, w, h, tilt, ph, str, tint] of [
    [-0.15, -2.9, 3.2, 9.0, 0.13, 0.4, 0.38, 0xa8f4ff],
    [1.15, -4.5, 3.4, 9.4, 0.15, 2.1, 0.40, 0x90eeff],
    [-1.65, -5.8, 3.5, 9.5, 0.11, 3.6, 0.34, 0x7ae2f8],
    [2.05, -7.8, 3.8, 9.8, 0.16, 4.9, 0.28, 0x62d2ee],
    [-0.4, -10.5, 4.8, 10.5, 0.12, 5.8, 0.24, 0x4bc0e0],
    [0.7, -13.5, 5.6, 11.0, 0.14, 1.3, 0.18, 0x3aacce],
  ]) {
    const o = mesh(new THREE.PlaneGeometry(w, h), makeShaftMat(ph, str, tint), x, 4.9, z, { cast: false, receive: false });
    o.rotation.y = Math.atan2(camPos.x - x, camPos.z - z);
    o.rotation.z = tilt;
    s.add(o);
  }

  // soft drifting plankton / marine snow motes catching the underwater light
  const SNOW = 540, snowP = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) snowP.set([(Math.random() - 0.5) * SX * 2, PLAT + Math.random() * 7.2, -1.3 - Math.random() * 12], i * 3);
  const snowG = new THREE.BufferGeometry(); snowG.setAttribute('position', new THREE.BufferAttribute(snowP, 3));
  const snow = new THREE.Points(snowG, new THREE.PointsMaterial({
    map: X.glow(), color: 0xa4ecff, size: 0.052, transparent: true, opacity: 0.42,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  snow.frustumCulled = false; s.add(snow);

  // ── light ───────────────────────────────────────────────
  // primary overhead aquarium bay spotlight: angled slightly for sculptural rock & fish shadows
  const sun = new THREE.SpotLight(0xaef2ff, 5.4, 30, 0.52, 0.85, 0.35);
  sun.position.set(0.85, 16.5, -4.6); sun.target.position.set(-0.15, 0, -4.4);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.radius = 3;
  sun.shadow.camera.near = 6; sun.shadow.camera.far = 24;
  s.add(sun, sun.target);
  // cool deep oceanic rim light from behind-above so fish and rock ridges separate from the dark water
  const rim = new THREE.DirectionalLight(0x2a88b4, 0.62);
  rim.position.set(-2.2, 9.5, -14); s.add(rim);
  // main illumination of the dark viewing hall: cool cyan-blue glow spilling out through the glass
  const out = new THREE.RectAreaLight(0x3cb8e8, 5.6, CX * 2, 5.2);
  out.position.set(0, PLAT + 2.5, -0.95); out.lookAt(0, PLAT + 1.8, 5); s.add(out);
  // dimmed after-hours ceiling accents in the viewing hall (subtle kiss on stanchions/platform edge)
  for (const x of [-2.3, 0, 2.3]) {
    const sp = new THREE.SpotLight(0x6ab4d4, 0.42, 13, 0.28, 0.95, 1.5);
    sp.position.set(x, CEIL - 0.05, 0.4); sp.target.position.set(x * 1.1, 0, 0.3);
    s.add(sp, sp.target);
  }
  // low nocturnal ambient fill so shadows stay rich deep ocean blue instead of flat grey
  s.add(new THREE.HemisphereLight(0x2c7d9e, 0x030a12, 0.3));
  // subtle warm underwater glow that follows the 12 orange hero fish (brightens gently when a hand gathers them)
  const heroLight = new THREE.PointLight(0xff9438, 0.4, 4.8, 1.8);
  heroLight.position.set(0, 1.8, -2.5); s.add(heroLight);
  // faint interactive refraction shimmer on the glass where the hand approaches
  const handGlowM = new THREE.SpriteMaterial({ map: X.glow(), color: 0xffb466, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const handGlow = new THREE.Sprite(handGlowM);
  handGlow.scale.set(1.7, 1.3, 1); handGlow.position.set(0, PLAT + 1.25, -1.04); s.add(handGlow);

  // ── fish (added once the model arrives) ────────────────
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
  const bubbles = new THREE.Points(bubG, new THREE.PointsMaterial({ map: X.glow(), color: 0xd8f8ff, size: 0.09, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
  bubbles.frustumCulled = false; s.add(bubbles);
  let bubI = 0;
  const bubble = (at, spread) => { const i = bubI++ % BUB; bubP.set([at.x + (Math.random() - 0.5) * spread, at.y + (Math.random() - 0.5) * spread, at.z + (Math.random() - 0.5) * spread], i * 3); bubV[i] = 0.5 + Math.random() * 0.8; };
  const drops = [];
  let drop = null;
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
  // each capsule: someone leaves elsewhere in the building, and exactly three people leave the tank hall,
  // so the busy hall (12 people) is empty after four capsules
  ctx.bus?.addEventListener('capsule', (e) => {
    drops.push(e.detail.color);
    const aqBefore = ctx._vPool.filter((v) => v.room === 'aq' && v.departed).length;
    ctx.dismissVisitor();
    const aqTaken = ctx._vPool.filter((v) => v.room === 'aq' && v.departed).length - aqBefore;
    for (let k = aqTaken; k < 3; k++) {
      const left = ctx._vPool.filter((v) => v.room === 'aq' && !v.departed);
      if (!left.length) break;
      const seen = left.filter((v) => v.isVisible());
      const pick = (seen.length ? seen : left)[Math.floor(Math.random() * (seen.length ? seen.length : left.length))];
      pick.departed = true; pick.depart();
    }
  });
  const fishInfo = {};
  loadP(new GLTFLoader(), FISH_URL, (gltf) => {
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
    // true warm golden-amber koi orange (avoids magenta shift under cool blue lighting)
    heroes = mk(FISH, (m) => { m.color = new THREE.Color(1.0, 0.62, 0.08); m.emissive = new THREE.Color(0xff7d12); m.emissiveMap = m.map; m.emissiveIntensity = 0.72; m.roughness = 0.36; m.metalness = 0.08; }, 0.07, 9);
    school = mk(NB, (m) => { m.color = new THREE.Color(0.76, 0.88, 0.98); m.metalness = 0.55; m.roughness = 0.25; m.emissive = new THREE.Color(0x123244); m.emissiveIntensity = 0.35; }, 0.08, 15);
    big = mk(cruisers.length, (m) => { m.color = new THREE.Color(0.55, 0.68, 0.78); m.roughness = 0.45; }, 0.05, 3);
    strayIM = mk(NS, (m) => { m.color = new THREE.Color(1, 1, 1); m.metalness = 0.15; m.roughness = 0.42; m.emissive = new THREE.Color(0x162c38); m.emissiveIntensity = 0.38; }, 0.07, 11);
    const pal = [0xf2c640, 0xd8eaf4, 0x9ec0d4, 0x4e86d0, 0xd8743a, 0x7ec8bc, 0xe8d8a8];
    strays.forEach((f, i) => strayIM.setColorAt(i, new THREE.Color(pal[i % pal.length])));
    strayIM.instanceColor.needsUpdate = true;
    school.visible = false; big.visible = false; strayIM.visible = false;
    newIM = mk(NEW_MAX, (m) => { m.color = new THREE.Color(1, 1, 1); m.metalness = 0.12; m.roughness = 0.38; m.emissive = new THREE.Color(0x323232); m.emissiveIntensity = 0.7; }, 0.07, 10);
    for (let i = 0; i < NEW_MAX; i++) newIM.setColorAt(i, new THREE.Color(1, 1, 1));
    newIM.count = 0;
    fishInfo.loaded = true;
  }, undefined, (e) => { fishInfo.error = String(e); });

  // ── ambient life up top: never reacts to the sensors ──
  // manta rays: Quaternius models (CC0) via poly.pizza, with their own swim animations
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
  loadP(gl, MANTA_URL, (g) => {
    addSwimmer(g, 2.6, loop(-1.0, 7.6, -7.5, 4.0, 2.2, -0.06, 2.0, 0.5), 0.5, new THREE.Color(0.85, 0.9, 1));
    addSwimmer(g, 2.0, loop(2.0, 5.8, -13, 5.0, 2.6, 0.05, 4.2, 0.4), 0.6, new THREE.Color(0.85, 0.9, 1));
  });

  // jellyfish: translucent softly lit bells that pulse and drift upward in the dark upper water
  const JELLY = 8, TENT = 10, TSEG = 14;
  const bellProfile = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * PI / 2; bellProfile.push(new THREE.Vector2(Math.sin(a) * 0.5, Math.cos(a) * 0.42 - 0.05 * Math.sin(a * 2))); }
  const bellG = new THREE.LatheGeometry(bellProfile, 40);
  const bellM = new THREE.MeshStandardMaterial({ color: 0xbce6ff, emissive: 0x52bce8, emissiveIntensity: 0.65, transparent: true, opacity: 0.36, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false });
  const coreM = new THREE.MeshBasicMaterial({ color: 0xffe4c4, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending });
  const tentM = new THREE.LineBasicMaterial({ color: 0x8cd8f5, transparent: true, opacity: 0.42, depthWrite: false });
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
        `gl_FragColor.rgb *= 0.5;
        vec3 vDir = normalize(vViewPosition);
        float ndv = clamp(abs(dot(normalize(normal), vDir)), 0.0, 1.0);
        float rimAmt = pow(1.0 - ndv, 2.35);
        gl_FragColor.rgb += vec3(0.20, 0.62, 0.90) * rimAmt * ${rim.toFixed(3)};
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
  pendingLoads.push(Promise.all([
    loadRB('Female_Adult_01.low.glb'),
    loadRB('Female_Adult_04.low.glb'),
    loadRB('Male_Adult_01.low.glb'),
    loadRB('Male_Adult_05.low.glb'),
    loadRB('animations/rocketbox-anims-female.glb'),
    loadRB('animations/rocketbox-anims-male.glb'),
    loadRB('Female_Adult_02.low.glb'),
    loadRB('Female_Adult_03.low.glb'),
    loadRB('Male_Adult_02.low.glb'),
    loadRB('Male_Adult_03.low.glb'),
  ]).then(([f1, f4, m1, m5, fa, ma, f2, f3, m2, m3]) => {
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
      // a busy evening at first: more people already at the glass, so the empty hall later reads as empty
      { src: f2.scene, set: fSet, scale: 0.96, shade: 0x0a131c, rim: 0.10, cruise: 0.6, init: { state: 'gaze', x: 0.6, z: -0.05, yaw: PI * 1.04, timer: 7.0, stopsLeft: 2, entrySide: 1 } },
      { src: m2.scene, set: mSet, scale: 1.0, shade: 0x09121a, rim: 0.10, cruise: 0.62, init: { state: 'gaze', x: 2.75, z: 0.25, yaw: PI * 1.1, timer: 4.0, stopsLeft: 1, entrySide: 1 } },
      { src: f3.scene, set: fSet, scale: 0.94, shade: 0x0b141d, rim: 0.095, cruise: 0.66, init: { state: 'gaze', x: -2.9, z: 0.3, yaw: PI * 0.88, timer: 9.0, stopsLeft: 2, entrySide: -1 } },
      { src: m3.scene, set: mSet, scale: 1.02, shade: 0x0a1219, rim: 0.10, cruise: 0.58, init: { state: 'gaze', x: -0.55, z: 0.55, yaw: PI * 0.98, timer: 6.0, stopsLeft: 1, entrySide: -1 } },
      { src: f1.scene, set: fSet, scale: 0.93, shade: 0x08101a, rim: 0.09, cruise: 0.64, init: { state: 'walk', x: -4.6, z: 1.7, yaw: PI * 0.5, dst: { x: -2.0, z: 0.7, stop: true }, stopsLeft: 2, entrySide: -1 } },
      { src: m1.scene, set: mSet, scale: 1.03, shade: 0x0a131b, rim: 0.10, cruise: 0.6, init: { state: 'gaze', x: 1.25, z: 0.85, yaw: PI * 0.95, timer: 11.0, stopsLeft: 2, entrySide: 1 } },
      { src: f4.scene, set: fSet, scale: 0.97, shade: 0x09111a, rim: 0.095, cruise: 0.62, init: { state: 'wait', timer: 9.0 } },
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
      ctx.registerVisitor?.({
        room: 'aq',
        departed: false,
        isVisible: () => v.state !== 'wait' && v.state !== 'gone',
        depart: () => {
          v.departed = true;
          if (v.state === 'gone') return;
        if (v.state === 'wait') { v.state = 'gone'; v.wrap.visible = false; }
          else sendExit(v);
        },
      });
    }
    visitorInfo.loaded = visitors.length;
  }).catch((e) => { visitorInfo.error = String(e); }));

  const target = new THREE.Vector3(), des = new THREE.Vector3(), push = new THREE.Vector3(), dummy = new THREE.Object3D(), m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), p = new THREE.Vector3(), heroMid = new THREE.Vector3();
  let lastSeen = -99, hadTarget = false, wasGathering = false, handGlowAmt = 0;

  const camera = cctvCam(60, camPos.toArray(), [0, 2.85, -2.5], { zoom: 57, zoomLook: [0.1, 2.0, -2.0] });

  // ── cursor and food from the page (software → fish) ──
  // The page passes the pointer in the tile's own -1..1 coordinates; we cast it onto a plane just behind the glass.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const glassPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 2.0);      // z = -2.0
  const curP = new THREE.Vector3(), foodC = new THREE.Vector3();
  let curOn = false, curSeen = -99;
  const toTank = (x, y, out) => {
    ndc.set(x, y); ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(glassPlane, out)) return false;
    out.x = THREE.MathUtils.clamp(out.x, -3.2, 3.2);
    out.y = THREE.MathUtils.clamp(out.y, BY0 + 0.25, BY1 - 0.3);
    return true;
  };
  // food: small sinking flakes, eaten when an orange fish reaches them
  const FOOD_MAX = 60, FOOD_DELAY = 0.7;
  const flakeM = new THREE.MeshStandardMaterial({ color: 0xc8925a, roughness: 0.8, emissive: 0x3a2410, emissiveIntensity: 0.6 });
  const flakeIM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.045, 0), flakeM, FOOD_MAX);
  flakeIM.frustumCulled = false; flakeIM.count = 0; s.add(flakeIM);
  const flakes = [];
  let nowT = 0;   // the scene clock, as last seen by update()
  let foodAt = -99;


  return {
    scene: s, camera, modelsReady: () => Promise.all(pendingLoads), exposure: 1.08, fishInfo, bloom: 0.48, clean: 1, vignette: 1.45,
    update(dt, t, inp, focused) {
      dt = Math.min(dt, 0.05);
      nowT = t;
      uTime.value = t;
      // subtle water-surface wave modulation on overhead light and tank spill into the hall
      const shimmer = 1 + 0.05 * Math.sin(t * 1.15) + 0.03 * Math.sin(t * 2.63);
      sun.intensity = 5.4 * shimmer;
      out.intensity = 5.6 * (0.96 + 0.04 * Math.sin(t * 0.85 + 1.1));

      // sensors → a point at the centre pane at eye height, left to right seen from the hall
      let sum = 0, n = 0;
      inp.ir.forEach((v, i) => { if (v) { sum += i; n++; } });
      if (n) { target.set(-1.9 + (sum / n) / 3 * 3.8, PLAT + 1.25, -1.7); lastSeen = t; hadTarget = true; }
      const gathering = n > 0;
      const scattering = !gathering && hadTarget && t - lastSeen < 1.1;
      // food: flakes sink and sway; the fish come for them shortly after they land in the water
      for (let i = flakes.length - 1; i >= 0; i--) {
        const k = flakes[i];
        k.v.y = Math.max(k.v.y - dt * 0.6, -0.16); k.v.x *= 1 - dt * 1.5; k.v.z *= 1 - dt * 1.5;
        k.p.addScaledVector(k.v, dt); k.p.x += Math.sin(t * 2 + k.ph) * dt * 0.05;
        if (k.p.y < PLAT + 0.08) { k.p.y = PLAT + 0.08; k.v.set(0, 0, 0); }
        k.life -= dt;
        if (k.life <= 0) flakes.splice(i, 1);
      }
      const feeding = !gathering && flakes.length > 0 && t - foodAt > FOOD_DELAY;
      if (feeding) { foodC.set(0, 0, 0); flakes.forEach((k) => foodC.add(k.p)); foodC.multiplyScalar(1 / flakes.length); }
      const mode = gathering ? 'hand' : feeding ? 'food' : curOn ? 'cursor' : null;
      // hand just left: give every fish a new spot somewhere in the tank, so after the scatter they spread out
      if (wasGathering && !mode) fishes.forEach(newWander);
      wasGathering = !!mode;

      // Each fish swims forward along its own heading and can only turn so fast, banking into the turn,
      // so it changes direction in an arc instead of spinning on the spot.
      for (const f of fishes) {
        let speed = f.cruise, turn = 1.3;
        if (mode === 'hand') {
          // dart to the glass above the hand almost at once, then circle the spot
          push.copy(target).add(f.off).sub(f.pos);
          const d = push.length();
          if (d > 0.7) { des.copy(push); speed = 4.2; turn = 6.0; }
          else { des.set(-push.z, 0, push.x).addScaledVector(push, 1.2); speed = 1.1; turn = 3.5; }
        } else if (mode === 'food') {
          // swim to the nearest flake and eat it
          let best = null, bd = 1e9;
          for (const k of flakes) { const d2 = k.p.distanceToSquared(f.pos); if (d2 < bd) { bd = d2; best = k; } }
          push.copy(best ? best.p : foodC).sub(f.pos);
          const d = push.length();
          if (d < 0.22 && best) { best.life = 0; }
          if (d > 0.5) { des.copy(push); speed = 3.0; turn = 5.0; }
          else { des.copy(push).addScaledVector(f.off, 0.4); speed = 1.2; turn = 4.0; }
        } else if (mode === 'cursor') {
          // follow the cursor loosely, a little behind it, and drift around it when it stops
          push.copy(curP).addScaledVector(f.off, 0.8).sub(f.pos);
          const d = push.length();
          if (d > 0.8) { des.copy(push); speed = 1.9; turn = 3.2; }
          else { des.set(-push.z, 0, push.x).addScaledVector(push, 1.0); speed = 0.7; turn = 2.4; }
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
        f.speed += (target_speed - f.speed) * (1 - Math.exp(-dt * (mode === 'hand' || mode === 'food' || scattering ? 7 : mode ? 3 : 1.8)));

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
        heroMid.set(0, 0, 0);
        fishes.forEach((f, i) => {
          heroMid.add(f.pos);
          heroes.setMatrixAt(i, m4.compose(f.pos, f.q, sc.setScalar(f.len)));
        });
        heroMid.multiplyScalar(1 / FISH);
        heroLight.position.lerp(heroMid, 1 - Math.exp(-dt * 4));
        const wantHeroI = gathering ? 2.1 : 0.45;
        heroLight.intensity += (wantHeroI - heroLight.intensity) * (1 - Math.exp(-dt * 4));
        heroes.instanceMatrix.needsUpdate = true;
      }
      for (let i = flakes.length - 1; i >= 0; i--) if (flakes[i].life <= 0) flakes.splice(i, 1);
      flakes.forEach((k, i) => { dummy.position.copy(k.p); dummy.rotation.set(t + k.ph, k.ph, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); flakeIM.setMatrixAt(i, dummy.matrix); });
      flakeIM.count = flakes.length; flakeIM.instanceMatrix.needsUpdate = true;
      handGlowAmt += ((gathering ? 1 : 0) - handGlowAmt) * (1 - Math.exp(-dt * (gathering ? 5 : 2.5)));
      handGlow.position.x += (target.x - handGlow.position.x) * (1 - Math.exp(-dt * 8));
      handGlowM.opacity = handGlowAmt * (0.2 + 0.04 * Math.sin(t * 3.1));
      handGlow.scale.set(1.5 + 0.25 * handGlowAmt, 1.15 + 0.2 * handGlowAmt, 1);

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
                if (v.departed) { v.state = 'gone'; v.wrap.visible = false; continue; }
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
    // pointer over the tank tile, in the tile's -1..1 coordinates (y up); null when it leaves
    setPointer(x, y) {
      if (x === null) { curOn = false; return; }
      if (toTank(x, y, curP)) { curOn = true; curSeen = nowT; }
    },
    // a click: drop a pinch of food there. Returns 0..3, the lamp sensor under that spot.
    dropFood(x, y) {
      if (!toTank(x, y, p)) return -1;
      const at = p.clone(); at.y = Math.min(BY1 - 0.2, at.y + 0.35);
      for (let i = 0; i < 14 && flakes.length < FOOD_MAX; i++) {
        flakes.push({ p: at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, Math.random() * 0.1, (Math.random() - 0.5) * 0.2)),
          v: new THREE.Vector3((Math.random() - 0.5) * 0.4, -0.05, (Math.random() - 0.5) * 0.2), ph: Math.random() * 6.3, life: 14 });
      }
      foodAt = nowT;
      return Math.max(0, Math.min(3, Math.round((p.x + 1.9) / 3.8 * 3)));
    },
  };
}
