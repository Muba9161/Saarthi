/**
 * Finding the frames in a camera's upload.
 *
 * The camera sends JPEG frames back to back with nothing between them. ffmpeg
 * can find the boundaries itself, but only by seeing the next frame begin, so
 * every frame used to wait inside ffmpeg until the next one arrived: a full
 * frame interval of delay (200-300 ms at an ESP32-CAM's frame rate, longer
 * whenever the hotspot stalls). Here a frame is complete at its end-of-image
 * marker, the moment its last byte arrives.
 *
 * The camera may say when it captured a frame, in a JPEG comment segment
 * (`saarthi-capture-ms:<its clock in ms>`), placed straight after the
 * start-of-image marker. Any JPEG reader ignores comments, so a frame that
 * carries one is still an ordinary JPEG.
 */

export interface JpegFrame {
  /** The whole frame, start-of-image to end-of-image. */
  data: Buffer;
  /** The camera's clock (ms) when it captured the frame, if the frame says. */
  capturedAtMs: number | null;
}

/** Larger than any frame a camera sends; past it the data is not a frame. */
export const MAX_FRAME_BYTES = 4 * 1024 * 1024;

const SOI = Buffer.from([0xff, 0xd8]);
const CAPTURE_COMMENT = /^saarthi-capture-ms:(\d{1,15})$/;

const MORE = -1;
const CORRUPT = -2;

/**
 * Feed it the upload as it arrives; it returns each frame as soon as the frame
 * is complete. Bytes that are not part of a well-formed frame (a frame cut
 * short when a camera restarts, say) are skipped up to the next frame start.
 */
export class JpegFrameSplitter {
  private buffer: Buffer = Buffer.alloc(0);
  /** Where parsing resumes: everything before it belongs to the current frame. */
  private position = 0;
  /** Inside entropy-coded data, where only a marker ends the scan. */
  private inScan = false;
  private capturedAtMs: number | null = null;
  private skipped = 0;

  /** Bytes thrown away so far because they were not part of a frame. */
  get skippedBytes(): number {
    return this.skipped;
  }

  push(chunk: Buffer): JpegFrame[] {
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);
    const frames: JpegFrame[] = [];

    for (;;) {
      const end = this.findEnd();
      if (end === CORRUPT) {
        this.resync();
        continue;
      }
      if (end === MORE) {
        if (this.buffer.length > MAX_FRAME_BYTES) {
          this.resync();
          continue;
        }
        return frames;
      }
      // A copy, so the frame does not hold on to the rest of the upload.
      frames.push({
        data: Buffer.from(this.buffer.subarray(0, end)),
        capturedAtMs: this.capturedAtMs,
      });
      this.startFrame(end);
    }
  }

  private startFrame(from: number): void {
    this.buffer = this.buffer.subarray(from);
    this.position = 0;
    this.inScan = false;
    this.capturedAtMs = null;
  }

  /** Drop the current frame and anything else up to the next frame start. */
  private resync(): void {
    const next = this.buffer.indexOf(SOI, 1);
    // With no frame start in sight, keep a last 0xFF: it may be half of one.
    const keepFrom =
      next >= 0
        ? next
        : this.buffer[this.buffer.length - 1] === 0xff
          ? this.buffer.length - 1
          : this.buffer.length;
    this.skipped += keepFrom;
    this.startFrame(keepFrom);
  }

  /** Where the current frame ends, or MORE / CORRUPT. */
  private findEnd(): number {
    const b = this.buffer;
    if (this.position === 0) {
      if (b.length < 2) return b.length === 1 && b[0] !== 0xff ? CORRUPT : MORE;
      if (b[0] !== 0xff || b[1] !== 0xd8) return CORRUPT;
      this.position = 2;
    }

    for (;;) {
      if (this.inScan) {
        // In compressed data a 0xFF is stuffing (FF 00), a restart marker
        // (FF D0-D7), padding (FF FF), or a real marker, which ends the scan.
        const ff = b.indexOf(0xff, this.position);
        if (ff < 0 || ff + 1 >= b.length) {
          this.position = ff < 0 ? b.length : ff;
          return MORE;
        }
        const next = b[ff + 1] ?? 0;
        if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
          this.position = ff + 2;
          continue;
        }
        if (next === 0xff) {
          this.position = ff + 1;
          continue;
        }
        this.inScan = false;
        this.position = ff;
      }

      if (this.position + 2 > b.length) return MORE;
      if (b[this.position] !== 0xff) return CORRUPT;
      const marker = b[this.position + 1] ?? 0;
      if (marker === 0xff) {
        this.position += 1;
        continue;
      }
      if (marker === 0xd9) return this.position + 2;
      // A new frame starting inside this one: this one was cut short.
      if (marker === 0xd8 || marker === 0x00) return CORRUPT;
      if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        this.position += 2;
        continue;
      }

      if (this.position + 4 > b.length) return MORE;
      const length = b.readUInt16BE(this.position + 2);
      if (length < 2) return CORRUPT;
      const segmentEnd = this.position + 2 + length;
      if (segmentEnd > b.length) return MORE;
      if (marker === 0xfe) this.readComment(b.subarray(this.position + 4, segmentEnd));
      this.position = segmentEnd;
      if (marker === 0xda) this.inScan = true;
    }
  }

  private readComment(payload: Buffer): void {
    const match = CAPTURE_COMMENT.exec(payload.toString('latin1'));
    if (match?.[1]) this.capturedAtMs = Number(match[1]);
  }
}

/** A frame's width and height, from its start-of-frame segment; null if it has none. */
export function jpegSize(jpeg: Buffer): { width: number; height: number } | null {
  let position = 2;
  while (position + 4 <= jpeg.length && jpeg[position] === 0xff) {
    const marker = jpeg[position + 1] ?? 0;
    if (marker === 0xff) {
      position += 1;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return null;
    const length = jpeg.readUInt16BE(position + 2);
    // SOF0-SOF15, except DHT (C4), JPG (C8) and DAC (CC), which share the range.
    const isFrameHeader = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrameHeader && position + 9 <= jpeg.length) {
      return { height: jpeg.readUInt16BE(position + 5), width: jpeg.readUInt16BE(position + 7) };
    }
    position += 2 + length;
  }
  return null;
}
