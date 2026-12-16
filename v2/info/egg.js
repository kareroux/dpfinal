// egg.js: small things to find. Nothing here is announced anywhere on the page.
// Touch first: every egg can be reached with a finger. Each one guards its own DOM lookups, so a missing element never throws.
const $ = (s, r = document) => r.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const typing = (t) => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// per-visit limit for each egg, memory only
const fired = {};
const allow = (k, max = 3) => (fired[k] = (fired[k] || 0) + 1) <= max;

// n quick taps in a row on one element (works for touch and mouse; a long press does not count)
function multiTap(el, n, gap, fn) {
  if (!el) return;
  let c = 0, last = 0, downAt = 0;
  el.addEventListener('pointerdown', () => { downAt = Date.now(); });
  el.addEventListener('pointerup', () => {
    const now = Date.now();
    if (now - downAt > 450) { c = 0; return; }
    c = now - last < gap ? c + 1 : 1; last = now;
    if (c >= n) { c = 0; fn(); }
  });
}

// small self-removing note at the bottom of the screen; one at a time
let toastEl = null, toastT = 0;
function toast(msg, ms = 1800) {
  if (toastEl) toastEl.remove();
  toastEl = document.createElement('div'); toastEl.className = 'egg-toast'; toastEl.setAttribute('role', 'status');
  toastEl.textContent = msg; document.body.append(toastEl);
  clearTimeout(toastT); toastT = setTimeout(() => { toastEl?.remove(); toastEl = null; }, ms);
}

// 1. tab title: away for 20s+, then back
(() => {
  const base = document.title;
  let hiddenAt = 0, back = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (!hiddenAt || Date.now() - hiddenAt < 20000) return;
    hiddenAt = 0;
    document.title = '미디어관 11층 - 1명 보는 중';
    clearTimeout(back);
    back = setTimeout(() => { document.title = base; }, 2600);
  });
})();

// 2. console
setTimeout(() => {
  console.log('11층 사무실은 19시에 닫습니다. 개발자 도구를 열어 두신 분은 누구십니까?');
  const used = [1, 2, 3, 5, 6, 7, 9];
  const gone = [];
  for (let n = 1; n <= 9; n++) if (!used.includes(n)) gone.push('CAM ' + String(n).padStart(2, '0'));
  console.log(gone.join(', ') + '은 없는 번호입니다');
}, 1200);

// 3. the last rule hides a line: select it (desktop), or double tap the last rule (phone)
(() => {
  const li = $('#rules li:last-child');
  if (!li) return;
  const s = document.createElement('span');
  s.className = 'egg-sel';
  s.textContent = ' 뒤돌아보지 마세요';
  li.append(s);
  multiTap(li, 2, 500, () => {
    if (!allow('rule')) return;
    s.classList.add('show');
    setTimeout(() => s.classList.remove('show'), 3000);
  });
})();

