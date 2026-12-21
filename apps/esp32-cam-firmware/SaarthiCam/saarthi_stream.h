#pragma once
#include <Arduino.h>

/*
 * Live video, on a task of its own so engine readings never wait on it.
 *
 *   1. Ask Saarthi for a publish ticket (one stream session, one camera).
 *   2. Open one long HTTP POST to the video bridge and send JPEG frames down
 *      it as they are captured.
 *   3. Tell Saarthi the session is alive every 45 seconds — from the main
 *      loop (service()), so the video never pauses for it.
 *
 * The bridge turns the frames into a WebRTC stream that Saarthi's live view
 * already plays. If anything breaks, the session is closed and a fresh ticket
 * is asked for — tickets are single-use and short-lived by design.
 */
namespace stream {

void begin();
bool isStreaming();

// Keeps the live session alive with Saarthi. Call from loop(); returns at once
// unless a keepalive is due.
void service();

}  // namespace stream
