// /info v13: 폐장 후 아쿠아리움, as the aquarium's own ordinary homepage. the tank and the machine are the page;
// the broadcast and the wandering camera are pop-up windows. The same night as the live tank cameras (/demo), on a phone, by finger.
// Ten turns of the lobby 뽑기 move the night along (Bori's concept doc):
//   turns 1-3  food. the orange fish rush to it and glow.
//   turns 4-6  a pale fish joins. it does not follow your hand.
//   turns 7-9  another pale fish, and one orange fish drifts to the top and dims ("resting").
//   turn 10    the globe is empty. only pale fish are left, and now they follow your hand.
// Nothing here talks to the lamps; that is /demo's job. Words live in copy.js.
import { COPY } from './copy.js?v=13';   // versioned so a phone never mixes an old copy.js with this file

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const pad = (n) => String(n).padStart(2, '0');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k) { try { return localStorage.getItem('b3.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('b3.' + k, v); } catch { /* private mode */ } },
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const name = () => store.get('name') || '';
const TURNS = COPY.capsules.length;   // 10

// ---------- feedback: vibrate where the phone can, a small nudge where it cannot ----------
function buzz(pattern = 20) {
  if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch { /* blocked */ } }
  if (calm) return;
  const big = Array.isArray(pattern) || pattern > 60;
  document.body.classList.remove('quake', 'quake-s'); void document.body.offsetWidth;
  document.body.classList.add(big ? 'quake' : 'quake-s');
  setTimeout(() => document.body.classList.remove('quake', 'quake-s'), big ? 500 : 180);
}

// ---------- Windows 98 dialog ----------
const dlgRoot = $('#dlg');
let dlgOpen = false;
function dialog(title, msg, buttons = ['확인'], icon = '!') {
  return new Promise((res) => {
    dlgOpen = true;
    dlgRoot.innerHTML = `<div class="win" role="alertdialog" aria-modal="true" aria-labelledby="dlgT">
      <div class="wt" id="dlgT">${title}<button type="button" data-v="-1" aria-label="닫기">×</button></div>
      <div class="wb"><span class="ico">${icon}</span><p>${msg}</p></div>
      <div class="wf">${buttons.map((b, i) => `<button type="button" data-v="${i}">${b}</button>`).join('')}</div></div>`;
    dlgRoot.hidden = false;
    const done = (v) => { dlgRoot.hidden = true; dlgRoot.innerHTML = ''; dlgOpen = false; res(v); };
    $$('button', dlgRoot).forEach((b) => b.addEventListener('click', () => done(Number(b.dataset.v))));
    $('.wf button', dlgRoot).focus();
  });
}
const T = '해저마을 아쿠아리움';

// ---------- the night ----------
// ?b3=p7 jumps to turn 7 (for the presentation); the settings panel's reset clears everything
const q = new URLSearchParams(location.search).get('b3');
if (q && /^p\d+$/.test(q)) { store.set('pulls', String(Math.min(TURNS, Number(q.slice(1))))); store.set('hand', ''); }
let pulls = Math.min(TURNS, Number(store.get('pulls') || 0));
const stageOf = (p) => (p === 0 ? 0 : p <= 3 ? 1 : p <= 6 ? 2 : p < TURNS ? 3 : 4);
const paleFor = (p) => (p <= 3 ? 0 : p < TURNS ? p - 3 : 12);
const restFor = (p) => (p <= 6 ? 0 : p < TURNS ? p - 6 : 12);
let stage = stageOf(pulls);

// ---------- the tank: 16x16, row 0 at the bottom, like the lamp ----------
const N = 16;
const cv = $('#led'), g = cv.getContext('2d'), img = g.createImageData(N, N);
const tankMsg = $('#tankMsg'), nO = $('#nO'), nP = $('#nP');
const fish = [], foods = [];
const rnd = (a, b) => a + Math.random() * (b - a);
function addFish(kind, from) {
  const f = { kind, x: rnd(2, 13), y: rnd(2, 12), vx: rnd(-1, 1), vy: rnd(-.5, .5), rest: 0, glow: 0 };
  if (from === 'top') { f.y = 15; f.x = rnd(5, 10); f.vy = -1.5; }
  fish.push(f); return f;
}
function restOne(instant) {
  const o = fish.filter((f) => f.kind === 'o' && !f.rest);
  if (!o.length) return;
  const f = o[Math.floor(Math.random() * o.length)];
  f.rest = instant ? 1 : 0.001;
  if (instant) { f.y = rnd(14.4, 15); f.vx = 0; f.vy = 0; }
}
// rebuild tonight from the saved turn count
for (let i = 0; i < 12; i++) addFish('o');
for (let i = 0; i < paleFor(pulls); i++) addFish('p');
for (let i = 0; i < restFor(pulls); i++) restOne(true);

const setMsg = () => { tankMsg.textContent = COPY.tank_msgs[stage] || ''; };
setMsg();
let hudO = -1, hudP = -1;
function hud() {
  const o = fish.filter((f) => f.kind === 'o' && !f.rest).length, p = fish.filter((f) => f.kind === 'p').length;
  if (o !== hudO) { hudO = o; nO.textContent = o; }
  if (p !== hudP) { hudP = p; nP.textContent = p; }
}

// your finger is the hand. the lamp has 4 sensors along the bottom; here the whole glass counts.
let touching = false, tx = -1, ty = -1;
function pointAt(e) {
  const r = cv.getBoundingClientRect();
  const nx = Math.max(0, Math.min(.999, (e.clientX - r.left) / r.width)), ny = Math.max(0, Math.min(.999, (e.clientY - r.top) / r.height));
  const s = Math.floor(nx * 4);
  if (s !== Math.floor(tx / 4)) buzz(10);
  tx = nx * N; ty = (1 - ny) * N;
}
cv.addEventListener('pointerdown', (e) => { touching = true; cv.setPointerCapture(e.pointerId); pointAt(e); handOnGlass(); });
cv.addEventListener('pointermove', (e) => { if (touching || e.pointerType === 'mouse') { if (e.pointerType === 'mouse') touching = true; pointAt(e); shakeByHand(e); } });
const lift = () => { if (touching) scatter(tx, ty); touching = false; };
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && lift());

// double tap drops a pellet
let lastTap = 0;
cv.addEventListener('pointerup', (e) => {
  const now = Date.now();
  if (now - lastTap < 320 && foods.length < 4) { const r = cv.getBoundingClientRect(); dropFood(((e.clientX - r.left) / r.width) * N); }
  lastTap = now;
});
function dropFood(x) { foods.push({ x: Math.max(.5, Math.min(14.5, x)), y: 15.5 }); buzz(10); }

function scatter(x, y) {
  for (const f of fish) {
    if (f.rest) continue;
    const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy) || 1;
    if (d < 5) { f.vx += (dx / d) * 4; f.vy += (dy / d) * 2; }
  }
}

