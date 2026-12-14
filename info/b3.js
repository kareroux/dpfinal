// /info v14: 폐장 후 아쿠아리움, 마지막 관람객. the aquarium's own ordinary homepage. the tank and the machine are the page;
// the closing announcement and the CCTV are pop-up windows. Same night as the live tank cameras (/demo), on a phone, by finger.
// The night guard watches the building after closing. Twelve visitors never left. Each turn of the lobby 뽑기:
//   one visitor is gone from the CCTV (a flicker of static, then the same place empty) and one fish falls into the empty tank.
//   fish 1-11 are orange, fish 12 is white and it is the twelfth visitor, the one wearing your guestbook name. After turn 12
//   only the white fish follows your hand. Nothing here says so. Nothing here talks to the lamps; that is /demo's job. Words live in copy.js.
import { COPY } from './copy.js?v=14';   // versioned so a phone never mixes an old copy.js with this file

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
const TURNS = COPY.capsules.length;   // 12

// ---------- feedback: vibrate where the phone can, a small nudge where it cannot ----------
function buzz(pattern = 20) {
  // browsers block vibrate() until the page has been tapped once; skip it quietly until then
  if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { try { navigator.vibrate(pattern); } catch { /* blocked */ } }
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
// ?b3=p7 jumps to turn 7 (for the presentation), ?b3=reset clears everything this page remembers. both are removed from the URL
// afterwards, so a reload keeps the state.
const qp = new URLSearchParams(location.search), q = qp.get('b3');
if (q === 'reset') {
  try { Object.keys(localStorage).filter((k) => k.startsWith('b3.')).forEach((k) => localStorage.removeItem(k)); } catch { /* private mode */ }
} else if (q && /^p\d+$/.test(q)) store.set('pulls', String(Math.min(TURNS, Number(q.slice(1)))));
if (q) { qp.delete('b3'); const u = location.pathname + (qp.toString() ? '?' + qp : '') + location.hash; try { history.replaceState(null, '', u); } catch { /* ignore */ } }
let pulls = Math.min(TURNS, Number(store.get('pulls') || 0));
// 12 turns -> 6 announcement lines: 1-2, 3-4, 5-6, 7-8, 9-11, 12 (turn 0 airs line 1 on arrival)
const lineOf = (p) => (p <= 2 ? 0 : p <= 4 ? 1 : p <= 6 ? 2 : p <= 8 ? 3 : p < TURNS ? 4 : 5);
const msgOf = (p) => (p === 0 ? 0 : p < TURNS ? 1 : 2);

// ---------- the tank: 16x16, row 0 at the bottom, like the lamp ----------
// it starts empty. every turn one fish falls in from the top: fish 1-11 are orange, fish 12 is white.
const N = 16;
const cv = $('#led'), g = cv.getContext('2d'), img = g.createImageData(N, N);
const tankMsg = $('#tankMsg'), nO = $('#nO'), nP = $('#nP');
const fish = [], splashes = [];
const rnd = (a, b) => a + Math.random() * (b - a);
const FALL = 1.0;   // seconds a new fish takes to fall
function addFish(i, falling) {
  const f = { kind: i === TURNS - 1 ? 'w' : 'o', x: rnd(2, 13), y: rnd(2, 12), vx: rnd(-1, 1), vy: rnd(-.5, .5), glow: 0 };
  if (falling) { f.fall = { t: 0, y1: rnd(5, 10) }; f.x = rnd(4, 11); f.y = 16.5; f.vx = f.vy = 0; }
  fish.push(f); return f;
}
// rebuild tonight from the saved turn count
for (let i = 0; i < pulls; i++) addFish(i);
window.__b3 = { fish };   // read-only peek for tests

const setMsg = () => { tankMsg.textContent = COPY.tank_msgs[msgOf(pulls)] || ''; };
setMsg();
let hudO = -1, hudW = -1;
const feedState = $('#feedState'), logTank = $('#logTank');
function hud() {
  const o = fish.filter((f) => f.kind === 'o').length, w = fish.length - o;
  if (o !== hudO) { hudO = o; nO.textContent = o; }
  if (w !== hudW) { hudW = w; nP.textContent = w; }
  feedState.textContent = `수조 ${fish.length}`; logTank.textContent = String(fish.length);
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
cv.addEventListener('pointerdown', (e) => { touching = true; cv.setPointerCapture(e.pointerId); pointAt(e); });
cv.addEventListener('pointermove', (e) => { if (touching || e.pointerType === 'mouse') { if (e.pointerType === 'mouse') touching = true; pointAt(e); shakeByHand(e); } });
const lift = () => { if (touching) scatter(tx, ty); touching = false; };
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && lift());

function scatter(x, y) {
  for (const f of fish) {
    if (f.fall) continue;
    const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy) || 1;
    if (d < 5) { f.vx += (dx / d) * 4; f.vy += (dy / d) * 2; }
  }
}

