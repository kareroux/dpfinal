/*
  GARAPON R9 = R8 with a gacha cycle:
  - Brightness follows rotation since the last capsule (either direction):
    0 turns = off (MIN_GLOW 0), 3 turns = full.
  - At 3 turns: party flash (PARTY_PULSES pulses at ~3 Hz, kept at or below
    3 flashes/s for visitors), a final full hold, then fade to MIN_GLOW and
    start again from 0. Rotation during the party is ignored.
  ---- R8 header follows ----
  GARAPON R8 = R7 + capsule flash every 3 turns + battery saving.

  POWER BUDGET (6 AA, lamp ran ~3 h on R7 with the UNO fed through VIN):
  - Feed the UNO from the UBEC 5 V into the 5V pin, not VIN: through VIN the
    on-board regulator drops out near 7 V (about 1.15 V per cell), so the
    board resets while most of the battery is still left.
  - The UNO board itself (regulator, USB chip, power LED) draws roughly
    40-50 mA that code cannot remove. The MCU savings below are small.
  - The two white LED strips draw most of the current, so the biggest gains
    are the idle dim / deep idle.

  CHANGED FROM R7:
  - Output cap: MAX_OUTPUT_PCT (kept at 100%, so full brightness is as in R7).
  - Capsule flash: every TURNS_PER_CAPSULE full turns (either direction) the
    lamp flashes to 100% for ~120 ms, eases back over ~400 ms, prints CAPSULE n.
    The flash never changes the stored brightness level.
  - Idle dim: no rotation for IDLE_DIM_MS -> fade to IDLE_LEVEL_PCT of the
    output over 3 s. Any rotation restores it within ~300 ms.
  - Deep idle: no rotation for DEEP_IDLE_MS -> LED fades to 0 and the sensor
    is polled slowly. Any rotation wakes it to the stored brightness.
    (MPU6050 cycle/low-power mode is NOT used: in cycle mode the gyro is off,
    so rotation could not be detected.)
  - MCU: ADC, SPI, Timer2 powered down, D13 LED off, SLEEP_MODE_IDLE between
    samples (Timer0/millis and Timer1/D9 PWM keep running).
  - Telemetry: status line only on change (max every 250 ms) or every 2 s.
  - Calibration no longer blinks the on-board LED.
  Everything else (gyro Z integration, 1620 deg range, dark tail, 120 ms
  smoothing, calibration, I2C recovery, HALTED, serial P ? T R S, status line
  format) is unchanged from R7.

  ---- R7 header follows ----
  GARAPON R7: 4.5-turn PCHIP dark-tail angle-to-output curve.
  UNO ATmega328P 16MHz only; D9=OC1A; DFR0457 high-active, two 5V mono strips.
  R3 sensor discovery, calibration, scale, fault cutoff and recovery retained.
  1620 degrees = 0..100% control travel; startup output command retained.
  Output matches curve widget: tail=240/360, knee=0.5%; 120ms smoothing; 200Hz/10000steps.
  Control percentage is NOT measured illuminance or calibrated perception.
  Very short PWM pulses may not switch the real MOSFET/LED load reliably.
  No current, voltage, temperature or actual-light feedback is present.
  Timer1 is exclusively owned here: do not call analogWrite on D9/D10,
  or add Servo/Timer1 libraries. Timer0/millis/micros and TWI are unchanged.
  Fault or S forces D9 LOW immediately, bypassing the normal fade.
  USB inspection: remove one AA cell AND disconnect UNO POWER Vin jumper
  while both sources are off, then attach USB. Insulate the loose Vin end.
  Battery LED test: USB out, cell still out, restore Vin, then insert cell.
  Do not rotate the complete assembly with a USB cable attached.
  Serial115200: P=status, T=trace, R=restart/recalibrate, S=halt OFF.
*/
#include <Wire.h>
#include <avr/io.h>
#include <util/atomic.h>
#include <avr/sleep.h>
#include <avr/power.h>
#if !defined(__AVR_ATmega328P__) || F_CPU != 16000000UL
#error This sketch requires Arduino UNO ATmega328P at 16 MHz.
#endif
#include <math.h>