function step(dt) {
  const s = dt / 1000, follows = (f) => f.kind === 'o' || stage === 4;
  for (let k = foods.length - 1; k >= 0; k--) { foods[k].y -= 1.6 * s; if (foods[k].y < 0.2) foods.splice(k, 1); }
  for (const f of fish) {
    if (f.rest) {   // drifting up, dimming, then still
      f.rest = Math.min(1, f.rest + s / 4);
      f.vx *= 0.9; f.vy = 0; f.x += f.vx * s; f.y += (14.7 - f.y) * Math.min(1, s * 0.9);
      continue;
    }
    let ax = rnd(-3, 3), ay = rnd(-1.5, 1.5), rush = false;
    if (touching && tx >= 0) {
      const dx = tx - f.x, dy = Math.min(ty, 4) - f.y, d = Math.hypot(dx, dy) || 1;
      if (follows(f)) { if (d < (stage === 4 ? 24 : 11)) { ax += (dx / d) * 10; ay += (dy / d) * 10; rush = true; f.glow = Math.min(1, f.glow + s * 1.2); } }
      else if (d < 4) { ax -= (dx / d) * 6; ay -= (dy / d) * 6; }      // the new ones keep away from your hand
    }
    if (f.kind === 'o' && foods.length) {
      let best = null, bd = 99;
      for (const fd of foods) { const d = Math.hypot(fd.x - f.x, fd.y - f.y); if (d < bd) { bd = d; best = fd; } }
      ax += ((best.x - f.x) / (bd || 1)) * 12; ay += ((best.y - f.y) / (bd || 1)) * 12; rush = true;
      if (bd < .8) { foods.splice(foods.indexOf(best), 1); f.glow = 1; }
    }
    if (f.kind === 'p' && stage < 4) {   // they stay near the orange ones
      let near = null, nd = 99;
      for (const o of fish) { if (o.kind !== 'o' || o.rest) continue; const d = Math.hypot(o.x - f.x, o.y - f.y); if (d < nd) { nd = d; near = o; } }
      if (near && nd > 1.6) { ax += ((near.x - f.x) / nd) * 2.5; ay += ((near.y - f.y) / nd) * 2.5; }
    }
    for (const o of fish) {
      if (o === f || o.rest) continue;
      const dx = f.x - o.x, dy = f.y - o.y, d = Math.hypot(dx, dy);
      if (d > 0 && d < 1) { ax += (dx / d) * 5; ay += (dy / d) * 5; }
    }
    if (f.x < 1) ax += 6; if (f.x > 14) ax -= 6; if (f.y < 1) ay += 6; if (f.y > 13.5) ay -= 6;
    f.vx += ax * s; f.vy += ay * s;
    f.vx *= 1 - 1.4 * s; f.vy *= 1 - 1.4 * s;
    const vmax = rush ? 4.5 : 2, sp = Math.hypot(f.vx, f.vy);
    if (sp > vmax) { f.vx *= vmax / sp; f.vy *= vmax / sp; }
    f.x = Math.max(0, Math.min(15, f.x + f.vx * s)); f.y = Math.max(0, Math.min(15, f.y + f.vy * s));
    f.glow = Math.max(0, f.glow - s * 0.35);
  }
}

