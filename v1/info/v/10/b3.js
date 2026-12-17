// /info v9: the cached page answers back. Phone first: touch, drag, shake, vibration.
// The tank runs the same fish code the lamp's UNO runs (../demo/fish.js).
import * as F from '../../../demo/fish.js';
import { COPY } from './copy.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const pad = (n) => String(n).padStart(2, '0');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k) { try { return localStorage.getItem('b3.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('b3.' + k, v); } catch { /* private mode */ } },
};
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const name = () => store.get('name') || '';

// ---------- feedback: vibrate where the phone can, shake the page where it cannot ----------
export function buzz(pattern = 20) {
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
export function dialog(title, msg, buttons = ['확인'], icon = '!') {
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

// ---------- full-screen takeover (emergency cards) ----------
const take = $('#takeover');
export async function takeover(cards, { hold = 1900, buzzAt = [] } = {}) {
  take.hidden = false; document.body.classList.add('taken');
  for (let i = 0; i < cards.length; i++) {
    const [cls, html] = cards[i];
    take.className = 'takeover ' + cls; take.innerHTML = `<p>${html}</p>`;
    if (buzzAt.includes(i)) buzz([120, 60, 120, 60, 300]);
    await new Promise((r) => setTimeout(r, cls.includes('fast') ? 380 : hold));
  }
  take.hidden = true; take.className = 'takeover'; document.body.classList.remove('taken');
}

// ---------- the tank: real lamp code, your finger is the hand ----------
const cv = $('#led'), g = cv.getContext('2d'), img = g.createImageData(F.COLS, F.ROWS);
const rgb = new Uint8Array(F.NUM_LEDS * 3);
const hud = $('#fishN'), tankMsg = $('#tankMsg'), tank = $('#tank');
const seen = [0, 0, 0, 0];
let touching = false, touchCol = -1, touchRow = -1, ghost = null, dead = store.get('breach') === today(), last = performance.now();
F.init((Date.now() & 0xffff) | 1);

const setMsg = (t) => { tankMsg.textContent = t; };
if (dead) { tank.classList.add('dead'); setMsg('오늘은 손을 대셨습니다. 내일 다시 켜집니다.'); }

function pointAt(e) {
  const r = cv.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  touchCol = Math.max(0, Math.min(F.COLS - 1, Math.floor(x * F.COLS)));
  touchRow = Math.max(0, Math.min(F.ROWS - 1, F.ROWS - 1 - Math.floor(y * F.ROWS)));
  const s = Math.max(0, Math.min(3, Math.floor(x * 4)));
  const prev = seen.indexOf(1);
  seen.fill(0); seen[s] = 1;
  if (prev !== s) buzz(12);
}
cv.addEventListener('pointerdown', (e) => {
  touching = true; cv.setPointerCapture(e.pointerId); pointAt(e);
  if (ghost && !dead) breach();
});
cv.addEventListener('pointermove', (e) => { if (touching || e.pointerType === 'mouse') { if (e.pointerType === 'mouse') touching = true; pointAt(e); shakeByHand(e); } });
const lift = () => { touching = false; seen.fill(0); touchCol = -1; };
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && lift());

// the thirteenth: shows up now and then, does not swim with the others
function summonGhost(ms = 6500) {
  if (ghost || dead) return;
  ghost = { col: 2 + Math.random() * 12, row: 6 + Math.random() * 8, until: performance.now() + ms };
  // it does not count itself
  setMsg('');
}
let nextGhost = performance.now() + 18000 + Math.random() * 12000;
// for the presentation: ?b3=13 calls the thirteenth soon, ?b3=reset lights the tank again today
const b3q = new URLSearchParams(location.search).get('b3');
if (b3q === 'reset') { store.set('breach', ''); store.set('pulls', '0'); dead = false; tank.classList.remove('dead'); setMsg('아래쪽을 손가락으로 문질러 보십시오. 흔들지는 마십시오.'); }
if (b3q === '13') nextGhost = performance.now() + 2500;

async function breach() {
  dead = true; store.set('breach', today());
  const n = name();
  ghost = { col: touchCol, row: touchRow, until: Infinity };
  buzz([200, 80, 200, 80, 600]);
  tank.classList.add('breach');
  await new Promise((r) => setTimeout(r, 1400));
  const who = n ? esc(n) : '근무자';
  const cls = ['red', 'red', 'inv2', 'inv', 'blue'];
  await takeover(COPY.breach.map((s, i) => [cls[i] || 'blue', esc(s).replace('{name}', who)]), { buzzAt: [1, 2] });
  tank.classList.remove('breach'); tank.classList.add('dead');
  setMsg('오늘은 손을 대셨습니다. 내일 다시 켜집니다.');
  bumpViewers();
}

// only work while the tank or the cam wall is on screen, and at ~30fps (phones were lagging)
let onScreen = true;
{
  const vis = new Set();
  const io = new IntersectionObserver((es) => { es.forEach((e) => e.isIntersecting ? vis.add(e.target) : vis.delete(e.target)); onScreen = vis.size > 0; });
  [$('#tank'), $('#wall')].forEach((el) => el && io.observe(el));
}
let hudTxt = '', oddOn = false;
function draw(now) {
  if (!onScreen || document.hidden || now - last < 32) { if (!onScreen || document.hidden) last = now; requestAnimationFrame(draw); return; }
  const dt = Math.min(60, now - last); last = now;
  if (!dead) {
    F.sense(seen, dt); F.update(dt); F.render(rgb);
  } else {
    // dark water, only one left
    for (let i = 0; i < rgb.length; i += 3) { rgb[i] = 4; rgb[i + 1] = 6; rgb[i + 2] = 14; }
  }
  if (!dead && now > nextGhost) { summonGhost(); nextGhost = now + 26000 + Math.random() * 20000; }
  if (ghost && now > ghost.until) { ghost = null; }
  if (ghost) {
    // pale, not orange. it stays still, or it stays with you.
    if (touching && dead) { ghost.col += (touchCol - ghost.col) * 0.08; ghost.row += (touchRow - ghost.row) * 0.08; }
    for (let r = 0; r < F.ROWS; r++) for (let c = 0; c < F.COLS; c++) {
      const d = Math.hypot(c - ghost.col, r - ghost.row); if (d > 1.8) continue;
      const v = Math.round(210 * (1 - d / 1.8)), p = 3 * (r * F.COLS + c);
      rgb[p] = Math.min(255, rgb[p] + v); rgb[p + 1] = Math.min(255, rgb[p + 1] + v); rgb[p + 2] = Math.min(255, rgb[p + 2] + v);
    }
  } else if (dead) {
    ghost = { col: 7.5, row: 1, until: Infinity };
  }
  drawExtras(dt, rgb);
  for (let r = 0; r < F.ROWS; r++) for (let c = 0; c < F.COLS; c++) {
    const p = 3 * (r * F.COLS + c), q = 4 * ((F.ROWS - 1 - r) * F.COLS + c);
    img.data[q] = rgb[p]; img.data[q + 1] = rgb[p + 1]; img.data[q + 2] = rgb[p + 2]; img.data[q + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const ht = dead ? (ghost ? '1' : '0') : '12';
  if (ht !== hudTxt) { hudTxt = ht; hud.textContent = ht; }
  const od = !!ghost && !dead;
  if (od !== oddOn) { oddOn = od; hud.parentElement.classList.toggle('odd', od); }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

// ---------- shaking: the phone, or the mouse going back and forth over the tank ----------
let shakes = 0, lastShake = 0;
async function shaken() {
  const now = Date.now(); if (now - lastShake < 900) return; lastShake = now;
  shakes++;
  buzz([60, 40, 60]);
  if (!dead) F.init((now & 0xffff) | 1);   // the school scatters
  tank.classList.add('slosh'); setTimeout(() => tank.classList.remove('slosh'), 600);
  if (shakes === 3) await dialog('해저마을', COPY.dialogs.shake_3);
  if (shakes === 5) { summonGhost(9000); await dialog('해저마을', COPY.dialogs.shake_5, ['확인'], '?'); }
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

// ---------- the guestbook remembers you, from before you came ----------
const gbList = $('#gbList'), gbForm = $('#gbForm');
const gbSaved = () => { try { return JSON.parse(store.get('gb') || '[]'); } catch { return []; } };
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function entry({ who, msg, when, cls = '' }) {
  const li = document.createElement('li'); li.className = cls;
  li.innerHTML = `<div class="gh"><b>${esc(who)}</b><span>${esc(when)}</span></div><p>${esc(msg)}</p>`;
  return li;
}
function stamp(d = new Date()) { return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function renderGb() {
  $$('li.mine, li.reply, li.old', gbList).forEach((l) => l.remove());
  const mine = gbSaved(), n = name();
  mine.forEach((m) => gbList.prepend(entry({ ...m, cls: 'mine' })));
  if (n) {
    // an older entry under your name, left long before tonight
    gbList.append(entry({ who: n, msg: COPY.guestbook_old, when: '2003.03.17 02:41', cls: 'old' }));
  }
}
gbForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const who = gbForm.who.value.trim().slice(0, 12), msg = gbForm.msg.value.trim().slice(0, 120);
  if (!who || !msg) return;
  store.set('name', who);
  const list = gbSaved(); list.push({ who, msg, when: stamp() }); store.set('gb', JSON.stringify(list.slice(-5)));
  gbForm.msg.value = '';
  renderGb(); buzz(15);
  setTimeout(() => {
    const r = entry({ who: '관리실', msg: COPY.guestbook_reply.replace('{name}', who), when: stamp(), cls: 'reply' });
    gbList.prepend(r); buzz(30);
  }, 4200);
  setTimeout(() => { const o = $('li.old', gbList); if (o) { o.classList.add('found'); o.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); } }, 9000);
});
if (name()) gbForm.who.value = name();
renderGb();

// ---------- the page notices you ----------
const viewers = $('#viewers');
function bumpViewers() { viewers.textContent = String(Number(viewers.textContent || 1) + 1); viewers.classList.add('more'); }

// long-press / right click: the 2003 "no right click" alert
addEventListener('contextmenu', (e) => {
  if (e.target.closest('input, textarea')) return;
  e.preventDefault(); buzz(40);
  dialog('해저마을', COPY.dialogs.right_click);
});

// leaving the tab and coming back
let leftAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { leftAt = Date.now(); return; }
  const away = Math.round((Date.now() - leftAt) / 1000);
  if (!leftAt || away < 6 || dlgOpen) return;
  const t9 = $('#wall .tile[data-cam="9"]'); if (t9) t9.classList.add('moved');
  buzz([40, 60, 40]);
  dialog('해저마을', COPY.dialogs.away.replace('{mmss}', `${pad(Math.floor(away / 60))}:${pad(away % 60)}`));
});

// sitting still
let idleT;
const idle = () => {
  clearTimeout(idleT);
  idleT = setTimeout(async () => {
    if (dlgOpen || document.hidden || !take.hidden) return idle();
    const v = await dialog('해저마을', COPY.dialogs.idle_q, ['예', '아니오'], '?');
    if (v === 1) { bumpViewers(); await dialog('해저마을', COPY.dialogs.idle_no, ['확인'], '?'); }
    else if (v === 0) buzz(15);
    idle();
  }, 45000);
};
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => addEventListener(ev, idle, { passive: true }));
idle();

