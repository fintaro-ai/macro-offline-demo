/**
 * The Markdown scenes: their operation plan is well formed (every block an
 * agent types into was made first, every `after` names a block that exists,
 * table cells lie inside their table, both languages are written), and the
 * plan, played step by step through the real adapter with the agents
 * interleaved, leaves the document the plan describes, in the right order,
 * with nothing lost or doubled, in both languages.
 */
import { LoroDoc } from 'loro-crdt';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadDemoDomains } from '../../../handlers';
import {
  openRoom,
  type SyncRoom,
} from '../../../handlers/documents-editors/sync/rooms';
import { loadDemoSeeds, seedWorld } from '../../../seed';
import { setDemoStore } from '../../../store/current';
import { DemoStore } from '../../../store/store';
import {
  createMarkdownAdapter,
  type MdNode,
  textOfBlock,
} from '../../adapters/markdown';
import { parseTarget } from '../../adapters/markdown-blocks';
import { createRng, planTyping, scriptMsOf } from '../../cadence';
import { createOverlayStore } from '../../overlay';
import { LIVE_SCENES, liveSceneCards } from '../../registry';
import type {
  AdapterEnv,
  AgentSpec,
  EditOp,
  LiveLocale,
  LiveScene,
  PlanStep,
} from '../../types';
import { pickText } from '../../types';
import { MARKDOWN_PARALLEL } from './markdown-parallel.scene';
import { MARKDOWN_REVIEW } from './markdown-review.scene';
import { MARKDOWN_SINGLE } from './markdown-single.scene';

const SCENES = [MARKDOWN_SINGLE, MARKDOWN_PARALLEL, MARKDOWN_REVIEW];
const LOCALES: LiveLocale[] = ['de', 'en'];

// ---------------------------------------------------------------------------
// The plan, read as data

function stepsOf(scene: LiveScene, agentId: string): readonly PlanStep[] {
  return scene.timelines.find((each) => each.agent === agentId)?.steps ?? [];
}

