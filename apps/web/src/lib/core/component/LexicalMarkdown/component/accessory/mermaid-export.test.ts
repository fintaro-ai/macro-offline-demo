import { describe, expect, it, vi } from 'vitest';
import {
  MERMAID_PNG_SCALE,
  renderPngBlob,
  svgBlobFromDataUrl,
  svgSize,
} from './mermaid-export';

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="100%"><rect width="200" height="100"/></svg>';
const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** jsdom's Blob has no `text()`. */
function readText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe('svgBlobFromDataUrl', () => {
  it('returns the decoded svg text as an svg blob', async () => {
    const blob = svgBlobFromDataUrl(url);
    expect(blob.type).toBe('image/svg+xml');
    expect(await readText(blob)).toBe(svg);
  });

  it('reads a base64 data url', async () => {
    const encoded = `data:image/svg+xml;base64,${btoa(svg)}`;
    expect(await readText(svgBlobFromDataUrl(encoded))).toBe(svg);
  });

  it('refuses anything that is not an svg data url', () => {
    expect(() => svgBlobFromDataUrl('https://example.com/a.svg')).toThrow();
    expect(() => svgBlobFromDataUrl('data:text/html,<b>x</b>')).toThrow();
  });
});

describe('svgSize', () => {
  it('reads the view box', () => {
    expect(svgSize(svg)).toEqual({ width: 200, height: 100 });
  });

  it('falls back to numeric width and height', () => {
    expect(svgSize('<svg width="30" height="20.5"></svg>')).toEqual({
      width: 30,
      height: 20.5,
    });
  });

  it('is undefined when there is no usable size', () => {
    expect(svgSize('<svg width="100%"></svg>')).toBeUndefined();
  });
});

describe('renderPngBlob', () => {
  function setup(toBlob: (cb: (b: Blob | null) => void) => void) {
    const context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() };
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => context),
      toBlob: vi.fn((cb: (b: Blob | null) => void, _type?: string) =>
        toBlob(cb)
      ),
    };
    const image = { naturalWidth: 0, naturalHeight: 0 };
    return {
      context,
      canvas,
      image,
      deps: {
        loadImage: vi.fn(async () => image),
        createCanvas: vi.fn((w: number, h: number) => {
          canvas.width = w;
          canvas.height = h;
          return canvas;
        }),
      },
    };
  }

  it('draws the image on a scaled white canvas and returns the png', async () => {
    const png = new Blob(['png'], { type: 'image/png' });
    const { context, canvas, image, deps } = setup((cb) => cb(png));
    const out = await renderPngBlob(url, deps as never);
    expect(out).toBe(png);
    expect(deps.loadImage).toHaveBeenCalledWith(url);
    expect(canvas.width).toBe(200 * MERMAID_PNG_SCALE);
    expect(canvas.height).toBe(100 * MERMAID_PNG_SCALE);
    expect(context.fillStyle).toBe('#fff');
    expect(context.drawImage).toHaveBeenCalledWith(
      image,
      0,
      0,
      200 * MERMAID_PNG_SCALE,
      100 * MERMAID_PNG_SCALE
    );
    expect(canvas.toBlob.mock.calls[0]?.[1]).toBe('image/png');
  });

  it('keeps a huge diagram within the canvas limit', async () => {
    const big = `data:image/svg+xml,${encodeURIComponent('<svg viewBox="0 0 10000 5000"></svg>')}`;
    const { canvas, deps } = setup((cb) => cb(new Blob(['x'])));
    await renderPngBlob(big, deps as never);
    expect(Math.max(canvas.width, canvas.height)).toBeLessThanOrEqual(8192);
    expect(canvas.width / canvas.height).toBeCloseTo(2);
  });

  it('rejects when the canvas cannot make a png', async () => {
    const { deps } = setup((cb) => cb(null));
    await expect(renderPngBlob(url, deps as never)).rejects.toThrow();
  });

  it('rejects when the image does not load', async () => {
    const { deps } = setup((cb) => cb(new Blob(['x'])));
    deps.loadImage.mockRejectedValueOnce(new Error('load'));
    await expect(renderPngBlob(url, deps as never)).rejects.toThrow('load');
  });
});
