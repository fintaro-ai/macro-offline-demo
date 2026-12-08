/**
 * Builds the Drive's design samples in both languages with Macro's own
 * engines (the wasm builds the editors run), so every file opens in its
 * block exactly as an upload would:
 *
 * - `messebanner-hannover.<locale>.psd`: a layered trade-fair banner
 *   (gradient fill, shape layers in groups, text layers);
 * - `logo-bogen-2027.<locale>.ai`: an Illustrator logo sheet on three
 *   artboards (logo, colours, icon sizes);
 * - `kundenportal-app.<locale>.fig`: a Figma file with three app screens.
 *
 * Everything is drawn here from shapes and text set in Inter (the font the
 * engines bundle). From `apps/web`, after the engines are built
 * (`just ensure-psd-engine-wasm`, `ensure-ai-engine-wasm`,
 * `ensure-fig-engine-wasm`):
 *
 *   bun src/demo/scripts/design-samples.ts [--preview <dir>]
 *
 * `--preview` also writes a PNG of each file, read back from the saved
 * bytes, to check the result.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { twoColorGradient } from '../../features/block-psd/core/gradient';
import {
  ellipsePath,
  rectanglePath,
} from '../../features/block-psd/core/shapes';
import {
  defaultTextStyle,
  pointText,
} from '../../features/block-psd/core/text';
import * as ai from '../../lib/core/ai-engine/wasm/ai_engine.js';
import * as fig from '../../lib/core/fig-engine/wasm/fig_engine.js';
import type { Knot, Rgb, VectorMask } from '../../lib/core/psd-engine/types';
import * as psd from '../../lib/core/psd-engine/wasm/psd_engine.js';

type Locale = 'de' | 'en';

const ROOT = new URL('../../', import.meta.url).pathname;
const OUT = join(ROOT, 'demo/assets/documents-editors');

function init() {
  const wasm = (path: string) => readFileSync(join(ROOT, 'lib/core', path));
  psd.initSync({ module: wasm('psd-engine/wasm/psd_engine_bg.wasm') });
  ai.initSync({ module: wasm('ai-engine/wasm/ai_engine_bg.wasm') });
  fig.initSync({ module: wasm('fig-engine/wasm/fig_engine_bg.wasm') });
}

/** `#RRGGBB` → components `0..=1`. */
function rgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
  };
}

const NAVY = '#1F4E79';
const DEEP = '#0F2A44';
const SKY = '#3A7CB8';
const ICE = '#E8F1F8';
const SUN = '#F2B544';
const SLATE = '#5A6B7B';

// ---- Photoshop ---------------------------------------------------------

const BANNER = {
  headline: {
    de: 'Ihre Software. Aus den Alpen.',
    en: 'Your software. From the Alps.',
  },
  sub: {
    de: 'Disposition, Kundenportal und Offline-Sync für Logistik',
    en: 'Dispatch, customer portal and offline sync for logistics',
  },
  when: {
    de: 'Halle 7 · Stand B21 · 12.–16. April 2027',
    en: 'Hall 7 · Booth B21 · April 12–16, 2027',
  },
  cta: { de: 'Termin vereinbaren', en: 'Book a meeting' },
  groups: {
    de: {
      sky: 'Himmel',
      mountains: 'Berge',
      text: 'Text',
      logo: 'Logo',
      cta: 'Button',
    },
    en: {
      sky: 'Sky',
      mountains: 'Mountains',
      text: 'Copy',
      logo: 'Logo',
      cta: 'Button',
    },
  },
  layers: {
    de: {
      gradient: 'Verlauf',
      sun: 'Sonne',
      back: 'Berg hinten',
      front: 'Berg vorne',
      snow: 'Schneekappe',
      ground: 'Boden',
      pill: 'Button-Fläche',
      mark: 'Bildmarke',
    },
    en: {
      gradient: 'Gradient',
      sun: 'Sun',
      back: 'Mountain back',
      front: 'Mountain front',
      snow: 'Snow cap',
      ground: 'Ground',
      pill: 'Button shape',
      mark: 'Mark',
    },
  },
};

function polygon(points: [number, number][]): VectorMask {
  const knots: Knot[] = points.map(([x, y]) => ({
    before: [x, y],
    anchor: [x, y],
    after: [x, y],
    linked: false,
  }));
  return {
    subpaths: [{ closed: true, op: 'combine', knots }],
    invert: false,
    disabled: false,
    unlinked: false,
    fillAll: false,
  };
}

