// Lamp input. Reads both lamps over USB serial (Web Serial, desktop Chrome/Edge),
// with keyboard keys standing in for the lamps while building.
//
// Lines understood (115200 baud, one per line):
//   sensors 0100 ...   어항 firmware as it is now (fish_lamp_v8 debug line, 4 IR sensors left→right)
//   F 0100             same, short form
//   G 73               뽑기 light level 0–100
//   T 1 / T -1 / T 0   뽑기 turning direction; the page ramps the level itself
//   STATE=RUN ... brightness_pct=33.3 ...  세민's 뽑기 lamp (hw/garapon_r9) status line: the level follows its brightness
//   CAPSULE 2          garapon / turn_counter: a capsule is due, so the level goes to 100%
//   TURN 4 / CAPSULE 1 세민's turn_counter (hw/turn_counter): turn count; every 3rd turn drops a capsule,
//                      handled like the iPhone's turns. CAPSULE adds nothing: TURN already lands on 100%.
//
// Lines the page writes back (same port, send(line)):
//   FOOD 2             to the 어항 lamp only: food was dropped on screen above sensor 3 (0-3); its fish gather there
//   C <n>              a capsule opened on screen (n = running capsule number); the lamp can light up.
//                      어항 펌웨어가 이 줄을 받는 처리는 보리 펌웨어에서 추가 예정.
//
// Keys: 1–4 hold = IR sensors, → / ← hold = turn the 뽑기 up / down.
//
// 뽑기 via the iPhone in the drum (phone/gacha-link.js, Cloudflare relay): every drum turn
// raises the level by a third, so three turns reach 100% and drop one capsule (same as the lamp).

export class Input {
  constructor() {
    this.ir = [false, false, false, false];
    this.level = 0;
    this.links = { aquarium: false, gacha: false };
    this.keyIr = [false, false, false, false];
    this.uiIr = [false, false, false, false];
    this.lastLine = '';
    this.serialIr = [false, false, false, false];
    this.keyDir = 0;
    this.serialDir = 0;
    this.serialLevel = null;
    this.phoneTarget = null;   // level the iPhone turns are heading to; null when idle
    this.onChange = () => {};
    this.writer = null;        // serial write side, set by connect()
    this.ports = [];           // { writer, kind: 'aquarium' | 'gacha' | null } per connected lamp

    addEventListener('keydown', (e) => {
      const i = '1234'.indexOf(e.key);
      if (i >= 0) this.keyIr[i] = true;
      if (e.key === 'ArrowRight') this.keyDir = 1;
      if (e.key === 'ArrowLeft') this.keyDir = -1;
    });
    addEventListener('keyup', (e) => {
      const i = '1234'.indexOf(e.key);
      if (i >= 0) this.keyIr[i] = false;
      if (e.key === 'ArrowRight' && this.keyDir === 1) this.keyDir = 0;
      if (e.key === 'ArrowLeft' && this.keyDir === -1) this.keyDir = 0;
    });
    addEventListener('blur', () => { this.keyIr.fill(false); this.keyDir = 0; });
  }

  get serialSupported() { return 'serial' in navigator; }

  update(dt) {
    for (let i = 0; i < 4; i++) this.ir[i] = this.keyIr[i] || this.serialIr[i] || this.uiIr[i];
    const dir = this.keyDir || this.serialDir;
    if (dir) {
      this.level = Math.min(1, Math.max(0, this.level + dir * dt * 0.28));
    } else if (this.phoneTarget !== null) {
      this.level += (this.phoneTarget - this.level) * (1 - Math.exp(-dt * 5));
      if (Math.abs(this.phoneTarget - this.level) < 0.003) { this.level = this.phoneTarget; this.phoneTarget = null; }
    } else if (this.serialLevel !== null) {
      this.level += (this.serialLevel - this.level) * (1 - Math.exp(-dt * 6));
    }
  }

  // turn n from the iPhone: the third turn of each capsule lands on 1 (jackpot)
  phoneTurn(dir, n) {
    const base = this.phoneTarget ?? this.level;
    const k = n ? n % 3 : -1;
    this.phoneTarget = k === 0 ? 1 : k > 0 ? Math.max(base, k / 3) : Math.min(1, Math.max(0, base + (dir < 0 ? -1 : 1) / 3));
    this.serialLevel = null;
    this.links.gacha = true;
    this.onChange();
  }
  // the iPhone's running angle (any direction), sent ~10x a second while the drum turns:
  // the level follows it smoothly between turns, 1080 deg per capsule
  phoneAngle(deg) {
    if (this.phoneTarget === 1 || this.level > 0.97) return;   // let the jackpot play and rearm first
    // only real movement counts: the phone repeats its last angle every 3 s while the drum is still,
    // and a resting angle near a full capsule used to fire the jackpot again and again
    if (deg === this.lastDeg) return;
    this.lastDeg = deg;
    const f = Math.min(0.95, (deg % 1080) / 1080);              // only the turn message itself can reach 100%
    if (f < (this.phoneTarget ?? this.level) - 0.5) return;     // wrapped past a capsule; the turn message handles it
    this.phoneTarget = Math.max(this.phoneTarget ?? 0, f);
    this.serialLevel = null; this.links.gacha = true; this.onChange();
  }


