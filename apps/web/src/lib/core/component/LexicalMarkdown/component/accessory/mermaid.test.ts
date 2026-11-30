import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setMermaidWorkerFactory } from '../../../../../workers/mermaid/client';
import { InProcessMermaidWorker } from '../../../../../workers/mermaid/in-process-worker';
import type { MermaidWorkerPort } from '../../../../../workers/mermaid/protocol';

const mermaid = vi.hoisted(() => ({
  initialize: vi.fn(),
  parse: vi.fn(),
  render: vi.fn(),
  mermaidAPI: { getDiagramFromText: vi.fn() },
}));
vi.mock('mermaid', () => ({ default: mermaid }));

const diagramOf = (
  vertices: Record<string, object>,
  type = 'flowchart-v2',
  edges: object[] = []
) => ({
  type,
  db: {
    getVertices: () => new Map(Object.entries(vertices)),
    getEdges: () => edges,
  },
});

const sequenceOf = (
  actors: string[],
  messages: object[] = [],
  boxes: object[] | undefined = []
) => ({
  type: 'sequence',
  db: {
    getActors: () => new Map(actors.map((name) => [name, { name }])),
    getMessages: () => messages,
    getBoxes: () => boxes,
  },
});

import {
  findForbiddenMermaid,
  findForbiddenMermaidDiagram,
  isMermaidLanguage,
  isMermaidTypeAllowed,
  MERMAID_CONFIG,
  MERMAID_MAX_SOURCE_LENGTH,
  MERMAID_MAX_SVG_LENGTH,
  MERMAID_SECURE_KEYS,
  mermaidDiagramType,
  mermaidErrorMessage,
  renderMermaid,
  SVG_TOO_LARGE_MESSAGE,
  stripMermaidComments,
  TIMED_OUT_MESSAGE,
} from './mermaid';

// The worker draws in this thread, so the renderer mock above sees every call.
beforeEach(() => setMermaidWorkerFactory(() => new InProcessMermaidWorker()));
afterEach(() => setMermaidWorkerFactory(undefined));

describe('mermaid configuration', () => {
  it('draws labels as SVG text under the strict security level', () => {
    expect(MERMAID_CONFIG.securityLevel).toBe('strict');
    expect(MERMAID_CONFIG.startOnLoad).toBe(false);
    expect(MERMAID_CONFIG.htmlLabels).toBe(false);
    expect(MERMAID_CONFIG.flowchart.htmlLabels).toBe(false);
  });

  it('keeps a diagram from changing the label mode or injecting CSS', () => {
    expect(MERMAID_CONFIG.secure).toEqual(MERMAID_SECURE_KEYS);
    for (const key of [
      'secure',
      'securityLevel',
      'startOnLoad',
      'maxTextSize',
      'suppressErrorRendering',
      'maxEdges',
      'htmlLabels',
      'flowchart',
      'themeCSS',
      'fontFamily',
      'themeVariables',
    ])
      expect(MERMAID_CONFIG.secure).toContain(key);
  });
});

