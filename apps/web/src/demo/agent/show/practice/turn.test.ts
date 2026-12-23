/**
 * The visitor's own turn: the result counts, help is a ladder, and a task
 * done on another way than planned is done.
 *
 *   bunx vitest run --project demo src/demo/agent/show/practice/turn.test.ts
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type AgentStep, type CallContext, call } from '../../core/script';
import { byData } from '../../core/target';
import {
  askFor,
  closeTurns,
  firstHelp,
  goOn,
  isPractising,
  openTurns,
  type TurnTask,
  type TurnWords,
  turnState,
  yourResult,
  yourTurn,
} from './turn';

const line = (id: string) => ({ id, text: id });
const WORDS: TurnWords = {
  helping: line('helping'),
  offer: line('offer'),
  ring: line('ring'),
  elsewhere: line('elsewhere'),
};
const NEVER = byData('never', 'there');

/** What the app holds; the tasks look at it, never at a press. */
let world: Set<string>;
let route: string;
/** What the figure did itself. */
let performed: AgentStep[];

function screen(): CallContext {
  const context: Partial<CallContext> = {
    find: () => undefined,
    route: () => route,
    animate: () => new Promise((resolve) => setTimeout(resolve, 1)),
    unmark: () => undefined,
    perform: async (step: AgentStep) => {
      performed.push(step);
      if (step.kind === 'navigate') route = step.route;
      if (step.kind === 'call') await step.run(context as CallContext);
    },
  };
  return context as CallContext;
}

function task(id: string, more: Partial<TurnTask> = {}): TurnTask {
  return {
    id,
    name: id,
    ask: line(`${id}.ask`),
    hints: [{ where: `${id}.where`, at: NEVER }],
    steps: [
      call(() => {
        world.add(id);
      }),
    ],
    ends: [{ when: { holds: () => world.has(id) }, say: line(`${id}.end`) }],
    ...more,
  };
}

function run(step: AgentStep): Promise<unknown> {
  if (step.kind !== 'call') throw new Error('a turn is one call');
  return Promise.resolve(step.run(screen()));
}

function begin(...tasks: TurnTask[]): void {
  world = new Set();
  route = '/home';
  performed = [];
  openTurns(
    'case',
    tasks.map(({ name }) => name),
    'show:case'
  );
}

afterEach(() => closeTurns());

describe('a turn', () => {
  it('ends by the result, not by a press', async () => {
    const one = task('one');
    begin(one);
    const turn = run(yourTurn(one, [], WORDS, () => 'none'));
    await vi.waitFor(() => expect(turnState.phase).toBe('doing'));
    expect(turnState.words).toBe(false);

    world.add('one');
    await turn;
    expect(turnState.ask?.id).toBe('one.end');
    expect(turnState.help).toBe('none');
  });

  it('is over as well when a later task is done already', async () => {
    const one = task('one');
    const two = task('two');
    begin(one, two);
    world.add('two');
    await run(yourTurn(one, [two], WORDS, () => 'none'));
    expect(turnState.ask?.id).toBe('two.end');
  });

  it('says what the way taken means, when there is more than one', async () => {
    const decide = task('decide', {
      steps: undefined,
      ends: [
        { when: { holds: () => world.has('yes') }, say: line('yes') },
        { when: { holds: () => world.has('no') }, say: line('no') },
      ],
    });
    begin(decide);
    const turn = run(yourTurn(decide, [], WORDS, () => 'none'));
    await vi.waitFor(() => expect(turnState.phase).toBe('doing'));
    expect(turnState.canHelp).toBe(false);
    expect(turnState.open).toBe(true);

    world.add('no');
    await turn;
    expect(turnState.ask?.id).toBe('no');
  });

  it('helps one step at a time, and does it when asked to', async () => {
    const one = task('one');
    begin(one);
    const turn = run(yourTurn(one, [], WORDS, () => 'none'));
    await vi.waitFor(() => expect(turnState.phase).toBe('doing'));

    askFor('hint');
    await vi.waitFor(() => expect(turnState.words).toBe(true));
    expect(turnState.ring).toBe(false);
    askFor('hint');
    await vi.waitFor(() => expect(turnState.ring).toBe(true));
    expect(turnState.help).toBe('ring');
    askFor('help');
    await turn;
    expect(turnState.help).toBe('shown');
    expect(turnState.ask?.id).toBe('one.end');
  });

  it('shows where it is when the figure cannot do it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const one = task('one', {
      steps: [
        call(() => {
          throw new Error('not found');
        }),
      ],
    });
    begin(one);
    const turn = run(yourTurn(one, [], WORDS, () => 'none'));
    await vi.waitFor(() => expect(turnState.phase).toBe('doing'));
    askFor('help');
    await vi.waitFor(() => expect(turnState.ring).toBe(true));
    expect(turnState.phase).toBe('doing');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();

    world.add('one');
    await turn;
  });

  it('gives each of its steps a limit, as a scene would', async () => {
    const one = task('one');
    begin(one);
    const turn = run(yourTurn(one, [], WORDS, () => 'none'));
    askFor('help');
    await turn;

    expect(performed).toHaveLength(1);
    expect(performed[0]?.timeoutMs).toBeGreaterThan(0);
  });

  it('leaves out what is left to do once the result is there', async () => {
    const tooMuch = vi.fn();
    const one = task('one', {
      steps: [
        call(() => {
          world.add('one');
        }),
        call(tooMuch),
      ],
    });
    begin(one);
    const turn = run(yourTurn(one, [], WORDS, () => 'none'));
    askFor('help');
    await turn;

    expect(tooMuch).not.toHaveBeenCalled();
  });

  it('goes back to the example first when the visitor is elsewhere', async () => {
    const one = task('one', {
      steps: [
        call(() => {
          world.add(`one on ${route}`);
        }),
      ],
      ends: [
        { when: { holds: () => world.has('one on /home') }, say: line('end') },
      ],
    });
    begin(one);
    const turn = run(yourTurn(one, [], WORDS, () => 'none'));
    route = '/settings?tab=2';
    askFor('help');
    await turn;

    expect(turnState.ask?.id).toBe('end');
  });

  it('waits with its result until the visitor goes on', async () => {
    const finished = vi.fn();
    begin(task('one'));
    const result = run(yourResult(finished));
    await vi.waitFor(() => expect(turnState.phase).toBe('done'));
    expect(finished).toHaveBeenCalledOnce();
    expect(goOn()).toBe(true);
    await result;
    expect(turnState.phase).toBeUndefined();
    expect(isPractising()).toBe(true);
  });
});

describe('firstHelp', () => {
  it('fades from task to task and from case to case', () => {
    expect(firstHelp(0, 0)).toBe('ring');
    expect(firstHelp(0, 1)).toBe('words');
    expect(firstHelp(1, 0)).toBe('none');
  });
});
