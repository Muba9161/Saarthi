#include "saarthi_api.h"

#include <HTTPClient.h>
#include <NetworkClientSecure.h>
#include <WiFi.h>
#include <esp_heap_caps.h>
#include <mbedtls/platform.h>
#include <sys/time.h>
#include <time.h>

#include "saarthi_config.h"

namespace saarthi {

namespace {
// Any clock before this has not been set: the ESP32 boots at 1970.
constexpr time_t kEarliestPlausibleTime = 1735689600;  // 2025-01-01

void *psramFirstCalloc(size_t count, size_t size) {
  void *memory = heap_caps_calloc(count, size, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
  return memory ? memory : heap_caps_calloc(count, size, MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT);
}
}  // namespace

void keepTlsInPsram() {
  // This ESP32 build allocates TLS from internal RAM only. The ESP32's crypto
  // accelerators read their operands through the CPU, so PSRAM is safe here.
  if (psramFound()) mbedtls_platform_set_calloc_free(psramFirstCalloc, heap_caps_free);
}

bool clockIsSet() {
  return time(nullptr) > kEarliestPlausibleTime;
}

bool syncClock(uint32_t timeoutMs) {
  static bool requested = false;
  if (!requested) {
    configTime(0, 0, "pool.ntp.org", "time.google.com", "time.cloudflare.com");
    requested = true;
  }
  const uint32_t start = millis();
  while (!clockIsSet() && millis() - start < timeoutMs) delay(200);
  return clockIsSet();
}

uint64_t epochMillis() {
  struct timeval now;
  gettimeofday(&now, nullptr);
  return static_cast<uint64_t>(now.tv_sec) * 1000ULL + now.tv_usec / 1000;
}

String isoNow() {
  struct timeval now;
  gettimeofday(&now, nullptr);
  struct tm utc;
  gmtime_r(&now.tv_sec, &utc);
  char text[32];
  const size_t length = strftime(text, sizeof(text), "%Y-%m-%dT%H:%M:%S", &utc);
  snprintf(text + length, sizeof(text) - length, ".%03ldZ", static_cast<long>(now.tv_usec / 1000));
  return String(text);
}

HttpResult postJson(const String &path, const String &body, uint16_t timeoutMs) {
  HttpResult result;
  if (WiFi.status() != WL_CONNECTED) return result;

  const String url = String(SAARTHI_API_URL) + path;
  // Declared before the HTTPClient, so it outlives it.
  NetworkClientSecure secure;
  HTTPClient http;
  bool begun;
  if (url.startsWith("https://")) {
#ifdef SAARTHI_ROOT_CA
    secure.setCACert(SAARTHI_ROOT_CA);
    // HTTPClient's timeouts end at the TCP connect. A TLS handshake stalled on
    // a weak hotspot would otherwise hold the caller for the library's default
    // of two minutes — long enough, on the main loop, to let the camera
    // session lapse.
    secure.setHandshakeTimeout((timeoutMs + 999) / 1000);
    begun = http.begin(secure, url);
#else
    Serial.println("[api] An https:// address needs SAARTHI_ROOT_CA in config.h.");
    return result;
#endif
  } else {
    begun = http.begin(url);
  }
  if (!begun) return result;

  http.setConnectTimeout(timeoutMs);
  http.setTimeout(timeoutMs);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-id", SAARTHI_DEVICE_ID);
  http.addHeader("x-device-secret", SAARTHI_DEVICE_SECRET);

  result.status = http.POST(body);
  if (result.status > 0) result.body = http.getString();
  http.end();
  return result;
}

bool parseUrl(const String &url, Url &out) {
  const int schemeEnd = url.indexOf("://");
  if (schemeEnd < 0) return false;
  const String scheme = url.substring(0, schemeEnd);
  if (scheme != "http" && scheme != "https") return false;
  out.tls = scheme == "https";

  const int hostStart = schemeEnd + 3;
  int pathStart = url.indexOf('/', hostStart);
  if (pathStart < 0) pathStart = url.length();
  const String hostAndPort = url.substring(hostStart, pathStart);

  const int colon = hostAndPort.indexOf(':');
  if (colon >= 0) {
    out.host = hostAndPort.substring(0, colon);
    out.port = static_cast<uint16_t>(hostAndPort.substring(colon + 1).toInt());
  } else {
    out.host = hostAndPort;
    out.port = out.tls ? 443 : 80;
  }

  out.path = url.substring(pathStart);
  if (out.path.isEmpty()) out.path = "/";
  return out.host.length() > 0 && out.port > 0;
}

String jsonString(const String &json, const char *key) {
  const String needle = String("\"") + key + "\":\"";
  const int start = json.indexOf(needle);
  if (start < 0) return String();

  String value;
  for (int i = start + needle.length(); i < static_cast<int>(json.length()); ++i) {
    const char c = json[i];
    if (c == '"') return value;
    // Saarthi's tickets, ids and URLs need no more than \" \\ and \/.
    if (c == '\\' && i + 1 < static_cast<int>(json.length())) {
      value += json[++i];
      continue;
    }
    value += c;
  }
  return String();  // unterminated
}

}  // namespace saarthi
