import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makePost } from './fx.js?v=22';
import * as rooms from './rooms.js?v=3';
import { createAquarium } from './aquarium.js?v=33';
import { createGacha } from './gacha.js?v=6';
import { Input } from './input.js?v=3';

RectAreaLightUniformsLib.init();

const FEEDS = [
  { id: '01', name: '거실', make: rooms.livingRoom },
  { id: '02', name: '복도 B1', make: rooms.backrooms },
  { id: '03', name: '어항', make: createAquarium, live: 'aquarium' },
  { id: '04', name: '수영장', make: rooms.poolrooms },
  { id: '05', name: '놀이방', make: rooms.nursery },
  { id: '06', name: '뽑기', make: createGacha, live: 'gacha' },
  { id: '07', name: '비상계단', make: rooms.stairwell },
  { id: '08', name: '주차장 B3', make: rooms.garage },
  { id: '09', name: '7층 복도', make: rooms.hotel },
];
const IDLE_FPS = 12;       // ambient feeds stutter like real DVR channels
const HOLD = 6;            // seconds a live feed stays enlarged after the lamp goes quiet

const canvas = document.getElementById('gl');
const wall = document.getElementById('wall');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const PR = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(PR);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 1);

const pmrem = new THREE.PMREMGenerator(renderer);
// bus: the 뽑기 announces each capsule that leaves through its pipe; the tank drops it in and a fish swims out
const ctx = { renderer, env: pmrem.fromScene(new RoomEnvironment(), 0.04).texture, bus: new EventTarget() };
const post = makePost();
const input = new Input();

const feeds = FEEDS.map((f, i) => {
  const el = document.createElement('div');
  el.className = 'tile';
  el.innerHTML = `
    <div class="osd tl">CAM ${f.id}<span>${f.name}</span></div>
    <div class="osd tr"><b class="rec">●</b> <span class="t"></span></div>
    <div class="osd alert">MOTION</div>`;
  wall.appendChild(el);
  const api = f.make(ctx);   // kept: spreading it below would freeze getters like `busy`
  const feed = { ...f, ...api, api, el, rt: null, last: -1, sat: 0, lost: 0, glitch: 0, seed: i * 0.137 };
  feed.clock = el.querySelector('.t');
  return feed;
});

window.__feeds = feeds; // for inspecting scenes from the browser console

// ── layout ──
let focus = '';
function sizeTargets() {
  for (const f of feeds) {
    const r = f.el.getBoundingClientRect();
    const big = f.el.classList.contains('big');
    const scale = (big ? PR : Math.min(PR, 1) * 0.8) * (big && f.res ? f.res : 1);
    let w = Math.max(64, Math.round(r.width * scale)), h = Math.max(48, Math.round(r.height * scale));
    f.aspect = r.width / Math.max(1, r.height);
    if (f.lowH && h > f.lowH) { h = f.lowH; w = Math.round(h * f.aspect); }   // PS1 feeds: few big crisp pixels
    if (!f.rt || f.rt.width !== w || f.rt.height !== h) {
      f.rt?.dispose();
      f.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: f.live && !f.lowH ? 4 : 0 });
      if (f.lowH) f.rt.texture.magFilter = f.rt.texture.minFilter = THREE.NearestFilter;
      f.last = -1;
    }
  }
}

function setFocus(key) {
  if (key === focus) return;
  focus = key;
  const first = feeds.map(f => f.el.getBoundingClientRect());
  wall.classList.toggle('focus', !!key);
  feeds.forEach(f => f.el.classList.toggle('big', !!key && f.live === key));
  const last = feeds.map(f => f.el.getBoundingClientRect());
  feeds.forEach((f, i) => {
    const a = first[i], b = last[i];
    f.el.style.transition = 'none';
    f.el.style.transform = `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`;
  });
  wall.offsetWidth;
  feeds.forEach(f => {
    f.el.style.transition = 'transform 0.75s cubic-bezier(.2,.8,.2,1)';
    f.el.style.transform = '';
    if (f.live === key) f.glitch = 1;
  });
  sizeTargets();
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  sizeTargets();
}
addEventListener('resize', resize);
resize();

// ── HUD ──
const pad = (n) => String(n).padStart(2, '0');
const stamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const hudClock = document.getElementById('clock');
const linkBtn = document.getElementById('link');
const dots = { aquarium: linkBtn.querySelector('[data-k="aquarium"]'), gacha: linkBtn.querySelector('[data-k="gacha"]') };
input.onChange = () => { for (const k in dots) dots[k].classList.toggle('on', input.links[k]); };
if (!input.serialSupported) linkBtn.classList.add('na');
linkBtn.addEventListener('click', () => input.connect().catch(() => {}));

