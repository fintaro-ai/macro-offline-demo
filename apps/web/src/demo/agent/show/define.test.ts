import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgentStep, CallContext, ScriptContext } from '../core/script';
import { byText } from '../core/target';
import { showChapter } from './chapter';
import { buildShow, type Show, type ShowAct } from './define';
import { closeStage, showState } from './state';

vi.mock('./sidebars', () => ({ foldSidebars: () => () => undefined }));

const act = (id: string): ShowAct => ({
  id,
  title: { de: `Akt ${id}`, en: `Act ${id}` },
  enter: 'fly',
  opening: [{ de: 'Karte', en: 'Card' }],
  prepare: () => [],
  play: ({ say, closer }) => [
    say({ de: 'Eins', en: 'One' }, 'point'),
    closer(byText('x')),
    say({ de: 'Zwei', en: 'Two' }),
  ],
});

const SHOW: Show = {
  id: 'probe',
  acts: [act('a'), act('b')],
  goodbye: {
    id: 'ende',
    title: { de: 'Ende', en: 'End' },
    enter: 'iris',
    opening: [
      { de: 'Danke', en: 'Thanks' },
      { de: 'Servus', en: 'Bye', gesture: 'wave' },
    ],
  },
};

const context = (language: string) =>
  ({ language, locale: 'de' }) as unknown as ScriptContext;

describe('buildShow', () => {
  const { scenes, lines } = buildShow(context('de'), SHOW);

  it('gives every card a scene of its own', () => {
    expect(scenes.map(({ id }) => id)).toEqual(['a', 'b', 'ende']);
    expect(scenes.map(({ title }) => title)).toContain('Akt b');
  });

  it('lists what is said, in order and each line under its own id', () => {
    expect(lines.map(({ id }) => id)).toEqual([
      ...['a', 'b'].flatMap((id) => [`${id}.1`, `${id}.2`, `${id}.3`]),
      'ende.1',
      'ende.2',
    ]);
    expect(lines.slice(-2).map(({ text }) => text)).toEqual([
      'Danke',
      'Servus',
    ]);
  });

  it('speaks English where the figure has no words of its own', () => {
    const [first] = buildShow(context('fr'), SHOW).lines;
    expect(first?.text).toBe('Card');
  });

  it('ends the show once, in the last scene', () => {
    const ends = scenes.map(({ steps }) =>
      steps.filter(({ label }) => label === 'end the show')
    );
    expect(ends.map(({ length }) => length)).toEqual([0, 0, 1]);
  });
});

describe('the goals of a show', () => {
  const working = (id: string, goal: string): ShowAct => ({
    ...act(id),
    goals: true,
    play: ({ tick }) => [tick(goal)],
  });
  const { scenes } = buildShow(context('de'), {
    id: 'goals',
    goals: ['first', 'second'].map((id) => ({
      id,
      label: { de: id, en: id },
    })),
    acts: [working('a', 'first'), working('b', 'second')],
  });

  const play = async (steps: readonly AgentStep[]) => {
    const screen = {
      animate: async (_: number, frame?: (p: number) => void) => frame?.(1),
      unmark: () => undefined,
    } as unknown as CallContext;
    for (const step of steps) {
      if (step.kind === 'call') await step.run(screen);
    }
  };
  const done = () =>
    showState.goals.filter((goal) => goal.done).map(({ id }) => id);

  afterEach(() => {
    closeStage();
    vi.unstubAllGlobals();
  });

  it('are as far as the acts before them, however often an act is shown', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const [first = [], second = []] = scenes.map(({ steps }) => steps);

    await play(first);
    expect(done()).toEqual(['first']);
    await play(second);
    expect(done()).toEqual(['first', 'second']);

    // Again: only its card, before it has done anything.
    await play(second.slice(0, 1));
    expect(done()).toEqual(['first']);
    await play(first.slice(0, 1));
    expect(done()).toEqual([]);
  });
});

describe('showChapter', () => {
  it('stays out of the tour and brings its own cards', () => {
    const chapter = showChapter(SHOW, {
      titleKey: 'demo.agentShowDayTitle',
      summaryKey: 'demo.agentShowDaySummary',
    });
    expect(chapter).toMatchObject({
      id: 'probe',
      inTour: false,
      touch: false,
      ownCards: true,
    });
  });
});
