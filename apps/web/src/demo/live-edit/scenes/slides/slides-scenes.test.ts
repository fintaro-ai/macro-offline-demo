/**
 * The slides scene's operation plan, planned against a stand-in deck in both
 * languages: every op names slides and shapes that exist by then, typed text
 * goes into shapes the agent made or adopted, shape boxes stay on the slide
 * and the registry lists the scene with titles in both languages.
 */
import de from '@app/lib/i18n/locales/de';
import en from '@app/lib/i18n/locales/en';
import { describe, expect, it } from 'vitest';
import {
  type DeckFacts,
  emptyRefs,
  layoutNameFor,
  parseTextTarget,
  planSlideOp,
  type SlideShapeOp,
  type TypedTexts,
} from '../../adapters/slides-doc';
import { liveScene, liveSceneCards } from '../../registry';
import type { EditOp, LiveLocale, PlanStep } from '../../types';
import { pickText } from '../../types';
import { SLIDES_DECK } from './slides-deck.scene';

const FACTS: DeckFacts = {
  width: 960,
  height: 540,
  layouts: [
    { name: 'Title Slide', kind: 'title' },
    { name: 'Title and Content', kind: 'obj' },
    { name: 'Title Only', kind: 'titleOnly' },
    { name: 'Blank', kind: 'blank' },
  ],
};

function opsOf(steps: readonly PlanStep[], locale: LiveLocale): EditOp[] {
  const ops: EditOp[] = [];
  for (const step of steps) {
    if (step.kind === 'op') ops.push(step.op);
    if (step.kind === 'type') {
      ops.push({
        kind: 'insert',
        target: step.target,
        text: pickText(step.text, locale),
      });
    }
  }
  return ops;
}

/** Plays the plan against a fake engine: ids are handed out as the engine would. */
function play(locale: LiveLocale) {
  const refs = emptyRefs();
  const typed: TypedTexts = new Map();
  const engineOps: string[] = [];
  let nextId = 100;
  const timeline = SLIDES_DECK.timelines[0];
  for (const op of opsOf(timeline?.steps ?? [], locale)) {
    const plan = planSlideOp(op, FACTS, typed, locale);
    expect(plan, JSON.stringify(op)).toBeDefined();
    for (const stage of plan?.stages ?? []) {
      const ops = stage.ops(refs);
      engineOps.push(...ops.map((each) => each.op));
      if (ops.length > 0 && stage.bind) {
        const slide = ops.some((each) => each.op === 'addSlide');
        const created = slide
          ? [{ slide: nextId++ }]
          : [{ slide: (ops[0] as { slide: number }).slide, shape: nextId++ }];
        stage.bind(created, refs);
      }
      stage.bindOutline?.(
        {
          width: FACTS.width,
          height: FACTS.height,
          layouts: [],
          tableStyles: [],
          themeColors: [],
          slides: [0, 1, 2, 3, 4].map((index) => ({
            id: index === 0 ? 1 : 100 + index,
            index,
            layout: '',
            hidden: false,
            shapes: [
              { id: 10, placeholder: 'ctrTitle', textEditable: true },
              { id: 11, placeholder: 'subTitle', textEditable: true },
            ],
          })),
        } as never,
        refs
      );
    }
  }
  return { refs, typed, engineOps };
}

