/**
 * When each frame is shown, in ms from the first frame.
 *
 * These become the stream's timestamps, which is what a viewer's browser paces
 * playback by. Stamping a frame when it reaches the bridge, as the bridge used
 * to, copies the hotspot's unevenness into the video: frames held up in the
 * phone's uplink arrive in a clump and play in a clump. A frame that says when
 * the camera captured it is stamped with that instead, so the browser can play
 * the frames as evenly as they were taken.
 *
 * Even pacing costs delay: the browser holds early frames back until the late
 * ones would have been due. That wait is capped at MAX_SMOOTHING_MS. A frame
 * later than that (after the hotspot stalled, say) is stamped as if only that
 * late, so a stall plays as a brief pause and the picture returns to live,
 * rather than every later frame being shown that much behind.
 */

/** The most lateness smoothed out; beyond it the video skips ahead instead. */
export const MAX_SMOOTHING_MS = 250;

/**
 * How long the fastest frame recently delivered counts as "on time". A path
 * that has become slower for good then stops counting as late after this long.
 */
export const BASELINE_WINDOW_MS = 10_000;

export class FrameClock {
  private origin: number | null = null;
  private last = -1;
  /**
   * The recent transits that could still be the window's fastest, oldest
   * first and rising: a transit with a faster one after it never can be, so it
   * is dropped. The front is the minimum. Constant work per frame however fast
   * frames come.
   */
  private transits: { arrivedAt: number; transit: number }[] = [];
  private head = 0;

  /**
   * @param arrivedAt This host's monotonic clock (ms) when the frame was complete.
   * @param capturedAtMs The camera's clock (ms) at capture, or null if unknown.
   * @returns Milliseconds from the first frame, always above the last one returned.
   */
  stamp(arrivedAt: number, capturedAtMs: number | null): number {
    let at = arrivedAt;
    if (capturedAtMs !== null) {
      // Includes the unknown offset between the two clocks, which is constant,
      // so the smallest recent value marks a frame that was not held up.
      const transit = arrivedAt - capturedAtMs;
      const fastest = this.fastestTransit(arrivedAt, transit);
      at = Math.max(capturedAtMs + fastest, arrivedAt - MAX_SMOOTHING_MS);
    }

    this.origin ??= at;
    // H.264 and WebRTC need timestamps that only rise.
    const timestamp = Math.max(Math.round(at - this.origin), this.last + 1);
    this.last = timestamp;
    return timestamp;
  }

  /** The smallest transit among frames that arrived within the baseline window. */
  private fastestTransit(arrivedAt: number, transit: number): number {
    while (
      this.transits.length > this.head &&
      (this.transits.at(-1)?.transit ?? -Infinity) >= transit
    ) {
      this.transits.pop();
    }
    this.transits.push({ arrivedAt, transit });
    while ((this.transits[this.head]?.arrivedAt ?? arrivedAt) < arrivedAt - BASELINE_WINDOW_MS) {
      this.head += 1;
    }
    // Drop the expired front now and then, rather than shifting every frame.
    if (this.head > 1024 && this.head * 2 > this.transits.length) {
      this.transits = this.transits.slice(this.head);
      this.head = 0;
    }
    return this.transits[this.head]?.transit ?? transit;
  }
}
