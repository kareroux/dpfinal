// /info v2: 미디어관 11층, as the building's own ordinary homepage. the tank and the machine are the page;
// the broadcast and the wandering camera are pop-up windows.
// The ten-turn story (food, pale fish, resting fish, the hand on the glass) now plays only at the exhibition
// computer (/demo). Here everything stays at the first night: 12 orange fish, a machine you can turn but that
// sends its capsules to the exhibition, a broadcast that comes on once, a camera that walks its first rounds.
// Nothing here talks to the lamps; that is /demo's job. Words live in copy.js.
import { COPY } from './copy.js?v=17b1';   // versioned so a phone never mixes an old copy.js with this file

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
const TURNS = 10;   // the machine always shows a full globe

// ---------- phone-first: how much may pop up by itself ----------
const narrow = matchMedia('(max-width: 760px)');
const coarse = matchMedia('(pointer: coarse)');
const phone = () => narrow.matches || coarse.matches;
let lastPT = 'mouse';   // pointer type of the last press, so a long press is not mistaken for a right click
addEventListener('pointerdown', (e) => { lastPT = e.pointerType || 'mouse'; }, { capture: true, passive: true });
// every pop-up or dialog that opens by itself counts here; the total per visit is small and nothing opens on top of another
let autoShown = 0;
const AUTO_MAX = 3;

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
    if (dlgOpen) return res(-1);   // never two dialogs at once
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
const T = '미디어관';
// something is already on screen: an automatic window waits (or gives up) instead of stacking
const busy = () => dlgOpen || !pops.care.hidden || !pops.tour.hidden;

// ---------- the night: always the first one ----------
// older versions kept the turn count and the hand print; clear them so a returning visitor is not stuck mid-story
['pulls', 'hand'].forEach((k) => { try { localStorage.removeItem('b3.' + k); } catch { /* private mode */ } });

// ---------- the tank: 16x16, row 0 at the bottom, like the lamp ----------
const N = 16;
// the tank window left /info in v16d; the fish still swim offscreen and show up on CAM 01
const cv = $('#led') || Object.assign(document.createElement('canvas'), { width: 16, height: 16 }), g = cv.getContext('2d'), img = g.createImageData(N, N);
const tankMsg = $('#tankMsg') || {}, nO = $('#nO') || {};
const fish = [], foods = [];
let watchFish = null;   // the fish that holds still on CAM 03 (see the long press)
const rnd = (a, b) => a + Math.random() * (b - a);
for (let i = 0; i < 12; i++) fish.push({ x: rnd(2, 13), y: rnd(2, 12), vx: rnd(-1, 1), vy: rnd(-.5, .5), glow: 0 });
tankMsg.textContent = COPY.tank_msg;
nO.textContent = String(fish.length);

// your finger is the hand. the lamp has 4 sensors along the bottom; here the whole glass counts.
let touching = false, tx = -1, ty = -1;
function pointAt(e) {
  const r = cv.getBoundingClientRect();
  const nx = Math.max(0, Math.min(.999, (e.clientX - r.left) / r.width)), ny = Math.max(0, Math.min(.999, (e.clientY - r.top) / r.height));
  const s = Math.floor(nx * 4);
  if (s !== Math.floor(tx / 4)) buzz(10);
  tx = nx * N; ty = (1 - ny) * N;
}
// The hand-follow and feeding are the exhibition demo's job (/demo, with the real lamp).
// Here the tank is only a recording: the fish swim on their own and nothing reacts to touch.
const TANK_INTERACTIVE = false;
if (TANK_INTERACTIVE) {
cv.addEventListener('pointerdown', (e) => { touching = true; cv.setPointerCapture(e.pointerId); pointAt(e); });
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
}
function dropFood(x) { foods.push({ x: Math.max(.5, Math.min(14.5, x)), y: 15.5 }); buzz(10); }

function scatter(x, y) {
  for (const f of fish) {
    const dx = f.x - x, dy = f.y - y, d = Math.hypot(dx, dy) || 1;
    if (d < 5) { f.vx += (dx / d) * 4; f.vy += (dy / d) * 2; }
  }
}

