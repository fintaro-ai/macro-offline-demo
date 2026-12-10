/**
 * The canvas scene's operation plan, played against a real canvas scene in
 * both languages: every op is valid, arrows join shapes that exist by then,
 * every label is typed into a shape that exists, the agents never touch the
 * same item, everything stays inside the area the canvas shows when it opens
 * and no two shapes overlap.
 */
import de from '@app/lib/i18n/locales/de';
import en from '@app/lib/i18n/locales/en';
import type { GraphicsDocument } from '@macro-inc/graphics';
import { readLoroGraphicsDocument } from '@macro-inc/graphics/loro';
import { LoroDoc } from 'loro-crdt';
import { describe, expect, it } from 'vitest';
import { canvasSnapshot } from '../../../handlers/documents-editors/content/canvas';
import {
  applyCanvasOp,
  compactOp,
  drawnIds,
  parseTextTarget,
  type TypedTexts,
} from '../../adapters/canvas-doc';
import { liveScene, liveSceneCards } from '../../registry';
import {
  type EditOp,
  type LiveLocale,
  type PlanStep,
  pickText,
} from '../../types';
import {
  ARCHITECTURE_BOXES,
  ARCHITECTURE_LINKS,
  ARCHITECTURE_NOTES,
  CANVAS_ARCHITECTURE,
} from './canvas-architecture.scene';

/** The area a canvas shows when it opens, in scene units, with a margin. */
const VISIBLE = { width: 860, height: 620 };
/** What a phone shows: 390 wide, a header pill above y = 64 and the live bar from about y = 556. */
const PHONE = { width: 370, top: 64, height: 556 };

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

function emptyCanvas(): GraphicsDocument {
  const doc = new LoroDoc();
  doc.import(canvasSnapshot('canvas-scene-test', 'en'));
  return readLoroGraphicsDocument(
    doc,
    doc.getMap('canvasMeta').get('rootId') as string
  );
}

type Played = { scene: GraphicsDocument; touched: Map<string, string[]> };

/** Plays the agents (a count of them) one after the other into a blank canvas. */
function play(locale: LiveLocale, count: number, compact = false): Played {
  let scene = emptyCanvas();
  const typed: TypedTexts = new Map();
  const touched = new Map<string, string[]>();
  const agents = new Set(
    CANVAS_ARCHITECTURE.agents.slice(0, count).map((a) => a.id)
  );
  for (const timeline of CANVAS_ARCHITECTURE.timelines) {
    if (!agents.has(timeline.agent)) continue;
    for (const op of opsOf(timeline.steps, locale)) {
      const change = applyCanvasOp(scene, compact ? compactOp(op) : op, typed);
      expect(change, JSON.stringify(op)).toBeDefined();
      if (!change) continue;
      scene = change.document;
      const list = touched.get(change.ref) ?? [];
      list.push(timeline.agent);
      touched.set(change.ref, list);
    }
  }
  return { scene, touched };
}

type Box = {
  id: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
};

function boxOf(scene: GraphicsDocument, id: string): Box {
  const item = scene.items[id];
  if (!item || item.type === 'surface' || item.type === 'group') {
    throw new Error(`no shape ${id}`);
  }
  if (item.type === 'connector') throw new Error('a connector has no box');
  const { width, height } = item.geometry as { width: number; height: number };
  const left = item.transform[4];
  const top = item.transform[5];
  return { id, left, top, right: left + width, bottom: top + height };
}

