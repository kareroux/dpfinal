// gacha-link.js: the computer side of the iPhone-in-the-drum link.
// The iPhone page (phone/index.html) counts drum turns with its own gyro and sends them
// through the Cloudflare relay (relay/). This module receives them on the demo page.
//
//   import { connectGacha } from '../phone/gacha-link.js';
//   const g = connectGacha({ onTurn: ({n, dir}) => ..., onCapsule: ({k}) => ..., onStatus: s => ... });
//   g.reset();   // zero the phone's count (new visitor / new run)
//   g.close();
//
// Messages are the same idea as hw/turn_counter (TURN n, CAPSULE k), as JSON:
//   {t:'turn', n, dir}    n counts from 1 since the phone started (or since reset); dir is 1 or -1
//   {t:'capsule', k}      every TURNS_PER_CAPSULE turns (3, same as garapon_r8)
//   {t:'stat', turns, deg, rate}   a few times a second while turning, every 3 s when still
// Backup for the demo: with keyboard:true (default) pressing "]" fakes one turn locally.

export const RELAY = 'wss://dpfinal-gacha-relay.hongsemin2006.workers.dev/ws';
export const TURNS_PER_CAPSULE = 3;

export function connectGacha(opts = {}) {
  const room = opts.room || new URLSearchParams(location.search).get('room') || 'dpfinal';
  const on = (name, data) => {
    const fn = opts['on' + name[0].toUpperCase() + name.slice(1)];
    if (fn) try { fn(data); } catch (e) { console.error(e); }
    window.dispatchEvent(new CustomEvent('gacha:' + name, { detail: data }));
  };
  let ws = null, closed = false, retry = 500, pingTimer = 0;
  let lastN = 0, fakeN = 0;
  const status = { connected: false, phones: 0, screens: 0 };
  const setStatus = (patch) => { Object.assign(status, patch); on('status', { ...status }); };

  function handle(m) {
    if (m.t === 'peers') setStatus({ phones: m.phones, screens: m.screens });
    else if (m.t === 'turn') {
      // If messages were lost while offline, the phone's n jumps; report each missed turn once.
      if (m.n <= lastN) { lastN = m.n; return; }   // phone was reset or restarted
      for (let n = lastN + 1; n <= m.n; n++) {
        on('turn', { n, dir: m.dir || 1, source: 'phone' });
        if (n % TURNS_PER_CAPSULE === 0) on('capsule', { k: n / TURNS_PER_CAPSULE, source: 'phone' });
      }
      lastN = m.n;
    } else if (m.t === 'stat') on('stat', m);
    else if (m.t === 'hello') { lastN = m.turns || 0; on('hello', m); }
  }

  function open() {
    if (closed) return;
    ws = new WebSocket(`${RELAY}?room=${encodeURIComponent(room)}&role=screen`);
    ws.onopen = () => {
      retry = 500; setStatus({ connected: true });
      clearInterval(pingTimer); pingTimer = setInterval(() => ws.readyState === 1 && ws.send('ping'), 20000);
    };
    ws.onmessage = (e) => { if (e.data === 'pong') return; try { handle(JSON.parse(e.data)); } catch (_) {} };
    ws.onclose = () => {
      clearInterval(pingTimer); setStatus({ connected: false, phones: 0 });
      if (!closed) setTimeout(open, retry), retry = Math.min(retry * 2, 8000);
    };
    ws.onerror = () => { try { ws.close(); } catch (_) {} };
  }
  open();

  const onKey = (e) => {
    if (e.key !== ']' || e.repeat) return;
    fakeN++;
    on('turn', { n: fakeN, dir: 1, source: 'keyboard' });
    if (fakeN % TURNS_PER_CAPSULE === 0) on('capsule', { k: fakeN / TURNS_PER_CAPSULE, source: 'keyboard' });
  };
  if (opts.keyboard !== false) addEventListener('keydown', onKey);

  return {
    get status() { return { ...status }; },
    reset() {
      lastN = 0; fakeN = 0;
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'reset' }));
    },
    close() { closed = true; removeEventListener('keydown', onKey); try { ws.close(); } catch (_) {} },
  };
}
