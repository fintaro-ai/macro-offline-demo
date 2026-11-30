import { svgTextFromDataUrl } from '@core/component/LexicalMarkdown/component/accessory/mermaid-export';
import {
  HOSTILE_DIAGRAMS,
  SEQUENCE_DIAGRAMS,
} from '@core/component/LexicalMarkdown/component/core/browser-test/mermaid-hostile';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { drawMermaid } from './draw';
import { installDomShim } from './shim';

// The real renderer on the worker's DOM stand-in (`shim.ts`), the path the
// render worker takes. Anything that would reach the network is a spy that
// records the call and throws, like the worker's network lock.
const network = vi.fn(() => {
  throw new Error('network');
});

beforeAll(() => {
  installDomShim(globalThis);
  for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'Image']) {
    vi.stubGlobal(name, network);
  }
});
afterEach(() => network.mockClear());

const ICON = 'https://mermaid-external.invalid/a.png';

describe('drawing a sequence diagram in the worker', () => {
  it('draws a plain diagram with its actors and messages', async () => {
    const result = await drawMermaid(
      [
        'sequenceDiagram',
        '  participant A as Alice',
        '  participant B as Bob',
        '  A->>B: Hello',
        '  Note over A,B: A note',
      ].join('\n')
    );
    expect(result.ok).toBe(true);
    const svg = result.ok ? result.svg : '';
    expect(svg).toContain('aria-roledescription="sequence"');
    for (const word of ['Alice', 'Bob', 'Hello', 'A note']) {
      expect(svg).toContain(word);
    }
    expect(network).not.toHaveBeenCalled();
  });

  it('draws properties and details and makes no network call or image', async () => {
    const result = await drawMermaid(
      [
        'sequenceDiagram',
        '  participant A',
        '  participant B',
        `  properties A: {"icon":"${ICON}"}`,
        '  details A: https://mermaid-external.invalid/b.png',
        '  A->>B: Hello',
      ].join('\n')
    );
    expect(result.ok).toBe(true);
    expect(network).not.toHaveBeenCalled();
  });

  it('refuses a diagram of too many messages before drawing', async () => {
    const source = `sequenceDiagram\n${'A->>B: x\n'.repeat(501)}`;
    const result = await drawMermaid(source);
    expect(result).toEqual({
      ok: false,
      message: expect.stringMatching(/too many nodes/i),
      reason: 'too_complex',
    });
  });
});

/** What an SVG still has that could load something or run when it is opened. */
function hazards(svg: string): string[] {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const found: string[] = [];
  for (const el of [doc.documentElement, ...doc.querySelectorAll('*')]) {
    const tag = el.localName.toLowerCase();
    if (['image', 'foreignobject', 'script', 'iframe'].includes(tag)) {
      found.push(tag);
    }
    for (const attr of el.attributes) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) found.push(`${tag}@${name}`);
      if (
        (name === 'href' || name === 'xlink:href') &&
        !attr.value.startsWith('#')
      ) {
        found.push(`${tag}@${name}`);
      }
    }
  }
  return found;
}

describe('the drawn picture that leaves the worker', () => {
  const diagrams = {
    ...SEQUENCE_DIAGRAMS,
    ...HOSTILE_DIAGRAMS,
    'sequence-link': [
      'sequenceDiagram',
      '  participant A',
      '  link A: Docs @ https://mermaid-external.invalid/docs',
      '  A->>A: x',
    ],
  };

  it.each(Object.entries(diagrams))(
    '%s has no image, handler or external link',
    async (_id, lines) => {
      const result = await drawMermaid(lines.join('\n'));
      expect(result.ok).toBe(true);
      const svg = result.ok ? result.svg : '';
      expect(svg).toContain('<svg');
      expect(hazards(svg)).toEqual([]);
      expect(svg).not.toContain('mermaid-external.invalid');
      expect(network).not.toHaveBeenCalled();
    }
  );

  it('keeps the drawing: actors, messages and the popup link text', async () => {
    const result = await drawMermaid(
      SEQUENCE_DIAGRAMS['sequence-plain']!.join('\n')
    );
    const svg = result.ok ? result.svg : '';
    for (const word of ['Alice', 'Bob', 'Hello', 'A note', 'Every minute']) {
      expect(svg).toContain(word);
    }
    expect(svg).toContain('aria-roledescription="sequence"');
  });

  it('is what an export and the zoom view get: the data URL holds the same clean text', async () => {
    const result = await drawMermaid(
      SEQUENCE_DIAGRAMS['sequence-properties-icon']!.join('\n')
    );
    const svg = result.ok ? result.svg : '';
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    expect(hazards(svgTextFromDataUrl(url))).toEqual([]);
  });
});
