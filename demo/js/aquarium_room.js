// gwidam-v2 live feed (11F-C): a gallery-grade rimless aquascape tank on a walnut-and-marble plinth
// in a quiet architectural lobby after hours. Uses real photo-scanned 3D models (Khronos BarramundiFish,
// Poly Haven lobby furniture, potted plants, and aquatic ferns) and Poly Haven 1K PBR textures.
// Starts with 0 fish; each 뽑기 capsule drops one in (up to 12, as on the lamp). Same API as aquarium.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import * as X from './tex.js?v=3';
import { mat, box, mesh, newScene, cctvCam } from './rooms.js?v=10';

const PI = Math.PI;
const TW = 1.82, TH = 0.86, TD = 0.62;                 // rimless tank outer size, m
const PLINTH_H = 0.84;                                 // walnut & marble stand height
const C = new THREE.Vector3(0, PLINTH_H + TH / 2, -1.55); // centered hero tank
const BX = TW / 2 - 0.12, BY0 = -TH / 2 + 0.22, BY1 = TH / 2 - 0.13, BZ = TD / 2 - 0.11;
const FISH = 12;                                       // as on the lamp

const FISH_URL = 'https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/BarramundiFish/glTF-Binary/BarramundiFish.glb';
const PH_MODEL = (n) => `https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/${n}/${n}_1k.gltf`;
const PH_TEX = (n, m) => `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${n}/${n}_${m}_1k.jpg`;

// ── real photo-scanned PBR surfaces (Poly Haven, CC0) ──
const texLoader = new THREE.TextureLoader();
const phCache = new Map();
function photo(name, rx, ry, o = {}) {
  const load = (m, srgb) => {
    const key = name + '_' + m;
    if (!phCache.has(key)) {
      const t = texLoader.load(PH_TEX(name, m));
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      phCache.set(key, t);
    }
    const c = phCache.get(key).clone();
    c.repeat.set(rx, ry);
    return c;
  };
  return new THREE.MeshStandardMaterial({
    map: load('diff', true),
    normalMap: load('nor_gl', false),
    roughnessMap: load('rough', false),
    ...o,
  });
}

// ── world-space animated underwater caustics injected into standard PBR materials ──
function addCaustics(material, uTime, { strength = 0.72, scale = 3.2, color = 0x7ceeff } = {}) {
  const col = new THREE.Color(color);
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uCausTime = uTime;
    sh.uniforms.uCausCol = { value: col };
    sh.uniforms.uCausStr = { value: strength };
    sh.uniforms.uCausScale = { value: scale };
    sh.uniforms.uCausCenter = { value: C };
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
      uniform float uCausTime, uCausStr, uCausScale;
      uniform vec3 uCausCol, uCausCenter;
      varying vec3 vCausWPos, vCausWNorm;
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
        float up = pow(max(dot(wn, normalize(vec3(0.06, 1.0, 0.04))), 0.0), 1.25);
        vec3 rel = vCausWPos - uCausCenter;
        vec2 cp = (rel.xz - rel.y * vec2(0.08, -0.04)) * uCausScale * 0.45;
        float ct = uCausTime * 0.48;
        float cR = causWeb(cp + vec2(0.006, 0.0), ct);
        float cG = causWeb(cp, ct);
        float cB = causWeb(cp - vec2(0.006, 0.004), ct);
        vec3 caus = vec3(cR * 0.84, cG, cB * 1.15) * uCausCol;
        float beam = exp(-pow(rel.x / 1.05, 2.0)) * exp(-pow(rel.z / 0.48, 2.0));
        gl_FragColor.rgb += caus * up * beam * uCausStr;
      }
      #include <dithering_fragment>`
    );
  };
  material.customProgramCacheKey = () => `tank_caus_${strength}_${scale}`;
  return material;
}

// ── organic displaced aquascape stone geometry ──
function aquascapeRockGeo(r, seed) {
  const g = new THREE.SphereGeometry(r, 40, 26);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const k = 1
      + 0.26 * Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.5 + seed * 1.4)
      + 0.14 * Math.sin(v.z * 6.5 + v.x * 4.8 + seed * 2.1)
      + 0.08 * Math.abs(Math.sin(v.y * 11 + v.z * 9 + seed))
      + 0.04 * Math.sin(v.x * 19 + v.z * 17 + seed * 3.2);
    p.setXYZ(i, v.x * r * k * 1.18, Math.max(v.y, -0.28) * r * k * 0.72, v.z * r * k * 0.92);
  }
  g.computeVertexNormals();
  return g;
}

// ── low-iron rimless glass shader (clear straight-on, crisp aqua Fresnel edges + specular) ──
function makeLowIronGlassMat() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTint: { value: new THREE.Color(0x9ce8ff) },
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
      uniform vec3 uTint;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vPosW);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 3.0);
        vec3 L1 = normalize(vec3(0.3, 0.9, 0.4));
        vec3 L2 = normalize(vec3(-0.6, 0.5, 0.6));
        float spec = pow(max(dot(N, normalize(L1 + V)), 0.0), 96.0) * 0.95
                   + pow(max(dot(N, normalize(L2 + V)), 0.0), 48.0) * 0.35;
        vec3 col = mix(uTint * 0.6, vec3(0.86, 0.98, 1.0), fres) + vec3(0.92, 0.98, 1.0) * spec;
        float alpha = clamp(0.025 + fres * 0.34 + spec * 0.55, 0.0, 0.72);
        gl_FragColor = vec4(col, alpha);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}

