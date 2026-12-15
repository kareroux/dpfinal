// Fish lamp v6 behaviour. Plain C++, no Arduino dependencies: the Arduino sketch and the
// desktop simulator compile this same file (integer maths, fixed-width types only), so the
// simulator runs exactly what the UNO runs.
#ifndef FISH_CORE_H
#define FISH_CORE_H

#include <stdint.h>

// ---- layout (must match lamp_model_v6.py) -------------------------------------------
#define COLS 16                 // 16 x 16 flexible matrix, 10 mm pitch, curved behind the window
#define ROWS 16
#define NUM_LEDS (COLS * ROWS)
#define NUM_SENSORS 4           // 3-pin IR modules in the bowl floor, left -> right seen from the front
#define MAX_FISH 16             // 12 at start, capsules from the web add up to 4 more (v10)

// Matrix column above each sensor (Q8, from the v6 CAD: sensor windows at x = -48, -16, 16, 48 mm)
#define SENSOR_COL_Q8 {657, 1509, 2331, 3183}

// How the 16x16 matrix is wired. Check with TEST_PATTERN in the sketch, then set these.
#define MATRIX_SERPENTINE 1     // 1: every other line runs backwards (almost all flexible matrices)
#define MATRIX_COLUMN_MAJOR 0   // 0: the data runs along rows (checked 2026-10-16: LED 0 bottom-left, zig-zag rows upward)
#define MATRIX_FLIP_X 1         // 1: LED 0 is on the viewer's right   (matrix turned 180 deg for the wiring, 2026-10-17)
#define MATRIX_FLIP_Y 1         // 1: LED 0 is at the top              (same)
#define MATRIX_ROTATE 1         // quarter turn of the picture: 0 none; 1 = what gathered at the left now gathers at the
                                // bottom (2026-10-20); 3 = the opposite quarter turn

// ---- tunable behaviour --------------------------------------------------------------
// Units: "LED" = one LED pitch (10 mm). Q8 = value x 256.
struct FishParams {
    uint8_t  numFish;         // how many fish (<= MAX_FISH)
    int16_t  cruiseSpeed;     // Q8 LED/s, idle swimming speed
    int16_t  rushSpeed;       // Q8 LED/s, top speed when excited
    int16_t  wanderAccel;     // Q8 LED/s^2, random steering strength
    int16_t  attractGain;     // Q8 1/s^2, pull toward the hand per LED of distance
    int16_t  attractRadius;   // Q8 LED, fish farther than this don't notice
    int16_t  separation;      // Q8 LED, fish keep at least this far apart
    int16_t  sepGain;         // Q8 LED/s^2, how hard they push apart
    int16_t  drag;            // Q8 per second (256 = all velocity lost per second)
    int16_t  nibble;          // Q8 LED/s^2, jitter while gathered at the hand
    uint8_t  glowRadius;      // Q4 LED, edge of each fish's dot (16 = 1 LED; 20 lights 3-6 LEDs)
    uint8_t  fishBright;      // 0-255 when calm
    uint8_t  excitedBright;   // 0-255 when gathered
    uint8_t  fishR, fishG, fishB;
    uint8_t  ambient;         // 0-255 background water level
    uint8_t  ambR, ambG, ambB;
    uint8_t  targetRowQ4;     // Q4 row the fish gather at above a sensor (0 = bottom row)
    uint8_t  onFrames;        // consecutive "seen" readings before a hand counts (noise filter)
    uint16_t holdMs;          // keep the target this long after the hand is gone
    uint16_t maxMilliamps;    // LED current cap (estimated)
    int16_t  cohesion;        // Q8 1/s^2, pull toward nearby fish at the peak of each fish's slow cycle
    int16_t  cohesionRadius;  // Q8 LED, fish within this distance count as neighbours
    uint8_t  cycleShift;      // slow together/apart cycle = 512 << cycleShift ms (6 -> about 33 s)
    uint16_t scatterMs;       // after a hand leaves, the fish that were with it dart away for this long
    int16_t  scatterGain;     // Q8 LED/s^2, how hard they dart away
    int16_t  scatterRadius;   // Q8 LED, fish this close to the hand's spot scatter
    uint8_t  waterDrift;      // 2: soft colour blobs emerge and fade in the water; 1: whole screen fades; 0: fixed ambR/G/B
    uint8_t  waterShift;      // speed. Blobs: one emerge-and-fade = 512 << (waterShift - 1) ms (7 -> about 33 s)
};

#ifdef __cplusplus
extern "C" {
#endif

void     fish_default_params(struct FishParams* p);
void     fish_set_params(const struct FishParams* p);
void     fish_get_params(struct FishParams* p);
void     fish_init(uint16_t seed);
// seen[i] = 1 if sensor i (left -> right) currently sees a hand.
void     fish_sense(const uint8_t* seen, uint16_t dt_ms);
void     fish_update(uint16_t dt_ms);
// Writes NUM_LEDS * 3 bytes (r, g, b per LED, in the matrix's wiring order).
void     fish_render(uint8_t* rgb);
// Strip index of the LED at (column from the viewer's left, row from the bottom).
uint16_t fish_led_index(uint8_t col, uint8_t row);
uint8_t  fish_debug(int32_t* fish_xyz, int32_t* target_xya);
uint16_t fish_last_milliamps(void);
// v10: the demo page's tank, mirrored on the lamp. Positions are Q8 LED (col from the left, row from the bottom).
void     fish_point(int16_t colQ8, int16_t rowQ8);   // the cursor over the web tank; colQ8 < 0 = gone
void     fish_food(int16_t colQ8, int16_t rowQ8);    // food dropped on the web tank: a pellet sinks from here
void     fish_drop(void);                            // a capsule opened: a fish plops in from the top

#ifdef __cplusplus
}
#endif

#endif