// ---------- emergency cards: swipe to turn, and they use your name ----------
const eas = $('#eas');
if (eas) {
  const n = name();
  const personal = $('#easName');
  if (personal && n) personal.innerHTML = `${esc(n)}님,<br>손을 대지 마십시오`;
  let sx = null;
  eas.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  eas.addEventListener('pointerup', (e) => {
    if (sx == null) return; const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 40) { e.stopPropagation(); eas.dispatchEvent(new CustomEvent('turn', { detail: dx < 0 ? 1 : -1 })); }
  });
  eas.addEventListener('card', (e) => { if (e.detail.jam) buzz([80, 40, 80]); });
}

// ---------- the correction card: drag it over to see the back ----------
const fix = $('#fix .eas');
if (fix) {
  let sx = null, flipped = false;
  fix.addEventListener('pointerdown', (e) => { sx = e.clientX; fix.setPointerCapture(e.pointerId); });
  fix.addEventListener('pointermove', (e) => {
    if (sx == null) return;
    const deg = Math.max(-180, Math.min(180, (e.clientX - sx) * 0.9)) + (flipped ? 180 : 0);
    fix.style.setProperty('--rot', `${deg}deg`);
    const a = ((deg % 360) + 360) % 360;
    fix.closest('.fix').classList.toggle('back', a > 90 && a < 270);
  });
  const end = (e) => {
    if (sx == null) return; const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 70) { flipped = !flipped; buzz(25); }
    fix.style.setProperty('--rot', flipped ? '180deg' : '0deg');
    fix.closest('.fix').classList.toggle('back', flipped);
  };
  fix.addEventListener('pointerup', end); fix.addEventListener('pointercancel', end);
}