const buf = new Float32Array(N * N * 3);
let clock = 0;
function render() {
  const sh = 0.13 + 0.03 * Math.sin(clock / 2200);
  for (let i = 0; i < N * N; i++) { buf[3 * i] = 40 * sh; buf[3 * i + 1] = 90 * sh; buf[3 * i + 2] = 255 * sh; }
  for (const f of fish) {
    const pale = f.kind === 'p';
    const b = f.rest ? Math.max(0.16, 1 - f.rest) : (pale ? (stage === 4 ? 0.9 : 0.68) : 0.8) + 0.2 * f.glow;
    const [R, G, B] = pale ? [214, 228, 255] : [255, 170, 90];
    for (let r = Math.floor(f.y) - 2; r <= Math.floor(f.y) + 2; r++) for (let c = Math.floor(f.x) - 2; c <= Math.floor(f.x) + 2; c++) {
      if (r < 0 || r >= N || c < 0 || c >= N) continue;
      const d = Math.hypot(c - f.x, r - f.y); if (d > 1.7) continue;
      const v = b * (1 - d / 1.7) ** 2, p = 3 * (r * N + c);
      buf[p] += R * v; buf[p + 1] += G * v; buf[p + 2] += B * v;
    }
  }
  for (const fd of foods) { const r = Math.round(fd.y), c = Math.round(fd.x); if (r >= 0 && r < N) { const p = 3 * (r * N + c); buf[p] += 200; buf[p + 1] += 180; buf[p + 2] += 110; } }
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const p = 3 * (r * N + c), o = 4 * ((N - 1 - r) * N + c);
    img.data[o] = Math.min(255, buf[p]); img.data[o + 1] = Math.min(255, buf[p + 1]); img.data[o + 2] = Math.min(255, buf[p + 2]); img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// the same fish, seen through CAM 01: small dots inside the tank in the CCTV picture
const camCanvases = $$('.fishcam').map((c) => [c, c.getContext('2d')]);
let camLast = 0;
function camFish(now) {
  if (now - camLast < 120) return; camLast = now;   // CCTV frame rate
  for (const [c, x] of camCanvases) {
    x.clearRect(0, 0, c.width, c.height);
    for (const f of fish) {
      const a = f.rest ? Math.max(.08, 1 - f.rest) * .8 : .85;
      x.fillStyle = f.kind === 'p' ? `rgba(214,228,255,${a})` : `rgba(255,170,90,${a})`;
      const px = Math.round((f.x / 15) * (c.width - 3)), py = Math.round(((15 - f.y) / 15) * (c.height - 2));
      x.fillRect(px, py, 2, 1); x.fillRect(px + (f.vx < 0 ? 2 : -1), py, 1, 1);
    }
  }
}

// only run while the tank or CAM 01 is on screen, at ~30fps
let onScreen = true, last = performance.now();
{
  const vis = new Set();
  const io = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? vis.add(e.target) : vis.delete(e.target))); onScreen = vis.size > 0; });
  [$('#tank'), $('#cam01')].forEach((el) => el && io.observe(el));
}
function frame(now) {
  if (!onScreen || document.hidden || now - last < 32) { if (!onScreen || document.hidden) last = now; requestAnimationFrame(frame); return; }
  const dt = Math.min(60, now - last); last = now; clock += dt;
  step(dt); render(); camFish(now); hud();
  requestAnimationFrame(frame);
}
hud(); render(); requestAnimationFrame(frame);