function step(dt) {
  const s = dt / 1000;
  for (let k = foods.length - 1; k >= 0; k--) { foods[k].y -= 1.6 * s; if (foods[k].y < 0.2) foods.splice(k, 1); }
  for (const f of fish) {
    if (f.still) { f.vx = f.vy = 0; continue; }   // the one that is watching you
    let ax = rnd(-3, 3), ay = rnd(-1.5, 1.5), rush = false;
    if (touching && tx >= 0) {   // the orange fish come to your finger
      const dx = tx - f.x, dy = Math.min(ty, 4) - f.y, d = Math.hypot(dx, dy) || 1;
      if (d < 11) { ax += (dx / d) * 10; ay += (dy / d) * 10; rush = true; f.glow = Math.min(1, f.glow + s * 1.2); }
    }
    if (foods.length) {
      let best = null, bd = 99;
      for (const fd of foods) { const d = Math.hypot(fd.x - f.x, fd.y - f.y); if (d < bd) { bd = d; best = fd; } }
      ax += ((best.x - f.x) / (bd || 1)) * 12; ay += ((best.y - f.y) / (bd || 1)) * 12; rush = true;
      if (bd < .8) { foods.splice(foods.indexOf(best), 1); f.glow = 1; }
    }
    for (const o of fish) {
      if (o === f) continue;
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
    const b = 0.8 + 0.2 * f.glow, R = 255, G = 170, B = 90;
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
    x.fillStyle = 'rgba(255,170,90,.85)';
    for (const f of fish) {
      const px = Math.round((f.x / 15) * (c.width - 3)), py = Math.round(((15 - f.y) / 15) * (c.height - 2));
      if (f.still) {   // white, square on to the camera, two dark eyes
        x.fillStyle = 'rgba(244,244,236,.95)'; x.fillRect(px - 1, py - 1, 4, 3);
        x.fillStyle = '#000'; x.fillRect(px, py, 1, 1); x.fillRect(px + 2, py, 1, 1);
        x.fillStyle = 'rgba(255,170,90,.85)'; continue;
      }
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
  step(dt); render(); camFish(now);
  requestAnimationFrame(frame);
}
render(); requestAnimationFrame(frame);

// ---------- shaking: the phone, or the mouse going back and forth over the tank ----------
let lastShake = 0, shakeTold = false;
async function shaken() {
  const now = Date.now(); if (now - lastShake < 900) return; lastShake = now;
  buzz([60, 40, 60]);
  for (const f of fish) { f.vx += rnd(-5, 5); f.vy += rnd(-3, 3); }
  $('#tank')?.classList.add('slosh'); setTimeout(() => $('#tank')?.classList.remove('slosh'), 600);
  // phones shake by accident all the time: only the slosh there. a mouse shake may tell you once.
  if (!phone() && !shakeTold && !busy() && autoShown < AUTO_MAX) { shakeTold = true; autoShown++; await dialog(T, esc(COPY.dialogs.shake)); }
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
    if (d > 42) shaken();   // a real shake, not a walk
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
  if (name === 'tour') clearTimeout(tourT);
}
// a window that opens by itself never sits on the machine: it moves to the other side (or, on a phone, the other end)
const hits = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
function dodge(w) {
  if (w.dataset.moved) return;   // you put it there yourself
  // try the four corners and keep the one that covers least of the machine and the tank
  const keep = ['#gacha .machine', '#gacha .gside', '#led', '#chute'].map((s) => $(s)).filter(Boolean).map((el) => el.getBoundingClientRect());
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
function cutIn(k = 0, ms = 6500) {
  openPop('care', ms + 2500);
  ch3t.textContent = COPY.care[k]; careNo.textContent = String(k + 1);
  ch3.classList.remove('on'); void ch3.offsetWidth; ch3.classList.add('on');
  $$('button', eps).forEach((b, i) => b.classList.toggle('now', i === k));
  clearTimeout(ch3T); ch3T = setTimeout(() => { ch3.classList.remove('on'); $$('button', eps).forEach((b) => b.classList.remove('now')); }, ms);
}
// 다시 보기: one button per episode; only the first has aired here (the rest air at the exhibition)
eps.innerHTML = COPY.care.map((_, k) => `<button type="button" data-k="${k}"${k > 0 ? ' disabled' : ''} aria-label="${k + 1}회 다시 보기">${k + 1}</button>`).join('');
eps.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) { buzz(10); cutIn(Number(b.dataset.k)); } });
ch3.addEventListener('click', () => cutIn());
// shortly after you arrive, today's episode comes on once, so you know what this window is
// v16k: the CH 03 care programme no longer opens on /info (its popup stays in the page, unused)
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
// it opens every so often, shows one place after another every 6-10 s, then closes. always its first rounds.
const tourCam = $('#tourCam'), tourImg = $('#tourImg'), tourSign = $('#tourSign'), tourPlace = $('#tourPlace'), tourNote = $('#tourNote'), signsUl = $('#signs');
const srcOf = (t) => (t.img.startsWith('cam') ? `img/cam/${t.img}.jpg` : `img/${t.img}.jpg`);
let tourAt = -1, tourT, tourOpenT;
const places = COPY.tour;
function showPlace(t) {
  tourCam.classList.add('switch');
  setTimeout(() => {
    tourImg.src = srcOf(t); tourImg.alt = `${t.place} CCTV 화면`;
    tourSign.textContent = t.sign; tourPlace.textContent = `${t.cam} ${t.place}`;
    tourNote.textContent = '관내를 차례로 비춰요.';
    tourCam.classList.remove('switch');
  }, calm ? 0 : 160);
}
function nextPlace() {
  let i = Math.floor(Math.random() * places.length);
  if (i === tourAt && places.length > 1) i = (i + 1) % places.length;
  tourAt = i; showPlace(places[i]);
  clearTimeout(tourT); if (!pops.tour.hidden) tourT = setTimeout(nextPlace, 6000 + Math.random() * 4000);
}
// the camera opens by itself at most once, and only on a desktop; on a phone it opens only when pressed
let tourAuto = false;
function scheduleTour(wait = 14000) {
  clearTimeout(tourOpenT);
  if (tourAuto || phone()) return;
  tourOpenT = setTimeout(() => {
    if (tourAuto || phone()) return;
    if (document.hidden || busy() || autoShown >= AUTO_MAX) return scheduleTour(10000);
    tourAuto = true; autoShown++;
    openPop('tour', 13000 + Math.random() * 5000); nextPlace();
  }, wait);
}
tourCam.addEventListener('click', nextPlace);
signsUl.innerHTML = [...new Set(places.map((t) => t.sign))].map((s) => `<li>${esc(s)}</li>`).join('');
showPlace(places[0]);
scheduleTour();

// ---------- the lobby 뽑기 ----------
// the knob turns as before, but a full turn changes nothing, apart from the seventh one.
const knob = $('#knob');
const gcam = $('#gcam');
let gcamOff = 0;
const flashGcam = (ms = 900) => {
  if (!gcam) return;
  gcam.classList.add('lit');
  clearTimeout(gcamOff);
  gcamOff = setTimeout(() => gcam.classList.remove('lit'), ms);
};
$('#gLeft').textContent = String(TURNS);
let turning = false, acc = 0, lastA = 0, nextTick = 90, ready = true;
const angle = (e) => { const r = knob.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
let accAtDown = 0;
knob.addEventListener('pointerdown', (e) => { if (!ready) return; turning = true; accAtDown = acc; knob.setPointerCapture(e.pointerId); lastA = angle(e); flashGcam(1200); });
knob.addEventListener('pointermove', (e) => {
  if (!turning) return;
  let a = angle(e), d = a - lastA; if (d > 180) d -= 360; if (d < -180) d += 360; lastA = a;
  if (d > 0) acc += d;                      // it only turns one way
  knob.style.setProperty('--a', `${acc}deg`);
  if (acc >= nextTick) { nextTick += 90; buzz(18); flashGcam(900); }
  if (acc >= 360) { turning = false; dispense(); }
});
// a tap (no real turning) also works: each tap is a quarter turn, four taps make a full turn
const stop = () => {
  if (turning && ready && acc - accAtDown < 12) {
    acc = (Math.floor(acc / 90) + 1) * 90; nextTick = acc + 90;
    knob.style.setProperty('--a', `${acc}deg`); buzz(18); flashGcam(900);
    if (acc >= 360) dispense();
  }
  turning = false;
};
knob.addEventListener('pointerup', stop); knob.addEventListener('pointercancel', stop);
knob.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && ready) { e.preventDefault(); acc = 360; knob.style.setProperty('--a', '360deg'); flashGcam(1200); dispense(); } });