function roundedRect(x: number, y: number, w: number, h: number): VectorMask {
  // A pill: two half circles joined by straight edges.
  const r = h / 2;
  const k = r * 0.5523;
  const knot = (
    a: [number, number],
    b: [number, number],
    f: [number, number]
  ): Knot => ({ before: b, anchor: a, after: f, linked: false });
  const knots: Knot[] = [
    knot([x + r, y], [x + r - k, y], [x + r, y]),
    knot([x + w - r, y], [x + w - r, y], [x + w - r + k, y]),
    knot([x + w, y + r], [x + w, y + r - k], [x + w, y + r + k]),
    knot([x + w - r, y + h], [x + w - r + k, y + h], [x + w - r, y + h]),
    knot([x + r, y + h], [x + r, y + h], [x + r - k, y + h]),
    knot([x, y + r], [x, y + r + k], [x, y + r - k]),
  ];
  return {
    subpaths: [{ closed: true, op: 'combine', knots }],
    invert: false,
    disabled: false,
    unlinked: false,
    fillAll: false,
  };
}

function applyPsd(file: psd.PsdFile, ops: unknown[]): number[] {
  const result = JSON.parse(file.apply(JSON.stringify(ops))) as {
    created?: number[];
  };
  return result.created ?? [];
}

function newPsdLayer(
  file: psd.PsdFile,
  name: string,
  kind: unknown,
  parent: number | null = null
): number {
  const [id] = applyPsd(file, [
    { op: 'newLayer', parent, position: { type: 'top' }, name, kind },
  ]);
  if (id === undefined) throw new Error(`PSD layer ${name} was not created`);
  return id;
}

function shape(path: VectorMask, color: string) {
  return {
    type: 'fill',
    fill: { type: 'solid', color: rgb(color) },
    path,
    stroke: null,
  };
}

function text(
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  font = 'Inter-Regular'
) {
  return {
    type: 'text',
    text: pointText(
      value,
      { x, y },
      { ...defaultTextStyle(rgb(color), size), font }
    ),
  };
}

function buildPsd(locale: Locale): Uint8Array {
  const W = 1500;
  const H = 600;
  const file = new psd.PsdFile(psd.PsdFile.blank(W, H, true));
  const names = BANNER.layers[locale];
  const groups = BANNER.groups[locale];

  const sky = newPsdLayer(file, groups.sky, { type: 'group' });
  newPsdLayer(
    file,
    names.gradient,
    {
      type: 'fill',
      fill: {
        type: 'gradient',
        gradient: twoColorGradient(rgb(SKY), rgb(DEEP), names.gradient),
      },
      path: null,
      stroke: null,
    },
    sky
  );
  newPsdLayer(
    file,
    names.sun,
    shape(ellipsePath({ x: 1180, y: 70, w: 150, h: 150 }), SUN),
    sky
  );

  const mountains = newPsdLayer(file, groups.mountains, { type: 'group' });
  newPsdLayer(
    file,
    names.back,
    shape(
      polygon([
        [640, 600],
        [980, 210],
        [1180, 420],
        [1290, 300],
        [1500, 520],
        [1500, 600],
      ]),
      '#2E6A9E'
    ),
    mountains
  );
  newPsdLayer(
    file,
    names.front,
    shape(
      polygon([
        [760, 600],
        [1080, 260],
        [1420, 600],
      ]),
      '#16395A'
    ),
    mountains
  );
  newPsdLayer(
    file,
    names.snow,
    shape(
      polygon([
        [1018, 326],
        [1080, 260],
        [1142, 326],
        [1110, 312],
        [1080, 338],
        [1050, 312],
      ]),
      ICE
    ),
    mountains
  );
  newPsdLayer(
    file,
    names.ground,
    shape(rectanglePath({ x: 0, y: 560, w: W, h: 40 }), '#0B2236'),
    mountains
  );

  const logo = newPsdLayer(file, groups.logo, { type: 'group' });
  newPsdLayer(
    file,
    names.mark,
    shape(
      polygon([
        [80, 120],
        [116, 66],
        [134, 93],
        [146, 78],
        [176, 120],
      ]),
      ICE
    ),
    logo
  );
  newPsdLayer(
    file,
    'Alpenblick',
    text('Alpenblick', 190, 112, 38, '#FFFFFF', 'Inter-Bold'),
    logo
  );

  const copy = newPsdLayer(file, groups.text, { type: 'group' });
  newPsdLayer(
    file,
    'Headline',
    text(BANNER.headline[locale], 80, 280, 64, '#FFFFFF', 'Inter-Bold'),
    copy
  );
  newPsdLayer(
    file,
    'Subline',
    text(BANNER.sub[locale], 82, 340, 28, ICE),
    copy
  );
  newPsdLayer(
    file,
    'Termin',
    text(BANNER.when[locale], 82, 400, 24, SUN, 'Inter-SemiBold'),
    copy
  );

  const cta = newPsdLayer(file, groups.cta, { type: 'group' });
  newPsdLayer(file, names.pill, shape(roundedRect(80, 450, 330, 64), SUN), cta);
  newPsdLayer(
    file,
    'CTA',
    text(BANNER.cta[locale], 118, 492, 26, DEEP, 'Inter-SemiBold'),
    cta
  );
  return file.save();
}

