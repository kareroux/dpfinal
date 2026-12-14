// turn_counter: the second UNO sits on the lamp's fixed frame, wired to the laptop by USB.
// It counts one turn each time the crank handle passes in front of a sensor, so nothing
// inside the rotating drum has to change and the drum door can stay closed.
//
// Sensors (use either, or both):
//   MH-B infrared obstacle module: VCC 5V, GND, OUT -> D2   (LOW when something is in front)
//   HC-SR04 ultrasonic:            VCC 5V, GND, Trig -> D9, Echo -> D8
//
// Serial 115200, one line each:
//   TURN n          the handle passed; n counts from 1 since power-up (the web counts its own turns)
//   CAPSULE k       every TURNS_PER_CAPSULE turns, one capsule (matches the lamp's flash in garapon_r8)
//   STAT ir=0/1 cm=x.x turns=n    about 4 times a second, for setting up
// Commands (single characters): Z = set the count back to 0, P = print a STAT line now.

const uint8_t PIN_IR = 2;
const uint8_t PIN_TRIG = 9;
const uint8_t PIN_ECHO = 8;

const float NEAR_CM = 12.0;          // the handle is "in front" when closer than this
const float FAR_CM = 16.0;           // and has left when farther than this (gap stops chatter)
const unsigned long MIN_GAP_MS = 350; // a real turn takes longer than this; anything faster is a bounce
const uint8_t TURNS_PER_CAPSULE = 3;  // keep equal to TURNS_PER_CAPSULE in garapon_r8

unsigned long turns = 0;
unsigned long lastTurnMs = 0;
unsigned long lastStatMs = 0;
bool irNear = false, usNear = false, anyNear = false;
float lastCm = -1;

float readCm() {
  digitalWrite(PIN_TRIG, LOW); delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);
  unsigned long us = pulseIn(PIN_ECHO, HIGH, 6000UL);   // about 1 m max; 0 when nothing answers
  if (us == 0) return -1;
  return us / 58.0;
}

void stat() {
  Serial.print(F("STAT ir=")); Serial.print(irNear ? 1 : 0);
  Serial.print(F(" cm=")); Serial.print(lastCm, 1);
  Serial.print(F(" turns=")); Serial.println(turns);
}

void setup() {
  pinMode(PIN_IR, INPUT_PULLUP);
  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
  Serial.begin(115200);
  Serial.println(F("# turn_counter v1"));
}

void loop() {
  irNear = digitalRead(PIN_IR) == LOW;

  static unsigned long lastPing = 0;
  if (millis() - lastPing >= 30) {               // ultrasonic about 30 times a second
    lastPing = millis();
    lastCm = readCm();
    if (lastCm > 0 && lastCm < NEAR_CM) usNear = true;
    else if (lastCm < 0 || lastCm > FAR_CM) usNear = false;
  }

  bool near = irNear || usNear;
  if (near && !anyNear && millis() - lastTurnMs > MIN_GAP_MS) {   // the handle just arrived
    turns++; lastTurnMs = millis();
    Serial.print(F("TURN ")); Serial.println(turns);
    if (turns % TURNS_PER_CAPSULE == 0) { Serial.print(F("CAPSULE ")); Serial.println(turns / TURNS_PER_CAPSULE); }
  }
  anyNear = near;

  while (Serial.available()) {
    char c = toupper(Serial.read());
    if (c == 'Z') { turns = 0; Serial.println(F("# zero")); }
    else if (c == 'P') stat();
  }
  if (millis() - lastStatMs >= 250) { lastStatMs = millis(); stat(); }
}