describe('slides-deck', () => {
  const scene = SLIDES_DECK;

  it('is registered with a slides kind, a created pptx file and both languages', () => {
    expect(liveScene(scene.id)).toBe(scene);
    expect(scene.kind).toBe('slides');
    expect(scene.file.fileType).toBe('pptx');
    expect(scene.file.created).toBe(true);
    expect(scene.file.name.de).not.toBe(scene.file.name.en);
    // The presentation block has no Drive-nested route.
    expect(scene.file.route({ touch: false })).toBe(`/pptx/${scene.file.id}`);
    expect(scene.file.route({ touch: true })).toBe(`/pptx/${scene.file.id}`);
    for (const key of [scene.titleKey, scene.descriptionKey]) {
      const [namespace, name] = key.split('.') as [string, string];
      for (const locale of [en, de] as const) {
        const value = (locale as Record<string, Record<string, unknown>>)[
          namespace
        ]?.[name];
        expect(typeof value, key).toBe('string');
      }
    }
  });

  it('appears in the gallery list as a single-agent slides scene', () => {
    expect(liveSceneCards().find((each) => each.id === scene.id)).toMatchObject(
      {
        kind: 'slides',
        fileType: 'pptx',
        agentCount: 1,
        parallel: false,
      }
    );
  });

  it('has the file id the demo derives the sample bytes from', () => {
    expect(scene.file.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('gives its agent a status, ops and typed text', () => {
    const steps = scene.timelines[0]?.steps ?? [];
    expect(steps.some((step) => step.kind === 'status')).toBe(true);
    expect(steps.some((step) => step.kind === 'op')).toBe(true);
    expect(steps.some((step) => step.kind === 'type')).toBe(true);
  });

  describe.each(['de', 'en'] as const)('in %s', (locale) => {
    it('builds the title, agenda, chart and closing slides', () => {
      const { refs, engineOps } = play(locale);
      for (const slide of ['cover', 'agenda', 'revenue', 'close']) {
        expect(refs.slides.has(slide), slide).toBe(true);
      }
      expect(engineOps.filter((each) => each === 'addSlide')).toHaveLength(3);
      expect(engineOps).toContain('addShape');
      expect(engineOps).toContain('setChartData');
      expect(engineOps).toContain('setText');
      expect(engineOps).toContain('setNotes');
    });

    it('types only into shapes that exist by then, and keeps every shape on the slide', () => {
      const refs = emptyRefs();
      const typed: TypedTexts = new Map();
      const known = new Set<string>();
      for (const op of opsOf(SLIDES_DECK.timelines[0]?.steps ?? [], locale)) {
        if (op.kind === 'adopt') {
          for (const name of [op.title, op.body]) {
            if (typeof name === 'string') known.add(name);
          }
        }
        if (op.kind === 'slide') {
          for (const name of [op.title, op.body]) {
            if (typeof name === 'string') known.add(name);
          }
        }
        if (op.kind === 'shape') {
          const shape = op as unknown as SlideShapeOp;
          known.add(shape.ref);
          for (const value of [
            shape.x,
            shape.y,
            shape.x + shape.w,
            shape.y + shape.h,
          ]) {
            expect(value, shape.ref).toBeGreaterThanOrEqual(0);
            expect(value, shape.ref).toBeLessThanOrEqual(1);
          }
        }
        if (op.kind === 'insert') {
          const ref = parseTextTarget(String(op.target));
          expect(ref, String(op.target)).toBeDefined();
          expect(known.has(ref ?? ''), String(op.target)).toBe(true);
        }
        // Planning never throws and never reaches for a ref it cannot know.
        expect(() => planSlideOp(op, FACTS, typed, locale)).not.toThrow();
      }
      expect(refs.slides.size).toBe(0);
    });

    it('rewrites a typed text as the whole text, letter by letter', () => {
      const typed: TypedTexts = new Map();
      planSlideOp(
        { kind: 'insert', target: 'text:a', text: 'Hel' },
        FACTS,
        typed,
        locale
      );
      planSlideOp(
        { kind: 'insert', target: 'text:a', text: 'lo' },
        FACTS,
        typed,
        locale
      );
      expect(typed.get('text:a')).toBe('Hello');
      planSlideOp(
        { kind: 'delete', target: 'text:a', count: 2 },
        FACTS,
        typed,
        locale
      );
      expect(typed.get('text:a')).toBe('Hel');
    });
  });

  it('picks a layout by role and leaves the choice to the engine when none fits', () => {
    expect(layoutNameFor('title', FACTS.layouts)).toBe('Title Slide');
    expect(layoutNameFor('content', FACTS.layouts)).toBe('Title and Content');
    expect(layoutNameFor('titleOnly', FACTS.layouts)).toBe('Title Only');
    expect(layoutNameFor('blank', FACTS.layouts)).toBe('Blank');
    expect(
      layoutNameFor('blank', [{ name: 'Custom', kind: 'cust' }])
    ).toBeUndefined();
  });

  it('refuses an unknown op kind', () => {
    expect(() =>
      planSlideOp({ kind: 'frobnicate' }, FACTS, new Map(), 'en')
    ).toThrow(/not known/);
  });
});