// ---- R8 tunables (all in one place) ----
const float    TURNS_PER_CAPSULE = 3.0f;      // full turns (360 deg each, either direction) per flash
const float    MAX_OUTPUT_PCT    = 100.0f;    // % PWM duty at 100% brightness (full, as in R7; lower it to save battery)
const uint32_t IDLE_DIM_MS       = 120000UL;  // ms inside the gyro deadband before dimming
const float    IDLE_LEVEL_PCT    = 35.0f;     // % of the current output while idle-dimmed
const uint32_t DEEP_IDLE_MS      = 900000UL;  // ms without rotation before the LED goes fully off (> IDLE_DIM_MS)
const float    IDLE_FADE_S       = 3.0f;      // s to fade from 100% to IDLE_LEVEL_PCT (same slope toward 0)
const float    WAKE_RESTORE_S    = 0.3f;      // s to restore full output after rotation
const uint32_t DEEP_SAMPLE_US    = 40000UL;   // us between sensor reads in deep idle (25 Hz)
const uint32_t FLASH_RISE_MS     = 30UL;      // ms ramp up to 100%
const uint32_t FLASH_HOLD_END_MS = 120UL;     // ms since flash start when the hold ends
const uint32_t FLASH_FADE_MS     = 400UL;     // ms ease back to the current level
const float    MIN_GLOW_PCT      = 0.0f;      // % output at 0 turns (0 = off, saves battery)
const uint8_t  PARTY_PULSES      = 6;         // celebration pulses
const uint32_t PARTY_PERIOD_MS   = 340UL;     // ~2.9 Hz
const uint32_t PARTY_ON_MS       = 170UL;     // bright part of each pulse
const float    PARTY_LOW_PCT     = 10.0f;     // % output between pulses
const uint32_t PARTY_HOLD_MS     = 500UL;     // final full hold
const uint32_t PARTY_FADE_MS     = 900UL;     // fade back to MIN_GLOW
const uint32_t TELEMETRY_MIN_MS  = 250UL;     // min ms between change-triggered status lines
const uint32_t TELEMETRY_KEEP_MS = 2000UL;    // status line at least this often

const uint8_t PWM_PIN = 9;
uint8_t MPU_ADDR = 0x68;
const int8_t DIRECTION_SIGN = +1; // Confirm front-view CW on the real drum.
// Fast PWM mode14: 16MHz / 8 / (9999+1) = 200Hz; tick=0.5us.
const uint16_t PWM_PERIOD_TICKS = 10000U;
const uint16_t PWM_TOP = PWM_PERIOD_TICKS - 1U;
const uint16_t PWM_DUTY_MAX = PWM_PERIOD_TICKS; // Not a measured load limit.
const float FULL_RANGE_DEGREES = 1620.0f; // 4.5 turns, 1.5 times R6 travel.
const float INITIAL_BRIGHTNESS_FRACTION = 0.7590873008f; // Retain R6 startup output command, about 11.92%.
const float DARK_TAIL_FRACTION = 240.0f / 360.0f;
const float DARK_KNEE_OUTPUT = 0.005f;
const float OUTPUT_SMOOTH_MS = 120.0f;
const float GYRO_LSB_PER_DPS = 16.4f; // FS_SEL=3, +/-2000 deg/s.
const float GYRO_DEADBAND_DPS = 1.5f;
uint32_t SAMPLE_US = 10000UL; // 20ms only at the 10kHz fallback.
const uint32_t RENDER_MS = 20UL;
const uint32_t MAX_VALID_SAMPLE_US = 30000UL;
const uint16_t CALIBRATION_SAMPLES = 200;
const uint8_t MAX_CONSECUTIVE_READ_FAILURES = 3;

struct ImuSample {
  int16_t ax, ay, az, gx, gy, gz;
};
bool readImu(ImuSample &sample);

float gyroBiasRaw = 0.0f;
float brightnessFraction = 0.0f; // Target control position.
float renderedFraction = 0.0f;
float netRotationDegrees = 0.0f;
uint32_t previousPwmMs = 0;
uint32_t nextSampleUs = 0;
uint32_t lastSampleUs = 0;
uint32_t lastRenderMs = 0;
uint8_t consecutiveReadFailures = 0;
bool sensorHealthy = false;
bool startupDiagnostics = true;
int16_t lastDuty = -1;

enum RunState : uint8_t { WAIT_SENSOR, WAIT_STILL, RUNNING, HALTED };
RunState runState = WAIT_SENSOR;
uint8_t lastStatus = 0;
uint8_t lastBytes = 0;
bool lastTransactionFailed = false;
bool telemetry = true;
uint32_t activeClock = 100000UL;
uint32_t nextRetryMs = 0;
uint32_t previousTraceMs = 0;
uint32_t goodFrames = 0;
uint32_t failedFrames = 0;
float lastRateDps = 0.0f;

// R8 state. None of these touch brightnessFraction (the stored level).
float capsuleDegrees = 0.0f;       // |rotation| since the last capsule, reset per capsule
uint32_t capsuleCount = 0;
bool flashActive = false;
bool partyActive = false;
uint32_t partyStartMs = 0;
uint32_t flashStartMs = 0;
float idleGain = 1.0f;             // 1 = normal, IDLE_LEVEL = dimmed, 0 = deep idle
uint32_t lastMotionMs = 0;
uint8_t idleMode = 0;              // 0 active, 1 idle dim, 2 deep idle (for MODE messages)
bool slowSampling = false;
uint32_t lastPrintMs = 0;
int16_t lastPrintDuty = -1;
int16_t lastPrintBright = -1;
uint8_t lastPrintState = 255;