// 5. the visit counter: five quick clicks. 5b. hold a number for half a second: it counts down to zero and comes back
(() => {
  const odos = [...document.querySelectorAll('.counter-row .odo')];
  odos.forEach((odo) => {
    const real = odo.textContent;
    let n = 0, last = 0, busy = false, holdT = 0;
    const run = async (mode) => {
      if (busy) return; busy = true;
      if (mode === 'rush') {
        odo.textContent = '000000';
        await wait(calm ? 500 : 900);
      } else {
        // count down from the shown number (or from 0003 when it already shows zero)
        let v = Number(real) || 3; const w = real.length;
        if (calm) v = 0;
        while (v > 0) { v -= Math.max(1, Math.ceil(v / 4)); odo.textContent = String(Math.max(0, v)).padStart(w, '0'); await wait(110); }
        await wait(calm ? 400 : 700);
      }
      odo.textContent = real; busy = false;
    };
    odo.addEventListener('click', () => {
      const now = Date.now();
      n = now - last < 700 ? n + 1 : 1; last = now;
      if (n < 5) return;
      n = 0; run('rush');
    });
    odo.addEventListener('pointerdown', () => { holdT = setTimeout(() => { if (allow('odo')) { n = 0; run('down'); } }, 500); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => odo.addEventListener(ev, () => clearTimeout(holdT)));
    odo.addEventListener('contextmenu', (e) => e.preventDefault());   // the long press belongs to the number
  });
})();

// 6. the shadow on the logo: it turns its head toward you (mouse still 3 s, or a finger on the logo).
//    1. tap the logo: the head turns for 0.3 s; five taps: the top line says one thing for a second
(() => {
  const logo = $('.lmark');
  if (!logo) return;
  const head = [...logo.querySelectorAll('rect.w')].filter((r) => (r.getAttribute('x') === '9' && r.getAttribute('y') === '5') || (r.getAttribute('x') === '10' && r.getAttribute('y') === '4'));
  if (!head.length) return;
  let t = 0, back = 0;
  const turn = (deg, sec) => head.forEach((r) => {
    r.style.transformBox = 'view-box'; r.style.transformOrigin = '10.5px 8px';
    r.style.transition = calm ? 'none' : `transform ${sec}s ease-out`;
    r.style.transform = deg ? `rotate(${deg}deg)` : '';
  });
  const dirOf = (x) => { const b = logo.getBoundingClientRect(); return x < b.left + b.width * (10.5 / 34) ? -7 : 7; };
  logo.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(t); const px = e.clientX;
    t = setTimeout(() => turn(dirOf(px), 1.6), 3000);
  });
  logo.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { clearTimeout(t); turn(0, .2); } });
  // touch or click: look toward the finger, then look away again
  let taps = 0, lastTap = 0, said = false;
  logo.addEventListener('pointerdown', (e) => {
    clearTimeout(back); turn(dirOf(e.clientX), .12);
    back = setTimeout(() => turn(0, .2), 300);
    const now = Date.now(); taps = now - lastTap < 1200 ? taps + 1 : 1; lastTap = now;
    if (taps >= 5 && !said && allow('logo', 2)) {
      taps = 0; said = true;
      const top = $('.welcome'); if (!top) { said = false; return; }
      const old = top.textContent; top.textContent = '그만 보세요';
      setTimeout(() => { top.textContent = old; said = false; }, 1000);
    }
  });
})();

// 7. the floor table has no 12F; only a tooltip
(() => {
  const row = $('#b3Row');
  if (row) row.title = '엘리베이터 12 버튼은 점검 중입니다';
})();

// 8. CAM 11, the corridor camera: type 1, 1, F, or tap the 11F row three times in a row
const camEleven = (() => {
  let busy = false;
  return () => {
    if (busy || !allow('cam11', 4)) return;
    busy = true;
    const v = document.createElement('div'); v.className = 'egg-cctv' + (calm ? ' calm' : '');
    v.innerHTML = '<span>CAM 11</span>';
    document.body.append(v);
    setTimeout(() => { v.remove(); busy = false; }, 2000);
  };
})();
(() => {
  let seq = '', last = 0;
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || e.key.length !== 1) return;
    const now = Date.now();
    if (now - last > 2500) seq = '';
    last = now;
    seq = (seq + e.key.toUpperCase()).slice(-3);
    if (seq === '11F') { seq = ''; camEleven(); }
  });
  multiTap($('#b3Row'), 3, 700, camEleven);
})();

// 9. all the way down, then back up: one line in the ticker
(() => {
  const tick = $('#ticker');
  if (!tick) return;
  let bottomed = false, done = false;
  const onScroll = () => {
    if (done) return;
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    if (max > 200 && y >= max - 4) bottomed = true;
    else if (bottomed && y < 40) {
      done = true;
      const old = tick.innerHTML;
      tick.classList.add('egg-tick');
      tick.textContent = '맨 아래까지 보셨군요. 거기엔 더 이상 아무것도 없어요^^';
      setTimeout(() => { tick.innerHTML = old; tick.classList.remove('egg-tick'); }, 4000);
    }
  };
  addEventListener('scroll', onScroll, { passive: true });
})();

