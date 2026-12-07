/**
 * A small RFB 3.8 server (RFC 6143) for the demo's agent computers: enough
 * for the app's noVNC viewer to show a framebuffer the demo draws. It
 * handshakes with security None, answers FramebufferUpdateRequests with Raw
 * rectangles of what changed (dirty rectangles), converts to the pixel format
 * the client asked for, and hands Key, Pointer and ClientCutText messages to
 * the caller. Pure: no DOM, no sockets.
 */

export type PixelFormat = {
  bitsPerPixel: number;
  depth: number;
  bigEndian: boolean;
  trueColor: boolean;
  redMax: number;
  greenMax: number;
  blueMax: number;
  redShift: number;
  greenShift: number;
  blueShift: number;
};

export type Rect = { x: number; y: number; width: number; height: number };

/** The picture: RGBA bytes of a region, row by row. */
export type FramebufferSource = {
  readonly width: number;
  readonly height: number;
  read(rect: Rect): Uint8ClampedArray | Uint8Array;
};

export type RfbServerOptions = {
  name: string;
  source: FramebufferSource;
  send: (bytes: Uint8Array) => void;
  onKey?: (keysym: number, down: boolean) => void;
  onPointer?: (x: number, y: number, buttons: number) => void;
  onCutText?: (text: string) => void;
  /** The client sent something this server cannot frame; the caller closes. */
  onProtocolError?: (message: string) => void;
};

/** What the server offers: 32 bpp true colour, R G B X in memory (noVNC's own). */
export const SERVER_PIXEL_FORMAT: PixelFormat = {
  bitsPerPixel: 32,
  depth: 24,
  bigEndian: false,
  trueColor: true,
  redMax: 255,
  greenMax: 255,
  blueMax: 255,
  redShift: 0,
  greenShift: 8,
  blueShift: 16,
};

const VERSION = 'RFB 003.008\n';
const SECURITY_NONE = 1;
const RAW = 0;

const SET_PIXEL_FORMAT = 0;
const SET_ENCODINGS = 2;
const FRAMEBUFFER_UPDATE_REQUEST = 3;
const KEY_EVENT = 4;
const POINTER_EVENT = 5;
const CLIENT_CUT_TEXT = 6;
const ENABLE_CONTINUOUS_UPDATES = 150;
const CLIENT_FENCE = 248;

/** More dirty rectangles than this are sent as their bounding box. */
const MAX_RECTS = 12;

type Stage = 'version' | 'security' | 'clientInit' | 'normal' | 'closed';

export function intersect(a: Rect, b: Rect): Rect | undefined {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right <= x || bottom <= y) return undefined;
  return { x, y, width: right - x, height: bottom - y };
}

export function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

function touches(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width &&
    b.x <= a.x + a.width &&
    a.y <= b.y + b.height &&
    b.y <= a.y + a.height
  );
}

/** Adds a rectangle to a dirty list, merging rectangles that touch. */
export function addDirty(list: Rect[], rect: Rect): Rect[] {
  let merged = rect;
  const rest: Rect[] = [];
  for (const each of list) {
    if (touches(each, merged)) merged = union(each, merged);
    else rest.push(each);
  }
  rest.push(merged);
  if (rest.length <= MAX_RECTS) return rest;
  return [rest.reduce(union)];
}

function pixelFormatBytes(format: PixelFormat): Uint8Array {
  const bytes = new Uint8Array(16);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, format.bitsPerPixel);
  view.setUint8(1, format.depth);
  view.setUint8(2, format.bigEndian ? 1 : 0);
  view.setUint8(3, format.trueColor ? 1 : 0);
  view.setUint16(4, format.redMax);
  view.setUint16(6, format.greenMax);
  view.setUint16(8, format.blueMax);
  view.setUint8(10, format.redShift);
  view.setUint8(11, format.greenShift);
  view.setUint8(12, format.blueShift);
  return bytes;
}

export function readPixelFormat(view: DataView, offset: number): PixelFormat {
  return {
    bitsPerPixel: view.getUint8(offset),
    depth: view.getUint8(offset + 1),
    bigEndian: view.getUint8(offset + 2) !== 0,
    trueColor: view.getUint8(offset + 3) !== 0,
    redMax: view.getUint16(offset + 4),
    greenMax: view.getUint16(offset + 6),
    blueMax: view.getUint16(offset + 8),
    redShift: view.getUint8(offset + 10),
    greenShift: view.getUint8(offset + 11),
    blueShift: view.getUint8(offset + 12),
  };
}

