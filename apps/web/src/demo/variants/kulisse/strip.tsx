/**
 * The strip at the side of the stage: the waiting windows as title cards,
 * each with its module's icon, its name and a small route hint, stacked with
 * a little overlap and shaded by depth in plain colour (no live thumbnails:
 * there is one frame, and nothing may filter or transform it). A pair that
 * was put side by side waits as one grouped card.
 *
 * Gestures: a click swaps the card with the window on the stage; Shift-click
 * (or the card's pair button) shows a single window beside the front one, and
 * on a grouped card separates it again; a middle click closes; a drag onto
 * the stage drops it beside the front window. Hover or focus shows the full
 * title.
 */
import { t } from '@app/lib/i18n';
import { For, Show } from 'solid-js';
import type { VariantNavMessage } from '../frame-messages';
import { hasMacroIcon, MacroIcon } from '../kit/macro-icon';
import { Glyph } from './icons';
import { type Card, type CardMember, PAIR_SIZE, windowName } from './stage';
import { type TipInfo, tipFor } from './tip';

export type StripProps = {
  cards: Card[];
  nav: VariantNavMessage | undefined;
  /** Whether the page is wide enough for two windows side by side. */
  canPair: boolean;
  /** The card's box lets the swapped windows fly to and from it. */
  onSwap: (key: string, box: Element) => void;
  onPair: (key: string) => void;
  onSplit: (key: string) => void;
  onClose: (panes: string[]) => void;
  onDragStart: (key: string) => void;
  onDragEnd: () => void;
  onTip: (tip: TipInfo | undefined) => void;
};

/** A member's name: its module's own name, else the window's title. */
export function memberTitle(member: CardMember): string {
  return windowName(member.id, member.title);
}

/** A route as a small hint: its first two segments. */
export function routeHint(href: string): string {
  const [first, second] = href.split('?')[0]?.split('/').filter(Boolean) ?? [];
  if (!first) return '/';
  return second ? `/${first}/${second}` : `/${first}`;
}

function MemberIcon(props: { member: CardMember }) {
  return (
    <span class="ku-card-icon" aria-hidden="true">
      <Show
        when={props.member.id && hasMacroIcon(props.member.id)}
        fallback={<Glyph name="page" />}
      >
        <MacroIcon id={props.member.id ?? ''} class="ku-glyph" />
      </Show>
    </span>
  );
}

function StripCard(props: { card: Card; index: number; strip: StripProps }) {
  const members = () => props.card.members;
  const pair = () => members().length === PAIR_SIZE;
  const label = () => {
    const [first, second] = members();
    if (first && second)
      return t('demoVariants.kulissePairCard', {
        first: memberTitle(first),
        second: memberTitle(second),
      });
    return first ? memberTitle(first) : '';
  };
  const hint = () => {
    const [first, second] = members();
    if (first && second)
      return `${routeHint(first.href)} + ${routeHint(second.href)}`;
    return first ? routeHint(first.href) : undefined;
  };
  const unread = () =>
    members().some((member) =>
      member.id ? props.strip.nav?.unread[member.id]?.has === true : false
    );
  const showTip = (element: Element) =>
    props.strip.onTip(tipFor(element, label(), 'right', hint()));
  let root: HTMLDivElement | undefined;
  return (
    <div
      ref={root}
      class="ku-card"
      data-kit-card={props.card.key}
      data-panes={members()
        .map((member) => member.pane)
        .join(' ')}
      data-pair={pair() ? '' : undefined}
      data-odd={props.index % 2 === 1 ? '' : undefined}
      data-unread={unread() ? '' : undefined}
      style={{ '--ku-depth': Math.min(props.index, 6) }}
      draggable={true}
      onDragStart={(event) => {
        event.dataTransfer?.setData('text/plain', props.card.key);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
        props.strip.onDragStart(props.card.key);
      }}
      onDragEnd={() => props.strip.onDragEnd()}
      onPointerEnter={(event) => showTip(event.currentTarget)}
      onPointerLeave={() => props.strip.onTip(undefined)}
    >
      <button
        type="button"
        class="ku-card-main"
        aria-label={label()}
        onFocus={(event) => showTip(event.currentTarget)}
        onBlur={() => props.strip.onTip(undefined)}
        onClick={(event) => {
          if (!event.shiftKey) {
            props.strip.onSwap(props.card.key, root ?? event.currentTarget);
          } else if (pair()) {
            props.strip.onSplit(props.card.key);
          } else if (props.strip.canPair) {
            props.strip.onPair(props.card.key);
          } else {
            props.strip.onSwap(props.card.key, root ?? event.currentTarget);
          }
        }}
        onAuxClick={(event) => {
          if (event.button !== 1) return;
          event.preventDefault();
          props.strip.onClose(members().map((member) => member.pane));
        }}
      >
        <span class="ku-card-icons">
          <For each={members()}>
            {(member) => <MemberIcon member={member} />}
          </For>
        </span>
        <span class="ku-card-body">
          <For each={members()}>
            {(member) => (
              <span class="ku-card-title">{memberTitle(member)}</span>
            )}
          </For>
          <span class="ku-card-hint">{hint()}</span>
        </span>
        <Show when={unread()}>
          <span class="ku-card-dot" aria-hidden="true" />
        </Show>
      </button>
      <div class="ku-card-actions">
        <Show when={pair()}>
          <button
            type="button"
            class="ku-card-act"
            aria-label={t('demoVariants.kulisseSplit')}
            onClick={() => props.strip.onSplit(props.card.key)}
          >
            <Glyph name="split" />
          </button>
        </Show>
        <Show when={!pair() && props.strip.canPair}>
          <button
            type="button"
            class="ku-card-act"
            aria-label={t('demoVariants.kulisseCardPair')}
            onClick={() => props.strip.onPair(props.card.key)}
          >
            <Glyph name="pair" />
          </button>
        </Show>
        <button
          type="button"
          class="ku-card-act"
          aria-label={t('demoVariants.kitWindowClose')}
          onClick={() =>
            props.strip.onClose(members().map((member) => member.pane))
          }
        >
          <Glyph name="close" />
        </button>
      </div>
    </div>
  );
}

export function Strip(props: StripProps) {
  return (
    <aside class="ku-strip" aria-label={t('demoVariants.kulisseSide')}>
      <For each={props.cards}>
        {(card, index) => (
          <StripCard card={card} index={index()} strip={props} />
        )}
      </For>
    </aside>
  );
}
