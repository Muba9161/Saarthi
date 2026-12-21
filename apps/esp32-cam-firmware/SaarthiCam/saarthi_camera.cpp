#include "saarthi_camera.h"

#include <esp_heap_caps.h>
#include <freertos/queue.h>

#include "esp_camera.h"
#include "img_converters.h"
#include "saarthi_config.h"

namespace camera {

namespace {

// A compressed frame on its way from the encoder task to the stream.
struct Encoded {
  uint8_t *data;  // from frame2jpg (malloc); nullptr when compression failed
  size_t length;
  uint32_t capturedAtMs;
};

enum class Encoder : uint8_t { NotStarted, Running, InTurn };

bool ready = false;
bool sensorEncodesJpeg = false;
camera_fb_t *heldFrame = nullptr;
uint8_t *softwareJpeg = nullptr;

Encoder encoder = Encoder::NotStarted;
TaskHandle_t encoderTask = nullptr;
QueueHandle_t encodedFrames = nullptr;
bool frameRequested = false;

// Compression time, summed by whichever task compresses; read by the stream's stats.
portMUX_TYPE statsLock = portMUX_INITIALIZER_UNLOCKED;
uint32_t encodeMsTotal = 0;
uint32_t encodeCount = 0;

// Quality for frames compressed here (0-100). Lower is smaller and faster.
constexpr uint8_t kSoftwareJpegQuality = 35;
// Quality for sensors that encode themselves (0-63, lower is better).
constexpr int kSensorJpegQuality = 12;
// The ESP32-CAM's flash LED. Held off: the camera must never light the cab.
constexpr int kFlashLedPin = 4;

// The encoder task's stack, from internal RAM (the only place a stack may
// live). It starts only if this much internal RAM would still be free after
// it, because Wi-Fi drops packets and TLS fails when internal RAM runs out;
// otherwise frames are compressed in turn, as they always were.
// (frame2jpg's deepest frame is ~1.2 KB; the stream's stats line reports how
// much of this stays unused.)
constexpr uint32_t kEncoderStackBytes = 4096;
constexpr size_t kInternalReserveBytes = 12288;
// A frame compressed ahead but not sent within this long (the stream stopped
// and restarted, say) is too old to show as live.
constexpr uint32_t kMaxPrefetchAgeMs = 500;
constexpr TickType_t kEncodeWait = pdMS_TO_TICKS(1000);

// AI Thinker ESP32-CAM wiring.
camera_config_t aiThinkerConfig() {
  camera_config_t config = {};
  config.pin_pwdn = 32;
  config.pin_reset = -1;
  config.pin_xclk = 0;
  config.pin_sccb_sda = 26;
  config.pin_sccb_scl = 27;
  config.pin_d7 = 35;
  config.pin_d6 = 34;
  config.pin_d5 = 39;
  config.pin_d4 = 36;
  config.pin_d3 = 21;
  config.pin_d2 = 19;
  config.pin_d1 = 18;
  config.pin_d0 = 5;
  config.pin_vsync = 25;
  config.pin_href = 23;
  config.pin_pclk = 22;
  config.xclk_freq_hz = 20000000;
  config.ledc_timer = LEDC_TIMER_0;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.pixel_format = PIXFORMAT_JPEG;
  config.frame_size = FRAMESIZE_VGA;
  config.jpeg_quality = kSensorJpegQuality;
  // Two buffers: the sensor fills one while the other is being sent, and the
  // stream always gets the newest frame rather than a queued old one.
  config.fb_count = 2;
  config.fb_location = CAMERA_FB_IN_PSRAM;
  config.grab_mode = CAMERA_GRAB_LATEST;
  if (!psramFound()) {
    config.frame_size = FRAMESIZE_QVGA;
    config.fb_count = 1;
    config.fb_location = CAMERA_FB_IN_DRAM;
    config.grab_mode = CAMERA_GRAB_WHEN_EMPTY;
  }
  return config;
}

// The driver stamps each frame (esp_timer, the clock millis() reads) as the
// sensor starts sending it.
uint32_t capturedAt(const camera_fb_t *fb) {
  const uint64_t ms = static_cast<uint64_t>(fb->timestamp.tv_sec) * 1000 + fb->timestamp.tv_usec / 1000;
  return ms > 0 ? static_cast<uint32_t>(ms) : millis();
}

// Grab the newest raw frame and compress it. Runs on whichever task compresses.
Encoded encodeNewest() {
  Encoded out = {nullptr, 0, 0};
  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb) return out;
  out.capturedAtMs = capturedAt(fb);

  const uint32_t started = millis();
  if (!frame2jpg(fb, kSoftwareJpegQuality, &out.data, &out.length)) out.data = nullptr;
  esp_camera_fb_return(fb);

