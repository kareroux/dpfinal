// Procedural textures (no image files): every surface in the feeds is drawn here.
import * as THREE from 'three';

const cache = new Map();
const R = Math.random;

export function canvasTex(key, w, h, draw, srgb = true) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

// A copy of a texture with its own repeat (shares the image).
export function rep(t, x, y) {
  const c = t.clone();
  c.repeat.set(x, y);
  c.needsUpdate = true;
  return c;
}

function grain(g, w, h, amt) {
  const d = g.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const n = (R() - 0.5) * amt;
    p[i] += n; p[i + 1] += n; p[i + 2] += n;
  }
  g.putImageData(d, 0, 0);
}

function stains(g, w, h, n, rgba) {
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = R() * h, r = 10 + R() * w * 0.25;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgba); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
}

export const yellowWall = () => canvasTex('yw', 256, 256, (g, w, h) => {
  g.fillStyle = '#c9b469'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120,96,30,0.18)'; g.lineWidth = 2;
  for (let x = 0; x < w; x += 32) {
    for (let y = 0; y < h; y += 24) {
      g.beginPath(); g.moveTo(x + 4, y + 12); g.lineTo(x + 16, y + 4); g.lineTo(x + 28, y + 12); g.stroke();
    }
  }
  stains(g, w, h, 5, 'rgba(110,80,20,0.10)');
  grain(g, w, h, 14);
});

export const carpet = () => canvasTex('carpet', 256, 256, (g, w, h) => {
  g.fillStyle = '#9a8750'; g.fillRect(0, 0, w, h);
  stains(g, w, h, 8, 'rgba(70,55,20,0.16)');
  grain(g, w, h, 46);
});

export const ceilTile = () => canvasTex('ceil', 256, 256, (g, w, h) => {
  g.fillStyle = '#d8d2bb'; g.fillRect(0, 0, w, h);
  grain(g, w, h, 22);
  g.fillStyle = '#9d9680';
  g.fillRect(0, 0, w, 4); g.fillRect(0, 0, 4, h);
});

export const tiles = (key, base, grout, n) => canvasTex(key, 256, 256, (g, w, h) => {
  g.fillStyle = grout; g.fillRect(0, 0, w, h);
  const s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 245 + (R() - 0.5) * 10;
    g.fillStyle = base; g.globalAlpha = 1; g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
    g.fillStyle = `rgba(${v},${v},${v},0.08)`; g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
  }
});

export const concrete = (key = 'conc', base = '#85847f') => canvasTex(key, 256, 256, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  stains(g, w, h, 10, 'rgba(40,40,36,0.12)');
  grain(g, w, h, 30);
});

export const wood = (key = 'wood', base = [120, 84, 52]) => canvasTex(key, 256, 256, (g, w, h) => {
  const ph = 32;
  for (let y = 0; y < h; y += ph) {
    const k = 0.85 + R() * 0.3;
    g.fillStyle = `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`;
    g.fillRect(0, y, w, ph);
    g.strokeStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      const yy = y + R() * ph;
      g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + R() * 4 - 2, w * 0.6, yy + R() * 4 - 2, w, yy); g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, y, w, 1.5);
    const cut = R() * w; g.fillRect(cut, y, 1.5, ph);
  }
  grain(g, w, h, 10);
});

export const checker = (key, a, b, n) => canvasTex(key, 256, 256, (g, w, h) => {
  const s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * s, j * s, s, s);
  }
  grain(g, w, h, 10);
});

export const stripes = (key, a, b, n) => canvasTex(key, 512, 64, (g, w, h) => {
  const s = w / n;
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * s, 0, s, h); }
  stains(g, w, h, 6, 'rgba(30,10,10,0.12)');
  grain(g, w, h, 12);
});

export const clouds = () => canvasTex('clouds', 256, 256, (g, w, h) => {
  g.fillStyle = '#a8c6e6'; g.fillRect(0, 0, w, h);
  for (let c = 0; c < 5; c++) {
    const cx = R() * w, cy = R() * h;
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let k = 0; k < 5; k++) {
      g.beginPath(); g.arc(cx + (k - 2) * 12, cy + (k % 2) * -8, 12 + R() * 6, 0, 7); g.fill();
    }
  }
  grain(g, w, h, 8);
});

