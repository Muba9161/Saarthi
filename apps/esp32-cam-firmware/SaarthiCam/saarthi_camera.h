#pragma once
#include <Arduino.h>

/*
 * The camera, as a source of JPEG frames.
 *
 * Sensors that encode JPEG themselves (OV2640, OV3660, OV5640) are used that
 * way. Sensors that cannot (the GC2145 fitted to many ESP32-CAM clones) deliver
 * raw RGB565, compressed here in software — slower, but the bridge receives
 * JPEG either way. Where memory allows, software compression runs on a task of
 * its own, one frame ahead, so the next frame is being compressed while the
 * last one uploads.
 */
namespace camera {

struct Frame {
  const uint8_t *data = nullptr;
  size_t length = 0;
  // This board's clock (ms since boot) when the sensor began the frame.
  uint32_t capturedAtMs = 0;
};

bool begin();
bool isReady();

// The newest JPEG frame. Valid until release(); call release() before the next capture.
bool capture(Frame &frame);
void release();

// Average milliseconds spent compressing each frame since the last call (0 if none were).
uint32_t takeAverageEncodeMs();

// Bytes of the encoder task's stack never used so far (0 when compressing in turn).
uint32_t encoderStackUnused();

}  // namespace camera