// ── debug panel: hold an IR button = a hand over that sensor; drag the slider = turning the 뽑기 ──
const dbg = document.getElementById('debug');
const dbgBtn = document.getElementById('dbgBtn');
const irBits = document.getElementById('irBits');
const lvlOut = document.getElementById('lvlOut');
const slider = document.getElementById('level');
const serialLine = document.getElementById('serialLine');
const openDebug = (open) => {
  dbg.classList.toggle('open', open);
  dbgBtn.setAttribute('aria-pressed', String(open));
  try { localStorage.setItem('dbg', open ? '1' : ''); } catch (e) {}
};
dbgBtn.addEventListener('click', () => openDebug(!dbg.classList.contains('open')));
addEventListener('keydown', (e) => { if (e.key === 'd' || e.key === 'D') openDebug(!dbg.classList.contains('open')); });
try { if (localStorage.getItem('dbg')) openDebug(true); } catch (e) {}

const irButtons = [...dbg.querySelectorAll('.ir button')];
irButtons.forEach((b) => {
  const i = +b.dataset.i;
  const set = (v) => (e) => { e.preventDefault(); input.uiIr[i] = v; if (v) try { b.setPointerCapture(e.pointerId); } catch (_) {} };
  b.addEventListener('pointerdown', set(true));
  b.addEventListener('pointerup', set(false));
  b.addEventListener('pointercancel', set(false));
  b.addEventListener('lostpointercapture', () => { input.uiIr[i] = false; });
});
let dragging = false;
slider.addEventListener('pointerdown', () => { dragging = true; });
addEventListener('pointerup', () => { dragging = false; });
slider.addEventListener('input', () => input.setLevel(slider.value / 100));

function updateDebug() {
  if (!dbg.classList.contains('open')) return;
  irButtons.forEach((b, i) => b.classList.toggle('on', input.ir[i]));
  irBits.textContent = input.ir.map(Number).join('');
  const pct = Math.round(input.level * 100);
  lvlOut.textContent = pct + '%';
  if (!dragging) slider.value = pct;
  serialLine.textContent = input.lastLine;
}

// ── activity → focus ──
const lastAct = { aquarium: -99, gacha: -99 };
let prevLevel = 0;

// ── loop ──
const clock = new THREE.Clock();
let lastSec = -1;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  input.update(dt);
  updateDebug();

  if (input.ir.some(Boolean)) lastAct.aquarium = t;
  if (feeds.find(f => f.live === 'aquarium').api.busy) lastAct.aquarium = t;
  const gachaFeed = feeds.find(f => f.live === 'gacha');
  if (Math.abs(input.level - prevLevel) > 1e-4 || gachaFeed.api.busy) lastAct.gacha = t;
  prevLevel = input.level;
  const recent = Object.entries(lastAct).filter(([, v]) => t - v < HOLD).sort((a, b) => b[1] - a[1]);
  setFocus(recent.length ? recent[0][0] : '');

  const sec = Math.floor(Date.now() / 1000);
  const now = new Date();
  if (sec !== lastSec) {
    lastSec = sec;
    const s = stamp(now);
    hudClock.textContent = s;
    feeds.forEach(f => { f.clock.textContent = s.slice(11); });
  }

  const H = innerHeight;
  renderer.setScissorTest(true);
  for (const f of feeds) {
    const isBig = f.el.classList.contains('big');
    const r = f.el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;

    f.update(dt, t, input, isBig);
    f.el.classList.toggle('moving', isBig && (f.live === 'aquarium' ? input.ir.some(Boolean) : t - lastAct.gacha < 0.3));

    const fps = isBig ? 60 : IDLE_FPS;
    if (f.last < 0 || t - f.last >= 1 / fps - 0.002) {
      f.last = t;
      f.camera.aspect = f.aspect;
      f.camera.updateProjectionMatrix();
      renderer.setRenderTarget(f.rt);
      renderer.render(f.scene, f.camera);
    }

    // channel dropouts on idle feeds
    if (!isBig && f.lost <= 0 && Math.random() < dt / 40) f.lost = 0.25;
    f.lost = Math.max(0, f.lost - dt);
    f.glitch = Math.max(0, f.glitch - dt * 1.6);
    f.sat += ((isBig ? 1 : 0) - f.sat) * (1 - Math.exp(-dt * 2.5));

    const u = post.mat.uniforms;
    u.tDiffuse.value = f.rt.texture;
    u.uTime.value = t;
    u.uSat.value = f.sat;
    u.uExposure.value = f.exposure || 1;
    u.uGlitch.value = f.glitch + (f.lost > 0 ? 0.6 : 0);
    u.uLost.value = f.lost > 0 ? 0.85 : 0;
    u.uDim.value = focus && !isBig ? 0.72 : 1;
    u.uSeed.value = f.seed;
    u.uBloom.value = (f.bloom || 0) * f.sat;
    u.uClean.value = (f.clean || 0) * f.sat;
    u.uQuant.value = f.lowH ? 1 : 0;
    u.uVig.value = 1 + ((f.vignette || 1) - 1) * f.sat;
    u.uRes.value.set(r.width * PR, r.height * PR);
    renderer.setRenderTarget(null);
    renderer.setViewport(r.left, H - r.bottom, r.width, r.height);
    renderer.setScissor(r.left, H - r.bottom, r.width, r.height);
    renderer.render(post.scene, post.cam);
  }
  renderer.setScissorTest(false);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