// ---------- shaking: the phone, or the mouse going back and forth over the tank ----------
let lastShake = 0, shakeTold = false;
async function shaken() {
  const now = Date.now(); if (now - lastShake < 900) return; lastShake = now;
  buzz([60, 40, 60]);
  for (const f of fish) if (!f.rest) { f.vx += rnd(-5, 5); f.vy += rnd(-3, 3); }
  $('#tank').classList.add('slosh'); setTimeout(() => $('#tank').classList.remove('slosh'), 600);
  if (!shakeTold && !dlgOpen) { shakeTold = true; await dialog(T, esc(COPY.dialogs.shake)); }
}
let mx = [], lastDir = 0;
function shakeByHand(e) {
  if (e.pointerType !== 'mouse') return;
  const dir = Math.sign(e.movementX); if (!dir || Math.abs(e.movementX) < 6) return;
  if (dir !== lastDir) { mx.push(Date.now()); lastDir = dir; }
  mx = mx.filter((t) => Date.now() - t < 700);
  if (mx.length >= 5) { mx = []; shaken(); }
}
let motionOn = false;
function listenMotion() {
  if (motionOn) return; motionOn = true;
  let lx = 0, ly = 0, lz = 0;
  addEventListener('devicemotion', (e) => {
    const a = e.accelerationIncludingGravity; if (!a) return;
    const d = Math.abs(a.x - lx) + Math.abs(a.y - ly) + Math.abs(a.z - lz);
    lx = a.x; ly = a.y; lz = a.z;
    if (d > 28) shaken();
  });
}
// the 2003 ActiveX bar asks for the motion sensor (iOS needs a tap to ask)
const ax = $('#axbar');
const needsAsk = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
if (!('DeviceMotionEvent' in window) || matchMedia('(pointer: fine)').matches) ax.hidden = true;
else if (!needsAsk) { listenMotion(); ax.hidden = true; }
ax.addEventListener('click', async () => {
  try { const r = await DeviceMotionEvent.requestPermission(); if (r === 'granted') { listenMotion(); ax.hidden = true; buzz(30); } }
  catch { ax.hidden = true; }
});

// ---------- the two pop-up windows ----------
// the tank and the machine never change place. the care programme and the wandering camera open by themselves
// as 2003 pop-up windows, close by themselves, and can be dragged by the title bar or closed with ×.
const narrow = matchMedia('(max-width: 760px)');
const pops = { care: $('#popCare'), tour: $('#popTour') };
// they sit outside <main>: main shakes with a CSS transform, and a fixed window inside a transformed box would scroll away.
document.body.append(pops.care, pops.tour);
const popT = {};
function openPop(name, ms) {
  const w = pops[name];
  if (narrow.matches) Object.entries(pops).forEach(([n, o]) => { if (n !== name && !o.hidden && !o.dataset.keep) closePop(n); });   // a phone shows one at a time
  if (w.hidden) { w.hidden = false; w.classList.remove('pop-in'); void w.offsetWidth; w.classList.add('pop-in'); buzz(12); }
  raise(w); dodge(w);
  clearTimeout(popT[name]); if (ms) popT[name] = setTimeout(() => closePop(name), ms);
}
function closePop(name) {
  const w = pops[name]; clearTimeout(popT[name]);
  if (w.dataset.keep) return;
  w.hidden = true;
  if (name === 'tour') { clearTimeout(tourT); scheduleTour(); }
}
// a window that opens by itself never sits on the machine: it moves to the other side (or, on a phone, the other end)
const hits = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
function dodge(w) {
  if (w.dataset.moved) return;   // you put it there yourself
  // try the four corners and keep the one that covers least of the machine and the tank
  const keep = ['#gacha .machine', '#gacha .gside', '#led', '#chute'].map((s) => $(s).getBoundingClientRect());
  const cover = (r) => keep.reduce((s, k) => s + Math.max(0, Math.min(r.right, k.right) - Math.max(r.left, k.left)) * Math.max(0, Math.min(r.bottom, k.bottom) - Math.max(r.top, k.top)), 0);
  const top0 = narrow.matches ? 8 : 70;
  const spots = [['auto', '8px', '8px', 'auto'], [`${top0}px`, '8px', 'auto', 'auto'], [`${top0}px`, 'auto', 'auto', '8px'], ['auto', 'auto', '8px', '8px']];   // top right bottom left
  const pref = w === pops.care ? [1, 0, 2, 3] : [3, 2, 0, 1];
  let best = null, bestC = Infinity;
  for (const i of pref) {
    const [tp, rt, bt, lf] = spots[i];
    Object.assign(w.style, { top: tp, right: rt, bottom: bt, left: lf });
    if (narrow.matches) { w.style.left = w.style.right = ''; }
    const c = cover(w.getBoundingClientRect());
    if (c < bestC - 1) { bestC = c; best = i; }
    if (c === 0) break;
  }
  const [tp, rt, bt, lf] = spots[best];
  Object.assign(w.style, { top: tp, right: rt, bottom: bt, left: lf });
  if (narrow.matches) { w.style.left = w.style.right = ''; }
}
let zTop = 60;
const raise = (w) => { w.style.zIndex = String(++zTop); };
Object.entries(pops).forEach(([name, w]) => {
  $('.x', w).addEventListener('click', () => { delete w.dataset.keep; closePop(name); });
  w.addEventListener('pointerdown', () => { raise(w); clearTimeout(popT[name]); });   // touching a window keeps it open
  // drag by the title bar
  const bar = $('[data-drag]', w);
  let sx, sy, ox, oy, drag = false;
  bar.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = w.getBoundingClientRect();
    drag = true; sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
    w.style.left = `${ox}px`; w.style.top = `${oy}px`; w.style.right = 'auto'; w.style.bottom = 'auto';
    bar.setPointerCapture(e.pointerId); w.classList.add('dragging'); w.dataset.moved = '1'; e.preventDefault();
  });
  bar.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const r = w.getBoundingClientRect();
    const x = Math.max(Math.min(0, innerWidth - r.width), Math.min(Math.max(0, innerWidth - r.width), ox + e.clientX - sx));   // whole width on screen, so × stays reachable
    const y = Math.max(0, Math.min(innerHeight - 30, oy + e.clientY - sy));   // title bar always on screen
    w.style.left = `${x}px`; w.style.top = `${y}px`;
  });
  const end = () => { drag = false; w.classList.remove('dragging'); };
  bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
});
$$('[data-open]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  if (a.dataset.open === 'popCare') cutIn(); else { openPop('tour', 14000); nextPlace(); }
}));

