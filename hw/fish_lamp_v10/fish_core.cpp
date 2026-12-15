// See fish_core.h. Rules that keep the simulator identical to the lamp:
//  - only fixed-width integers (an AVR `int` is 16-bit, a desktop `int` is 32-bit);
//  - every product that can exceed 16 bits is done in int32_t;
//  - no floating point, no library maths, our own random generator.
#include "fish_core.h"

#define XMAX_Q16 ((int32_t)(COLS - 1) << 16)
#define YMAX_Q16 ((int32_t)(ROWS - 1) << 16)

struct Fish {
    int32_t x, y;        // Q16 LED
    int16_t vx, vy;      // Q8 LED/s
    uint8_t energy;      // 0 calm .. 255 gathered at a hand
    uint16_t phase;      // where this fish is in its slow together/apart cycle
    uint16_t scatter;    // ms left of darting away after a hand left
    uint16_t dive;       // ms left of plunging in from the top after a capsule (v10)
};

struct Target {
    uint16_t lostMs;
    uint8_t seen;        // consecutive "seen" readings
    uint8_t active;
};

static const int32_t sensorCol[NUM_SENSORS] = SENSOR_COL_Q8;
static struct FishParams P;
static struct Fish fish[MAX_FISH];
static struct Target tgt[NUM_SENSORS];
static uint8_t falloff[64];
static uint8_t falloffFor = 0;
static uint16_t rng = 1;
static uint16_t lastMa = 0;
static uint32_t clockMs = 0;
static int32_t scatterX = 0, scatterY = 0;  // Q16 LED: where the last hand was
static uint8_t scatterPending = 0;

// v10: the web tank on the lamp
static uint8_t ptOn = 0;                    // cursor over the web tank
static int32_t ptX = 0, ptY = 0;            // Q16 LED
static uint8_t foodOn = 0;                  // a pellet in the water
static int32_t foodX = 0, foodY = 0;        // Q16 LED
static uint16_t foodMs = 0, eatMs = 0;
static uint16_t splashMs = 0;               // ms left of the plop ring at the surface
static int32_t splashX = 0;                 // Q16 LED
static uint8_t dropNext = 0;
#define BASE_FISH 12
#define SPLASH_MS 900
#define FOOD_ROW_Q16 ((int32_t)2 << 16)     // pellets settle two rows above the bottom

static uint16_t rnd(void) {                 // xorshift16
    rng ^= (uint16_t)(rng << 7);
    rng ^= (uint16_t)(rng >> 9);
    rng ^= (uint16_t)(rng << 8);
    return rng;
}

static int32_t rnd_signed(int32_t amp) {    // uniform in [-amp, amp], no bias toward either side
    if (amp <= 0) return 0;
    // (was rnd() % n, which favours small values and pushed every fish left and down)
    return (int32_t)(((uint32_t)rnd() * (uint32_t)(2 * amp + 1)) >> 16) - amp;
}

static uint32_t isqrt32(uint32_t v) {
    uint32_t r = 0, bit = (uint32_t)1 << 30;
    while (bit > v) bit >>= 2;
    while (bit) {
        if (v >= r + bit) { v -= r + bit; r = (r >> 1) + bit; }
        else r >>= 1;
        bit >>= 2;
    }
    return r;
}

void fish_default_params(struct FishParams* p) {
    // Bori's tuning from the v3 simulator (2026-10-13), converted from the 16.7 mm LED pitch
    // to this matrix's 10 mm pitch so the fish move at the same real-world speed.
    p->numFish = 12;           // 3 more clusters (was 9; MAX_FISH is 12)
    p->cruiseSpeed = 638;      // 382 x 1.67
    p->rushSpeed = 1294;       // 775 x 1.67
    p->wanderAccel = 5010;     // 3000 x 1.67
    p->attractGain = 700;      // a ratio (1/s^2): unchanged
    p->attractRadius = 4304;   // 2577 x 1.67 (covers the whole matrix)
    p->separation = 384;       // 1.5 LED: dots may touch and merge (was 685)
    p->sepGain = 2400;
    p->drag = 180;
    p->nibble = 2951;          // 1767 x 1.67
    p->glowRadius = 22;        // 1.375 LED edge: a dot of 4-6 LEDs behind the diffusing panel
    p->fishBright = 206;
    p->excitedBright = 255;
    p->fishR = 255; p->fishG = 170; p->fishB = 90;
    p->ambient = 39;
    p->ambR = 40; p->ambG = 90; p->ambB = 255;
    p->targetRowQ4 = 48;       // row 3: low in the window, next to the hand in the bowl
    p->onFrames = 3;
    p->holdMs = 256;
    p->maxMilliamps = 1500;
    p->cohesion = 500;         // gentle: groups form over several seconds
    p->cohesionRadius = 1024;  // 4 LED: small local groups all over the screen, not one big school
    p->cycleShift = 6;         // ~33 s per together/apart cycle
    p->scatterMs = 1100;
    p->scatterGain = 7000;
    p->scatterRadius = 1280;   // 5 LED
    p->waterDrift = 1;         // whole screen, very faint drift (2 = colour blobs, 0 = fixed blue)
    p->waterShift = 8;         // ~4.5 min per full loop, ~1 min per step
}