// ---------- v10: the lobby gacha. each capsule puts one more fish in the tank you are watching ----------
const FISH = COPY.gacha_fish;
const TINT = [[255, 150, 60], [255, 210, 40], [255, 110, 50], [255, 180, 120], [255, 140, 40], [255, 200, 200],
  [190, 150, 120], [150, 110, 70], [255, 80, 40], [230, 230, 220], [245, 245, 255], [255, 255, 255]];
let pulls = Math.min(FISH.length, Number(store.get('pulls') || 0));
const extras = [];
function spawn(i) {
  extras.push({ i, col: 3 + Math.random() * 10, row: 4 + Math.random() * 9, vx: (Math.random() < .5 ? -1 : 1) * 0.004, vy: 0, t: 0 });
}
for (let i = 0; i < pulls; i++) spawn(i);

// each one swims in its own wrong way (anomaly lines in copy.js)
function steer(f, dt) {
  const sp = dt;
  f.t += dt;
  switch (f.i) {
    case 0: if (touching && touchCol >= 0) { f.vx += (touchCol - f.col) * 0.00002 * sp; f.vy += (touchRow - f.row) * 0.00002 * sp; } break;      // comes to your hand, slowly
    case 1: f.vx = Math.cos(f.t / 900) * 0.006; f.vy = Math.sin(f.t / 900) * 0.004; if (f.row < 11) f.vy += 0.002; break;                     // circles near the top
    case 2: f.vy = Math.sin(f.t / 180) * 0.008; break;                                                                                      // zigzag
    case 3: f.vx *= 0.98; f.vx += (Math.random() - .5) * 0.0004; f.vy = (1.2 - f.row) * 0.0006; break;                                    // naps on the bottom
    case 4: f.vx = Math.sign(f.vx || 1) * 0.018; break;                                                                                     // three times too fast
    case 5: f.vy = Math.sin(f.t / 1400) * 0.001; break;                                                                                     // belly up
    case 6: f.vx = 0; f.vy = 0; break;                                                                                                      // does not move at all
    case 7: f.vx = -Math.abs(f.vx || 0.005); break;                                                                                         // swims tail first
    case 8: if (touchCol >= 0) { f.vx = (touchCol - f.col) * 0.004; f.vy = (touchRow - f.row) * 0.004; } else { f.vx = (7.5 - f.col) * 0.002; f.vy = (2 - f.row) * 0.002; } break; // faces you
    case 9: f.row = 15.4; f.vx = Math.sign(f.vx || 1) * 0.004; break;                                                                       // pokes out over the rim
    case 10: f.vx = Math.cos(f.t / 2600) * 0.003; f.vy = Math.sin(f.t / 2100) * 0.003; break;
    default: f.vx = 0.003; f.vy = 0;
  }
  f.col += f.vx * sp * 0.06; f.row += f.vy * sp * 0.06;
  if (f.col < 0) { f.col = 0; f.vx = Math.abs(f.vx); } if (f.col > 15) { f.col = 15; f.vx = -Math.abs(f.vx); }
  if (f.i !== 9) { if (f.row < 0) { f.row = 0; f.vy = Math.abs(f.vy); } if (f.row > 15) { f.row = 15; f.vy = -Math.abs(f.vy); } }
}
let scatterAt = 0;
function drawExtras(dt, buf) {
  if (dead) return;
  for (const f of extras) {
    if (f.i === 11) continue;                 // the nameless one is not in the tank
    steer(f, dt);
    const [R, G, B] = TINT[f.i] || TINT[0];
    const head = Math.round(f.col), r0 = Math.round(f.row);
    const back = f.i === 7 ? 1 : -Math.sign(f.vx || 1);   // tail pixel; #7 is drawn the wrong way round
    for (const [dc, k] of [[0, 1], [back, .45]]) {
      const c = head + dc; if (c < 0 || c > 15 || r0 < 0 || r0 > 15) continue;
      const p = 3 * (r0 * F.COLS + c);
      buf[p] = Math.min(255, buf[p] + R * k); buf[p + 1] = Math.min(255, buf[p + 1] + G * k); buf[p + 2] = Math.min(255, buf[p + 2] + B * k);
    }
    if (f.i === 5 && r0 > 0) { const p = 3 * ((r0 - 1) * F.COLS + head); if (head >= 0 && head < 16) { buf[p] = 255; buf[p + 1] = 255; buf[p + 2] = 255; } }
  }
  if (extras.some((f) => f.i === 10) && performance.now() > scatterAt) { scatterAt = performance.now() + 7000; F.init((Date.now() & 0xffff) | 1); }
  rimFish(); camFish();
  foodStep(dt, buf);
}

