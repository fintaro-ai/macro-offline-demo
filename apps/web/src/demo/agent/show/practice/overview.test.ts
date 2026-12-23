/**
 * The overview of a tutorial in a film, where nobody chooses.
 *
 *   bunx vitest run --project demo src/demo/agent/show/practice/overview.test.ts
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CallContext } from '../../core/script';
import { type ActInfo, closeStage, showMoments } from '../state';
import { boardState, openOverview } from './overview';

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
  const step = openOverview(
    {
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
      voice: '',
    },
    'filmed'
  );
  if (step.kind !== 'call') throw new Error('the overview is one call');
  await step.run(screen);

  expect(boardMs).toBeGreaterThanOrEqual(READ_MS);
  expect(hasEnded()).toBe(true);
  expect(boardState.cases).toEqual([]);
});