// ── tail-wag vertex shader for BarramundiFish (nose +z, tail -z, length 1) ──
function wag(m, uTime, amp, freq) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'attribute float aPh;\nuniform float uTime;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float tw = smoothstep(0.15, -0.5, transformed.z);
      transformed.x += sin(uTime * ${freq.toFixed(2)} + aPh - transformed.z * 6.0) * ${amp.toFixed(3)} * tw;`
    );
  };
  m.customProgramCacheKey = () => 'room_wag_' + amp + '_' + freq;
  return m;
}

// ── helper: fit an external GLTF model cleanly to a target height, resting on y = 0 ──
function fitModelHeight(root, targetH) {
  root.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(root);
  const sz = b.getSize(new THREE.Vector3());
  const ctr = b.getCenter(new THREE.Vector3());
  const sc = targetH / Math.max(0.001, sz.y);
  root.scale.setScalar(sc);
  root.position.set(-ctr.x * sc, -b.min.y * sc, -ctr.z * sc);
  const wrap = new THREE.Group();
  wrap.add(root);
  return wrap;
}

export function createTankRoom(ctx) {
  const s = newScene(ctx, 0x060a0e, 0.045, 0.22);
  const uTime = { value: 0 };

  // ── 1. ARCHITECTURAL LOBBY SHELL (cohesive with 10F lobby, spacious & refined) ──
  const RW = 8.4, RD = 7.4, RH = 3.6;

  // Polished dark concrete/terrazzo floor with subtle planar reflection of the glowing tank
  const floorM = photo('concrete_floor_worn_001', 4, 4, {
    color: 0x3b4146, roughness: 0.42, metalness: 0.08,
    normalScale: new THREE.Vector2(0.45, 0.45), transparent: true, opacity: 0.72,
  });
  const refl = new Reflector(new THREE.PlaneGeometry(RW, RD), {
    textureWidth: 256, textureHeight: 256, color: 0x455866,
  });
  refl.rotation.x = -PI / 2;
  refl.position.set(0, 0.001, 0.3);
  s.add(refl);
  const floorMesh = mesh(new THREE.PlaneGeometry(RW, RD), floorM, 0, 0.003, 0.3, { cast: false, receive: true });
  floorMesh.rotation.x = -PI / 2;
  s.add(floorMesh);

  // Lobby walls & ceiling with real Poly Haven PBR materials
  const wallM = photo('plastered_wall_04', 4, 2, { color: 0x464b4e, roughness: 0.82 });
  const darkWallM = photo('plastered_wall_04', 3, 2, { color: 0x1e2429, roughness: 0.85 });
  const walnutM = photo('dark_wood', 2, 2, { color: 0x6f503a, roughness: 0.52, normalScale: new THREE.Vector2(0.75, 0.75) });
  const oakM = photo('oak_veneer_01', 2, 2, { color: 0x9b7652, roughness: 0.54, normalScale: new THREE.Vector2(0.65, 0.65) });
  const marbleM = photo('marble_01', 2, 1, { color: 0xd0d4d8, roughness: 0.24, normalScale: new THREE.Vector2(0.35, 0.35) });
  const bronzeM = new THREE.MeshStandardMaterial({ color: 0x3a3228, roughness: 0.35, metalness: 0.78 });
  const brassM = new THREE.MeshStandardMaterial({ color: 0xb08d57, roughness: 0.3, metalness: 0.82 });
  const darkMetalM = new THREE.MeshStandardMaterial({ color: 0x16191d, roughness: 0.38, metalness: 0.75 });

  // Back wall (z = -3.1), side walls (x = ±4.2), front wall behind camera (z = 4.0), ceiling (y = 3.6)
  const backZ = -3.1;
  s.add(box(RW, RH, 0.14, wallM, 0, RH / 2, backZ, { cast: false }));
  s.add(box(0.14, RH, RD, wallM, -RW / 2, RH / 2, 0.3, { cast: false }));
  s.add(box(0.14, RH, RD, wallM, RW / 2, RH / 2, 0.3, { cast: false }));
  s.add(box(RW, RH, 0.14, darkWallM, 0, RH / 2, 4.0, { cast: false }));
  s.add(box(RW, 0.14, RD, darkWallM, 0, RH, 0.3, { cast: false }));

  // Architectural feature wall behind the tank: dark stone recessed niche + flanking vertical walnut slats
  s.add(box(2.8, RH - 0.1, 0.18, darkWallM, 0, RH / 2, backZ + 0.12, { cast: false }));
  // Brass reveal trim framing the central alcove
  for (const sx of [-1.42, 1.42]) {
    s.add(box(0.028, RH - 0.16, 0.22, brassM, sx, RH / 2, backZ + 0.14, { cast: false }));
  }
  // Vertical architectural timber slats on left & right wings of the lobby back wall
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      const x = side * (1.62 + i * 0.19);
      if (Math.abs(x) < RW / 2 - 0.2) {
        s.add(box(0.075, RH - 0.12, 0.08, walnutM, x, RH / 2, backZ + 0.1, { cast: false }));
      }
    }
  }
  // Structural lobby pilasters & dark bronze baseboards
  for (const sx of [-3.95, 3.95]) {
    s.add(box(0.36, RH, 0.42, darkWallM, sx, RH / 2, backZ + 0.25, { cast: false }));
    s.add(box(0.38, 0.12, 0.44, bronzeM, sx, 0.06, backZ + 0.25, { cast: false }));
  }
  s.add(box(RW, 0.11, 0.04, bronzeM, 0, 0.055, backZ + 0.09, { cast: false }));
  s.add(box(0.04, 0.11, RD, bronzeM, -RW / 2 + 0.09, 0.055, 0.3, { cast: false }));
  s.add(box(0.04, 0.11, RD, bronzeM, RW / 2 - 0.09, 0.055, 0.3, { cast: false }));

  // Subtle architectural glass lobby transom / corridor window on the right wall (depth cue)
  const lobbyGlassFrameX = RW / 2 - 0.11;
  s.add(box(0.06, 2.35, 2.4, darkMetalM, lobbyGlassFrameX, 1.55, -0.6, { cast: false }));
  const corridorGlow = mesh(
    new THREE.PlaneGeometry(2.2, 2.18),
    new THREE.MeshBasicMaterial({ map: X.vGradient('lobbywin', '#1b2630', '#0a1016') }),
    lobbyGlassFrameX - 0.04, 1.55, -0.6, { cast: false, receive: false }
  );
  corridorGlow.rotation.y = -PI / 2;
  s.add(corridorGlow);
  // Thin mullion bars across the lobby glass partition
  for (const dz of [-0.6, 0.6]) s.add(box(0.08, 2.25, 0.04, darkMetalM, lobbyGlassFrameX - 0.02, 1.55, -0.6 + dz, { cast: false }));

  // Architectural ceiling timber baffles
  for (let z = -2.4; z <= 2.4; z += 0.72) {
    s.add(box(RW - 0.4, 0.12, 0.06, walnutM, 0, RH - 0.12, z, { cast: false }));
  }

  // Subtle lobby accent rug under the seating/tank foreground
  const rugM = photo('plastered_wall_04', 4, 3, { color: 0x262a2e, roughness: 0.96 });
  s.add(box(3.4, 0.012, 2.2, rugM, -1.65, 0.009, 0.35, { cast: false }));

  // Minimalist architectural wall sconces flanking the central alcove
  const sconceGlowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.85, 1.2) });
  for (const sx of [-1.72, 1.72]) {
    s.add(box(0.05, 0.46, 0.06, brassM, sx, 2.05, backZ + 0.18, { cast: false }));
    s.add(box(0.025, 0.40, 0.02, sconceGlowM, sx, 2.05, backZ + 0.215, { cast: false, receive: false }));
  }

  // ── 2. BESPOKE AQUARIUM PLINTH / STAND (walnut fluted cabinet + honed marble top) ──
  const standW = TW + 0.26, standD = TD + 0.16;
  // Recessed dark plinth kick-base
  s.add(box(standW - 0.12, 0.10, standD - 0.10, darkMetalM, C.x, 0.05, C.z));
  // Main walnut cabinet body
  s.add(box(standW, PLINTH_H - 0.15, standD, walnutM, C.x, 0.10 + (PLINTH_H - 0.15) / 2, C.z));
  // Subtle vertical fluting ribs across the front of the stand
  const nRibs = 22;
  for (let i = 0; i < nRibs; i++) {
    const rx = C.x - (standW / 2 - 0.06) + (i / (nRibs - 1)) * (standW - 0.12);
    s.add(box(0.022, PLINTH_H - 0.17, 0.018, oakM, rx, 0.10 + (PLINTH_H - 0.15) / 2, C.z + standD / 2 + 0.008, { cast: false }));
  }
  // Thin brass horizontal inlay line & honed marble countertop slab
  s.add(box(standW + 0.01, 0.012, standD + 0.01, brassM, C.x, PLINTH_H - 0.052, C.z, { cast: false }));
  s.add(box(standW + 0.04, 0.046, standD + 0.04, marbleM, C.x, PLINTH_H - 0.023, C.z));
  // Thin dark neoprene leveling mat directly under the rimless tank
  s.add(box(TW + 0.008, 0.008, TD + 0.008, darkMetalM, C.x, PLINTH_H + 0.004, C.z, { cast: false }));

  // ── 3. RIMLESS LOW-IRON GLASS TANK & SUSPENDED ADA-STYLE LIGHT BAR ──
  const tankBotY = PLINTH_H + 0.008;
  const tankTopY = tankBotY + TH;

  // Frosted luminous cerulean-teal back glass (serene gallery aquarium backdrop)
  const backPanel = mesh(
    new THREE.PlaneGeometry(TW - 0.012, TH - 0.012),
    new THREE.MeshBasicMaterial({
      map: X.vGradient('aqroom_back', '#227292', '#071c2c'),
      color: new THREE.Color(0.85, 0.96, 1.0),
    }),
    C.x, C.y, C.z - TD / 2 + 0.008, { cast: false, receive: false }
  );
  s.add(backPanel);

  // Subtle tinted water volume (BackSide box so interior feels immersed in clear teal water)
  const waterVol = mesh(
    new THREE.BoxGeometry(TW - 0.016, TH - 0.075, TD - 0.016),
    new THREE.MeshStandardMaterial({
      color: 0x1f6e8f, transparent: true, opacity: 0.16, roughness: 0.12,
      side: THREE.BackSide, depthWrite: false,
    }),
    C.x, C.y - 0.032, C.z, { cast: false, receive: false }
  );
  s.add(waterVol);

  // Ultra-thin clear silicone corner seams & polished glass bevel rim (no clunky black plastic frame!)
  const seamM = new THREE.MeshStandardMaterial({
    color: 0x8fd6e8, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.1, depthWrite: false,
  });
  for (const sx of [-TW / 2, TW / 2]) for (const sz of [-TD / 2, TD / 2]) {
    s.add(box(0.006, TH, 0.006, seamM, C.x + sx, C.y, C.z + sz, { cast: false, receive: false }));
  }
  for (const sz of [-TD / 2, TD / 2]) s.add(box(TW, 0.006, 0.006, seamM, C.x, tankTopY, C.z + sz, { cast: false, receive: false }));
  for (const sx of [-TW / 2, TW / 2]) s.add(box(0.006, 0.006, TD, seamM, C.x + sx, tankTopY, C.z, { cast: false, receive: false }));

  // Low-iron glass front & side panes with Fresnel reflections
  const glassM = makeLowIronGlassMat();
  const glassBox = mesh(new THREE.BoxGeometry(TW, TH, TD), glassM, C.x, C.y, C.z, { cast: false, receive: false });
  glassBox.renderOrder = 8;
  s.add(glassBox);

  // Sleek suspended anodized-aluminum LED light bar on two thin steel wires
  const barY = tankTopY + 0.24;
  s.add(box(TW - 0.18, 0.026, 0.11, darkMetalM, C.x, barY, C.z, { cast: false }));
  s.add(box(TW - 0.22, 0.008, 0.065, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.75, 2.95) }), C.x, barY - 0.014, C.z, { cast: false, receive: false }));
  const wireM = new THREE.MeshStandardMaterial({ color: 0x778088, metalness: 0.9, roughness: 0.25 });
  for (const sx of [-TW * 0.34, TW * 0.34]) {
    const wireLen = RH - barY;
    s.add(mesh(new THREE.CylinderGeometry(0.0022, 0.0022, wireLen, 6), wireM, C.x + sx, barY + wireLen / 2, C.z, { cast: false, receive: false }));
  }

  // ── 4. SCULPTED AQUASCAPE INTERIOR (PBR sand + caustics, Iwagumi rocks, driftwood, real 3D ferns) ──
  const sandY = tankBotY + 0.055;
  const sandGeo = new THREE.PlaneGeometry(TW - 0.024, TD - 0.024, 36, 16);
  sandGeo.rotateX(-PI / 2);
  {
    const p = sandGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      // Natural slope rising toward the back and slightly higher on the left rock mound
      const slope = (-z / TD + 0.5) * 0.075 + Math.exp(-Math.pow((x + 0.32) / 0.52, 2)) * 0.032;
      const ripple = Math.sin(x * 16 + z * 9) * 0.004 + Math.cos(x * 9 - z * 14) * 0.003;
      p.setY(i, slope + ripple);
    }
    sandGeo.computeVertexNormals();
  }
  const sandM = addCaustics(photo('coast_sand_01', 2.4, 1.2, { color: 0xb4b8ae, roughness: 0.92 }), uTime, { strength: 0.85, scale: 3.4, color: 0x8ef2ff });
  s.add(mesh(sandGeo, sandM, C.x, sandY, C.z, { cast: false, receive: true }));

  // Substrate side skirt (visible dark soil & sand cross-section along the bottom glass)
  s.add(box(TW - 0.022, 0.06, TD - 0.022, photo('coast_sand_01', 3, 0.5, { color: 0x5c5b52, roughness: 0.96 }), C.x, tankBotY + 0.03, C.z, { cast: false }));

  // Sculpted Iwagumi aquascape rocks with real Poly Haven rock_boulder_dry PBR + caustics
  const rockM = addCaustics(
    photo('rock_boulder_dry', 1.6, 1.2, { color: 0x5d6b72, roughness: 0.86, normalScale: new THREE.Vector2(1.45, 1.45) }),
    uTime, { strength: 0.78, scale: 3.6, color: 0x82ecff }
  );
  const rocks = [
    // Main hero stone cluster (left of center, classic golden-ratio Iwagumi placement)
    [-0.42, -0.06, 0.19, 1.1, [0.15, 0.4, -0.18]],
    [-0.22, -0.10, 0.13, 2.3, [-0.1, 1.2, 0.12]],
    [-0.56, 0.06, 0.10, 3.7, [0.05, 2.1, 0.08]],
    [-0.31, 0.09, 0.075, 4.9, [0.2, 0.8, -0.1]],
    // Secondary counterweight stone cluster (right)
    [0.48, -0.08, 0.155, 5.4, [-0.12, -0.7, 0.16]],
    [0.34, 0.04, 0.09, 6.8, [0.08, 1.5, -0.06]],
    [0.62, 0.02, 0.08, 7.2, [-0.05, 2.6, 0.1]],
  ];
  for (const [rx, rz, rr, sd, rot] of rocks) {
    const rk = mesh(aquascapeRockGeo(rr, sd), rockM, C.x + rx, sandY + rr * 0.32, C.z + rz);
    rk.rotation.set(rot[0], rot[1], rot[2]);
    s.add(rk);
  }

  // Natural curved Spider-Wood / driftwood branches arching gracefully from the left stone cluster
  const driftM = addCaustics(
    photo('dark_wood', 2, 1, { color: 0x5c4332, roughness: 0.85, normalScale: new THREE.Vector2(1.1, 1.1) }),
    uTime, { strength: 0.52, scale: 3.5, color: 0x7ceeff }
  );
  const addBranch = (pts, rStart, rEnd) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(C.x + x, sandY + y, C.z + z)));
    const geo = new THREE.TubeGeometry(curve, 20, rStart, 8, false);
    // Taper radius smoothly along the branch
    const pos = geo.attributes.position;
    const center = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const segIdx = Math.floor(i / 9);
      const u = Math.min(1, segIdx / 20);
      curve.getPointAt(u, center);
      v.fromBufferAttribute(pos, i).sub(center).multiplyScalar(THREE.MathUtils.lerp(1, rEnd / rStart, u)).add(center);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    s.add(mesh(geo, driftM, 0, 0, 0, { cast: true, receive: true }));
  };
  addBranch([[-0.48, 0.04, -0.06], [-0.30, 0.22, -0.04], [-0.08, 0.34, 0.02], [0.14, 0.42, -0.02]], 0.032, 0.006);
  addBranch([[-0.35, 0.15, -0.05], [-0.22, 0.30, 0.06], [-0.08, 0.46, 0.08]], 0.020, 0.004);
  addBranch([[-0.44, 0.08, -0.04], [-0.58, 0.24, -0.10], [-0.70, 0.38, -0.12]], 0.018, 0.004);
  addBranch([[0.46, 0.04, -0.08], [0.36, 0.18, -0.10], [0.24, 0.28, -0.08]], 0.020, 0.005);

  // Soft overhead volumetric aqua light shafts inside the tank
  const shaftM = new THREE.ShaderMaterial({
    uniforms: { uTime, uCol: { value: new THREE.Color(0x6ad8f5) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime; uniform vec3 uCol; varying vec2 vUv;
      void main() {
        float x = abs(vUv.x - 0.5) * 2.0;
        float edge = pow(max(0.0, 1.0 - x), 2.2);
        float yFade = smoothstep(0.0, 0.45, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
        float shimmer = 0.72 + 0.28 * sin(vUv.x * 14.0 + uTime * 0.9) * cos(vUv.y * 5.0 - uTime * 0.6);
        gl_FragColor = vec4(uCol, edge * yFade * shimmer * 0.12);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  for (const [sx, sz, w, ang] of [[-0.28, -0.08, 0.48, 0.12], [0.18, -0.12, 0.56, -0.08], [0.46, -0.06, 0.38, -0.14]]) {
    const sh = mesh(new THREE.PlaneGeometry(w, TH - 0.14), shaftM, C.x + sx, C.y + 0.02, C.z + sz, { cast: false, receive: false });
    sh.rotation.z = ang;
    sh.renderOrder = 4;
    s.add(sh);
  }

  // Caustics overlay subtly kissing the back glass
  const caustM = X.causticMaterial(0x9ceeff, 0.22, 3.0);
  const cBack = mesh(new THREE.PlaneGeometry(TW - 0.04, TH - 0.12), caustM, C.x, C.y, C.z - TD / 2 + 0.014, { cast: false, receive: false });
  s.add(cBack);

  // Tapered swaying Vallisneria background grasses (thin natural blades)
  const plants = [];
  const bladeM = new THREE.MeshStandardMaterial({
    color: 0x2d7a42, roughness: 0.58, side: THREE.DoubleSide,
    emissive: 0x0b2a14, emissiveIntensity: 0.25,
  });
  const bladeSpots = [
    [-0.74, -0.18, 0.54], [-0.68, -0.21, 0.62], [-0.62, -0.16, 0.46], [-0.56, -0.22, 0.58],
    [-0.48, -0.20, 0.42], [0.54, -0.20, 0.48], [0.62, -0.17, 0.56], [0.70, -0.21, 0.60], [0.75, -0.16, 0.44],
  ];
  for (const [bx, bz, h] of bladeSpots) {
    const g = new THREE.PlaneGeometry(0.022, h, 1, 10);
    g.translate(0, h / 2, 0);
    // Taper blade to a natural point at the tip
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getY(i) / h;
      p.setX(i, p.getX(i) * (1 - u * 0.82));
    }
    const pm = mesh(g, bladeM, C.x + bx, sandY + 0.02, C.z + bz, { cast: false, receive: false });
    pm.rotation.y = Math.random() * PI;
    plants.push({ g, base: Float32Array.from(p.array), h, ph: Math.random() * 6.3 });
    s.add(pm);
  }

  // Animated shimmering water surface
  const surfY = tankTopY - 0.055;
  const surfGeo = new THREE.PlaneGeometry(TW - 0.018, TD - 0.018, 28, 12);
  const surf = mesh(
    surfGeo,
    new THREE.MeshStandardMaterial({
      color: 0xb6e8ff, transparent: true, opacity: 0.34, roughness: 0.06, metalness: 0.15,
      side: THREE.DoubleSide, depthWrite: false,
    }),
    C.x, surfY, C.z, { cast: false, receive: false }
  );
  surf.rotation.x = -PI / 2;
  s.add(surf);

  // Fine rising micro-bubbles from a small glass CO2 diffuser in the back-left corner
  const BUB = 42;
  const bubbles = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.0045, 7, 5),
    new THREE.MeshStandardMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.55, roughness: 0, emissive: 0x4ca6c8, emissiveIntensity: 0.45 }),
    BUB
  );
  const bub = Array.from({ length: BUB }, () => ({
    y: Math.random() * (TH - 0.14), v: 0.11 + Math.random() * 0.13,
    ph: Math.random() * 6.3, k: 0.45 + Math.random() * 0.9,
  }));
  s.add(bubbles);

  // ── 5. ATMOSPHERIC LIGHTING (crisp overhead tank spotlight + warm lobby accents) ──
  const tankSpot = new THREE.SpotLight(0xeefaff, 5.2, 3.2, 1.05, 0.72, 1.4);
  tankSpot.position.set(C.x, barY - 0.02, C.z + 0.05);
  tankSpot.target.position.set(C.x, sandY, C.z);
  tankSpot.castShadow = true;
  tankSpot.shadow.mapSize.set(1024, 1024);
  tankSpot.shadow.bias = -0.0005;
  s.add(tankSpot, tankSpot.target);

  // Aqua spill illuminating the marble plinth & lobby floor in front of the tank
  const aquaSpill = new THREE.PointLight(0x3ba8d8, 2.2, 5.8, 1.8);
  aquaSpill.position.set(C.x, C.y - 0.08, C.z + 0.72);
  s.add(aquaSpill);

  // Warm architectural wall sconce & lobby downlight accents (contrasting the cool aqua hero!)
  for (const sx of [-1.72, 1.72]) {
    const scL = new THREE.PointLight(0xffb878, 1.9, 5.2, 1.8);
    scL.position.set(sx, 2.05, backZ + 0.52);
    s.add(scL);
  }
  const lobbyFillL = new THREE.PointLight(0xffcfa0, 2.4, 9.5, 1.6);
  lobbyFillL.position.set(-2.15, 2.55, 0.35);
  s.add(lobbyFillL);

  const lobbyFillR = new THREE.PointLight(0xffe0bc, 2.1, 9.0, 1.6);
  lobbyFillR.position.set(2.25, 2.55, -0.15);
  s.add(lobbyFillR);

  s.add(new THREE.HemisphereLight(0x607890, 0x161a20, 0.62));

  // ── 6. REAL 3D MODELS (Poly Haven CC0 lobby furniture, potted plants, aquatic ferns + Khronos BarramundiFish) ──
  const pendingLoads = [];
  const phManager = new THREE.LoadingManager();
  phManager.setURLModifier((url) => {
    const mTex = url.match(/^(https:\/\/dl\.polyhaven\.org\/file\/ph-assets\/Models)\/gltf\/1k\/([^/]+)\/textures\/(.+)$/);
    if (mTex) return `${mTex[1]}/jpg/1k/${mTex[2]}/${mTex[3]}`;
    const mBin = url.match(/^(https:\/\/dl\.polyhaven\.org\/file\/ph-assets\/Models)\/gltf\/1k\/([^/]+\/[^/]+\.bin)$/);
    if (mBin) return `${mBin[1]}/gltf/8k/${mBin[2]}`;
    return url;
  });
  const gltfLoader = new GLTFLoader(phManager);
  const loadModel = (url, onLoad) => {
    pendingLoads.push(new Promise((res) => {
      gltfLoader.load(
        url,
        (gltf) => { try { onLoad(gltf); } catch (e) { console.warn('tankroom model', url, e); } res(); },
        undefined,
        (e) => { console.warn('tankroom load fail', url, e); res(); }
      );
    }));
  };

  // Real 3D aquatic fern clumps neatly tucked inside the tank around the rocks (Poly Haven fern_02)
  loadModel(PH_MODEL('fern_02'), (gltf) => {
    const fernSpots = [
      [-0.44, -0.10, 0.13, 0.4],
      [-0.26, -0.13, 0.15, 1.9],
      [-0.10, -0.12, 0.11, 3.1],
      [0.32, -0.12, 0.13, 2.4],
      [0.46, -0.09, 0.12, 4.8],
    ];
    for (const [fx, fz, fh, rotY] of fernSpots) {
      const clone = gltf.scene.clone(true);
      clone.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = false;
        o.receiveShadow = true;
        o.material = o.material.clone();
        o.material.color.multiply(new THREE.Color(0x52aa66));
        o.material.emissive = new THREE.Color(0x0c3018);
        o.material.emissiveIntensity = 0.26;
        o.material.roughness = 0.62;
      });
      const wrap = fitModelHeight(clone, fh);
      wrap.position.set(C.x + fx, sandY + 0.02, C.z + fz);
      wrap.rotation.y = rotY;
      s.add(wrap);
    }
  });

  // Real 3D potted lobby plants flanking the tank plinth (Poly Haven potted_plant_04)
  loadModel(PH_MODEL('potted_plant_04'), (gltf) => {
    const spots = [
      [-1.56, -1.62, 1.18, 0.5],
      [1.58, -1.66, 1.04, 2.6],
    ];
    for (const [px, pz, ph, rotY] of spots) {
      const clone = gltf.scene.clone(true);
      clone.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      const wrap = fitModelHeight(clone, ph);
      wrap.position.set(px, 0.005, pz);
      wrap.rotation.y = rotY;
      s.add(wrap);
    }
  });

  // Real 3D modern lobby sofa along the left lounge zone (Poly Haven sofa_03)
  loadModel(PH_MODEL('sofa_03'), (gltf) => {
    gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    const wrap = fitModelHeight(gltf.scene, 0.86);
    wrap.position.set(-2.38, 0.005, -0.38);
    wrap.rotation.y = PI * 0.38;
    s.add(wrap);
  });

  // Real 3D mid-century lounge chair on the right lobby lounge zone (Poly Haven mid_century_lounge_chair)
  loadModel(PH_MODEL('mid_century_lounge_chair'), (gltf) => {
    gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    const wrap = fitModelHeight(gltf.scene, 0.84);
    wrap.position.set(2.22, 0.005, -0.95);
    wrap.rotation.y = -PI * 0.42;
    s.add(wrap);
  });

  // Real 3D modern lobby ceiling pendant lamps (Poly Haven modern_ceiling_lamp_01)
  loadModel(PH_MODEL('modern_ceiling_lamp_01'), (gltf) => {
    for (const [lx, lz, h] of [[-1.85, -0.95, 0.72], [1.95, -1.05, 0.68]]) {
      const clone = gltf.scene.clone(true);
      clone.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      const wrap = fitModelHeight(clone, h);
      wrap.position.set(lx, RH - h - 0.14, lz);
      s.add(wrap);
    }
  });

  // ── 7. REAL 3D FISH (Khronos BarramundiFish.glb, instanced with tail wag, starts at 0) ──
  const fishInfo = {};
  let fishIM = null;
  const WHITE = new THREE.Color(1, 1, 1), glowC = new THREE.Color();
  let glowDirty = false;
  const fishes = [];
  for (let i = 0; i < FISH; i++) {
    fishes.push({
      pos: new THREE.Vector3((Math.random() - 0.5) * 2 * BX, BY0 + Math.random() * (BY1 - BY0), (Math.random() - 0.5) * 2 * BZ),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.12, 0, (Math.random() - 0.5) * 0.06),
      wander: new THREE.Vector3(),
      off: new THREE.Vector3((Math.random() - 0.5) * 0.22, (Math.random() - 0.3) * 0.12, (Math.random() - 0.5) * 0.14),
      cruise: 0.09 + Math.random() * 0.07,
      scale: 0.175 + Math.random() * 0.05,
      quat: new THREE.Quaternion(),
      active: false,
      grow: 1,
      glow: 0,
    });
  }
  const newWander = (f) => f.wander.set(
    (Math.random() - 0.5) * 2 * BX,
    BY0 + Math.random() * (BY1 - BY0),
    (Math.random() - 0.5) * 2 * BZ
  );
  fishes.forEach(newWander);

  loadModel(FISH_URL, (gltf) => {
    let src = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
    if (!src) return;
    const geo = src.geometry.clone().applyMatrix4(src.matrixWorld);
    geo.computeBoundingBox();
    const size = new THREE.Vector3(), mid = new THREE.Vector3();
    geo.boundingBox.getSize(size);
    geo.boundingBox.getCenter(mid);
    fishInfo.size = size.toArray();
    geo.translate(-mid.x, -mid.y, -mid.z);
    if (size.x >= size.y && size.x >= size.z) geo.rotateY(PI / 2);
    else if (size.y >= size.x && size.y >= size.z) geo.rotateX(PI / 2);
    geo.computeBoundingBox();
    const L = geo.boundingBox.max.z - geo.boundingBox.min.z;
    geo.scale(1.65 / L, 1.12 / L, 1 / L);
    geo.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(FISH).map(() => Math.random() * 6.3), 1));

    const m = wag(src.material.clone(), uTime, 0.075, 10.5);
    m.transparent = false; m.opacity = 1; m.alphaTest = 0; m.depthWrite = true; m.alphaMap = null;
    // Warm golden-amber koi orange (vivid under cool aqua tank lighting)
    m.color = new THREE.Color(1.0, 0.62, 0.10);
    m.emissive = new THREE.Color(0xff7d14);
    m.emissiveMap = m.map;
    m.emissiveIntensity = 0.68;
    m.roughness = 0.34;
    m.metalness = 0.08;

    fishIM = new THREE.InstancedMesh(geo, m, FISH);
    fishIM.castShadow = true;
    fishIM.frustumCulled = false;
    // Hide all instances initially (scale 0) until capsules drop them in
    const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < FISH; i++) { fishIM.setMatrixAt(i, zeroM); fishIM.setColorAt(i, WHITE); }
    fishIM.instanceMatrix.needsUpdate = true;
    fishIM.instanceColor.needsUpdate = true;
    s.add(fishIM);
    fishInfo.loaded = true;
  });

  // ── 8. INTERACTION, CAPSULE DROPS & FOOD FLAKES (same API as aquarium.js) ──
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  const target = new THREE.Vector3(), des = new THREE.Vector3(), push = new THREE.Vector3(), world = new THREE.Vector3(), dummy = new THREE.Object3D();
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  let lastSeen = -99, hadTarget = false;
  let nActive = 0, nowT = 0, curOn = false, curSeen = -99;
  const curP = new THREE.Vector3();
  const flakes = [];
  const flakeGeo = new THREE.SphereGeometry(0.007, 6, 4);
  const flakeM = new THREE.MeshStandardMaterial({ color: 0xe2ad62, roughness: 0.75 });
  const rings = [];
  const ringM = new THREE.MeshBasicMaterial({ color: 0xdaf4ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });

  const addRing = (x, z, delay, r0, r1) => {
    const r = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40), ringM.clone());
    r.rotation.x = -PI / 2;
    r.position.set(x, surfY + 0.004, z);
    r.userData.born = nowT + delay;
    s.add(r);
    rings.push(r);
  };
  // ── arrival: each capsule falls into the water, splashes, sinks rocking, pops open in a burst of bubbles,
  // and the fish grows out of it glowing, darts off and only then settles into the school ──
  const CAP_R = 0.05, FALL = 0.45, SINK = 1.5, POP = FALL + SINK;
  const capGeo = new THREE.SphereGeometry(CAP_R, 24, 12, 0, PI * 2, 0, PI / 2);
  const capClear = new THREE.MeshStandardMaterial({ color: 0xf4f8fb, roughness: 0.18, metalness: 0, transparent: true, opacity: 0.9 });
  const arrivals = [];
  const ptzPt = new THREE.Vector3(), ptzLook = new THREE.Vector3();
  let ptz = 0, ptzUntil = -1, ptzF = null;
  const burstGeo = new THREE.SphereGeometry(1, 8, 6);
  const burstM = new THREE.MeshStandardMaterial({ color: 0xe8fbff, emissive: 0x9fe6ff, emissiveIntensity: 0.5, roughness: 0.1, transparent: true, opacity: 0.85, depthWrite: false });
  const bursts = [];
  const addBurst = (w, n, spread) => {
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(burstGeo, burstM);
      m.position.copy(w).add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread));
      m.scale.setScalar(0.006 + Math.random() * 0.012);
      s.add(m);
      bursts.push({ m, v: 0.18 + Math.random() * 0.22, ph: Math.random() * 6.3 });
    }
  };
  // 12 fish is a full tank: a few seconds after the 12th swims out, the tank empties and counting starts again
  let fullAt = -1;
  const clearTank = () => {
    for (const a of arrivals) s.remove(a.cap);
    arrivals.length = 0;
    for (const f of fishes) if (f.active) { addBurst(new THREE.Vector3(C.x + f.pos.x, C.y + f.pos.y, C.z + f.pos.z), 8, 0.05); f.active = false; }
    nActive = 0; fullAt = -1;
    ctx.bus?.dispatchEvent(new CustomEvent('tankclear'));
  };
  const dropFish = (color) => {
    if (nActive >= FISH) clearTank();
    const i = nActive++;
    const f = fishes[i];
    f.active = false;
    f.pos.set((Math.random() - 0.5) * 1.1 * BX, (BY0 + BY1) / 2 + (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.5 * BZ);
    const cap = new THREE.Group();
    const top = new THREE.Mesh(capGeo, new THREE.MeshStandardMaterial({ color: color ?? 0xff8a1f, roughness: 0.3, emissive: color ?? 0xff8a1f, emissiveIntensity: 0.25 }));
    const bot = new THREE.Mesh(capGeo, capClear); bot.rotation.x = PI;
    cap.add(top, bot);
    cap.position.set(C.x + f.pos.x, surfY + 0.32, C.z + f.pos.z);
    s.add(cap);
    arrivals.push({ i, f, cap, top, bot, t0: nowT, splashed: false, popped: false });
  };
  ctx.bus?.addEventListener('capsule', (e) => { dropFish(e.detail?.color); ctx.dismissVisitor?.(); });

  // Centered hero framing with spacious architectural lobby visible around the tank
  const camera = cctvCam(56, [1.55, 2.38, 2.25], [C.x, C.y - 0.16, C.z], {
    zoom: 46,
    zoomLook: [C.x, C.y - 0.14, C.z],
  });

  return {
    scene: s,
    camera,
    exposure: 1.22,
    bloom: 0.34,
    clean: 1,
    vignette: 1.25,
    fishInfo,
    modelsReady: () => Promise.all(pendingLoads).then(() => {}),
    update(dt, t, inp, focused) {
      dt = Math.min(dt, 0.05);
      nowT = t;
      uTime.value = t;
      caustM.uniforms.uTime.value = t;

      // Sensors / cursor target
      let sum = 0, n = 0;
      inp.ir.forEach((v, i) => { if (v) { sum += i; n++; } });
      if (n) { target.set(-BX * 0.85 + (sum / n) / 3 * BX * 1.7, BY0 + 0.08, BZ * 0.55); lastSeen = t; hadTarget = true; }
      if (!n && curOn && t - curSeen < 3) { target.copy(curP); lastSeen = t; hadTarget = true; n = 1; }
      const gathering = n > 0;
      const scattering = !gathering && hadTarget && t - lastSeen < 1.1;

      if (fullAt >= 0 && t - fullAt > 8) clearTank();
      for (let k = arrivals.length - 1; k >= 0; k--) {
        const a = arrivals[k], age = t - a.t0, f = a.f;
        const wx = C.x + f.pos.x, wz = C.z + f.pos.z, wy = C.y + f.pos.y;
        if (age < FALL) {
          const u = age / FALL;
          a.cap.position.y = surfY + 0.32 - 0.32 * u * u;
          a.cap.rotation.z = u * 2.2;
        } else if (!a.popped) {
          if (!a.splashed) {
            a.splashed = true;
            addRing(wx, wz, 0, 0.03, 0.05); addRing(wx, wz, 0.22, 0.03, 0.045); addRing(wx, wz, 0.45, 0.03, 0.04);
            addBurst(new THREE.Vector3(wx, surfY - 0.03, wz), 10, 0.08);
          }
          const u = Math.min(1, (age - FALL) / SINK), e = 1 - (1 - u) * (1 - u);
          a.cap.position.set(wx + Math.sin(age * 5) * 0.012, surfY + (wy - surfY) * e, wz);
          a.cap.rotation.set(Math.sin(age * 4.2) * 0.45, age * 0.8, 2.2 + Math.sin(age * 3.1) * 0.5);
          if (age >= POP) {
            a.popped = true;
            f.active = true; f.grow = 0; f.glow = 1;
            if (a.i === FISH - 1) fullAt = t;
            const ang = Math.random() * PI * 2;
            f.vel.set(Math.cos(ang) * 0.5, 0.06, Math.sin(ang) * 0.2);
            newWander(f);
            addBurst(new THREE.Vector3(wx, wy, wz), 22, 0.06);
          }
        } else {
          const u = Math.min(1, (age - POP) / 0.9);
          a.top.position.y = u * 0.09; a.bot.position.y = -u * 0.07;
          a.top.position.x = u * 0.05; a.bot.position.x = -u * 0.04;
          a.top.material.transparent = true; a.top.material.opacity = 1 - u; a.bot.material = a.bot.material === capClear ? capClear.clone() : a.bot.material; a.bot.material.opacity = 0.9 * (1 - u);
          if (u >= 1) { s.remove(a.cap); arrivals.splice(k, 1); }
        }
      }
      for (let k = bursts.length - 1; k >= 0; k--) {
        const b = bursts[k];
        b.m.position.y += b.v * dt;
        b.m.position.x += Math.sin(t * 6 + b.ph) * 0.02 * dt;
        if (b.m.position.y > surfY - 0.01) { s.remove(b.m); bursts.splice(k, 1); }
      }

      for (let i = 0; i < FISH; i++) {
        const f = fishes[i];
        if (!f.active) {
          if (fishIM) fishIM.setMatrixAt(i, zeroMat);
          continue;
        }
        let max = f.cruise, rate = f.glow > 0.7 ? 0.6 : 1.5;
        const fl = flakes.length ? flakes[0] : null;
        if (fl && !gathering) {
          des.copy(fl.p).sub(C).sub(f.pos); max = 0.26; rate = 2.6;
        } else if (gathering) {
          des.copy(target).add(f.off).sub(f.pos);
          const d = des.length();
          max = 0.42 * Math.min(1, d / 0.12); rate = 3.2;
        } else if (scattering) {
          des.copy(f.pos).sub(target); des.y += 0.05;
          max = 0.58; rate = 4.0;
        } else {
          if (f.pos.distanceTo(f.wander) < 0.09 || Math.random() < dt * 0.14) newWander(f);
          des.copy(f.wander).sub(f.pos);
        }
        if (des.lengthSq() > 1e-8) des.setLength(max); else des.set(0, 0, 0);
        for (let j = 0; j < FISH; j++) {
          const o = fishes[j];
          if (j === i || !o.active) continue;
          push.copy(f.pos).sub(o.pos);
          const d = push.length();
          if (d < 0.085 && d > 1e-5) des.addScaledVector(push, (0.085 - d) * 4.2 / d);
        }
        if (f.pos.x > BX - 0.06) des.x -= 0.24; if (f.pos.x < -BX + 0.06) des.x += 0.24;
        if (f.pos.y > BY1 - 0.05) des.y -= 0.18; if (f.pos.y < BY0 + 0.05) des.y += 0.18;
        if (f.pos.z > BZ - 0.05) des.z -= 0.18; if (f.pos.z < -BZ + 0.05) des.z += 0.18;
        const hzDes = Math.hypot(des.x, des.z);
        des.y = THREE.MathUtils.clamp(des.y, -0.5 * hzDes - 0.04, 0.5 * hzDes + 0.04);

        f.vel.lerp(des, 1 - Math.exp(-dt * rate));
        f.pos.addScaledVector(f.vel, dt);
        f.pos.x = THREE.MathUtils.clamp(f.pos.x, -BX, BX);
        f.pos.y = THREE.MathUtils.clamp(f.pos.y, BY0, BY1);
        f.pos.z = THREE.MathUtils.clamp(f.pos.z, -BZ, BZ);

        world.copy(C).add(f.pos);
        const hz = Math.hypot(f.vel.x, f.vel.z);
        if (hz > 0.003) {
          dummy.position.copy(world);
          dummy.lookAt(world.x + f.vel.x, world.y + THREE.MathUtils.clamp(f.vel.y, -0.35 * hz, 0.35 * hz), world.z + f.vel.z);
          f.quat.slerp(dummy.quaternion, 1 - Math.exp(-dt * 5.2));
        }
        if (fishIM) {
          if (f.grow < 1) f.grow = Math.min(1, f.grow + dt / 0.6);
          const g = f.grow, over = g < 1 ? 1 + Math.sin(g * PI) * 0.25 : 1;     // grows out of the capsule with a little overshoot
          sc.setScalar(f.scale * g * over);
          fishIM.setMatrixAt(i, m4.compose(world, f.quat, sc));
          if (f.glow > 0) {
            f.glow = Math.max(0, f.glow - dt / 3.2);
            glowC.setScalar(1 + 2.4 * f.glow * f.glow);
            fishIM.setColorAt(i, glowC);
            glowDirty = true;
          }
        }
      }
      if (fishIM) {
        fishIM.count = nActive;
        fishIM.instanceMatrix.needsUpdate = true;
        if (glowDirty && fishIM.instanceColor) { fishIM.instanceColor.needsUpdate = true; glowDirty = false; }
      }

      // Gently sway Vallisneria blades
      for (const pl of plants) {
        const a = pl.g.attributes.position;
        for (let i = 0; i < a.count; i++) {
          const y = pl.base[i * 3 + 1], k = y / pl.h;
          a.setX(i, pl.base[i * 3] + Math.sin(t * 1.1 + pl.ph + y * 6) * 0.03 * k * k);
          a.setZ(i, Math.sin(t * 0.8 + pl.ph + y * 4.5) * 0.018 * k * k);
        }
        a.needsUpdate = true;
      }

      // Water surface ripples
      const sp = surfGeo.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        sp.setZ(i, Math.sin(sp.getX(i) * 14 + t * 2.1) * 0.0035 + Math.sin(sp.getY(i) * 18 - t * 1.6) * 0.0025);
      }
      sp.needsUpdate = true;
      surfGeo.computeVertexNormals();

      // Rising micro-bubbles
      for (let i = 0; i < BUB; i++) {
        const b = bub[i];
        b.y += b.v * dt;
        if (b.y > TH - 0.14) b.y = 0;
        p.set(
          C.x - 0.72 + Math.sin(t * 3.1 + b.ph) * 0.01,
          sandY + 0.04 + b.y,
          C.z - 0.18 + Math.cos(t * 2.5 + b.ph) * 0.01
        );
        sc.setScalar(b.k * (0.65 + b.y * 1.1));
        bubbles.setMatrixAt(i, m4.compose(p, q.identity(), sc));
      }
      bubbles.instanceMatrix.needsUpdate = true;

      // Food flakes
      for (let i = flakes.length - 1; i >= 0; i--) {
        const k = flakes[i];
        k.p.y = Math.max(k.p.y - dt * 0.075, sandY + 0.04);
        k.life -= dt;
        k.m.position.copy(k.p);
        let eaten = k.life <= 0;
        for (const f of fishes) if (f.active && !eaten && world.copy(C).add(f.pos).distanceTo(k.p) < 0.05) eaten = true;
        if (eaten) { s.remove(k.m); flakes.splice(i, 1); }
      }

      // Surface splash rings
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i], a = t - r.userData.born;
        if (a < 0) { r.material.opacity = 0; continue; }
        r.scale.setScalar(1 + a * 6);
        r.material.opacity = Math.max(0, 0.8 * (1 - a / 1.8));
        if (a > 1.8) { s.remove(r); rings.splice(i, 1); }
      }

      camera.userData.step(dt, t, focused);
      // PTZ: while a capsule arrives the camera zooms onto it like a guard checking, holds on the new fish, then pulls back
      const live = arrivals.at(-1);
      if (live) { ptzF = live.f; ptzUntil = live.t0 + POP + 3.2; }
      if (ptzF) ptzPt.lerp(world.set(C.x + ptzF.pos.x, C.y + ptzF.pos.y, C.z + ptzF.pos.z), live && !live.popped ? 1 : 1 - Math.exp(-dt * 2.5));
      const want = t < ptzUntil ? 1 : 0;
      ptz += (want - ptz) * (1 - Math.exp(-dt * (want ? 1.6 : 0.9)));
      if (ptz > 0.002) {
        const e = ptz * ptz * (3 - 2 * ptz);
        camera.fov += (24 - camera.fov) * e;
        ptzLook.set(C.x, C.y - 0.15, C.z).lerp(ptzPt, e);
        camera.lookAt(ptzLook);
        camera.updateProjectionMatrix();
      }
    },
    get busy() { return rings.length > 0 || flakes.length > 0 || arrivals.length > 0 || bursts.length > 0; },
    setPointer(x, y) {
      if (x === null) { curOn = false; return; }
      curP.set(
        C.x + Math.max(-1, Math.min(1, x)) * BX,
        C.y + BY0 + (Math.max(-1, Math.min(1, y)) * 0.5 + 0.5) * (BY1 - BY0),
        C.z
      );
      curP.sub(C);
      curOn = true;
      curSeen = nowT;
    },
    dropFood(x, y) {
      const cx = Math.max(-1, Math.min(1, x));
      for (let i = 0; i < 10 && flakes.length < 30; i++) {
        const m = new THREE.Mesh(flakeGeo, flakeM);
        s.add(m);
        flakes.push({
          m,
          life: 12,
          p: new THREE.Vector3(C.x + cx * BX + (Math.random() - 0.5) * 0.14, surfY - 0.03, C.z + (Math.random() - 0.5) * 0.14),
        });
      }
      return Math.max(0, Math.min(3, Math.round((cx + 1) / 2 * 3)));
    },
  };
}
