# Handoff: cloud session → Bori's MacBook (2026-12-15)

Read this first, then the top of Drive `기말_공유/STATUS.md` (세민's) before big changes.

## Who / how
- Team: 보리 (Bori) + 세민 (`gitsemin`). Track C final. Live demo + DOT display today.
- Reply in the language Bori writes in (English ↔ 한국어, per message). Short, simple answers. No personal advice.
- Commit and push after every change. Bump `?v=` on every edited JS/CSS import (cache busting).
- /info is 세민's: only edit when Bori asks. 세민 snapshots each /info version into `info/v/` (version switcher); our recent edits (16l–16t) have no snapshot.
- Don't touch `hw/`, `phone/`, `relay/` (세민's) unless asked. If wiring or files disagree, name both sides and ask.
- Rules for /demo visuals: `HANDOFF_antigravity.md`. Rubric: `RUBRIC.md` (v2).

## Done overnight
- /info (Bori's requests): renamed to 랜선아쿠아리움, pixel logo (monitor + fish), bigger title, promo line under it,
  "랜선아쿠아리움 소개" banner with 3 promo lines over `img/ai_bedroom.jpg`, ticker = 4 plain notices,
  "실시간 수족관 관찰" screen auto-cycles cameras every 3 s with a QR on it, hours box (평일/주말, 현장 관람 시간이 아닙니다,
  랜선 관람 안내, fake 예약하기) moved into the old camera-strip spot, 로비 뽑기 → 물고기 가-챠,
  archive bar moved to the bottom and made unclickable, "웹 보관소" removed.
- 세민: iPhone in the 뽑기 drum drives /demo's gacha (1080° per capsule), garapon R9 firmware, /info copy cleanup, aquarium.js syntax fix.
- Antigravity: /demo starts with 1 fish, one CCTV visitor leaves per capsule, lag fix.

## Story (for the pitch)
Fish handed out as prizes and quietly replaced; after closing only the CCTV sees it. Keywords 돌봄 (hand → fish gather),
보상 (crank → capsule), 교체 (capsule → new fish replaces one). New angle from Bori: 랜선아쿠아리움, "집에서도 수족관 구경".

## Still missing (rubric)
1. Screen → lamp control (3 pts): idea = "먹이 주기" button on /demo that sends `FEED` over Web Serial; lamp brightens ~3 s.
   Needs the 어항 lamp's .ino (fish_lamp sketch, not in the repo) to accept `FEED`.
2. /demo ignores 세민's turn_counter lines `TURN n` / `CAPSULE k` (only the phone path drives it).
3. /info `[TBD]` slots: size, structure, fastening, circuit, board, LED, sensor, real photos, Mood/Shape/Detail/CMF, tools, Figma link.
4. Real lamp photos instead of renders (render ≠ real object counts as slop).
5. 12/8 feedback list with what changed for each (DOT bonus up to +10).
6. iF student award entry screenshot (+2), A1 panel with the QR.