describe('findForbiddenMermaid', () => {
  it.each([
    ['A@{ img: "https://x.test/a.png", w: 1 }'],
    ['A@{shape: "icon", IMG : \'https://x.test/a.png\'}'],
    ['A@{ "img":"https://x.test/a.png" }'],
    ['A@{\n  label: "x"\n  img: "https://x.test/a.png"\n}'],
    ['A@{ label: "}", img: "https://x.test/a.png" }'],
    ['A@{ label: "a}b", img: "https://x.test/a.png" }'],
    ['A@{ "i\\x6dg": "https://x.test/a.png" }'],
    ['A@{ shape: rect }'],
  ])('refuses any @{ shape: %j', (source) => {
    expect(findForbiddenMermaid(`flowchart TD\n  ${source}`)).toMatch(
      /^Shape properties with @\{ \}/
    );
  });

  it.each([
    ['classDef a fill:#fff,background:url(https://x.test/a.png)'],
    ['classDef a background:URL (https://x.test/a.png)'],
    ['style A background:image-set("https://x.test/a.png" 1x)'],
    ['classDef a fill:#fff;@import "https://x.test/a.css"'],
    ['classDef a background:u\\72l(https://x.test/a.png)'],
  ])('refuses a style that loads a URL: %j', (statement) => {
    expect(
      findForbiddenMermaid(`flowchart TD\n  A-->B\n  ${statement}`)
    ).toMatch(/^Diagram styles that load a URL/);
  });

  it.each([
    ['A@%%{init: {}}%%{ img: "https://x.test/a.png" }'],
    ['A@%%{wrap}%%{ img: "https://x.test/a.png" }'],
    ['A@%%{init: {}}%%{ shape: icon }'],
    ['A-->B %%{init: {}}%%'],
    ['A@%%{\n  init: {}\n}%%{ img: "https://x.test/a.png" }'],
  ])('refuses a directive anywhere after the first statement: %j', (source) => {
    expect(findForbiddenMermaid(`flowchart TD\n  ${source}`)).toMatch(
      /^Directives with %%\{ \}%% are not supported/
    );
  });

  it('refuses a directive that is followed by more text on its line', () => {
    expect(
      findForbiddenMermaid('%%{init: {}}%%{ img: "x" }\nflowchart TD\n A-->B')
    ).toMatch(/^Directives/);
  });

  it('still allows init directives on their own lines before the diagram', () => {
    expect(
      findForbiddenMermaid(
        '%%{init: {"theme":"dark"}}%%\n%%{wrap}%%\nflowchart TD\n  A-->B'
      )
    ).toBeUndefined();
  });

  it('lets ordinary diagrams through', () => {
    expect(
      findForbiddenMermaid(
        'flowchart TD\n  A[Image of a cat] --> B\n  classDef a fill:#fff,stroke:#000\n  class A a\n  style B fill:#f00'
      )
    ).toBeUndefined();
  });
});

describe('findForbiddenMermaidDiagram', () => {
  it.each([
    [{ img: 'https://x.test/a.png' }],
    [{ icon: 'fa:car' }],
    [{ assetUrl: 'https://x.test/a.png' }],
    [{ type: 'imageSquare' }],
    [{ type: 'icon' }],
    [{ type: 'iconCircle' }],
    [{ type: 'iconRounded' }],
    [{ type: 'iconSquare' }],
  ])('refuses a node with %j', (node) => {
    expect(
      findForbiddenMermaidDiagram(diagramOf({ A: { text: 'A' }, B: node }))
    ).toMatch(/image or icon nodes are not supported/);
  });

  it('lets plain nodes through', () => {
    expect(
      findForbiddenMermaidDiagram(
        diagramOf({
          A: { text: 'A', type: 'square', link: 'https://x.test/' },
          B: { text: 'Image of a cat', type: 'round', assetWidth: 3 },
        })
      )
    ).toBeUndefined();
  });

  it('lets a sequence diagram through: its actors are not nodes', () => {
    expect(
      findForbiddenMermaidDiagram(sequenceOf(['A', 'B'], [{ type: 0 }]))
    ).toBeUndefined();
  });

  it('fails closed when the diagram has no readable nodes', () => {
    expect(findForbiddenMermaidDiagram(undefined)).toBeDefined();
    expect(findForbiddenMermaidDiagram({})).toBeDefined();
    expect(findForbiddenMermaidDiagram({ db: {} })).toBeDefined();
    expect(
      findForbiddenMermaidDiagram({
        db: {
          getVertices: () => {
            throw new Error('boom');
          },
        },
      })
    ).toBeDefined();
    expect(
      findForbiddenMermaidDiagram({ db: { getVertices: () => ({}) } })
    ).toBeDefined();
  });
});

describe('isMermaidTypeAllowed', () => {
  it.each(['flowchart', 'flowchart-v2', 'sequence'])('draws %s', (type) => {
    expect(isMermaidTypeAllowed(type)).toBe(true);
  });

  it.each(['kanban', 'architecture', 'mindmap', 'class', 'er', 'unknown', ''])(
    'refuses %j',
    (type) => {
      expect(isMermaidTypeAllowed(type)).toBe(false);
    }
  );
});