// ---------- 우리 물고기 돌보기 (CH 03) ----------
// snow, until something happens in the tank; then the programme is on for a few seconds.
const ch3 = $('#ch3'), ch3t = $('#ch3t'), careNo = $('#careNo'), eps = $('#eps');
let ch3T;
function cutIn(k = stage, ms = 6500) {
  openPop('care', ms + 2500);
  ch3t.textContent = COPY.care[k]; careNo.textContent = String(k + 1);
  ch3.classList.remove('on'); void ch3.offsetWidth; ch3.classList.add('on');
  $$('button', eps).forEach((b, i) => b.classList.toggle('now', i === k));
  clearTimeout(ch3T); ch3T = setTimeout(() => { ch3.classList.remove('on'); $$('button', eps).forEach((b) => b.classList.remove('now')); }, ms);
}
// 다시 보기: one button per episode aired so far
function careUpdate() {
  eps.innerHTML = COPY.care.map((_, k) => `<button type="button" data-k="${k}"${k > stage ? ' disabled' : ''} aria-label="${k + 1}회 다시 보기">${k + 1}</button>`).join('');
}
eps.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) { buzz(10); cutIn(Number(b.dataset.k)); } });
ch3.addEventListener('click', () => cutIn());
careUpdate();
// shortly after you arrive, today's episode comes on once, so you know what this window is
setTimeout(() => { if (!document.hidden) cutIn(); }, 3500);
// snow on the empty channel, only while the window is open
{
  const sc = $('.snow', ch3), sx = sc.getContext('2d'), si = sx.createImageData(sc.width, sc.height);
  let lastS = -1e9;
  const snow = (now) => {
    if (!pops.care.hidden && now - lastS > 70 && !ch3.classList.contains('on')) {
      lastS = now;
      for (let i = 0; i < si.data.length; i += 4) { const v = Math.random() * 150 | 0; si.data[i] = si.data[i + 1] = si.data[i + 2] = v; si.data[i + 3] = 255; }
      sx.putImageData(si, 0, 0);
    }
    if (!calm) requestAnimationFrame(snow);
  };
  requestAnimationFrame(snow);
}

