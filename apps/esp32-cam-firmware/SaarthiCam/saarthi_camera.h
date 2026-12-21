#pragma once
#include <Arduino.h>

/*
 * The camera, as a source of JPEG frames.
 *
 * Sensors that encode JPEG themselves (OV2640, OV3660, OV5640) are used that
 * way. Sensors that cannot (the GC2145 fitted to many ESP32-CAM clones) deliver
 * raw RGB565 at 320x240, compressed here in software — slower, but the bridge
 * receives JPEG either way.
 */
namespace camera {

struct Frame {
  const uint8_t *data = nullptr;
  size_t length = 0;
};

bool begin();
bool isReady();

// One JPEG frame. Valid until release(); call release() before the next capture.
bool capture(Frame &frame);
void release();

}  // namespace camera