  // debug panel slider: sets the level directly, like turning the machine by hand
  setLevel(v) {
    this.level = Math.min(1, Math.max(0, v));
    this.serialLevel = null;
    this.phoneTarget = null;
  }

  // write one line to the connected port; silently nothing when there is no port
  send(line) {
    for (const p of this.ports) this.writeTo(p, line);
  }
  // only to the lamp that identified itself as `kind` (it says so in its own lines)
  sendTo(kind, line) {
    for (const p of this.ports) if (p.kind === kind) this.writeTo(p, line);
  }
  // Real time only: the lamp reads slower than the page can write, and Chrome queues whatever it hasn't taken.
  // While two writes are still waiting, a new line is dropped instead of queued, so nothing arrives late.
  // (Capsule and food lines are repeated over ~1.2 s, so one of the repeats still gets through.)
  writeTo(p, line) {
    if (!p.writer || (p.inflight || 0) >= 2) return;
    p.inflight = (p.inflight || 0) + 1;
    try {
      p.writer.write(line + '\n').catch(() => {}).finally(() => { p.inflight--; });
    } catch (e) { p.inflight--; /* port gone */ }
  }

  parse(line, port) {
    if (line) this.lastLine = line;
    let m;
    const g0 = this.links.gacha, a0 = this.links.aquarium;
    this.links.gacha = this.links.aquarium = false;
    const r = this.parseLine(line);
    if (port && this.links.aquarium) port.kind = 'aquarium';
    if (port && this.links.gacha) port.kind = 'gacha';
    this.links.gacha ||= g0; this.links.aquarium ||= a0;
    return r;
  }

  parseLine(line) {
    let m;
    if ((m = line.match(/(?:sensors|^F)\s*([01]{4})/))) {
      [...m[1]].forEach((c, i) => { this.serialIr[i] = c === '1'; });
      this.links.aquarium = true;
    } else if ((m = line.match(/^G\s*(\d{1,3})/))) {
      this.serialLevel = Math.min(100, +m[1]) / 100;
      this.links.gacha = true;
    } else if ((m = line.match(/^TURN\s+(\d+)/))) {
      this.serialDir = 0;
      this.phoneTurn(1, +m[1]);
      return;
    } else if ((m = line.match(/^STATE=RUN\b.*\bbrightness_pct=([\d.]+)/))) {
      if (this.phoneTarget === null) this.serialLevel = Math.min(100, +m[1]) / 100;
      this.serialDir = 0;
      this.links.gacha = true;
    } else if (/^CAPSULE\s+\d+/.test(line)) {
      // garapon flashes and resets its own brightness right after this line, so play the jackpot from here
      this.serialDir = 0;
      this.phoneTarget = 1;
      this.serialLevel = null;      // hold 100% until the lamp's next status line
      this.links.gacha = true;
    } else if ((m = line.match(/^T\s*(-?1|0)/))) {
      this.serialDir = +m[1];
      this.serialLevel = null;
      this.links.gacha = true;
    } else return;
    this.onChange();
  }

  // ports this browser was already allowed to open: reopen them without the picker (after a reset reload)
  // Each port on its own, retried: right after a reload the old page may still be letting go of it, and a
  // Bluetooth link (the 뽑기's HC-05) can take a few seconds to come back. One slow port never blocks the other.
  async reconnect() {
    if (!this.serialSupported) return;
    const ports = await navigator.serial.getPorts();
    await Promise.all(ports.map(async (port) => {
      for (let tryNo = 0; tryNo < 12; tryNo++) {
        if (this.ports.some((r) => r.port === port)) return;
        try { await this.connect(port); return; } catch (e) { await new Promise((r) => setTimeout(r, 700)); }
      }
    }));
  }

  // let go of every port before a reload so the next page can open them straight away
  async closeAll() {
    const recs = this.ports.slice();
    await Promise.race([
      Promise.all(recs.map(async (r) => {
        try { await r.reader?.cancel(); } catch (e) {}
        try { await r.writer?.close(); } catch (e) {}
        try { await r.done; } catch (e) {}
        try { await r.port.close(); } catch (e) {}
      })),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  }

  async connect(known) {
    if (!this.serialSupported) return;
    const port = known || await navigator.serial.requestPort();
    await port.open({ baudRate: 115200 });
    const rec = { writer: null, kind: null, port, reader: null, done: null };
    try {
      const enc = new TextEncoderStream();
      rec.done = enc.readable.pipeTo(port.writable).catch(() => {});
      rec.writer = this.writer = enc.writable.getWriter();
    } catch (e) { this.writer = null; }
    this.ports.push(rec);
    const reader = rec.reader = port.readable.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    (async () => {
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += value;
          let k;
          while ((k = buf.indexOf('\n')) >= 0) {
            this.parse(buf.slice(0, k).trim(), rec);
            buf = buf.slice(k + 1);
          }
        }
      } catch (e) { /* unplugged */ }
      this.ports = this.ports.filter((p) => p !== rec);
      this.writer = this.ports.at(-1)?.writer ?? null;
      this.serialIr.fill(false);
      this.serialDir = 0;
      this.onChange();
    })();
  }
}
