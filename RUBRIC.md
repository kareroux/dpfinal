# 디프 기말 rubric: Track C (통합 중심), v2

Transcribed 2026-12-13 from **기말고사_평가기준표_v2.pdf** (디자인 프로토타이핑 기말고사 평가기준표, 고려대학교
디자인조형학부 26-02). Everything here is `(confirmed)` from that PDF; the PDF prints new items in blue. **v2 replaces
v1** (transcribed 2026-12-10 from photos). Use it while building, and tick it line by line in the final check.

**Copies:** `RUBRIC.md` in the GitHub repo kareroux/dpfinal, and `RUBRIC_dpfinal_v2.md` in the shared Drive folder.
If you change one, change the others.

- **Team:** Bori + 세민 (Track C, max 2 people, both get the same score).
- **Due:** Tue 2026-12-15.
- **Repo:** kareroux/dpfinal. **Site:** https://kareroux.github.io/dpfinal/ (`/info`, `/demo`).

Each □ is worth 1 point unless a row says otherwise. The `→` after an item says where it lives on our site.

---

## What changed from v1 (read this first)

| # | Change | What it means for us |
|---|---|---|
| 1 | **DOT 가산점, new, up to +10.** Score = feedback items we acted on ÷ feedback items received at the 최종발표 × 10, rounded down (4 of 5 = 8). | Every piece of feedback from the 최종발표 (12/15) must be acted on by the DOT exhibition (12/17~18), and we need a list showing what we received and what we changed for each. |
| 2 | **Max score is now 52** (40 + 2 IF award + 10 DOT). | |
| 3 | **Design-system doc is mandatory** on the web page. Missing = **−5** off the total. | `/info#system` is now required, not just a checkbox. |
| 4 | **The presentation page is also the DOT panel, printed at A1, with the mobile QR.** DOT display = own laptop + **A1 panel** + the real hardware + the control program's QR. | v1's record said "laptop over HDMI to a monitor, not a printed panel". v2 says an A1 panel. We need a print-ready A1 version of the page. |
| 5 | **하드웨어 제작 splits into two routes.** [실물] or [컨셉 목업]; ≥5 concept images is common to both. | See Section 1. The 목업 route lowers similarity to 50% but asks for CMF variations as concept images. |
| 6 | **발표와 시연 changed.** □ DOT display (1) + demo completed, restarts allowed (**2**) / not completed (0). **"계획 대비 변경점 explained" is gone.** | Still worth explaining changes, but it's no longer a point. |
| 7 | **Section 2 하드웨어 디자인 got a new route:** a storyline that ties hardware and software together, with the HW and SW built to it = **3 points outright**. The old route (count of Mood/Shape/Detail/CMF on the page: ≥2 = 3, 1 = 2) still works. | The aquarium-after-closing concept is exactly such a storyline. |
| 8 | **AI slop is now spelled out with examples**, and a new hardware rule: **a render that differs from the real object counts as slop** (unless the real object is a concept mockup). | See the slop list below. Several things in our current pages hit it (middle dots, rounded card sections, mono labels). |

Unchanged: base 10 points, IF award +2, slop −1 each, 보드 인터랙션과 통신, 툴 활용과 배포, 컨셉 일관성, 디자인 시스템,
HW-SW 연계성, 제품 소개 웹사이트, the deliverables, and the 3-keyword concept rule.

---

## Scoring

- **Track C range:** 10–40, including 10 base points (5 per section).
- **Bonus:** +2 for submitting the **IF student award entry screen** with the project.
- **DOT 가산점:** up to +10, from feedback reflected (see the table above).
- **Maximum:** 40 + 2 + 10 = **52**, minus deductions.
- **Deductions:**
  - AI slop: −1 per item.
  - No design-system doc on the web page: −5.
- **Grading method:** checklists (□ = 1 point), counts, or count bands.
- **Demos:** run live, 3 tries, graded on how many succeed.
- **Concept:** stated on the presentation page (main intro text) as **3 explicit keywords**. Section 2 is judged against those keywords.
- **What counts as the plan:** everything in the concept explanation (renders, inspiration photos, moodboard, and the implementation described as "this is how it works").

