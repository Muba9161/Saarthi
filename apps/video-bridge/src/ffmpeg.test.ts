import { describe, expect, it } from 'vitest';
import { encoderArgs } from './ffmpeg';

describe('encoderArgs', () => {
  const args = encoderArgs({
    whipUrl: 'http://127.0.0.1:8889/0f8fad5b-d9cb-469f-a165-70867728950e/whip',
    token: 'payload.signature',
  });

  const valueAfter = (flag: string): string | undefined => args[args.indexOf(flag) + 1];

  it('reads JPEG frames from stdin', () => {
    expect(args.slice(args.indexOf('-f'), args.indexOf('-i') + 2)).toEqual([
      '-f',
      'mjpeg',
      '-i',
      'pipe:0',
    ]);
  });

  it('encodes H.264 a WebRTC player can decode, with no audio', () => {
    expect(valueAfter('-c:v')).toBe('libx264');
    expect(valueAfter('-profile:v')).toBe('baseline');
    expect(valueAfter('-bf')).toBe('0');
    expect(args).toContain('-an');
  });

  it('keeps timestamps rising when frames arrive in a burst', () => {
    const filters = valueAfter('-vf') ?? '';
    expect(filters.startsWith('setpts=')).toBe(true);
    // Commas inside the expression are escaped, or the filter graph would split there.
    expect(filters.split(/(?<!\\),/)).toHaveLength(3);
  });

  it('publishes over WHIP with the ticket as the bearer token, URL last', () => {
    expect(args.slice(-4)).toEqual([
      'whip',
      '-authorization',
      'payload.signature',
      'http://127.0.0.1:8889/0f8fad5b-d9cb-469f-a165-70867728950e/whip',
    ]);
  });
});
