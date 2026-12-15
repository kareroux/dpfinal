// Fish lamp v10. Arduino UNO R3 + sensor shield V5.
// v10 (2026-12-15, 세민): the demo page's tank shows on the lamp too. Lines the page writes (115200 baud):
//   P 75 120         cursor over CAM 03: the fish follow it (col, row in tenths of an LED, 0-150; "P -" = gone)
//   FOOD 2 80 110 7  food dropped (sensor 0-3, col, row, id): a pellet sinks there and the fish go eat it
//   FOOD 2           older form: a pellet over sensor 2
//   C 3              capsule 3 opened on screen: a fish plops in from the top with a ring on the surface
// The page sends FOOD and C three times (FastLED blocks the UART while it draws, so a line can be lost);
// the id / capsule number makes the repeats count once.
// v9 (2026-12-11): same fish as v8. Adds a line for the CCTV demo page (kareroux.github.io/dpfinal/demo):
//   "F 0100" the moment any IR sensor changes, and every 200 ms as a heartbeat (sensors 1-4, left -> right).
// Library (Arduino IDE > Library Manager): "FastLED" by Daniel Garcia.
//
// Power: UNO from its USB cable (phone charger). 5 V 3 A adapter -> DC jack wires -> shield screw
// terminal (+/-), with the matrix's red/black wires and the 1000 uF capacitor in the same screws.
// Shield SEL jumper OFF, so the terminal powers the sensor rows and never meets the UNO's own 5 V.
//
// Wiring:
//   D6 (shield S pin) -> 330 ohm -> matrix DIN;  any shield G pin -> matrix GND (input connector)
//   D2, D3, D4, D5    -> IR sensors 1-4 OUT (left -> right, seen from the front)
//   sensors' VCC/GND  -> the same row's V and G pins
//
// All behaviour lives in fish_core.cpp, which the desktop simulator also compiles.

#include <FastLED.h>
#include "fish_core.h"

#define LED_PIN 6
#define DEMO_SERIAL 1       // 1: send sensor lines to the demo page (115200 baud)
#define DEBUG_SERIAL 1      // 0 to silence the mA / frame-time line
#define TEST_PATTERN 0      // 1: run the wiring test instead of the fish (see v5/WIRING_v5.md)
#define IR_SEEN LOW         // these modules pull OUT low when they see something

const uint8_t SENSOR_PINS[NUM_SENSORS] = {2, 3, 4, 5};
CRGB leds[NUM_LEDS];
uint32_t lastMs = 0;

// ---- lines from the demo page ----
static char rx[32];
static uint8_t rxn = 0;
static uint32_t lastPoint = 0;
static int16_t lastFoodId = -1, lastCap = -1;

static uint8_t read_ints(const char* s, int16_t* v, uint8_t max) {
  uint8_t n = 0;
  while (*s && n < max) {
    while (*s == ' ') s++;
    if (*s < '0' || *s > '9') break;
    int16_t x = 0;
    while (*s >= '0' && *s <= '9') { x = (int16_t)(x * 10 + (*s - '0')); s++; }
    v[n++] = x;
  }
  return n;
}

static int16_t tenths_q8(int16_t t) {   // tenths of an LED -> Q8 LED, clamped to the matrix
  if (t > 150) t = 150;
  return (int16_t)(((int32_t)t * 256) / 10);
}

static void handle_line(const char* s) {
  int16_t v[4];
  uint8_t n;
  if (s[0] == 'P' && s[1] == ' ') {
    if (s[2] == '-') { fish_point(-1, 0); return; }
    if (read_ints(s + 2, v, 2) == 2) { fish_point(tenths_q8(v[0]), tenths_q8(v[1])); lastPoint = millis(); }
  } else if (!strncmp(s, "FOOD ", 5)) {
    n = read_ints(s + 5, v, 4);
    if (n == 1 && v[0] < NUM_SENSORS) {
      static const int16_t col[NUM_SENSORS] = SENSOR_COL_Q8;
      fish_food(col[v[0]], (int16_t)((ROWS - 2) * 256));
    } else if (n == 4 && v[3] != lastFoodId) {
      lastFoodId = v[3];
      fish_food(tenths_q8(v[1]), tenths_q8(v[2]));
    }
  } else if (s[0] == 'C' && s[1] == ' ') {
    if (read_ints(s + 2, v, 1) == 1 && v[0] != lastCap) { lastCap = v[0]; fish_drop(); }
  }
}