let spins = 0;   // memory only; a reload starts over
function dispense() {
  ready = false; acc = 0; nextTick = 90;
  setTimeout(() => { knob.style.setProperty('--a', '0deg'); ready = true; }, 400);
  buzz([30, 30, 60]);
  flashGcam(1500);
  if (++spins === 7) seventhTurn();
}
// the seventh turn only: a dark capsule drops through the chute, the count blinks 11 for one frame, the globe dims for one frame
function seventhTurn() {
  const chute = $('#chute'), left = $('#gLeft'), dim = gcam || $('#gacha .globe');
  if (chute) {
    const c = document.createElement('i'); c.className = 'egg-cap'; chute.append(c);
    setTimeout(() => c.remove(), calm ? 700 : 1300);
  }
  document.dispatchEvent(new CustomEvent('b3:seventh'));   // egg.js listens
  requestAnimationFrame(() => {
    if (left) left.textContent = '11';
    if (dim) dim.classList.add('egg-dim');
    requestAnimationFrame(() => { if (left) left.textContent = String(TURNS); if (dim) dim.classList.remove('egg-dim'); });
  });
}

// ---------- the figure in the corner of CAM 02 / 05 ----------
const feedSil = $('#feedSil');
let silT = 0, showCam02 = () => {};
function showSil(side = 'r', ms = 2000) {
  if (!feedSil) return;
  clearTimeout(silT);
  feedSil.className = 'sil ' + side; feedSil.hidden = false;
  void feedSil.offsetWidth; if (!calm) feedSil.classList.add('show');
  silT = setTimeout(() => { feedSil.hidden = true; feedSil.classList.remove('show'); }, ms);
}

