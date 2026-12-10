/**
 * The slides adapter's pure part: how one agent's operation turns into edits
 * of the presentation engine, and how engine results are remembered. No
 * engine, no Loro, no page: the adapter runs the stages this module plans
 * against its own engine instance, writes the resulting entry changes into
 * its copy of the room's document, and the open editor merges them like a
 * collaborator's edit.
 *
 * Positions are fractions of the slide (0..1), so a scene works on any slide
 * size. Slides and shapes are named by `ref`, a name the scene chooses; the
 * engine's own ids are looked up when a slide or shape is created.
 *
 * Operations (`EditOp.kind`):
 * - `adopt`: names a slide of the file the scene starts from. `{ ref, index,
 *   title?, body?, clearRest? }`; `title` and `body` name its placeholders, or
 *   (on a slide without placeholders) its first and second text box in
 *   reading order; `clearRest` empties the other text boxes.
 * - `slide`: adds a slide at the end. `{ ref, layout, title?, body? }`.
 * - `shape`: adds a shape (text box, preset shape, table, chart, line).
 *   `{ ref, slide, shape, x, y, w, h, fill?, line? }`.
 * - `format` (`{ shape, run?, para? }`), `fill` (`{ shape, color }`),
 *   `place` (`{ shape, x, y, w, h }`), `chart` (`{ shape, categories,
 *   series }`) and `notes` (`{ slide, text }`).
 * - `insert` / `delete` on `text:<shape ref>`: the session's typing, written
 *   as the whole text of the shape.
 */
import type {
  ChartSeriesData,
  CollabEntries,
  Created,
  DeckOutline,
  EditableChartKind,
  EditOp as EngineOp,
  EntryChange,
  NewShape,
  ParaPatch,
  RunPatch,
} from '@core/pptx-engine/types';
import { match } from 'ts-pattern';
import {
  type EditOp,
  isDeleteOp,
  isInsertOp,
  type LiveLocale,
  type LiveText,
  pickText,
} from '../types';

/** A text of the deck: the same in every language, or one per language. */
export type SlideText = string | LiveText;

/** What a new shape is; texts are resolved in the world's language when it is added. */
export type SlideShapeSpec =
  | { kind: 'textBox' }
  | { kind: 'shape'; preset: string }
  | { kind: 'line'; arrow?: boolean }
  | {
      kind: 'chart';
      chartType: EditableChartKind;
      categories: SlideText[];
      series: { name: SlideText; values: (number | null)[] }[];
      title?: SlideText;
    };

function resolve(text: SlideText, locale: LiveLocale): string {
  return typeof text === 'string' ? text : pickText(text, locale);
}

/** The engine's own description of a new shape. */
export function newShapeOf(spec: SlideShapeSpec, locale: LiveLocale): NewShape {
  if (spec.kind !== 'chart') {
    return spec.kind === 'textBox'
      ? { kind: 'textBox', text: '' }
      : spec.kind === 'shape'
        ? { kind: 'shape', preset: spec.preset, text: '' }
        : { kind: 'line', ...(spec.arrow ? { arrow: true } : {}) };
  }
  return {
    kind: 'chart',
    chartType: spec.chartType,
    categories: spec.categories.map((each) => resolve(each, locale)),
    series: spec.series.map(
      (each): ChartSeriesData => ({
        name: resolve(each.name, locale),
        values: each.values,
      })
    ),
    ...(spec.title ? { title: resolve(spec.title, locale) } : {}),
  };
}

/** The roles a scene asks a layout by; the file's own layouts answer them. */
export type SlideLayoutRole = 'title' | 'content' | 'titleOnly' | 'blank';

export type SlideAdoptOp = {
  kind: 'adopt';
  ref: string;
  index: number;
  title?: string;
  body?: string;
  /** Empties the slide's other text boxes (the sample's leftover lines). */
  clearRest?: boolean;
};
export type SlideAddOp = {
  kind: 'slide';
  ref: string;
  layout: SlideLayoutRole;
  /** Ref for the title placeholder, once the slide exists. */
  title?: string;
  /** Ref for the body placeholder. */
  body?: string;
};
export type SlideShapeOp = {
  kind: 'shape';
  ref: string;
  slide: string;
  shape: SlideShapeSpec;
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  line?: string;
};
export type SlideFormatOp = {
  kind: 'format';
  shape: string;
  run?: RunPatch;
  para?: ParaPatch;
};
export type SlideFillOp = { kind: 'fill'; shape: string; color: string };
export type SlidePlaceOp = {
  kind: 'place';
  shape: string;
  x: number;
  y: number;
  w: number;
  h: number;
};
export type SlideChartOp = {
  kind: 'chart';
  shape: string;
  categories: SlideText[];
  series: { name: SlideText; values: (number | null)[] }[];
};
export type SlideNotesOp = { kind: 'notes'; slide: string; text: SlideText };

