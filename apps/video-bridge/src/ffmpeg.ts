import { spawn } from 'node:child_process';
import type { Writable } from 'node:stream';
import type { Logger } from 'pino';

/**
 * The encoder: one ffmpeg process per camera.
 *
 * In: the camera's JPEG frames, back to back on stdin — ffmpeg's `mjpeg`
 * demuxer finds the frame boundaries itself, so the camera sends no framing.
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
    // Frames arrive whenever the camera manages to send them, so they are
    // stamped on arrival rather than at an assumed rate.
    '-use_wallclock_as_timestamps',
    '1',
    '-f',
    'mjpeg',
    '-i',
    'pipe:0',
    '-an',
    '-fps_mode',
    'passthrough',
    // Millisecond resolution. The default rounds to ffmpeg's guess of the frame
    // rate, which merges frames that arrive close together.
    '-enc_time_base:v',
    '1:1000',
    '-vf',
    [
      // Frames that arrive together — common on a phone hotspot, which delivers
      // in bursts — are stamped microseconds apart and would share a
      // millisecond. Each is kept at least a millisecond after the last, so
      // timestamps only ever rise, as H.264 and WebRTC require. (The first
      // frame has no predecessor, and max() with NaN would be NaN.)
      'setpts=if(isnan(PREV_OUTPTS)\\,PTS\\,max(PTS\\,PREV_OUTPTS+0.001/TB))',
      // H.264 needs even dimensions and 4:2:0; a JPEG may be neither.
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      'format=yuv420p',
    ].join(','),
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
