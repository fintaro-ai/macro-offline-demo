/**
 * The overview of a tutorial in a film, where nobody chooses.
 *
 *   bunx vitest run --project demo src/demo/agent/show/practice/overview.test.ts
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CallContext } from '../../core/script';
import {
  type ActInfo,
  closeStage,
  isSpeaking,
  showMoments,
  showState,
} from '../state';
import {
  boardState,
  caseBrokeOff,
  type Overview,
  openOverview,
} from './overview';
import { goOn, turnState } from './turn';

vi.mock('../sidebars', () => ({ foldSidebars: () => () => undefined }));

/** As long as it takes to read what stands on the tiles. */
const READ_MS = 5000;

const info = (id: string): ActInfo => ({
  id,
  index: 1,
  count: 2,
  title: id,
  cardTitle: id,
  benefit: undefined,
  clock: undefined,
  status: undefined,
});

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => {
  closeStage();
  vi.unstubAllGlobals();
});

const probe = (): Overview => ({
  showId: 'probe',
  act: info('ueberblick'),
  hello: [{ id: 'hello', text: 'Servus!' }],
  cases: ['eins', 'zwei'].map((id) => ({
    info: info(id),
    can: { id: `can.${id}`, text: `Mach ${id}.` },
    sceneId: `probe:${id}`,
    practice: true,
    suggested: false,
  })),
  choose: { id: 'choose', text: 'Such dir eines aus.' },
  brokeOff: 'Das hat nicht geklappt.',
  voice: '',
});

it('leaves the board in view after the last line, then ends', async () => {
  let boardMs = 0;
  const hasEnded = () => showMoments().some(({ kind }) => kind === 'end');
  const screen = {
    animate: async (ms: number, frame?: (p: number) => void) => {
      if (boardState.cases.length > 0) {
        expect(hasEnded()).toBe(false);
        boardMs += ms;
      }
      frame?.(1);
    },
    unmark: () => undefined,
  } as unknown as CallContext;
  const step = openOverview(probe(), 'filmed');
  if (step.kind !== 'call') throw new Error('the overview is one call');
  await step.run(screen);

  expect(boardMs).toBeGreaterThanOrEqual(READ_MS);
  expect(hasEnded()).toBe(true);
  expect(boardState.cases).toEqual([]);
});

it('says in writing that a case broke off, and only the next time', async () => {
  const screen = {
    animate: async (_: number, frame?: (p: number) => void) => frame?.(1),
    unmark: () => undefined,
  } as unknown as CallContext;
  const headline = async () => {
    const step = openOverview(probe(), 'quick');
    if (step.kind !== 'call') throw new Error('the overview is one call');
    const chosen = step.run(screen);
    await vi.waitFor(() => expect(turnState.phase).toBe('choosing'));
    const { line } = showState;
    const shown = [line?.text, isSpeaking()];
    goOn();
    await chosen;
    return shown;
  };

  caseBrokeOff();
  expect(await headline()).toEqual(['Das hat nicht geklappt.', false]);
  expect(await headline()).toEqual(['Such dir eines aus.', true]);
});
