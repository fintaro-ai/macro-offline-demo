/**
 * What the figure says and what stands on the card as a tutorial opens an act.
 *
 *   bunx vitest run --project demo src/demo/agent/show/practice/lesson.test.ts
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentStep, CallContext, ScriptContext } from '../../core/script';
import type { Show, ShowAct } from '../define';
import { closeStage, showMoments, showState } from '../state';
import { buildLesson } from './lesson';
import { lessonProgress, rememberCase, seenActs } from './progress';

vi.mock('./example', () => ({
  createExample: () => ({
    begin: async () => undefined,
    leave: async () => undefined,
  }),
}));
vi.mock('../sidebars', () => ({ foldSidebars: () => () => undefined }));

const CONTEXT = { language: 'de', locale: 'de' } as unknown as ScriptContext;

type LessonOf = NonNullable<ShowAct['lesson']>;

const act = (id: string, more: Partial<LessonOf> = {}): ShowAct => ({
  id,
  title: { de: `Akt ${id}`, en: `Act ${id}` },
  enter: 'fly',
  opening: [{ de: 'So geht es los.', en: 'This is how it starts.' }],
  lesson: {
    can: { de: `Mach ${id}.`, en: `Do ${id}.` },
    given: () => undefined,
    ...more,
  },
  prepare: () => [],
  play: () => [],
});

const showOf = (...acts: ShowAct[]): Show => ({
  id: 'probe',
  acts,
  lesson: {
    heading: { de: 'Beispiele', en: 'Examples' },
    hello: [],
    choose: { de: 'Such dir eines aus.', en: 'Choose one.' },
    chooseAgain: { de: 'Noch eines?', en: 'Another one?' },
    home: '/home',
  },
});

/** Plays the scene of an act; what stood on its card, and what was said. */
async function opened(show: Show, id: string) {
  const titles = new Set<string>();
  const screen = {
    ...CONTEXT,
    animate: async (_: number, frame?: (p: number) => void) => {
      frame?.(1);
      if (showState.card) titles.add(showState.card.cardTitle);
    },
    perform: async (step: AgentStep) => {
      if (step.kind !== 'call') throw new Error(`no ${step.kind} expected`);
      await step.run(screen);
    },
    unmark: () => undefined,
  } as unknown as CallContext;
  const lesson = buildLesson(CONTEXT, show, false);
  const scene = lesson?.scenes.find((entry) => entry.id === id);
  for (const step of scene?.steps ?? []) {
    if (step.kind !== 'call' || (step.when && !step.when(screen))) continue;
    await step.run(screen);
  }
  const said = showMoments().flatMap((moment) =>
    moment.kind === 'line' ? [moment.id] : []
  );
  const { lines = [], after } = lesson ?? {};
  return { titles: [...titles], said, lines, after };
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => {
  closeStage();
  vi.unstubAllGlobals();
});

describe('an act that opens in a tutorial', () => {
  it('says first who it is about, where the act has such a line', async () => {
    const context = { de: 'Eine Rösterei fragt.', en: 'A roastery asks.' };
    const { said } = await opened(showOf(act('eins', { context })), 'eins');
    expect(said).toEqual(['eins~kontext', 'eins.1']);
  });

  it('begins with its own words where it has none', async () => {
    const { said, lines } = await opened(showOf(act('eins')), 'eins');
    expect(said).toEqual(['eins.1']);
    expect(lines.map(({ id }) => id)).not.toContain('eins~kontext');
  });

  it('stands under its own title, not under the name of the show', async () => {
    const first: ShowAct = {
      ...act('eins'),
      cardTitle: { de: 'Ein Tag mit Kira', en: 'A day with Kira' },
    };
    const { titles } = await opened(showOf(first), 'eins');
    expect(titles).toEqual(['Akt eins']);
  });
});

describe('what a tutorial ticks', () => {
  const show = showOf(act('eins'), act('zwei'), act('drei'));

  it('is what was watched, whichever act came first', async () => {
    await opened(show, 'drei');
    expect(seenActs()).toEqual([]);

    const { after } = await opened(show, 'zwei');
    expect(seenActs()).toEqual([3]);

    await after?.();
    expect(seenActs()).toBeUndefined();
  });

  it('is no act done that was only watched', async () => {
    await opened(show, 'eins');
    expect(lessonProgress('probe')).toEqual({ done: {}, seen: ['eins'] });

    rememberCase('probe', 'eins', 'ring');
    expect(lessonProgress('probe').done).toEqual({ eins: 'ring' });
  });

  it('is kept from before there was anything to watch for', () => {
    localStorage.setItem(
      'macro-demo:lesson:probe',
      JSON.stringify({ done: { eins: 'none' } })
    );
    expect(lessonProgress('probe')).toEqual({
      done: { eins: 'none' },
      seen: [],
    });
  });
});
