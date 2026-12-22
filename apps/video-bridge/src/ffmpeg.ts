import { spawn } from 'node:child_process';
import type { Writable } from 'node:stream';
import type { Logger } from 'pino';

/**
 * The encoder: one ffmpeg process per camera.
 *
 * In: the camera's JPEG frames on stdin as a live Matroska stream, one
 * timestamped block per frame (frame-feed.ts), so each frame is encoded the
 * moment it arrives and paced by when it was captured.
 * Out: H.264 over WHIP to the video gateway, the same way a phone publishes, so
 * MediaMTX, the authorisation callback and every viewer treat it identically.
 */

export interface PublishTarget {
  /** `{gateway}/{cameraId}/whip` on the gateway as this host reaches it. */
  whipUrl: string;
  /** The Saarthi publish ticket, presented to the gateway as a bearer token. */
  token: string;
}

export interface Encoder {
  /** Where the camera's JPEG frames are written. */
  readonly input: Writable;
  /** Settles when the process has exited, with its exit code (null if killed). */
  readonly exited: Promise<number | null>;
  /** Close the input and give ffmpeg a moment to finish, then kill it. */
  stop(): void;
}

export type StartEncoder = (target: PublishTarget) => Encoder;

/** How long a stopped encoder may take to flush before it is killed. */
const STOP_GRACE_MS = 3_000;

export function encoderArgs(target: PublishTarget): string[] {
  return [
    '-hide_banner',
    '-loglevel',
    'warning',
    // The format is known, so skip the seconds ffmpeg would otherwise spend
    // studying the input — frames held back for that come out as one burst.
    '-probesize',
    '32',
    '-analyzeduration',
    '0',
    '-f',
    'matroska',
    '-i',
    'pipe:0',
    '-an',
    // Each frame keeps the timestamp the bridge gave it; frames are neither
    // dropped nor duplicated to fit a frame rate.
    '-fps_mode',
    'passthrough',
    // Millisecond resolution, as stamped. The default rounds to ffmpeg's guess
    // of the frame rate, which merges frames that arrive close together.
    '-enc_time_base:v',
    '1:1000',
    // H.264 needs even dimensions and 4:2:0; a JPEG may be neither.
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-tune',
    'zerolatency',
    // Baseline and no B-frames: what every WebRTC player decodes.
    '-profile:v',
    'baseline',
    '-bf',
    '0',
    // A keyframe every two seconds, by time rather than frame count, so a viewer
    // who joins waits at most that long whatever the camera's frame rate.
    '-force_key_frames',
    'expr:gte(t,n_forced*2)',
    // The same ceiling Saarthi gives a phone (device-webrtc.provider.ts).
    '-b:v',
    '600k',
    '-maxrate',
    '800k',
    '-bufsize',
    '800k',
    // x264 splits the bitrate by its frame rate. The feed declares none, so it
    // takes the 1 ms time base for 1000 fps, gives each frame 1/1000 of the
    // budget and encodes every one at the worst quality (QP 51, ~120 B). A
    // nominal 10 fps (a camera's most, SAARTHI_VIDEO_MAX_FPS) gives each frame
    // a tenth instead; the timestamps sent are still each frame's own.
    '-x264-params',
    'fps=10',
    '-f',
    'whip',
    // On the command line, so visible to other users of this host for the life
    // of the stream. Acceptable: it is one camera's publish ticket, and the
    // bridge runs on the gateway's own host.
    '-authorization',
    target.token,
    target.whipUrl,
  ];
}

export function createEncoderLauncher(ffmpegPath: string, logger: Logger): StartEncoder {
  return (target) => {
    const child = spawn(ffmpegPath, encoderArgs(target), {
      stdio: ['pipe', 'ignore', 'pipe'],
      windowsHide: true,
    });

    const exited = new Promise<number | null>((resolve) => {
      child.once('exit', (code) => resolve(code));
      child.once('error', (error) => {
        logger.error({ err: error, ffmpegPath }, 'Could not start ffmpeg');
        resolve(null);
      });
    });

    // ffmpeg runs at `-loglevel warning`, so anything it prints is worth
    // keeping. The ticket is a separate argument and never appears in it.
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      for (const line of chunk.split(/\r?\n/)) {
        if (line.trim()) logger.warn({ ffmpeg: line.trim() }, 'ffmpeg');
      }
    });

    // Writing after ffmpeg has exited raises EPIPE on the pipe. The exit itself
    // is what the bridge reacts to, so the write error carries no news.
    child.stdin.on('error', () => undefined);

    return {
      input: child.stdin,
      exited,
      stop() {
        if (!child.stdin.destroyed) child.stdin.end();
        const kill = setTimeout(() => child.kill('SIGKILL'), STOP_GRACE_MS);
        kill.unref();
        void exited.then(() => clearTimeout(kill));
      },
    };
  };
}
