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

#define SAARTHI_FIRMWARE_VERSION "0.2.0"

// Engine readings: one frame every five seconds while the OBD adapter answers.
#define SAARTHI_TELEMETRY_INTERVAL_MS 5000
// Device heartbeat. Saarthi allows four a minute.
#define SAARTHI_HEARTBEAT_INTERVAL_MS 30000
// Stored fault codes change rarely and take the adapter a while to read.
#define SAARTHI_FAULT_CODE_INTERVAL_MS 60000

// The most video frames per second sent to the bridge. A GC2145's 240x176
// frames are ~2-3 KB, so ten a second is at most ~100 MB an hour of the
// hotspot's data; an OV2640's 640x480 frames are ~15-25 KB, up to ~900 MB.
#define SAARTHI_VIDEO_MAX_FPS 10
// Picture size for sensors without JPEG (GC2145), whose frames are compressed
// here: 240x176 compresses in roughly half the time of 320x240 (FRAMESIZE_QVGA),
// for a smoother but less detailed picture.
#define SAARTHI_SOFTWARE_JPEG_FRAME_SIZE FRAMESIZE_HQVGA
// Saarthi ends a stream session not heard from for two minutes. Sent from the
// main loop, which an OBD search can hold for up to a minute, so well inside it.
#define SAARTHI_STREAM_KEEPALIVE_MS 30000
