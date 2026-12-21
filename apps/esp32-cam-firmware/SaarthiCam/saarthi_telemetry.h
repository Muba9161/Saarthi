#pragma once
#include <Arduino.h>

#include "saarthi_obd.h"

/*
 * Reporting to Saarthi: engine readings through the device gateway, and the
 * heartbeat that keeps the unit "online" while the car is parked.
 *
 * Readings carry no location — this unit has no GPS, and the driver's phone
 * keeps the vehicle's position. A reading without one never moves the map.
 */
namespace telemetry {

struct Report {
  obd::Readings readings;
  const String *faultCodes = nullptr;
  int faultCount = 0;
  String vin;  // "" when unknown
};

// True when Saarthi stored the reading.
bool send(const Report &report);

bool sendHeartbeat(bool cameraWorking);

}  // namespace telemetry