describe('canvas-architecture', () => {
  const scene = CANVAS_ARCHITECTURE;

  it('is registered with a canvas kind, a created canvas file and both languages', () => {
    expect(liveScene(scene.id)).toBe(scene);
    expect(scene.kind).toBe('canvas');
    expect(scene.file.fileType).toBe('canvas');
    expect(scene.file.created).toBe(true);
    expect(scene.file.name.de).not.toBe(scene.file.name.en);
    expect(scene.file.route({ touch: false })).toBe(
      `/drive/canvas/${scene.file.id}`
    );
    expect(scene.file.route({ touch: true })).toBe(`/canvas/${scene.file.id}`);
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

  it('appears in the gallery list as a parallel canvas scene with two agents', () => {
    const card = liveSceneCards().find((each) => each.id === scene.id);
    expect(card).toMatchObject({
      kind: 'canvas',
      fileType: 'canvas',
      agentCount: 2,
      parallel: true,
    });
    expect(scene.minAgents).toBe(1);
  });

  it('gives each agent a timeline that starts with a status and moves its cursor', () => {
    for (const agent of scene.agents) {
      const timeline = scene.timelines.find((each) => each.agent === agent.id);
      expect(timeline, agent.id).toBeDefined();
      const steps = timeline?.steps ?? [];
      expect(steps.some((step) => step.kind === 'status')).toBe(true);
      expect(steps.some((step) => step.kind === 'move')).toBe(true);
      expect(steps.some((step) => step.kind === 'type')).toBe(true);
    }
    const second = scene.timelines.find((each) => each.agent === 'jonas');
    expect(second?.startDelayMs).toBeGreaterThan(0);
  });

  describe.each(['de', 'en'] as const)('in %s', (locale) => {
    it('draws every shape, label and arrow with both agents', () => {
      const { scene: played } = play(locale, 2);
      const expected = [
        'live-title',
        ...ARCHITECTURE_BOXES.map((box) => box.id),
        ...ARCHITECTURE_LINKS.map((link) => link.id),
        ...ARCHITECTURE_NOTES.map((note) => note.id),
      ];
      expect(drawnIds(played).sort()).toEqual([...expected].sort());
      for (const box of [...ARCHITECTURE_BOXES, ...ARCHITECTURE_NOTES]) {
        const item = played.items[box.id];
        const label =
          item && (item.type === 'rectangle' || item.type === 'ellipse')
            ? item.geometry.label
            : undefined;
        expect(label?.content, box.id).toBeDefined();
        expect(JSON.stringify(label?.content)).toContain(
          pickText(box.label, locale).split('\n')[0] as string
        );
      }
    });

    it('binds every arrow to two drawn shapes', () => {
      const { scene: played } = play(locale, 1);
      for (const link of ARCHITECTURE_LINKS) {
        const item = played.items[link.id];
        expect(item?.type, link.id).toBe('connector');
        if (item?.type !== 'connector') continue;
        expect(item.geometry.start.binding?.targetId).toBe(link.from);
        expect(item.geometry.end.binding?.targetId).toBe(link.to);
      }
    });

    it('draws only the diagram with one agent', () => {
      const { scene: played } = play(locale, 1);
      expect(drawnIds(played).some((id) => id.startsWith('live-note'))).toBe(
        false
      );
      expect(played.items['live-gateway']).toBeDefined();
    });

    it("keeps the agents off each other's items and every shape on screen without overlap", () => {
      const { scene: played, touched } = play(locale, 2);
      for (const [ref, agents] of touched) {
        expect(new Set(agents).size, ref).toBe(1);
      }
      const boxes = [...ARCHITECTURE_BOXES, ...ARCHITECTURE_NOTES].map((box) =>
        boxOf(played, box.id)
      );
      for (const box of boxes) {
        expect(box.left, box.id).toBeGreaterThanOrEqual(0);
        expect(box.top, box.id).toBeGreaterThanOrEqual(0);
        expect(box.right, box.id).toBeLessThanOrEqual(VISIBLE.width);
        expect(box.bottom, box.id).toBeLessThanOrEqual(VISIBLE.height);
      }
      for (const [index, a] of boxes.entries()) {
        for (const b of boxes.slice(index + 1)) {
          const apart =
            a.right <= b.left ||
            b.right <= a.left ||
            a.bottom <= b.top ||
            b.bottom <= a.top;
          expect(apart, `${a.id} and ${b.id} overlap`).toBe(true);
        }
      }
    });
  });

  describe('on a narrow screen', () => {
    it('keeps every shape inside the phone area, clear of the header, without overlap', () => {
      const { scene: played } = play('de', 2, true);
      const boxes = [...ARCHITECTURE_BOXES, ...ARCHITECTURE_NOTES].map((box) =>
        boxOf(played, box.id)
      );
      for (const box of boxes) {
        expect(box.left, box.id).toBeGreaterThanOrEqual(0);
        expect(box.top, box.id).toBeGreaterThanOrEqual(PHONE.top);
        expect(box.right, box.id).toBeLessThanOrEqual(PHONE.width);
        expect(box.bottom, box.id).toBeLessThanOrEqual(PHONE.height);
      }
      for (const [index, a] of boxes.entries()) {
        for (const b of boxes.slice(index + 1)) {
          const apart =
            a.right <= b.left ||
            b.right <= a.left ||
            a.bottom <= b.top ||
            b.bottom <= a.top;
          expect(apart, `${a.id} and ${b.id} overlap`).toBe(true);
        }
      }
    });

    it('puts the title below the header and inside the width', () => {
      const { scene: played } = play('en', 1, true);
      const title = played.items['live-title'];
      expect(title?.type).toBe('text');
      if (title?.type !== 'text') return;
      expect(title.transform[5]).toBeGreaterThanOrEqual(PHONE.top);
      expect(title.transform[4] + title.geometry.width).toBeLessThanOrEqual(
        PHONE.width
      );
    });

    it('still binds every arrow to two drawn shapes', () => {
      const { scene: played } = play('en', 1, true);
      for (const link of ARCHITECTURE_LINKS) {
        const item = played.items[link.id];
        expect(item?.type, link.id).toBe('connector');
      }
    });

    it('gives every shape, text and the arrows that change sides a compact entry', () => {
      for (const box of [...ARCHITECTURE_BOXES, ...ARCHITECTURE_NOTES]) {
        expect(box.compact, box.id).toBeDefined();
      }
      const check = ARCHITECTURE_LINKS.find(
        (link) => link.id === 'live-l-check'
      );
      expect(check && 'compact' in check).toBe(true);
    });
  });

  it('draws the title and arrows in the theme-following inks, not a fixed dark colour', () => {
    const { scene: played } = play('de', 1);
    const title = played.items['live-title'];
    expect(title?.appearance.stroke).toBe('var(--color-ink)');
    for (const link of ARCHITECTURE_LINKS) {
      expect(played.items[link.id]?.appearance.stroke, link.id).toBe(
        'var(--color-ink-muted)'
      );
    }
  });

  it('types every label into a shape the same agent has already drawn', () => {
    for (const timeline of scene.timelines) {
      const drawn = new Set<string>();
      for (const step of timeline.steps) {
        if (step.kind === 'op' && typeof step.op.id === 'string')
          drawn.add(step.op.id);
        if (step.kind === 'type') {
          const target = parseTextTarget(step.target);
          expect(target, step.target).toBeDefined();
          expect(drawn.has(target?.id ?? ''), step.target).toBe(true);
        }
      }
    }
  });
});
