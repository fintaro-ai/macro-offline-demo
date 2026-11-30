// Image dimensions straight from file headers, so a raster logo can be
// classified (wordmark or mark) without decoding it. Covers what sites serve
// for logos and icons: PNG, GIF, JPEG and WebP.

export type RasterSize = { width: number; height: number };

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function startsWith(
  bytes: Uint8Array,
  signature: readonly number[],
  offset = 0
): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

function jpegSize(bytes: Uint8Array): RasterSize | undefined {
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return undefined;
    const marker = bytes[offset + 1];
    const length = readUint16BE(bytes, offset + 2);
    // Start-of-frame markers carry the size (C0–CF, except C4, C8 and CC).
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    ) {
      return {
        height: readUint16BE(bytes, offset + 5),
        width: readUint16BE(bytes, offset + 7),
      };
    }
    offset += 2 + length;
  }
  return undefined;
}

function webpSize(bytes: Uint8Array): RasterSize | undefined {
  if (startsWith(bytes, [0x56, 0x50, 0x38, 0x20], 12)) {
    // VP8 (lossy): 14-bit sizes after the frame tag.
    return {
      width: readUint16LE(bytes, 26) & 0x3fff,
      height: readUint16LE(bytes, 28) & 0x3fff,
    };
  }
  if (startsWith(bytes, [0x56, 0x50, 0x38, 0x4c], 12)) {
    // VP8L (lossless): 14-bit sizes minus one, packed.
    const bits =
      bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] << 24);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (startsWith(bytes, [0x56, 0x50, 0x38, 0x58], 12)) {
    // VP8X (extended): 24-bit sizes minus one.
    return {
      width: readUint24LE(bytes, 24) + 1,
      height: readUint24LE(bytes, 27) + 1,
    };
  }
  return undefined;
}

/** Width and height from the header; `undefined` for formats it does not know. */
export function rasterSize(bytes: Uint8Array): RasterSize | undefined {
  if (bytes.length < 30) return undefined;

  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) {
    return { width: readUint32BE(bytes, 16), height: readUint32BE(bytes, 20) };
  }
  if (startsWith(bytes, [0x47, 0x49, 0x46])) {
    return { width: readUint16LE(bytes, 6), height: readUint16LE(bytes, 8) };
  }
  if (startsWith(bytes, [0xff, 0xd8])) return jpegSize(bytes);
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return webpSize(bytes);
  }
  return undefined;
}

/** The image type from the header, which is more reliable than a server's content-type. */
export function rasterMimeType(bytes: Uint8Array): string | undefined {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return 'image/png';
  if (startsWith(bytes, [0x47, 0x49, 0x46])) return 'image/gif';
  if (startsWith(bytes, [0xff, 0xd8])) return 'image/jpeg';
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return 'image/webp';
  }
  if (startsWith(bytes, [0x00, 0x00, 0x01, 0x00])) return 'image/x-icon';
  return undefined;
}
