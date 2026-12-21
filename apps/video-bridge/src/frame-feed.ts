import { performance } from 'node:perf_hooks';
import { Transform, type TransformCallback } from 'node:stream';
import type { Logger } from 'pino';
import { FrameClock } from './frame-clock';
import { JpegFrameSplitter, jpegSize } from './jpeg-frames';
import { matroskaFrame, matroskaHeader } from './matroska';

/**
 * The camera's upload in, ffmpeg's input out: each JPEG frame, the moment it
 * is complete, as a timestamped Matroska block (see matroska.ts for why).
 *
 * A Transform, so backpressure from a busy encoder still slows the upload the
 * way piping the upload straight into ffmpeg did.
 */
export function createFrameFeed(
  logger: Logger,
  now: () => number = () => performance.now(),
): Transform {
  const splitter = new JpegFrameSplitter();
  const clock = new FrameClock();
  let started = false;
  let reportedSkipped = 0;

  return new Transform({
    transform(chunk: Buffer, _encoding: BufferEncoding, done: TransformCallback): void {
      // Handed to the stream rather than thrown: a throw here would end the
      // whole bridge process, and every camera's stream with it.
      try {
        feedChunk(this, chunk);
      } catch (error) {
        done(error instanceof Error ? error : new Error(String(error)));
        return;
      }
      done();
    },
  });

  function feedChunk(feed: Transform, chunk: Buffer): void {
    const arrivedAt = now();
    for (const frame of splitter.push(chunk)) {
      if (!started) {
        // The header needs the picture size, which only a frame can give.
        const size = jpegSize(frame.data);
        if (!size) continue;
        feed.push(matroskaHeader(size.width, size.height));
        started = true;
        logger.info(
          { ...size, pacedBy: frame.capturedAtMs === null ? 'arrival' : 'capture time' },
          'First camera frame',
        );
      }
      feed.push(matroskaFrame(clock.stamp(arrivedAt, frame.capturedAtMs), frame.data));
    }

    if (splitter.skippedBytes > reportedSkipped) {
      reportedSkipped = splitter.skippedBytes;
      logger.warn(
        { skippedBytes: reportedSkipped },
        'Skipped camera data that was not a whole frame',
      );
    }
  }
}