// #9 leaves the tank frame; #11 swims over the page itself
const rim = document.createElement('i'); rim.className = 'rimfish'; rim.hidden = true; $('.tank-in').appendChild(rim);
function rimFish() {
  const f = extras.find((x) => x.i === 9);
  rim.hidden = !f || dead;
  if (f) { rim.style.transform = `translateX(${Math.round(f.col * 10) / 10 * 100}%) scaleX(${f.vx < 0 ? -1 : 1})`; }
}
const stray = document.createElement('i'); stray.className = 'stray'; stray.hidden = true; document.body.appendChild(stray);
let strayT = 0;
function swimStray() {
  if (!extras.some((x) => x.i === 11) || calm || !take.hidden) return;
  const y = 15 + Math.random() * 70, ltr = Math.random() < .5;
  stray.style.top = `${y}vh`; stray.dataset.dir = ltr ? 'r' : 'l'; stray.hidden = false;
  stray.classList.remove('go'); void stray.offsetWidth; stray.classList.add('go');
  buzz(10);
  setTimeout(() => { stray.hidden = true; }, 7200);
}
setInterval(() => { if (!document.hidden && Date.now() > strayT) { strayT = Date.now() + 14000 + Math.random() * 16000; swimStray(); } }, 3000);

// the same fish, seen through CAM 03: small dots inside the tank in the CCTV picture
const camCanvases = $$('.fishcam').map((c) => [c, c.getContext('2d')]);
const camF = extras; let camLast = 0;
function camFish() {
  const now = performance.now(); if (now - camLast < 120) return; camLast = now;   // CCTV frame rate
  for (const [c, x] of camCanvases) {
    x.clearRect(0, 0, c.width, c.height);
    for (const f of camF) {
      if (f.i === 11) continue;
      const [R, G, B] = TINT[f.i] || TINT[0];
      x.fillStyle = `rgba(${R},${G},${B},.85)`;
      const px = Math.round((f.col / 15) * (c.width - 3)), py = Math.round(((15 - Math.min(15, f.row)) / 15) * (c.height - 2));
      x.fillRect(px, py, 2, 1); x.fillRect(px + (f.vx < 0 ? 2 : -1), py, 1, 1);
    }
  }
}

