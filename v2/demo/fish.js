// Port of lamp/code/fish_lamp_v8/fish_core.cpp (the code the UNO runs), integer maths kept.
// Picture space: col 0 = viewer's left, row 0 = bottom. The lamp maps this onto its LEDs.
export const COLS = 16, ROWS = 16, NUM_LEDS = 256, NUM_SENSORS = 4, MAX_FISH = 12;
const SENSOR_COL = [657, 1509, 2331, 3183];               // Q8 LED, above each IR sensor
const XMAX = (COLS - 1) << 16, YMAX = (ROWS - 1) << 16;
const WATER = [[40, 90, 255], [32, 105, 248], [40, 90, 255], [32, 78, 232]];
const P = {
  numFish: 12, cruiseSpeed: 638, rushSpeed: 1294, wanderAccel: 5010, attractGain: 700, attractRadius: 4304,
  separation: 384, sepGain: 2400, drag: 180, nibble: 2951, glowRadius: 22, fishBright: 206, excitedBright: 255,
  fishR: 255, fishG: 170, fishB: 90, ambient: 39, ambR: 40, ambG: 90, ambB: 255, targetRowQ4: 48, onFrames: 3,
  holdMs: 256, maxMilliamps: 1500, cohesion: 500, cohesionRadius: 1024, cycleShift: 6, scatterMs: 1100,
  scatterGain: 7000, scatterRadius: 1280, waterDrift: 1, waterShift: 8,
};
const div = (a, b) => Math.trunc(a / b);
const i16 = v => (v << 16) >> 16;
const isqrt = v => Math.floor(Math.sqrt(v));
let rng = 1, clockMs = 0, scatterX = 0, scatterY = 0, scatterPending = 0, lastMa = 0;
const fish = [], tgt = [], falloff = new Uint8Array(64);

function rnd() { rng ^= (rng << 7) & 0xffff; rng ^= rng >> 9; rng ^= (rng << 8) & 0xffff; return rng; }
function rndS(amp) { return amp <= 0 ? 0 : Math.floor(rnd() * (2 * amp + 1) / 65536) - amp; }

(function buildFalloff() {
  const r = P.glowRadius << 4, r2 = r * r;
  for (let k = 0; k < 64; k++) {
    const d2 = k << 13; let v = 0;
    if (d2 < r2) { const t = Math.floor(((r2 - d2) * 256) / r2); v = (255 * t * t) >> 16; }
    falloff[k] = v;
  }
})();

export function init(seed) {
  rng = (seed & 0xffff) || 1;
  fish.length = 0;
  for (let i = 0; i < MAX_FISH; i++) fish.push({
    x: (rnd() % ((COLS - 1) * 64)) << 10, y: (rnd() % ((ROWS - 1) * 64)) << 10,
    vx: i16(rndS(P.cruiseSpeed)), vy: i16(rndS(div(P.cruiseSpeed, 2))), energy: 0, phase: rnd(), scatter: 0 });
  tgt.length = 0;
  for (let s = 0; s < NUM_SENSORS; s++) tgt.push({ lostMs: 0, seen: 0, active: 0 });
  scatterPending = 0; clockMs = 0;
}

export function sense(seen, dt) {
  for (let s = 0; s < NUM_SENSORS; s++) {
    const t = tgt[s];
    if (seen[s]) { t.lostMs = 0; if (t.seen < 255) t.seen++; if (t.seen >= P.onFrames) t.active = 1; }
    else {
      t.seen = 0;
      if (t.active) {
        t.lostMs = Math.min(65535, t.lostMs + dt);
        if (t.lostMs >= P.holdMs) { t.active = 0; scatterX = SENSOR_COL[s] << 8; scatterY = P.targetRowQ4 << 12; scatterPending = 1; }
      }
    }
  }
}