int16_t signedWord(const uint8_t *data) {
  return (int16_t)(((uint16_t)data[0] << 8) | data[1]);
}

void printHexByte(uint8_t value) {
  Serial.print(F("0x"));
  if (value < 16) Serial.print('0');
  Serial.print(value, HEX);
}

bool writeRegister(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  Wire.write(value);
  Wire.clearWireTimeoutFlag();
  const uint8_t status = Wire.endTransmission();
  lastStatus = status;
  lastTransactionFailed = status != 0 || Wire.getWireTimeoutFlag();
  if (startupDiagnostics) {
    Serial.print(F("WRITE ")); printHexByte(reg);
    Serial.print('='); printHexByte(value);
    Serial.print(F(" status=")); Serial.println(status);
  }
  return !lastTransactionFailed;
}

bool readRegisters(uint8_t reg, uint8_t *data, uint8_t count) {
  lastBytes = 0;
  lastStatus = 0;
  lastTransactionFailed = true;
  Wire.clearWireTimeoutFlag();
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  lastStatus = Wire.endTransmission(false);
  if (lastStatus != 0 || Wire.getWireTimeoutFlag()) return false;
  lastBytes = Wire.requestFrom(MPU_ADDR, count, (uint8_t)true);
  if (lastBytes != count || Wire.available() < count || Wire.getWireTimeoutFlag()) {
    while (Wire.available()) Wire.read();
    return false;
  }
  for (uint8_t i = 0; i < count; ++i) data[i] = Wire.read();
  lastTransactionFailed = false;
  return true;
}

bool readImu(ImuSample &sample) {
  uint8_t data[14];
  if (!readRegisters(0x3B, data, sizeof(data))) return false;
  bool allZero = true;
  for (uint8_t i = 0; i < sizeof(data); ++i) if (data[i] != 0) allZero = false;
  if (allZero) {
    lastStatus = 254; // Complete all-zero frame is not usable motion data.
    lastTransactionFailed = true;
    return false;
  }
  sample.ax = signedWord(data);
  sample.ay = signedWord(data + 2);
  sample.az = signedWord(data + 4);
  sample.gx = signedWord(data + 8);
  sample.gy = signedWord(data + 10);
  sample.gz = signedWord(data + 12);
  return true;
}

bool verifyRegister(uint8_t reg, uint8_t expected, uint8_t mask) {
  uint8_t actual = 0;
  if (!readRegisters(reg, &actual, 1)) return false;
  Serial.print(F("VERIFY ")); printHexByte(reg);
  Serial.print(F(" read=")); printHexByte(actual);
  const bool ok = (actual & mask) == (expected & mask);
  Serial.println(ok ? F(" OK") : F(" MISMATCH"));
  return ok;
}

bool configureMpuOnce() {
  uint8_t who = 0;
  if (!readRegisters(0x75, &who, 1)) return false;
  Serial.print(F("WHO_AM_I=")); printHexByte(who); Serial.println();
  if (who != 0x68) {
    Serial.println(F("Identity mismatch; setup rejected."));
    return false;
  }
  if (!writeRegister(0x6B, 0x80)) return false;
  delay(200); // Conservative reset settling margin, not a measured hardware requirement.
  if (!writeRegister(0x6B, 0x01)) return false;
  delay(50);
  if (!writeRegister(0x6C, 0x00)) return false;
  if (!writeRegister(0x1A, 0x03)) return false;
  if (!writeRegister(0x19, 0x09)) return false;
  if (!writeRegister(0x1B, 0x18)) return false;
  if (!writeRegister(0x1C, 0x00)) return false;
  delay(150);
  // Validate clock/sleep/reset, enabled axes, filter, sample divider and ranges.
  if (!verifyRegister(0x6B, 0x01, 0x7F)) return false;
  if (!verifyRegister(0x6C, 0x00, 0x3F)) return false;
  if (!verifyRegister(0x1A, 0x03, 0x07)) return false;
  if (!verifyRegister(0x19, 0x09, 0xFF)) return false;
  if (!verifyRegister(0x1B, 0x18, 0xF8)) return false;
  if (!verifyRegister(0x1C, 0x00, 0xF8)) return false;
  return true;
}

// Drive LOW or release only. Never drive I2C lines HIGH push-pull.
void pullBusLow(uint8_t pin) {
  digitalWrite(pin, LOW);
  pinMode(pin, OUTPUT);
}

void releaseBusPin(uint8_t pin) {
  pinMode(pin, INPUT);
  digitalWrite(pin, HIGH); // Weak pull-up on the UNO/HV side, as Wire.begin().
}

bool waitBusHigh(uint8_t pin) {
  const uint32_t started = micros();
  while (digitalRead(pin) == LOW) {
    if ((uint32_t)(micros() - started) >= 25000UL) return false;
  }
  return true;
}

