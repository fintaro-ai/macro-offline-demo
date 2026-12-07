import { encodeInput } from '@app/features/agent-screen/transports/rfb-input';
import { createRfbClientFilter } from '@app/features/agent-screen/transports/vnc-frame/client-filter';
import { describe, expect, it } from 'vitest';
import {
  addDirty,
  createRfbServer,
  encodePixels,
  type FramebufferSource,
  type PixelFormat,
  SERVER_PIXEL_FORMAT,
} from './screen-rfb';

/** A 4×2 picture whose pixel (x, y) is (x*10, y*10, 7). */
function source(): FramebufferSource & { reads: number } {
  const picture = {
    width: 4,
    height: 2,
    reads: 0,
    read(rect: { x: number; y: number; width: number; height: number }) {
      picture.reads += 1;
      const out = new Uint8ClampedArray(rect.width * rect.height * 4);
      for (let y = 0; y < rect.height; y++) {
        for (let x = 0; x < rect.width; x++) {
          const offset = (y * rect.width + x) * 4;
          out[offset] = (rect.x + x) * 10;
          out[offset + 1] = (rect.y + y) * 10;
          out[offset + 2] = 7;
          out[offset + 3] = 255;
        }
      }
      return out;
    },
  };
  return picture;
}

function pixelFormatMessage(format: PixelFormat): Uint8Array {
  const message = new Uint8Array(20);
  const view = new DataView(message.buffer);
  message[0] = 0;
  message[4] = format.bitsPerPixel;
  message[5] = format.depth;
  message[6] = format.bigEndian ? 1 : 0;
  message[7] = format.trueColor ? 1 : 0;
  view.setUint16(8, format.redMax);
  view.setUint16(10, format.greenMax);
  view.setUint16(12, format.blueMax);
  message[14] = format.redShift;
  message[15] = format.greenShift;
  message[16] = format.blueShift;
  return message;
}

function updateRequest(incremental: boolean, x = 0, y = 0, w = 4, h = 2) {
  const message = new Uint8Array(10);
  const view = new DataView(message.buffer);
  message[0] = 3;
  message[1] = incremental ? 1 : 0;
  view.setUint16(2, x);
  view.setUint16(4, y);
  view.setUint16(6, w);
  view.setUint16(8, h);
  return message;
}

/** Runs a server with noVNC's handshake, through the viewer's own filter. */
function connect(picture = source()) {
  const sent: Uint8Array[] = [];
  const keys: [number, boolean][] = [];
  const pointers: [number, number, number][] = [];
  const cut: string[] = [];
  const errors: string[] = [];
  const server = createRfbServer({
    name: 'Nova',
    source: picture,
    send: (bytes) => sent.push(bytes.slice()),
    onKey: (keysym, down) => keys.push([keysym, down]),
    onPointer: (x, y, buttons) => pointers.push([x, y, buttons]),
    onCutText: (text) => cut.push(text),
    onProtocolError: (message) => errors.push(message),
  });
  const filter = createRfbClientFilter();
  const fromClient = (bytes: Uint8Array) => {
    for (const message of filter.push(bytes)) server.receive(message);
  };
  return { server, sent, keys, pointers, cut, errors, fromClient, picture };
}

function handshake(client: ReturnType<typeof connect>) {
  client.server.start();
  client.fromClient(new TextEncoder().encode('RFB 003.008\n'));
  client.fromClient(new Uint8Array([1])); // security None
  client.fromClient(new Uint8Array([1])); // ClientInit, shared
}