// water colours: [0] is the base water, [1..3] are the colours that rise up as blobs (the current cap still applies)
static const uint8_t WATER[4][3] = {
    {40, 90, 255},     // the original blue
    {32, 105, 248},    // a hint of teal
    {40, 90, 255},     // back to the original blue
    {32, 78, 232},     // a touch deeper blue
};

static void build_falloff(void) {
    // compact dot: brightness = 255 * (1 - d^2/R^2)^2 inside R, 0 outside; index k covers d^2 = k/8 LED^2
    int32_t r = (int32_t)P.glowRadius << 4;                 // Q8 LED
    int32_t r2 = r * r;                                     // Q16
    for (uint8_t k = 0; k < 64; k++) {
        int32_t d2 = (int32_t)k << 13;
        int32_t v = 0;
        if (d2 < r2) {
            int32_t t = (int32_t)((((uint32_t)(r2 - d2)) << 8) / (uint32_t)r2);   // Q8, 0..256
            v = (255 * t * t) >> 16;
        }
        falloff[k] = (uint8_t)v;
    }
    falloffFor = P.glowRadius;
}

void fish_set_params(const struct FishParams* p) {
    P = *p;
    if (P.numFish > MAX_FISH) P.numFish = MAX_FISH;
    build_falloff();
}

void fish_get_params(struct FishParams* p) { *p = P; }

void fish_init(uint16_t seed) {
    rng = seed ? seed : 1;
    if (P.numFish == 0) fish_default_params(&P);
    build_falloff();
    for (uint8_t i = 0; i < MAX_FISH; i++) {
        fish[i].x = (int32_t)(rnd() % ((COLS - 1) * 64)) << 10;
        fish[i].y = (int32_t)(rnd() % ((ROWS - 1) * 64)) << 10;
        fish[i].vx = (int16_t)rnd_signed(P.cruiseSpeed);
        fish[i].vy = (int16_t)rnd_signed(P.cruiseSpeed / 2);
        fish[i].energy = 0;
        fish[i].phase = rnd();
        fish[i].scatter = 0;
        fish[i].dive = 0;
    }
    scatterPending = 0;
    for (uint8_t s = 0; s < NUM_SENSORS; s++) { tgt[s].active = 0; tgt[s].seen = 0; tgt[s].lostMs = 0; }
    clockMs = 0;
}

void fish_sense(const uint8_t* seen, uint16_t dt) {
    for (uint8_t s = 0; s < NUM_SENSORS; s++) {
        struct Target* t = &tgt[s];
        if (seen[s]) {
            t->lostMs = 0;
            if (t->seen < 255) t->seen++;
            if (t->seen >= P.onFrames) t->active = 1;
        } else {
            t->seen = 0;
            if (t->active) {
                t->lostMs = (uint16_t)(t->lostMs + dt);
                if (t->lostMs >= P.holdMs) {
                    t->active = 0;
                    scatterX = sensorCol[s] << 8;                       // Q16
                    scatterY = ((int32_t)P.targetRowQ4) << 12;
                    scatterPending = 1;
                }
            }
        }
    }
}

void fish_point(int16_t colQ8, int16_t rowQ8) {
    if (colQ8 < 0) { ptOn = 0; return; }
    ptX = (int32_t)colQ8 << 8; ptY = (int32_t)rowQ8 << 8; ptOn = 1;
}