// ---------- 순환 카메라: the wandering camera ----------
// it opens every so often (more often as the night goes on), shows one place after another every 6-10 s, then
// closes. the places open up with the night; from the tunnel on it sometimes drops to a child's eye height (about 1 m),
// always a little closer to the tank. at the end it stays in front of the tank.
const tourCam = $('#tourCam'), tourImg = $('#tourImg'), tourSign = $('#tourSign'), tourPlace = $('#tourPlace'), tourNote = $('#tourNote'), signsUl = $('#signs');
const srcOf = (t) => (t.img.startsWith('cam') ? `../../img/cam/${t.img}.jpg` : `../../img/${t.img}.jpg`);
let tourAt = -1, tourT, tourOpenT;
const placesNow = () => COPY.tour.filter((t) => t.stage <= stage && (stage === 4 ? t.tank : !t.tank));
function showPlace(t) {
  tourCam.classList.add('switch');
  setTimeout(() => {
    tourImg.src = srcOf(t); tourImg.alt = `${t.place} CCTV 화면`;
    tourSign.textContent = t.sign; tourPlace.textContent = `${t.cam} ${t.place}`;
    tourCam.classList.toggle('low', !!t.low);
    tourCam.classList.toggle('tankview', !!t.tank);
    tourNote.textContent = t.tank ? '대형 수조 앞, 높이 1m.' : t.low ? `${t.place}, 높이 1m.` : '관내를 차례로 비춥니다.';
    tourCam.classList.remove('switch');
  }, calm ? 0 : 160);
}
function nextPlace() {
  const ps = placesNow();
  const fresh = ps.filter((t) => t.stage === stage);   // the newest places come up more often
  const pool = fresh.length && Math.random() < 0.6 ? fresh : ps;
  let i = COPY.tour.indexOf(pool[Math.floor(Math.random() * pool.length)]);
  if (i === tourAt && ps.length > 1) i = COPY.tour.indexOf(ps[(ps.indexOf(COPY.tour[i]) + 1) % ps.length]);
  tourAt = i; showPlace(COPY.tour[i]);
  clearTimeout(tourT); if (stage < 4 && !pops.tour.hidden) tourT = setTimeout(nextPlace, 6000 + Math.random() * 4000);
}
function scheduleTour(first) {
  clearTimeout(tourOpenT);
  if (stage === 4) return;
  const wait = first ? 14000 : [38000, 30000, 24000, 18000][stage] + Math.random() * 8000;
  tourOpenT = setTimeout(() => {
    if (document.hidden || !pops.care.hidden && narrow.matches) return scheduleTour();
    openPop('tour', 13000 + Math.random() * 5000); nextPlace();
  }, wait);
}
function signsUpdate() {
  const seen = []; COPY.tour.forEach((t) => { if (t.stage <= stage && !seen.includes(t.sign)) seen.push(t.sign); });
  signsUl.innerHTML = seen.map((s) => `<li>${esc(s)}</li>`).join('');
}
// a new stage: once the broadcast has had its say, the camera goes to look
function tourAfterStage() {
  clearTimeout(tourOpenT);
  tourOpenT = setTimeout(() => {
    if (stage === 4) { pops.tour.dataset.keep = '1'; openPop('tour'); nextPlace(); }
    else { openPop('tour', 15000); nextPlace(); }
  }, narrow.matches ? 9500 : 2500);
}
tourCam.addEventListener('click', () => { if (stage < 4) nextPlace(); });
signsUpdate(); showPlace(placesNow()[0] || COPY.tour[0]);
if (stage === 4) { pops.tour.dataset.keep = '1'; setTimeout(() => { openPop('tour'); nextPlace(); }, 5000); } else scheduleTour(true);

// the ending: at turn 10 the camera reaches the tank at child height. a small hand on the glass,
// where your hand is.
const feedState = $('#feedState');
function showHand(col) {
  const left = `${50 + (col / 16) * 22}%`;   // on the tank's glass, in both pictures
  [$('#feed'), tourCam].forEach((el) => {
    let h = $('.hand', el); if (!h) { h = document.createElement('i'); h.className = 'hand'; el.appendChild(h); }
    h.style.left = left;
  });
  feedState.textContent = '관람객 1';
}
function handOnGlass() {
  if (stage !== 4 || store.get('hand')) return;
  store.set('hand', String(Math.round(tx)));
  showHand(tx); buzz([40, 80, 40]);
  pops.tour.dataset.keep = '1'; openPop('tour'); showPlace(COPY.tour.find((t) => t.tank));
}

