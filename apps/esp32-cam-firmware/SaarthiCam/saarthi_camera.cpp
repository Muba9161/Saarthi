#include "saarthi_camera.h"

#include "esp_camera.h"
#include "img_converters.h"

namespace camera {

namespace {

bool ready = false;
bool sensorEncodesJpeg = false;
camera_fb_t *heldFrame = nullptr;
uint8_t *softwareJpeg = nullptr;

// Quality for frames compressed here (0-100). Lower is smaller and faster.
constexpr uint8_t kSoftwareJpegQuality = 60;
// Quality for sensors that encode themselves (0-63, lower is better).
constexpr int kSensorJpegQuality = 12;
// The ESP32-CAM's flash LED. Held off: the camera must never light the cab.
constexpr int kFlashLedPin = 4;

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

}  // namespace

bool begin() {
  pinMode(kFlashLedPin, OUTPUT);
  digitalWrite(kFlashLedPin, LOW);

  camera_config_t config = aiThinkerConfig();
  esp_err_t err = esp_camera_init(&config);
  if (err == ESP_OK) {
    sensorEncodesJpeg = true;
  } else if (err == ESP_ERR_NOT_SUPPORTED) {
    // No JPEG on this sensor. Raw frames are ten times the size, so the
    // resolution comes down to what the ESP32 can move and compress.
    config.pixel_format = PIXFORMAT_RGB565;
    config.frame_size = FRAMESIZE_QVGA;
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
  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb) return false;

  if (sensorEncodesJpeg) {
    heldFrame = fb;
    frame.data = fb->buf;
    frame.length = fb->len;
    return true;
  }

  size_t length = 0;
  const bool converted = frame2jpg(fb, kSoftwareJpegQuality, &softwareJpeg, &length);
  esp_camera_fb_return(fb);
  if (!converted) {
    softwareJpeg = nullptr;
    return false;
  }
  frame.data = softwareJpeg;
  frame.length = length;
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

}  // namespace camera