// ---- Illustrator -------------------------------------------------------

type AiColor = { space: 'rgb'; r: number; g: number; b: number };

function aiColor(hex: string): AiColor {
  const c = rgb(hex);
  return { space: 'rgb', ...c };
}

function solid(hex: string) {
  return { type: 'solid', color: aiColor(hex) };
}

const SHEET = {
  boards: {
    de: ['Logo', 'Farben', 'Icon'],
    en: ['Logo', 'Colours', 'Icon'],
  },
  layers: {
    de: ['Hintergrund', 'Logo', 'Beschriftung'],
    en: ['Background', 'Logo', 'Labels'],
  },
  tagline: { de: 'Software · Wien', en: 'Software · Vienna' },
  title: { de: 'Logo-Bogen 2027', en: 'Logo sheet 2027' },
  colors: {
    de: ['Alpenblau', 'Gletscher', 'Morgensonne', 'Schiefer'],
    en: ['Alpine blue', 'Glacier', 'Morning sun', 'Slate'],
  },
  sizes: {
    de: 'App-Icon · 256 / 128 / 64 pt',
    en: 'App icon · 256 / 128 / 64 pt',
  },
  clear: { de: 'Schutzzone', en: 'Clear space' },
};

function applyAi(file: ai.AiFile, ops: unknown[]): number[] {
  const result = JSON.parse(file.apply(JSON.stringify(ops))) as {
    created?: number[];
  };
  return result.created ?? [];
}

function aiPath(points: [number, number][], fill: string) {
  const segs = points.map(([x, y], i) => ({
    type: i === 0 ? 'move' : 'line',
    p: { x, y },
  }));
  return {
    type: 'path',
    data: { segs: [...segs, { type: 'close' }] },
    fill: solid(fill),
    stroke: null,
  };
}

/** The mountain mark, `s` points wide with its left foot at `(x, y)`. */
function mark(x: number, y: number, s: number, color: string, snow: string) {
  const p = (dx: number, dy: number): [number, number] => [
    x + dx * s,
    y + dy * s,
  ];
  return [
    aiPath(
      [p(0, 0), p(0.375, -0.56), p(0.56, -0.28), p(0.69, -0.44), p(1, 0)],
      color
    ),
    aiPath([p(0.3, -0.45), p(0.375, -0.56), p(0.45, -0.45)], snow),
  ];
}

function aiText(
  at: [number, number],
  value: string,
  size: number,
  color: string,
  style = 'Regular'
) {
  return {
    type: 'text',
    at: { x: at[0], y: at[1] },
    text: value,
    family: 'Inter',
    style,
    size,
    fill: solid(color),
    width: null,
  };
}