// ---------- the lobby 뽑기 ----------
const knob = $('#knob'), chute = $('#chute'), left = $('#gLeft'), card = $('#gCard');
const CAP_COL = ['#ff9a4a', '#ffb347', '#ffc861', '#e8eefc', '#e8eefc', '#e8eefc', '#e8eefc', '#e8eefc', '#e8eefc', '#cfd3da'];
const setLeft = () => { left.textContent = String(TURNS - pulls); $('#gacha').classList.toggle('empty', pulls >= TURNS); $$('.globe i').forEach((b, i) => (b.hidden = i < pulls)); };
setLeft();
let turning = false, acc = 0, lastA = 0, nextTick = 90, ready = true;
const angle = (e) => { const r = knob.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
let accAtDown = 0;
knob.addEventListener('pointerdown', (e) => { if (pulls >= TURNS || !ready) return; turning = true; accAtDown = acc; knob.setPointerCapture(e.pointerId); lastA = angle(e); });
knob.addEventListener('pointermove', (e) => {
  if (!turning) return;
  let a = angle(e), d = a - lastA; if (d > 180) d -= 360; if (d < -180) d += 360; lastA = a;
  if (d > 0) acc += d;                      // it only turns one way
  knob.style.setProperty('--a', `${acc}deg`);
  if (acc >= nextTick) { nextTick += 90; buzz(18); }
  if (acc >= 360) { turning = false; dispense(); }
});
// a tap (no real turning) also works: each tap is a quarter turn, four taps and the capsule drops
const stop = () => {
  if (turning && ready && acc - accAtDown < 12) {
    acc = (Math.floor(acc / 90) + 1) * 90; nextTick = acc + 90;
    knob.style.setProperty('--a', `${acc}deg`); buzz(18);
    if (acc >= 360) dispense();
  }
  turning = false;
};
knob.addEventListener('pointerup', stop); knob.addEventListener('pointercancel', stop);
knob.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && ready && pulls < TURNS) { e.preventDefault(); acc = 360; knob.style.setProperty('--a', '360deg'); dispense(); } });

function dispense() {
  ready = false; acc = 0; nextTick = 90;
  setTimeout(() => knob.style.setProperty('--a', '0deg'), 400);
  buzz([30, 30, 60]);
  const i = pulls;
  const cap = document.createElement('button'); cap.type = 'button'; cap.className = 'capsule'; cap.setAttribute('aria-label', '캡슐 열기');
  cap.style.setProperty('--c', CAP_COL[i]);
  chute.innerHTML = ''; chute.appendChild(cap);
  card.hidden = true; $('#gTip').hidden = false;
  cap.addEventListener('click', () => openCap(i, cap), { once: true });
  cap.focus({ preventScroll: true });
}
function openCap(i, cap) {
  cap.classList.add('open'); buzz(25); $('#gTip').hidden = true;
  pulls = i + 1; store.set('pulls', String(pulls)); setLeft();
  const prev = stage; stage = stageOf(pulls);
  const c = COPY.capsules[i];
  setTimeout(() => {
    chute.innerHTML = '';
    card.hidden = false;
    card.className = 'gcard' + (i >= 3 ? ' pale' : '') + (i === TURNS - 1 ? ' empty' : '');
    card.innerHTML = `<canvas width="12" height="8" aria-hidden="true"></canvas><b>${esc(c.label)}</b><p>${esc(c.card)}</p>`;
    sprite($('canvas', card), i);
    // what the capsule does to the tank
    if (i < 3) { [6, 8, 10].forEach((x, k) => setTimeout(() => dropFood(x + rnd(-1, 1)), k * 260)); }
    else if (i < TURNS - 1) { addFish('p', 'top'); if (i >= 6) setTimeout(() => restOne(false), 1200); }
    else { while (fish.filter((f) => f.kind === 'p').length < 12) addFish('p', 'top'); fish.forEach((f) => { if (f.kind === 'o' && !f.rest) f.rest = 0.001; }); }
    setMsg(); cutIn(); careUpdate(); hud(); setTimeout(hud, 1300);
    if (stage !== prev) { signsUpdate(); tourAfterStage(); }
    ready = true;
  }, 450);
}
function sprite(c, i) {
  const x = c.getContext('2d');
  if (i === TURNS - 1) { x.fillStyle = '#9aa0aa'; x.fillRect(2, 2, 8, 1); x.fillRect(2, 5, 6, 1); return; }   // a slip of paper, nothing else
  if (i < 3) { x.fillStyle = '#c98a3a'; [[3, 3], [5, 4], [7, 3], [4, 5], [6, 6], [8, 5]].forEach(([a, b]) => x.fillRect(a, b, 1, 1)); return; }
  const px = ['..........', '..####..#.', '.######.##', '#.######..', '.######.##', '..####..#.'];
  x.fillStyle = 'rgb(214,228,255)';
  px.forEach((row, y) => [...row].forEach((ch, xx) => { if (ch === '#') x.fillRect(xx + 1, y + 1, 1, 1); }));
  x.fillStyle = '#000'; x.fillRect(3, 3, 1, 1);
}

