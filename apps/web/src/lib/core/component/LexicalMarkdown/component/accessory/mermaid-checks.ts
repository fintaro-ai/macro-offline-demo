/**
 * @file The checks that decide whether the text of a `mermaid` code block may
 * be drawn, and the renderer configuration. Pure code with no DOM and no
 * telemetry, so the main thread and the render worker share it.
 *
 * The renderer can fetch what a diagram names while drawing (an image shape, a
 * CSS `url()`), so only flowcharts, graphs and sequence diagrams are drawn. A
 * sequence diagram's `properties` icon and `details` URLs are written into the
 * drawing as an `<image href>`; the render worker removes every `<image>`,
 * `<foreignObject>`, `on*` attribute and outside `href` from the SVG it returns
 * (`workers/mermaid/sanitize.ts`), the worker has no network, and the page's
 * image policy refuses the app's origin as well. `findForbiddenMermaid` refuses
 * `@{`, stray `%%{` directives and URL-loading CSS in the text, and
 * `findForbiddenMermaidDiagram` refuses image and icon nodes in the parsed
 * flowchart, before anything is drawn.
 */
import type { MermaidConfig } from 'mermaid';

export function isMermaidLanguage(language: string | null | undefined) {
  return language?.trim().toLowerCase() === 'mermaid';
}

/**
 * Keys a diagram's `%%{init}%%` directive or front matter may not set, at any
 * depth: the renderer's defaults plus the ones that would switch labels to
 * HTML (`htmlLabels`, or the whole `flowchart` block that holds it), inject CSS
 * (`themeCSS`, `fontFamily`, `themeVariables`) or otherwise change how the
 * picture is drawn.
 */
export const MERMAID_SECURE_KEYS = [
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
];

/**
 * `strict` encodes HTML in labels and, unlike the looser levels, cannot be
 * raised by a `%%{init}%%` directive inside the diagram. Labels are plain SVG
 * text (no foreignObject), and `useMaxWidth: false` makes the SVG carry its
 * own size, which a standalone image needs.
 */
export const MERMAID_CONFIG = {
  startOnLoad: false,
  securityLevel: 'strict',
  secure: MERMAID_SECURE_KEYS,
  htmlLabels: false,
  flowchart: { htmlLabels: false, useMaxWidth: false },
  sequence: { useMaxWidth: false },
  class: { htmlLabels: false, useMaxWidth: false },
  state: { useMaxWidth: false },
  er: { useMaxWidth: false },
  gantt: { useMaxWidth: false },
  pie: { useMaxWidth: false },
  journey: { useMaxWidth: false },
} satisfies MermaidConfig;

const DIAGRAM_TYPES: Record<string, string> = {
  graph: 'flowchart',
  flowchart: 'flowchart',
  'flowchart-elk': 'flowchart',
  sequencediagram: 'sequence',
  classdiagram: 'class',
  'classdiagram-v2': 'class',
  statediagram: 'state',
  'statediagram-v2': 'state',
  erdiagram: 'er',
  gantt: 'gantt',
  pie: 'pie',
  journey: 'journey',
  gitgraph: 'git',
  mindmap: 'mindmap',
  timeline: 'timeline',
  quadrantchart: 'quadrant',
  requirementdiagram: 'requirement',
  c4context: 'c4',
  sankey: 'sankey',
  'sankey-beta': 'sankey',
  'xychart-beta': 'xychart',
  block: 'block',
  'block-beta': 'block',
  packet: 'packet',
  'packet-beta': 'packet',
  architecture: 'architecture',
  'architecture-beta': 'architecture',
  kanban: 'kanban',
};

/**
 * The kind of diagram a source declares, from a fixed list, so it can label a
 * span without carrying any of the diagram's text. `unknown` when the first
 * statement is none of them.
 */