// CCTV wall: what each capsule changed somewhere else

function markCam(i) {
  const line = COPY.cctv_events[i]; if (!line) return;
  const m = line.match(/CAM\s*0?(\d)/); const n = m ? Number(m[1]) : 1;
  const tile = $(`#wall .tile[data-cam="${n}"]`); if (!tile) return;
  let cap = $('.evt', tile); if (!cap) { cap = document.createElement('div'); cap.className = 'evt'; tile.appendChild(cap); }
  cap.textContent = line.split('·').slice(2).join('·').trim() || line;
  tile.classList.add('changed');
  const log = $('#camLog'); if (log) { const li = document.createElement('li'); li.textContent = line; log.prepend(li); }
}
for (let i = 0; i < pulls; i++) markCam(i);

// the machine
const knob = $('#knob'), chute = $('#chute'), left = $('#gLeft'), card = $('#gCard');
const setLeft = () => { left.textContent = String(FISH.length - pulls); $('#gacha').classList.toggle('empty', pulls >= FISH.length); };
setLeft();
let turning = false, acc = 0, lastA = 0, nextTick = 90, ready = true;
const angle = (e) => { const r = knob.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
knob.addEventListener('pointerdown', (e) => { if (pulls >= FISH.length || !ready) return; turning = true; knob.setPointerCapture(e.pointerId); lastA = angle(e); });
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
knob.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && ready && pulls < FISH.length) { e.preventDefault(); acc = 360; knob.style.setProperty('--a', '360deg'); dispense(); } });