function isNative(format: PixelFormat): boolean {
  return (
    format.bitsPerPixel === 32 &&
    !format.bigEndian &&
    format.redMax === 255 &&
    format.greenMax === 255 &&
    format.blueMax === 255 &&
    format.redShift === 0 &&
    format.greenShift === 8 &&
    format.blueShift === 16
  );
}

/** RGBA pixels in the client's pixel format (true colour only). */
export function encodePixels(
  rgba: Uint8ClampedArray | Uint8Array,
  format: PixelFormat
): Uint8Array {
  const count = rgba.length / 4;
  if (isNative(format)) return new Uint8Array(rgba);
  const bytesPerPixel = Math.max(1, format.bitsPerPixel / 8);
  const out = new Uint8Array(count * bytesPerPixel);
  const view = new DataView(out.buffer);
  for (let index = 0; index < count; index++) {
    const r = rgba[index * 4]!;
    const g = rgba[index * 4 + 1]!;
    const b = rgba[index * 4 + 2]!;
    const value =
      ((Math.round((r * format.redMax) / 255) << format.redShift) |
        (Math.round((g * format.greenMax) / 255) << format.greenShift) |
        (Math.round((b * format.blueMax) / 255) << format.blueShift)) >>>
      0;
    const at = index * bytesPerPixel;
    if (bytesPerPixel === 4) view.setUint32(at, value, !format.bigEndian);
    else if (bytesPerPixel === 2)
      view.setUint16(at, value & 0xffff, !format.bigEndian);
    else view.setUint8(at, value & 0xff);
  }
  return out;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Bytes of the next whole client message, or undefined until they are in. */
function messageLength(bytes: Uint8Array): number | undefined | 'unknown' {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  switch (bytes[0]) {
    case SET_PIXEL_FORMAT:
      return 20;
    case SET_ENCODINGS:
      return bytes.length >= 4 ? 4 + 4 * view.getUint16(2) : undefined;
    case FRAMEBUFFER_UPDATE_REQUEST:
    case ENABLE_CONTINUOUS_UPDATES:
      return 10;
    case KEY_EVENT:
      return 8;
    case POINTER_EVENT:
      return 6;
    case CLIENT_CUT_TEXT:
      return bytes.length >= 8 ? 8 + Math.abs(view.getInt32(4)) : undefined;
    case CLIENT_FENCE:
      return bytes.length >= 9 ? 9 + bytes[8]! : undefined;
    default:
      return 'unknown';
  }
}

export type RfbServer = ReturnType<typeof createRfbServer>;

export function createRfbServer(options: RfbServerOptions) {
  const { source } = options;
  const screen: Rect = {
    x: 0,
    y: 0,
    width: source.width,
    height: source.height,
  };
  let stage: Stage = 'version';
  let minor = 8;
  let buffer = new Uint8Array(0);
  let format = SERVER_PIXEL_FORMAT;
  let encodings: number[] = [RAW];
  let dirty: Rect[] = [];
  let requested = false;
  let updates = 0;

  // A function, so the loop rereads a stage that a step it called changed.
  const closed = () => stage === 'closed';
  const fail = (message: string) => {
    stage = 'closed';
    options.onProtocolError?.(message);
  };

  const serverInit = (): Uint8Array => {
    const name = new TextEncoder().encode(options.name);
    const head = new Uint8Array(24);
    const view = new DataView(head.buffer);
    view.setUint16(0, source.width);
    view.setUint16(2, source.height);
    head.set(pixelFormatBytes(SERVER_PIXEL_FORMAT), 4);
    view.setUint32(20, name.length);
    return concat([head, name]);
  };

  /** One FramebufferUpdate with every dirty rectangle, as Raw. */
  const update = (): Uint8Array => {
    const rects = dirty
      .map((rect) => intersect(rect, screen))
      .filter((rect): rect is Rect => rect !== undefined);
    dirty = [];
    const head = new Uint8Array(4);
    new DataView(head.buffer).setUint16(2, rects.length);
    const parts: Uint8Array[] = [head];
    for (const rect of rects) {
      const header = new Uint8Array(12);
      const view = new DataView(header.buffer);
      view.setUint16(0, rect.x);
      view.setUint16(2, rect.y);
      view.setUint16(4, rect.width);
      view.setUint16(6, rect.height);
      view.setInt32(8, RAW);
      parts.push(header, encodePixels(source.read(rect), format));
    }
    return concat(parts);
  };

  const flush = () => {
    if (stage !== 'normal' || !requested || dirty.length === 0) return;
    requested = false;
    updates += 1;
    options.send(update());
  };

  const handleMessage = (message: Uint8Array) => {
    const view = new DataView(
      message.buffer,
      message.byteOffset,
      message.byteLength
    );
    switch (message[0]) {
      case SET_PIXEL_FORMAT: {
        const next = readPixelFormat(view, 4);
        if (!next.trueColor || ![8, 16, 32].includes(next.bitsPerPixel)) {
          fail('only true colour at 8, 16 or 32 bits per pixel');
          return;
        }
        format = next;
        dirty = [screen];
        return;
      }
      case SET_ENCODINGS: {
        const count = view.getUint16(2);
        encodings = Array.from({ length: count }, (_, index) =>
          view.getInt32(4 + index * 4)
        );
        return;
      }
      case FRAMEBUFFER_UPDATE_REQUEST: {
        const incremental = message[1] !== 0;
        if (!incremental) {
          dirty = addDirty(dirty, {
            x: view.getUint16(2),
            y: view.getUint16(4),
            width: view.getUint16(6),
            height: view.getUint16(8),
          });
        }
        requested = true;
        flush();
        return;
      }
      case KEY_EVENT:
        options.onKey?.(view.getUint32(4), message[1] !== 0);
        return;
      case POINTER_EVENT:
        options.onPointer?.(view.getUint16(2), view.getUint16(4), message[1]!);
        return;
      case CLIENT_CUT_TEXT: {
        const length = view.getInt32(4);
        // A negative length is the extended clipboard's: not offered here.
        if (length < 0) return;
        const text = Array.from(message.subarray(8, 8 + length), (byte) =>
          String.fromCharCode(byte)
        ).join('');
        options.onCutText?.(text);
        return;
      }
      default:
        // Continuous updates and fences are never offered: ignore.
        return;
    }
  };

  const handshake = (rest: Uint8Array): Uint8Array | undefined => {
    if (stage === 'version') {
      if (rest.length < 12) return undefined;
      const version = new TextDecoder().decode(rest.subarray(0, 12));
      const match = /^RFB 003\.00(\d)\n$/.exec(version);
      if (!match) {
        fail(`unsupported RFB version ${JSON.stringify(version)}`);
        return undefined;
      }
      minor = Math.min(8, Number(match[1]));
      if (minor < 7) {
        // 3.3: the server names the security type.
        const security = new Uint8Array(4);
        new DataView(security.buffer).setUint32(0, SECURITY_NONE);
        options.send(security);
        stage = 'clientInit';
      } else {
        options.send(new Uint8Array([1, SECURITY_NONE]));
        stage = 'security';
      }
      return rest.subarray(12);
    }
    if (stage === 'security') {
      if (rest.length < 1) return undefined;
      if (rest[0] !== SECURITY_NONE) {
        fail(`unsupported security type ${rest[0]}`);
        return undefined;
      }
      if (minor >= 8) options.send(new Uint8Array(4)); // SecurityResult OK
      stage = 'clientInit';
      return rest.subarray(1);
    }
    // ClientInit: the shared flag.
    if (rest.length < 1) return undefined;
    options.send(serverInit());
    stage = 'normal';
    dirty = [screen];
    return rest.subarray(1);
  };

  return {
    /** Sends the server's ProtocolVersion; call once the socket is open. */
    start() {
      options.send(new TextEncoder().encode(VERSION));
    },
    /** Bytes from the client, in any chunking. */
    receive(chunk: Uint8Array) {
      if (closed()) return;
      const joined = concat([buffer, chunk]);
      let rest: Uint8Array = joined;
      while (rest.length > 0 && !closed()) {
        if (stage !== 'normal') {
          const next = handshake(rest);
          if (next === undefined) break;
          rest = next;
          continue;
        }
        const length = messageLength(rest);
        if (length === 'unknown') {
          fail(`unknown RFB client message ${rest[0]}`);
          break;
        }
        if (length === undefined || rest.length < length) break;
        handleMessage(rest.subarray(0, length));
        rest = rest.subarray(length);
      }
      buffer = rest.slice();
      flush();
    },
    /** Marks a region changed; it goes out with the next update the client asks for. */
    invalidate(rect: Rect) {
      const clipped = intersect(rect, screen);
      if (!clipped) return;
      dirty = addDirty(dirty, clipped);
      flush();
    },
    close() {
      stage = 'closed';
    },
    /** For tests and diagnostics. */
    state: () => ({
      stage,
      encodings,
      format,
      updates,
      requested,
      dirty: dirty.length,
    }),
  };
}