void fish_food(int16_t colQ8, int16_t rowQ8) {
    foodX = (int32_t)colQ8 << 8; foodY = (int32_t)rowQ8 << 8;
    if (foodY < FOOD_ROW_Q16) foodY = FOOD_ROW_Q16;
    foodOn = 1; foodMs = 0; eatMs = 0;
}

void fish_drop(void) {
    uint8_t i;
    if (P.numFish < MAX_FISH) i = P.numFish++;
    else { i = (uint8_t)(BASE_FISH + dropNext); dropNext = (uint8_t)((dropNext + 1) % (MAX_FISH - BASE_FISH)); }
    struct Fish* f = &fish[i];
    f->x = ((int32_t)(5 + rnd() % 6)) << 16;    // somewhere over the middle
    f->y = YMAX_Q16;
    f->vx = 0;
    f->vy = (int16_t)(-2 * P.rushSpeed);
    f->energy = 255;
    f->scatter = 0;
    f->dive = 700;
    splashX = f->x;
    splashMs = SPLASH_MS;
}

void fish_update(uint16_t dt) {
    if (dt > 60) dt = 60;
    clockMs += dt;
    if (splashMs) splashMs = splashMs > dt ? (uint16_t)(splashMs - dt) : 0;
    if (foodOn) {                                                        // the pellet sinks, then waits to be eaten
        if (foodY > FOOD_ROW_Q16) { foodY -= ((int32_t)dt * 3 * 65536) / 1000; if (foodY < FOOD_ROW_Q16) foodY = FOOD_ROW_Q16; }
        foodMs = (uint16_t)(foodMs + dt);
        if (foodMs > 12000) foodOn = 0;
    }
    if (falloffFor != P.glowRadius) build_falloff();
    int32_t ar2 = (int32_t)P.attractRadius * P.attractRadius;          // Q16
    int32_t sep = P.separation, sep2 = sep * sep;
    int32_t ty = ((int32_t)P.targetRowQ4) << 12;                         // Q16
    if (scatterPending) {                                                // the fish near the spot the hand left dart away
        int32_t sr2 = (int32_t)P.scatterRadius * P.scatterRadius;
        for (uint8_t i = 0; i < P.numFish; i++) {
            int32_t dx = (fish[i].x - scatterX) >> 8, dy = (fish[i].y - scatterY) >> 8;
            if (dx * dx + dy * dy < sr2) { fish[i].scatter = P.scatterMs; fish[i].energy = 255; }
        }
        scatterPending = 0;
    }
    for (uint8_t i = 0; i < P.numFish; i++) {
        struct Fish* a = &fish[i];
        int32_t ax = rnd_signed(P.wanderAccel);
        int32_t ay = rnd_signed(P.wanderAccel / 2);

        int32_t best = 0x7fffffff, bdx = 0, bdy = 0;                     // nearest active hand
        for (uint8_t s = 0; s < NUM_SENSORS; s++) {
            if (!tgt[s].active) continue;
            int32_t dx = ((sensorCol[s] << 8) - a->x) >> 8;               // Q8
            int32_t dy = (ty - a->y) >> 8;
            int32_t d2 = dx * dx + dy * dy;
            if (d2 < best) { best = d2; bdx = dx; bdy = dy; }
        }
        if (foodOn) {                                                    // food beats the cursor and the hands
            int32_t dx = (foodX - a->x) >> 8, dy = (foodY - a->y) >> 8;
            int32_t d2 = dx * dx + dy * dy;
            best = d2 / 4; bdx = dx; bdy = dy;
            if (d2 < (int32_t)256 * 256) eatMs = (uint16_t)(eatMs + dt);
        } else if (ptOn) {
            int32_t dx = (ptX - a->x) >> 8, dy = (ptY - a->y) >> 8;
            int32_t d2 = dx * dx + dy * dy;
            if (d2 < best) { best = d2; bdx = dx; bdy = dy; }
        }
        if (best < ar2) {
            ax += (bdx * P.attractGain) >> 8;
            ay += (bdy * P.attractGain) >> 8;
            if (best < (int32_t)256 * 256 * 2) {                         // within ~1.4 LED: nibble
                ax += rnd_signed(P.nibble);
                ay += rnd_signed(P.nibble);
            }
            int32_t e = (int32_t)a->energy + (int32_t)dt;
            a->energy = (uint8_t)(e > 255 ? 255 : e);
        } else {
            int32_t e = (int32_t)a->energy - (int32_t)dt / 4;
            a->energy = (uint8_t)(e < 0 ? 0 : e);
        }

        {                                                                 // slow together / apart drift
            uint16_t ph = (uint16_t)(((clockMs >> P.cycleShift) + a->phase) & 511);
            int32_t tri = ph < 256 ? ph : 511 - ph;                       // 0..255
            int32_t coh = ((int32_t)P.cohesion * (tri - 128)) / 128;     // -1 .. +1 x cohesion: as much apart as together
            int32_t cr2 = (int32_t)P.cohesionRadius * P.cohesionRadius;   // Q16
            int32_t sx = 0, sy = 0, n = 0;
            for (uint8_t j = 0; j < P.numFish; j++) {
                if (j == i) continue;
                int32_t dx = (fish[j].x - a->x) >> 8;
                int32_t dy = (fish[j].y - a->y) >> 8;
                if (dx * dx + dy * dy >= cr2) continue;
                sx += dx; sy += dy; n++;
            }
            if (n > 0 && best >= ar2 && a->scatter == 0) {               // only while no hand is calling
                ax += ((sx / n) * coh) >> 8;
                ay += ((sy / n) * coh) >> 8;
            }
        }

        if (a->scatter > 0 && best >= ar2) {                              // darting away from where the hand was
            int32_t dx = (a->x - scatterX) >> 8, dy = (a->y - scatterY) >> 8;   // Q8, away from the spot
            int32_t d = (int32_t)isqrt32((uint32_t)(dx * dx + dy * dy));
            if (d < 64) { dx = rnd_signed(256); dy = rnd_signed(256); d = (int32_t)isqrt32((uint32_t)(dx * dx + dy * dy)) + 1; }
            ax += (dx * P.scatterGain) / d;
            ay += (dy * P.scatterGain) / d;
            a->scatter = a->scatter > dt ? (uint16_t)(a->scatter - dt) : 0;
            a->energy = 255;                                              // full speed while darting; it fades after
        } else if (best < ar2) {
            a->scatter = 0;
        }

        for (uint8_t j = 0; j < P.numFish; j++) {                        // keep apart
            if (j == i) continue;
            int32_t dx = (fish[j].x - a->x) >> 8;
            int32_t dy = (fish[j].y - a->y) >> 8;
            int32_t d2 = dx * dx + dy * dy;
            if (d2 >= sep2 || d2 == 0) continue;
            int32_t d = (int32_t)isqrt32((uint32_t)d2);
            int32_t push = (P.sepGain * (sep - d)) / sep;
            ax -= (dx * push) / d;
            ay -= (dy * push) / d;
        }

        // soft walls on all four sides (the matrix doesn't wrap)
        if (a->x < (int32_t)1 << 15) ax += 900;
        if (a->x > XMAX_Q16 - ((int32_t)1 << 15)) ax -= 900;
        if (a->y < (int32_t)1 << 15) ay += 900;
        if (a->y > YMAX_Q16 - ((int32_t)1 << 15)) ay -= 900;

        if (a->dive) {                                                   // plunging in from the surface
            ax = rnd_signed(P.wanderAccel / 4);
            ay = -9000;
            a->dive = a->dive > dt ? (uint16_t)(a->dive - dt) : 0;
            a->energy = 255;
        }

        int32_t vx = a->vx + (ax * dt) / 1000;
        int32_t vy = a->vy + (ay * dt) / 1000;
        vx -= (vx * P.drag * dt) / 256000;
        vy -= (vy * P.drag * dt) / 256000;
        int32_t vmax = P.cruiseSpeed + (((int32_t)P.rushSpeed - P.cruiseSpeed) * a->energy) / 255;
        int32_t sp = (int32_t)isqrt32((uint32_t)(vx * vx + vy * vy));
        if (a->dive) vmax = (int32_t)P.rushSpeed * 2;
        if (sp > vmax && sp > 0) { vx = vx * vmax / sp; vy = vy * vmax / sp; }
        a->vx = (int16_t)vx;
        a->vy = (int16_t)vy;

        a->x += (vx * dt * 256) / 1000;
        a->y += (vy * dt * 256) / 1000;
        if (a->x < 0) { a->x = 0; a->vx = (int16_t)(-a->vx); }
        if (a->x > XMAX_Q16) { a->x = XMAX_Q16; a->vx = (int16_t)(-a->vx); }
        if (a->y < 0) { a->y = 0; a->vy = (int16_t)(-a->vy); }
        if (a->y > YMAX_Q16) { a->y = YMAX_Q16; a->vy = (int16_t)(-a->vy); }
    }
    if (foodOn && eatMs > 500) foodOn = 0;                               // a fish sat on it long enough: eaten
}