function step(dt) {
  const s = dt / 1000, done = pulls >= TURNS;
  for (let k = splashes.length - 1; k >= 0; k--) { splashes[k].t += s; if (splashes[k].t > 0.7) splashes.splice(k, 1); }
  for (const f of fish) {
    if (f.fall) {   // falling in from the top, then a small splash of light where it lands
      f.fall.t += s;
      const p = Math.min(1, f.fall.t / FALL);
      f.y = 16.5 + (f.fall.y1 - 16.5) * p * p;
      if (p >= 1) { splashes.push({ x: f.x, y: f.y, t: 0 }); f.vy = -.4; delete f.fall; buzz(8); }
      continue;
    }
    let ax = rnd(-3, 3), ay = rnd(-1.5, 1.5), rush = false;
    if (touching && tx >= 0) {
      const dx = tx - f.x, dy = Math.min(ty, 4) - f.y, d = Math.hypot(dx, dy) || 1;
      // before the twelfth turn the orange fish come to the finger; after it only the white one does, and the orange ones keep away
      if (f.kind === (done ? 'w' : 'o')) { if (d < (done ? 24 : 11)) { ax += (dx / d) * 10; ay += (dy / d) * 10; rush = true; f.glow = Math.min(1, f.glow + s * 1.2); } }
      else if (d < 9) { ax -= (dx / d) * 9; ay -= (dy / d) * 9; }
    }
    for (const o of fish) {
      if (o === f || o.fall) continue;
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
function glowAt(x, y, rad, b, R, G, B) {
  for (let r = Math.floor(y) - 3; r <= Math.floor(y) + 3; r++) for (let c = Math.floor(x) - 3; c <= Math.floor(x) + 3; c++) {
    if (r < 0 || r >= N || c < 0 || c >= N) continue;
    const d = Math.hypot(c - x, r - y); if (d > rad) continue;
    const v = b * (1 - d / rad) ** 2, p = 3 * (r * N + c);
    buf[p] += R * v; buf[p + 1] += G * v; buf[p + 2] += B * v;
  }
}
function render() {
  const sh = 0.13 + 0.03 * Math.sin(clock / 2200);
  for (let i = 0; i < N * N; i++) { buf[3 * i] = 40 * sh; buf[3 * i + 1] = 90 * sh; buf[3 * i + 2] = 255 * sh; }
  for (const f of fish) {
    const white = f.kind === 'w';
    const b = (white ? 0.9 : 0.8) + 0.2 * f.glow;
    const [R, G, B] = white ? [225, 236, 255] : [255, 170, 90];
    glowAt(f.x, f.y, 1.7, b, R, G, B);
    if (f.fall) glowAt(f.x, f.y + 1.6, 1.2, b * .45, R, G, B);   // a short streak above the falling fish
  }
  for (const sp of splashes) {   // an expanding ring of light
    const k = sp.t / 0.7, rad = 0.8 + k * 2.4;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const d = Math.abs(Math.hypot(c - sp.x, r - sp.y) - rad); if (d > .9) continue;
      const v = (1 - d / .9) * (1 - k) * .9, p = 3 * (r * N + c);
      buf[p] += 190 * v; buf[p + 1] += 220 * v; buf[p + 2] += 255 * v;
    }
  }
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
    const at = (f) => [Math.round((f.x / 15) * (c.width - 3)), Math.round(((15 - f.y) / 15) * (c.height - 2))];
    for (const f of fish) {
      x.fillStyle = f.kind === 'w' ? 'rgba(225,236,255,.95)' : 'rgba(255,170,90,.85)';
      const [px, py] = at(f);
      x.fillRect(px, py, 2, 1); x.fillRect(px + (f.vx < 0 ? 2 : -1), py, 1, 1);
      if (f.fall) { x.fillStyle = 'rgba(225,236,255,.35)'; x.fillRect(px, py - 3, 1, 2); }
    }
    for (const sp of splashes) {
      const [px, py] = at(sp), k = sp.t / 0.7, rr = 2 + Math.round(k * 7);
      x.fillStyle = `rgba(200,225,255,${(1 - k) * .8})`;
      x.fillRect(px - rr, py, 2, 1); x.fillRect(px + rr, py, 2, 1); x.fillRect(px, py - Math.ceil(rr / 3), 2, 1);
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
  for (const f of fish) if (!f.fall) { f.vx += rnd(-5, 5); f.vy += rnd(-3, 3); }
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
// the tank and the machine never change place. the closing announcement and the CCTV open by themselves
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
}
// a window that opens by itself never sits on the machine or on the other window: it moves to the other side (or, on a phone, the other end)
const hits = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
function dodge(w) {
  if (w.dataset.moved) return;   // you put it there yourself
  // try the four corners and keep the one that covers least of the machine and the tank
  const keep = ['#gacha .machine', '#gacha .gside', '#led', '#chute'].map((s) => $(s).getBoundingClientRect());
  Object.values(pops).forEach((o) => { if (o !== w && !o.hidden) keep.push(o.getBoundingClientRect()); });   // and not on the other open window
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
  if (a.dataset.open === 'popCare') cutIn(); else openPop('tour', 14000);
}));

// ---------- CH 03 폐장 안내 ----------
// snow, until something happens in the tank; then the announcement is on for a few seconds.
const ch3 = $('#ch3'), ch3t = $('#ch3t'), careNo = $('#careNo'), eps = $('#eps');
let ch3T;
function cutIn(k = lineOf(pulls), ms = 6500) {
  openPop('care', ms + 2500);
  ch3t.textContent = COPY.care[k]; careNo.textContent = String(k + 1);
  ch3.classList.remove('on'); void ch3.offsetWidth; ch3.classList.add('on');
  $$('button', eps).forEach((b, i) => b.classList.toggle('now', i === k));
  clearTimeout(ch3T); ch3T = setTimeout(() => { ch3.classList.remove('on'); $$('button', eps).forEach((b) => b.classList.remove('now')); }, ms);
}
// 다시 보기: one button per announcement aired so far
function careUpdate() {
  eps.innerHTML = COPY.care.map((_, k) => `<button type="button" data-k="${k}"${k > lineOf(pulls) ? ' disabled' : ''} aria-label="${k + 1}번 다시 보기">${k + 1}</button>`).join('');
}
eps.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) { buzz(10); cutIn(Number(b.dataset.k)); } });
ch3.addEventListener('click', () => cutIn());
careUpdate();
// shortly after you arrive, the first announcement comes on once, so you know what this window is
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

