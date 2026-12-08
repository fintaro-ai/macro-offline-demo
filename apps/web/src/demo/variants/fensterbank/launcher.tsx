/**
 * Fensterbank's launcher entry: one Macro module as a button, drawn four
 * ways (a taskbar icon, a start menu tile, a start menu row, a phone bar
 * tab) with one set of gestures and attributes. Every entry carries
 * `data-kit-launch` and `data-kind` for `kit-check.ts`.
 *
 * Gestures: a click opens (or raises) the module; a click on the one in
 * front takes it home; Shift-click or a middle click opens a new window;
 * resting the pointer for `PRELOAD_REST_MS` loads the module's code; Alt+1…9
 * open the entries by number (the shell's keys).
 */
import { onCleanup, Show } from 'solid-js';
import { moduleMeta, type WindowMark } from '../kit/launcher';
import { MacroIcon } from '../kit/macro-icon';

/** How long a pointer rests on an entry before its module's code loads. */
export const PRELOAD_REST_MS = 120;

export type LaunchLook = 'pinned' | 'tile' | 'row' | 'phone';

export type LaunchButtonProps = {
  id: string;
  look: LaunchLook;
  /** Its Alt number, 0 for none. */
  number: number;
  /** The entry in front. */
  current: boolean;
  /** Unread, as Macro's own row shows it. */
  count?: number;
  /** Its module's windows on the desk. */
  mark?: WindowMark;
  onOpen: (id: string, newWindow: boolean) => void;
  onPreload: (id: string) => void;
};

export function LaunchButton(props: LaunchButtonProps) {
  let rest: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(rest));
  return (
    <button
      type="button"
      class="fb-entry"
      data-look={props.look}
      data-kit-launch={props.id}
      data-kind="macro"
      data-mark={props.mark?.state}
      data-count={
        props.mark && props.mark.count > 1 ? props.mark.count : undefined
      }
      title={props.look === 'pinned' ? moduleMeta(props.id).label() : undefined}
      aria-current={props.current ? 'page' : undefined}
      aria-keyshortcuts={props.number > 0 ? `Alt+${props.number}` : undefined}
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
      <span class="fb-entry-icon" aria-hidden="true">
        <MacroIcon id={props.id} class="fb-glyph" />
      </span>
      <span class="fb-entry-label">{moduleMeta(props.id).label()}</span>
      <Show when={props.count}>
        {(count) => <span class="fb-count">{count()}</span>}
      </Show>
    </button>
  );
}
