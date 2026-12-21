#pragma once
#include <Arduino.h>

/*
 * Talking to the Saarthi API as this device.
 *
 * Every request carries the device identifier and secret in the
 * `x-device-id` / `x-device-secret` headers — the form Saarthi accepts from
 * embedded firmware. Saarthi works out which vehicle the unit is fitted to from
 * its own records; nothing here names a vehicle.
 */
namespace saarthi {

struct HttpResult {
  int status = -1;  // HTTP status, or negative when no answer arrived
  String body;
};

struct Url {
  bool tls = false;
  String host;
  uint16_t port = 0;
  String path;  // "/" when the URL has none
};

// Puts TLS's buffers (tens of KB per connection) in PSRAM. The ESP32's
// internal RAM cannot hold them beside the camera, Wi-Fi and Bluetooth. Call
// once, before the first https:// request.
void keepTlsInPsram();

// Set the clock from NTP. Saarthi rejects readings dated far from its own
// clock, so nothing is sent until this has succeeded.
bool syncClock(uint32_t timeoutMs);
bool clockIsSet();
uint64_t epochMillis();
String isoNow();  // 2026-12-21T10:00:00.000Z

// POST a JSON body to SAARTHI_API_URL + path.
HttpResult postJson(const String &path, const String &body, uint16_t timeoutMs = 8000);

bool parseUrl(const String &url, Url &out);

// The value of a string field in one of Saarthi's flat JSON answers, or "".
String jsonString(const String &json, const char *key);

}  // namespace saarthi