bool releaseBus() {
  Wire.end();
  releaseBusPin(A4);
  releaseBusPin(A5);
  delayMicroseconds(100);
  Serial.print(F("BUS before SDA=")); Serial.print(digitalRead(A4));
  Serial.print(F(" SCL=")); Serial.println(digitalRead(A5));
  if (!waitBusHigh(A5)) {
    Serial.println(F("BUS SCL held LOW; cannot clear in software."));
    return false;
  }
  if (digitalRead(A4) == HIGH) return true;
  uint8_t clocks = 0;
  for (; clocks < 9; ++clocks) {
    pullBusLow(A5); delayMicroseconds(100);
    releaseBusPin(A5);
    if (!waitBusHigh(A5)) {
      releaseBusPin(A4); releaseBusPin(A5);
      Serial.println(F("BUS clear stopped: SCL held LOW."));
      return false;
    }
    delayMicroseconds(100);
    if (digitalRead(A4) == HIGH) { ++clocks; break; }
  }
  // STOP: SDA LOW while SCL LOW, release SCL, then release SDA.
  pullBusLow(A5); pullBusLow(A4); delayMicroseconds(100);
  releaseBusPin(A5);
  const bool clockReleased = waitBusHigh(A5);
  delayMicroseconds(100); releaseBusPin(A4); delayMicroseconds(100);
  const bool ok = clockReleased && digitalRead(A4) == HIGH;
  Serial.print(F("BUS clear clocks=")); Serial.print(clocks);
  Serial.print(F(" SDA=")); Serial.print(digitalRead(A4));
  Serial.print(F(" SCL=")); Serial.print(digitalRead(A5));
  Serial.println(ok ? F(" RELEASED") : F(" NOT_RELEASED"));
  return ok;
}

void beginBus(uint32_t hz) {
  Wire.end(); Wire.begin();
  if (hz == 10000UL) {
    // AVR Wire.setClock(10000) overflows TWBR with prescaler=1.
    // Set prescaler=4, TWBR=198: 16MHz/(16+2*198*4) = 10000Hz.
    TWSR = (TWSR & ~(_BV(TWPS0) | _BV(TWPS1))) | _BV(TWPS0);
    TWBR = 198;
  } else {
    Wire.setClock(hz);
  }
  Wire.setWireTimeout(25000UL, true);
  Wire.clearWireTimeoutFlag();
  activeClock = hz;
  SAMPLE_US = hz == 10000UL ? 20000UL : 10000UL;
}

uint8_t probeAddress(uint8_t address) {
  Wire.clearWireTimeoutFlag();
  Wire.beginTransmission(address);
  return Wire.endTransmission();
}

bool identifyCandidate(uint8_t address) {
  MPU_ADDR = address;
  uint8_t good = 0;
  for (uint8_t n = 0; n < 4; ++n) {
    uint8_t who = 0;
    if (readRegisters(0x75, &who, 1) && who == 0x68) ++good;
    delay(15);
  }
  Serial.print(F("ID address=")); printHexByte(address);
  Serial.print(F(" good=")); Serial.print(good); Serial.println(F("/4"));
  if (address == 0x69 && good == 4)
    Serial.println(F("ADDRESS=0x69: AD0 HIGH observed; verify its intended GND connection."));
  return good == 4;
}

bool configureMpu() {
  if (!releaseBus()) return false;
  const uint32_t clocks[4] = {100000UL, 50000UL, 31250UL, 10000UL};
  for (uint8_t speed = 0; speed < 4; ++speed) {
    beginBus(clocks[speed]);
    Serial.print(F("DISCOVER clock=")); Serial.println(activeClock);
    for (uint8_t address = 0x68; address <= 0x69; ++address) {
      const uint8_t status = probeAddress(address);
      Serial.print(F("PROBE ")); printHexByte(address);
      Serial.print(F(" status=")); Serial.print(status);
      Serial.print(F(" timeout=")); Serial.println(Wire.getWireTimeoutFlag() ? 1 : 0);
      if (status == 0 && identifyCandidate(address) && configureMpuOnce()) {
        Serial.print(F("MPU CONFIG OK address=")); printHexByte(MPU_ADDR);
        Serial.print(F(" clock=")); Serial.println(activeClock);
        return true;
      }
    }
    // Preserve the previously successful scanner transaction order on failure.
    // Never configure an unexpected device at an unrelated address.
    if (digitalRead(A4) == LOW || digitalRead(A5) == LOW) {
      releaseBus();
      continue;
    }
    uint8_t found = 0;
    for (uint8_t address = 1; address < 127; ++address) {
      const uint8_t status = probeAddress(address);
      if (status == 0) {
        ++found;
        Serial.print(F("SCAN found=")); printHexByte(address); Serial.println();
      }
      if (status == 5 || Wire.getWireTimeoutFlag()) break;
    }
    Serial.print(F("SCAN found_count=")); Serial.println(found);
    for (uint8_t address = 0x68; address <= 0x69; ++address) {
      if (identifyCandidate(address) && configureMpuOnce()) {
        Serial.print(F("MPU CONFIG OK address=")); printHexByte(MPU_ADDR);
        Serial.print(F(" clock=")); Serial.println(activeClock);
        return true;
      }
    }
  }
  return false;
}