  const uint32_t took = millis() - started;
  portENTER_CRITICAL(&statsLock);
  encodeMsTotal += took;
  ++encodeCount;
  portEXIT_CRITICAL(&statsLock);
  return out;
}

// Compresses one frame per request, so it only ever runs one frame ahead.
void encoderLoop(void *) {
  for (;;) {
    ulTaskNotifyTake(pdTRUE, portMAX_DELAY);
    const Encoded frame = encodeNewest();
    xQueueSend(encodedFrames, &frame, portMAX_DELAY);
    // When uploads are quick the next request is already waiting, and this
    // task would never let core 0's idle task run: the task watchdog then
    // restarts the board. One tick is enough.
    vTaskDelay(1);
  }
}

void startEncoder() {
  const size_t internalFree = heap_caps_get_free_size(MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT);
  if (internalFree < kEncoderStackBytes + kInternalReserveBytes) {
    Serial.printf("[camera] %u B internal RAM free: compressing in turn (compressing ahead needs %u)\n",
                  static_cast<unsigned>(internalFree),
                  static_cast<unsigned>(kEncoderStackBytes + kInternalReserveBytes));
    encoder = Encoder::InTurn;
    return;
  }
  encodedFrames = xQueueCreate(1, sizeof(Encoded));
  // Core 0, beside Wi-Fi and Bluetooth, which outrank it: the upload runs on
  // core 1, so compressing and uploading truly overlap.
  if (!encodedFrames ||
      xTaskCreatePinnedToCore(encoderLoop, "saarthi-jpeg", kEncoderStackBytes, nullptr, 1,
                              &encoderTask, 0) != pdPASS) {
    Serial.println("[camera] Could not start the encoder task: compressing in turn");
    encoder = Encoder::InTurn;
    return;
  }
  encoder = Encoder::Running;
  Serial.println("[camera] Compressing one frame ahead on core 0");
}

void requestFrame() {
  if (frameRequested) return;
  frameRequested = true;
  xTaskNotifyGive(encoderTask);
}

bool takeSoftwareFrame(Frame &frame) {
  Encoded encoded = {nullptr, 0, 0};
  if (encoder == Encoder::Running) {
    for (int attempt = 0; attempt < 2; ++attempt) {
      requestFrame();
      if (xQueueReceive(encodedFrames, &encoded, kEncodeWait) != pdTRUE) return false;
      frameRequested = false;
      // A frame prefetched before a pause in streaming is history, not live.
      if (encoded.data && millis() - encoded.capturedAtMs > kMaxPrefetchAgeMs && attempt == 0) {
        free(encoded.data);
        encoded.data = nullptr;
        continue;
      }
      break;
    }
    // Start on the next frame now, while this one uploads.
    requestFrame();
  } else {
    encoded = encodeNewest();
  }

  if (!encoded.data) return false;
  softwareJpeg = encoded.data;
  frame.data = encoded.data;
  frame.length = encoded.length;
  frame.capturedAtMs = encoded.capturedAtMs;
  return true;
}

}  // namespace

bool begin() {
  pinMode(kFlashLedPin, OUTPUT);
  digitalWrite(kFlashLedPin, LOW);

  camera_config_t config = aiThinkerConfig();
  esp_err_t err = esp_camera_init(&config);
  if (err == ESP_OK) {
    sensorEncodesJpeg = true;
  } else if (err == ESP_ERR_NOT_SUPPORTED) {
    // No JPEG on this sensor. Raw frames are ten times the size and every one
    // is compressed here, so the picture is kept small (SAARTHI_SOFTWARE_JPEG_FRAME_SIZE).
    config.pixel_format = PIXFORMAT_RGB565;
    config.frame_size = SAARTHI_SOFTWARE_JPEG_FRAME_SIZE;
    // At 20 MHz the GC2145 delivers its pixels faster than the ESP32 stores
    // them while Wi-Fi and Bluetooth are busy, and every frame arrives short
    // ("cam_hal: FB-SIZE"). 10 MHz still gives more frames than are sent.
    config.xclk_freq_hz = 10000000;
    err = esp_camera_init(&config);
  }
  if (err != ESP_OK) {
    Serial.printf("[camera] Init failed: 0x%x\n", err);
    return false;
  }

  sensor_t *sensor = esp_camera_sensor_get();
  // The GC2145 on these boards comes out mirrored left-to-right.
  if (sensor->id.PID == GC2145_PID) sensor->set_hmirror(sensor, !sensor->status.hmirror);

  const camera_sensor_info_t *info = esp_camera_sensor_get_info(&sensor->id);
  Serial.printf("[camera] %s, %s\n", info ? info->name : "unknown sensor",
                sensorEncodesJpeg ? "JPEG from the sensor" : "RGB565 compressed in software");
  ready = true;
  return true;
}

bool isReady() {
  return ready;
}

bool capture(Frame &frame) {
  if (!ready) return false;

  if (!sensorEncodesJpeg) {
    // Started on first use, when Wi-Fi, Bluetooth and TLS have taken their share.
    if (encoder == Encoder::NotStarted) startEncoder();
    return takeSoftwareFrame(frame);
  }

  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb) return false;
  heldFrame = fb;
  frame.data = fb->buf;
  frame.length = fb->len;
  frame.capturedAtMs = capturedAt(fb);
  return true;
}

void release() {
  if (heldFrame) {
    esp_camera_fb_return(heldFrame);
    heldFrame = nullptr;
  }
  if (softwareJpeg) {
    free(softwareJpeg);
    softwareJpeg = nullptr;
  }
}

uint32_t encoderStackUnused() {
  return encoderTask ? static_cast<uint32_t>(uxTaskGetStackHighWaterMark(encoderTask)) : 0;
}

uint32_t takeAverageEncodeMs() {
  portENTER_CRITICAL(&statsLock);
  const uint32_t average = encodeCount > 0 ? encodeMsTotal / encodeCount : 0;
  encodeMsTotal = 0;
  encodeCount = 0;
  portEXIT_CRITICAL(&statsLock);
  return average;
}

}  // namespace camera