function buildAi(locale: Locale): Uint8Array {
  const file = new ai.AiFile(ai.AiFile.blank(640, 400));
  const [logoBoard, colorBoard, iconBoard] = SHEET.boards[locale];
  const rows = JSON.parse(file.rows()) as { id: number; kind: string }[];
  const firstLayer = rows.find((row) => row.kind === 'layer')!.id;
  applyAi(file, [
    { op: 'setArtboard', id: 1, name: logoBoard },
    {
      op: 'newArtboard',
      rect: { x0: 700, y0: 0, x1: 1340, y1: 400 },
      name: colorBoard,
    },
    {
      op: 'newArtboard',
      rect: { x0: 1400, y0: 0, x1: 2040, y1: 400 },
      name: iconBoard,
    },
    { op: 'setNode', ids: [firstLayer], name: SHEET.layers[locale][0] },
  ]);
  const background = firstLayer;
  // Card backgrounds.
  applyAi(file, [
    {
      op: 'create',
      parent: background,
      node: {
        type: 'rect',
        rect: { x0: 0, y0: 0, x1: 640, y1: 400 },
        fill: solid('#FFFFFF'),
        stroke: null,
      },
    },
    {
      op: 'create',
      parent: background,
      node: {
        type: 'rect',
        rect: { x0: 700, y0: 0, x1: 1340, y1: 400 },
        fill: solid('#F7FAFC'),
        stroke: null,
      },
    },
    {
      op: 'create',
      parent: background,
      node: {
        type: 'rect',
        rect: { x0: 1400, y0: 0, x1: 2040, y1: 400 },
        fill: solid(DEEP),
        stroke: null,
      },
    },
  ]);
  const [logoLayer] = applyAi(file, [
    {
      op: 'newLayer',
      name: SHEET.layers[locale][1],
      position: { type: 'top' },
    },
  ]);
  const [labelLayer] = applyAi(file, [
    {
      op: 'newLayer',
      name: SHEET.layers[locale][2],
      position: { type: 'top' },
    },
  ]);
  const into = (parent: number, nodes: unknown[]) =>
    applyAi(
      file,
      nodes.map((node) => ({ op: 'create', parent, node }))
    );

  // Artboard 1: the logo with its clear space.
  const markIds = into(logoLayer!, mark(70, 250, 170, NAVY, '#FFFFFF'));
  const wordIds = into(logoLayer!, [
    aiText([262, 222], 'Alpenblick', 62, NAVY, 'Bold'),
    aiText([266, 258], SHEET.tagline[locale], 22, SLATE),
  ]);
  applyAi(file, [{ op: 'group', ids: [...markIds, ...wordIds] }]);
  into(labelLayer!, [
    {
      type: 'rect',
      rect: { x0: 40, y0: 120, x1: 600, y1: 290 },
      fill: null,
      stroke: {
        paint: solid(SKY),
        width: 1,
        cap: 'butt',
        join: 'miter',
        miterLimit: 4,
        dash: [6, 4],
        dashOffset: 0,
      },
    },
    aiText([40, 340], SHEET.clear[locale], 14, SKY),
    aiText([40, 60], SHEET.title[locale], 16, SLATE, 'SemiBold'),
  ]);

  // Artboard 2: the colours.
  const swatches: [string, string][] = [
    [NAVY, SHEET.colors[locale][0]!],
    [ICE, SHEET.colors[locale][1]!],
    [SUN, SHEET.colors[locale][2]!],
    [SLATE, SHEET.colors[locale][3]!],
  ];
  swatches.forEach(([hex, label], i) => {
    const x = 740 + i * 150;
    into(logoLayer!, [
      {
        type: 'rect',
        rect: { x0: x, y0: 90, x1: x + 130, y1: 250 },
        radius: 14,
        fill: solid(hex),
        stroke:
          hex === ICE
            ? {
                paint: solid('#C9D8E6'),
                width: 1,
                cap: 'butt',
                join: 'miter',
                miterLimit: 4,
                dash: [],
                dashOffset: 0,
              }
            : null,
      },
    ]);
    into(labelLayer!, [
      aiText([x, 285], label, 16, DEEP, 'SemiBold'),
      aiText([x, 308], hex, 14, SLATE),
    ]);
  });
  into(labelLayer!, [aiText([740, 60], colorBoard!, 16, SLATE, 'SemiBold')]);

  // Artboard 3: the app icon in three sizes.
  const icon = (x: number, size: number) => {
    const y = 300 - size;
    into(logoLayer!, [
      {
        type: 'rect',
        rect: { x0: x, y0: y, x1: x + size, y1: y + size },
        radius: size * 0.22,
        fill: solid(NAVY),
        stroke: null,
      },
      ...mark(x + size * 0.16, y + size * 0.74, size * 0.68, '#FFFFFF', SUN),
    ]);
  };
  icon(1450, 220);
  icon(1710, 128);
  icon(1880, 64);
  into(labelLayer!, [aiText([1450, 350], SHEET.sizes[locale], 15, ICE)]);
  return file.save();
}

