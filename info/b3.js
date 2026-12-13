// /info v11: 폐장 후 아쿠아리움. The same night as the live tank cameras (/demo), on a phone, by finger.
// Ten turns of the lobby 뽑기 move the night along (Bori's concept doc):
//   turns 1-3  food. the orange fish rush to it and glow.
//   turns 4-6  a pale fish joins. it does not follow your hand.
//   turns 7-9  another pale fish, and one orange fish drifts to the top and dims ("resting").
//   turn 10    the globe is empty. only pale fish are left, and now they follow your hand.
// Nothing here talks to the lamps; that is /demo's job. Words live in copy.js.
import { COPY } from './copy.js';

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

// only run while the tank or the cam wall is on screen, at ~30fps
let onScreen = true, last = performance.now();
{
  const vis = new Set();
  const io = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? vis.add(e.target) : vis.delete(e.target))); onScreen = vis.size > 0; });
  [$('#tank'), $('#wall')].forEach((el) => el && io.observe(el));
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

// ---------- CCTV wall ----------
const wall = $('#wall'), camLog = $('#camLog');
function markCam(i, quiet) {
  const line = COPY.cam_events[i]; if (!line) return;
  const m = line.match(/^CAM\s*(\d+)\s+([^:(]+?)\s*(\(높이 1m\))?:\s*(.*)$/);
  const tile = m && $(`.tile[data-cam="${Number(m[1])}"]`, wall);
  if (tile) {
    let cap = $('.evt', tile); if (!cap) { cap = document.createElement('div'); cap.className = 'evt'; tile.appendChild(cap); }
    cap.textContent = m[4]; tile.classList.add('changed');
    tile.classList.toggle('low', !!m[3]);
  }
  const li = document.createElement('li'); li.textContent = line; if (m && m[3]) li.className = 'low'; camLog.prepend(li);
  if (!quiet) buzz(15);
}
// CH 03 cuts in for a few seconds after something happens in the tank, then falls back to no signal
const ch3 = $('.tile.ch3', wall), ch3t = $('#ch3t');
let ch3T;
function cutIn(ms = 6500) {
  ch3t.textContent = COPY.care[stage];
  ch3.classList.add('on'); clearTimeout(ch3T); ch3T = setTimeout(() => ch3.classList.remove('on'), ms);
}
// tap a channel to look closer, tap again to put it back
wall.addEventListener('click', (e) => {
  const t = e.target.closest('.tile'); if (!t || t.classList.contains('big')) return;
  if (t.classList.contains('ch3')) { cutIn(); return; }
  const was = t.classList.contains('zoom');
  $$('.tile.zoom', wall).forEach((x) => x.classList.remove('zoom'));
  if (!was) { t.classList.add('zoom'); t.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); }
});

// the ending: at turn 10 the camera reaches the tank at child height. a small hand on the glass,
// where your hand is.
const big = $('.tile.big', wall), feedState = $('#feedState');
function showHand(col) {
  let h = $('.hand', big); if (!h) { h = document.createElement('i'); h.className = 'hand'; $('.screen', big).appendChild(h); }
  h.style.left = `${30 + (col / 16) * 40}%`;
  feedState.textContent = '관람객 1';
  $('#lostNow').textContent = '보호 중인 어린이 없음, 관내에 관람객 1명';
}
function handOnGlass() {
  if (stage !== 4 || store.get('hand')) return;
  store.set('hand', String(Math.round(tx)));
  showHand(tx); markCam(TURNS - 1); buzz([40, 80, 40]);
}

