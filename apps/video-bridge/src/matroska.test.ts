import { describe, expect, it } from 'vitest';
import { matroskaFrame, matroskaHeader } from './matroska';

describe('matroska', () => {
  it('starts with an EBML header naming Matroska and an open-ended segment', () => {
    const header = matroskaHeader(320, 240);

    expect([...header.subarray(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
    expect(header.includes(Buffer.from('matroska'))).toBe(true);
    expect(header.includes(Buffer.from([0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff]))).toBe(true);
    expect(header.includes(Buffer.from('V_MJPEG'))).toBe(true);
  });

  it('declares the picture size from the first frame', () => {
    const header = matroskaHeader(240, 176);

    // PixelWidth (B0) and PixelHeight (BA), each a 1-byte value of 8-byte size.
    expect(header.includes(Buffer.from([0xb0, 0x01, 0, 0, 0, 0, 0, 0, 0x01, 240]))).toBe(true);
    expect(header.includes(Buffer.from([0xba, 0x01, 0, 0, 0, 0, 0, 0, 0x01, 176]))).toBe(true);
  });

  it('wraps a frame in a cluster with its timestamp and its exact length', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    const cluster = matroskaFrame(70_000, jpeg);

    expect([...cluster.subarray(0, 4)]).toEqual([0x1f, 0x43, 0xb6, 0x75]);
    // The size field covers everything after the 12 bytes of ID and size.
    expect(Number(cluster.readBigUInt64BE(4) & 0x00ffffffffffffffn)).toBe(cluster.length - 12);
    // Cluster timestamp E7, value 70,000 in three bytes.
    expect(
      cluster.includes(Buffer.from([0xe7, 0x01, 0, 0, 0, 0, 0, 0, 0x03, 0x01, 0x11, 0x70])),
    ).toBe(true);
    expect(cluster.subarray(-jpeg.length).equals(jpeg)).toBe(true);
  });
});