// ---------- v16: 4-channel CCTV strip switcher (pure observation, no story state) ----------
const camStrip = $('#camStrip');
const feedOff = $('#feedOff'), feedOn = $('#feedOn'), feedFish = $('#feedFish');
const feedCam = $('#feedCam'), feedState = $('#feedState'), feedNote = $('#feedNote');
const feedEl = $('#feed');
if (COPY.cams && feedEl) {
  let camSwT = 0;
  const selectCam = (idx) => {
    const c = COPY.cams[idx]; if (!c) return;
    if (feedSil) { clearTimeout(silT); feedSil.hidden = true; }   // a figure never follows you to the next camera
    if (camStrip) $$('.cam-btn', camStrip).forEach((b, i) => {
      const on = i === idx;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    clearTimeout(camSwT);
    feedEl.classList.remove('lit');
    feedEl.setAttribute('aria-pressed', 'false');
    if (!calm) feedEl.classList.add('ch-switch');
    camSwT = setTimeout(() => {
      if (feedOff) { feedOff.src = c.off; feedOff.alt = `${c.code} ${c.place} CCTV 화면`; }
      if (feedOn) feedOn.src = c.on;
      if (feedFish) feedFish.hidden = !c.fish;
      if (feedCam) feedCam.textContent = `${c.code}  ${c.floor} ${c.place}`;
      if (feedState) feedState.textContent = c.state;
      if (feedNote) feedNote.textContent = c.note;
      feedEl.classList.remove('ch-switch');
    }, calm ? 0 : 110);
  };
  // the main screen cycles through the cameras by itself; it waits while someone is lighting the tank
  let camI = 0, seen = 0, silN = 0;
  const camAt = (code) => COPY.cams.findIndex((c) => c.code === code);
  // on CAM 02 / 05 about every third pass a figure stands in the corner for two seconds (at most four times a visit)
  setInterval(() => {
    if (feedEl.classList.contains('lit') || document.hidden) return;
    camI = (camI + 1) % COPY.cams.length; selectCam(camI);
    const code = COPY.cams[camI].code;
    if ((code === 'CAM 02' || code === 'CAM 05') && ++seen % 3 === 0 && silN < 4) { silN++; showSil(code === 'CAM 02' ? 'r' : 'l'); }
  }, 3000);
  // the second viewer: the screen goes to CAM 02 and the figure is there too
  showCam02 = () => { camI = camAt('CAM 02'); if (camI < 0) { camI = 0; return; } selectCam(camI); };
  if (camStrip) camStrip.addEventListener('click', (e) => {
    const b = e.target.closest('.cam-btn');
    if (!b) return;
    buzz(10);
    selectCam(Number(b.dataset.cam));
  });
}

// B3 restricted floor row subtle highlight (no state change)
const b3Row = $('#b3Row');
if (b3Row) {
  const toggleB3 = () => { b3Row.classList.toggle('lit'); buzz(10); };
  b3Row.addEventListener('click', toggleB3);
  b3Row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleB3(); } });
}

