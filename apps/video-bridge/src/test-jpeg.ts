/**
 * Small, structurally real JPEGs for tests: the markers and segments a camera
 * frame has, with compressed data that exercises byte stuffing (FF 00) and a
 * restart marker (FF D0), which must not be mistaken for the end of a frame.
 */
export function testJpeg(
  options: { width?: number; height?: number; capturedAtMs?: number } = {},
): Buffer {
  const { width = 320, height = 240, capturedAtMs } = options;
  const segment = (marker: number, payload: Buffer): Buffer => {
    const header = Buffer.from([0xff, marker, 0, 0]);
    header.writeUInt16BE(payload.length + 2, 2);
    return Buffer.concat([header, payload]);
  };

  const sof = Buffer.alloc(15);
  sof[0] = 8;
  sof.writeUInt16BE(height, 1);
  sof.writeUInt16BE(width, 3);
  sof[5] = 3;

  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    capturedAtMs === undefined
      ? Buffer.alloc(0)
      : segment(0xfe, Buffer.from(`saarthi-capture-ms:${capturedAtMs}`, 'latin1')),
    segment(0xdb, Buffer.alloc(65, 1)),
    segment(0xc0, sof),
    segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
    Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56, 0xff, 0xff, 0x00, 0x78]),
    Buffer.from([0xff, 0xd9]),
  ]);
}