uint16_t fish_led_index(uint8_t col, uint8_t row) {
    // The fish gathered at the matrix's LEFT edge, so the old picture's rows run left -> right on the
    // matrix. Feed the picture in turned: its columns go to the old rows (left/right stays left/right)
    // and its rows go along the old columns (bottom/top). ROTATE 1 and 3 are the two ways up.
#if MATRIX_ROTATE == 1
    { uint8_t t = col; col = (uint8_t)(COLS - 1 - row); row = t; }
#elif MATRIX_ROTATE == 3
    { uint8_t t = col; col = row; row = t; }
#endif
    uint8_t c = MATRIX_FLIP_X ? (uint8_t)(COLS - 1 - col) : col;
    uint8_t r = MATRIX_FLIP_Y ? (uint8_t)(ROWS - 1 - row) : row;
#if MATRIX_COLUMN_MAJOR
    uint8_t along = (MATRIX_SERPENTINE && (c & 1)) ? (uint8_t)(ROWS - 1 - r) : r;
    return (uint16_t)((uint16_t)c * ROWS + along);
#else
    uint8_t along = (MATRIX_SERPENTINE && (r & 1)) ? (uint8_t)(COLS - 1 - c) : c;
    return (uint16_t)((uint16_t)r * COLS + along);
#endif
}