// ---------- 관내 CCTV: twelve tiles, one visitor standing in each ----------
// every visitor is an ordinary person seen from behind, far away, standing still and swaying a little.
// each turn empties one tile, in a fixed order: the tile flickers with static for 0.6 s and shows the same place without the person.
// the person is never seen leaving. the last tile (the lobby) holds a small figure with the guestbook name on a tag.
const WHO = {   // viewBox 0 0 20 44 (adult) / 0 0 20 36 (child); the fill is currentColor
  adult: '<svg viewBox="0 0 20 44" aria-hidden="true"><circle cx="10" cy="8" r="3.6"/><path d="M3.5 15.5Q3.5 12.6 7 12.2H13Q16.5 12.6 16.5 15.5L17 28H14V43H10.8V29H9.2V43H6V28H3Z"/></svg>',
  bag: '<svg viewBox="0 0 20 44" aria-hidden="true"><circle cx="10" cy="8" r="3.6"/><path d="M3.5 15.5Q3.5 12.6 7 12.2H13Q16.5 12.6 16.5 15.5L17 28H14V43H10.8V29H9.2V43H6V28H3Z"/><rect x="4.6" y="14" width="10.8" height="12" rx="2.2" fill="#1b2128"/></svg>',
  child: '<svg viewBox="0 0 20 36" aria-hidden="true"><circle cx="10" cy="8" r="4.3"/><path d="M4.6 15.4Q4.6 13 7.6 12.6H12.4Q15.4 13 15.4 15.4L15.8 25H13.5V35H10.6V26H9.4V35H6.5V25H4.2Z"/></svg>',
  tag: '<svg viewBox="0 0 20 36" aria-hidden="true"><circle cx="10" cy="8" r="4.3"/><path d="M4.6 15.4Q4.6 13 7.6 12.6H12.4Q15.4 13 15.4 15.4L15.8 25H13.5V35H10.6V26H9.4V35H6.5V25H4.2Z"/><rect x="7" y="16" width="6" height="4.2" rx=".6" fill="#e8eefc"/></svg>',
};
WHO.tall = WHO.adult;
const HEIGHT = { adult: 46, tall: 60, child: 36, bag: 48, tag: 38 };   // % of the tile
const cctv = $('#cctv');
cctv.innerHTML = COPY.tour.map((t, i) => `<div class="ct${i < pulls ? ' gone' : ''}" data-i="${i}" role="img" aria-label="${esc(t.cam)} ${esc(t.place)}">
  <img src="${t.img.startsWith('cam') ? `img/cam/${t.img}.jpg` : `img/${t.img}.jpg`}" alt="" loading="lazy">
  <span class="who ${t.who === 'tall' ? 'tall' : ''}" style="--x:${t.x}%;--h:${HEIGHT[t.who]}%;--d:${-(i * 0.7).toFixed(1)}s" aria-hidden="true">${WHO[t.who]}</span>
  <i class="st" aria-hidden="true"></i>
  <span class="cl">${esc(t.cam)} ${esc(t.place)}</span><span class="ck">21:40</span>${i === TURNS - 1 ? '<span class="nm"></span>' : ''}
</div>`).join('');
const tiles = $$('.ct', cctv);
// the lobby tile shows the guestbook name (or 관람객) on the OSD
const visitorName = () => name() || '관람객';
const cctvName = () => { $('.nm', tiles[TURNS - 1]).textContent = visitorName(); };
cctvName();
// the OSD clock of every tile
const tileClock = () => { const d = new Date(), s = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; $$('.ck', cctv).forEach((c) => (c.textContent = s)); };
tileClock(); setInterval(() => { if (!pops.tour.hidden) tileClock(); }, 1000);
// turn i's tile: static for 0.6 s, the person is gone while the screen is covered
function flick(i) {
  const t = tiles[i]; if (!t || t.classList.contains('gone')) return;
  if (calm) { t.classList.add('gone'); return; }
  t.classList.add('flick');
  setTimeout(() => t.classList.add('gone'), 300);
  setTimeout(() => t.classList.remove('flick'), 650);
}
// after a turn the guard's screen opens and shows the tile going dark; after the twelfth it stays open
function cctvTurn(i) {
  setTimeout(() => {
    if (i === TURNS - 1) pops.tour.dataset.keep = '1';
    openPop('tour', 12000);
    setTimeout(() => flick(i), 350);
  }, narrow.matches ? 3400 : 1300);
}
// first visit: the guard's screen opens by itself once. after the last turn it is already there
if (pulls >= TURNS) { pops.tour.dataset.keep = '1'; setTimeout(() => openPop('tour'), 5000); }
else {
  const first = () => {
    if (document.hidden || (narrow.matches && !pops.care.hidden)) { setTimeout(first, 8000); return; }
    if (pops.tour.hidden) openPop('tour', 12000);
  };
  setTimeout(first, 14000);
}

