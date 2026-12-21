/**
 * The camera's frames as a live Matroska stream, for ffmpeg's input.
 *
 * Matroska rather than bare JPEGs for two reasons. Each frame is a block of
 * known length, so ffmpeg hands it on the moment its last byte arrives instead
 * of waiting for the next frame to begin. And each block carries a timestamp,
 * so the stream is paced by when frames were taken (see frame-clock.ts), not by
 * when ffmpeg happened to read them.
 *
 * Only what ffmpeg needs: one MJPEG video track, a segment of unknown length
 * (the stream has no end) and one cluster per frame. Timestamps are in ms.
 * Element sizes always use the 8-byte form, which every reader accepts.
 */

const EBML = 0x1a45dfa3;
const EBML_VERSION = 0x4286;
const EBML_READ_VERSION = 0x42f7;
const EBML_MAX_ID_LENGTH = 0x42f2;
const EBML_MAX_SIZE_LENGTH = 0x42f3;
const DOC_TYPE = 0x4282;
const DOC_TYPE_VERSION = 0x4287;
const DOC_TYPE_READ_VERSION = 0x4285;
const SEGMENT = 0x18538067;
const INFO = 0x1549a966;
const TIMESTAMP_SCALE = 0x2ad7b1;
const MUXING_APP = 0x4d80;
const WRITING_APP = 0x5741;
const TRACKS = 0x1654ae6b;
const TRACK_ENTRY = 0xae;
const TRACK_NUMBER = 0xd7;
const TRACK_UID = 0x73c5;
const TRACK_TYPE = 0x83;
const FLAG_LACING = 0x9c;
const CODEC_ID = 0x86;
const VIDEO = 0xe0;
const PIXEL_WIDTH = 0xb0;
const PIXEL_HEIGHT = 0xba;
const CLUSTER = 0x1f43b675;
const CLUSTER_TIMESTAMP = 0xe7;
const SIMPLE_BLOCK = 0xa3;

const TRACK_TYPE_VIDEO = 1;
const NANOSECONDS_PER_MS = 1_000_000;
/** "Unknown length": the reader takes elements until the stream ends. */
const UNKNOWN_SIZE = Buffer.from([0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);

function idBytes(id: number): Buffer {
  const length = id > 0xffffff ? 4 : id > 0xffff ? 3 : id > 0xff ? 2 : 1;
  const out = Buffer.alloc(length);
  out.writeUIntBE(id, 0, length);
  return out;
}

function size(bytes: number): Buffer {
  const out = Buffer.alloc(8);
  out[0] = 0x01;
  out.writeUIntBE(bytes, 2, 6);
  return out;
}

function element(id: number, ...payload: Buffer[]): Buffer {
  const body = Buffer.concat(payload);
  return Buffer.concat([idBytes(id), size(body.length), body]);
}

function uint(id: number, value: number): Buffer {
  const length = Math.max(1, Math.ceil(Math.log2(value + 1) / 8));
  const out = Buffer.alloc(length);
  out.writeUIntBE(value, 0, length);
  return element(id, out);
}

function text(id: number, value: string): Buffer {
  return element(id, Buffer.from(value, 'ascii'));
}

/** Everything before the first frame: file header, stream info, the one track. */
export function matroskaHeader(width: number, height: number): Buffer {
  return Buffer.concat([
    element(
      EBML,
      uint(EBML_VERSION, 1),
      uint(EBML_READ_VERSION, 1),
      uint(EBML_MAX_ID_LENGTH, 4),
      uint(EBML_MAX_SIZE_LENGTH, 8),
      text(DOC_TYPE, 'matroska'),
      uint(DOC_TYPE_VERSION, 4),
      uint(DOC_TYPE_READ_VERSION, 2),
    ),
    idBytes(SEGMENT),
    UNKNOWN_SIZE,
    element(
      INFO,
      uint(TIMESTAMP_SCALE, NANOSECONDS_PER_MS),
      text(MUXING_APP, 'saarthi-video-bridge'),
      text(WRITING_APP, 'saarthi-video-bridge'),
    ),
    element(
      TRACKS,
      element(
        TRACK_ENTRY,
        uint(TRACK_NUMBER, 1),
        uint(TRACK_UID, 1),
        uint(TRACK_TYPE, TRACK_TYPE_VIDEO),
        uint(FLAG_LACING, 0),
        text(CODEC_ID, 'V_MJPEG'),
        element(VIDEO, uint(PIXEL_WIDTH, width), uint(PIXEL_HEIGHT, height)),
      ),
    ),
  ]);
}

/** One frame, as a cluster of its own stamped `timestampMs`. */
export function matroskaFrame(timestampMs: number, jpeg: Buffer): Buffer {
  // Track 1 (as a 1-byte varint), 0 ms from the cluster's timestamp, keyframe.
  const blockHeader = Buffer.from([0x81, 0x00, 0x00, 0x80]);
  return element(
    CLUSTER,
    uint(CLUSTER_TIMESTAMP, timestampMs),
    element(SIMPLE_BLOCK, blockHeader, jpeg),
  );
}