// ---- Figma -------------------------------------------------------------

const APP = {
  file: { de: 'Kundenportal App', en: 'Customer portal app' },
  page: { de: 'App-Screens', en: 'App screens' },
  screens: {
    de: ['Anmeldung', 'Lieferungen', 'Sendungsdetail'],
    en: ['Sign in', 'Deliveries', 'Shipment detail'],
  },
  signIn: {
    de: [
      'Willkommen zurück',
      'E-Mail-Adresse',
      'Passwort',
      'Anmelden',
      'Passwort vergessen?',
    ],
    en: [
      'Welcome back',
      'Email address',
      'Password',
      'Sign in',
      'Forgot password?',
    ],
  },
  list: {
    de: {
      title: 'Lieferungen',
      tabs: ['Heute', 'Woche', 'Alle'],
      rows: [
        ['LS-48211', 'Linz → Wels', 'Unterwegs'],
        ['LS-48207', 'Graz → Wien', 'Zugestellt'],
        ['LS-48199', 'Salzburg → Villach', 'Verzögert'],
        ['LS-48190', 'Innsbruck → Bregenz', 'Geplant'],
      ],
    },
    en: {
      title: 'Deliveries',
      tabs: ['Today', 'Week', 'All'],
      rows: [
        ['LS-48211', 'Linz → Wels', 'In transit'],
        ['LS-48207', 'Graz → Vienna', 'Delivered'],
        ['LS-48199', 'Salzburg → Villach', 'Delayed'],
        ['LS-48190', 'Innsbruck → Bregenz', 'Planned'],
      ],
    },
  },
  detail: {
    de: {
      title: 'LS-48211',
      steps: [
        'Abgeholt · 07:40',
        'Umschlag Linz · 09:15',
        'Unterwegs · 11:02',
        'Zustellung · ca. 14:30',
      ],
      cta: 'Fahrer kontaktieren',
    },
    en: {
      title: 'LS-48211',
      steps: [
        'Picked up · 07:40',
        'Hub Linz · 09:15',
        'In transit · 11:02',
        'Delivery · approx. 14:30',
      ],
      cta: 'Contact driver',
    },
  },
};

type FigProps = Record<string, unknown>;

function applyFig(file: fig.FigFile, ops: unknown[]): string[] {
  const result = JSON.parse(file.apply(0, JSON.stringify(ops))) as {
    created?: string[];
  };
  return result.created ?? [];
}

