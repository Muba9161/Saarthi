import pino from 'pino';
import { describe, expect, it } from 'vitest';
import { createFrameFeed } from './frame-feed';
import { matroskaFrame, matroskaHeader } from './matroska';
import { testJpeg } from './test-jpeg';

const silent = pino({ level: 'silent' });

describe('createFrameFeed', () => {
  it('turns frames into a Matroska stream paced by capture time', async () => {
    let clock = 1_000;
    const feed = createFrameFeed(silent, () => clock);
    const out: Buffer[] = [];
    feed.on('data', (chunk: Buffer) => out.push(chunk));

    const first = testJpeg({ capturedAtMs: 500 });
    const second = testJpeg({ capturedAtMs: 600 });
    feed.write(first);
    clock = 1_180; // held up 80 ms on the way
    feed.write(second);
    feed.end();
    await new Promise((resolve) => feed.on('end', resolve));

    expect(Buffer.concat(out)).toEqual(
      Buffer.concat([
        matroskaHeader(320, 240),
        matroskaFrame(0, first),
        matroskaFrame(100, second),
      ]),
    );
  });

  it('reports a failure as a stream error instead of throwing', async () => {
    const feed = createFrameFeed(silent, () => {
      throw new Error('clock failed');
    });
    const failed = new Promise<Error>((resolve) => feed.once('error', resolve));

    feed.write(testJpeg());

    expect((await failed).message).toBe('clock failed');
  });
});
