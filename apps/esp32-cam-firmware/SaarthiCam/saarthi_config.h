#pragma once
/*
 * Per-unit settings (config.h) plus the firmware's own constants.
 * Every module includes this rather than config.h, so a missing config.h is
 * reported once, with instructions, instead of as a bare "file not found".
 */

#if __has_include("config.h")
#include "config.h"
#else
#error "SaarthiCam: copy config.example.h to config.h in the sketch folder and fill it in."
#endif

#define SAARTHI_FIRMWARE_VERSION "0.1.0"

// Engine readings: one frame every five seconds while the OBD adapter answers.
#define SAARTHI_TELEMETRY_INTERVAL_MS 5000
// Device heartbeat. Saarthi allows four a minute.
#define SAARTHI_HEARTBEAT_INTERVAL_MS 30000
// Stored fault codes change rarely and take the adapter a while to read.
#define SAARTHI_FAULT_CODE_INTERVAL_MS 60000

// Video frames per second sent to the bridge. Each 320x240 frame is ~10 KB, so
// six a second is roughly 200 MB an hour of the hotspot's data.
#define SAARTHI_VIDEO_MAX_FPS 6
// Saarthi ends a stream session not heard from for two minutes.
#define SAARTHI_STREAM_KEEPALIVE_MS 45000