void initLampPwm() {
  // Fixed ICR1 TOP is written only with Timer1 stopped. D10 stays ordinary I/O.
  ATOMIC_BLOCK(ATOMIC_RESTORESTATE) {
    TCCR1A = 0;
    TCCR1B = 0;
    TIMSK1 = 0;
    PORTB &= ~_BV(PB1);
    DDRB |= _BV(DDB1);
    TCNT1 = 0;
    ICR1 = PWM_TOP;
    OCR1A = 0;
    TCCR1A = _BV(WGM11); // OC1A disconnected until a nonzero duty is requested.
    TCCR1B = _BV(WGM13) | _BV(WGM12) | _BV(CS11);
  }
  previousPwmMs = millis();
}

void writeLampTicks(uint16_t ticks) {
  if (ticks > PWM_PERIOD_TICKS) ticks = PWM_PERIOD_TICKS;
  ATOMIC_BLOCK(ATOMIC_RESTORESTATE) {
    if (ticks == 0 || ticks == PWM_PERIOD_TICKS) {
      // Exact endpoints, avoiding the narrow OCR=0 fast-PWM spike.
      TCCR1A &= ~(_BV(COM1A1) | _BV(COM1A0));
      if (ticks == 0) PORTB &= ~_BV(PB1);
      else PORTB |= _BV(PB1);
    } else {
      OCR1A = ticks - 1U;
      TCCR1A = (TCCR1A & ~_BV(COM1A0)) | _BV(COM1A1);
    }
  }
  lastDuty = ticks;
}

void forceLedOff() {
  writeLampTicks(0);
  flashActive = false;
  renderedFraction = 0.0f;
  previousPwmMs = millis();
}

// Do not auto-recalibrate while running: that could erase slow intentional
// turning. A very slow constant turn cannot be perfectly recognised during
// this startup window; physically release the handle and hold the drum still.
bool calibrateStillWindow() {
  forceLedOff();
  ImuSample first, sample;
  if (!readImu(first)) return false;
  int32_t sumGz = 0;
  int16_t minGz = 32767;
  int16_t maxGz = -32768;
  uint32_t tick = micros();
  for (uint16_t i = 0; i < CALIBRATION_SAMPLES; ++i) {
    tick += SAMPLE_US;
    while ((int32_t)(micros() - tick) < 0) delayMicroseconds(100);
    if (!readImu(sample)) return false;
    const float ax = sample.ax / 16384.0f;
    const float ay = sample.ay / 16384.0f;
    const float az = sample.az / 16384.0f;
    const float normSquared = ax * ax + ay * ay + az * az;
    if (abs((int32_t)sample.gz) > 328 ||
        normSquared < 0.49f || normSquared > 1.69f ||
        abs((int32_t)sample.ax - first.ax) > 819 ||
        abs((int32_t)sample.ay - first.ay) > 819 ||
        abs((int32_t)sample.az - first.az) > 819) return false;
    if (sample.gz < minGz) minGz = sample.gz;
    if (sample.gz > maxGz) maxGz = sample.gz;
    if ((int32_t)maxGz - minGz > 33) return false;
    sumGz += sample.gz;
  }
  gyroBiasRaw = sumGz / (float)CALIBRATION_SAMPLES;
  return true;
}

void accumulateRotation(float rateDps, uint32_t elapsedUs) {
  // Failed or delayed I2C time is never filled in with a later angular rate.
  if (elapsedUs > MAX_VALID_SAMPLE_US || fabsf(rateDps) < GYRO_DEADBAND_DPS) return;
  const float signedDegrees = DIRECTION_SIGN * rateDps * (elapsedUs / 1000000.0f);
  netRotationDegrees += signedDegrees;
  if (partyActive) return; // the celebration plays out; turning meanwhile does not count
  // Capsule counting: absolute rotation, reset per capsule so the float never grows.
  capsuleDegrees += fabsf(signedDegrees);
  const float perCapsule = TURNS_PER_CAPSULE * 360.0f;
  if (capsuleDegrees >= perCapsule) {
    capsuleDegrees -= perCapsule;
    if (capsuleDegrees >= perCapsule) capsuleDegrees = 0.0f; // cannot happen at real rates
    ++capsuleCount;
    capsuleDegrees = 0.0f;
    partyActive = true; partyStartMs = millis();
    brightnessFraction = 1.0f;
    Serial.print(F("CAPSULE ")); Serial.println(capsuleCount);
    return;
  }
  brightnessFraction = capsuleDegrees / perCapsule;
}

