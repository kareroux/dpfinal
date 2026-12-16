// egg.js: small things to find. Nothing here is announced anywhere on the page.
// Every egg guards its own DOM lookups, so a missing element never throws.
const $ = (s, r = document) => r.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const typing = (t) => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);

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

// 3. a line that shows only when selected (the page's last rule)
(() => {
  const li = $('#rules li:last-child');
  if (!li) return;
  const s = document.createElement('span');
  s.className = 'egg-sel';
  s.textContent = ' 뒤돌아보지 마세요';
  li.append(s);
})();

// 5. the visit counter: five quick clicks
(() => {
  const odo = $('.counter-row .odo');
  if (!odo) return;
  const real = odo.textContent;
  let n = 0, last = 0, busy = false;
  odo.addEventListener('click', () => {
    const now = Date.now();
    n = now - last < 700 ? n + 1 : 1; last = now;
    if (n < 5 || busy) return;
    n = 0; busy = true;
    odo.textContent = '000000';
    odo.title = '방문자 목록에 없는 방문자';
    requestAnimationFrame(() => requestAnimationFrame(() => { odo.removeAttribute('title'); }));
    setTimeout(() => { odo.textContent = real; busy = false; }, calm ? 500 : 900);
  });
})();

// 6. the shadow on the logo turns its head toward you after three still seconds
(() => {
  const logo = $('.lmark');
  if (!logo) return;
  const head = [...logo.querySelectorAll('rect.w')].filter((r) => (r.getAttribute('x') === '9' && r.getAttribute('y') === '5') || (r.getAttribute('x') === '10' && r.getAttribute('y') === '4'));
  if (!head.length) return;
  let t = 0, px = 0;
  const reset = () => head.forEach((r) => { r.style.transform = ''; });
  logo.addEventListener('pointermove', (e) => {
    px = e.clientX; clearTimeout(t);
    t = setTimeout(() => {
      const b = logo.getBoundingClientRect(), hx = b.left + b.width * (10.5 / 34);
      const deg = px < hx ? -7 : 7;
      head.forEach((r) => {
        r.style.transformBox = 'view-box'; r.style.transformOrigin = '10.5px 8px';
        r.style.transition = calm ? 'none' : 'transform 1.6s ease-out';
        r.style.transform = `rotate(${deg}deg)`;
      });
    }, 3000);
  });
  logo.addEventListener('pointerleave', () => { clearTimeout(t); reset(); });
})();

// 7. the floor table has no 12F; only a tooltip
(() => {
  const row = $('#b3Row');
  if (row) row.title = '엘리베이터 12 버튼은 점검 중입니다';
})();

// 8. 1, 1, F: the corridor camera
(() => {
  let seq = '', off = 0, last = 0, busy = false;
  const show = () => {
    if (busy) return;
    busy = true;
    const v = document.createElement('div'); v.className = 'egg-cctv' + (calm ? ' calm' : '');
    v.innerHTML = '<span>CAM 11</span>';
    document.body.append(v);
    setTimeout(() => { v.remove(); busy = false; }, 2000);
  };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || e.key.length !== 1) return;
    const now = Date.now();
    if (now - last > 2500) seq = '';
    last = now;
    seq = (seq + e.key.toUpperCase()).slice(-3);
    if (seq === '11F') { seq = ''; show(); }
  });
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
      const old = tick.textContent;
      tick.classList.add('egg-tick');
      tick.textContent = '맨 아래까지 보셨군요. 거기엔 더 이상 아무것도 없어요^^';
      setTimeout(() => { tick.textContent = old; tick.classList.remove('egg-tick'); }, 4000);
    }
  };
  addEventListener('scroll', onScroll, { passive: true });
})();

// 4 (guestbook name "관리실") and the seventh turn of the knob live in b3.js, next to the code they hook into.