describe('RFB server', () => {
  it('handshakes as RFB 3.8 with security None and names the desktop', () => {
    const client = connect();
    handshake(client);
    const [version, security, result, init] = client.sent;
    expect(new TextDecoder().decode(version)).toBe('RFB 003.008\n');
    expect([...security!]).toEqual([1, 1]);
    expect([...result!]).toEqual([0, 0, 0, 0]);
    const view = new DataView(init!.buffer);
    expect(view.getUint16(0)).toBe(4);
    expect(view.getUint16(2)).toBe(2);
    expect(init![4]).toBe(32);
    expect(new TextDecoder().decode(init!.subarray(24))).toBe('Nova');
    expect(client.server.state()).toMatchObject({ stage: 'normal' });
    expect(client.errors).toEqual([]);
  });

  it('answers the first request with the whole screen in the asked format', () => {
    const client = connect();
    handshake(client);
    client.fromClient(pixelFormatMessage(SERVER_PIXEL_FORMAT));
    client.fromClient(
      new Uint8Array([2, 0, 0, 1, 0, 0, 0, 0]) // SetEncodings: Raw
    );
    client.fromClient(updateRequest(false));
    const update = client.sent.at(-1)!;
    const view = new DataView(update.buffer);
    expect(update[0]).toBe(0);
    expect(view.getUint16(2)).toBe(1);
    expect([view.getUint16(4), view.getUint16(6)]).toEqual([0, 0]);
    expect([view.getUint16(8), view.getUint16(10)]).toEqual([4, 2]);
    expect(view.getInt32(12)).toBe(0);
    expect(update.length).toBe(16 + 4 * 2 * 4);
    // Pixel (3, 1): R G B X in memory.
    const offset = 16 + (1 * 4 + 3) * 4;
    expect([...update.subarray(offset, offset + 3)]).toEqual([30, 10, 7]);
  });

  it('sends only what changed, and only when asked', () => {
    const client = connect();
    handshake(client);
    client.fromClient(updateRequest(false));
    const count = client.sent.length;
    client.fromClient(updateRequest(true));
    expect(client.sent).toHaveLength(count);
    client.server.invalidate({ x: 1, y: 1, width: 2, height: 1 });
    expect(client.sent).toHaveLength(count + 1);
    const view = new DataView(client.sent.at(-1)!.buffer);
    expect([view.getUint16(4), view.getUint16(6)]).toEqual([1, 1]);
    expect([view.getUint16(8), view.getUint16(10)]).toEqual([2, 1]);
    // Nothing requested: the next change waits.
    client.server.invalidate({ x: 0, y: 0, width: 1, height: 1 });
    expect(client.sent).toHaveLength(count + 1);
  });

  it('converts to a 16-bit big-endian format', () => {
    const format: PixelFormat = {
      bitsPerPixel: 16,
      depth: 16,
      bigEndian: true,
      trueColor: true,
      redMax: 31,
      greenMax: 63,
      blueMax: 31,
      redShift: 11,
      greenShift: 5,
      blueShift: 0,
    };
    const bytes = encodePixels(new Uint8Array([255, 0, 255, 255]), format);
    expect([...bytes]).toEqual([0xf8, 0x1f]);
  });

  it('hands key, pointer and clipboard input to the caller', () => {
    const client = connect();
    handshake(client);
    for (const message of [
      ...encodeInput({ kind: 'key', keysym: 0x61, down: true }),
      ...encodeInput({ kind: 'pointer', x: 3, y: 1, buttons: 1 }),
    ]) {
      client.server.receive(message);
    }
    client.server.receive(new Uint8Array([6, 0, 0, 0, 0, 0, 0, 2, 0x68, 0x69]));
    expect(client.keys).toEqual([[0x61, true]]);
    expect(client.pointers).toEqual([[3, 1, 1]]);
    expect(client.cut).toEqual(['hi']);
  });

  it('reports an unknown message', () => {
    const client = connect();
    handshake(client);
    client.server.receive(new Uint8Array([99, 1, 2, 3]));
    expect(client.errors).toHaveLength(1);
  });

  it('merges touching dirty rectangles', () => {
    let dirty = addDirty([], { x: 0, y: 0, width: 10, height: 10 });
    dirty = addDirty(dirty, { x: 10, y: 0, width: 10, height: 10 });
    expect(dirty).toEqual([{ x: 0, y: 0, width: 20, height: 10 }]);
    dirty = addDirty(dirty, { x: 100, y: 100, width: 5, height: 5 });
    expect(dirty).toHaveLength(2);
  });
});