static void add_px(uint8_t* rgb, uint8_t col, uint8_t row, uint8_t r, uint8_t g, uint8_t b) {
    uint8_t* p = rgb + 3 * fish_led_index(col, row);
    uint16_t v;
    v = (uint16_t)p[0] + r; p[0] = v > 255 ? 255 : (uint8_t)v;
    v = (uint16_t)p[1] + g; p[1] = v > 255 ? 255 : (uint8_t)v;
    v = (uint16_t)p[2] + b; p[2] = v > 255 ? 255 : (uint8_t)v;
}

static int16_t sin_q7(uint8_t a) {          // sine over one period a = 0..255, result -128..128 (parabola fit)
    int16_t x = (int16_t)(int8_t)a;                     // -128..127 = -pi..pi
    int16_t ax = x < 0 ? (int16_t)-x : x;
    return (int16_t)((4 * (int32_t)x * (128 - ax)) / 128);
}

#define NUM_BLOBS 3
#define BLOB_R_Q4 104                        // blob radius 6.5 LED (Q4)
#define BLOB_INV 97                          // 256 x 4096 / 104^2, so (R2 - d2) x 97 >> 12 = (R2 - d2) / R2 x 256

struct Blob { int16_t x, y; uint8_t r, g, b, s; };

static void water_blobs(struct Blob* bl) {
    for (uint8_t b = 0; b < NUM_BLOBS; b++) {
        uint8_t sh = P.waterShift > 0 ? (uint8_t)(P.waterShift - 1) : 0;
        uint32_t t = (clockMs >> sh) + (uint32_t)b * 171;           // the 3 blobs are a third of a cycle apart
        uint16_t life = (uint16_t)(t & 511);
        uint32_t gen = t >> 9;                                       // which emergence this is
        uint16_t tri = life < 256 ? life : (uint16_t)(511 - life);   // 0 -> 255 -> 0
        bl[b].s = (uint8_t)(((uint32_t)tri * (511 - tri)) >> 8);     // eases in and out, stays near full longer
        uint8_t col = (uint8_t)(1 + (gen + b) % 3);
        bl[b].r = WATER[col][0]; bl[b].g = WATER[col][1]; bl[b].b = WATER[col][2];
        uint16_t hsh = (uint16_t)(gen * 40503u + b * 9973u);         // a new spot each time it emerges
        int16_t cx = (int16_t)(32 + (hsh % 180));                     // Q4: 2 .. 13.2 LED
        int16_t cy = (int16_t)(32 + ((hsh >> 7) % 180));
        uint8_t ph = (uint8_t)(life >> 1);                           // drifts ~1.5 LED while visible
        bl[b].x = (int16_t)(cx + (int16_t)(((int32_t)24 * sin_q7(ph)) / 128));
        bl[b].y = (int16_t)(cy + (int16_t)(((int32_t)24 * sin_q7((uint8_t)(ph + 64))) / 128));
    }
}