if (store.get('hand')) showHand(Number(store.get('hand')));

// ---------- words on the page ----------
$('#ticker').textContent = [...COPY.ticker, ...COPY.ticker].join('  ─  ');
$('#rules').innerHTML = COPY.rules.map((r) => `<li>${esc(r)}</li>`).join('');
$('#hours').addEventListener('click', () => dialog(T, esc(COPY.dialogs.closed)));
$('#closeT').textContent = COPY.closing.title;
$('#closeLine').textContent = COPY.closing.line;

// how long you have stayed after closing
const t0 = Date.now(), stayLine = $('#stayLine');
const [s0, s1] = COPY.closing.stay.split('{t}');
stayLine.innerHTML = `${esc(s0)}<b id="stay">00:00</b>${esc(s1 || '')}`;
const stayB = $('#stay');
setInterval(() => { const e = Math.floor((Date.now() - t0) / 1000); stayB.textContent = `${pad(Math.floor(e / 60))}:${pad(e % 60)}`; }, 1000);

// ---------- the guestbook remembers you, from before you came ----------
const gbList = $('#gbList'), gbForm = $('#gbForm');
const gbSaved = () => { try { return JSON.parse(store.get('gb') || '[]'); } catch { return []; } };
function entry({ who, msg, when, cls = '' }) {
  const li = document.createElement('li'); li.className = cls;
  li.innerHTML = `<div class="gh"><b>${esc(who)}</b><span>${esc(when)}</span></div><p>${esc(msg)}</p>`;
  return li;
}
const stamp = (d = new Date()) => `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
COPY.guestbook_seed.slice().reverse().forEach((s) => gbList.append(entry(s)));
function renderGb() {
  $$('li.mine, li.reply, li.old', gbList).forEach((l) => l.remove());
  gbSaved().forEach((m) => gbList.prepend(entry({ ...m, cls: 'mine' })));
  const n = name();
  if (n) gbList.append(entry({ who: n, msg: COPY.guestbook_old, when: '2003.03.27 21:41', cls: 'old' }));   // under your name, from long ago
}
gbForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const who = gbForm.who.value.trim().slice(0, 12), msg = gbForm.msg.value.trim().slice(0, 120);
  if (!who || !msg) return;
  store.set('name', who);
  const list = gbSaved(); list.push({ who, msg, when: stamp() }); store.set('gb', JSON.stringify(list.slice(-5)));
  gbForm.msg.value = '';
  renderGb(); buzz(15);
  setTimeout(() => { gbList.prepend(entry({ who: '관리실', msg: COPY.guestbook_reply.replace('{name}', who), when: stamp(), cls: 'reply' })); buzz(30); }, 4200);
  setTimeout(() => { const o = $('li.old', gbList); if (o) { o.classList.add('found'); o.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); } }, 9000);
});
if (name()) gbForm.who.value = name();
renderGb();

// ---------- the page notices you ----------
const viewers = $('#viewers');
if (!calm) {
  const visit = () => { viewers.textContent = '2'; viewers.classList.add('more'); setTimeout(() => { viewers.textContent = '1'; viewers.classList.remove('more'); }, 7000); };
  setTimeout(visit, 40000); setInterval(visit, 170000);
}
// long-press / right click: the 2003 "no right click" alert
addEventListener('contextmenu', (e) => {
  if (e.target.closest('input, textarea')) return;
  e.preventDefault(); buzz(40);
  dialog(T, esc(COPY.dialogs.right_click));
});
// leaving the tab and coming back
let leftAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { leftAt = Date.now(); return; }
  const away = Math.round((Date.now() - leftAt) / 1000);
  if (!leftAt || away < 6 || dlgOpen) return;
  buzz([40, 60, 40]);
  dialog(T, esc(COPY.dialogs.away).replace('{mmss}', `${pad(Math.floor(away / 60))}:${pad(away % 60)}`));
});
// sitting still
let idleT;
const idle = () => {
  clearTimeout(idleT);
  idleT = setTimeout(async () => {
    if (dlgOpen || document.hidden) return idle();
    const v = await dialog(T, esc(COPY.dialogs.idle_q), ['예', '아니오'], '?');
    if (v === 1) await dialog(T, esc(COPY.dialogs.idle_no), ['확인'], '?');
    idle();
  }, 45000);
};
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => addEventListener(ev, idle, { passive: true }));
idle();
