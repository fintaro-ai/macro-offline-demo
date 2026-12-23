/**
 * The example a tutorial works on: each case begins where its act begins,
 * however often it is seen, and at the end the demo holds again what the
 * visitor had before. Nothing of it is saved meanwhile.
 */
import { dropDemoEvents } from '../../../runtime/timing';
import type { DemoStore } from '../../../store/store';
import type { DemoRows } from '../../../store/types';
import { releaseAgents } from '../../../synclogin/emergency';
import { markWorld, restoreWorld, type WorldMark } from './rewind';

export type Example = {
  /** The case begins; `given` brings the example there. */
  begin: (given: () => void | Promise<void>) => Promise<void>;
  /** The visitor's own data is back. */
  leave: () => Promise<void>;
};

/** The visitor's rows with those the story needs as its seeds write them. */
export type FreshRows = (
  store: DemoStore,
  tables: DemoRows
) => Promise<DemoRows>;

export function createExample(store: DemoStore, fresh?: FreshRows): Example {
  let own: WorldMark | undefined;
  /** Where every case begins: the visitor's data with the story's rows. */
  let start: WorldMark | undefined;
  let save: (() => void) | undefined;
  /** How many cases began or were left, and the last of them under way. */
  let turns = 0;
  let latest: Promise<void> = Promise.resolve();

  const endCase = () => {
    // An answer still on its way belongs to the case that is over.
    dropDemoEvents();
    releaseAgents();
  };

  const setUp = async (): Promise<WorldMark> => {
    own = await markWorld(store);
    save = store.holdSaves();
    return fresh ? { ...own, tables: await fresh(store, own.tables) } : own;
  };

  /**
   * Each of them changes all of the data, so the next one waits for the one
   * under way: a visitor stops, or chooses another case, at any moment.
   */
  const inTurn = (work: (isLatest: () => boolean) => Promise<void>) => {
    const before = latest;
    turns += 1;
    const mine = turns;
    const run = async () => {
      // Whoever asked for the one before is told how it went.
      await Promise.allSettled([before]);
      await work(() => mine === turns);
    };
    latest = run();
    return latest;
  };

  return {
    begin: (given) =>
      inTurn(async (isLatest) => {
        if (start) endCase();
        start ??= await setUp();
        await restoreWorld(store, start, async () => {
          if (isLatest()) await given();
        });
      }),
    leave: () =>
      inTurn(async () => {
        // Should this fail, nothing is saved: a reload then opens the
        // visitor's own data, not what is left of the example.
        if (own) {
          endCase();
          await restoreWorld(store, own);
        }
        save?.();
        own = undefined;
        start = undefined;
        save = undefined;
      }),
  };
}
