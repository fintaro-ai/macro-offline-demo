/** What a film's page plays (`recording.ts`): the show, or its clips. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AgentScene,
  AgentStep,
  CallContext,
  ScriptContext,
} from '../core/script';
import { buildShow, type Show, type ShowAct } from './define';
import { buildLesson } from './practice/lesson';
import { boardState } from './practice/overview';
import { closeStage, passLine, showMoments, showState } from './state';

vi.mock('./recording', () => ({
  RECORDING: true,
  passTime: () => undefined,
}));
// Neither the example's data nor the page around it is what a clip is about.
vi.mock('./practice/example', () => ({
  createExample: () => ({
    begin: (given: () => void) => given(),
    leave: () => undefined,
  }),
}));
vi.mock('./sidebars', () => ({ foldSidebars: () => () => undefined }));

const FRAME_MS = 20;
const LONGEST_FRAMES = 6000;

const act = (id: string): ShowAct => ({
  id,
  title: { de: `Akt ${id}`, en: `Act ${id}` },
  enter: 'fly',
  opening: [{ de: 'So geht es los.', en: 'This is how it starts.' }],
  lesson: {
    can: { de: `Mach ${id}.`, en: `Do ${id}.` },
    context: { de: 'Darum geht es.', en: 'This is what it is about.' },
    given: () => undefined,
    practice: {
      handOver: { de: 'Jetzt du.', en: 'Your turn.' },
      prepare: () => [],
      tasks: () => [],
    },
  },
  prepare: () => [],
  play: ({ say }) => [say({ de: 'Das ist es.', en: 'This is it.' })],
});

const SHOW: Show = {
  id: 'probe',
  acts: [act('eins'), act('zwei')],
  lesson: {
    heading: { de: 'Zwei Dinge', en: 'Two things' },
    hello: [{ de: 'Servus!', en: 'Hi!' }],
    choose: { de: 'Such dir eines aus.', en: 'Choose one.' },
    chooseAgain: { de: 'Noch eines?', en: 'Another one?' },
    home: '/home',
  },
};

const CONTEXT = { language: 'de', locale: 'de' } as unknown as ScriptContext;

/** What a frame of the film shows. */
type Frame = {
  clip: string | undefined;
  /** The film's last picture has been shown. */
  closed: boolean;
  /** Of a card that stands, not of one that comes or goes. */
  card: string | undefined;
  /** How many tiles are on the board. */
  board: number;
  line: string | undefined;
};

function frameNow(): Frame {
  const { card, cardP, line } = showState;
  const edge = showMoments().findLast(
    ({ kind }) => kind === 'begin' || kind === 'end'
  );
  return {
    clip: edge?.kind === 'begin' ? edge.id : undefined,
    closed: edge?.kind === 'end',
    card: card?.stage === 'in' && cardP === 1 ? card.id : undefined,
    board: boardState.cases.length,
    line: line?.id,
  };
}

/** Plays scenes frame by frame, as the recorder does. */
async function filmed(scenes: readonly AgentScene[]): Promise<Frame[]> {
  const animate: CallContext['animate'] = async (ms, frame) => {
    const since = performance.now();
    let p = 0;
    while (p < 1) {
      await new Promise((resolve) => setTimeout(resolve, FRAME_MS));
      p = Math.min((performance.now() - since) / ms, 1);
      frame?.(p);
    }
  };
  const perform = async (step: AgentStep) => {
    if (step.when && !step.when(screen)) return;
    if (step.kind === 'call') await step.run(screen);
    if (step.kind === 'pause') await animate(step.ms);
  };
  const unmark = () => undefined;
  const screen = {
    ...CONTEXT,
    animate,
    perform,
    unmark,
  } as unknown as CallContext;

  let over = false;
  const play = async () => {
    for (const { steps } of scenes) {
      for (const step of steps) await perform(step);
    }
    over = true;
  };
  const playing = play();
  const frames: Frame[] = [];
  while (!over && frames.length < LONGEST_FRAMES) {
    await vi.advanceTimersByTimeAsync(FRAME_MS);
    passLine(FRAME_MS);
    frames.push(frameNow());
  }
  await playing;
  return frames;
}

async function filmedClips(): Promise<Map<string, Frame[]>> {
  const frames = await filmed(buildLesson(CONTEXT, SHOW)?.scenes ?? []);
  const clips = new Map<string, Frame[]>();
  for (const frame of frames) {
    if (!frame.clip) continue;
    clips.set(frame.clip, [...(clips.get(frame.clip) ?? []), frame]);
  }
  return clips;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => {
  closeStage();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a film of the tutorial', () => {
  it('has clips only: nobody is there to choose or to try', () => {
    const scenesOf = (film?: boolean) =>
      buildLesson(CONTEXT, SHOW, film)?.scenes.map(({ id }) => id);

    expect(scenesOf()).toEqual(['ueberblick', 'eins', 'zwei']);
    expect(scenesOf(false)).toEqual([
      ...['ueberblick', 'eins', 'eins~du', 'zwei', 'zwei~du', 'auswahl'],
    ]);
  });

  it('begins every clip on its whole card, before the first word', async () => {
    const clips = await filmedClips();
    const firsts = [...clips.values()].map(([first]) => first);

    expect(firsts).toEqual(
      ['ueberblick', 'eins', 'zwei'].map((id) => ({
        clip: id,
        closed: false,
        card: id,
        board: 0,
        line: undefined,
      }))
    );
  });

  it('says in every clip what it is about', async () => {
    const clips = await filmedClips();
    const said = [...clips].map(([id, frames]) => [
      id,
      ...new Set(frames.flatMap(({ line }) => line ?? [])),
    ]);

    expect(said).toEqual([
      ['ueberblick', 'ueberblick.gruss1', 'ueberblick.eins', 'ueberblick.zwei'],
      ['eins', 'eins~kontext', 'eins.1', 'eins.2'],
      ['zwei', 'zwei~kontext', 'zwei.1', 'zwei.2'],
    ]);
  });

  it('ends the overview on the board, held for two seconds and more', async () => {
    const overview = (await filmedClips()).get('ueberblick') ?? [];
    const board = overview.filter((frame) => frame.board === 2);

    expect(overview.at(-1)?.board).toBe(2);
    expect(board.length * FRAME_MS).toBeGreaterThan(2000);
  });

  it('ends an act on its result, without a card of the next one', async () => {
    const last = (await filmedClips()).get('eins')?.at(-1);

    expect(last).toMatchObject({ card: undefined, line: 'eins.2' });
  });
});

describe('a film of the show', () => {
  it('stands on its first card from the first frame on', async () => {
    const [first] = await filmed(buildShow(CONTEXT, SHOW).scenes);

    expect(first?.card).toBe('eins');
  });

  it('ends on the last card, with time to read it', async () => {
    const goodbye = {
      id: 'schluss',
      title: { de: 'Das war es', en: 'That was it' },
      enter: 'fly',
      opening: [{ de: 'Bis bald!', en: 'See you!' }],
    } as const;
    const frames = await filmed(
      buildShow(CONTEXT, { ...SHOW, goodbye }).scenes
    );
    const shown = frames.slice(
      0,
      frames.findIndex(({ closed }) => closed)
    );
    const card = shown.filter((frame) => frame.card === 'schluss');

    expect(shown.at(-1)?.card).toBe('schluss');
    expect(card.length * FRAME_MS).toBeGreaterThan(2000);
  });
});