export function update(dt) {
  if (dt > 60) dt = 60;
  clockMs += dt;
  const ar2 = P.attractRadius * P.attractRadius, sep = P.separation, sep2 = sep * sep, ty = P.targetRowQ4 << 12;
  if (scatterPending) {
    const sr2 = P.scatterRadius * P.scatterRadius;
    for (const f of fish) { const dx = (f.x - scatterX) >> 8, dy = (f.y - scatterY) >> 8; if (dx * dx + dy * dy < sr2) { f.scatter = P.scatterMs; f.energy = 255; } }
    scatterPending = 0;
  }
  for (let i = 0; i < P.numFish; i++) {
    const a = fish[i];
    let ax = rndS(P.wanderAccel), ay = rndS(div(P.wanderAccel, 2));
    let best = 0x7fffffff, bdx = 0, bdy = 0;
    for (let s = 0; s < NUM_SENSORS; s++) {
      if (!tgt[s].active) continue;
      const dx = ((SENSOR_COL[s] << 8) - a.x) >> 8, dy = (ty - a.y) >> 8, d2 = dx * dx + dy * dy;
      if (d2 < best) { best = d2; bdx = dx; bdy = dy; }
    }
    if (best < ar2) {
      ax += (bdx * P.attractGain) >> 8; ay += (bdy * P.attractGain) >> 8;
      if (best < 256 * 256 * 2) { ax += rndS(P.nibble); ay += rndS(P.nibble); }
      a.energy = Math.min(255, a.energy + dt);
    } else a.energy = Math.max(0, a.energy - div(dt, 4));

    { // slow together / apart drift
      const ph = (Math.floor(clockMs / (1 << P.cycleShift)) + a.phase) & 511;
      const tri = ph < 256 ? ph : 511 - ph, coh = div(P.cohesion * (tri - 128), 128), cr2 = P.cohesionRadius * P.cohesionRadius;
      let sx = 0, sy = 0, n = 0;
      for (let j = 0; j < P.numFish; j++) {
        if (j === i) continue;
        const dx = (fish[j].x - a.x) >> 8, dy = (fish[j].y - a.y) >> 8;
        if (dx * dx + dy * dy >= cr2) continue;
        sx += dx; sy += dy; n++;
      }
      if (n > 0 && best >= ar2 && a.scatter === 0) { ax += (div(sx, n) * coh) >> 8; ay += (div(sy, n) * coh) >> 8; }
    }
    if (a.scatter > 0 && best >= ar2) {
      let dx = (a.x - scatterX) >> 8, dy = (a.y - scatterY) >> 8, d = isqrt(dx * dx + dy * dy);
      if (d < 64) { dx = rndS(256); dy = rndS(256); d = isqrt(dx * dx + dy * dy) + 1; }
      ax += div(dx * P.scatterGain, d); ay += div(dy * P.scatterGain, d);
      a.scatter = a.scatter > dt ? a.scatter - dt : 0;
      a.energy = 255;
    } else if (best < ar2) a.scatter = 0;

    for (let j = 0; j < P.numFish; j++) {
      if (j === i) continue;
      const dx = (fish[j].x - a.x) >> 8, dy = (fish[j].y - a.y) >> 8, d2 = dx * dx + dy * dy;
      if (d2 >= sep2 || d2 === 0) continue;
      const d = isqrt(d2), push = div(P.sepGain * (sep - d), sep);
      ax -= div(dx * push, d); ay -= div(dy * push, d);
    }
    if (a.x < 1 << 15) ax += 900;
    if (a.x > XMAX - (1 << 15)) ax -= 900;
    if (a.y < 1 << 15) ay += 900;
    if (a.y > YMAX - (1 << 15)) ay -= 900;

    let vx = a.vx + div(ax * dt, 1000), vy = a.vy + div(ay * dt, 1000);
    vx -= div(vx * P.drag * dt, 256000); vy -= div(vy * P.drag * dt, 256000);
    const vmax = P.cruiseSpeed + div((P.rushSpeed - P.cruiseSpeed) * a.energy, 255), sp = isqrt(vx * vx + vy * vy);
    if (sp > vmax && sp > 0) { vx = div(vx * vmax, sp); vy = div(vy * vmax, sp); }
    a.vx = i16(vx); a.vy = i16(vy);
    a.x += div(vx * dt * 256, 1000); a.y += div(vy * dt * 256, 1000);
    if (a.x < 0) { a.x = 0; a.vx = i16(-a.vx); }
    if (a.x > XMAX) { a.x = XMAX; a.vx = i16(-a.vx); }
    if (a.y < 0) { a.y = 0; a.vy = i16(-a.vy); }
    if (a.y > YMAX) { a.y = YMAX; a.vy = i16(-a.vy); }
  }
}

// rgb: Uint8Array(256 * 3), index (row * 16 + col) * 3, row 0 = bottom
export function render(rgb) {
  const ph = Math.floor(clockMs / 16) & 511, tri = ph < 256 ? ph : 511 - ph;
  const lvl = Math.floor((P.ambient * (192 + Math.floor(tri / 4))) / 256);
  const w = Math.floor(clockMs / (1 << P.waterShift)) & 1023, seg = w >> 8, f = w & 255, nx = (seg + 1) & 3;
  const c = [0, 1, 2].map(k => (WATER[seg][k] * (256 - f) + WATER[nx][k] * f) >> 8);
  const amb = c.map(v => Math.floor((v * lvl) / 255));
  for (let i = 0; i < NUM_LEDS; i++) { rgb[3 * i] = amb[0]; rgb[3 * i + 1] = amb[1]; rgb[3 * i + 2] = amb[2]; }
  for (let i = 0; i < P.numFish; i++) {
    const cx = fish[i].x >> 8, cy = fish[i].y >> 8;
    const bright = P.fishBright + div((P.excitedBright - P.fishBright) * fish[i].energy, 255);
    const c0 = cx >> 8, r0 = cy >> 8;
    for (let dc = -2; dc <= 3; dc++) {
      const col = c0 + dc; if (col < 0 || col >= COLS) continue;
      const dx = (col << 8) - cx;
      for (let dr = -2; dr <= 3; dr++) {
        const row = r0 + dr; if (row < 0 || row >= ROWS) continue;
        const dy = (row << 8) - cy, k = (dx * dx + dy * dy) >> 13;
        if (k >= 64) continue;
        const v = div(falloff[k] * bright, 255), p = 3 * (row * COLS + col);
        rgb[p] = Math.min(255, rgb[p] + div(P.fishR * v, 255));
        rgb[p + 1] = Math.min(255, rgb[p + 1] + div(P.fishG * v, 255));
        rgb[p + 2] = Math.min(255, rgb[p + 2] + div(P.fishB * v, 255));
      }
    }
  }
  let sum = 0; for (let i = 0; i < NUM_LEDS * 3; i++) sum += rgb[i];
  let ma = NUM_LEDS + Math.floor((sum * 20) / 255);
  if (ma > P.maxMilliamps && sum > 0) {
    const scale = Math.floor(((P.maxMilliamps - NUM_LEDS) * 255 * 256) / (sum * 20));
    sum = 0;
    for (let i = 0; i < NUM_LEDS * 3; i++) { rgb[i] = (rgb[i] * scale) >> 8; sum += rgb[i]; }
    ma = NUM_LEDS + Math.floor((sum * 20) / 255);
  }
  lastMa = ma;
}

export const activeSensors = () => tgt.map(t => t.active);
export const milliamps = () => lastMa;
