import { beforeEach, describe, expect, it } from 'vitest';
import {
  type AgentScene,
  type CallContext,
  click,
  pause,
  say,
  scene,
  type,
} from '../core/script';
import { byRole } from '../core/target';
import { fxCues, resetCues } from './cues';
import { expectedTypingMs } from './human';
import { cardBullets, recap, scenesMs, withChapterCards } from './steps';

type Step = AgentScene['steps'][number];

/**
 * What a `call` step gets, as far as the steps under test read it: `find`
 * and `perform`. `onPerform` sees each step they perform.
 */
function screen(onPerform: (step: Step) => void): CallContext {
  const reads = {
    find: () => undefined,
    perform: (step: Step) => {
      onPerform(step);
      return Promise.resolve();
    },
  };
  return reads as unknown as CallContext;
}

async function run(step: Step | undefined, onPerform: (step: Step) => void) {
  if (step?.kind !== 'call') throw new Error('expected a call step');
  await step.run(screen(onPerform));
}

describe('cardBullets', () => {
  it('lists every scene of a short chapter', () => {
    expect(cardBullets(['Open', 'Switch', 'Restore'])).toEqual([
      'Open',
      'Switch',
      'Restore',
    ]);
  });

  it('leaves out the first scene of a longer chapter and keeps the last', () => {
    expect(
      cardBullets(['Home', 'Open Tasks', 'Create', 'In the list'])
    ).toEqual(['Open Tasks', 'Create', 'In the list']);
    expect(cardBullets(['a', 'b', 'c', 'd', 'e', 'f'])).toEqual([
      'b',
      'd',
      'f',
    ]);
  });
});

describe('scenesMs', () => {
  it('adds up what the steps take at speed 1', () => {
    const scenes = [
      scene('one', 'One', [
        say('four words to read'),
        click(byRole('button', 'New')),
        type('0123456789'),
        pause(500),
      ]),
    ];

    // say 1200 + 4 * 240, click 1300, type 900 + 10 keys of 30 ms at the
    // usual pace (* 1.45), pause 500.
    expect(scenesMs(scenes)).toBe(2160 + 1300 + 900 + 435 + 500);
  });

  it('counts a type step at the pace it plays', () => {
    const usual = scenesMs([scene('one', 'One', [type('0123456789')])]);
    const calm = scenesMs([
      scene('one', 'One', [type('0123456789', { pace: 'calm' })]),
    ]);

    expect(usual).toBe(900 + Math.round(expectedTypingMs('0123456789')));
    // type 900 + 10 keys of 30 ms * 2.25.
    expect(calm).toBe(900 + 675);
  });
});

describe('withChapterCards', () => {
  const scenes = [
    scene('open', 'Open', [say('one')]),
    scene('result', 'Result', [say('two')]),
  ];
  const chapter = { title: 'Branding', summary: 'Another brand.' };

  beforeEach(() => {
    resetCues();
  });

  it('opens the first scene with a card that leaves when its hold is over', async () => {
    const [first, last] = withChapterCards(scenes, chapter, {
      index: 2,
      count: 3,
    });
    const performed: string[] = [];

    await run(first?.steps[0], (step) =>
      performed.push(`${step.kind}:${fxCues.card?.kind ?? 'no card'}`)
    );

    expect(first?.steps).toHaveLength(2);
    expect(last?.steps).toHaveLength(1);
    expect(performed).toEqual(['pause:intro']);
    expect(fxCues.card).toBeUndefined();
  });

  it('shows the intro once: a scene played again goes straight on', async () => {
    const [first] = withChapterCards(scenes, chapter, { index: 1, count: 1 });
    const performed: string[] = [];

    await run(first?.steps[0], (step) => performed.push(step.kind));
    await run(first?.steps[0], (step) => performed.push(step.kind));

    expect(performed).toEqual(['pause']);
  });

  it('closes the chapter with what it did when another follows', async () => {
    const [first, last] = withChapterCards(scenes, chapter, {
      index: 1,
      count: 2,
      next: 'Tasks',
    });
    let shown: unknown;

    await run(first?.steps[0], () => undefined);
    await run(recap('Brand switched'), () => undefined);
    await run(last?.steps[last.steps.length - 1], () => {
      shown = fxCues.card;
    });

    expect(shown).toMatchObject({
      kind: 'outro',
      title: 'Branding',
      recaps: ['Brand switched'],
      next: 'Tasks',
    });
    expect(fxCues.card).toBeUndefined();
  });

  it('falls back to the scene titles when the chapter recapped nothing', async () => {
    const [, last] = withChapterCards(scenes, chapter, {
      index: 1,
      count: 2,
      next: 'Tasks',
    });
    let recaps: unknown;

    await run(last?.steps[last.steps.length - 1], () => {
      recaps = fxCues.card?.kind === 'outro' ? fxCues.card.recaps : undefined;
    });

    expect(recaps).toEqual(['Open', 'Result']);
  });

  it('leaves a chapter without scenes as it is', () => {
    expect(withChapterCards([], chapter, { index: 1, count: 1 })).toEqual([]);
  });
});