static void read_page() {
  while (Serial.available()) {
    char ch = (char)Serial.read();
    if (ch == 10 || ch == 13) {
      if (rxn) { rx[rxn] = 0; handle_line(rx); rxn = 0; }
    } else if (rxn < sizeof(rx) - 1) rx[rxn++] = ch;
    else rxn = 0;   // too long: garbage, drop it
  }
  if (lastPoint && millis() - lastPoint > 1500) { fish_point(-1, 0); lastPoint = 0; }   // the page stopped sending
}

void setup() {
#if DEMO_SERIAL || DEBUG_SERIAL
  Serial.begin(115200);
#endif
  for (uint8_t s = 0; s < NUM_SENSORS; s++) pinMode(SENSOR_PINS[s], INPUT_PULLUP);   // unconnected input reads "no hand", not noise
  FastLED.addLeds<WS2812B, LED_PIN, GRB>(leds, NUM_LEDS);
  FastLED.setBrightness(255);   // current is capped in fish_core (same as the simulator)
  FastLED.setDither(0);
  FastLED.clear(true);
  struct FishParams p;
  fish_default_params(&p);
  fish_set_params(&p);
  fish_init((uint16_t)(analogRead(A0) * 31 + micros()));
  lastMs = millis();
}

#if TEST_PATTERN
// Wiring test, dim: LED 0 red, then a green dot walks along the data chain, then the
// bottom-left / bottom-right / top-left LEDs as fish_core thinks they are (blue / white / yellow).
void loop() {
  static uint16_t i = 0;
  FastLED.clear();
  leds[0] = CRGB(40, 0, 0);
  leds[i] = CRGB(0, 40, 0);
  leds[fish_led_index(0, 0)] = CRGB(0, 0, 60);
  leds[fish_led_index(COLS - 1, 0)] = CRGB(40, 40, 40);
  leds[fish_led_index(0, ROWS - 1)] = CRGB(40, 40, 0);
  for (uint8_t s = 0; s < NUM_SENSORS; s++) {          // sensor dots go in the same frame (no blink)
    if (digitalRead(SENSOR_PINS[s]) == IR_SEEN) leds[fish_led_index(s * 4 + 2, 1)] = CRGB(60, 60, 60);
  }
  FastLED.show();
  i = (uint16_t)((i + 1) % NUM_LEDS);
  delay(60);
}
#else
void loop() {
  uint8_t seen[NUM_SENSORS];
  for (uint8_t s = 0; s < NUM_SENSORS; s++) seen[s] = digitalRead(SENSOR_PINS[s]) == IR_SEEN;

  uint32_t now = millis();
  uint16_t dt = (uint16_t)(now - lastMs);
  lastMs = now;
  read_page();
  fish_sense(seen, dt);          // same calls, same order as the simulator
  fish_update(dt);
  fish_render((uint8_t*)leds);
  FastLED.show();

#if DEMO_SERIAL
  static uint8_t lastBits = 0xFF;
  static uint32_t lastSend = 0;
  uint8_t bits = 0;
  for (uint8_t s = 0; s < NUM_SENSORS; s++) bits |= seen[s] << s;
  if (bits != lastBits || now - lastSend >= 200) {
    lastBits = bits;
    lastSend = now;
    Serial.print(F("F "));
    for (uint8_t s = 0; s < NUM_SENSORS; s++) Serial.print(seen[s]);
    Serial.println();
  }
#endif

#if DEBUG_SERIAL
  static uint32_t lastPrint = 0;
  if (now - lastPrint > 2000) {
    lastPrint = now;
    Serial.print(F("mA ")); Serial.print(fish_last_milliamps());
    Serial.print(F(" | dt ")); Serial.println(dt);
  }
#endif
}
#endif
