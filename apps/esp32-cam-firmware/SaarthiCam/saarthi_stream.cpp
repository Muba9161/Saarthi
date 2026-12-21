#include "saarthi_stream.h"

#include <NetworkClientSecure.h>
#include <WiFi.h>
#include <esp_heap_caps.h>

#include "saarthi_api.h"
#include "saarthi_camera.h"
#include "saarthi_config.h"

namespace stream {

namespace {

struct Ticket {
  String sessionId;
  String cameraId;
  String token;
};

volatile bool streaming = false;

// The session being streamed, kept alive from the main loop (service()) so the
// video never waits on that request: each one is a fresh TLS connection over
// the hotspot, which froze the picture for a second or more every 45 s.
// Written by the video task, read by the main loop, so behind a mutex.
SemaphoreHandle_t sessionLock = nullptr;
String liveSessionId;
bool endedBySaarthi = false;
volatile uint32_t lastKeepAliveAt = 0;

void setLiveSession(const String &sessionId) {
  xSemaphoreTake(sessionLock, portMAX_DELAY);
  liveSessionId = sessionId;
  endedBySaarthi = false;
  xSemaphoreGive(sessionLock);
}

bool sessionEndedBySaarthi() {
  xSemaphoreTake(sessionLock, portMAX_DELAY);
  const bool ended = endedBySaarthi;
  xSemaphoreGive(sessionLock);
  return ended;
}

constexpr uint32_t kFrameIntervalMs = 1000 / SAARTHI_VIDEO_MAX_FPS;
constexpr uint32_t kRetryMinMs = 2000;
constexpr uint32_t kRetryMaxMs = 60000;
// Without a working gateway, asking again every few seconds only fills a log.
constexpr uint32_t kNotConfiguredRetryMs = 120000;

// The camera id is the path segment in front of /whip:
// http://gateway:8889/<cameraId>/whip
String cameraIdFrom(const String &ingestUrl) {
  const int whip = ingestUrl.lastIndexOf("/whip");
  if (whip <= 0) return String();
  const int start = ingestUrl.lastIndexOf('/', whip - 1);
  return start < 0 ? String() : ingestUrl.substring(start + 1, whip);
}

// 0 on success, otherwise how long to wait before asking again.
uint32_t requestTicket(Ticket &ticket) {
  const String body = String("{\"channel\":") + SAARTHI_CAMERA_CHANNEL + "}";
  const saarthi::HttpResult result = saarthi::postJson("/device-gateway/camera/publish-ticket", body);
  if (result.status < 200 || result.status >= 300) {
    Serial.printf("[video] No publish ticket (%d): %s\n", result.status, result.body.c_str());
    // A refusal (camera switched off, video not configured) will not change in seconds.
    return result.status >= 400 && result.status < 500 ? kNotConfiguredRetryMs : kRetryMinMs;
  }
  if (result.body.indexOf("\"simulated\":true") >= 0) {
    Serial.println("[video] Saarthi's video is simulated here; set VIDEO_PROVIDER=device on the server.");
    return kNotConfiguredRetryMs;
  }

  ticket.sessionId = saarthi::jsonString(result.body, "sessionId");
  ticket.token = saarthi::jsonString(result.body, "token");
  ticket.cameraId = cameraIdFrom(saarthi::jsonString(result.body, "ingestUrl"));
  if (ticket.sessionId.isEmpty() || ticket.token.isEmpty() || ticket.cameraId.isEmpty()) {
    Serial.println("[video] Publish ticket was incomplete");
    return kRetryMinMs;
  }
  return 0;
}

// False once Saarthi says the session is over (closed from the dashboard, or
// lapsed); a network hiccup is not that, and the stream carries on.
bool keepAlive(const String &sessionId) {
  const saarthi::HttpResult result =
      saarthi::postJson("/device-gateway/camera/sessions/" + sessionId + "/keepalive", "{}");
  if (result.status >= 400 && result.status < 500) {
    Serial.printf("[video] Session ended by Saarthi (%d)\n", result.status);
    return false;
  }
  return true;
}

void endSession(const Ticket &ticket) {
  saarthi::postJson("/device-gateway/camera/sessions/" + ticket.sessionId + "/end", "{}", 4000);
}

bool writeAll(NetworkClient &client, const uint8_t *data, size_t length) {
  return client.write(data, length) == length;
}

bool writeText(NetworkClient &client, const String &text) {
  return writeAll(client, reinterpret_cast<const uint8_t *>(text.c_str()), text.length());
}

// One frame as one chunk of the chunked request body (size in hex, the bytes,
// CRLF), in a single write: one TLS record and as few packets as the frame
// needs, where three writes cost three records and three small packets more.
//
// The capture time travels inside the frame, as a JPEG comment straight after
// the start-of-image marker, so the bridge can pace playback by when frames
// were taken rather than by when the hotspot delivered them. Every JPEG reader
// skips comments, so to anything else it is still an ordinary frame.
bool writeFrame(NetworkClient &client, const camera::Frame &frame) {
  static uint8_t *buffer = nullptr;
  static size_t capacity = 0;

  if (frame.length < 2 || frame.data[0] != 0xFF || frame.data[1] != 0xD8) return true;  // not a JPEG; skip it

  char comment[32];
  const int commentLength = snprintf(comment, sizeof(comment), "saarthi-capture-ms:%lu",
                                     static_cast<unsigned long>(frame.capturedAtMs));
  const size_t jpegLength = frame.length + 4 + commentLength;
  char header[12];
  const int headerLength = snprintf(header, sizeof(header), "%X\r\n", static_cast<unsigned>(jpegLength));
  const size_t total = headerLength + jpegLength + 2;

  if (total > capacity) {
    // Grows to the largest frame seen and stays; PSRAM, like the frames.
    uint8_t *grown = static_cast<uint8_t *>(heap_caps_realloc(buffer, total, MALLOC_CAP_SPIRAM));
    if (!grown) return false;
    buffer = grown;
    capacity = total;
  }

  uint8_t *at = buffer;
  memcpy(at, header, headerLength);
  at += headerLength;
  *at++ = 0xFF;  // start of image
  *at++ = 0xD8;
  *at++ = 0xFF;  // comment segment; its length counts its own two bytes
  *at++ = 0xFE;
  *at++ = static_cast<uint8_t>((commentLength + 2) >> 8);
  *at++ = static_cast<uint8_t>((commentLength + 2) & 0xFF);
  memcpy(at, comment, commentLength);
  at += commentLength;
  memcpy(at, frame.data + 2, frame.length - 2);
  at += frame.length - 2;
  *at++ = '\r';
  *at++ = '\n';
  return writeAll(client, buffer, total);
}

// The bridge only answers when it ends a stream, so an answer is a reason:
// its JSON body says why, e.g. {"ended":true,"reason":"The encoder stopped (exit 1)."}
void logBridgeAnswer(NetworkClient &client) {
  String statusLine = client.readStringUntil('\n');
  statusLine.trim();
  for (int i = 0; i < 32; ++i) {  // headers end at an empty line
    if (client.readStringUntil('\n').length() <= 1) break;
  }
  String body;
  const uint32_t until = millis() + 2000;
  while (body.length() < 300 && millis() < until && (client.connected() || client.available())) {
    if (client.available()) {
      body += static_cast<char>(client.read());
    } else {
      delay(10);
    }
  }
  // A reverse proxy may chunk the body; the JSON inside is what matters.
  const int start = body.indexOf('{');
  const int end = body.lastIndexOf('}');
  const String reason = start >= 0 && end > start ? body.substring(start, end + 1) : String();
  Serial.printf("[video] Bridge ended the stream: %s %s\n", statusLine.c_str(), reason.c_str());
}

// Sends frames until something stops it. True if at least one frame went out.
bool publish(const Ticket &ticket) {
  saarthi::Url bridge;
  if (!saarthi::parseUrl(SAARTHI_BRIDGE_URL, bridge)) {
    Serial.println("[video] SAARTHI_BRIDGE_URL is not a valid http(s) address");
    return false;
  }

  NetworkClient plain;
  NetworkClientSecure secure;
  NetworkClient &client = bridge.tls ? static_cast<NetworkClient &>(secure) : plain;
  if (bridge.tls) {
#ifdef SAARTHI_ROOT_CA
    secure.setCACert(SAARTHI_ROOT_CA);
    secure.setHandshakeTimeout(10);  // seconds; the library's default is two minutes
#else
    Serial.println("[video] An https:// bridge needs SAARTHI_ROOT_CA in config.h");
    return false;
#endif
  }

  if (!client.connect(bridge.host.c_str(), bridge.port, 8000)) {
    Serial.printf("[video] Bridge unreachable at %s:%u\n", bridge.host.c_str(), bridge.port);
    return false;
  }
  client.setNoDelay(true);
  client.setTimeout(5000);

  // A bridge behind a reverse proxy may sit under a path, e.g. /video-bridge.
  String base = bridge.path;
  if (base.endsWith("/")) base.remove(base.length() - 1);

  String request;
  request.reserve(512);
  request += "POST " + base + "/cameras/" + ticket.cameraId + "/ingest HTTP/1.1\r\n";
  request += "Host: " + bridge.host + ":" + bridge.port + "\r\n";
  request += "Authorization: Bearer " + ticket.token + "\r\n";
  request += "Content-Type: image/jpeg\r\n";
  request += "Transfer-Encoding: chunked\r\n";
  request += "Connection: close\r\n\r\n";
  if (!writeText(client, request)) {
    client.stop();
    return false;
  }

  Serial.printf("[video] Streaming camera %s\n", ticket.cameraId.c_str());
  lastKeepAliveAt = millis();
  setLiveSession(ticket.sessionId);
  streaming = true;
  bool sentAny = false;
  uint32_t lastFrameAt = 0;
  // Per 10 s: how many frames went out, how big, and where the time went.
  uint32_t frames = 0;
  uint32_t frameBytes = 0;
  uint32_t captureMs = 0;
  uint32_t uploadMs = 0;
  uint32_t statsFrom = millis();

  while (client.connected()) {
    if (client.available()) {
      logBridgeAnswer(client);
      break;
    }
    if (sessionEndedBySaarthi()) break;

    const uint32_t sinceLast = millis() - lastFrameAt;
    if (sinceLast < kFrameIntervalMs) {
      delay(kFrameIntervalMs - sinceLast);
      continue;
    }
    lastFrameAt = millis();

    camera::Frame frame;
    if (!camera::capture(frame)) {
      delay(50);
      continue;
    }
    const uint32_t capturedAt = millis();
    const size_t length = frame.length;
    const bool written = writeFrame(client, frame);
    camera::release();
    if (!written) {
      Serial.println("[video] Upload stalled; reconnecting");
      break;
    }
    sentAny = true;
    ++frames;
    frameBytes += length;
    captureMs += capturedAt - lastFrameAt;
    uploadMs += millis() - capturedAt;

    const uint32_t elapsed = millis() - statsFrom;
    if (elapsed >= 10000) {
      // capture: waiting for the frame; compress: the encoder's own time, which
      // overlaps the upload when compressing ahead.
      Serial.printf("[video] %.1f fps, %u B/frame, capture %u ms, compress %u ms, upload %u ms, signal %d dBm, stack %u B unused, encoder stack %u B unused\n",
                    frames * 1000.0f / elapsed, static_cast<unsigned>(frameBytes / frames),
                    static_cast<unsigned>(captureMs / frames),
                    static_cast<unsigned>(camera::takeAverageEncodeMs()),
                    static_cast<unsigned>(uploadMs / frames), WiFi.RSSI(),
                    static_cast<unsigned>(uxTaskGetStackHighWaterMark(nullptr)),
                    static_cast<unsigned>(camera::encoderStackUnused()));
      frames = 0;
      frameBytes = 0;
      captureMs = 0;
      uploadMs = 0;
      statsFrom = millis();
    }
  }

  if (frames > 0) {
    Serial.printf("[video] Last %u frames took %u ms (%u B/frame)\n", frames, millis() - statsFrom,
                  frameBytes / frames);
  }
  streaming = false;
  setLiveSession(String());
  if (client.connected()) writeText(client, "0\r\n\r\n");
  client.stop();
  return sentAny;
}

void videoTask(void *) {
  uint32_t retryMs = kRetryMinMs;
  for (;;) {
    if (WiFi.status() != WL_CONNECTED || !saarthi::clockIsSet() || !camera::isReady()) {
      delay(1000);
      continue;
    }

    Ticket ticket;
    const uint32_t wait = requestTicket(ticket);
    if (wait == 0) {
      const bool sentAny = publish(ticket);
      endSession(ticket);
      // A stream that ran resets the back-off; one that never started grows it.
      retryMs = sentAny ? kRetryMinMs : min(retryMs * 2, kRetryMaxMs);
      delay(retryMs);
      continue;
    }
    delay(max(wait, retryMs));
  }
}

}  // namespace

void begin() {
  sessionLock = xSemaphoreCreateMutex();
  // Its own task, so an OBD read or a telemetry upload never stalls video and a
  // slow upload never delays an engine reading. Pinned beside loop() on core 1,
  // away from the Wi-Fi and Bluetooth stacks on core 0.
  // 8 KB: measured on the board, the task's deepest use (TLS handshakes to
  // Saarthi and the bridge included) is ~5.2 KB now that frames are compressed
  // on the encoder task. The 4 KB this saves is what lets that task start.
  xTaskCreatePinnedToCore(videoTask, "saarthi-video", 8192, nullptr, 1, nullptr, 1);
}

bool isStreaming() {
  return streaming;
}

void service() {
  if (!streaming || millis() - lastKeepAliveAt < SAARTHI_STREAM_KEEPALIVE_MS) return;
  xSemaphoreTake(sessionLock, portMAX_DELAY);
  const String sessionId = liveSessionId;
  xSemaphoreGive(sessionLock);
  if (sessionId.isEmpty()) return;

  lastKeepAliveAt = millis();
  if (keepAlive(sessionId)) return;
  // Only if it is still the same stream: a refusal that arrives after the
  // stream has moved on to a new session says nothing about the new one.
  xSemaphoreTake(sessionLock, portMAX_DELAY);
  if (liveSessionId == sessionId) endedBySaarthi = true;
  xSemaphoreGive(sessionLock);
}

}  // namespace stream
