import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makePost } from './fx.js?v=23';
import * as rooms from './rooms.js?v=5';
import { createAquarium } from './aquarium.js?v=38';
import { createGacha } from './gacha.js?v=14';
import { Input } from './input.js?v=5';

RectAreaLightUniformsLib.init();

const FEEDS = [
  { id: '01', name: '메인 수조 B', make: rooms.mainTankAngle },
  { id: '02', name: '해저 터널', make: rooms.underwaterTunnel },
  { id: '03', name: '어항', make: (c) => c.aquarium, live: 'aquarium' },
  { id: '04', name: '수조 상부', make: rooms.tankCatwalk },
  { id: '05', name: '해파리관', make: rooms.jellyfishGallery },
  { id: '06', name: '뽑기', make: createGacha, live: 'gacha' },
  { id: '07', name: '비상계단', make: rooms.stairwell },
  { id: '08', name: '주차장 B3', make: rooms.garage },
  { id: '09', name: '전시 복도', make: rooms.exhibitCorridor },
];
const IDLE_FPS = 12;       // ambient feeds stutter like real DVR channels
const HOLD = 4;            // seconds subtle camera zoom holds after lamp activity
const CYCLE_EVERY = 4.5;   // seconds between rotating one small ambient slot to the next room

const canvas = document.getElementById('gl');
const wall = document.getElementById('wall');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const PR = Math.min(devicePixelRatio || 1, 1.25);
renderer.setPixelRatio(PR);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 1);

const pmrem = new THREE.PMREMGenerator(renderer);
// bus: the 뽑기 announces each capsule that leaves through its pipe; the tank drops it in and a fish swims out
const ctx = { renderer, env: pmrem.fromScene(new RoomEnvironment(), 0.04).texture, bus: new EventTarget() };
ctx.aquarium = createAquarium(ctx);
const post = makePost();
const input = new Input();
// the iPhone inside the 뽑기 drum sends its angle and turns through the relay; three turns fill the level
import('../../phone/gacha-link.js?v=2').then(({ connectGacha }) => {
  connectGacha({
    onTurn: ({ dir, n }) => input.phoneTurn(dir, n),
    onStat: ({ deg }) => input.phoneAngle(deg),
    onStatus: (s) => { if (s.phones > 0) { input.links.gacha = true; input.onChange(); } },
  });
}).catch((e) => console.warn('gacha link', e));

function makeTile(className, id, name) {
  const el = document.createElement('div');
  el.className = 'tile ' + className;
  el.innerHTML = `
    <div class="osd tl"><b class="cid" style="font-weight:400">CAM ${id}</b><span class="cname">${name}</span></div>
    <div class="osd tr"><b class="rec">●</b> <span class="t"></span></div>
    <div class="osd alert">MOTION</div>`;
  wall.appendChild(el);
  return { el, cid: el.querySelector('.cid'), cname: el.querySelector('.cname'), clock: el.querySelector('.t') };
}

const feeds = FEEDS.map((f, i) => {
  const api = f.make(ctx);   // kept: spreading it below would freeze getters like `busy`
  return { ...f, ...api, api, el: null, rt: null, last: -1, sat: f.live ? 1 : 0, lost: 0, glitch: 0, seed: i * 0.137 };
});

window.__feeds = feeds; // for inspecting scenes from the browser console

// Fixed layout: aquarium big top-left, gacha big bottom-right, 4 small slots cycling through the 7 ambient rooms
const aqFeed = feeds.find(f => f.live === 'aquarium');
const gachaFeed = feeds.find(f => f.live === 'gacha');
const ambientFeeds = feeds.filter(f => !f.live);

const heroSlots = [
  { ...makeTile('big hero-aq', aqFeed.id, aqFeed.name), feed: aqFeed, isHero: true },
  { ...makeTile('big hero-gacha', gachaFeed.id, gachaFeed.name), feed: gachaFeed, isHero: true },
];
aqFeed.el = heroSlots[0].el;
gachaFeed.el = heroSlots[1].el;

const ambientQueue = ambientFeeds.slice(4);
const ambientSlots = ambientFeeds.slice(0, 4).map((feed, i) => {
  const tile = makeTile(`slot-${i}`, feed.id, feed.name);
  feed.el = tile.el;
  return { ...tile, feed, isHero: false };
});
const slots = [...heroSlots, ...ambientSlots];