// 2b. footer: tap the document number (or the year bar) and it changes one character at a time
(() => {
  const doc = $('#docno'), yrs = $('#years');
  if (!doc) return;
  const real = doc.textContent, target = '11F-0';
  let busy = false;
  const run = async () => {
    if (busy || !allow('docno')) return;
    busy = true;
    if (!calm) for (let i = 1; i <= target.length; i++) { doc.textContent = target.slice(0, i) + real.slice(i); await wait(210); }
    doc.textContent = target;
    await wait(3000);
    doc.textContent = real; busy = false;
  };
  [doc, yrs].forEach((el) => el && el.addEventListener('click', run));
})();

// 6b. ticker: tap a sentence; it stops for a second and one thing in it is different
(() => {
  const tick = $('#ticker');
  if (!tick) return;
  const ALT = [
    '12월 한 달간 11층 영상 스튜디오 조명 교체 공사로 이용할 수 없어요.',
    '매주 토요일 오후 2시, 1층 로비에서 시설 안내 설명회가 닫혀요!',
    '관내 음식물 반입과 뒤돌아보기를 삼가 주세요.',
    '일행과 떨어지셨다면 돌아보지 마시고 1층 안내 데스크로 와 주세요.',
  ];
  let busy = false;
  tick.addEventListener('click', (e) => {
    const s = e.target.closest('.tk');
    if (!s || busy || !ALT[s.dataset.i] || !allow('tick', 5)) return;
    busy = true;
    const old = s.textContent;
    tick.classList.add('hold'); s.textContent = ALT[s.dataset.i];
    setTimeout(() => { s.textContent = old; tick.classList.remove('hold'); busy = false; }, 1600);
  });
})();

// 8b. scroll rests two thirds down the page for a second: a faint dark edge, two frames
(() => {
  let t = 0, done = 0;
  addEventListener('scroll', () => {
    clearTimeout(t);
    const max = document.documentElement.scrollHeight - innerHeight;
    if (max < 400 || done >= 2) return;
    const p = scrollY / max;
    if (p < .62 || p > .70) return;
    t = setTimeout(() => {
      done++;
      const v = document.createElement('div'); v.className = 'egg-edge'; document.body.append(v);
      requestAnimationFrame(() => requestAnimationFrame(() => v.remove()));
    }, 1000);
  }, { passive: true });
})();

// 9b. a phone held upside down: the tab title goes one floor down
(() => {
  try {
    if (!('DeviceOrientationEvent' in window) || typeof DeviceOrientationEvent.requestPermission === 'function') return;   // iOS asks first: skip
    let down = false, prev = '';
    const NAME = '미디어관 11층 - 아래층';
    addEventListener('deviceorientation', (e) => {
      const b = e.beta; if (typeof b !== 'number') return;
      if (!down && b < -60 && b > -120 && allow('flip', 6)) { down = true; prev = document.title; document.title = NAME; }
      else if (down && b > -30) { down = false; if (document.title === NAME) document.title = prev; }
    }, { passive: true });
  } catch { /* no sensor */ }
})();

// 10. the seventh turn of the machine leaves one capsule in the chute: tap the chute, then tap the capsule
(() => {
  const chute = $('#chute');
  if (!chute) return;
  let armed = false, used = false;
  document.addEventListener('b3:seventh', () => { if (!used) armed = true; });
  chute.addEventListener('click', (e) => {
    if (e.target.closest('.egg-cap2')) { e.target.closest('.egg-cap2').remove(); return; }
    if (!armed || used) return;
    armed = false; used = true;
    const c = document.createElement('i'); c.className = 'egg-cap2'; c.setAttribute('role', 'button'); c.setAttribute('aria-label', '캡슐');
    chute.append(c);
  });
})();

// 12. CAM 04 does not exist
(() => {
  const el = $('.egg-cam4');
  if (!el) return;
  const say = () => toast('CAM 04는 없는 번호입니다');
  el.addEventListener('click', say);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); say(); } });
})();

// 4 (guestbook replies) and the seventh turn of the knob live in b3.js, next to the code they hook into.
// CAM 03 long press (the fish that stops) lives in b3.js too, where the fish are.
