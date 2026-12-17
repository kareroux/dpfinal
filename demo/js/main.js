import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makePost } from './fx.js?v=23';
import * as rooms from './rooms.js?v=10';
import * as v2 from './rooms_v2.js?v=2';
import { createTankRoom } from './aquarium_room.js?v=6';
import { createGacha } from './gacha.js?v=17';
import { Input } from './input.js?v=13';
import { createStory } from './story.js?v=2';

RectAreaLightUniformsLib.init();

const FEEDS = [
  { id: '01', name: '11F-A', make: v2.emptyClassroom },
  { id: '02', name: '11F-B', make: v2.hallway11 },
  { id: '03', name: '11F-C', make: (c) => c.aquarium, live: 'aquarium' },
  { id: '04', name: '11F-D', make: v2.elevatorHall },
  { id: '05', name: '11F-E', make: v2.darkStudio },
  { id: '06', name: '10F 로비', make: createGacha, live: 'gacha' },
  { id: '07', name: '비상계단', make: rooms.stairwell },
  { id: '08', name: '주차장 B3', make: rooms.garage },
  { id: '09', name: '11F-F', make: v2.dimGallery },
];
let IDLE_FPS = 12;         // ambient feeds stutter like real DVR channels
const SHADOW_EVERY = 2;    // the two big feeds with a shadow light redraw its depth map every 2nd render (fish and capsules move slowly)
let SMALL_SCALE = 0.40;    // render scale of the four small feeds
let BIG_RES = 1;           // extra scale on the two big feeds
// /debug/ serves this same page: panel + D key, story popups off. /demo/ has neither.
const DEBUG = /\/debug\/?$|\/debug\/index\.html$/.test(location.pathname);
const QUALITY = /[?&]q=high(&|$)/.test(location.search) ? 'high' : 'auto';   // ?q=high turns the adaptive steps off
const HOLD = 4;            // seconds subtle camera zoom holds after lamp activity
const IDLE_BACK = 20;      // seconds with no input from either lamp before the wall goes back to nine grey channels
const CYCLE_EVERY = 4.5;   // seconds between rotating one small ambient slot to the next room

const canvas = document.getElementById('gl');
const wall = document.getElementById('wall');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const PR = Math.min(devicePixelRatio || 1, 1.25);
renderer.setPixelRatio(PR);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;   // each feed asks for a shadow redraw only when it needs one (see frame())
renderer.setClearColor(0x000000, 1);

