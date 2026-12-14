# Handoff: /demo visuals (for Antigravity)

You're taking over the **look** of `/demo`, a three.js CCTV wall. The logic works. What it needs is a
better eye: lighting, materials, composition, effects. Read this whole file before changing anything.

## The project in one paragraph

University design-prototyping final (Korea University, 디자인프로토타이핑), presented **today, 2026-12-15**,
5-minute talk + live demo. Concept: **an aquarium after closing time (폐장 후 아쿠아리움)**, seen through the
night guard's CCTV wall. Two real lamps drive two of the nine feeds over USB serial:
- **CAM 03 어항 (fish tank)**: a 16×16 LED fish lamp with 4 IR sensors. A hand over a sensor makes the 12 orange fish dart to it.
- **CAM 06 뽑기 (gachapon)**: a crank lamp. Turning it raises a light level 0–100%. At 100% a capsule drops out.

Keywords of the concept: 돌봄 (care), 보상 (reward), 교체 (replacement).

## Where things are

- Repo: `github.com/kareroux/dpfinal`, branch `main`. **Pushing to main redeploys GitHub Pages in 1–2 min.**
- Live: https://kareroux.github.io/dpfinal/demo/
- `/info` (`info/`) is the teammate Semin's product page. **Do not touch it.** Also leave `hw/`, `phone/`, `relay/` (Semin's) and `prototype/` alone.
- Your files:
  - `demo/index.html`: layout, HUD and CSS, plus the import map (three@0.169.0 from jsdelivr).
  - `demo/js/main.js`: feed list, layout and focus logic, post pass per tile, main loop.
  - `demo/js/aquarium.js`: CAM 03, the fish tank. **This is the visual benchmark.** Bori likes how it looks.
  - `demo/js/gacha.js`: CAM 06, the 뽑기.
  - `demo/js/fx.js`: CCTV post shader (barrel, chromatic aberration, bloom, scanlines, noise, vignette). Per-feed knobs: `exposure`, `bloom`, `clean`, `vignette`.
  - `demo/js/rooms.js`: the 7 ambient feeds (mono, low effort on purpose) and shared helpers `newScene`, `cctvCam`, `mesh`, `box`.
  - `demo/js/tex.js`: procedural canvas textures (`glow`, `vGradient`, `label`, …).
  - `demo/js/input.js`: Web Serial and keyboard input. **Don't change the line format** (below).
  - `demo/fish.js`: JS port of the lamp firmware. Not used for visuals.

## Rules that will bite you

1. **Cache-busting.** Modules are imported with `?v=N` (e.g. `import { createGacha } from './gacha.js?v=6'` in
   `main.js`). **Every time you edit a module, bump its N where it is imported**, or browsers keep the old file.
   Current: aquarium v33, gacha v6, fx v22, rooms v3, tex v3, input v3.
2. **Don't break the hardware contract.** Serial lines, 115200 baud:
   `sensors 0100` / `F 0100` (4 IR sensors), `G 0–100` (뽑기 level), `T 1|-1|0` (뽑기 direction).
   The scenes read `inp.ir[0..3]` and `inp.level` (0..1).
3. **Keep the timing and the events.** The demo is live in front of professors; it must not stall.
   - `gacha.js` returns `busy` (true while a capsule sequence runs, `jt` 0→7 s). It fires
     `ctx.bus.dispatchEvent(new CustomEvent('capsule', { detail: { color } }))` when the capsule leaves through the pipe.
   - `aquarium.js` listens for `capsule`, drops it into the tank, opens it, adds a fish of that colour (max 24).
     Its `busy` switches the big screen to CAM 03 while that happens.
   - `main.js` keeps `feed.api` so those getters stay live. Don't spread them away.
   - After a capsule, in keyboard/`T` mode the level resets to 0 so the next turn works (`rearmed` in gacha.js).
