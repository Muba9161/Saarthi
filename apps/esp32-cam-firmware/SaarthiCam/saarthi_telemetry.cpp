#include "saarthi_telemetry.h"

#include <WiFi.h>

#include "saarthi_api.h"
#include "saarthi_config.h"

namespace telemetry {

namespace {

// Saarthi refuses a sequence it has already seen, as a replay, and stores it as
// a 32-bit integer (at most 2,147,483,647), so epoch milliseconds do not fit.
// Seconds since 2026-01-01 stay far below that for decades and still move past
// every reading sent before a reboot; the +1 covers two readings in one second.
constexpr uint64_t kSequenceEpochSeconds = 1767225600;  // 2026-01-01T00:00:00Z
uint32_t lastSequence = 0;

uint32_t nextSequence() {
  const uint64_t seconds = saarthi::epochMillis() / 1000;
  const uint32_t now =
      seconds > kSequenceEpochSeconds ? static_cast<uint32_t>(seconds - kSequenceEpochSeconds) : 0;
  lastSequence = now > lastSequence ? now : lastSequence + 1;
  return lastSequence;
}

class JsonObject {
 public:
  explicit JsonObject(String &out) : out_(out) { out_ += '{'; }
  ~JsonObject() { out_ += '}'; }

  // Unanswered readings stay NAN and are left out, never sent as zero.
  void number(const char *key, float value, uint8_t decimals) {
    if (isnan(value)) return;
    key_(key);
    out_ += String(value, static_cast<unsigned int>(decimals));
  }
  void integer(const char *key, int64_t value) {
    key_(key);
    char digits[24];
    snprintf(digits, sizeof(digits), "%lld", static_cast<long long>(value));
    out_ += digits;
  }
  // Only for values this firmware controls: ids, codes, ISO times, a VIN.
  void text(const char *key, const String &value) {
    key_(key);
    out_ += '"';
    out_ += value;
    out_ += '"';
  }
  void boolean(const char *key, bool value) {
    key_(key);
    out_ += value ? "true" : "false";
  }
  void open(const char *key) { key_(key); }
  void item() {
    if (!first_) out_ += ',';
    first_ = false;
  }

 private:
  void key_(const char *key) {
    item();
    out_ += '"';
    out_ += key;
    out_ += "\":";
  }

  String &out_;
  bool first_ = true;
};

bool hasAnyReading(const obd::Readings &r) {
  const float values[] = {r.rpm,       r.engineLoad,       r.coolantTemperature,
                          r.intakeTemperature, r.fuelLevel, r.fuelRate,
                          r.throttlePosition,  r.batteryVoltage, r.odometerKm};
  for (float value : values) {
    if (!isnan(value)) return true;
  }
  return false;
}

}  // namespace

bool send(const Report &report) {
  if (!saarthi::clockIsSet()) return false;
  if (!hasAnyReading(report.readings) && report.faultCount == 0) return false;

  const String recordedAt = saarthi::isoNow();
  const uint32_t sequence = nextSequence();
  const obd::Readings &r = report.readings;

  String body;
  body.reserve(640);
  {
    JsonObject envelope(body);
    envelope.text("deviceId", SAARTHI_DEVICE_ID);
    envelope.text("timestamp", recordedAt);
    envelope.integer("sequence", static_cast<int64_t>(sequence));
    envelope.open("payload");
    JsonObject payload(body);
    payload.text("recordedAt", recordedAt);
    {
      payload.open("vehicleData");
      JsonObject vehicle(body);
      vehicle.number("rpm", r.rpm, 0);
      vehicle.number("engineLoad", r.engineLoad, 1);
      vehicle.number("coolantTemperature", r.coolantTemperature, 0);
      vehicle.number("intakeTemperature", r.intakeTemperature, 0);
      vehicle.number("fuelLevel", r.fuelLevel, 1);
      vehicle.number("fuelRate", r.fuelRate, 2);
      vehicle.number("throttlePosition", r.throttlePosition, 1);
      vehicle.number("batteryVoltage", r.batteryVoltage, 1);
      vehicle.number("odometerKm", r.odometerKm, 1);
      if (report.vin.length() > 0) vehicle.text("vin", report.vin);
    }
    {
      payload.open("deviceHealth");
      JsonObject health(body);
      health.integer("signalStrength", WiFi.RSSI());  // dBm
      health.text("firmwareVersion", SAARTHI_FIRMWARE_VERSION);
    }
    if (report.faultCount > 0) {
      payload.open("diagnostics");
      body += '[';
      // Mode 03 returns stored codes, which the standard defines as confirmed.
      for (int i = 0; i < report.faultCount && i < 20; ++i) {
        if (i > 0) body += ',';
        JsonObject code(body);
        code.text("code", report.faultCodes[i]);
        code.boolean("confirmed", true);
      }
      body += ']';
    }
  }
  const saarthi::HttpResult result = saarthi::postJson("/device-gateway/telemetry", body);
  if (result.status < 200 || result.status >= 300) {
    Serial.printf("[telemetry] Refused (%d): %s\n", result.status, result.body.c_str());
    return false;
  }
  // A reading outside Saarthi's plausibility bounds is answered 200 too, with
  // nothing stored and the reasons in the body.
  if (result.body.indexOf("\"accepted\":0") >= 0) {
    Serial.printf("[telemetry] Saarthi stored nothing: %s\n", result.body.c_str());
    return false;
  }
  return true;
}

bool sendHeartbeat(bool cameraWorking) {
  String body;
  {
    JsonObject heartbeat(body);
    heartbeat.text("networkType", "WIFI");
    // This unit has no GPS; the driver's phone reports position.
    heartbeat.text("gpsStatus", "UNAVAILABLE");
    heartbeat.text("cameraStatus", cameraWorking ? "OK" : "UNAVAILABLE");
    heartbeat.text("appVersion", SAARTHI_FIRMWARE_VERSION);
    if (saarthi::clockIsSet()) heartbeat.text("deviceTime", saarthi::isoNow());
  }
  const saarthi::HttpResult result = saarthi::postJson("/device-gateway/heartbeat", body);
  if (result.status >= 200 && result.status < 300) return true;
  Serial.printf("[heartbeat] Refused (%d): %s\n", result.status, result.body.c_str());
  return false;
}

}  // namespace telemetry