describe('isMermaidLanguage', () => {
  it('matches the fence language regardless of case', () => {
    expect(isMermaidLanguage('mermaid')).toBe(true);
    expect(isMermaidLanguage('Mermaid')).toBe(true);
    expect(isMermaidLanguage('svg')).toBe(false);
    expect(isMermaidLanguage(null)).toBe(false);
  });
});

describe('mermaidDiagramType', () => {
  it.each([
    ['graph TD\n  A-->B', 'flowchart'],
    ['flowchart LR\n  A-->B', 'flowchart'],
    ['sequenceDiagram\n  A->>B: hi', 'sequence'],
    ['%% a comment\n\n  classDiagram\n  A <|-- B', 'class'],
    ['%%{init: {"theme":"dark"}}%%\nstateDiagram-v2\n  [*] --> A', 'state'],
    ['---\ntitle: T\n---\nerDiagram\n  A ||--o{ B : has', 'er'],
    ['hello world', 'unknown'],
    ['', 'unknown'],
  ])('reads %j as %s', (source, type) => {
    expect(mermaidDiagramType(source)).toBe(type);
  });
});

describe('mermaidErrorMessage', () => {
  it('names the line and what was expected, not the quoted source', () => {
    const message = mermaidErrorMessage(
      new Error(
        "Parse error on line 2:\n...TD\n  A--> \n-----------^\nExpecting 'SEMI', 'NEWLINE', got 'EOF'"
      )
    );
    expect(message).toBe(
      "Syntax error on line 2: Expecting 'SEMI', 'NEWLINE', got 'EOF'"
    );
  });

  it('explains an unknown diagram type', () => {
    expect(
      mermaidErrorMessage(
        new Error('No diagram type detected matching given configuration')
      )
    ).toMatch(/^Unknown diagram type.*sequenceDiagram/);
  });

  it('falls back to a short message for anything else', () => {
    expect(mermaidErrorMessage(new Error(''))).toBe(
      'The diagram could not be drawn.'
    );
    expect(mermaidErrorMessage(new Error('x'.repeat(500))).length).toBe(160);
  });
});