function buildFig(locale: Locale): Uint8Array {
  const file = new fig.FigFile(fig.FigFile.blank(APP.file[locale]));
  const summary = JSON.parse(file.summary()) as { pages: { id: string }[] };
  const page = summary.pages[0]!.id;
  file.openPage(0);
  applyFig(file, [
    { op: 'set', ids: [page], props: { name: APP.page[locale] } },
  ]);
  // New layers take page coordinates; children are placed relative to
  // their screen here.
  const frameX = new Map<string, number>();
  const create = (
    parent: string,
    type: string,
    name: string,
    x: number,
    y: number,
    width: number,
    height: number,
    props: FigProps = {}
  ) => {
    const pageX = x + (frameX.get(parent) ?? 0);
    const [id] = applyFig(file, [
      {
        op: 'create',
        parent,
        index: null,
        node: { type, name, x: pageX, y, width, height, props },
      },
    ]);
    if (!id) throw new Error(`Figma layer ${name} was not created`);
    return id;
  };
  const label = (
    parent: string,
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    style = 'Regular',
    width = 300,
    align = 'LEFT'
  ) =>
    create(parent, 'TEXT', value, x, y, width, size * 1.4, {
      characters: value,
      textAlignHorizontal: align,
      fontFamily: 'Inter',
      fontStyle: style,
      fontSize: size,
      fills: [{ color: color.slice(1) }],
      textAutoResize: 'HEIGHT',
    });

  const W = 390;
  const H = 844;
  const screen = (index: number) => {
    const x = index * (W + 120);
    const id = create(page, 'FRAME', APP.screens[locale][index]!, x, 0, W, H, {
      fills: [{ color: 'F7FAFC' }],
      cornerRadius: 32,
      clipContent: true,
      effects: [
        { type: 'DROP_SHADOW', color: '0F2A4426', x: 0, y: 12, radius: 32 },
      ],
    });
    frameX.set(id, x);
    return id;
  };
  const statusBar = (parent: string, color = '#0F2A44') => {
    label(parent, '9:41', 28, 16, 15, color, 'Semi Bold', 60);
  };

  // Screen 1: sign in.
  const signIn = screen(0);
  const [welcome, email, password, button, forgot] = APP.signIn[locale];
  create(signIn, 'RECTANGLE', 'Header', 0, 0, W, 330, {
    fills: [
      {
        type: 'GRADIENT_LINEAR',
        stops: [
          { color: '3A7CB8', position: 0 },
          { color: '0F2A44', position: 1 },
        ],
      },
    ],
  });
  statusBar(signIn, '#FFFFFF');
  create(signIn, 'ELLIPSE', 'Sun', 280, 70, 60, 60, {
    fills: [{ color: 'F2B544' }],
  });
  label(signIn, 'Alpenblick', 32, 200, 34, '#FFFFFF', 'Bold');
  label(signIn, welcome!, 32, 250, 18, '#E8F1F8');
  const field = (y: number, placeholder: string) => {
    create(signIn, 'RECTANGLE', placeholder, 24, y, W - 48, 56, {
      fills: [{ color: 'FFFFFF' }],
      strokes: [{ color: 'C9D8E6' }],
      strokeWeight: 1,
      cornerRadius: 14,
    });
    label(signIn, placeholder, 44, y + 17, 16, '#5A6B7B');
  };
  field(380, email!);
  field(452, password!);
  create(signIn, 'RECTANGLE', button!, 24, 540, W - 48, 56, {
    fills: [{ color: '1F4E79' }],
    cornerRadius: 14,
  });
  label(signIn, button!, 24, 556, 17, '#FFFFFF', 'Semi Bold', W - 48, 'CENTER');
  label(signIn, forgot!, 24, 620, 15, '#3A7CB8', 'Regular', W - 48, 'CENTER');

  // Screen 2: the delivery list.
  const list = screen(1);
  const listCopy = APP.list[locale];
  statusBar(list);
  label(list, listCopy.title, 24, 64, 30, '#0F2A44', 'Bold');
  listCopy.tabs.forEach((tab, i) => {
    create(list, 'RECTANGLE', tab, 24 + i * 108, 120, 96, 36, {
      fills: [{ color: i === 0 ? '1F4E79' : 'E8F1F8' }],
      cornerRadius: 18,
    });
    label(
      list,
      tab,
      24 + i * 108,
      128,
      15,
      i === 0 ? '#FFFFFF' : '#1F4E79',
      'Semi Bold',
      96,
      'CENTER'
    );
  });
  const statusColors = ['3A7CB8', '2E9E6A', 'D9822B', '5A6B7B'];
  listCopy.rows.forEach(([id, route, status], i) => {
    const y = 180 + i * 104;
    create(list, 'RECTANGLE', id!, 24, y, W - 48, 88, {
      fills: [{ color: 'FFFFFF' }],
      cornerRadius: 18,
      effects: [
        { type: 'DROP_SHADOW', color: '0F2A4414', x: 0, y: 4, radius: 12 },
      ],
    });
    label(list, id!, 44, y + 16, 17, '#0F2A44', 'Semi Bold', 160);
    label(list, route!, 44, y + 46, 15, '#5A6B7B', 'Regular', 220);
    create(list, 'RECTANGLE', status!, W - 156, y + 28, 108, 30, {
      fills: [{ color: `${statusColors[i]}26` }],
      cornerRadius: 15,
    });
    label(
      list,
      status!,
      W - 156,
      y + 34,
      13,
      `#${statusColors[i]}`,
      'Semi Bold',
      108,
      'CENTER'
    );
  });
  create(list, 'RECTANGLE', 'Tab bar', 0, H - 90, W, 90, {
    fills: [{ color: 'FFFFFF' }],
    strokes: [{ color: 'E1E8EF' }],
    strokeWeight: 1,
  });

  // Screen 3: one shipment with its route.
  const detail = screen(2);
  const detailCopy = APP.detail[locale];
  statusBar(detail);
  create(detail, 'RECTANGLE', 'Map', 0, 0, W, 320, {
    fills: [{ color: 'DCE8F2' }],
  });
  // A line from `a` to `b`: drawn level, then turned about its centre.
  const segment = (
    name: string,
    a: [number, number],
    b: [number, number],
    props: FigProps
  ) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const angle = (Math.atan2(a[1] - b[1], b[0] - a[0]) * 180) / Math.PI;
    const cx = (a[0] + b[0]) / 2;
    const cy = (a[1] + b[1]) / 2;
    create(detail, 'LINE', name, cx - length / 2, cy, length, 0, {
      ...props,
      rotation: angle,
    });
  };
  segment('Route', [71, 247], [244, 174], {
    strokes: [{ color: '1F4E79' }],
    strokeWeight: 4,
  });
  segment('Route ahead', [244, 174], [322, 96], {
    strokes: [{ color: '1F4E79' }],
    strokeWeight: 3,
    dashPattern: [8, 8],
  });
  create(detail, 'ELLIPSE', 'Start', 60, 236, 22, 22, {
    fills: [{ color: '1F4E79' }],
  });
  create(detail, 'ELLIPSE', 'Destination', 312, 86, 20, 20, {
    fills: [{ color: 'FFFFFF' }],
    strokes: [{ color: '1F4E79' }],
    strokeWeight: 4,
  });
  create(detail, 'ELLIPSE', 'Truck', 230, 160, 28, 28, {
    fills: [{ color: 'F2B544' }],
    strokes: [{ color: 'FFFFFF' }],
    strokeWeight: 4,
  });
  label(detail, detailCopy.title, 24, 344, 28, '#0F2A44', 'Bold');
  detailCopy.steps.forEach((step, i) => {
    const y = 404 + i * 64;
    create(detail, 'ELLIPSE', `Step ${i + 1}`, 30, y + 4, 16, 16, {
      fills: [{ color: i < 3 ? '1F4E79' : 'C9D8E6' }],
    });
    label(
      detail,
      step,
      64,
      y,
      17,
      i < 3 ? '#0F2A44' : '#5A6B7B',
      i === 2 ? 'Semi Bold' : 'Regular'
    );
  });
  create(detail, 'RECTANGLE', detailCopy.cta, 24, H - 120, W - 48, 56, {
    fills: [{ color: '1F4E79' }],
    cornerRadius: 14,
  });
  label(
    detail,
    detailCopy.cta,
    24,
    H - 104,
    17,
    '#FFFFFF',
    'Semi Bold',
    W - 48,
    'CENTER'
  );

  return file.save();
}