export function mermaidDiagramType(source: string): string {
  let text = source.trimStart();
  if (text.startsWith('---')) {
    const end = text.indexOf('\n---', 3);
    text = end === -1 ? '' : text.slice(end + 4);
  }
  for (const line of text.split('\n')) {
    const statement = line.trim();
    if (!statement || statement.startsWith('%%')) continue;
    const keyword = statement.split(/[\s;:{]/, 1)[0]?.toLowerCase() ?? '';
    return DIAGRAM_TYPES[keyword] ?? 'unknown';
  }
  return 'unknown';
}

const DIRECTIVE_MESSAGE =
  'Directives with %%{ }%% are not supported, except on their own lines before the diagram.';
const UNREADABLE_MESSAGE = 'The diagram could not be checked.';
const TOO_LARGE_MESSAGE = 'The diagram is too large to draw.';
const SHAPE_MESSAGE =
  'Shape properties with @{ } are not supported in diagrams.';
const EXTERNAL_STYLE_MESSAGE =
  'Diagram styles that load a URL are not supported.';
const LONG_LINE_MESSAGE = 'The diagram has a line that is too long to draw.';
const BLANK_RUN_MESSAGE = 'The diagram has too much blank space to draw.';
const TOO_COMPLEX_MESSAGE =
  'The diagram has too many nodes and links to draw. Showing its source.';
export const UNSUPPORTED_TYPE_MESSAGE =
  'This diagram type is not supported. Use flowchart, graph or sequenceDiagram.';

/**
 * The diagram types that are drawn, by the name the renderer detects (a
 * `graph` is detected as `flowchart-v2`). Everything else can take an image URL
 * or another resource the renderer would fetch from the app's origin, so it is
 * refused: kanban, architecture and mindmap. A sequence diagram is drawn: its
 * `properties` and `details` statements name an icon URL, which ends up as an
 * `<image href>` while drawing and is removed from the SVG the worker returns
 * (the worker has no network and the page's image policy refuses the origin). Do not add a type here without proving that it fetches
 * nothing while drawing, and give it a size check in
 * `findOverloadedMermaidDiagram`.
 */
export const MERMAID_ALLOWED_TYPES = ['flowchart', 'flowchart-v2', 'sequence'];

export function isMermaidTypeAllowed(detectedType: string): boolean {
  return MERMAID_ALLOWED_TYPES.includes(detectedType);
}

/**
 * Load limits, checked before any filter or parse runs so no pattern below can
 * be made to work on more text than a diagram needs. A source longer than
 * `MERMAID_MAX_SOURCE_LENGTH`, with more than `MERMAID_MAX_LINES` lines, a line
 * over `MERMAID_MAX_LINE_LENGTH`, or a run of more than
 * `MERMAID_MAX_BLANK_RUN` whitespace characters (newlines included) is refused.
 * A parsed diagram with more than `MERMAID_MAX_ELEMENTS` nodes and links is
 * refused before it is drawn.
 */
export const MERMAID_MAX_SOURCE_LENGTH = 10_000;
export const MERMAID_MAX_LINES = 2000;
export const MERMAID_MAX_LINE_LENGTH = 2000;
export const MERMAID_MAX_BLANK_RUN = 200;
export const MERMAID_MAX_ELEMENTS = 500;

/** A reason to refuse the shape of a source, in one linear pass. */
function findOverloadedMermaid(source: string): string | undefined {
  let lineStart = 0;
  let lines = 1;
  let blankRun = 0;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i] as string;
    if (ch === '\n') {
      if (i - lineStart > MERMAID_MAX_LINE_LENGTH) return LONG_LINE_MESSAGE;
      lineStart = i + 1;
      if (++lines > MERMAID_MAX_LINES) return TOO_LARGE_MESSAGE;
    }
    if (ch.trim() === '') {
      if (++blankRun > MERMAID_MAX_BLANK_RUN) return BLANK_RUN_MESSAGE;
    } else {
      blankRun = 0;
    }
  }
  if (source.length - lineStart > MERMAID_MAX_LINE_LENGTH) {
    return LONG_LINE_MESSAGE;
  }
  return undefined;
}

/**
 * Removes `/* ... *\/` comments with `indexOf`, in time linear in the text. A
 * comment that never closes is kept, so what follows it is still checked.
 */