// ---------- words on the page ----------
// one <i> per sentence so egg.js can find a sentence you tap
$('#ticker').innerHTML = [...COPY.ticker, ...COPY.ticker].map((t, i) => `<i class="tk" data-i="${i % COPY.ticker.length}">${esc(t)}</i>`).join('&emsp;&emsp;&emsp;');
$('#rules').innerHTML = COPY.rules.map((r) => `<li>${esc(r)}</li>`).join('');
$('#closeT').textContent = COPY.closing.title;
$('#closeLine').textContent = COPY.closing.line;

// how long you have stayed after closing
const t0 = Date.now(), stayLine = $('#stayLine');
const [s0, s1] = COPY.closing.stay.split('{t}');
stayLine.innerHTML = `${esc(s0)}<b id="stay">00:00</b>${esc(s1 || '')}`;
const stayB = $('#stay');
setInterval(() => { const e = Math.floor((Date.now() - t0) / 1000); stayB.textContent = `${pad(Math.floor(e / 60))}:${pad(e % 60)}`; }, 1000);

// ---------- the access line, the caption on the CAM screen, the duty log ----------
const hhmmss = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const arrived = new Date(), arrivedT = hhmmss(arrived);
const visits = (() => {   // how many times this phone came today, so the number moves on a second visit
  const day = arrived.toDateString();
  const n = store.get('day') === day ? Number(store.get('dayN') || 0) + 1 : 1;
  store.set('day', day); store.set('dayN', String(n)); return n;
})();
const logN = COPY.log.base + visits;
let exited = false;
const logLine = $('#logLine'), feedSub = $('#feedSub'), feedStamp = $('#feedStamp');
function drawLog() {
  const n = name(), t = arrivedT, L = COPY.log;
  const tail = exited ? (n ? L.out_named.replace('{name}', n) : L.out) : (n ? L.in_named.replace('{name}', n).replace('{t}', t) : L.in.replace('{t}', t));
  if (logLine) logLine.textContent = L.line.replace('{n}', String(logN)).replace('{tail}', tail);
  if (feedSub) { feedSub.hidden = !n; if (n) feedSub.textContent = L.cap.replace('{name}', n).replace('{t}', t); }
}
setTimeout(() => { exited = true; drawLog(); }, COPY.log.exit_after);
// the CAM clock runs a little ahead of the visitor: the next day, before dawn
(() => {
  if (!feedStamp) return;
  const tickF = () => {
    const d = new Date(); d.setDate(d.getDate() + 1);
    feedStamp.textContent = `VHS SP  ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 03:${pad(new Date().getMinutes())}:${pad(new Date().getSeconds())}`;
  };
  tickF(); setInterval(tickF, 1000);
})();
// the duty log at the bottom of the page: plain entries, the last one does not add up
(() => {
  const D = COPY.duty, t = $('#dutyT'), h = $('#dutyHead'), rows = $('#dutyRows');
  if (!t || !rows) return;
  t.textContent = D.title; h.textContent = D.head;
  rows.innerHTML = D.rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('');
})();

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
  const raw = gbForm.who.value.trim().slice(0, 12), msg = gbForm.msg.value.trim().slice(0, 120);
  if (!msg) return;
  const blank = !raw, who = raw || '이름 없음';   // the form is novalidate: an empty name gets an answer too
  const admin = who === '관리실';   // the office does not answer to its own name
  if (!admin && !blank) store.set('name', who);
  const list = gbSaved(); list.push({ who, msg, when: stamp() }); store.set('gb', JSON.stringify(list.slice(-5)));
  gbForm.msg.value = '';
  renderGb(); drawLog(); buzz(15);
  if (admin) { setTimeout(() => { gbList.prepend(entry({ who: '관리실', msg: '관리실에는 기록이 없습니다', when: stamp(), cls: 'reply' })); buzz(30); }, 3000); return; }
  if (blank || /11층/.test(raw + msg)) {   // two small egg replies
    const line = blank ? COPY.guestbook_blank.replace('{t}', arrivedT) : COPY.guestbook_11.replace('{name}', raw || '방문객');
    setTimeout(() => { gbList.prepend(entry({ who: '관리실', msg: line, when: stamp(), cls: 'reply' })); buzz(30); }, 3000);
    return;
  }
  setTimeout(() => { gbList.prepend(entry({ who: '관리실', msg: COPY.guestbook_reply.replace('{name}', who).replace('{t}', arrivedT), when: stamp(), cls: 'reply' })); buzz(30); }, 4200);
  setTimeout(() => { const o = $('li.old', gbList); if (o) { o.classList.add('found'); o.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); } }, 9000);
});
if (name()) gbForm.who.value = name();
renderGb(); drawLog();