// ---- Run ---------------------------------------------------------------

function main() {
  init();
  const previewAt = process.argv.indexOf('--preview');
  const previewDir = previewAt > 0 ? process.argv[previewAt + 1] : undefined;
  if (previewDir) mkdirSync(previewDir, { recursive: true });
  for (const locale of ['de', 'en'] as const) {
    const outputs: [string, Uint8Array][] = [
      [`messebanner-hannover.${locale}.psd`, buildPsd(locale)],
      [`logo-bogen-2027.${locale}.ai`, buildAi(locale)],
      [`kundenportal-app.${locale}.fig`, buildFig(locale)],
    ];
    for (const [name, bytes] of outputs) {
      writeFileSync(join(OUT, name), bytes);
      console.log(`${name}: ${Math.round(bytes.length / 1024)} KB`);
      if (previewDir)
        writeFileSync(join(previewDir, `${name}.png`), preview(name, bytes));
    }
  }
}

/** A PNG of a saved file, opened again from its bytes. */
function preview(name: string, bytes: Uint8Array): Uint8Array {
  if (name.endsWith('.psd')) return new psd.PsdFile(bytes).exportPng(null);
  if (name.endsWith('.ai'))
    return new ai.AiFile(bytes).exportPng(null, 0.6, false);
  const file = new fig.FigFile(bytes);
  file.openPage(0);
  const layers = JSON.parse(file.layers(0, null)) as { id: string }[];
  // The list screen: the layers panel lists the last screen first.
  return file.exportPng(0, layers[1]!.id, 1);
}

main();
