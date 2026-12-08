/**
 * One launcher entry of Werkbank: a Macro module (or a kit view) as a dock
 * icon, a phone bar button or a row of the tray. Every entry carries
 * `data-kit-launch` and `data-kind` for `kit-check.ts`.
 *
 * Gestures: a click opens (or raises) the module; a click on the one in
 * front takes it home; Shift-click or a middle click opens a new window;
 * resting the pointer for `PRELOAD_REST_MS` loads the module's code.
 */
import { t } from '@app/lib/i18n';
import { onCleanup, Show } from 'solid-js';
import { moduleMeta, type WindowMark } from '../kit/launcher';
import { MacroIcon } from '../kit/macro-icon';
import { isLive, nativeView } from './catalog';
import { Glyph } from './icons';

/** How long a pointer rests on an entry before its module's code loads. */
export const PRELOAD_REST_MS = 120;

export type EntryShape = 'dock' | 'phone' | 'row';

export type EntryProps = {
  id: string;
  number: number;
  shape: EntryShape;
  active: boolean;
  count?: number;
  mark?: WindowMark;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
};

/** An entry's name: a kit view's, else Macro's own. */
export function entryLabel(id: string): string {
  const view = nativeView(id);
  return view ? t(view.nameKey) : moduleMeta(id).label();
}

export function Entry(props: EntryProps) {
  let rest: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(rest));
  return (
    <button
      type="button"
      class="wb-entry"
      data-shape={props.shape}
      data-kit-launch={props.id}
      data-kind={isLive(props.id) ? 'macro' : 'native'}
      data-mark={props.mark?.state}
      data-wb-slot={props.shape === 'dock' ? '' : undefined}
      aria-current={props.active ? 'page' : undefined}
      aria-keyshortcuts={props.number > 0 ? `Alt+${props.number}` : undefined}
      aria-label={props.shape === 'row' ? undefined : entryLabel(props.id)}
      onClick={(event) => props.onOpen(props.id, event.shiftKey)}
      onAuxClick={(event) => {
        if (event.button !== 1) return;
        event.preventDefault();
        props.onOpen(props.id, true);
      }}
      onPointerEnter={() => {
        clearTimeout(rest);
        rest = setTimeout(() => props.onPreload(props.id), PRELOAD_REST_MS);
      }}
      onPointerLeave={() => clearTimeout(rest)}
    >
      <span class="wb-tile" aria-hidden="true">
        <Show
          when={nativeView(props.id)}
          fallback={<MacroIcon id={props.id} class="wb-glyph" />}
        >
          {(view) => <Glyph name={view().icon} />}
        </Show>
      </span>
      <Show when={props.shape === 'row'}>
        <span class="wb-entry-label">{entryLabel(props.id)}</span>
      </Show>
      <Show when={props.shape === 'dock'}>
        <span class="wb-tip" role="presentation">
          {entryLabel(props.id)}
        </span>
      </Show>
      <Show when={props.count}>
        {(count) => <span class="wb-count">{count()}</span>}
      </Show>
      <Show when={props.mark && props.shape !== 'row'}>
        <span class="wb-running" aria-hidden="true" />
      </Show>
    </button>
  );
}
