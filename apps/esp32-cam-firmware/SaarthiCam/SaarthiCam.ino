/*
 * SaarthiCam — an AI Thinker ESP32-CAM as a Saarthi in-cab unit.
 *
 *   Camera  → live video through the Saarthi video bridge.
 *   OBD     → the car's Bluetooth ELM327 adapter, read here instead of on the
 *             driver's phone, and sent to Saarthi as engine telemetry.
 *   GPS     → none. The driver's phone keeps reporting the vehicle's position.
 *
 * Registered in Saarthi as hardware family "ESP32-CAM", which takes the
 * vehicle's camera slot and leaves the position slot to the phone.
 *
 * Board: "AI Thinker ESP32-CAM". Settings: copy config.example.h to config.h.
 */

#include <WiFi.h>
#include <esp_heap_caps.h>
#include <esp_rom_sys.h>

#include "saarthi_api.h"
#include "saarthi_camera.h"
#include "saarthi_config.h"
#include "saarthi_obd.h"
#include "saarthi_stream.h"
#include "saarthi_telemetry.h"

namespace {

constexpr uint32_t kObdRetryMinMs = 30000;
constexpr uint32_t kObdRetryMaxMs = 180000;
// Many older vehicles never answer the VIN request; asked again only this often.
constexpr uint32_t kVinRetryMs = 300000;
constexpr int kMaxFaultCodes = 20;
constexpr size_t kPsramFromBytes = 64;

uint32_t lastHeartbeatAt = 0;
uint32_t lastReadingAt = 0;
uint32_t lastFaultCodesAt = 0;
uint32_t lastMemoryLogAt = 0;
uint32_t lastObdAttemptAt = 0;
uint32_t lastVinAttemptAt = 0;
uint32_t obdRetryMs = 0;  // 0: try straight away

String vin;
String faultCodes[kMaxFaultCodes];
int faultCount = 0;

// Internal RAM is what runs out first: Wi-Fi, Bluetooth and TLS all need it,
// and none of them can use the PSRAM the camera frames live in.
void logMemory(const char *stage) {
  Serial.printf("[mem] %s: internal %u free, largest block %u; PSRAM %u free; loop stack %u B unused\n",
                stage, heap_caps_get_free_size(MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT),
                heap_caps_get_largest_free_block(MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT),
                heap_caps_get_free_size(MALLOC_CAP_SPIRAM),
                static_cast<unsigned>(uxTaskGetStackHighWaterMark(nullptr)));
}

// Names the allocation that failed, which a crash backtrace does not. The ROM
// printf, because the failure may be inside the heap the Serial library uses.
void onAllocationFailed(size_t size, uint32_t caps, const char *function) {
  esp_rom_printf("[mem] %u bytes (caps 0x%x) refused in %s\n", static_cast<unsigned>(size),
                 static_cast<unsigned>(caps), function ? function : "?");
}

bool due(uint32_t lastAt, uint32_t intervalMs) {
  return lastAt == 0 || millis() - lastAt >= intervalMs;
}

void startWifi() {
  WiFi.mode(WIFI_STA);
  // Modem sleep stays on: the ESP32 requires it while Bluetooth is running.
  WiFi.setAutoReconnect(true);
  WiFi.begin(SAARTHI_WIFI_SSID, SAARTHI_WIFI_PASSWORD);
  Serial.printf("[wifi] Joining %s", SAARTHI_WIFI_SSID);
  const uint32_t start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 20000) {
    delay(500);
    Serial.print('.');
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("[wifi] Connected, %s, %d dBm\n", WiFi.localIP().toString().c_str(), WiFi.RSSI());
  } else {
    Serial.println("[wifi] Not connected yet; will keep trying");
  }
}

void serviceObd() {
  if (!obd::connected()) {
    if (!due(lastObdAttemptAt, obdRetryMs)) return;
    lastObdAttemptAt = millis();
    if (!obd::connect()) {
      // An adapter with the ignition off is not coming back in seconds, and
      // every search slows Wi-Fi while it runs.
      obdRetryMs = obdRetryMs == 0 ? kObdRetryMinMs : min(obdRetryMs * 2, kObdRetryMaxMs);
      return;
    }
    obdRetryMs = 0;
    vin = "";
    lastVinAttemptAt = 0;
    lastFaultCodesAt = 0;
  }

  // Cannot change while the adapter stays plugged in, so read once the vehicle
  // answers — which with the ignition off at connection is only later.
  if (vin.isEmpty() && obd::vehicleAnswering() && due(lastVinAttemptAt, kVinRetryMs)) {
    lastVinAttemptAt = millis();
    vin = obd::readVin();
    if (vin.length() > 0) Serial.printf("[obd] VIN %s\n", vin.c_str());
  }

  if (!due(lastReadingAt, SAARTHI_TELEMETRY_INTERVAL_MS)) return;
  lastReadingAt = millis();

  telemetry::Report report;
  if (!obd::readAll(report.readings)) {
    Serial.println("[obd] Adapter link lost");
    obd::disconnect();
    return;
  }
  if (due(lastFaultCodesAt, SAARTHI_FAULT_CODE_INTERVAL_MS)) {
    lastFaultCodesAt = millis();
    faultCount = obd::readFaultCodes(faultCodes, kMaxFaultCodes);
  }
  report.faultCodes = faultCodes;
  report.faultCount = faultCount;
  report.vin = vin;

  if (WiFi.status() == WL_CONNECTED && telemetry::send(report)) {
    Serial.printf("[telemetry] Sent: %.0f rpm, %.0f C, %.1f V\n", report.readings.rpm,
                  report.readings.coolantTemperature, report.readings.batteryVoltage);
  }
}

}  // namespace

void setup() {
  Serial.begin(115200);
  Serial.printf("\nSaarthiCam %s, device %s, CPU %u MHz\n", SAARTHI_FIRMWARE_VERSION, SAARTHI_DEVICE_ID,
                static_cast<unsigned>(getCpuFrequencyMhz()));

  heap_caps_register_failed_alloc_callback(onAllocationFailed);
  // Camera, Wi-Fi, Bluetooth and TLS together need more internal RAM than the
  // ESP32 has (Bluetooth alone takes 83 KB). Ordinary allocations above
  // kPsramFromBytes, which are most of Bluetooth's, go to PSRAM instead; task
  // stacks and the drivers' DMA buffers still ask for internal RAM by name.
  if (psramFound()) heap_caps_malloc_extmem_enable(kPsramFromBytes);
  saarthi::keepTlsInPsram();
  logMemory("boot");
  if (!camera::begin()) Serial.println("[camera] Unavailable; engine data will still be sent");
  logMemory("camera");
  // Wi-Fi first: without Bluetooth the camera still streams.
  startWifi();
  logMemory("wifi");
  obd::begin();
  logMemory("bluetooth");
  if (WiFi.status() == WL_CONNECTED && !saarthi::syncClock(10000)) {
    Serial.println("[time] Clock not set yet; nothing is sent until it is");
  }
  stream::begin();
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    if (!saarthi::clockIsSet()) saarthi::syncClock(2000);
    if (saarthi::clockIsSet() && due(lastHeartbeatAt, SAARTHI_HEARTBEAT_INTERVAL_MS)) {
      lastHeartbeatAt = millis();
      telemetry::sendHeartbeat(camera::isReady());
    }
    stream::service();
  }

  serviceObd();
  if (due(lastMemoryLogAt, 60000)) {
    lastMemoryLogAt = millis();
    logMemory(stream::isStreaming() ? "streaming" : "running");
  }
  delay(50);
}
