// The card between two acts: which act comes, when it plays and how much of
// it works today. How it comes and goes depends on the transition
// (`../core/transitions.ts`): on the back of the turning window, on the
// figure's spreading light, or free on the stage.
import { t } from '@app/lib/i18n';
import ClockIcon from '@icon/system/regular/clock.svg';
import { cn } from '@ui';
import { For, type JSX, Match, Show, Switch } from 'solid-js';
import { match } from 'ts-pattern';
import { figurePlace } from '../core/figure-spot';
import { easeInOut, easeOut } from '../core/transitions';
import { STAGE_POSE } from '../core/world-pose';
import { type ActCard, type PointStatus, showState } from '../state';

/** The iris covers the window from any point in it. */
const IRIS_PX = 200;

function statusLabel(status: PointStatus): string {
  return match(status)
    .with('today', () => t('demo.showStatusToday'))
    .with('demo', () => t('demo.showStatusDemo'))
    .with('next', () => t('demo.showStatusNext'))
    .exhaustive();
}

export function StatusChip(props: { status: PointStatus; class?: string }) {
  return (
    <span
      data-demo-show-status={props.status}
      class={cn('demo-show-status', props.class)}
    >
      <span class="demo-show-status-dot" />
      {statusLabel(props.status)}
    </span>
  );
}

/** From 0 (gone) to 1 (there), whichever way the card is going. */
function presence(card: ActCard): number {
  return card.stage === 'in'
    ? easeOut(showState.cardP)
    : 1 - easeInOut(showState.cardP);
}

function CardText(props: { card: ActCard }) {
  // Each part comes a little after the one above it.
  const part = (at: number): JSX.CSSProperties => {
    const { stage } = props.card;
    const p = showState.cardP;
    if (stage === 'out')
      return { opacity: 1 - easeInOut(Math.min(p * 1.6, 1)) };
    const own = easeOut(Math.min(Math.max((p - at) / (1 - at), 0), 1));
    return { opacity: own, transform: `translateY(${(1 - own) * 26}px)` };
  };

  // The picture's pieces come in by themselves, and leave with the card.
  const gone = (): JSX.CSSProperties => ({
    opacity:
      props.card.stage === 'out'
        ? 1 - easeInOut(Math.min(showState.cardP * 1.6, 1))
        : 1,
  });

  return (
    <div class="demo-show-card-text">
      <Show when={props.card.index > 0}>
        <div class="demo-show-card-number" style={part(0)}>
          <span>{props.card.index}</span>
          <span class="demo-show-card-count">/ {props.card.count}</span>
        </div>
      </Show>
      <div class="demo-show-card-title" style={part(0.18)}>
        {props.card.cardTitle}
      </div>
      <Show when={props.card.benefit}>
        {(benefit) => (
          <p class="demo-show-card-benefit" style={part(0.3)}>
            {benefit()}
          </p>
        )}
      </Show>
      <div class="demo-show-card-meta" style={part(0.36)}>
        <Show when={props.card.clock}>
          {(clock) => (
            <span class="demo-show-card-clock">
              <ClockIcon class="size-[1.1em] shrink-0" />
              {clock()}
            </span>
          )}
        </Show>
        <Show when={props.card.status}>
          {(status) => <StatusChip status={status()} />}
        </Show>
      </div>
      <Show when={props.card.picture}>
        {(picture) => (
          <div class="demo-show-card-picture" style={gone()}>
            {picture()()}
          </div>
        )}
      </Show>
      <Show when={props.card.points}>
        {(points) => (
          <ul class="demo-show-card-points">
            <For each={points()}>
              {(point, at) => (
                <li
                  data-next={point.status === 'next' ? '' : undefined}
                  style={part(0.36 + at() * 0.14)}
                >
                  <StatusChip status={point.status} />
                  <span>{point.text}</span>
                </li>
              )}
            </For>
          </ul>
        )}
      </Show>
      <Show when={props.card.note}>
        {(note) => (
          <p class="demo-show-card-note" style={part(0.36)}>
            {note()}
          </p>
        )}
      </Show>
    </div>
  );
}

/** The window's own back: as large as the window, turning with it. */
function FlipCard(props: { card: ActCard }) {
  const turn = () => {
    const p = showState.cardP;
    if (props.card.stage === 'in') return -90 + 90 * easeOut(p);
    return 90 * p * p * p;
  };
  const place = (): JSX.CSSProperties => ({
    width: `${STAGE_POSE.scale * 100}%`,
    height: `${STAGE_POSE.scale * 100}%`,
    transform: `translate(-50%, -50%) translate(${STAGE_POSE.x * 100}vw, ${STAGE_POSE.y * 100}vh) perspective(1500px) rotateY(${turn().toFixed(2)}deg) scale(0.92)`,
    visibility: Math.abs(turn()) >= 89.5 ? 'hidden' : 'visible',
  });
  return (
    <div class="demo-show-flip" style={place()}>
      <CardText card={props.card} />
    </div>
  );
}

/** A disc of light from the figure's corner, large enough for the window. */
function IrisCard(props: { card: ActCard }) {
  const disc = (): JSX.CSSProperties => {
    const view = { width: window.innerWidth, height: window.innerHeight };
    const from = figurePlace('corner', view);
    const reach = Math.hypot(from.x, from.y) + IRIS_PX;
    const p = showState.cardP;
    const open = props.card.stage === 'in' ? easeInOut(p) : 1 - easeInOut(p);
    return {
      left: `${from.x - IRIS_PX / 2}px`,
      top: `${from.y - IRIS_PX / 2}px`,
      width: `${IRIS_PX}px`,
      height: `${IRIS_PX}px`,
      transform: `scale(${((open * reach * 2) / IRIS_PX).toFixed(4)})`,
    };
  };
  return (
    <>
      <div class="demo-show-iris-edge" style={disc()} />
      <div class="demo-show-iris" style={disc()} />
      <CardText card={props.card} />
    </>
  );
}

/** The light one dives through. */
function DiveCard(props: { card: ActCard }) {
  const flash = (): JSX.CSSProperties => ({
    opacity: Math.max(1 - Math.abs(presence(props.card) - 0.35) * 2.4, 0),
  });
  return (
    <>
      <div class="demo-show-flash" style={flash()} />
      <CardText card={props.card} />
    </>
  );
}

export function ActCardView() {
  return (
    <Show when={showState.card}>
      {(card) => (
        <div
          data-demo-show-card={card().kind}
          class={cn(
            'demo-show-card',
            (card().kind === 'flip' || card().kind === 'iris') &&
              'demo-show-card-dark'
          )}
        >
          <Switch fallback={<CardText card={card()} />}>
            <Match when={card().kind === 'flip'}>
              <FlipCard card={card()} />
            </Match>
            <Match when={card().kind === 'iris'}>
              <IrisCard card={card()} />
            </Match>
            <Match when={card().kind === 'dive'}>
              <DiveCard card={card()} />
            </Match>
          </Switch>
        </div>
      )}
    </Show>
  );
}