/** The seed's blocks as the plan sees them: the Markdown split at blank lines. */
function seedTexts(scene: LiveScene, locale: LiveLocale): string[] {
  const markdown = scene.file.seed
    ? pickText(scene.file.seed, locale)
    : `# ${pickText(scene.file.name, locale)}`;
  return markdown
    .split(/\n{2,}/)
    .map((block) => block.replace(/^#+\s+/, '').trim());
}

type ModelBlock = { name: string; text: string };

/**
 * What the document holds when every agent has done its part, worked out from
 * the plan alone: seeds, blocks added behind their anchors, typed text,
 * suggestions applied. Independent of how the agents interleave.
 */
function expectedBlocks(scene: LiveScene, locale: LiveLocale): ModelBlock[] {
  const blocks: ModelBlock[] = seedTexts(scene, locale).map((text, index) => ({
    name: `seed:${index}`,
    text,
  }));
  const edits = new Map<string, { find: string; replacement: string }[]>();
  for (const agent of scene.agents) {
    for (const step of stepsOf(scene, agent.id)) {
      if (step.kind === 'op') {
        const op = step.op as Record<string, unknown>;
        if (['block', 'list', 'table'].includes(op.kind as string)) {
          const at =
            typeof op.after === 'string'
              ? blocks.findIndex((each) => each.name === op.after)
              : -1;
          const made = { name: String(op.target), text: '' };
          if (at >= 0) blocks.splice(at + 1, 0, made);
          else blocks.push(made);
        } else if (op.kind === 'strike') {
          const find = pickText(op.find as { de: string; en: string }, locale);
          const list = edits.get(String(op.target)) ?? [];
          list.push({ find, replacement: '' });
          edits.set(String(op.target), list);
        }
      } else if (step.kind === 'type') {
        const { name } = parseTarget(step.target);
        const words = pickText(step.text, locale);
        const pending = edits.get(name);
        const last = pending?.[pending.length - 1];
        if (last && last.replacement === '' && step.target === name) {
          last.replacement = words;
        } else {
          const block = blocks.find((each) => each.name === name);
          if (block) block.text += words;
        }
      }
    }
  }
  for (const [name, list] of edits) {
    const block = blocks.find((each) => each.name === name);
    if (!block) continue;
    for (const edit of list) {
      // The replacement is typed with a leading space; taking it over keeps one space.
      block.text = block.text
        .replace(edit.find, edit.replacement)
        .replace(/ {2,}/g, ' ');
    }
  }
  return blocks;
}

describe('the plan of each scene', () => {
  it('registers three scenes with titles, descriptions, agents and the parallel flag', () => {
    const cards = liveSceneCards().filter((card) => card.kind === 'markdown');
    expect(cards.map((card) => card.id).sort()).toEqual([
      'markdown-parallel',
      'markdown-review',
      'markdown-single',
    ]);
    const by = Object.fromEntries(cards.map((card) => [card.id, card]));
    expect(by['markdown-single']).toMatchObject({
      agentCount: 1,
      parallel: false,
      fileType: 'md',
    });
    expect(by['markdown-parallel']).toMatchObject({
      agentCount: 3,
      minAgents: 2,
      parallel: true,
    });
    expect(by['markdown-review']).toMatchObject({
      agentCount: 2,
      parallel: true,
    });
    for (const scene of SCENES) {
      expect(LIVE_SCENES).toContain(scene);
      expect(scene.titleKey).toMatch(/^demoLiveEdit\.sceneMarkdown/);
      expect(scene.descriptionKey).toMatch(/^demoLiveEdit\.sceneMarkdown/);
    }
  });

  it('names the agents Mara, Jonas and Lena, each with its own colour', () => {
    expect(MARKDOWN_PARALLEL.agents.map((agent) => agent.name)).toEqual([
      'Mara',
      'Jonas',
      'Lena',
    ]);
    expect(
      new Set(MARKDOWN_PARALLEL.agents.map((agent) => agent.color)).size
    ).toBe(3);
    expect(MARKDOWN_REVIEW.agents.map((agent) => agent.role)).toEqual([
      'writer',
      'reviewer',
    ]);
  });

  for (const scene of SCENES) {
    describe(scene.id, () => {
      for (const locale of LOCALES) {
        it(`only types into places that exist (${locale})`, () => {
          const known = new Map<string, MdOpShape>(
            seedTexts(scene, locale).map((_, index) => [
              `seed:${index}`,
              { kind: 'seed' },
            ])
          );
          for (const agent of scene.agents) {
            for (const step of stepsOf(scene, agent.id)) {
              if (step.kind === 'op') {
                const op = step.op as Record<string, unknown>;
                if (['block', 'list', 'table'].includes(op.kind as string)) {
                  const name = String(op.target);
                  expect(known.has(name), `${name} is made twice`).toBe(false);
                  if (typeof op.after === 'string') {
                    expect(known.has(op.after), `after ${op.after}`).toBe(true);
                  }
                  known.set(name, {
                    kind: String(op.kind),
                    items: Number(op.items),
                    rows: Number(op.rows),
                    cols: Number(op.cols),
                  });
                }
              }
              if (step.kind === 'type' || step.kind === 'op') {
                const target =
                  step.kind === 'type'
                    ? step.target
                    : String((step.op as Record<string, unknown>).target);
                const ref = parseTarget(target);
                const made = known.get(ref.name);
                expect(made, `${target} was never made`).toBeDefined();
                if (made?.kind === 'table' && ref.path.length === 2) {
                  expect(ref.path[0]).toBeLessThan(made.rows ?? 0);
                  expect(ref.path[1]).toBeLessThan(made.cols ?? 0);
                }
                if (made?.kind === 'list' && ref.path.length === 1) {
                  expect(ref.path[0]).toBeLessThan(made.items ?? 0);
                }
              }
            }
          }
        });

        it(`writes real text in ${locale} for every typed step`, () => {
          for (const agent of scene.agents) {
            for (const step of stepsOf(scene, agent.id)) {
              if (step.kind !== 'type') continue;
              const words = pickText(step.text, locale);
              expect(words.trim().length).toBeGreaterThan(0);
              // A suggestion's replacement starts with the space that sets it apart from the struck phrase.
              expect(words).toBe(words.trimEnd());
              expect(words.trimStart()).toBe(words.trim());
            }
          }
        });
      }

      it('has a German and an English text for every text of the plan', () => {
        for (const agent of scene.agents) {
          for (const step of stepsOf(scene, agent.id)) {
            const texts =
              step.kind === 'type'
                ? [step.text]
                : step.kind === 'status'
                  ? [step.text]
                  : [];
            for (const each of texts) {
              expect(each.de).not.toBe('');
              expect(each.en).not.toBe('');
              // A translation is not the other language copied.
              if (each.en.length > 14) expect(each.de).not.toBe(each.en);
            }
          }
        }
      });

      it('runs for a watchable time, each agent', () => {
        for (const agent of scene.agents) {
          const timeline = scene.timelines.find(
            (each) => each.agent === agent.id
          );
          let ms = timeline?.startDelayMs ?? 0;
          for (const step of stepsOf(scene, agent.id)) {
            if (step.kind === 'wait') ms += step.ms;
            if (step.kind === 'type') {
              ms += scriptMsOf(
                planTyping(pickText(step.text, 'en'), {
                  rng: createRng(`${scene.id}:${agent.id}`),
                  pace: step.pace,
                  slips: step.slips,
                })
              );
            }
          }
          // Between 15 and 120 seconds at speed 1.
          expect(
            ms,
            `${agent.id} runs ${Math.round(ms / 1000)} s`
          ).toBeGreaterThan(15_000);
          expect(ms).toBeLessThan(120_000);
        }
      });
    });
  }

  it('overlaps the three agents of the parallel scene for most of the run', () => {
    const windows = MARKDOWN_PARALLEL.agents.map((agent) => {
      const timeline = MARKDOWN_PARALLEL.timelines.find(
        (each) => each.agent === agent.id
      );
      let ms = 0;
      for (const step of stepsOf(MARKDOWN_PARALLEL, agent.id)) {
        if (step.kind === 'wait') ms += step.ms;
        if (step.kind === 'type') {
          ms += scriptMsOf(
            planTyping(pickText(step.text, 'en'), {
              rng: createRng(`p:${agent.id}`),
              pace: step.pace,
              slips: step.slips,
            })
          );
        }
      }
      const start = timeline?.startDelayMs ?? 0;
      return { start, end: start + ms };
    });
    const latestStart = Math.max(...windows.map((each) => each.start));
    const earliestEnd = Math.min(...windows.map((each) => each.end));
    // All three write at once for at least 15 seconds.
    expect(earliestEnd - latestStart).toBeGreaterThan(15_000);
  });

  it('suggests only phrases that stand in the draft, in both languages', () => {
    for (const locale of LOCALES) {
      const draft = seedTexts(MARKDOWN_REVIEW, locale);
      for (const step of stepsOf(MARKDOWN_REVIEW, 'jonas')) {
        if (step.kind !== 'op') continue;
        const op = step.op as Record<string, unknown>;
        if (op.kind !== 'strike') continue;
        const index = Number(String(op.target).replace('seed:', ''));
        const find = pickText(op.find as { de: string; en: string }, locale);
        expect(draft[index], `${find} in block ${index}`).toContain(find);
      }
    }
  });
});

type MdOpShape = {
  kind: string;
  items?: number;
  rows?: number;
  cols?: number;
};

// ---------------------------------------------------------------------------
// The plan, played through the real adapter

beforeAll(async () => {
  await Promise.all([loadDemoSeeds(), loadDemoDomains()]);
}, 180_000);

let store: DemoStore;
const overlay = createOverlayStore();

beforeEach(async () => {
  store = new DemoStore('en');
  const world = seedWorld('en', new Date());
  await store.load({
    locale: 'en',
    version: world.version,
    seed: () => world,
    hooks: [],
  });
  setDemoStore(store);
});

function blocksOf(doc: LoroDoc | SyncRoom['doc']): MdNode[] {
  return (
    (doc.toJSON() as { root?: { children?: MdNode[] } }).root?.children ?? []
  );
}

/** One adapter call per entry; typed text arrives in small pieces, like keystroke bursts. */
function opsOf(step: PlanStep, locale: LiveLocale): EditOp[] {
  if (step.kind === 'op') return [step.op];
  if (step.kind !== 'type') return [];
  const words = pickText(step.text, locale);
  const pieces: EditOp[] = [];
  for (let at = 0; at < words.length; at += 5) {
    pieces.push({
      kind: 'insert',
      target: step.target,
      text: words.slice(at, at + 5),
    });
  }
  return pieces;
}

async function play(
  scene: LiveScene,
  locale: LiveLocale,
  agents: readonly AgentSpec[]
) {
  const env: AdapterEnv = {
    locale,
    touch: false,
    signal: new AbortController().signal,
    overlay: overlay.overlay,
  };
  const adapter = createMarkdownAdapter();
  await adapter.prepare(scene.file, env);
  const room = await openRoom(scene.file.id, store);
  // A second document stands in for the open editor: it only receives what the room broadcasts.
  const editor = new LoroDoc();
  editor.import(room.snapshot());
  room.connections.add({
    sendInitialSync: () => undefined,
    sendAwareness: () => undefined,
    sendUpdate: (update) => {
      editor.import(update);
    },
  });

  const queues = agents.map((agent) => ({
    agent,
    ops: stepsOf(scene, agent.id).flatMap((step) => opsOf(step, locale)),
  }));
  // The agents take turns one call at a time, so their writes interleave.
  while (queues.some((queue) => queue.ops.length > 0)) {
    for (const queue of queues) {
      const op = queue.ops.shift();
      if (op) await adapter.apply(op, queue.agent, env);
    }
  }
  adapter.finish(scene.file, env);
  return { room, editor, adapter, env };
}

/** The blocks the model expects, as the texts the document should hold. */
function expectedTexts(scene: LiveScene, locale: LiveLocale): string[] {
  return expectedBlocks(scene, locale).map((block) => block.text);
}

describe('played through the adapter', () => {
  for (const scene of SCENES) {
    for (const locale of LOCALES) {
      it(`${scene.id} (${locale}): every agent's text lands in its place, in the room and in an open editor`, async () => {
        const { room, editor } = await play(scene, locale, scene.agents);
        const expected = expectedTexts(scene, locale);
        // Suggestions are accepted at the end, so no struck text is left.
        expect(blocksOf(room.doc).map(textOfBlock)).toEqual(expected);
        expect(blocksOf(editor).map(textOfBlock)).toEqual(expected);
      }, 400_000);
    }
  }

  it('parallel with two agents leaves the third section empty', async () => {
    const { room } = await play(
      MARKDOWN_PARALLEL,
      'en',
      MARKDOWN_PARALLEL.agents.slice(0, 2)
    );
    const texts = blocksOf(room.doc).map(textOfBlock);
    expect(texts[texts.length - 1]).toBe('Next steps');
    expect(texts).toContain('Risks');
    expect(texts.some((text) => text.includes('Data migration slips'))).toBe(
      true
    );
  }, 400_000);

  it('a second run starts from the seed and does not double the text', async () => {
    const first = await play(MARKDOWN_PARALLEL, 'en', MARKDOWN_PARALLEL.agents);
    const once = blocksOf(first.room.doc).map(textOfBlock);
    const second = await play(
      MARKDOWN_PARALLEL,
      'en',
      MARKDOWN_PARALLEL.agents
    );
    expect(blocksOf(second.room.doc).map(textOfBlock)).toEqual(once);
  }, 600_000);

  it('the checklist of the parallel scene ends with the two ticked items ticked', async () => {
    const { room } = await play(
      MARKDOWN_PARALLEL,
      'en',
      MARKDOWN_PARALLEL.agents
    );
    const list = blocksOf(room.doc).find(
      (block) =>
        block.type === 'task-list' && textOfBlock(block).includes('Invite')
    );
    const checked = (list?.children ?? []).map((item) => item.checked);
    expect(checked).toEqual([true, false, true, false, false]);
  }, 400_000);

  it('the review shows struck text mid-run and none at the end', async () => {
    const env: AdapterEnv = {
      locale: 'en',
      touch: false,
      signal: new AbortController().signal,
      overlay: overlay.overlay,
    };
    const adapter = createMarkdownAdapter();
    await adapter.prepare(MARKDOWN_REVIEW.file, env);
    const room = await openRoom(MARKDOWN_REVIEW.file.id, store);
    const jonas = MARKDOWN_REVIEW.agents[1] as AgentSpec;
    const first = SUGGESTIONS_FIRST;
    await adapter.apply(
      { kind: 'strike', target: 'seed:1', find: first.find },
      jonas,
      env
    );
    await adapter.apply(
      { kind: 'insert', target: 'seed:1', text: first.replacement.en },
      jonas,
      env
    );
    const mid = blocksOf(room.doc)[1] as MdNode;
    const struck = (mid.children ?? []).filter(
      (leaf) => typeof leaf.format === 'number' && (leaf.format & 4) === 4
    );
    expect(struck.map((leaf) => leaf.text)).toEqual([first.find.en]);
    await adapter.apply({ kind: 'accept', target: 'seed:1' }, jonas, env);
    const done = blocksOf(room.doc)[1] as MdNode;
    expect(textOfBlock(done)).toContain(first.replacement.en);
    expect(textOfBlock(done)).not.toContain(first.find.en);
    expect(done.children).toHaveLength(1);
    adapter.finish(MARKDOWN_REVIEW.file, env);
  }, 400_000);
});

const SUGGESTIONS_FIRST = {
  find: { de: 'ganz neues', en: 'completely new' },
  replacement: { de: 'neues', en: 'new' },
};