## Deliverables

1. **발표자료 = 제품/서비스 소개 웹사이트.** It doubles as the DOT exhibition panel (**A1**, with the mobile QR).
   - Responsive.
   - Includes a **mobile QR**.
   - **Includes the design-system doc** (as part of the page; −5 if missing).
   - **Intent concept** in the form "~~하는 ~~".
   - **Features or keywords 1/2/3**, plus which element each keyword became.
   - Details and design elements per keyword.
   - The software that connects to the hardware: main UI, design theme, design-system elements, features 1/2/3 derived from the keywords.
2. **HW demo:** the finished hardware, demonstrated live.
3. **SW demo:** the product website **+ the hardware control software** (2 tabs).

**DOT display:** own laptop + A1 panel + real hardware, with the control program's QR beside them. Each team demos at its own spot, about 5 minutes.

## Section 1: 계획 대비 구현 (20) — base 5 + 15

| 항목 | 점 | 체크 | 근거 |
|---|---|---|---|
| 기본점수 | 5 | given for Track C | |
| **하드웨어 제작** | 4 | □ **≥5 concept images** on the page → `/info#concept-images`<br>**Either [실물]:**<br>□ housing hides the main parts (unless they're design elements) → lamp<br>□ ≥1 fastening/joint method used → lamp + `/info#hardware`<br>□ ideation vs real ≥80% similar → `/info#ideation`<br>**Or [컨셉 목업]:**<br>□ ≥50% form similarity to the concept images<br>□ CMF variations shown as concept images<br>□ housing hides the main parts | HW demo, page |
| **보드 인터랙션과 통신** | 5 | □ sensor input → lighting reacts (≥1 of 3 tries)<br>□ sensor value shown in UI<br>**UI → hardware control, 3 tries: ≥1 success = 3 / 0 = 0** | HW + SW demo |
| **툴 활용과 배포** | 3 | □ **≥2 class tools** used<br>□ runs from deploy URL or QR<br>□ GitHub repo link shown → `/info#build` | SW demo, page |
| **발표와 시연** | 3 | □ DOT display set up (laptop + A1 panel + real hardware)<br>**Demo completed (restart allowed): 2 / not completed: 0** | page, HW demo |

## Section 2: 디자인 일관성 (20) — base 5 + 15

| 항목 | 점 | 체크 | 근거 |
|---|---|---|---|
| 기본점수 | 5 | given for Track C | |
| **컨셉 일관성** | 3 | Of the 3 keywords on the page, how many show in the result: **≥2 = 3 / 1 = 2 / 0 = 0** | everything |
| **하드웨어 디자인** | 3 | **One of two:**<br>□ a storyline integrating hardware and software, with the SW and HW built to it: **3**<br>□ elements laid out on the page (□ Mood □ Shape □ Detail □ CMF): **≥2 = 3 / 1 = 2** → `/info#design` | HW demo, page |
| **디자인 시스템** | 3 | □ **token doc** shown (colour, type, spacing) → `/info#system`<br>□ ≤3 uses of colours/fonts outside the tokens<br>□ website and control software use **the same system** | site, SW demo |
| **HW-SW 연계성** | 4 | Boxes met (**3+ = 4 / 2 = 3 / 1 = 2**):<br>□ lamp colour = UI main colour family<br>□ lighting state change shown in UI<br>□ lamp movement ↔ UI motion<br>□ hardware form motif used in UI graphics<br>□ product name and feature names identical on HW and screen<br>□ link-design intent explained in the presentation → `/info#link` | HW + SW demo |
| **제품 소개 웹사이트** | 2 | □ deploy URL opens | site |

## DOT 가산점 (10, all tracks)

| 항목 | 점 | 기준 | 근거 |
|---|---|---|---|
| 피드백 반영 | 10 | feedback acted on ÷ feedback received at the 최종발표 × 10, rounded down | DOT exhibition |

## AI slop: what the PDF counts (−1 each, same type on the same screen counts once)

**Rule:** an AI-generated default left in, unrelated to the concept. **Hardware:** a render that differs from the real object also counts, unless the real object is a concept mockup.

**Hardware / image examples:**
- Physics errors and broken text: joints, supports or lighting that couldn't stand up, garbled lettering left in the image.
- People who don't interact with the product, or look awkward.
- Explanatory images that match neither the real object nor the concept (AI infographic boards).
- Backgrounds, props and staging not tied to the product concept.

**Software / page examples:**
- **Rounded bordered card sections:** everything split into rounded, bordered boxes.
- **Meaningless subheadings:** labels that add nothing ("보이지 않는 보상", "세 채널", "기준", "FIG. 02", "2026").
- **Keywords and problems with no hierarchy:** all the same size and format, random order, nothing reads as the main point.
- **Awkward line breaks:** a word split across lines ("읽 / 어", "PT / 앱.") or a single character left alone.
- **Middle dots in the middle of phrases:** "다채널 · 실시간", "주근육·부근육·비활성 근육".
- **Letter-spacing changed for no reason:** widely tracked uppercase mono labels.
- **AI phrasing:** inflated sentence patterns like "~가 아니라 ~이다", "~도 ~도 빼고 ~만 남긴".
- **Awkward tone:** pick one tone and keep it consistent (written style, or ~했음/~함, etc.).
- **Prompt-sounding sentences:** paragraphs that read like the prompt was pasted in.
- **UI or images with no defined concept:** decorative line graphics and elements not tied to the concept.

## 수업 내용 확인 자료 (what the grader looks for as proof)

Kept from v1 (from the class slide, not in the v2 PDF):

| Class content | Proof to show → where |
|---|---|
| 구조, 체결 방법, 조인트, 공구 활용 | photos of fastening/joint details + the method named → `/info#hardware` |
| AI 아이데이션 | AI ideation images (renders) next to the real object → `/info#ideation` |
| Arduino, ESP32 연결과 인터랙션 | circuit photo or diagram → `/info#hardware` |
| GitHub, GitHub Pages, Supabase, Python, Unity, etc. | tools named, repo link, deploy URL or QR → `/info#build` |
| Figma, Figma Make 디자인 시스템 | design system doc (tokens, components) + screens using it → `/info#system` |
| 통합: 컨셉 재정의 | concept board showing hardware and software together → `/info#concept` |

## Bori's own summary slide (Track C)

- 중간고사 내용
- 발전계획
- 컨셉
- **Hardware = Track A:** add housing (breadboard and Arduino all hidden). The profile can stay visible. Finished interactive lamp.
- **Software = Track B:** web or script program using **≥2 things taught after the midterm**.
- One unified design system; no AI slop.
- **Responsive UI that reacts to sensors:** real-time serial communication (web: runs on a phone via QR), plus a concept page.
- **"제품도 있고 서비스도 있고, 2인이 나눠 할 분량이 돼야 됨"** (there has to be a product and a service, enough work for two people to split).

## Final check (run before 12/15)

- [ ] Every □ above ticked, with the evidence open.
- [ ] Design-system doc is on the web page (−5 if not).
- [ ] Feedback list: every item received at the 12/15 최종발표, and what we changed for each before DOT (the PDF says 최종 발표 피드백, judged at DOT) (DOT 가산점).
- [ ] A1 print version of the presentation page, with the mobile QR.
- [ ] Every render on the page matches the real lamp (otherwise it counts as slop).
- [ ] Count off-system colours and fonts on both pages (≤3).
- [ ] Slop hunt on every screen against the list above: rounded card sections, empty labels, middle dots, tracked mono labels, split words, "~가 아니라 ~이다" sentences, mixed tone, decorative line graphics.
- [ ] Every `[TBD]` placeholder in `/info` filled or removed.
- [ ] 3 control tries from the phone through the QR, on the real lamps.
- [ ] Deploy URL and QR tested on a phone that isn't on the laptop's network.
- [ ] Student award screenshot added (+2).