function cycleAmbientSlot(slot) {
  const prev = slot.feed;
  prev.el = null;
  ambientQueue.push(prev);
  const next = ambientQueue.shift();
  slot.feed = next;
  next.el = slot.el;
  next.last = -1;
  next.glitch = 0.85;
  next.lost = 0.14;
  slot.cid.textContent = `CAM ${next.id}`;
  slot.cname.textContent = next.name;
}

// ── render target sizing ──
function sizeTargets() {
  const smallRect = ambientSlots[0].el.getBoundingClientRect();
  for (const f of feeds) {
    const big = !!f.live;
    const r = big ? f.el.getBoundingClientRect() : smallRect;
    const scale = (big ? PR : Math.min(PR, 1) * 0.30) * (big && f.res ? f.res : 1);
    let w = Math.max(64, Math.round(r.width * scale)), h = Math.max(48, Math.round(r.height * scale));
    f.aspect = r.width / Math.max(1, r.height);
    if (f.lowH && h > f.lowH) { h = f.lowH; w = Math.round(h * f.aspect); }   // PS1 feeds: few big crisp pixels
    if (!f.rt || f.rt.width !== w || f.rt.height !== h) {
      f.rt?.dispose();
      f.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 0 });
      if (f.lowH) f.rt.texture.magFilter = f.rt.texture.minFilter = THREE.NearestFilter;
      f.last = -1;
    }
  }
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

// ── activity tracking (subtle camera zoom & MOTION OSD only; tiles stay fixed) ──
const lastAct = { aquarium: -99, gacha: -99 };
let prevLevel = 0;
let cycleTimer = 0;
let cycleCursor = 0;

// ── loop ──
const clock = new THREE.Clock();
let lastSec = -1;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  input.update(dt);
  updateDebug();

  if (input.ir.some(Boolean) || aqFeed.api.busy) lastAct.aquarium = t;
  if (Math.abs(input.level - prevLevel) > 1e-4 || gachaFeed.api.busy) lastAct.gacha = t;
  prevLevel = input.level;

  // Rotate one small decorative CCTV slot at a time through the 7 ambient rooms
  cycleTimer += dt;
  if (cycleTimer >= CYCLE_EVERY) {
    cycleTimer = 0;
    cycleAmbientSlot(ambientSlots[cycleCursor % ambientSlots.length]);
    cycleCursor++;
  }

  const sec = Math.floor(Date.now() / 1000);
  const now = new Date();
  if (sec !== lastSec) {
    lastSec = sec;
    const s = stamp(now);
    hudClock.textContent = s;
    slots.forEach(sl => { sl.clock.textContent = s.slice(11); });
  }

  const H = innerHeight;
  renderer.setScissorTest(true);
  for (const slot of slots) {
    const f = slot.feed;
    const isBig = slot.isHero;
    const r = slot.el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;

    f.update(dt, t, input, isBig);
    slot.el.classList.toggle('moving', isBig && (f.live === 'aquarium' ? (input.ir.some(Boolean) || f.api.busy) : (t - lastAct.gacha < 0.35 || f.api.busy)));

    const fps = isBig ? 60 : IDLE_FPS;
    if (f.last < 0 || t - f.last >= 1 / fps - 0.002) {
      f.last = t;
      f.camera.aspect = f.aspect;
      f.camera.updateProjectionMatrix();
      renderer.setRenderTarget(f.rt);
      f.beforeRender?.();
      renderer.render(f.scene, f.camera);
      f.afterRender?.();
    }

    // channel dropouts on decorative ambient feeds
    if (!isBig && f.lost <= 0 && Math.random() < dt / 40) f.lost = 0.25;
    f.lost = Math.max(0, f.lost - dt);
    f.glitch = Math.max(0, f.glitch - dt * 1.8);
    f.sat = isBig ? 1 : 0;

    const u = post.mat.uniforms;
    u.tDiffuse.value = f.rt.texture;
    u.uTime.value = t;
    u.uSat.value = f.sat;
    u.uExposure.value = (f.exposure || 1) * (isBig ? 1 : 0.82);
    u.uGlitch.value = f.glitch + (f.lost > 0 ? 0.6 : 0);
    u.uLost.value = f.lost > 0 ? 0.85 : 0;
    u.uDim.value = isBig ? 1 : 0.58;
    u.uSeed.value = f.seed;
    u.uBloom.value = (f.bloom || 0) * f.sat;
    u.uClean.value = isBig ? (f.clean || 0) : -1.1;
    u.uQuant.value = f.lowH ? 1 : 0;
    u.uVig.value = isBig ? (f.vignette || 1) : 1.75;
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
