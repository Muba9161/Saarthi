import { describe, expect, it } from 'vitest';
import { BASELINE_WINDOW_MS, FrameClock, MAX_SMOOTHING_MS } from './frame-clock';

/** Stamps for frames given as [arrivedAt, capturedAtMs]. */
const stampAll = (frames: [number, number | null][]): number[] => {
  const clock = new FrameClock();
  return frames.map(([arrivedAt, capturedAt]) => clock.stamp(arrivedAt, capturedAt));
};

describe('FrameClock', () => {
  it('paces frames by when they were captured, not by when they arrived', () => {
    // Captured every 100 ms; the second and third were held up in the uplink
    // and arrived together with the fourth.
    const stamps = stampAll([
      [1_050, 0],
      [1_290, 100],
      [1_291, 200],
      [1_350, 300],
    ]);

    expect(stamps).toEqual([0, 100, 200, 300]);
  });

  it('stamps on arrival when the camera does not say when it captured', () => {
    expect(
      stampAll([
        [5_000, null],
        [5_180, null],
        [5_420, null],
      ]),
    ).toEqual([0, 180, 420]);
  });

  it('lets a stall show as a pause rather than delaying everything after it', () => {
    // Captured every 100 ms, normally 50 ms in transit. A two-second stall
    // delivers frames 1-20 in one burst just after t = 2,100; frame 21 is on time.
    const frames: [number, number][] = [[50, 0]];
    for (let i = 1; i <= 20; i++) frames.push([2_100 + i, i * 100]);
    frames.push([2_150, 2_100]);
    const stamps = stampAll(frames);

    // The first frame arrived at 50, which is timestamp 0. No frame plays more
    // than MAX_SMOOTHING_MS behind its arrival…
    for (const [index, [arrivedAt]] of frames.entries()) {
      expect(arrivedAt - 50 - (stamps[index] ?? 0)).toBeLessThanOrEqual(MAX_SMOOTHING_MS);
    }
    // …so once the backlog is through, the picture is live again.
    expect(stamps.at(-1)).toBe(2_100);
    expect([...stamps].sort((a, b) => a - b)).toEqual(stamps);
  });

  it('only ever moves forward, by at least a millisecond', () => {
    expect(
      stampAll([
        [0, 500],
        [0.2, 500],
        [0.4, 499],
        [1, null],
      ]),
    ).toEqual([0, 1, 2, 3]);
  });

  it('forgets a fast delivery once it is older than the baseline window', () => {
    const clock = new FrameClock();
    clock.stamp(0, 0); // 0 ms in transit
    // From now on the path takes 300 ms. Within the window each frame counts
    // as late; once the fast frame has aged out, frames are on time again.
    const later = BASELINE_WINDOW_MS + 1_000;
    const first = clock.stamp(later + 300, later);
    const next = clock.stamp(later + 400, later + 100);

    expect(first).toBe(later + 300);
    expect(next - first).toBe(100);
  });

  it('matches a plain sliding-window minimum on uneven input', () => {
    // Reference: the same rule with the window searched in full every frame.
    const reference = (frames: [number, number][]): number[] => {
      const seen: [number, number][] = [];
      let origin: number | null = null;
      let last = -1;
      return frames.map(([arrivedAt, capturedAt]) => {
        seen.push([arrivedAt, arrivedAt - capturedAt]);
        const recent = seen.filter(([at]) => at >= arrivedAt - BASELINE_WINDOW_MS);
        const fastest = Math.min(...recent.map(([, transit]) => transit));
        const at = Math.max(capturedAt + fastest, arrivedAt - MAX_SMOOTHING_MS);
        origin ??= at;
        last = Math.max(Math.round(at - origin), last + 1);
        return last;
      });
    };
    let seed = 7;
    const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const frames: [number, number][] = [];
    let arrivedAt = 0;
    for (let i = 0; i < 2_000; i++) {
      arrivedAt += 20 + random() * 400;
      frames.push([arrivedAt, arrivedAt - 50 - random() * 600]);
    }

    expect(stampAll(frames)).toEqual(reference(frames));
  });

  it('keeps up with a flood of frames without failing', () => {
    const clock = new FrameClock();
    // 200,000 frames inside one window, every transit faster than the last
    // but one: the worst case for the window's bookkeeping.
    let last = -1;
    for (let i = 0; i < 200_000; i++) {
      last = clock.stamp(i * 0.01, i * 0.01 + (i % 2 === 0 ? i : -i));
    }
    expect(last).toBeGreaterThan(0);
  });
});