describe('renderMermaid', () => {
  beforeEach(() => {
    mermaid.render.mockReset();
    mermaid.parse.mockReset();
    mermaid.mermaidAPI.getDiagramFromText.mockReset();
    mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue(
      diagramOf({ A: { text: 'A' } })
    );
  });

  it('initializes the renderer once with the strict configuration', async () => {
    mermaid.render.mockResolvedValue({ svg: '<svg></svg>' });
    await renderMermaid('graph TD\n A-->B');
    await renderMermaid('graph TD\n A-->C');
    expect(mermaid.initialize).toHaveBeenCalledTimes(1);
    expect(mermaid.initialize).toHaveBeenCalledWith(MERMAID_CONFIG);
  });

  it('returns the SVG as an image data URL, never as markup', async () => {
    mermaid.render.mockResolvedValue({ svg: '<svg a="b c"></svg>' });
    const result = await renderMermaid('graph TD\n A-->B');
    expect(result).toEqual({
      ok: true,
      url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent('<svg a="b c"></svg>')}`,
    });
  });

  it('declares the xlink namespace for fragment references, so the image decodes', async () => {
    mermaid.render.mockResolvedValue({
      svg: '<svg xmlns="http://www.w3.org/2000/svg" id="a"><use xlink:href="#m"/></svg>',
    });
    const result = await renderMermaid(
      'graph TD\n A-->B\n click A "https://x.test/"'
    );
    expect(result.ok).toBe(true);
    const markup = decodeURIComponent(
      (result.ok ? result.url : '').replace(/^[^,]*,/, '')
    );
    expect(markup).toContain(
      '<svg xmlns:xlink="http://www.w3.org/1999/xlink" '
    );
    expect(markup.match(/xmlns:xlink=/g)).toHaveLength(1);
    expect(markup).toContain('xlink:href="#m"');
  });

  it('refuses an external image before the renderer is asked to draw', async () => {
    const result = await renderMermaid(
      'flowchart TD\n  A@{ img: "https://x.test/a.png" }'
    );
    expect(result).toEqual({
      ok: false,
      message: 'Shape properties with @{ } are not supported in diagrams.',
    });
    expect(mermaid.parse).not.toHaveBeenCalled();
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('refuses a directive that hides a shape before the renderer parses', async () => {
    const result = await renderMermaid(
      'flowchart TD\n  A@%%{init: {}}%%{ img: "https://x.test/a.png" }'
    );
    expect(result).toEqual({
      ok: false,
      message: expect.stringMatching(
        /^Directives with %%\{ \}%% are not supported/
      ),
    });
    expect(mermaid.parse).not.toHaveBeenCalled();
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('refuses a parsed diagram with an image node before drawing', async () => {
    mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue(
      diagramOf({ A: { text: 'A', img: 'https://x.test/a.png' } })
    );
    const result = await renderMermaid('flowchart TD\n  A-->B');
    expect(result).toEqual({
      ok: false,
      message: expect.stringMatching(/image or icon nodes are not supported/),
    });
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('refuses the diagram when its nodes cannot be read', async () => {
    mermaid.mermaidAPI.getDiagramFromText.mockRejectedValue(new Error('boom'));
    const result = await renderMermaid('flowchart TD\n  A-->B');
    expect(result.ok).toBe(false);
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('refuses a diagram type that is not allowed before drawing', async () => {
    mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue(
      diagramOf({ A: { text: 'A' } }, 'kanban')
    );
    const result = await renderMermaid('kanban\n  todo[Todo]');
    expect(result).toEqual({
      ok: false,
      message:
        'This diagram type is not supported. Use flowchart, graph or sequenceDiagram.',
    });
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('draws a sequence diagram whose actors carry an icon URL: the picture loads nothing', async () => {
    const source =
      'sequenceDiagram\n  participant A\n  properties A: {"icon":"https://x.test/a.png"}\n  details A: https://x.test/b.png\n  A->>B: hi';
    mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue(
      sequenceOf(['A', 'B'], [{ type: 0 }])
    );
    mermaid.render.mockResolvedValue({
      svg: '<svg><image href="https://x.test/a.png"/></svg>',
    });
    const result = await renderMermaid(source);
    expect(result).toEqual({
      ok: true,
      url: expect.stringMatching(/^data:image\/svg\+xml;charset=utf-8,/),
    });
    const markup = decodeURIComponent(
      (result.ok ? result.url : '').replace(/^[^,]*,/, '')
    );
    expect(markup).toMatch(/^<svg\b/);
    expect(markup).not.toMatch(/<image\b|x\.test/i);
    expect(mermaid.render).toHaveBeenCalledTimes(1);
  });

  it('counts a sequence diagram by actors, messages and boxes: 500 draw, 501 do not', async () => {
    const messages = (n: number) => new Array(n).fill({ type: 0 });
    mermaid.render.mockResolvedValue({ svg: '<svg></svg>' });
    mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue(
      sequenceOf(['A', 'B'], messages(497), [{}])
    );
    expect((await renderMermaid('sequenceDiagram\n  A->>B: a')).ok).toBe(true);
    mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue(
      sequenceOf(['A', 'B'], messages(498), [{}])
    );
    mermaid.render.mockClear();
    expect(await renderMermaid('sequenceDiagram\n  A->>B: b')).toEqual({
      ok: false,
      message: expect.stringMatching(/too many nodes/i),
    });
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('refuses a sequence diagram whose actors, messages or boxes cannot be counted', async () => {
    const broken = [
      { type: 'sequence', db: {} },
      { type: 'sequence', db: { getActors: () => new Map() } },
      {
        type: 'sequence',
        db: { getActors: () => ({}), getMessages: () => [] },
      },
      {
        type: 'sequence',
        db: { getActors: () => new Map(), getMessages: () => ({}) },
      },
      {
        type: 'sequence',
        db: {
          getActors: () => new Map(),
          getMessages: () => [],
          getBoxes: () => undefined,
        },
      },
      {
        type: 'sequence',
        db: {
          getActors: () => {
            throw new Error('boom');
          },
          getMessages: () => [],
          getBoxes: () => [],
        },
      },
    ];
    for (const diagram of broken) {
      mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue(diagram);
      const result = await renderMermaid('sequenceDiagram\n  A->>B: x');
      expect(result.ok).toBe(false);
    }
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('reports a parse error as a message without drawing', async () => {
    mermaid.mermaidAPI.getDiagramFromText.mockRejectedValue(
      new Error("Parse error on line 2:\nExpecting 'SEMI'")
    );
    const result = await renderMermaid('graph TD\n A--');
    expect(result).toEqual({
      ok: false,
      message: "Syntax error on line 2: Expecting 'SEMI'",
    });
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('reports a syntax error as a message and removes scratch elements', async () => {
    mermaid.render.mockImplementation(async (id: string) => {
      for (const scratch of [id, `d${id}`]) {
        const element = document.createElement('div');
        element.id = scratch;
        document.body.append(element);
      }
      throw new Error("Parse error on line 1:\nExpecting 'SEMI'");
    });
    const result = await renderMermaid('graph TD\n A--');
    expect(result).toEqual({
      ok: false,
      message: "Syntax error on line 1: Expecting 'SEMI'",
    });
    expect(document.querySelectorAll('[id^="macro-mermaid-"]')).toHaveLength(0);
    expect(document.querySelectorAll('[id^="dmacro-mermaid-"]')).toHaveLength(
      0
    );
  });
});

describe('source length and filter cost', () => {
  const HEAD = 'flowchart TD\n';
  const MAX = MERMAID_MAX_SOURCE_LENGTH;
  const BUDGET_MS = 100;
  const payloads: Record<string, string> = {
    'blank lines': HEAD + '\n'.repeat(MAX - HEAD.length - 1),
    'space lines': HEAD + ' \n'.repeat((MAX - HEAD.length - 1) / 2),
    'tab lines': HEAD + '\t\n'.repeat((MAX - HEAD.length - 1) / 2),
    'comment openers': HEAD + '/*x'.repeat((MAX - HEAD.length - 1) / 3),
    'directive openers': HEAD + '%%{'.repeat((MAX - HEAD.length - 1) / 3),
    'url words': HEAD + 'url '.repeat((MAX - HEAD.length - 1) / 4),
    'style words': HEAD + 'style '.repeat((MAX - HEAD.length - 1) / 6),
  };

  it.each(Object.entries(payloads))(
    'filters %s within the budget',
    (_name, source) => {
      expect(source.length).toBeLessThanOrEqual(MAX);
      const start = performance.now();
      findForbiddenMermaid(source);
      expect(performance.now() - start).toBeLessThan(BUDGET_MS);
    }
  );

  it('refuses a source over the renderer text limit before any filter', () => {
    const source = HEAD + '\n'.repeat(MAX);
    const start = performance.now();
    expect(findForbiddenMermaid(source)).toMatch(/too large/i);
    expect(performance.now() - start).toBeLessThan(BUDGET_MS);
  });

  it('accepts a source of exactly the limit', () => {
    const row = `${'A-->B;'.repeat(8)}\n`;
    const source = (HEAD + row.repeat(MAX)).slice(0, MAX);
    expect(source.length).toBe(MAX);
    expect(findForbiddenMermaid(source)).toBeUndefined();
  });

  it('renders nothing for an oversized source and never loads the renderer', async () => {
    mermaid.parse.mockReset();
    mermaid.render.mockReset();
    const result = await renderMermaid(HEAD + '\n'.repeat(MAX));
    expect(result).toEqual({
      ok: false,
      message: expect.stringMatching(/too large/i),
    });
    expect(mermaid.parse).not.toHaveBeenCalled();
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('runs the checks and the drawing of two diagrams one after the other', async () => {
    mermaid.parse.mockReset();
    mermaid.render.mockReset();
    mermaid.mermaidAPI.getDiagramFromText.mockReset();
    const events: string[] = [];
    const step = (name: string) => async (source: string) => {
      events.push(`${name}:start`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      events.push(`${name}:end`);
      return source;
    };
    mermaid.mermaidAPI.getDiagramFromText.mockImplementation(async () => {
      await step('diagram')('');
      return diagramOf({ A: { text: 'A' } });
    });
    mermaid.render.mockImplementation(async () => {
      await step('render')('');
      return { svg: '<svg></svg>' };
    });
    await Promise.all([
      renderMermaid('graph TD\n A-->B'),
      renderMermaid('graph TD\n A-->C'),
    ]);
    expect(events).toEqual([
      ...['diagram', 'render'].flatMap((n) => [`${n}:start`, `${n}:end`]),
      ...['diagram', 'render'].flatMap((n) => [`${n}:start`, `${n}:end`]),
    ]);
  });
});

describe('load limits', () => {
  const HEAD = 'graph TD\n';
  const BUDGET_MS = 100;
  const renderTimed = async (source: string) => {
    const start = performance.now();
    const result = await renderMermaid(source);
    return { result, ms: performance.now() - start };
  };

  beforeEach(() => {
    mermaid.render.mockReset();
    mermaid.parse.mockReset();
    mermaid.mermaidAPI.getDiagramFromText.mockReset();
    mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue(
      diagramOf({ A: { text: 'A' } })
    );
    mermaid.render.mockResolvedValue({ svg: '<svg></svg>' });
  });

  it('refuses a long run of blank lines before the renderer parses', async () => {
    const { result, ms } = await renderTimed(HEAD + ' \n'.repeat(4000) + 'A');
    expect(result).toEqual({
      ok: false,
      message: expect.stringMatching(/blank space/i),
    });
    expect(mermaid.mermaidAPI.getDiagramFromText).not.toHaveBeenCalled();
    expect(mermaid.render).not.toHaveBeenCalled();
    expect(ms).toBeLessThan(BUDGET_MS);
  });

  it('refuses 25000 blank lines quickly, without loading the parser', async () => {
    const { result, ms } = await renderTimed(HEAD + ' \n'.repeat(25000) + 'A');
    expect(result.ok).toBe(false);
    expect(mermaid.mermaidAPI.getDiagramFromText).not.toHaveBeenCalled();
    expect(ms).toBeLessThan(BUDGET_MS);
  });

  it('refuses a line that is too long', async () => {
    const { result } = await renderTimed(
      HEAD + 'A-->B;'.repeat(400) // one 2400 character line
    );
    expect(result).toEqual({
      ok: false,
      message: expect.stringMatching(/too long/i),
    });
    expect(mermaid.mermaidAPI.getDiagramFromText).not.toHaveBeenCalled();
  });

  it('refuses too many lines', async () => {
    const { result } = await renderTimed(HEAD + 'A\n'.repeat(2001));
    expect(result).toEqual({
      ok: false,
      message: expect.stringMatching(/too large/i),
    });
    expect(mermaid.mermaidAPI.getDiagramFromText).not.toHaveBeenCalled();
  });

  it('refuses 3000 single nodes without drawing them', async () => {
    const alphabet =
      'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const names = Array.from(
      { length: 3000 },
      (_, i) => `${alphabet[Math.floor(i / 62)]}${alphabet[i % 62]}`
    );
    const rows: string[] = [];
    for (let i = 0; i < names.length; i += 10) {
      rows.push(names.slice(i, i + 10).join(';'));
    }
    const source = HEAD + rows.join('\n');
    expect(source.length).toBeLessThanOrEqual(MERMAID_MAX_SOURCE_LENGTH);
    mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue(
      diagramOf(Object.fromEntries(names.map((n) => [n, { text: n }])))
    );
    const { result, ms } = await renderTimed(source);
    expect(result).toEqual({
      ok: false,
      message: expect.stringMatching(/too many nodes/i),
    });
    expect(mermaid.render).not.toHaveBeenCalled();
    expect(ms).toBeLessThan(1000);
  });

  it('counts links with nodes: 500 draw, 501 do not', async () => {
    const vertices = Object.fromEntries(
      Array.from({ length: 300 }, (_, i) => [`n${i}`, { text: 'x' }])
    );
    mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue(
      diagramOf(vertices, 'flowchart-v2', new Array(200).fill({}))
    );
    expect((await renderMermaid(`${HEAD}A-->B`)).ok).toBe(true);
    mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue(
      diagramOf(vertices, 'flowchart-v2', new Array(201).fill({}))
    );
    expect(await renderMermaid(`${HEAD}A-->C`)).toEqual({
      ok: false,
      message: expect.stringMatching(/too many nodes/i),
    });
  });

  it('refuses a diagram whose links cannot be counted', async () => {
    mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue({
      type: 'flowchart-v2',
      db: { getVertices: () => new Map([['A', { text: 'A' }]]) },
    });
    const result = await renderMermaid(`${HEAD}A-->B`);
    expect(result.ok).toBe(false);
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('parses a diagram once itself and reads its type from that parse', async () => {
    await renderMermaid(`${HEAD}A-->D`);
    expect(mermaid.parse).not.toHaveBeenCalled();
    expect(mermaid.mermaidAPI.getDiagramFromText).toHaveBeenCalledTimes(1);
    expect(mermaid.render).toHaveBeenCalledTimes(1);
  });

  it('drops a queued run whose signal was aborted', async () => {
    const controller = new AbortController();
    const first = renderMermaid(`${HEAD}A-->E`);
    const second = renderMermaid(`${HEAD}A-->F`, controller.signal);
    controller.abort();
    await first;
    expect((await second).ok).toBe(false);
    expect(mermaid.mermaidAPI.getDiagramFromText).toHaveBeenCalledTimes(1);
    expect(mermaid.render).toHaveBeenCalledTimes(1);
  });

  describe('comment removal', () => {
    it('strips closed comments and keeps an unterminated one', () => {
      expect(stripMermaidComments('a/* x */b/* y */c')).toBe('abc');
      expect(stripMermaidComments('a/* x')).toBe('a/* x');
      expect(stripMermaidComments('a/*x/*x*/b')).toBe('ab');
    });

    it('sees a URL after an unterminated comment opener', () => {
      expect(
        findForbiddenMermaid(`${HEAD}/* open\nclassDef a fill:url(x)`)
      ).toBeDefined();
      expect(findForbiddenMermaid(`${HEAD}A/* url( */B`)).toBeUndefined();
    });

    it('removes 200000 unterminated openers in linear time', () => {
      const source = 'flowchart TD\n' + '/*x'.repeat(200_000);
      const start = performance.now();
      expect(stripMermaidComments(source)).toBe(source);
      expect(performance.now() - start).toBeLessThan(BUDGET_MS);
    });

    it('filters a source of unterminated openers just under the limit quickly', () => {
      const head = 'flowchart TD\n';
      const source =
        head +
        '/*x'.repeat(Math.floor((MERMAID_MAX_SOURCE_LENGTH - head.length) / 3));
      expect(source.length).toBeLessThanOrEqual(MERMAID_MAX_SOURCE_LENGTH);
      const start = performance.now();
      findForbiddenMermaid(source);
      expect(performance.now() - start).toBeLessThan(BUDGET_MS);
    });
  });
});

describe('drawing in a worker with a hard limit', () => {
  const SOURCE = 'graph TD\n A-->B';

  /** A worker that takes the job and answers with `answer` (or never). */
  const fakeWorker = (answer?: (id: number) => unknown) => {
    const worker = {
      terminate: vi.fn(),
      onmessage: null as MermaidWorkerPort['onmessage'],
      onerror: null as MermaidWorkerPort['onerror'],
      onmessageerror: null as MermaidWorkerPort['onmessageerror'],
      postMessage: vi.fn(({ id }: { id: number }) => {
        if (answer) {
          queueMicrotask(() => worker.onmessage?.({ data: answer(id) }));
        }
      }),
    };
    return worker;
  };

  afterEach(() => vi.useRealTimers());

  it('ends a worker that never answers and says the diagram took too long', async () => {
    vi.useFakeTimers();
    const worker = fakeWorker();
    setMermaidWorkerFactory(() => worker);
    const pending = renderMermaid(SOURCE);
    await vi.advanceTimersByTimeAsync(4999);
    expect(worker.terminate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(await pending).toEqual({ ok: false, message: TIMED_OUT_MESSAGE });
  });

  it('gives the next diagram a fresh worker after a time-out', async () => {
    vi.useFakeTimers();
    const stuck = fakeWorker();
    const fresh = fakeWorker((id) => ({
      id,
      workerMs: 3,
      result: { ok: true, svg: '<svg></svg>' },
    }));
    const workers = [stuck, fresh];
    setMermaidWorkerFactory(() => workers.shift() as MermaidWorkerPort);
    const first = renderMermaid(SOURCE);
    const second = renderMermaid('graph TD\n A-->C');
    await vi.advanceTimersByTimeAsync(5000);
    expect((await first).ok).toBe(false);
    expect((await second).ok).toBe(true);
    expect(fresh.postMessage).toHaveBeenCalledTimes(1);
    expect(fresh.terminate).not.toHaveBeenCalled();
  });

  it('drops an SVG over the cap', async () => {
    const svg = 'x'.repeat(MERMAID_MAX_SVG_LENGTH + 1);
    const worker = fakeWorker((id) => ({
      id,
      workerMs: 1,
      result: { ok: true, svg },
    }));
    setMermaidWorkerFactory(() => worker);
    const result = await renderMermaid(SOURCE);
    expect(result).toEqual({ ok: false, message: SVG_TOO_LARGE_MESSAGE });
  });

  it('draws an SVG of exactly the cap', async () => {
    const svg = '<svg>'.padEnd(MERMAID_MAX_SVG_LENGTH, ' ');
    expect(svg.length).toBe(MERMAID_MAX_SVG_LENGTH);
    setMermaidWorkerFactory(() =>
      fakeWorker((id) => ({ id, workerMs: 1, result: { ok: true, svg } }))
    );
    expect((await renderMermaid(SOURCE)).ok).toBe(true);
  });

  it('says so when the worker fails, and ends it', async () => {
    const worker = fakeWorker();
    worker.postMessage.mockImplementation(() =>
      queueMicrotask(() => worker.onerror?.(new Event('error')))
    );
    setMermaidWorkerFactory(() => worker);
    const result = await renderMermaid(SOURCE);
    expect(result).toEqual({
      ok: false,
      message: expect.stringMatching(/stopped unexpectedly/),
    });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('says so when the worker cannot be started', async () => {
    setMermaidWorkerFactory(() => {
      throw new Error('no worker');
    });
    expect((await renderMermaid(SOURCE)).ok).toBe(false);
  });

  it('ends a worker that is drawing when its text is replaced', async () => {
    const worker = fakeWorker();
    setMermaidWorkerFactory(() => worker);
    const controller = new AbortController();
    const pending = renderMermaid(SOURCE, controller.signal);
    await vi.waitFor(() => expect(worker.postMessage).toHaveBeenCalled());
    controller.abort();
    expect(await pending).toEqual({
      ok: false,
      message: expect.stringMatching(/newer version/),
      superseded: true,
    });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('keeps every check in front of the worker', async () => {
    const worker = fakeWorker();
    setMermaidWorkerFactory(() => worker);
    const result = await renderMermaid(
      'flowchart TD\n  A@{ img: "https://x.test/a.png" }'
    );
    expect(result.ok).toBe(false);
    expect(worker.postMessage).not.toHaveBeenCalled();
  });

  it('reuses the worker for the next diagram', async () => {
    mermaid.render.mockResolvedValue({ svg: '<svg></svg>' });
    const created: unknown[] = [];
    setMermaidWorkerFactory(() => {
      const worker = new InProcessMermaidWorker();
      created.push(worker);
      return worker;
    });
    await renderMermaid(SOURCE);
    await renderMermaid('graph TD\n A-->C');
    expect(created).toHaveLength(1);
  });
});
