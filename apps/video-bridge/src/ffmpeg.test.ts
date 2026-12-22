import { describe, expect, it } from 'vitest';
import { encoderArgs } from './ffmpeg';

describe('encoderArgs', () => {
  const args = encoderArgs({
    whipUrl: 'http://127.0.0.1:8889/0f8fad5b-d9cb-469f-a165-70867728950e/whip',
    token: 'payload.signature',
  });

  const valueAfter = (flag: string): string | undefined => args[args.indexOf(flag) + 1];

  it('reads the frame feed from stdin as Matroska, with the timestamps it carries', () => {
    expect(args.slice(args.indexOf('-f'), args.indexOf('-i') + 2)).toEqual([
      '-f',
      'matroska',
      '-i',
      'pipe:0',
    ]);
    expect(args).not.toContain('-use_wallclock_as_timestamps');
    expect(valueAfter('-fps_mode')).toBe('passthrough');
  });

  it('encodes H.264 a WebRTC player can decode, with no audio', () => {
    expect(valueAfter('-c:v')).toBe('libx264');
    expect(valueAfter('-profile:v')).toBe('baseline');
    expect(valueAfter('-bf')).toBe('0');
    expect(args).toContain('-an');
  });

  it('budgets bits per frame for a real frame rate, not the 1 ms time base', () => {
    expect(valueAfter('-enc_time_base:v')).toBe('1:1000');
    expect(valueAfter('-x264-params')).toBe('fps=10');
  });

  it('converts each frame to the even size and 4:2:0 that H.264 needs', () => {
    expect(valueAfter('-vf')).toBe('scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p');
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
