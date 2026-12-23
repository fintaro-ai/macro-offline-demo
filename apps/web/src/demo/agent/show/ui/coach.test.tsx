/**
 * The coach's card beside the visitor's own page: what it ticks, and what it
 * says and points at without being asked.
 *
 *   bunx vitest run --project demo src/demo/agent/show/ui/coach.test.tsx
 */
import { cleanup, render, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AgentStep, CallContext } from '../../core/script';
import { byRole } from '../../core/target';
import { PersonaContext } from '../../persona/context';
import { DEFAULT_PERSONA } from '../../persona/persona';
import type { LiveAgent } from '../../runtime/agent';
import { findTarget } from '../../runtime/targets';
import { LiveAgentContext } from '../../ui/context';
import {
  createExplainVoice,
  ExplainVoiceContext,
} from '../../ui/explain-voice';
import {
  closeTurns,
  openTurns,
  type TurnTask,
  type TurnWords,
  yourTurn,
} from '../practice/turn';
import { closeStage, openStage, setYours } from '../state';
import { Coach } from './coach';

const line = (id: string) => ({ id, text: id });
const WORDS: TurnWords = {
  helping: line('helping'),
  offer: line('offer'),
  ring: line('ring'),
  elsewhere: line('elsewhere'),
};
const ITEM = byRole('checkbox', 'The contacts');

let world: Set<string>;

function screen(): CallContext {
  const context: Partial<CallContext> = {
    find: findTarget,
    route: () => '/home',
    animate: () => new Promise((resolve) => setTimeout(resolve, 1)),
    unmark: () => undefined,
  };
  return context as CallContext;
}

function play(step: AgentStep): Promise<unknown> {
  if (step.kind !== 'call') throw new Error('a turn is one call');
  return Promise.resolve(step.run(screen()));
}

const task = (id: string, more: Partial<TurnTask> = {}): TurnTask => ({
  id,
  name: id,
  ask: line(`${id}.ask`),
  hints: [{ where: `${id}.where`, at: ITEM }],
  ends: [{ when: { holds: () => world.has(id) }, say: line(`${id}.end`) }],
  steps: undefined,
  ...more,
});

beforeEach(() => {
  world = new Set();
  document.elementsFromPoint = () => [];
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(100, 10, 200, 20)
  );
  const styleOf = getComputedStyle;
  vi.stubGlobal('getComputedStyle', (element: Element, part?: string) =>
    part === '::before' ? { left: '-21px' } : styleOf(element)
  );
  openStage();
  setYours('right');
  render(() => (
    <LiveAgentContext.Provider
      value={{ state: { run: { status: 'running' } } } as LiveAgent}
    >
      <PersonaContext.Provider value={() => DEFAULT_PERSONA}>
        <ExplainVoiceContext.Provider value={createExplainVoice()}>
          <ul>
            <li role="checkbox" aria-checked="true" tabindex="-1">
              The contacts
            </li>
          </ul>
          <Coach />
        </ExplainVoiceContext.Provider>
      </PersonaContext.Provider>
    </LiveAgentContext.Provider>
  ));
});

afterEach(() => {
  cleanup();
  closeTurns();
  closeStage();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'elementsFromPoint');
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

const coach = () => document.querySelector('.demo-coach')?.textContent ?? '';
const ring = () => document.querySelector<HTMLElement>('.demo-coach-ring');

it('says what does not help, and points at it with its box', async () => {
  const one = task('one', {
    hints: [
      {
        when: { holds: () => world.has('astray') },
        where: 'one.astray',
        at: ITEM,
      },
      { where: 'one.where', at: ITEM },
    ],
  });
  openTurns('case', ['one'], 'show:case');
  const turn = play(yourTurn(one, [], WORDS, () => 'none'));
  await waitFor(() => expect(coach()).toContain('one.ask'));
  expect(coach()).not.toContain('one.where');
  expect(ring()).toBeNull();

  world.add('astray');
  await waitFor(() => expect(coach()).toContain('one.astray'));
  await waitFor(() => expect(ring()?.style.visibility).toBe('visible'));
  expect(ring()?.style.getPropertyValue('--ring-before')).toBe('21px');

  world.delete('astray');
  await waitFor(() => expect(coach()).not.toContain('one.astray'));
  world.add('one');
  await turn;
});

it('does not tick a task that the visitor went around', async () => {
  const two = task('two');
  openTurns('case', ['one', 'two'], 'show:case');
  world.add('two');
  await play(yourTurn(task('one'), [two], WORDS, () => 'none'));
  await play(yourTurn(two, [], WORDS, () => 'none'));

  const states = [...document.querySelectorAll('li.demo-coach-step')].map(
    (step) => step.getAttribute('data-state')
  );
  expect(states[0]).toBe('next');
});