/** What the adapter knows of the file's deck before an op. */
export type DeckFacts = {
  /** Slide size in points. */
  width: number;
  height: number;
  layouts: readonly { name: string; kind: string }[];
};

/** The engine ids behind the refs of a run. */
export type Refs = {
  slides: Map<string, number>;
  shapes: Map<string, { slide: number; shape: number }>;
};

export function emptyRefs(): Refs {
  return { slides: new Map(), shapes: new Map() };
}

/**
 * One step of an op against the engine: the engine ops to apply (built when
 * the stage runs, since an earlier stage may have created what they name) and
 * what to remember from the result.
 */
export type Stage = {
  ops: (refs: Refs) => EngineOp[];
  /** Remember ids the engine created. */
  bind?: (created: Created[], refs: Refs) => void;
  /** Remember ids found in the deck's outline (placeholders of a slide). */
  bindOutline?: (outline: DeckOutline, refs: Refs) => void;
};

/** What an op did, for the cursor: the shape or slide the agent now works at. */
export type SlideFocus = { slide: string; shape?: string };

/** The stages of one op, the place it works at, and whether it makes something new (the cursor flashes it). */
export type SlidePlan = { stages: Stage[]; focus: SlideFocus; flash: boolean };

/** Typed text by target, kept by the adapter across ops (the engine takes whole texts). */
export type TypedTexts = Map<string, string>;

const LAYOUT_KINDS: Record<SlideLayoutRole, readonly string[]> = {
  title: ['title'],
  content: ['obj', 'titleandobj', 'titleandbody'],
  titleOnly: ['titleonly'],
  blank: ['blank'],
};

const LAYOUT_NAMES: Record<SlideLayoutRole, RegExp> = {
  title: /^title( slide)?$/i,
  content: /(content|body|text)/i,
  titleOnly: /title only/i,
  blank: /blank/i,
};

/** The layout name of the file that plays `role`; `undefined` lets the engine pick. */
export function layoutNameFor(
  role: SlideLayoutRole,
  layouts: DeckFacts['layouts']
): string | undefined {
  const kinds = LAYOUT_KINDS[role];
  const byKind = layouts.find((layout) =>
    kinds.includes(layout.kind.toLowerCase())
  );
  if (byKind) return byKind.name;
  return layouts.find((layout) => LAYOUT_NAMES[role].test(layout.name))?.name;
}

/** Points of a slide for a fraction. */
function points(fraction: number, size: number): number {
  return Math.round(fraction * size * 10) / 10;
}

const TITLE_PLACEHOLDER = /title/i;
const BODY_PLACEHOLDER = /^(body|subtitle|obj|content)/i;

/** The id of the slide's placeholder that plays `role`, if it has one. */
export function placeholderOf(
  outline: DeckOutline,
  slideId: number,
  role: 'title' | 'body'
): number | undefined {
  const slide = outline.slides.find((candidate) => candidate.id === slideId);
  if (!slide) return undefined;
  const pattern = role === 'title' ? TITLE_PLACEHOLDER : BODY_PLACEHOLDER;
  return slide.shapes.find(
    (shape) =>
      shape.placeholder !== undefined &&
      shape.textEditable &&
      pattern.test(shape.placeholder)
  )?.id;
}

/** The slide's text boxes (not placeholders), in reading order. */
export function textBoxesOf(outline: DeckOutline, slideId: number): number[] {
  const slide = outline.slides.find((candidate) => candidate.id === slideId);
  if (!slide) return [];
  return slide.shapes
    .filter(
      (shape) =>
        shape.kind === 'text' &&
        shape.placeholder === undefined &&
        shape.textEditable &&
        !shape.hidden
    )
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((shape) => shape.id);
}

function bindPlaceholders(
  outline: DeckOutline,
  slideRef: string,
  names: { title?: string; body?: string },
  refs: Refs
): void {
  const slideId = refs.slides.get(slideRef);
  if (slideId === undefined) return;
  for (const role of ['title', 'body'] as const) {
    const name = names[role];
    if (!name) continue;
    const shape = placeholderOf(outline, slideId, role);
    if (shape !== undefined) refs.shapes.set(name, { slide: slideId, shape });
  }
}

/** Binds the title and body of a slide that has no placeholders to its text boxes. */
function bindTextBoxes(
  outline: DeckOutline,
  slideRef: string,
  names: { title?: string; body?: string },
  refs: Refs
): void {
  const slideId = refs.slides.get(slideRef);
  if (slideId === undefined) return;
  const boxes = textBoxesOf(outline, slideId);
  const wanted = [names.title, names.body];
  wanted.forEach((name, at) => {
    const shape = boxes[at];
    if (name && shape !== undefined && !refs.shapes.has(name)) {
      refs.shapes.set(name, { slide: slideId, shape });
    }
  });
}