export const damask = (key, base, ink) => canvasTex(key, 128, 128, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.fillStyle = ink;
  for (const [x, y] of [[32, 32], [96, 96], [96, 32], [32, 96]]) {
    const big = (x + y) % 128 === 64;
    g.beginPath();
    g.ellipse(x, y, big ? 14 : 6, big ? 22 : 9, 0, 0, 7); g.fill();
    if (big) { g.fillRect(x - 1, y - 30, 2, 60); g.fillRect(x - 18, y - 1, 36, 2); }
  }
  grain(g, w, h, 10);
});

export const hotelCarpet = () => canvasTex('hcarpet', 128, 128, (g, w, h) => {
  g.fillStyle = '#5e1519'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#b38a3c'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(64, 8); g.lineTo(120, 64); g.lineTo(64, 120); g.lineTo(8, 64); g.closePath(); g.stroke();
  g.fillStyle = '#2e0a0c'; g.beginPath(); g.arc(64, 64, 10, 0, 7); g.fill();
  grain(g, w, h, 26);
});

export const shag = (key = 'shag', base = '#e7e2d8') => canvasTex(key, 256, 256, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  grain(g, w, h, 60);
});

export const chevron = () => canvasTex('chev', 128, 128, (g, w, h) => {
  g.fillStyle = '#efece6'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#2a2a2a'; g.lineWidth = 7;
  for (let y = 0; y < h + 20; y += 24) {
    g.beginPath();
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y + ((x / 16) % 2 ? 8 : -8));
    g.stroke();
  }
});

export const twoTone = (key, low, high, split) => canvasTex(key, 16, 256, (g, w, h) => {
  g.fillStyle = high; g.fillRect(0, 0, w, h);
  g.fillStyle = low; g.fillRect(0, h * (1 - split), w, h * split);
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, h * (1 - split) - 2, w, 3);
  grain(g, w, h, 16);
});

export const hazard = () => canvasTex('hazard', 128, 128, (g, w, h) => {
  g.fillStyle = '#e1b21c'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#151515';
  for (let i = -h; i < w; i += 32) {
    g.beginPath(); g.moveTo(i, h); g.lineTo(i + 16, h); g.lineTo(i + 16 + h, 0); g.lineTo(i + h, 0); g.fill();
  }
  grain(g, w, h, 20);
});

export const label = (key, text, { w = 256, h = 96, bg = '#0f7a3b', fg = '#eaffef', font = 'bold 54px Pretendard, sans-serif' } = {}) =>
  canvasTex(key, w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 2);
  });

export const glow = () => canvasTex('glow', 64, 64, (g, w, h) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}, false);

export const vGradient = (key, top, bottom) => canvasTex(key, 8, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, top); gr.addColorStop(1, bottom);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});

// Animated water caustics, drawn additively on a plane.
export function causticMaterial(color = 0x9fd0ff, intensity = 0.4, scale = 2.0) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uInt: { value: intensity }, uScale: { value: scale } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform float uTime, uInt, uScale; uniform vec3 uColor; varying vec2 vUv;
      float caustic(vec2 uv, float time){
        vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
        vec2 i = p; float c = 1.0; float inten = 0.005;
        for (int n = 0; n < 4; n++) {
          float t = time * (1.0 - (3.5 / float(n + 1)));
          i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
          c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
        }
        c /= 4.0; c = 1.17 - pow(c, 1.4);
        return clamp(pow(abs(c), 8.0), 0.0, 3.0);
      }
      void main(){
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(0.0, 0.08, 1.0 - vUv.x) * smoothstep(0.0, 0.08, vUv.y) * smoothstep(0.0, 0.08, 1.0 - vUv.y);
        float c = caustic(vUv * uScale, uTime * 0.5);
        gl_FragColor = vec4(uColor * c * uInt * edge, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}
