// /info v15: information-first 해저마을 homepage. The play (lobby gacha, big tank, CCTV, closing story) lives in /demo.
// What stays here is the period detail of a 2003 homepage: ticker, visitor counter, rules and signs, the guestbook
// that remembers you, a closed-hours dialog and a "time you stayed" line. Words live in copy.js.
import { COPY } from './copy.js?v=15c';   // versioned so a phone never mixes an old copy.js with this file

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

// a small buzz where the phone can vibrate (guestbook only)
function buzz(pattern = 20) {
  if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch { /* blocked */ } }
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

// ---------- words on the page ----------
$('#ticker').textContent = [...COPY.ticker, ...COPY.ticker].join('  ─  ');
$('#rules').innerHTML = COPY.rules.map((r) => `<li>${esc(r)}</li>`).join('');
$('#signs').innerHTML = COPY.signs.map((s) => `<li>${esc(s)}</li>`).join('');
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

// ---------- the page notices you: a second visitor now and then ----------
const viewers = $('#viewers');
if (!calm) {
  const visit = () => { viewers.textContent = '2'; viewers.classList.add('more'); setTimeout(() => { viewers.textContent = '1'; viewers.classList.remove('more'); }, 7000); };
  setTimeout(visit, 40000); setInterval(visit, 170000);
}

// ---------- v15c: main banner slideshow (2003 flash banner) ----------
{
  const root = $('#slides'), slides = $$('.slide', root), dots = $$('.dots button'), cam = $('#camName'), clock = $('#slTime');
  const NAMES = ['CAM 01', 'CAM 02', 'CAM 01'];
  let cur = 0, timer = 0;
  const show = (i) => {
    cur = (i + slides.length) % slides.length;
    slides.forEach((s, k) => s.classList.toggle('on', k === cur));
    dots.forEach((d, k) => { d.classList.toggle('on', k === cur); d.setAttribute('aria-current', k === cur ? 'true' : 'false'); });
    cam.textContent = NAMES[cur];
  };
  const restart = () => { clearInterval(timer); timer = setInterval(() => show(cur + 1), 6000); };
  dots.forEach((d, k) => d.addEventListener('click', () => { show(k); restart(); }));
  restart();
  // the OSD clock starts at 21:41:07 on the saved day and counts on
  const base = Date.UTC(2003, 2, 27, 21, 41, 7), born = Date.now();
  const tick = () => {
    const d = new Date(base + Date.now() - born);
    clock.textContent = `2003.03.27 ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  };
  tick(); setInterval(tick, 1000);
}
