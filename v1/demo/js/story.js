// Story lines: a night-duty log that types itself out in one small box now and then.
// One DOM element, CSS animation only (see #story in index.html). Off with ?nostory.
//
// Events: start (the wall appears), capsule (a capsule reaches the tank), hand (an IR sensor sees a hand),
// idle (nothing touched for a while). One line at a time, at least MIN_GAP seconds apart, per-event cooldown.

const LINES = {
  start: [
    '폐장 시각입니다, 수조 조명은 켜 둡니다',
    '야간 근무를 시작합니다, 전 구역 이상 없습니다',
    '관람객 퇴장을 확인했습니다, 수조 불은 그대로 둡니다',
  ],
  capsule: [
    '수조에 새 물고기가 들어왔습니다',
    '새 물고기가 입수했습니다, 시각을 기록합니다',
    '캡슐이 떨어졌습니다, 새 물고기로 보입니다',
  ],
  hand: [
    '누군가 어항에 손을 댔습니다',
    '어항 앞 센서가 반응했습니다, 손이 닿은 것으로 보입니다',
    '어항 유리 앞에서 손이 감지되었습니다',
  ],
  idle: [
    '순찰 중입니다, 해저 터널 이상 없습니다',
    '순찰 중입니다, 비상계단 조명을 점검했습니다',
    '23시 순찰을 마쳤습니다, 변동 사항 없습니다',
    '수조 수온을 기록했습니다, 평소와 같습니다',
  ],
};
const COOLDOWN = { start: 1e9, capsule: 45, hand: 40, idle: 70 };   // seconds, per event
const MIN_GAP = 15;       // seconds between any two lines
const IDLE_AFTER = 50;    // seconds without any input before a patrol line
const HOLD = 4.2;         // seconds a line stays after it is typed
const PENDING_TTL = 20;   // a line that had to wait is dropped after this long

// With each capsule the log slips a little (off with ?calm, ?nostory, ?debug): from the 2nd capsule an idle line
// carries an earlier time than the one before it, from the 3rd the same sentence comes twice in a row,
// from the 4th the count of people left in the tank hall is one more than the real one.
const SLIP_IDLE = [   // [capsules needed, line], used in order, one per idle line
  [2, '23시 순찰을 마쳤습니다, 변동 사항 없습니다'],
  [2, '22시 40분 순찰을 마쳤습니다, 변동 사항 없습니다'],
  [3, '전 구역 이상 없습니다'],
  [3, '전 구역 이상 없습니다'],
];
const HALL_START = 12;    // people in the tank hall before the first capsule (three leave per capsule)

export function createStory({ bus, input, el, calm = false }) {
  if (!el) return { start() {}, update() {} };
  const lastShown = {};   // event -> time
  const lastIdx = {};     // event -> last line index
  let lastAny = -1e9, lastInput = 0, pending = null, started = false, lastAnyLine = '';
  let prevHand = false, prevLevel = 0, t = 0, capsules = 0, slipIdx = 0;

  function pick(ev) {
    if (!calm) {
      if (ev === 'idle' && slipIdx < SLIP_IDLE.length && capsules >= SLIP_IDLE[slipIdx][0]) return SLIP_IDLE[slipIdx++][1];
      if (ev === 'capsule' && capsules >= 4) {
        const real = Math.max(0, HALL_START - 3 * capsules);
        return `관람객 퇴장을 확인했습니다, 수조홀 관람객 ${real}명, ${real + 1}명 남아 있습니다`;
      }
    }
    const list = LINES[ev];
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && (i === lastIdx[ev] || list[i] === lastAnyLine)) i = (i + 1) % list.length;
    lastIdx[ev] = i;
    return list[i];
  }
  function show(ev) {
    const text = pick(ev);
    lastAnyLine = text;
    lastShown[ev] = lastAny = t;
    el.textContent = text;
    const n = [...text].length;
    const tt = Math.min(2.6, n * 0.07);
    el.style.setProperty('--n', n);
    el.style.setProperty('--tt', tt + 's');
    el.style.setProperty('--hold', (tt + HOLD) + 's');
    el.classList.remove('on');
    void el.offsetWidth;   // restart the animation
    el.classList.add('on');
  }
  function fire(ev) {
    if (!started) return;
    if (t - (lastShown[ev] ?? -1e9) < COOLDOWN[ev]) return;
    if (t - lastAny < MIN_GAP) { pending = { ev, at: t }; return; }
    pending = null;
    show(ev);
  }

  bus?.addEventListener('capsule', () => { capsules++; fire('capsule'); });
  addEventListener('keydown', () => { lastInput = t; });
  addEventListener('pointerdown', () => { lastInput = t; });

  return {
    start() { started = true; setTimeout(() => fire('start'), 1200); },
    update(dt) {
      t += dt;
      const hand = input.ir.some(Boolean);
      if (hand) lastInput = t;
      if (hand && !prevHand) fire('hand');
      prevHand = hand;
      if (Math.abs(input.level - prevLevel) > 1e-4) lastInput = t;
      prevLevel = input.level;
      if (pending && t - lastAny >= MIN_GAP) {
        const p = pending; pending = null;
        if (t - p.at <= PENDING_TTL) fire(p.ev);
      }
      if (started && t - lastInput > IDLE_AFTER) { lastInput = t; fire('idle'); }
    },
  };
}
