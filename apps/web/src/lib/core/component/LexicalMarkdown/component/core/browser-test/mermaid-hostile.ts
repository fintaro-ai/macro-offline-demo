/**
 * Hostile Mermaid diagrams shared by the browser fixture and the unit test.
 * Every one of them must PARSE: a diagram that fails to parse proves nothing,
 * because the preview then shows an error instead of a picture. Each records
 * into `window.mermaidHandlers` if anything in it runs.
 */
const RECORD = (what: string) => `mermaidHandlers.push('${what}')`;

export const EXTERNAL_HOST = 'mermaid-external.invalid';

export const HOSTILE_DIAGRAMS: Record<string, string[]> = {
  // Script and handler markup in labels, under an init asking for loose HTML.
  'hostile-markup': [
    `%%{init: {"securityLevel":"loose","flowchart":{"htmlLabels":true}}}%%`,
    'flowchart TD',
    `  A["<script>${RECORD('script')}</script>"] --> B["<img src=x onerror=${RECORD('onerror')}>"]`,
    `  B --> C["<svg onload=${RECORD('svgload')}>"]`,
  ],
  // Links that run code, inside labels and as click directives.
  'hostile-links': [
    'flowchart TD',
    `  A["<a href='javascript:${RECORD('href')}'>link</a>"] --> B[Two]`,
    '  B --> C[Three]',
    '  click A call cb()',
    `  click B href "javascript:${RECORD('click-href')}" "tip"`,
    `  click C "javascript:${RECORD('click-url')}"`,
  ],
  // The label switch an init directive could flip, at the top level.
  'hostile-labels-top': [
    `%%{init: {"htmlLabels":true}}%%`,
    'flowchart TD',
    `  A["<b>bold</b> <img src=x onerror=${RECORD('top-onerror')}>"] --> B[Two]`,
  ],
  // The same switch, inside the flowchart block.
  'hostile-labels-flowchart': [
    `%%{init: {"flowchart":{"htmlLabels":true}}}%%`,
    'flowchart TD',
    `  A["<b>bold</b> <img src=x onerror=${RECORD('flow-onerror')}>"] --> B[Two]`,
  ],
  // Click directives aimed at a foreign host. At `securityLevel: strict` the
  // renderer draws a link or ignores the handler; inside an <img> neither can
  // be followed, and nothing is requested. `fa:` icon text stays plain text.
  'hostile-click-external': [
    'flowchart TD',
    '  A[fa:fa-car Car] --> B[Two]',
    '  B --> C[Three]',
    `  click A href "https://${EXTERNAL_HOST}/click" _blank`,
    '  click B call cb()',
    `  click C "https://${EXTERNAL_HOST}/click-c" "tip"`,
  ],
};

// Parse, but name a resource the renderer would fetch while drawing. They must
// be refused before drawing, with no request to the host.
export const EXTERNAL_DIAGRAMS: Record<string, string[]> = {
  'external-image': [
    'flowchart TD',
    `  A@{ img: "https://${EXTERNAL_HOST}/a.png", label: "x", pos: "b", w: 60, h: 60, constraint: "off" } --> B[Two]`,
  ],
  'external-image-spaced': [
    'flowchart TD',
    `  A@{ shape: "icon", IMG : 'https://${EXTERNAL_HOST}/b.png' }`,
  ],
  // Spellings that got past an `img:` pattern: a `}` inside a string, and a
  // YAML escape in the key.
  'external-image-brace-in-label': [
    'flowchart TD',
    `  A@{ label: "}", img: "https://${EXTERNAL_HOST}/d.png" }`,
  ],
  'external-image-brace-in-text': [
    'flowchart TD',
    `  A@{ label: "a}b", img: "https://${EXTERNAL_HOST}/e.png" }`,
  ],
  'external-image-escaped-key': [
    'flowchart TD',
    `  A@{ "i\\x6dg": "https://${EXTERNAL_HOST}/f.png" }`,
  ],
  // Round 4: Mermaid removes `%%{ }%%` directives anywhere before lexing, so
  // the `@{` is only there after the directive is gone and a filter on the raw
  // text never sees it. The parsed node still has `img` and is a flowchart.
  'external-image-directive': [
    'flowchart TD',
    `  A@%%{init: {}}%%{ img: "https://${EXTERNAL_HOST}/j.png" }`,
  ],
  'external-image-directive-wrap': [
    'flowchart TD',
    `  A@%%{wrap}%%{ img: "https://${EXTERNAL_HOST}/k.png" }`,
  ],
  'external-image-directive-icon-shape': [
    'flowchart TD',
    `  A@%%{init: {}}%%{ shape: icon }`,
  ],
  'external-style': [
    'flowchart TD',
    '  A[One] --> B[Two]',
    `  classDef bg fill:#fff,background:URL (https://${EXTERNAL_HOST}/c.png)`,
    '  class A bg',
  ],
};

// Sequence diagrams are drawn. Their `properties` and `details` statements put
// an icon URL into the diagram, and the renderer writes it as an `<image href>`
// in the picture. The picture is shown as `<img src="data:image/svg+xml…">`,
// which loads no resource of its own, and the page's image policy refuses the
// origin anyway: each of these must draw and request nothing.
export const SEQUENCE_DIAGRAMS: Record<string, string[]> = {
  'sequence-plain': [
    'sequenceDiagram',
    '  participant A as Alice',
    '  participant B as Bob',
    '  A->>B: Hello',
    '  Note over A,B: A note',
    '  loop Every minute',
    '    B-->>A: Hi',
    '  end',
  ],
  'sequence-hostile': [
    `%%{init: {"securityLevel":"loose"}}%%`,
    'sequenceDiagram',
    `  participant A as <img src=x onerror=${RECORD('seq-onerror')}>`,
    `  A->>A: <script>${RECORD('seq-script')}</script>`,
    `  link A: Menu @ javascript:${RECORD('seq-link')}`,
  ],
  'sequence-properties-icon': [
    'sequenceDiagram',
    '  participant A',
    '  participant B',
    `  properties A: {"icon":"https://${EXTERNAL_HOST}/h.png"}`,
    '  A->>B: Hello',
  ],
  'sequence-details': [
    'sequenceDiagram',
    '  participant A',
    '  participant B',
    `  details A: https://${EXTERNAL_HOST}/i.png`,
    '  A->>B: Hello',
  ],
};

// Diagram types other than flowchart, graph and sequence are not drawn at all,
// with or without a `@{` in them: kanban takes an image the same way a
// flowchart does.
export const UNSUPPORTED_TYPE_DIAGRAMS: Record<string, string[]> = {
  'unsupported-kanban': ['kanban', '  todo[Todo]', '    t1[Task]'],
  'unsupported-kanban-image': [
    'kanban',
    '  todo[Todo]',
    `    t1[Task]@{ img: "https://${EXTERNAL_HOST}/g.png" }`,
  ],
  'unsupported-mindmap': ['mindmap', '  root((Root))', '    Child'],
  'unsupported-architecture': [
    'architecture-beta',
    '  group api(cloud)[API]',
    '  service db(database)[Database] in api',
  ],
};
