// Beside the visitor's own work (`../practice/turn.ts`): what there is to do,
// where it is once they ask, and where to go when it is done. One card at the
// window's edge, with at most two buttons at a time; the page stays free.
import { t } from '@app/lib/i18n';
import CheckIcon from '@icon/system/regular/check.svg';
import XIcon from '@icon/system/regular/x.svg';
import { Button } from '@ui';
import {
  createEffect,
  For,
  Match,
  on,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';
import { detach } from '../../../runtime/timing';
import { usePersona } from '../../persona/context';
import { prefersReducedMotion } from '../../runtime/stage';
import { findTarget, resolveLazy } from '../../runtime/targets';
import { useLiveAgent } from '../../ui/context';
import { plainLine } from '../core/speech';
import { easeTheirPage } from '../practice/their-page';
import { askFor, turnState } from '../practice/turn';
import { showState } from '../state';
import { MarkedWords } from './marked-words';
import { SoundButton } from './sound-button';

/** The ring stands this far off what it goes around. */
const RING_GAP_PX = 7;

/** A list item's box to tick is drawn before the item: this far. */
function boxBefore(element: Element): number {
  if (!element.matches('li[role="checkbox"]')) return 0;
  const left = Number.parseFloat(getComputedStyle(element, '::before').left);
  return Math.max(0, -left || 0);
}

/** Goes around the place the hint means, wherever the page moves it. */
function HintRing() {
  let ring!: HTMLSpanElement;
  const place = () => {
    const at = turnState.hint?.at;
    return at && findTarget(resolveLazy(at));
  };

  const follow = () => {
    const element = place();
    ring.style.visibility = element ? 'visible' : 'hidden';
    if (!element) return;
    const { left, top, width, height } = element.getBoundingClientRect();
    ring.style.transform = `translate(${left - RING_GAP_PX}px, ${top - RING_GAP_PX}px)`;
    ring.style.width = `${width + 2 * RING_GAP_PX}px`;
    ring.style.height = `${height + 2 * RING_GAP_PX}px`;
    ring.style.setProperty('--ring-before', `${boxBefore(element)}px`);
  };

  onMount(() => {
    let frame = requestAnimationFrame(function step() {
      follow();
      frame = requestAnimationFrame(step);
    });
    onCleanup(() => cancelAnimationFrame(frame));
  });

  // Each time it is asked for, the page shows the place, too.
  createEffect(
    on([() => turnState.ringId, () => turnState.hint], () => {
      place()?.scrollIntoView({
        block: 'nearest',
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    })
  );

  return (
    <span ref={ring} class="demo-coach-ring" aria-hidden="true">
      <For each={[turnState.ringId]}>
        {() => <span class="demo-coach-ring-line" />}
      </For>
    </span>
  );
}

/** The case's steps by name, ticked as far as the visitor has done them. */
function Steps() {
  const stateOf = (at: number) => {
    if (at === turnState.at) return 'now';
    const done = at < turnState.at && !turnState.leftOut.includes(at);
    return done ? 'done' : 'next';
  };
  return (
    <ol class="demo-coach-steps">
      <For each={turnState.names}>
        {(name, at) => (
          <li
            class="demo-coach-step"
            data-state={stateOf(at())}
            aria-current={stateOf(at()) === 'now' ? 'step' : undefined}
          >
            <span class="demo-show-step" data-state={stateOf(at())}>
              <Show when={stateOf(at()) === 'done'} fallback={at() + 1}>
                <CheckIcon class="size-[0.8em] shrink-0" />
              </Show>
            </span>
            {name}
          </li>
        )}
      </For>
    </ol>
  );
}

function Doing() {
  const persona = usePersona();
  return (
    <>
      <Show
        when={turnState.away}
        fallback={
          <Button variant="secondary" onClick={() => askFor('hint')}>
            {t('demo.learnHint')}
          </Button>
        }
      >
        <Button variant="accent" onClick={() => askFor('back')}>
          {t('demo.learnBack')}
        </Button>
      </Show>
      <Show
        when={turnState.canHelp}
        fallback={
          <span class="demo-coach-note">
            {t(turnState.open ? 'demo.learnBothRight' : 'demo.learnOnlyYou')}
          </span>
        }
      >
        <Button variant="ghost" onClick={() => askFor('help')}>
          {t('demo.learnDoIt', { name: persona().name })}
        </Button>
      </Show>
    </>
  );
}

function Finished() {
  const agent = useLiveAgent();
  return (
    <>
      <Button variant="accent" onClick={agent.next}>
        {t('demo.learnNext')}
      </Button>
      <Show when={turnState.again}>
        {(again) => (
          <Button variant="ghost" onClick={() => agent.goToScene(again())}>
            {t('demo.learnAgain')}
          </Button>
        )}
      </Show>
    </>
  );
}

function Actions() {
  const agent = useLiveAgent();
  const held = () => agent.state.run?.status !== 'running';
  return (
    <div class="demo-coach-actions">
      <Switch>
        <Match when={held()}>
          <Button variant="accent" onClick={agent.resume}>
            {t('demo.agentResume')}
          </Button>
        </Match>
        <Match when={turnState.phase === 'done'}>
          <Finished />
        </Match>
        <Match when={turnState.phase === 'doing'}>
          <Doing />
        </Match>
      </Switch>
      <span class="demo-coach-quiet">
        <Show when={turnState.overview}>
          {(overview) => (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => agent.goToScene(overview())}
            >
              {t('demo.learnOverview')}
            </Button>
          )}
        </Show>
        <SoundButton />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('demo.agentStop')}
          tooltip={t('demo.agentStop')}
          onClick={() => detach(agent.stop(), 'the tutorial stop')}
        >
          <XIcon class="size-4 shrink-0" />
        </Button>
      </span>
    </div>
  );
}

/** What was done does not help: the hint says why, without being asked. */
function isAnswering(): boolean {
  return turnState.phase === 'doing' && turnState.hint?.when !== undefined;
}

/** What the figure adds, else where it is in words. */
function beside(): string | undefined {
  const { aside, words, hint } = turnState;
  if (aside) return aside.text;
  return words || isAnswering() ? hint?.where : undefined;
}

/** The card in words, for a screen reader. */
export function coachText(): string {
  const { ask } = turnState;
  if (!ask) return '';
  return plainLine([ask.text, beside() ?? ''].join(' ').trim());
}

function Card() {
  const persona = usePersona();
  onMount(() => onCleanup(easeTheirPage()));
  return (
    <aside
      class="demo-coach"
      data-side={showState.yours}
      data-phase={turnState.phase}
      aria-label={t('demo.learnLabel', { name: persona().name })}
    >
      <Steps />
      <div>
        <p class="demo-coach-ask">
          <MarkedWords text={turnState.ask?.text ?? ''} />
        </p>
        <Show when={beside()}>
          {(text) => (
            <p class="demo-coach-beside">
              <MarkedWords text={text()} />
            </p>
          )}
        </Show>
      </div>
      <Actions />
    </aside>
  );
}

export function Coach() {
  const shown = () =>
    showState.yours !== undefined &&
    showState.card === undefined &&
    turnState.ask !== undefined;
  return (
    <Show when={shown()}>
      <Show when={turnState.ring || isAnswering()}>
        <HintRing />
      </Show>
      <Card />
    </Show>
  );
}