function target(refs: Refs, ref: string) {
  return refs.shapes.get(ref);
}

/** `fill` colour as the engine takes it (`RRGGBB` without the hash). */
function hex(color: string): string {
  return color.replace(/^#/, '');
}

function adopt(op: SlideAdoptOp): SlidePlan {
  let leftovers: { slide: number; shape: number }[] = [];
  return {
    flash: false,
    focus: { slide: op.ref },
    stages: [
      {
        ops: () => [],
        bindOutline: (outline, refs) => {
          const slide = outline.slides[op.index];
          if (!slide) return;
          refs.slides.set(op.ref, slide.id);
          bindPlaceholders(outline, op.ref, op, refs);
          bindTextBoxes(outline, op.ref, op, refs);
          if (op.clearRest) {
            const bound = new Set(
              [op.title, op.body].flatMap((name) => {
                const at = name ? refs.shapes.get(name) : undefined;
                return at ? [at.shape] : [];
              })
            );
            leftovers = textBoxesOf(outline, slide.id)
              .filter((shape) => !bound.has(shape))
              .map((shape) => ({ slide: slide.id, shape }));
          }
        },
      },
      {
        ops: () =>
          leftovers.map((at) => ({ op: 'setText' as const, ...at, text: '' })),
      },
    ],
  };
}

function addSlide(op: SlideAddOp, facts: DeckFacts): SlidePlan {
  const layout = layoutNameFor(op.layout, facts.layouts);
  return {
    flash: true,
    focus: { slide: op.ref },
    stages: [
      {
        ops: () => [{ op: 'addSlide', ...(layout ? { layout } : {}) }],
        bind: (created, refs) => {
          const slide = created.find((entry) => entry.slide !== undefined);
          if (slide) refs.slides.set(op.ref, slide.slide);
        },
        bindOutline: (outline, refs) =>
          bindPlaceholders(outline, op.ref, op, refs),
      },
    ],
  };
}

function addShape(
  op: SlideShapeOp,
  facts: DeckFacts,
  locale: LiveLocale
): SlidePlan {
  return {
    flash: true,
    focus: { slide: op.slide, shape: op.ref },
    stages: [
      {
        ops: (refs) => {
          const slide = refs.slides.get(op.slide);
          if (slide === undefined) return [];
          return [
            {
              op: 'addShape',
              slide,
              shape: newShapeOf(op.shape, locale),
              x: points(op.x, facts.width),
              y: points(op.y, facts.height),
              w: points(op.w, facts.width),
              h: points(op.h, facts.height),
            },
          ];
        },
        bind: (created, refs) => {
          const shape = created.find((entry) => entry.shape !== undefined);
          if (shape?.shape !== undefined) {
            refs.shapes.set(op.ref, { slide: shape.slide, shape: shape.shape });
          }
        },
      },
      ...(op.fill || op.line
        ? [
            {
              ops: (refs: Refs): EngineOp[] => {
                const at = target(refs, op.ref);
                if (!at) return [];
                const ops: EngineOp[] = [];
                if (op.fill) {
                  ops.push({
                    op: 'setFill',
                    ...at,
                    fill: { kind: 'solid', color: hex(op.fill) },
                  });
                }
                if (op.line) {
                  ops.push({
                    op: 'setLine',
                    ...at,
                    line: { color: hex(op.line), width: 1.5 },
                  });
                }
                return ops;
              },
            } satisfies Stage,
          ]
        : []),
    ],
  };
}

function single(
  focus: SlideFocus,
  build: (refs: Refs) => EngineOp[],
  flash = false
): SlidePlan {
  return { focus, flash, stages: [{ ops: build }] };
}

/** The focus of an op on a shape: its slide is found when the stage runs. */
function shapeFocus(shape: string): SlideFocus {
  return { slide: '', shape };
}

function formatShape(op: SlideFormatOp): SlidePlan {
  return single(shapeFocus(op.shape), (refs) => {
    const at = target(refs, op.shape);
    if (!at) return [];
    const ops: EngineOp[] = [];
    if (op.run) {
      ops.push({
        op: 'formatText',
        ...at,
        props: op.run.color ? { ...op.run, color: hex(op.run.color) } : op.run,
      });
    }
    if (op.para) ops.push({ op: 'formatParagraphs', ...at, props: op.para });
    return ops;
  });
}

function writeText(ref: string, text: string): SlidePlan {
  return single(shapeFocus(ref), (refs) => {
    const at = target(refs, ref);
    return at ? [{ op: 'setText', ...at, text }] : [];
  });
}

/** Which text a typing target is: `text:<shape ref>`. */
export function parseTextTarget(targetName: string): string | undefined {
  const match = /^text:(.+)$/.exec(targetName);
  return match?.[1];
}

/**
 * Plans one op. Returns `undefined` when the op has nothing to do; throws for
 * an op that is wrong (an unknown kind).
 */
export function planSlideOp(
  op: EditOp,
  facts: DeckFacts,
  typed: TypedTexts,
  locale: LiveLocale
): SlidePlan | undefined {
  if (isInsertOp(op) || isDeleteOp(op)) {
    const ref = parseTextTarget(op.target);
    if (!ref) return undefined;
    const before = typed.get(op.target) ?? '';
    const text = isInsertOp(op)
      ? before + op.text
      : before.slice(0, Math.max(0, before.length - op.count));
    typed.set(op.target, text);
    return writeText(ref, text);
  }
  return match(op.kind)
    .with('adopt', () => adopt(op as SlideAdoptOp))
    .with('slide', () => addSlide(op as SlideAddOp, facts))
    .with('shape', () => addShape(op as SlideShapeOp, facts, locale))
    .with('format', () => formatShape(op as SlideFormatOp))
    .with('fill', () => {
      const fill = op as SlideFillOp;
      return single(
        shapeFocus(fill.shape),
        (refs) => {
          const at = target(refs, fill.shape);
          return at
            ? [
                {
                  op: 'setFill',
                  ...at,
                  fill: { kind: 'solid', color: hex(fill.color) },
                },
              ]
            : [];
        },
        true
      );
    })
    .with('place', () => {
      const place = op as SlidePlaceOp;
      return single(shapeFocus(place.shape), (refs) => {
        const at = target(refs, place.shape);
        return at
          ? [
              {
                op: 'setTransform',
                ...at,
                x: points(place.x, facts.width),
                y: points(place.y, facts.height),
                w: points(place.w, facts.width),
                h: points(place.h, facts.height),
              },
            ]
          : [];
      });
    })
    .with('chart', () => {
      const chart = op as SlideChartOp;
      return single(shapeFocus(chart.shape), (refs) => {
        const at = target(refs, chart.shape);
        return at
          ? [
              {
                op: 'setChartData',
                ...at,
                categories: chart.categories.map((each) =>
                  resolve(each, locale)
                ),
                series: chart.series.map(
                  (each): ChartSeriesData => ({
                    name: resolve(each.name, locale),
                    values: each.values,
                  })
                ),
              },
            ]
          : [];
      });
    })
    .with('notes', () => {
      const notes = op as SlideNotesOp;
      return single({ slide: notes.slide }, (refs) => {
        const slide = refs.slides.get(notes.slide);
        return slide === undefined
          ? []
          : [{ op: 'setNotes', slide, text: resolve(notes.text, locale) }];
      });
    })
    .otherwise(() => {
      throw new Error(`slides: the op "${op.kind}" is not known`);
    });
}

/** The slide ref a shape ref was created on, if the run knows it. */
export function slideRefOfShape(
  refs: Refs,
  shapeRef: string
): string | undefined {
  const shape = refs.shapes.get(shapeRef);
  if (!shape) return undefined;
  for (const [ref, id] of refs.slides) if (id === shape.slide) return ref;
  return undefined;
}

/** The entry changes that turn the shared maps `from` into `to`. */
export function entryChanges(
  from: CollabEntries,
  to: CollabEntries
): EntryChange[] {
  const changes: EntryChange[] = [];
  for (const container of new Set([...Object.keys(from), ...Object.keys(to)])) {
    const before = from[container] ?? {};
    const after = to[container] ?? {};
    for (const [key, value] of Object.entries(after)) {
      if (before[key] !== value) changes.push({ container, key, value });
    }
    for (const key of Object.keys(before)) {
      if (!(key in after)) changes.push({ container, key, value: null });
    }
  }
  return changes;
}

/** Applies entry changes to a copy of the shared maps (what the engine now knows). */
export function withChanges(
  entries: CollabEntries,
  changes: readonly EntryChange[]
): CollabEntries {
  const next: CollabEntries = Object.fromEntries(
    Object.entries(entries).map(([name, values]) => [name, { ...values }])
  );
  for (const change of changes) {
    const map = next[change.container] ?? {};
    next[change.container] = map;
    if (change.value === undefined || change.value === null) {
      delete map[change.key];
    } else {
      map[change.key] = change.value;
    }
  }
  return next;
}

/** A shape's box as fractions of the slide, for the cursor. */
export function shapeBox(
  outline: DeckOutline,
  at: { slide: number; shape: number }
): { x: number; y: number; w: number; h: number } | undefined {
  const slide = outline.slides.find((candidate) => candidate.id === at.slide);
  const shape = slide?.shapes.find((candidate) => candidate.id === at.shape);
  if (!shape || outline.width <= 0 || outline.height <= 0) return undefined;
  return {
    x: shape.x / outline.width,
    y: shape.y / outline.height,
    w: shape.w / outline.width,
    h: shape.h / outline.height,
  };
}