// Party envelope; returns output 0..1. Ends by dropping back to a fresh cycle.
float partyOutput(float glow) {
  const uint32_t t = millis() - partyStartMs;
  const uint32_t pulsesEnd = (uint32_t)PARTY_PULSES * PARTY_PERIOD_MS;
  if (t < pulsesEnd) return (t % PARTY_PERIOD_MS) < PARTY_ON_MS ? 1.0f : PARTY_LOW_PCT / 100.0f;
  if (t < pulsesEnd + PARTY_HOLD_MS) return 1.0f;
  const uint32_t f = t - pulsesEnd - PARTY_HOLD_MS;
  if (f < PARTY_FADE_MS) {
    const float u = 1.0f - f / (float)PARTY_FADE_MS;
    return glow + (1.0f - glow) * u * u;
  }
  partyActive = false;
  brightnessFraction = 0.0f; renderedFraction = 0.0f; capsuleDegrees = 0.0f;
  return glow;
}

// Flash envelope 0..1: fast rise, hold to ~120 ms, quadratic ease back over ~400 ms.
float flashShape() {
  if (!flashActive) return 0.0f;
  const uint32_t t = millis() - flashStartMs;
  if (t < FLASH_RISE_MS) return t / (float)FLASH_RISE_MS;
  if (t < FLASH_HOLD_END_MS) return 1.0f;
  if (t >= FLASH_HOLD_END_MS + FLASH_FADE_MS) { flashActive = false; return 0.0f; }
  const float u = 1.0f - (t - FLASH_HOLD_END_MS) / (float)FLASH_FADE_MS;
  return u * u;
}

// Idle bookkeeping; changes only idleGain targets, never brightnessFraction.
uint8_t idleModeNow() {
  const uint32_t quiet = millis() - lastMotionMs;
  if (quiet >= DEEP_IDLE_MS) return 2;
  if (quiet >= IDLE_DIM_MS) return 1;
  return 0;
}