// ---------- the page notices you ----------
const viewers = $('#viewers');
{
  // once per visit, at 40 s: two for two seconds, and the figure on CAM 02 at the same moment
  const visit = () => {
    viewers.textContent = '2'; viewers.classList.add('more');
    showCam02(); showSil('r', 2000);
    setTimeout(() => { viewers.textContent = '1'; viewers.classList.remove('more'); }, 2000);
  };
  setTimeout(visit, 40000);
}
// right click: the 2003 "no right click" alert. a touch long press keeps its normal menu and shows nothing.
let ctxShown = 0;
addEventListener('contextmenu', (e) => {
  if (e.target.closest('input, textarea')) return;
  if (lastPT === 'touch' || lastPT === 'pen' || coarse.matches) return;
  e.preventDefault();
  if (ctxShown >= 3 || busy()) return;
  ctxShown++; buzz(40);
  dialog(T, esc(COPY.dialogs.right_click));
});
// leaving the tab and coming back: desktop only, after a real minute away, once
let leftAt = 0, awayShown = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { leftAt = Date.now(); return; }
  const away = Math.round((Date.now() - leftAt) / 1000);
  if (phone() || awayShown || !leftAt || away < 60 || busy() || autoShown >= AUTO_MAX) return;
  awayShown = true; autoShown++;
  buzz([40, 60, 40]);
  dialog(T, esc(COPY.dialogs.away).replace('{mmss}', `${pad(Math.floor(away / 60))}:${pad(away % 60)}`));
});
// sitting still: once per visit, after two minutes, and never again
let idleT, idleDone = false;
const idle = () => {
  if (idleDone) return;
  clearTimeout(idleT);
  idleT = setTimeout(async () => {
    if (idleDone) return;
    if (busy() || document.hidden || autoShown >= AUTO_MAX) return idle();
    idleDone = true; autoShown++;
    const v = await dialog(T, esc(COPY.dialogs.idle_q), ['예', '아니오'], '?');
    if (v === 1) await dialog(T, esc(COPY.dialogs.idle_no), ['확인'], '?');
  }, 120000);
};
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => addEventListener(ev, idle, { passive: true }));
idle();

// ---------- hold CAM 03 for 1.5 s: one fish stops and looks at you ----------
if (feedEl) {
  let holdT = 0, hx = 0, hy = 0, watchT = 0;
  const stopHold = () => clearTimeout(holdT);
  feedEl.addEventListener('pointerdown', (e) => {
    if (!feedFish || feedFish.hidden || watchFish) return;
    hx = e.clientX; hy = e.clientY;
    holdT = setTimeout(() => {
      watchFish = fish[Math.floor(Math.random() * fish.length)]; watchFish.still = true; buzz(25);
      clearTimeout(watchT); watchT = setTimeout(() => { watchFish.still = false; watchFish = null; }, 6000);
    }, 1500);
  });
  feedEl.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - hx, e.clientY - hy) > 14) stopHold(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => feedEl.addEventListener(ev, stopHold));
  feedEl.addEventListener('contextmenu', (e) => { if (lastPT === 'touch') e.preventDefault(); });   // keep the long press for the screen
}

// v16: zoom scaling (fitHero) removed; desktop first screen is composed natively at 1:1 sharpness.