// ---------- 야간 근무일지 ----------
// one line per turn, rebuilt from the saved turn count, so it is still there after a reload
const logL = $('#logL'), logNone = $('#logNone');
const logLine = (n) => {   // n = 1..12
  const t = COPY.tour[n - 1], m = 40 + n;
  return `<li><time>21:${pad(m % 60)}</time> ${esc(t.cam)} 관람객 안내 완료 (잔류 ${TURNS - n}명)</li>`;
};
function renderLog() {
  let h = ''; for (let n = 1; n <= pulls; n++) h += logLine(n);
  if (pulls >= TURNS) h += '<li class="last">잔류 관람객 0, 이상 없음</li>';
  logL.innerHTML = h; logNone.hidden = pulls > 0;
}
renderLog();

// ---------- the lobby 뽑기 ----------
const knob = $('#knob'), chute = $('#chute'), left = $('#gLeft'), card = $('#gCard');
const CAP_COL = ['#ff9a4a', '#ffb347', '#ffc861', '#ff9a4a', '#ffb347', '#ffc861', '#ff9a4a', '#ffb347', '#ffc861', '#ff9a4a', '#ffb347', '#e8eefc'];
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
  const c = COPY.capsules[i];
  const label = name() ? c.label.replace('{name}', name()) : '관람객님의 물고기';   // the twelfth capsule carries the guestbook name
  setTimeout(() => {
    chute.innerHTML = '';
    card.hidden = false;
    card.className = 'gcard' + (i === TURNS - 1 ? ' pale' : '');
    card.innerHTML = `<canvas width="12" height="8" aria-hidden="true"></canvas><b>${esc(label)}</b><p>${esc(c.card)}</p>`;
    sprite($('canvas', card), i);
    // what the capsule does: a fish falls into the tank, the announcement airs, the log gains a line, the guard's screen goes dark in one tile
    addFish(i, true);
    setMsg(); cutIn(); careUpdate(); renderLog(); hud();
    cctvTurn(i);
    ready = true;
  }, 450);
}
function sprite(c, i) {
  const x = c.getContext('2d');
  const px = ['..........', '..####..#.', '.######.##', '#.######..', '.######.##', '..####..#.'];
  x.fillStyle = i === TURNS - 1 ? 'rgb(225,236,255)' : 'rgb(255,170,90)';
  px.forEach((row, y) => [...row].forEach((ch, xx) => { if (ch === '#') x.fillRect(xx + 1, y + 1, 1, 1); }));
  x.fillStyle = '#000'; x.fillRect(3, 3, 1, 1);
}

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
  renderGb(); cctvName(); buzz(15);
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