// Same shape as garapon-curve-adjuster.html curve(angle,240,0.5).
// control grows dark -> bright; the widget angle grows bright -> dark.
float mapControlToOutput(float control) {
  if (control <= 0.0f) return 0.0f;
  if (control >= 1.0f) return 1.0f;
  const float h0 = 1.0f - DARK_TAIL_FRACTION;
  const float h1 = DARK_TAIL_FRACTION;
  const float d0 = (DARK_KNEE_OUTPUT - 1.0f) / h0;
  const float d1 = -DARK_KNEE_OUTPUT / h1;
  const float w1 = 2.0f * h1 + h0;
  const float w2 = h1 + 2.0f * h0;
  const float join = (w1 + w2) / (w1 / d0 + w2 / d1);
  float first = ((2.0f * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
  if (first * d0 <= 0.0f) first = 0.0f;
  else if (d0 * d1 < 0.0f && fabsf(first) > fabsf(3.0f * d0)) first = 3.0f * d0;
  const float angle = 1.0f - control;
  const bool before = angle <= h0;
  const float span = before ? h0 : h1;
  const float t = before ? angle / h0 : (angle - h0) / h1;
  const float ya = before ? 1.0f : DARK_KNEE_OUTPUT;
  const float yb = before ? DARK_KNEE_OUTPUT : 0.0f;
  const float ma = before ? first : join;
  const float mb = before ? join : 0.0f;
  const float t2 = t * t;
  const float t3 = t2 * t;
  float value = (2.0f*t3-3.0f*t2+1.0f)*ya + (t3-2.0f*t2+t)*span*ma
              + (-2.0f*t3+3.0f*t2)*yb + (t3-t2)*span*mb;
  if (value < 0.0f) value = 0.0f;
  if (value > 1.0f) value = 1.0f;
  return value;
}

void renderPwm() {
  const uint32_t nowMs = millis();
  const uint32_t elapsedMs = nowMs - previousPwmMs;
  previousPwmMs = nowMs;
  const float alpha = elapsedMs / (OUTPUT_SMOOTH_MS + elapsedMs);
  renderedFraction += alpha * (brightnessFraction - renderedFraction);
  if (fabsf(brightnessFraction - renderedFraction) < 0.00005f)
    renderedFraction = brightnessFraction;
  if (renderedFraction < 0.0f) renderedFraction = 0.0f;
  if (renderedFraction > 1.0f) renderedFraction = 1.0f;
  // Slew the idle gain toward its target (fast up, slow down).
  const uint8_t mode = idleModeNow();
  if (mode != idleMode) {
    idleMode = mode;
    Serial.println(mode == 0 ? F("MODE ACTIVE") : mode == 1 ? F("MODE IDLE_DIM") : F("MODE DEEP_IDLE"));
  }
  const float idleLevel = IDLE_LEVEL_PCT / 100.0f;
  const float gainTarget = mode == 0 ? 1.0f : (mode == 1 ? idleLevel : 0.0f);
  const float seconds = elapsedMs / 1000.0f;
  if (gainTarget > idleGain) {
    idleGain += seconds / WAKE_RESTORE_S;
    if (idleGain > gainTarget) idleGain = gainTarget;
  } else if (gainTarget < idleGain) {
    idleGain -= seconds * (1.0f - idleLevel) / IDLE_FADE_S;
    if (idleGain < gainTarget) idleGain = gainTarget;
  }
  slowSampling = (mode == 2 && idleGain <= 0.0f);
  const float glow = MIN_GLOW_PCT / 100.0f;
  float out;
  if (partyActive) {
    out = partyOutput(glow);
  } else {
    const float mapped = renderedFraction; // linear: each turn is a third of the way
    out = (glow + (1.0f - glow) * mapped) * (MAX_OUTPUT_PCT / 100.0f) * idleGain;
  }
  if (out > 1.0f) out = 1.0f;
  if (out < 0.0f) out = 0.0f;
  const uint16_t ticks = (uint16_t)(out * PWM_DUTY_MAX + 0.5f);
  if ((int16_t)ticks != lastDuty) writeLampTicks(ticks);
}

void printStatus() {
  Serial.print(F("STATE="));
  if (runState == WAIT_SENSOR) Serial.print(F("WAIT_SENSOR"));
  else if (runState == WAIT_STILL) Serial.print(F("WAIT_STILL"));
  else if (runState == RUNNING) Serial.print(F("RUN"));
  else Serial.print(F("HALTED"));
  Serial.print(F(" PWM=")); Serial.print(lastDuty);
  Serial.print('/'); Serial.print(PWM_PERIOD_TICKS);
  Serial.print(F(" brightness_pct=")); Serial.print(brightnessFraction * 100.0f, 1);
  Serial.print(F(" output_pct=")); Serial.print(lastDuty * (100.0f / PWM_PERIOD_TICKS), 2);
  Serial.print(F(" rotation_deg=")); Serial.print(netRotationDegrees, 1);
  Serial.print(F(" rateZ=")); Serial.print(lastRateDps, 2);
  Serial.print(F(" good=")); Serial.print(goodFrames);
  Serial.print(F(" errors=")); Serial.print(failedFrames);
  if (runState == RUNNING && brightnessFraction <= 0.0f) Serial.print(F(" LIMIT=ZERO_NORMAL"));
  Serial.println();
  lastPrintDuty = lastDuty;
  lastPrintBright = (int16_t)(brightnessFraction * 1000.0f);
  lastPrintState = (uint8_t)runState;
}

void enterSensorWait() {
  forceLedOff();
  sensorHealthy = false;
  runState = WAIT_SENSOR;
  nextRetryMs = millis() + 2000UL;
}

void handleSerial() {
  while (Serial.available()) {
    char command = Serial.read();
    if (command >= 'a' && command <= 'z') command -= 'a' - 'A';
    if (command == 'S') {
      forceLedOff(); sensorHealthy = false; runState = HALTED;
      Serial.println(F("HALTED LEDs OFF; R restarts discovery."));
    } else if (command == 'R') {
      enterSensorWait(); nextRetryMs = millis();
      Serial.println(F("RESTART LEDs OFF; hold sensor still."));
    } else if (command == 'T') {
      telemetry = !telemetry;
      Serial.println(telemetry ? F("TRACE ON") : F("TRACE OFF"));
    } else if (command == 'P' || command == '?') printStatus();
  }
}

// Sleep until the next interrupt (Timer0 fires every ~1 ms, so millis/micros
// never stop and nothing is missed). Timer1 (D9 PWM) is not stopped by IDLE mode.
void sleepUntilInterrupt() {
  set_sleep_mode(SLEEP_MODE_IDLE);
  noInterrupts();
  sleep_enable();
  interrupts(); // the instruction after SEI still executes, so no lost wake-up
  sleep_cpu();
  sleep_disable();
}

void setup() {
  initLampPwm(); forceLedOff();
  pinMode(LED_BUILTIN, OUTPUT); digitalWrite(LED_BUILTIN, LOW); // D13 LED stays off
  // MCU savings: ADC is never used. Timer0 (millis), Timer1 (D9), TWI, USART stay on.
  ADCSRA = 0;
  power_adc_disable();
  power_spi_disable();
  power_timer2_disable();
  Serial.begin(115200);
  delay(500);
  Serial.println(F("GARAPON PWM R9 - 3 turns dark to full, party flash, restart"));
  Serial.println(F("Hold sensor still. LED remains OFF until configuration and calibration pass."));
  Serial.println(F("P=status T=trace R=restart S=halt. 4.5 turns full range; dark tail 1080deg from output0.5%; PWM200Hz/10000steps."));
  nextRetryMs = millis();
}

void step();

void loop() {
  step();
  sleepUntilInterrupt();
}

void step() {
  handleSerial();
  if (runState == HALTED) return;
  if (runState == WAIT_SENSOR) {
    if ((int32_t)(millis() - nextRetryMs) < 0) return;
    forceLedOff(); startupDiagnostics = true;
    if (configureMpu()) {
      runState = WAIT_STILL; nextRetryMs = millis() + 150UL;
      Serial.print(F("CALIBRATION hold sensor still for "));
      Serial.print((CALIBRATION_SAMPLES * SAMPLE_US) / 1000000UL);
      Serial.println(F(" seconds."));
    } else {
      Serial.println(F("WAIT_SENSOR no validated MPU reply; LEDs OFF; retry in 2s."));
      nextRetryMs = millis() + 2000UL;
    }
    return;
  }
  if (runState == WAIT_STILL) {
    if ((int32_t)(millis() - nextRetryMs) < 0) return;
    if (!calibrateStillWindow()) {
      if (lastTransactionFailed) {
        Serial.print(F("CAL I2C error status=")); Serial.println(lastStatus);
        enterSensorWait();
      } else {
        Serial.println(F("WAIT_STILL movement/noise; LEDs OFF; retry calibration in 1s."));
        nextRetryMs = millis() + 1000UL;
      }
      return;
    }
    Serial.print(F("CALIBRATION PASS gyroZ_bias=")); Serial.println(gyroBiasRaw, 3);
    startupDiagnostics = false; sensorHealthy = true; runState = RUNNING;
    consecutiveReadFailures = 0; lastRateDps = 0;
    digitalWrite(LED_BUILTIN, LOW);
    lastSampleUs = micros(); nextSampleUs = lastSampleUs + SAMPLE_US;
    previousPwmMs = millis();
    lastMotionMs = previousPwmMs; idleGain = 1.0f; idleMode = 0; slowSampling = false;
    capsuleDegrees = 0.0f; flashActive = false; partyActive = false; brightnessFraction = 0.0f; renderedFraction = 0.0f;
    lastRenderMs = previousPwmMs; renderPwm(); printStatus(); previousTraceMs = millis();
    return;
  }

  const uint32_t now = micros();
  if ((int32_t)(now - nextSampleUs) < 0) return;
  const uint32_t elapsed = now - lastSampleUs;
  const bool wasSlow = slowSampling;
  const uint32_t periodUs = slowSampling ? DEEP_SAMPLE_US : SAMPLE_US;
  lastSampleUs = now; nextSampleUs += periodUs;
  if ((int32_t)(now - nextSampleUs) >= 0) nextSampleUs = now + periodUs;
  ImuSample sample;
  if (!readImu(sample)) {
    ++failedFrames; ++consecutiveReadFailures;
    Serial.print(F("READ_ERROR status=")); Serial.print(lastStatus);
    Serial.print(F(" bytes=")); Serial.print(lastBytes);
    Serial.print(F(" timeout=")); Serial.print(Wire.getWireTimeoutFlag() ? 1 : 0);
    Serial.print(F(" consecutive=")); Serial.println(consecutiveReadFailures);
    if (consecutiveReadFailures >= MAX_CONSECUTIVE_READ_FAILURES) {
      enterSensorWait();
      Serial.println(F("FAULT_OFF I2C: LEDs OFF; recovery and recalibration required."));
    }
    return;
  }
  ++goodFrames; consecutiveReadFailures = 0;
  lastRateDps = (sample.gz - gyroBiasRaw) / GYRO_LSB_PER_DPS;
  if (fabsf(lastRateDps) >= GYRO_DEADBAND_DPS) {
    lastMotionMs = millis(); // wakes idle dim / deep idle; render() restores the gain
    if (wasSlow) {
      // Slow-poll interval is not valid integration time (elapsed > MAX_VALID_SAMPLE_US
      // is ignored anyway). Resume the normal rate and skip this sample.
      slowSampling = false; nextSampleUs = now + SAMPLE_US;
      lastRenderMs = 0; // render immediately below
    } else {
      accumulateRotation(lastRateDps, elapsed);
    }
  }
  if (millis() - lastRenderMs >= RENDER_MS) { lastRenderMs = millis(); renderPwm(); }
  if (telemetry) {
    const uint32_t nowMs = millis();
    const uint32_t since = nowMs - previousTraceMs;
    const int16_t bright = (int16_t)(brightnessFraction * 1000.0f);
    const bool changed = lastDuty != lastPrintDuty || bright != lastPrintBright ||
                         (uint8_t)runState != lastPrintState;
    if ((changed && since >= TELEMETRY_MIN_MS) || since >= TELEMETRY_KEEP_MS) {
      previousTraceMs = nowMs; printStatus();
    }
  }
}
