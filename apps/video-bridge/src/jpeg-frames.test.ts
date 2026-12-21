import { describe, expect, it } from 'vitest';
import { JpegFrameSplitter, MAX_FRAME_BYTES, jpegSize } from './jpeg-frames';
import { testJpeg } from './test-jpeg';

describe('JpegFrameSplitter', () => {
  it('returns a frame as soon as its last byte arrives, not when the next begins', () => {
    const splitter = new JpegFrameSplitter();
    const frame = testJpeg();

    expect(splitter.push(frame.subarray(0, frame.length - 1))).toEqual([]);
    const [complete] = splitter.push(frame.subarray(frame.length - 1));

    expect(complete?.data.equals(frame)).toBe(true);
  });

  it('finds every frame whatever the chunking, even one byte at a time', () => {
    const frames = [testJpeg(), testJpeg({ capturedAtMs: 5 }), testJpeg({ width: 240 })];
    const upload = Buffer.concat(frames);

    for (const chunkSize of [1, 7, 64, upload.length]) {
      const splitter = new JpegFrameSplitter();
      const found = [];
      for (let at = 0; at < upload.length; at += chunkSize) {
        found.push(...splitter.push(upload.subarray(at, at + chunkSize)));
      }
      expect(found.map((frame) => frame.data)).toEqual(frames);
    }
  });

  it('reads the capture time a camera writes into a frame', () => {
    const splitter = new JpegFrameSplitter();
    const found = splitter.push(Buffer.concat([testJpeg({ capturedAtMs: 123456 }), testJpeg()]));

    expect(found.map((frame) => frame.capturedAtMs)).toEqual([123456, null]);
  });

  it('skips data that is not a frame and carries on at the next one', () => {
    const splitter = new JpegFrameSplitter();
    const frame = testJpeg();
    // Noise, then a frame cut short by a new one starting, then a whole frame.
    const upload = Buffer.concat([Buffer.from([1, 2, 3]), frame.subarray(0, 30), frame]);

    const found = splitter.push(upload);

    expect(found.map((f) => f.data)).toEqual([frame]);
    expect(splitter.skippedBytes).toBe(33);
  });

  it('gives up on a "frame" that never ends rather than holding it forever', () => {
    const splitter = new JpegFrameSplitter();
    // A frame up to its compressed data, which then runs on with no end marker.
    const frame = testJpeg();
    const scanStart = frame.indexOf(Buffer.from([0xff, 0xda])) + 10;
    splitter.push(frame.subarray(0, scanStart));
    for (let sent = 0; sent <= MAX_FRAME_BYTES; sent += 64 * 1024) {
      expect(splitter.push(Buffer.alloc(64 * 1024, 0x11))).toEqual([]);
    }

    expect(splitter.skippedBytes).toBeGreaterThan(MAX_FRAME_BYTES);
    expect(splitter.push(testJpeg())).toHaveLength(1);
  });
});

describe('jpegSize', () => {
  it('reads width and height from the frame header', () => {
    expect(jpegSize(testJpeg({ width: 240, height: 176, capturedAtMs: 9 }))).toEqual({
      width: 240,
      height: 176,
    });
  });

  it('answers null for data with no frame header', () => {
    expect(jpegSize(Buffer.from([0xff, 0xd8, 0xff, 0xd9]))).toBeNull();
  });
});