export function stripMermaidComments(source: string): string {
  let out = '';
  let pos = 0;
  for (;;) {
    const open = source.indexOf('/*', pos);
    if (open === -1) break;
    const close = source.indexOf('*/', open + 2);
    if (close === -1) break;
    out += source.slice(pos, open);
    pos = close + 2;
  }
  return out + source.slice(pos);
}

const LEADING_DIRECTIVE = /^\s*%%\{(?:(?!%%\{)[\s\S])*?\}%%[ \t]*(?:\r?\n|$)/;

/**
 * Whether a `%%{` is left once the init directives that stand alone on their
 * lines before the diagram are set aside. Mermaid deletes a directive from
 * anywhere in the text before it lexes, so `A@%%{wrap}%%{ img: "…" }` is a
 * `@{` shape only after the removal, and the text filters below never see it.
 */
function hasStrayDirective(source: string): boolean {
  let rest = source;
  for (let match = LEADING_DIRECTIVE.exec(rest); match; ) {
    rest = rest.slice(match[0].length);
    match = LEADING_DIRECTIVE.exec(rest);
  }
  return rest.includes('%%{');
}

/**
 * A reason to refuse a source before the renderer parses it. Any `@{` (the
 * shape-property syntax, whose `img:` makes the renderer fetch an image from the
 * app's origin) is refused as a plain substring: spelling tricks in the key or
 * value (`}` inside a string, a YAML escape) cannot hide it. CSS that loads a
 * URL in `classDef`/`style` (`url(`, `image-set(`, `@import`, or a CSS escape in
 * a style statement that could spell one) is still refused, because flowcharts
 * accept those statements. A source over `MERMAID_MAX_SOURCE_LENGTH` is refused
 * first, and the line patterns anchor on spaces and tabs only (`^\s*` with the
 * `m` flag rescans every blank line behind it, which is quadratic).
 */
export function findForbiddenMermaid(source: string): string | undefined {
  if (source.length > MERMAID_MAX_SOURCE_LENGTH) return TOO_LARGE_MESSAGE;
  const overloaded = findOverloadedMermaid(source);
  if (overloaded) return overloaded;
  if (hasStrayDirective(source)) return DIRECTIVE_MESSAGE;
  if (source.includes('@{')) return SHAPE_MESSAGE;
  const css = stripMermaidComments(source);
  if (/url\s*\(|image-set\s*\(|@import/i.test(css)) {
    return EXTERNAL_STYLE_MESSAGE;
  }
  const styleLine = /^[ \t]*(classDef|style|linkStyle)\b[^\n]*\\/im;
  if (styleLine.test(css)) return EXTERNAL_STYLE_MESSAGE;
  return undefined;
}

const IMAGE_NODE_MESSAGE =
  'Diagrams with image or icon nodes are not supported.';

/**
 * Node keys the flowchart renderer turns into a picture: `img` becomes an
 * `<image>` and a `new Image()` that fetches the URL, `icon` an icon lookup.
 * Anything named like an image, icon, asset, source or URL is refused too, so a
 * renamed field in a later release cannot slip through. `assetWidth` and
 * `assetHeight` are sizes and stay allowed.
 */
const IMAGE_NODE_KEY = /img|image|icon|assetUrl|^src|href|url/i;
/** Node shapes that draw a picture: `imageSquare`, `icon`, `iconCircle`, ... */
const IMAGE_NODE_SHAPE = /img|image|icon/i;

function isSequenceDiagram(diagram: unknown): boolean {
  return (diagram as { type?: unknown } | undefined)?.type === 'sequence';
}

/** The parts of a parsed sequence diagram: actors, messages and boxes. */
function sequenceElements(diagram: unknown): number | undefined {
  const db = (
    diagram as
      | {
          db?: {
            getActors?: () => unknown;
            getMessages?: () => unknown;
            getBoxes?: () => unknown;
          };
        }
      | undefined
  )?.db;
  const actors = db?.getActors?.();
  const messages = db?.getMessages?.();
  const boxes = db?.getBoxes?.();
  if (
    !(actors instanceof Map) ||
    !Array.isArray(messages) ||
    !Array.isArray(boxes)
  ) {
    return undefined;
  }
  return actors.size + messages.length + boxes.length;
}

/**
 * A reason to refuse a parsed diagram, from the renderer's own node table
 * rather than from the text. Mermaid removes `%%{ }%%` directives before it
 * lexes, so a filter on the text can be walked around; the nodes are what the
 * renderer draws. Fails closed: a diagram whose nodes cannot be read is refused.
 * A sequence diagram has no nodes to read: its actors can name an icon URL,
 * which is allowed (see `MERMAID_ALLOWED_TYPES`), and it is only checked to be
 * readable.
 */
export function findForbiddenMermaidDiagram(
  diagram: unknown
): string | undefined {
  try {
    if (isSequenceDiagram(diagram)) {
      return sequenceElements(diagram) === undefined
        ? UNREADABLE_MESSAGE
        : undefined;
    }
    const db = (diagram as { db?: { getVertices?: () => unknown } } | undefined)
      ?.db;
    const vertices = db?.getVertices?.();
    if (!(vertices instanceof Map)) return UNREADABLE_MESSAGE;
    for (const vertex of vertices.values()) {
      if (typeof vertex !== 'object' || vertex === null) {
        return UNREADABLE_MESSAGE;
      }
      for (const [key, value] of Object.entries(vertex)) {
        if (key === 'type') {
          if (typeof value === 'string' && IMAGE_NODE_SHAPE.test(value)) {
            return IMAGE_NODE_MESSAGE;
          }
        } else if (IMAGE_NODE_KEY.test(key) && value) {
          return IMAGE_NODE_MESSAGE;
        }
      }
    }
    return undefined;
  } catch {
    return UNREADABLE_MESSAGE;
  }
}

/**
 * A reason to refuse a parsed diagram that is too big to draw: nodes plus
 * links over `MERMAID_MAX_ELEMENTS`, or for a sequence diagram actors plus
 * messages (notes, loops and other blocks are messages) plus boxes. Fails
 * closed when they cannot be counted.
 */
export function findOverloadedMermaidDiagram(
  diagram: unknown
): string | undefined {
  try {
    if (isSequenceDiagram(diagram)) {
      const count = sequenceElements(diagram);
      if (count === undefined) return UNREADABLE_MESSAGE;
      return count > MERMAID_MAX_ELEMENTS ? TOO_COMPLEX_MESSAGE : undefined;
    }
    const db = (
      diagram as
        | {
            db?: { getVertices?: () => unknown; getEdges?: () => unknown };
          }
        | undefined
    )?.db;
    const vertices = db?.getVertices?.();
    const edges = db?.getEdges?.();
    if (!(vertices instanceof Map) || !Array.isArray(edges)) {
      return UNREADABLE_MESSAGE;
    }
    return vertices.size + edges.length > MERMAID_MAX_ELEMENTS
      ? TOO_COMPLEX_MESSAGE
      : undefined;
  } catch {
    return UNREADABLE_MESSAGE;
  }
}

const MAX_MESSAGE_LENGTH = 160;

/**
 * A short sentence for a failed render. The renderer's parse errors quote the
 * source and draw a caret under it; a reader needs the line and what was
 * expected.
 */
export function mermaidErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (/No diagram type detected/i.test(raw)) {
    return 'Unknown diagram type. Start with flowchart, graph or sequenceDiagram.';
  }
  const line = /Parse error on line (\d+)/i.exec(raw)?.[1];
  const detail = raw
    .split('\n')
    .map((part) => part.trim())
    .find((part) => /^Expecting\b/.test(part));
  if (line) {
    const message = `Syntax error on line ${line}${detail ? `: ${detail}` : ''}`;
    return message.slice(0, MAX_MESSAGE_LENGTH);
  }
  const first = raw.split('\n', 1)[0]?.trim();
  if (!first) return 'The diagram could not be drawn.';
  return `Syntax error: ${first}`.slice(0, MAX_MESSAGE_LENGTH);
}