4. **Performance.** The big tile renders at 60 fps, small ones at 12. The demo laptop is an ordinary
   laptop. No heavy post chains, no huge shadow maps, no extra full-scene passes per feed.
5. **AI slop costs points.** The rubric takes off 1 point per "AI slop" item: generic glow-everything, purple
   gradients, fake-looking renders that don't match the real object, decorative middle dots (·),
   wide-letter-spaced mono labels. Aim for "real CCTV footage of a real aquarium at night", not "AI demo".
6. **Assets.** The textures are Poly Haven (`dl.polyhaven.org`, CC0) and the fish model is the Khronos glTF
   sample (jsdelivr). Plants, shark and mantas are from `static.poly.pizza` (CC0). Keep anything you add CC0
   and loaded by URL (no big binaries in the repo unless needed).

## How to test

1. Open `/demo` in **desktop Chrome or Edge** (Web Serial only works there). For local work, serve the repo
   root (`python -m http.server`) and open `localhost:8000/demo/`.
2. Keyboard stand-ins, no hardware needed:
   - **Hold 1, 2, 3 or 4**: a hand over IR sensor 1–4. CAM 03 goes big and the orange fish dart to that spot.
   - **Hold →** for about 4 s: turns the 뽑기 to 100%. CAM 06 goes big and runs the capsule sequence
     (shake, confetti and lights, capsule rolls into the funnel, spirals down, up the clear riser behind the
     machine, off along the ceiling). Then the big screen switches to CAM 03: the capsule sinks, opens and a fish swims out.
   - **←** turns the 뽑기 down.
   - **D** opens the debug panel: IR buttons, a level slider, and the last serial line.
3. `window.__feeds` in the console holds all nine feeds (`.scene`, `.camera`, `.api`).

## The visual brief (what Bori wants)

- **CAM 03 and CAM 06 are the stars.** These are the two linked to the real hardware. The 7 others stay
  grey and ambient.
- **CAM 06 must match CAM 03's quality and art style.** Same building, same night, same CCTV camera.
  Photo-real materials, cool blue tank light, a dark aquarium hallway. The 뽑기 machine is **a big focal
  object** in that hallway, like a featured exhibit, **not a carnival**.
- The capsule journey has to read clearly on a projector from a few metres away:
  machine → funnel → clear pipe → off camera → falls into the main tank → a fish swims out.

### Known weak spots (where to start)

These are honest notes from the previous agent, which couldn't view the scene at real frame rate:
- **The jackpot confetti and bulb glow blow out to a white blob** with bloom on. The moment should feel like a
  reward, not a flashbang.
- **The funnel reads as a flat white plate** from the camera angle. It should read as clear acrylic with a
  capsule visibly spiralling in it.
- **The clear pipe is hard to see.** It needs a glassy highlight or edge so the riser behind the machine
  reads, and the glowing capsule inside should be obvious.
- **The tank windows in the 뽑기 hallway are flat blue gradients.** They could show depth: caustics, a few
  far fish silhouettes, or the hint of the main tank.
- **In CAM 03 the capsule just appears at the top of the water.** Ideally the pipe or an outlet is visible
  above the tank, so it clearly arrives from the 뽑기.
- **The 뽑기 machine itself** (red body, gold rings, glass globe of capsules) is built from primitives. It could
  look much more like a real, premium gachapon machine.
- **Lighting progression:** as the level rises 0→100%, the bulbs light in order (machine ring → sign border →
  string lights). Keep that order, since it mirrors the real lamp, but make it look good.

## Working agreement

- Bori is exhausted and presenting today: **small, safe, visible improvements, pushed often.** Test each change
  with the keyboard stand-ins before pushing. Never leave `main` broken.
- Commit messages: plain English, say what changed visually.
- Semin is also editing `/demo` (the "마지막 관람객" story layer). Before big edits, `git pull`. If you touch
  a file Semin may be editing (`main.js`, `index.html`), keep the change small and say so in the commit.