function dispense() {
  ready = false; acc = 0; nextTick = 90;
  setTimeout(() => knob.style.setProperty('--a', '0deg'), 400);
  buzz([30, 30, 60]);
  const i = pulls;
  const cap = document.createElement('button'); cap.type = 'button'; cap.className = 'capsule'; cap.setAttribute('aria-label', '캡슐 열기');
  cap.style.setProperty('--c', `rgb(${TINT[i].join(',')})`);
  chute.innerHTML = ''; chute.appendChild(cap);
  card.hidden = true;
  cap.addEventListener('click', () => openCap(i, cap), { once: true });
}
function openCap(i, cap) {
  cap.classList.add('open'); buzz(25);
  pulls = i + 1; store.set('pulls', String(pulls)); setLeft();
  const f = FISH[i];
  setTimeout(() => {
    chute.innerHTML = '';
    card.hidden = false;
    card.className = 'gcard' + (i >= 8 ? ' bad' : i >= 4 ? ' odd' : '');
    card.innerHTML = `<canvas width="12" height="8" aria-hidden="true"></canvas><b>${esc(f.name) || '&nbsp;'}</b><p>${esc(f.card)}</p><small>${esc(COPY.gacha_added || '').replace('{fish}', esc(f.name || '?'))}</small>`;
    sprite($('canvas', card), i);
    spawn(i); markCam(i);
    if (i === FISH.length - 1) { summonGhost(Infinity); buzz([100, 50, 100, 50, 100]); }
    ready = true;
  }, 450);
}
function sprite(c, i) {
  const x = c.getContext('2d'), [R, G, B] = TINT[i];
  const px = ['..........', '..####..#.', '.######.##', '#.######..', '.######.##', '..####..#.'];
  px.forEach((row, y) => [...row].forEach((ch, xx) => { if (ch === '#') { x.fillStyle = `rgb(${R},${G},${B})`; x.fillRect(xx + 1, y + 1, 1, 1); } }));
  x.fillStyle = i >= 8 ? '#fff' : '#000'; x.fillRect(3, 3, 1, 1);
  if (i === 5) { x.fillStyle = '#fff'; x.fillRect(3, 6, 5, 1); }
}
if (pulls >= FISH.length) summonGhost(Infinity);

