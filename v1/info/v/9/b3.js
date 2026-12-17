// /info v9: the cached page answers back. Phone first: touch, drag, shake, vibration.
// The tank runs the same fish code the lamp's UNO runs (../demo/fish.js).
import * as F from '../../../demo/fish.js';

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
if (b3q === 'reset') { store.set('breach', ''); dead = false; tank.classList.remove('dead'); setMsg('아래쪽을 손가락으로 문질러 보십시오. 흔들지는 마십시오.'); }
if (b3q === '13') nextGhost = performance.now() + 2500;

async function breach() {
  dead = true; store.set('breach', today());
  const n = name();
  ghost = { col: touchCol, row: touchRow, until: Infinity };
  buzz([200, 80, 200, 80, 600]);
  tank.classList.add('breach');
  await new Promise((r) => setTimeout(r, 1400));
  await takeover([
    ['red', '긴급 경보 방송<br>지하 3층 조명'],
    ['red', '열세 마리로 보이는 날<br>손을 대셨습니다'],
    ['inv fast', '세지 마십시오'],
    ['inv2', n ? `${n}님<br>손을 떼십시오` : '손을 떼십시오'],
    ['blue', '오늘은 더 이상<br>켜지 않습니다'],
  ], { buzzAt: [1, 3] });
  tank.classList.remove('breach'); tank.classList.add('dead');
  setMsg('오늘은 손을 대셨습니다. 내일 다시 켜집니다.');
  bumpViewers();
}

function draw(now) {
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
  for (let r = 0; r < F.ROWS; r++) for (let c = 0; c < F.COLS; c++) {
    const p = 3 * (r * F.COLS + c), q = 4 * ((F.ROWS - 1 - r) * F.COLS + c);
    img.data[q] = rgb[p]; img.data[q + 1] = rgb[p + 1]; img.data[q + 2] = rgb[p + 2]; img.data[q + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  hud.textContent = dead ? (ghost ? '1' : '0') : '12';
  hud.parentElement.classList.toggle('odd', !!ghost && !dead);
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
  if (shakes === 3) await dialog('채널 B3', '어항을 흔들지 마십시오.<br>물고기가 어지러워합니다.');
  if (shakes === 5) { summonGhost(9000); await dialog('채널 B3', '하나가 떨어졌습니다.<br>세어 보지 마십시오.', ['확인'], '?'); }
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
    gbList.append(entry({ who: n, msg: '내려가 볼게요. 불 켜져 있으면 손 흔들어 주세요.', when: '2003.03.17 02:41', cls: 'old' }));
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
    const r = entry({ who: '관리실', msg: `${who}님, 지금 어디서 보고 계세요? 그 방 불은 켜져 있나요?`, when: stamp(), cls: 'reply' });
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
  dialog('채널 B3', '오른쪽 버튼(길게 누르기)을 사용할 수 없습니다.<br>화면을 가져가지 마십시오.');
});

// leaving the tab and coming back
let leftAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { leftAt = Date.now(); return; }
  const away = Math.round((Date.now() - leftAt) / 1000);
  if (!leftAt || away < 6 || dlgOpen) return;
  const t6 = $('#wall .tile:nth-child(6)'); if (t6) t6.classList.add('moved');
  buzz([40, 60, 40]);
  dialog('채널 B3', `돌아오셨군요.<br>자리를 비우신 ${pad(Math.floor(away / 60))}:${pad(away % 60)} 동안 CAM 06에서 움직임이 있었습니다.`);
});

// sitting still
let idleT;
const idle = () => {
  clearTimeout(idleT);
  idleT = setTimeout(async () => {
    if (dlgOpen || document.hidden || !take.hidden) return idle();
    const v = await dialog('채널 B3', '아직 보고 계십니까?', ['예', '아니오'], '?');
    if (v === 1) { bumpViewers(); await dialog('채널 B3', '그럼 지금 이 화면은<br>누가 보고 있습니까?', ['확인'], '?'); }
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