// ---------- the lobby 뽑기 ----------
const knob = $('#knob'), chute = $('#chute'), left = $('#gLeft'), card = $('#gCard');
const CAP_COL = ['#ff9a4a', '#ffb347', '#ffc861', '#e8eefc', '#e8eefc', '#e8eefc', '#e8eefc', '#e8eefc', '#e8eefc', '#cfd3da'];
const setLeft = () => { left.textContent = String(TURNS - pulls); $('#gacha').classList.toggle('empty', pulls >= TURNS); $$('.globe i').forEach((b, i) => (b.hidden = i < pulls)); };
setLeft();
let turning = false, acc = 0, lastA = 0, nextTick = 90, ready = true;
const angle = (e) => { const r = knob.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
knob.addEventListener('pointerdown', (e) => { if (pulls >= TURNS || !ready) return; turning = true; knob.setPointerCapture(e.pointerId); lastA = angle(e); });
knob.addEventListener('pointermove', (e) => {
  if (!turning) return;
  let a = angle(e), d = a - lastA; if (d > 180) d -= 360; if (d < -180) d += 360; lastA = a;
  if (d > 0) acc += d;                      // it only turns one way
  knob.style.setProperty('--a', `${acc}deg`);
  if (acc >= nextTick) { nextTick += 90; buzz(18); }
  if (acc >= 360) { turning = false; dispense(); }
});
const stop = () => { turning = false; };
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
  card.hidden = true;
  cap.addEventListener('click', () => openCap(i, cap), { once: true });
  cap.focus({ preventScroll: true });
}
function openCap(i, cap) {
  cap.classList.add('open'); buzz(25);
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
    if (i < TURNS - 1) markCam(i);
    setMsg(); cutIn(); careUpdate(stage !== prev);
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

// replay the cameras for turns already taken, and the hand if you already touched
for (let i = 0; i < Math.min(pulls, TURNS - 1); i++) markCam(i, true);
if (store.get('hand')) { markCam(TURNS - 1, true); showHand(Number(store.get('hand'))); }

// ---------- 우리 물고기 돌보기: one card per stage reached ----------
const careBox = $('#careBox'), careNo = $('#careNo');
let ci = 0, careT, careOn = false;
function careUpdate(isNew) {
  careBox.innerHTML = COPY.care.slice(0, stage + 1).map((l, k) =>
    `<div class="ccard${k === ci ? ' on' : ''}"><p class="hd">우리 물고기 돌보기 <span>${k + 1}</span></p><p>${esc(l)}</p>${isNew && k === stage ? '<span class="new">새 안내</span>' : ''}</div>`).join('');
  if (isNew) show(stage); else show(Math.min(ci, stage));
}
function show(i) {
  const cs = $$('.ccard', careBox); if (!cs.length) return;
  ci = (i + cs.length) % cs.length;
  cs.forEach((c, k) => c.classList.toggle('on', k === ci));
  careNo.textContent = `${ci + 1} / ${cs.length}`;
}
const careNext = () => { show(ci + 1); careT = setTimeout(careNext, 4200); };
new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting && !careOn) { careOn = true; careT = setTimeout(careNext, 3000); }
  else if (!e.isIntersecting && careOn) { careOn = false; clearTimeout(careT); }
}), { threshold: 0.4 }).observe(careBox);
{
  let sx = null;
  careBox.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  careBox.addEventListener('pointerup', (e) => {
    if (sx == null) return; const dx = e.clientX - sx; sx = null;
    clearTimeout(careT); show(ci + (Math.abs(dx) > 40 ? (dx < 0 ? 1 : -1) : 1)); careT = setTimeout(careNext, 6000);
  });
}
careUpdate(false);

// ---------- words on the page ----------
$('#ticker').textContent = [...COPY.ticker, ...COPY.ticker].join('  ─  ');
$('#rules').innerHTML = COPY.rules.map((r) => `<li>${esc(r)}</li>`).join('');
$('#lostList').innerHTML = COPY.lost.map((l) => `<li><span>${esc(l.date)}</span><b>${esc(l.place)}</b>${esc(l.item)}</li>`).join('');
$('#claim').addEventListener('click', () => { buzz(15); dialog(T, esc(COPY.lost_claim)); });
$('#hours').addEventListener('click', () => dialog(T, esc(COPY.dialogs.closed)));
$('#lostRow').addEventListener('click', () => { $('#lostRow').classList.add('lit'); buzz(15); });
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