const pmrem = new THREE.PMREMGenerator(renderer);
// bus: the 뽑기 announces each capsule that leaves through its pipe; the tank drops it in and a fish swims out
const ctx = { renderer, env: pmrem.fromScene(new RoomEnvironment(), 0.04).texture, bus: new EventTarget() };
ctx.aquarium = createTankRoom(ctx);
const post = makePost();
const input = new Input();
// a few night-log lines that type themselves out in one box now and then (off with ?nostory)
// ?calm (also ?nostory, ?debug) switches off the small things that go wrong with each capsule
const CALM = /[?&](calm|nostory|debug)\b/.test(location.search);
const story = createStory({ bus: ctx.bus, input, calm: CALM, el: /[?&]nostory\b/.test(location.search) ? null : document.getElementById('story') });
// the person who left the tank hall turns up standing in one of the small feeds, a little closer each capsule
let standerNo = 0;
if (!CALM) ctx.bus.addEventListener('capsule', () => rooms.placeStander(ctx, ++standerNo));
// a capsule opened on screen: tell the lamp (one line over the serial port, ignored when no port is open)
let capsuleNo = 0;
// lines to the 어항 lamp go three times: FastLED blocks its UART while drawing, so one copy can be lost (the lamp counts repeats once)
// The 어항 lamp can't receive while FastLED draws (~8 ms of every ~11 ms frame), so most single lines arrive broken.
// Each line goes ten times at uneven gaps over ~1.5 s; the lamp counts repeats once (capsule number / food id).
const REPEAT_MS = [0, 37, 89, 151, 233, 337, 461, 643, 887, 1201];
const sendTwice = (line, to) => REPEAT_MS.forEach((ms) => setTimeout(() => (to ? input.sendTo(to, line) : input.send(line)), ms));
// v11 lamps also take the capsule colour ("C 3 ff8a1f") and flash in it; older lamps ignore the extra word
// full tank (12) empties on screen and on the lamp ("C 0"); the next capsule is 1 again.
// The capsule after a clear waits until the C 0 repeats are done, so the lamp never sees them mixed.
let lampHold = 0;
const lampClear = () => { if (capsuleNo < 12) return; capsuleNo = 0; sendTwice('C 0'); lampHold = performance.now() + 1400; };
ctx.bus.addEventListener('tankclear', lampClear);
ctx.bus.addEventListener('capsule', (e) => {
  lampClear();
  const c = e.detail?.color;
  // one line per capsule: "C 3 ff8a1f" (v11 lamps flash in the colour; older ones read only the number)
  const line = `C ${++capsuleNo}` + (typeof c === 'number' ? ' ' + c.toString(16).padStart(6, '0') : '');
  setTimeout(() => sendTwice(line), Math.max(0, lampHold - performance.now()));
});
// the iPhone inside the 뽑기 drum sends its angle and turns through the relay; three turns fill the level
let pendingTurn = null, turnTimer = 0;
import('../../phone/gacha-link.js?v=2').then(({ connectGacha }) => {
  connectGacha({
    // real time: turns the link replays in one burst (after a dropped connection) count as just the latest one
    onTurn: ({ dir, n }) => { pendingTurn = { dir, n }; if (!turnTimer) turnTimer = setTimeout(() => { turnTimer = 0; input.phoneTurn(pendingTurn.dir, pendingTurn.n); }, 0); },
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

window.__ctx = ctx; window.__feeds = feeds; // for inspecting scenes from the browser console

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

const ambientQueue = [];
const ambientSlots = ambientFeeds.slice(0, 4).map((feed, i) => {
  const tile = makeTile(`slot-${i}`, feed.id, feed.name);
  feed.el = tile.el;
  return { ...tile, feed, isHero: false };
});
// before anyone turns the 뽑기 the wall is nine equal black-and-white channels; these three only show then
const extraSlots = ambientFeeds.slice(4, 7).map((feed, i) => {
  const tile = makeTile(`slot-x${i}`, feed.id, feed.name);
  feed.el = tile.el;
  return { ...tile, feed, isHero: false, extra: true };
});
const slots = [...heroSlots, ...ambientSlots, ...extraSlots];
const drawOrder = [...extraSlots, ...ambientSlots, ...heroSlots];   // the big feeds last, so they cover the channels they grow over

// ── two layouts: idle (3 x 3 equal, all grey) and live (tank and 뽑기 big, in colour). Tiles are placed in px
// and CSS animates the move; the renderer reads each tile's box every frame, so the feeds follow the zoom. ──
// mode: 'grid' nobody touches anything / 'aq' a hand at the 어항 lamp / 'gacha' the 뽑기 is turned / 'both' a capsule crosses over
let mode = 'grid', live = false, liveK = 0, liveSince = -99, lastTurn = -99, lastHand = -99, armAt = 1e9;
const heroK = new Map();
const levelHist = [];
window.__wall = () => ({ mode, live, liveK, lastTurn, lastHand, liveSince, level: input.level, t: clock.elapsedTime });
const GAP = 6;
const IDLE_CELL = new Map([[heroSlots[0], 0], [ambientSlots[0], 1], [ambientSlots[1], 2], [extraSlots[0], 3], [extraSlots[1], 4], [extraSlots[2], 5], [ambientSlots[2], 6], [ambientSlots[3], 7], [heroSlots[1], 8]]);
const HERO = [heroSlots[0], heroSlots[1]], A = ambientSlots;
const AREAS = {   // [col, row, colSpan, rowSpan]; 'aq' and 'gacha' sit on the 3 x 3 grid, 'both' on the 4 x 3 wall
  aq: new Map([[HERO[0], [0, 0, 2, 2]], [HERO[1], [2, 2, 1, 1]], [A[0], [2, 0, 1, 1]], [A[1], [2, 1, 1, 1]], [A[2], [0, 2, 1, 1]], [A[3], [1, 2, 1, 1]]]),
  gacha: new Map([[HERO[1], [1, 1, 2, 2]], [HERO[0], [0, 0, 1, 1]], [A[0], [1, 0, 1, 1]], [A[1], [2, 0, 1, 1]], [A[2], [0, 1, 1, 1]], [A[3], [0, 2, 1, 1]]]),
};
const LIVE_AREA = AREAS.both = new Map([[heroSlots[0], [0, 0, 2, 2]], [heroSlots[1], [2, 1, 2, 2]], [ambientSlots[0], [2, 0, 1, 1]], [ambientSlots[1], [3, 0, 1, 1]], [ambientSlots[2], [0, 2, 1, 1]], [ambientSlots[3], [1, 2, 1, 1]]]);
function tracks(total, fr) {
  const avail = total - GAP * (fr.length - 1), sum = fr.reduce((a, b) => a + b, 0);
  const size = fr.map((f) => avail * f / sum), start = [];
  size.reduce((x, w, i) => { start[i] = x; return x + w + GAP; }, 0);
  return { size, start };
}
function layout() {
  const W = wall.clientWidth, H = wall.clientHeight;
  const ic = tracks(W, [1, 1, 1]), ir = tracks(H, [1, 1, 1]);
  const lc = tracks(W, [1.45, 1.45, 1, 1]), lr = tracks(H, [1.25, 1.25, 0.8]);
  for (const sl of slots) {
    let x, y, w, h;
    const a = live && AREAS[mode].get(sl);
    if (a) {
      const [c, r, cs, rs] = a, tc = mode === 'both' ? lc : ic, tr = mode === 'both' ? lr : ir;
      x = tc.start[c]; y = tr.start[r];
      w = tc.start[c + cs - 1] + tc.size[c + cs - 1] - x; h = tr.start[r + rs - 1] + tr.size[r + rs - 1] - y;
    } else {
      const k = IDLE_CELL.get(sl), c = k % 3, r = Math.floor(k / 3);
      x = ic.start[c]; y = ir.start[r]; w = ic.size[c]; h = ir.size[r];
    }
    sl.el._box = { width: w, height: h };
    Object.assign(sl.el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    sl.el.classList.toggle('gone', !!sl.extra && live);
    if (sl.isHero) sl.el.classList.toggle('big', heroBig(sl));
  }
}
const heroBig = (sl) => mode === 'both' || (mode === 'aq' && sl === HERO[0]) || (mode === 'gacha' && sl === HERO[1]);
function setMode(m) {
  if (m === mode) return;
  mode = m;
  const on = m !== 'grid';
  if (on === live) { layout(); sizeTargets(); return; }
  live = on;
  liveSince = clock.elapsedTime;
  if (on) extraSlots.forEach((sl) => { ambientQueue.push(sl.feed); sl.feed.el = null; });
  else extraSlots.forEach((sl) => { const f = ambientQueue.shift(); if (!f) return; sl.feed = f; f.el = sl.el; f.last = -1; sl.cid.textContent = `CAM ${f.id}`; sl.cname.textContent = f.name; });
  layout();
  sizeTargets();
}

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
  const box = (el) => el._box || el.getBoundingClientRect();   // the size a tile is moving to, not where it is mid-zoom
  const smallRect = box(ambientSlots[0].el);
  for (const f of feeds) {
    const big = !!f.live;
    const r = big ? box(heroSlots.find((h) => h.feed === f).el) : smallRect;
    const scale = (big ? PR * BIG_RES : Math.min(PR, 1) * SMALL_SCALE) * (big && f.res ? f.res : 1);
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
  layout();
  sizeTargets();
}
addEventListener('resize', resize);
resize();

// ── boot compile ──
// The first render used to compile ~50 shader programs synchronously (~200 ms each on Windows/ANGLE), freezing
// the page for ~10 s after the first frame. Compile them in the background instead (KHR_parallel_shader_compile)
// and show each channel as "no signal" until its shaders are ready.
const booted = new Set();
const bootJobs = [];
for (const f of feeds) {
  renderer.setRenderTarget(f.rt);
  let job;
  try { job = renderer.compileAsync(f.scene, f.camera); } catch (e) { job = Promise.resolve(); }
  renderer.setRenderTarget(null);
  bootJobs.push(job.catch(() => {}).then(() => booted.add(f)));
}

// ── shader warm-up ──
// Hidden things (capsule, prize orb, confetti, trail, extra fish, visitors) used to compile their shaders the
// first time they appeared, freezing the whole wall for seconds when a capsule dropped. Compile everything
// up front instead. Programs depend on how many lights are on, and some lights sit under hidden groups (the
// prize orb's light), so every "first k of those lights on" state is compiled: compileAsync for the lit
// materials (all of a feed's variants compile in parallel), then one offscreen render per state with everything
// shown for the shadow-depth variants (only created while rendering). Visibility is restored in the same
// synchronous step, so no feed logic ever sees it. Runs again later for models that finish loading after start.
async function warmShaders() {
  for (const f of feeds) {
    const hidden = [], lights = [];
    f.scene.traverse((o) => {
      if (!o.visible && !o.isLight) hidden.push(o);
      else if (o.isLight && o.visible) { for (let p = o.parent; p; p = p.parent) if (!p.visible) { lights.push(o); break; } }
    });
    // run fn with every hidden object shown and only the first k of the hidden-group lights lit
    const withState = (k, fn) => {
      for (const o of hidden) o.visible = true;
      lights.forEach((l, i) => { if (i >= k) l.visible = false; });
      try { return fn(); } finally {
        for (const o of hidden) o.visible = false;
        for (const l of lights) l.visible = true;
      }
    };
    const prevT = renderer.getRenderTarget();
    renderer.setRenderTarget(f.rt);   // compile against the feed's own target (linear colour space), as the real renders are
    const jobs = [];
    for (let k = lights.length; k >= 0; k--) {
      try { jobs.push(withState(k, () => renderer.compileAsync(f.scene, f.camera))); } catch (e) { console.warn('warm compile', f.id, e); }
    }
    renderer.setRenderTarget(prevT);
    try { await Promise.all(jobs); } catch (e) {}
    await new Promise((r) => requestAnimationFrame(r));
    for (let k = lights.length; k >= 0; k--) {
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(f.rt);
      try { withState(k, () => { f.beforeRender?.(); renderer.shadowMap.needsUpdate = true; renderer.render(f.scene, f.camera); f.afterRender?.(); }); } catch (e) { console.warn('warm render', f.id, e); }
      renderer.setRenderTarget(prev);
    }
    f.last = -1;
  }
}
let warming = null;
const warm = () => (warming ||= warmShaders().finally(() => { warming = null; }));
window.__warm = warm;   // for checking from the console
// Show the wall only when every model has arrived and every shader is compiled, so nothing pops in one by one.
// Until then each channel is "no signal" with one calm line. After GATE_TIMEOUT it shows anyway (slow network).
const GATE_TIMEOUT = 12000;
let shown = false;
const bootEl = document.getElementById('boot');
const bootT0 = performance.now();
function showWall(why) {
  if (shown) return;
  shown = true;
  window.__readyMs = Math.round(performance.now() - bootT0);
  window.__readyWhy = why;
  if (why === 'timeout') setTimeout(warm, 100);
  bootEl?.classList.add('done');
  story.start();
  setTimeout(() => bootEl?.remove(), 800);
}
// explicit promises from the aquarium (fish, manta, kelp, coral, visitors) plus the loading manager going quiet
// for a moment (textures that GLB parsing starts late), because the manager alone can report "idle" between steps
const managerQuiet = new Promise((res) => {
  const m = THREE.DefaultLoadingManager;
  const prev = m.onLoad;
  let timer = 0;
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => { if (!m.isLoading) res(); else arm(); }, 700); };
  m.onLoad = () => { prev?.(); arm(); setTimeout(warm, 300); };   // later loads warm again
  arm();
});
const modelsLoaded = aqFeed.api.modelsReady().then(() => managerQuiet);
// the hidden-variant warm-up (capsule shaders) keeps running after the wall is shown; it never changes what is visible
Promise.all([Promise.all(bootJobs), modelsLoaded])
  .then(() => new Promise((r) => requestAnimationFrame(() => r())))
  .then(() => { showWall('ready'); setTimeout(warm, 100); })
  .catch(() => showWall('error'));
setTimeout(() => showWall('timeout'), GATE_TIMEOUT);
setTimeout(warm, 20000);

// ── HUD ──
const pad = (n) => String(n).padStart(2, '0');
const stamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const hudClock = document.getElementById('clock');
const linkBtn = document.getElementById('link');
const dots = { aquarium: linkBtn.querySelector('[data-k="aquarium"]'), gacha: linkBtn.querySelector('[data-k="gacha"]') };
input.onChange = () => { for (const k in dots) dots[k].classList.toggle('on', input.links[k]); };
if (!input.serialSupported) linkBtn.classList.add('na');
linkBtn.addEventListener('click', () => input.connect().catch(() => {}));
input.reconnect();
// RESET (or R): reload the wall from its first state; lamps already allowed are reopened, which restarts them too
const resetBtn = document.getElementById('resetBtn');
let resetting = false;
const resetAll = async () => { if (resetting) return; resetting = true; await input.closeAll(); location.reload(); };
if (resetBtn) resetBtn.addEventListener('click', resetAll);
addEventListener('keydown', (e) => { if ((e.key === 'r' || e.key === 'R') && !e.metaKey && !e.ctrlKey) resetAll(); });

// software → fish: the cursor over CAM 03 leads the orange fish; a click drops food there,
// and the 어항 lamp gets the same spot so its LED fish gather too
{
  const el = aqFeed.el;
  const local = (e) => { const r = el.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)]; };
  // the lamp's 16x16 tank in tenths of an LED (0-150), col from the left, row from the bottom
  const lampXY = (x, y) => [Math.round(Math.min(1, Math.max(-1, x)) * 75 + 75), Math.round(Math.min(1, Math.max(-1, y)) * 75 + 75)];
  let lastP = 0, foodId = 0;
  el.addEventListener('pointermove', (e) => {
    const [x, y] = local(e); aqFeed.api.setPointer(x, y);
    const now = performance.now();
    if (now - lastP > 90) { lastP = now; const [c, r] = lampXY(x, y); input.sendTo('aquarium', `P ${c} ${r}`); }
  });
  el.addEventListener('pointerleave', () => { aqFeed.api.setPointer(null); input.sendTo('aquarium', 'P -'); });
  el.addEventListener('click', (e) => {
    const [x, y] = local(e);
    const sensor = aqFeed.api.dropFood(x, y);
    if (sensor >= 0) {
      const [c, r] = lampXY(x, y); const line = `FOOD ${sensor} ${c} ${r} ${++foodId}`;
      sendTwice(line, 'aquarium');
      lastAct.aquarium = clock.elapsedTime;
    }
  });
}

// ── debug panel: hold an IR button = a hand over that sensor; drag the slider = turning the 뽑기 ──
const dbg = document.getElementById('debug');
const dbgBtn = document.getElementById('dbgBtn');
const irBits = document.getElementById('irBits');
const lvlOut = document.getElementById('lvlOut');
const slider = document.getElementById('level');
document.getElementById('send').addEventListener('click', () => input.send('C 1'));
const serialLine = document.getElementById('serialLine');
const openDebug = (open) => {
  dbg.classList.toggle('open', open);
  if (dbgBtn) dbgBtn.setAttribute('aria-pressed', String(open));
};
// until the presentation the DEBUG button and D key work on /demo/ too; /debug/ opens the panel at start
if (dbgBtn) dbgBtn.addEventListener('click', () => openDebug(!dbg.classList.contains('open')));
addEventListener('keydown', (e) => { if (e.key === 'd' || e.key === 'D') openDebug(!dbg.classList.contains('open')); });
if (DEBUG) openDebug(true);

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

// ── adaptive quality ──
// After the warm-up, the average frame time is checked every 3 s. Over budget: one step down (never back up):
// 1 small feeds 0.40 -> 0.30 render scale, 2 small feeds 12 -> 8 fps, 3 big feeds render at 0.85. ?q=high skips all of it.
const Q_STEPS = [
  'full',
  'small feeds 0.30',
  'small feeds 0.30, 8 fps',
  'small feeds 0.30, 8 fps, big feeds 0.85',
];
const Q_BUDGET_MS = 17.5;   // a 60 Hz display averages 16.7; the margin keeps vsync jitter from tripping a step
let qLevel = 0, qSum = 0, qN = 0, qStart = 0, qPrev = 0;
const qLine = document.getElementById('qLine');
const showQ = () => { if (qLine) qLine.textContent = `quality ${qLevel} of 3: ${Q_STEPS[qLevel]}${QUALITY === 'high' ? ' (locked by q=high)' : ''}`; };
window.__q = () => ({ level: qLevel, steps: Q_STEPS[qLevel] });
function applyQ(level) {
  qLevel = level;
  if (level >= 1) SMALL_SCALE = 0.30;
  if (level >= 2) IDLE_FPS = 8;
  if (level >= 3) BIG_RES = 0.85;
  sizeTargets();
  showQ();
}
function adapt(now) {
  const dtMs = now - qPrev; qPrev = now;
  if (QUALITY === 'high' || qLevel >= 3) return;
  if (!shown || warming || document.hidden || dtMs > 250) { qStart = 0; return; }   // restart the window after warm-ups, stalls, hidden tabs
  if (!qStart) { qStart = now + 2000; qSum = qN = 0; return; }   // 2 s settle after warm-up
  if (now < qStart) return;
  qSum += dtMs; qN++;
  if (now - qStart >= 3000) {
    const avg = qSum / qN;
    qStart = 0;
    if (avg > Q_BUDGET_MS) applyQ(qLevel + 1);
  }
}
showQ();

// ── loop ──
const clock = new THREE.Clock();
let lastSec = -1;
function frame() {
  adapt(performance.now());
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  input.update(dt);
  story.update(dt);
  updateDebug();

  if (input.ir.some(Boolean) || aqFeed.api.busy) lastAct.aquarium = t;
  // a real turn: the level climbs more than 0.12 (about 130 deg of the drum) within 3 s; the iPhone's angle jitter stays under that
  levelHist.push([t, input.level]);
  while (levelHist.length && t - levelHist[0][0] > 3) levelHist.shift();
  if (input.level - Math.min(...levelHist.map((h) => h[1])) > 0.12) lastTurn = t;
  if (Math.abs(input.level - prevLevel) > 1e-4 || gachaFeed.api.busy) lastAct.gacha = t;
  prevLevel = input.level;

  // the 뽑기 starts turning: colour and zoom; nothing happens for a while: back to nine grey channels
  // real hardware input from either lamp: a hand over the 어항 lamp's sensors, or the 뽑기 being turned
  if (input.ir.some(Boolean)) lastHand = t;
  // the first seconds after loading don't count: the iPhone relay reports the drum's current position on connect
  if (shown && armAt > 1e8) armAt = t + 5;
  if (t < armAt) { lastTurn = lastHand = -99; }
  const aqOn = t - lastHand < IDLE_BACK || aqFeed.api.busy, gaOn = t - lastTurn < IDLE_BACK;
  const crossing = gachaFeed.api.busy;   // the capsule's trip from the 뽑기 into the tank
  setMode(crossing || (aqOn && gaOn) ? 'both' : gaOn ? 'gacha' : aqOn && t - lastHand < IDLE_BACK ? 'aq' : (aqFeed.api.busy && mode === 'both') ? 'both' : 'grid');
  liveK += ((live ? 1 : 0) - liveK) * (1 - Math.exp(-dt * (live ? 1.6 : 0.8)));
  for (const h of HERO) { const want = heroBig(h) ? 1 : 0, k0 = heroK.get(h) ?? 0; heroK.set(h, k0 + (want - k0) * (1 - Math.exp(-dt * (want ? 1.6 : 0.8)))); }

  // Rotate one small decorative CCTV slot at a time through the ambient rooms not on the wall (only when live)
  cycleTimer += dt;
  if (live && cycleTimer >= CYCLE_EVERY) {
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
  for (const slot of drawOrder) {
    const f = slot.feed;
    if (slot.extra && live && liveK > 0.98) continue;
    const fade = slot.extra && live ? 1 - liveK : 1;
    const isHero = slot.isHero, k = isHero ? (heroK.get(slot) ?? 0) : 0;   // 0 = grey channel, 1 = live colour feed
    const isBig = isHero && heroBig(slot);
    const r = slot.el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;

    f.update(dt, t, input, isBig);
    slot.el.classList.toggle('moving', isBig && (f.live === 'aquarium' ? (input.ir.some(Boolean) || f.api.busy) : (t - lastAct.gacha < 0.35 || f.api.busy)));

    const fps = isBig ? 60 : isHero ? 15 : IDLE_FPS;
    const ready = shown && booted.has(f);
    if (ready && (f.last < 0 || t - f.last >= 1 / fps - 0.002)) {
      const first = f.last < 0;
      f.last = t;
      f.camera.aspect = f.aspect;
      f.camera.updateProjectionMatrix();
      renderer.setRenderTarget(f.rt);
      f.beforeRender?.();
      // shadow depth: first render of a feed and then every SHADOW_EVERY-th render; feeds without a shadow light pay nothing either way
      if (first || (f.shadowN = (f.shadowN || 0) + 1) % SHADOW_EVERY === 0) renderer.shadowMap.needsUpdate = true;
      renderer.render(f.scene, f.camera);
      f.afterRender?.();
    }

    // channel dropouts on decorative ambient feeds
    if (!isHero && f.lost <= 0 && Math.random() < dt / 40) f.lost = 0.25;
    f.lost = Math.max(0, f.lost - dt);
    f.glitch = Math.max(0, f.glitch - dt * 1.8);
    f.sat = k;

    const u = post.mat.uniforms;
    u.tDiffuse.value = f.rt.texture;
    u.uTime.value = t;
    u.uSat.value = f.sat;
    u.uExposure.value = (f.exposure || 1) * (0.82 + 0.18 * k);
    u.uGlitch.value = f.glitch + (f.lost > 0 || !ready ? 0.6 : 0);
    u.uLost.value = f.lost > 0 || !ready ? 0.85 : 0;
    u.uDim.value = (0.58 + 0.42 * k) * fade;
    u.uSeed.value = f.seed;
    u.uBloom.value = (f.bloom || 0) * f.sat;
    u.uClean.value = -1.1 + ((f.clean || 0) + 1.1) * k;
    u.uQuant.value = f.lowH ? 1 : 0;
    u.uVig.value = 1.75 + ((f.vignette || 1) - 1.75) * k;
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
