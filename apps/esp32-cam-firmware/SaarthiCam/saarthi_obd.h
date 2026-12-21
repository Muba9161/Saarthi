#pragma once
#include <Arduino.h>
#include <math.h>

/*
 * A Bluetooth Classic ELM327 OBD adapter, read the way the Saarthi Driver app
 * reads it (apps/terminal-android/core/.../telemetry/ObdSession.kt): the same
 * set-up commands, the same PIDs, the same decoding. Fault codes are the one
 * exception: this reads the CAN count byte and multi-frame answers, which the
 * app does not yet. A reading the vehicle did
 * not answer is left as NAN and never sent — a zero would be stored as real.
 */
namespace obd {

struct Readings {
  float rpm = NAN;
  float engineLoad = NAN;          // %
  float coolantTemperature = NAN;  // °C
  float intakeTemperature = NAN;   // °C
  float fuelLevel = NAN;           // %
  float fuelRate = NAN;            // litres per hour
  float throttlePosition = NAN;    // %
  float batteryVoltage = NAN;      // V, measured by the adapter itself
  float odometerKm = NAN;
};

// Start Bluetooth as the initiator. Call once.
void begin();

// Find, connect to and initialise the adapter. Blocks for up to ~15 s while
// searching; false when it is not reachable now.
bool connect();
bool connected();
void disconnect();

// Connected, and the vehicle answers at least one PID. An adapter connects
// with the ignition off too; it then only reports the battery voltage.
bool vehicleAnswering();

// One pass over everything the vehicle supports. False when the link dropped.
// While the vehicle is not answering, asks it again every 30 s.
bool readAll(Readings &out);

// Stored fault codes (P0171, …), up to `max`. Returns how many.
int readFaultCodes(String *codes, int max);

// The vehicle's VIN, or "" when it does not answer with a full one.
String readVin();

}  // namespace obd