// patrol check: the log gets lines you did not write
const pBtn = $('#patrol'), pLog = $('#shiftLog');
let pN = 0;
pBtn?.addEventListener('click', () => {
  const lines = COPY.patrol_logs || [];
  const d = new Date(), tm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const li = document.createElement('li'); li.innerHTML = `<span>${tm}</span><b>이</b>${esc(lines[Math.min(pN, lines.length - 1)] || '순찰 완료')}`;
  pLog.prepend(li); pN++; buzz(15);
  if (pN === 3 && COPY.patrol_auto) setTimeout(() => {
    const a = document.createElement('li'); a.className = 'ghostline'; a.innerHTML = `<span>${tm}</span><b>최</b>${esc(COPY.patrol_auto)}`; pLog.prepend(a); buzz([40, 80, 40]);
  }, 2600);
});

// ---------- v10b: smaller, quieter interactions ----------
// feed the tank: double tap drops a pellet, the drawn-in fish go for it
const foods = [];
function foodStep(dt, buf) {
  for (let k = foods.length - 1; k >= 0; k--) {
    const fd = foods[k];
    fd.row = Math.max(0, fd.row - dt * 0.0016);
    let eaten = false;
    for (const f of extras) {
      if (f.i === 11 || f.i === 6 || f.i === 3) continue;          // the still one, the sleeper and the nameless one never come
      if (pulls >= 8) continue;                                    // after the eighth, nobody eats
      f.vx += (fd.col - f.col) * 0.00003 * dt; f.vy += (fd.row - f.row) * 0.00003 * dt;
      if (Math.abs(f.col - fd.col) < .8 && Math.abs(f.row - fd.row) < .8) eaten = true;
    }
    fd.t += dt;
    if (eaten || fd.t > 14000) { foods.splice(k, 1); continue; }
    const c = Math.round(fd.col), r = Math.round(fd.row), p = 3 * (r * F.COLS + c);
    buf[p] = Math.min(255, buf[p] + 120); buf[p + 1] = Math.min(255, buf[p + 1] + 110); buf[p + 2] = Math.min(255, buf[p + 2] + 80);
  }
}
const ledEl = $('#led');
if (ledEl) {
  let lastTap = 0;
  ledEl.addEventListener('pointerup', (e) => {
    const now = Date.now();
    if (now - lastTap < 320 && foods.length < 4) {
      const r = ledEl.getBoundingClientRect();
      foods.push({ col: Math.max(0, Math.min(15, ((e.clientX - r.left) / r.width) * 16)), row: 15, t: 0 });
      buzz(10);
    }
    lastTap = now;
  });
}

// CCTV: tap a channel to look closer, tap again to put it back
const wallEl = $('#wall');
if (wallEl) wallEl.addEventListener('click', (e) => {
  const t = e.target.closest('.tile'); if (!t || t.classList.contains('big')) return;
  const was = t.classList.contains('zoom');
  $$('.tile.zoom', wallEl).forEach((x) => x.classList.remove('zoom'));
  if (!was) { t.classList.add('zoom'); t.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
});

// the floor list: the 7th floor row fills in if you keep pressing it
const nf = $('.floors .nofloor');
if (nf) {
  let n7 = 0;
  nf.addEventListener('click', () => {
    n7++;
    const s = $('small', nf);
    if (n7 === 3) s.textContent = '안내 없음 (CAM 09)';
    if (n7 === 5) { nf.classList.add('lit'); s.textContent = '7F · CAM 09 · 1명'; buzz(30); }
  });
}

// the guard cannot log out mid-shift
$$('.login a, .sbar a').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  dialog('해저마을 관리자', '근무 시간에는 로그아웃할 수 없습니다.<br>교대자 인수 확인 후 다시 시도하십시오.', ['확인']);
}));