void fish_render(uint8_t* rgb) {
    uint16_t ph = (uint16_t)((clockMs / 16) & 511);                  // background water, breathing
    uint16_t tri = ph < 256 ? ph : (uint16_t)(511 - ph);
    uint16_t lvl = (uint16_t)(((uint32_t)P.ambient * (192 + tri / 4)) / 256);
    uint8_t cr = P.ambR, cg = P.ambG, cb = P.ambB;
    if (P.waterDrift) {                                                  // glide between neighbouring water colours
        uint16_t w = (uint16_t)((clockMs >> P.waterShift) & 1023);
        uint8_t seg = (uint8_t)(w >> 8), f = (uint8_t)(w & 255), nxt = (uint8_t)((seg + 1) & 3);
        cr = (uint8_t)((WATER[seg][0] * (256 - f) + WATER[nxt][0] * f) >> 8);
        cg = (uint8_t)((WATER[seg][1] * (256 - f) + WATER[nxt][1] * f) >> 8);
        cb = (uint8_t)((WATER[seg][2] * (256 - f) + WATER[nxt][2] * f) >> 8);
    }
    uint8_t ar = (uint8_t)(((uint32_t)cr * lvl) / 255);
    uint8_t ag = (uint8_t)(((uint32_t)cg * lvl) / 255);
    uint8_t ab = (uint8_t)(((uint32_t)cb * lvl) / 255);
    if (P.waterDrift == 2) {
        struct Blob bl[NUM_BLOBS];
        water_blobs(bl);
        const int32_t R2 = (int32_t)BLOB_R_Q4 * BLOB_R_Q4;
        for (uint8_t row = 0; row < ROWS; row++) {
            for (uint8_t col = 0; col < COLS; col++) {
                uint16_t r = WATER[0][0], g = WATER[0][1], b = WATER[0][2];
                for (uint8_t k = 0; k < NUM_BLOBS; k++) {
                    if (bl[k].s == 0) continue;
                    int16_t dx = (int16_t)(((int16_t)col << 4) - bl[k].x), dy = (int16_t)(((int16_t)row << 4) - bl[k].y);
                    if (dx >= BLOB_R_Q4 || dx <= -BLOB_R_Q4 || dy >= BLOB_R_Q4 || dy <= -BLOB_R_Q4) continue;   // cheap reject
                    int32_t d2 = (int32_t)dx * dx + (int32_t)dy * dy;
                    if (d2 >= R2) continue;
                    uint32_t u = (uint32_t)(((R2 - d2) * BLOB_INV) >> 12);       // (R2 - d2) / R2 x 256 without a division
                    uint16_t m = (uint16_t)((((u * u) >> 8) * bl[k].s) >> 8);   // soft edge x how far it has risen
                    r = (uint16_t)((r * (256 - m) + bl[k].r * m) >> 8);
                    g = (uint16_t)((g * (256 - m) + bl[k].g * m) >> 8);
                    b = (uint16_t)((b * (256 - m) + bl[k].b * m) >> 8);
                }
                uint16_t i = fish_led_index(col, row);
                rgb[3 * i] = (uint8_t)(((uint32_t)r * lvl * 257) >> 16);      // x lvl / 255 without a division
                rgb[3 * i + 1] = (uint8_t)(((uint32_t)g * lvl * 257) >> 16);
                rgb[3 * i + 2] = (uint8_t)(((uint32_t)b * lvl * 257) >> 16);
            }
        }
    } else {
        for (uint16_t i = 0; i < NUM_LEDS; i++) { rgb[3 * i] = ar; rgb[3 * i + 1] = ag; rgb[3 * i + 2] = ab; }
    }
    for (uint8_t i = 0; i < P.numFish; i++) {
        int32_t cx = fish[i].x >> 8, cy = fish[i].y >> 8;              // Q8
        int32_t bright = P.fishBright + (((int32_t)P.excitedBright - P.fishBright) * fish[i].energy) / 255;
        int32_t c0 = cx >> 8, r0 = cy >> 8;
        for (int32_t dc = -2; dc <= 3; dc++) {
            int32_t col = c0 + dc;
            if (col < 0 || col >= COLS) continue;
            int32_t dx = (col << 8) - cx;
            for (int32_t dr = -2; dr <= 3; dr++) {
                int32_t row = r0 + dr;
                if (row < 0 || row >= ROWS) continue;
                int32_t dy = (row << 8) - cy;
                int32_t k = (dx * dx + dy * dy) >> 13;
                if (k >= 64) continue;
                int32_t v = (falloff[k] * bright) / 255;
                add_px(rgb, (uint8_t)col, (uint8_t)row,
                       (uint8_t)((P.fishR * v) / 255), (uint8_t)((P.fishG * v) / 255), (uint8_t)((P.fishB * v) / 255));
            }
        }
    }
    if (foodOn) {                                                        // the pellet: one warm LED
        int32_t col = (foodX + 32768) >> 16, row = (foodY + 32768) >> 16;
        if (col >= 0 && col < COLS && row >= 0 && row < ROWS) add_px(rgb, (uint8_t)col, (uint8_t)row, 255, 210, 120);
    }
    if (splashMs) {                                                      // plop: a bright drop, then a ring spreading on the surface
        int32_t age = SPLASH_MS - splashMs;                              // ms
        int32_t fade = ((int32_t)splashMs * 230) / SPLASH_MS;
        int32_t rad = (age * 6 * 256) / SPLASH_MS;                       // Q8 LED, 0 -> 6
        int32_t sx = splashX >> 8;                                       // Q8
        for (int32_t row = ROWS - 4; row < ROWS; row++) {
            int32_t dy = ((int32_t)(ROWS - 1 - row) << 8) * 2;           // flattened: the ring lies on the surface
            for (int32_t col = 0; col < COLS; col++) {
                int32_t dx = (col << 8) - sx;
                int32_t d = (int32_t)isqrt32((uint32_t)(dx * dx + dy * dy));
                int32_t off = d > rad ? d - rad : rad - d;
                if (off >= 200) continue;
                int32_t v = (fade * (200 - off)) / 200;
                add_px(rgb, (uint8_t)col, (uint8_t)row, (uint8_t)((v * 200) / 255), (uint8_t)((v * 230) / 255), (uint8_t)v);
            }
        }
        if (age < 150) {
            int32_t col = (splashX + 32768) >> 16;
            add_px(rgb, (uint8_t)col, ROWS - 1, 255, 255, 255);
            if (col > 0) add_px(rgb, (uint8_t)(col - 1), ROWS - 1, 120, 140, 160);
            if (col < COLS - 1) add_px(rgb, (uint8_t)(col + 1), ROWS - 1, 120, 140, 160);
        }
    }
    // current cap: ~20 mA per channel at full, ~1 mA idle per LED (estimate)
    uint32_t sum = 0;
    for (uint16_t i = 0; i < NUM_LEDS * 3; i++) sum += rgb[i];
    uint32_t idle = NUM_LEDS;
    uint32_t ma = idle + (sum * 20) / 255;
    if (ma > P.maxMilliamps && sum > 0 && P.maxMilliamps > idle) {
        uint32_t scale = ((uint32_t)(P.maxMilliamps - idle) * 255 * 256) / (sum * 20);   // Q8
        for (uint16_t i = 0; i < NUM_LEDS * 3; i++) rgb[i] = (uint8_t)(((uint32_t)rgb[i] * scale) >> 8);
        sum = 0;
        for (uint16_t i = 0; i < NUM_LEDS * 3; i++) sum += rgb[i];
        ma = idle + (sum * 20) / 255;
    }
    lastMa = (uint16_t)ma;
}

uint16_t fish_last_milliamps(void) { return lastMa; }

uint8_t fish_debug(int32_t* fx, int32_t* tx) {
    for (uint8_t i = 0; i < P.numFish; i++) {
        fx[3 * i] = fish[i].x; fx[3 * i + 1] = fish[i].y; fx[3 * i + 2] = fish[i].energy;
    }
    for (uint8_t s = 0; s < NUM_SENSORS; s++) {
        tx[3 * s] = sensorCol[s] << 8; tx[3 * s + 1] = ((int32_t)P.targetRowQ4) << 12; tx[3 * s + 2] = tgt[s].active;
    }
    return P.numFish;
}
